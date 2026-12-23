const fs = require("node:fs");
const path = require("node:path");
const { Readable, Transform } = require("node:stream");
const zlib = require("node:zlib");

const MAX_CENTRAL_DIRECTORY_BYTES = 64 * 1024 * 1024;
const MAX_ZIP_ENTRIES = 0xfffe;
const MAX_IMAGE_BYTES = 100 * 1024 * 1024;
const MAX_TEXT_BYTES = 2 * 1024 * 1024;
const MAX_DEFLATE_OVERHEAD_BYTES = 64 * 1024;
const ZIP_IMAGE_CONCURRENCY = Math.max(
  1,
  Math.trunc(Number(process.env.INKSHELF_ZIP_CONCURRENCY)) || 4,
);

let activeZipImageReads = 0;
const zipImageWaiters = [];

async function acquireZipImageSlot() {
  while (activeZipImageReads >= ZIP_IMAGE_CONCURRENCY) {
    await new Promise((resolve) => zipImageWaiters.push(resolve));
  }
  activeZipImageReads += 1;
  let released = false;
  return () => {
    if (released) {
      return;
    }
    released = true;
    activeZipImageReads -= 1;
    zipImageWaiters.shift()?.();
  };
}

async function withZipImageSlot(task) {
  const release = await acquireZipImageSlot();
  try {
    return await task();
  } finally {
    release();
  }
}

const MIME_BY_EXTENSION = new Map([
  [".avif", "image/avif"],
  [".gif", "image/gif"],
  [".jpeg", "image/jpeg"],
  [".jpg", "image/jpeg"],
  [".png", "image/png"],
  [".svg", "image/svg+xml"],
  [".webp", "image/webp"],
]);

const ARCHIVE_EXTENSIONS = new Set([".cbz", ".zip"]);

function imageMime(fileName) {
  return MIME_BY_EXTENSION.get(path.extname(fileName).toLowerCase()) || null;
}

function isImage(fileName) {
  return Boolean(imageMime(fileName));
}

function isArchive(fileName) {
  return ARCHIVE_EXTENSIONS.has(path.extname(fileName).toLowerCase());
}

function isMarkdown(fileName) {
  return path.extname(fileName).toLowerCase() === ".md";
}

function decodeName(buffer, utf8Flag) {
  if (utf8Flag) {
    return new TextDecoder("utf-8").decode(buffer);
  }

  try {
    return new TextDecoder("utf-8", { fatal: true }).decode(buffer);
  } catch {
    // Some older archives store localized names without setting the UTF-8 flag.
  }

  try {
    return new TextDecoder("gbk").decode(buffer);
  } catch {
    return buffer.toString("latin1");
  }
}

function normalizeEntryName(name) {
  const normalized = name.replaceAll("\\", "/").replace(/^\/+/, "").normalize("NFC");
  if (
    !normalized ||
    normalized.endsWith("/") ||
    normalized.startsWith("__MACOSX/") ||
    normalized
      .split("/")
      .some(
        (part) =>
          part === ".." ||
          part === ".DS_Store" ||
          part.startsWith("._"),
      )
  ) {
    return null;
  }
  return normalized;
}

async function readExact(handle, buffer, position, label) {
  let offset = 0;
  while (offset < buffer.length) {
    const { bytesRead } = await handle.read(
      buffer,
      offset,
      buffer.length - offset,
      position + offset,
    );
    if (bytesRead === 0) {
      throw new Error(`ZIP ${label}不完整`);
    }
    offset += bytesRead;
  }
  return buffer;
}

const CRC32_TABLE = new Uint32Array(256);
for (let index = 0; index < 256; index += 1) {
  let value = index;
  for (let bit = 0; bit < 8; bit += 1) {
    value = value & 1 ? 0xedb88320 ^ (value >>> 1) : value >>> 1;
  }
  CRC32_TABLE[index] = value >>> 0;
}

function crc32(buffer) {
  let value = 0xffffffff;
  for (let index = 0; index < buffer.length; index += 1) {
    value = CRC32_TABLE[(value ^ buffer[index]) & 0xff] ^ (value >>> 8);
  }
  return (value ^ 0xffffffff) >>> 0;
}

function updateCrc32(value, buffer) {
  let crc = value;
  for (let index = 0; index < buffer.length; index += 1) {
    crc = CRC32_TABLE[(crc ^ buffer[index]) & 0xff] ^ (crc >>> 8);
  }
  return crc >>> 0;
}

function findEndOfCentralDirectory(tail) {
  for (let index = tail.length - 22; index >= 0; index -= 1) {
    if (tail.readUInt32LE(index) !== 0x06054b50) {
      continue;
    }
    const commentLength = tail.readUInt16LE(index + 20);
    if (index + 22 + commentLength === tail.length) {
      return index;
    }
  }
  return -1;
}

async function readZipIndex(filePath) {
  const handle = await fs.promises.open(filePath, "r");
  try {
    const stat = await handle.stat();
    if (stat.size < 22) {
      throw new Error("压缩包不完整");
    }

    const tailLength = Math.min(stat.size, 22 + 0xffff);
    const tail = Buffer.alloc(tailLength);
    await readExact(handle, tail, stat.size - tailLength, "目录尾部");
    const eocd = findEndOfCentralDirectory(tail);
    if (eocd < 0) {
      throw new Error("无法读取 ZIP 中央目录");
    }

    const entryCount = tail.readUInt16LE(eocd + 10);
    const centralSize = tail.readUInt32LE(eocd + 12);
    const centralOffset = tail.readUInt32LE(eocd + 16);
    if (
      entryCount === 0xffff ||
      centralSize === 0xffffffff ||
      centralOffset === 0xffffffff
    ) {
      throw new Error("暂不支持 ZIP64 压缩包");
    }
    if (entryCount > MAX_ZIP_ENTRIES) {
      throw new Error("ZIP 条目数量过多");
    }
    if (centralSize > MAX_CENTRAL_DIRECTORY_BYTES) {
      throw new Error("ZIP 中央目录过大");
    }
    const eocdAbsoluteOffset = stat.size - tailLength + eocd;
    if (centralOffset + centralSize > eocdAbsoluteOffset) {
      throw new Error("ZIP 中央目录范围无效");
    }

    const central = Buffer.alloc(centralSize);
    await readExact(handle, central, centralOffset, "中央目录");

    const entries = [];
    const markdownEntries = [];
    let cursor = 0;
    for (let index = 0; index < entryCount; index += 1) {
      if (cursor + 46 > central.length || central.readUInt32LE(cursor) !== 0x02014b50) {
        throw new Error("ZIP 中央目录已损坏");
      }

      const flags = central.readUInt16LE(cursor + 8);
      const method = central.readUInt16LE(cursor + 10);
      const crc = central.readUInt32LE(cursor + 16);
      const compressedSize = central.readUInt32LE(cursor + 20);
      const uncompressedSize = central.readUInt32LE(cursor + 24);
      const nameLength = central.readUInt16LE(cursor + 28);
      const extraLength = central.readUInt16LE(cursor + 30);
      const commentLength = central.readUInt16LE(cursor + 32);
      const localOffset = central.readUInt32LE(cursor + 42);
      const rawName = central.subarray(cursor + 46, cursor + 46 + nameLength);
      const name = normalizeEntryName(decodeName(rawName, Boolean(flags & 0x800)));

      if (name && isImage(name)) {
        entries.push({
          name,
          method,
          flags,
          crc32: crc,
          compressedSize,
          uncompressedSize,
          localOffset,
        });
      } else if (name && isMarkdown(name)) {
        markdownEntries.push({
          name,
          method,
          flags,
          crc32: crc,
          compressedSize,
          uncompressedSize,
          localOffset,
        });
      }

      cursor += 46 + nameLength + extraLength + commentLength;
    }

    entries.sort((left, right) =>
      left.name.localeCompare(right.name, "zh-CN", {
        numeric: true,
        sensitivity: "base",
      }),
    );
    markdownEntries.sort((left, right) => {
      const priority = (name) => {
        const base = path.posix.basename(name).toLocaleLowerCase();
        if (base === "comicinfo.md") {
          return 0;
        }
        if (base === "metadata.md") {
          return 1;
        }
        return 2;
      };
      return (
        priority(left.name) - priority(right.name) ||
        left.name.localeCompare(right.name, "zh-CN", {
          numeric: true,
          sensitivity: "base",
        })
      );
    });

    return {
      entries,
      markdownEntries,
      etag: `"${stat.size.toString(16)}-${Math.trunc(stat.mtimeMs).toString(16)}"`,
      updatedAt: stat.mtime.toISOString(),
    };
  } finally {
    await handle.close();
  }
}

function validateZipEntryLimits(entry, maxBytes, label) {
  if (entry.uncompressedSize > maxBytes) {
    throw new Error(`${label}超过 ${Math.round(maxBytes / 1024 / 1024)} MB`);
  }
  if (entry.method !== 0 && entry.method !== 8) {
    throw new Error(`不支持的 ZIP 压缩方式：${entry.method}`);
  }
  if (entry.flags & 0x1) {
    throw new Error("不支持加密的 ZIP 条目");
  }
  if (entry.compressedSize > maxBytes + MAX_DEFLATE_OVERHEAD_BYTES) {
    throw new Error(`${label}压缩数据过大`);
  }
}

async function inspectZipEntry(filePath, entry, maxBytes, label) {
  validateZipEntryLimits(entry, maxBytes, label);
  const handle = await fs.promises.open(filePath, "r");
  try {
    const stat = await handle.stat();
    if (entry.localOffset + 30 > stat.size) {
      throw new Error("ZIP 本地文件头超出文件范围");
    }
    const localHeader = Buffer.alloc(30);
    await readExact(handle, localHeader, entry.localOffset, "本地文件头");
    if (localHeader.readUInt32LE(0) !== 0x04034b50) {
      throw new Error("ZIP 本地文件头已损坏");
    }

    const nameLength = localHeader.readUInt16LE(26);
    const extraLength = localHeader.readUInt16LE(28);
    const dataOffset = entry.localOffset + 30 + nameLength + extraLength;
    if (dataOffset + entry.compressedSize > stat.size) {
      throw new Error("ZIP 条目数据超出文件范围");
    }
    return { handle, dataOffset };
  } catch (error) {
    await handle.close();
    throw error;
  }
}

async function readZipEntry(filePath, entry, maxBytes, label) {
  const { handle, dataOffset } = await inspectZipEntry(
    filePath,
    entry,
    maxBytes,
    label,
  );
  try {
    const compressed = Buffer.alloc(entry.compressedSize);
    await readExact(handle, compressed, dataOffset, "条目数据");

    let data;
    if (entry.method === 8) {
      try {
        data = zlib.inflateRawSync(compressed, { maxOutputLength: maxBytes });
      } catch (error) {
        if (error.code === "ERR_BUFFER_TOO_LARGE") {
          throw new Error(`${label}解压后超过大小限制`);
        }
        throw new Error(`${label}解压失败：${error.message}`);
      }
    } else {
      data = compressed;
    }
    if (data.length !== entry.uncompressedSize) {
      throw new Error(`ZIP ${label}大小校验失败`);
    }
    if (crc32(data) !== entry.crc32) {
      throw new Error(`ZIP ${label} CRC 校验失败`);
    }

    return { data, name: path.posix.basename(entry.name) };
  } finally {
    await handle.close();
  }
}

class ZipEntryVerifier extends Transform {
  constructor(expectedSize, expectedCrc, label) {
    super();
    this.expectedSize = expectedSize;
    this.expectedCrc = expectedCrc;
    this.label = label;
    this.size = 0;
    this.crc = 0xffffffff;
  }

  _transform(chunk, encoding, callback) {
    this.size += chunk.length;
    if (this.size > this.expectedSize) {
      callback(new Error(`ZIP ${this.label}大小校验失败`));
      return;
    }
    this.crc = updateCrc32(this.crc, chunk);
    callback(null, chunk);
  }

  _flush(callback) {
    if (this.size !== this.expectedSize) {
      callback(new Error(`ZIP ${this.label}大小校验失败`));
      return;
    }
    if (((this.crc ^ 0xffffffff) >>> 0) !== this.expectedCrc) {
      callback(new Error(`ZIP ${this.label} CRC 校验失败`));
      return;
    }
    callback();
  }
}

async function createZipImageStream(filePath, entry) {
  const release = await acquireZipImageSlot();
  try {
    const { handle, dataOffset } = await inspectZipEntry(
      filePath,
      entry,
      MAX_IMAGE_BYTES,
      "图片",
    );
    await handle.close();

    const fileStream =
      entry.compressedSize === 0
        ? Readable.from([])
        : fs.createReadStream(filePath, {
            start: dataOffset,
            end: dataOffset + entry.compressedSize - 1,
          });
    const verifier = new ZipEntryVerifier(
      entry.uncompressedSize,
      entry.crc32,
      "图片",
    );
    let decoder = null;
    if (entry.method === 8) {
      decoder = zlib.createInflateRaw({ maxOutputLength: MAX_IMAGE_BYTES });
      fileStream.on("error", (error) => decoder.destroy(error));
      decoder.on("error", (error) => verifier.destroy(error));
      fileStream.pipe(decoder).pipe(verifier);
    } else {
      fileStream.on("error", (error) => verifier.destroy(error));
      fileStream.pipe(verifier);
    }
    verifier.once("close", () => {
      fileStream.destroy();
      decoder?.destroy();
      release();
    });
    return {
      stream: verifier,
      size: entry.uncompressedSize,
      mime: imageMime(entry.name),
      name: path.posix.basename(entry.name),
    };
  } catch (error) {
    release();
    throw error;
  }
}

async function readZipImage(filePath, entry) {
  return withZipImageSlot(async () => {
    const result = await readZipEntry(
      filePath,
      entry,
      MAX_IMAGE_BYTES,
      "图片",
    );
    return {
      ...result,
      mime: imageMime(entry.name),
    };
  });
}

async function readZipText(filePath, entry) {
  const result = await readZipEntry(
    filePath,
    entry,
    MAX_TEXT_BYTES,
    "文本文件",
  );
  return result.data.toString("utf8");
}

module.exports = {
  createZipImageStream,
  imageMime,
  isArchive,
  isImage,
  readZipImage,
  readZipIndex,
  readZipText,
};
