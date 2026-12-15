const fs = require("node:fs");

const CRC32_TABLE = new Uint32Array(256);
for (let index = 0; index < 256; index += 1) {
  let value = index;
  for (let bit = 0; bit < 8; bit += 1) {
    value = value & 1 ? 0xedb88320 ^ (value >>> 1) : value >>> 1;
  }
  CRC32_TABLE[index] = value >>> 0;
}

function updateCrc32(crc, buffer) {
  let value = crc;
  for (let index = 0; index < buffer.length; index += 1) {
    value = CRC32_TABLE[(value ^ buffer[index]) & 0xff] ^ (value >>> 8);
  }
  return value >>> 0;
}

function normalizeEntryName(name) {
  const normalized = String(name || "")
    .replaceAll("\\", "/")
    .replace(/^\/+/, "")
    .split("/")
    .filter((part) => part && part !== ".")
    .join("/");
  if (
    !normalized ||
    normalized.includes("\0") ||
    normalized.split("/").some((part) => part === "..")
  ) {
    throw new Error(`无效的 ZIP 条目名称：${name}`);
  }
  return normalized;
}

function dosDateTime(value) {
  const date = value instanceof Date && !Number.isNaN(value.getTime())
    ? value
    : new Date();
  const year = Math.max(1980, date.getFullYear());
  return {
    time:
      (date.getHours() << 11) |
      (date.getMinutes() << 5) |
      Math.floor(date.getSeconds() / 2),
    date: ((year - 1980) << 9) | ((date.getMonth() + 1) << 5) | date.getDate(),
  };
}

function createZipPlan(entries) {
  if (!Array.isArray(entries) || entries.length === 0) {
    throw new Error("ZIP 至少需要一个文件");
  }
  if (entries.length > 0xfffe) {
    throw new Error("文件数量超过 ZIP 限制");
  }
  const names = new Set();
  let offset = 0;
  let centralSize = 0;
  const plan = entries.map((entry) => {
    const name = normalizeEntryName(entry.name);
    const key = name.toLocaleLowerCase();
    if (names.has(key)) {
      throw new Error(`ZIP 中存在重复条目：${name}`);
    }
    names.add(key);
    const size = Number(entry.size);
    if (!Number.isSafeInteger(size) || size < 0 || size > 0xffffffff) {
      throw new Error(`文件过大，无法打包：${name}`);
    }
    const nameBuffer = Buffer.from(name, "utf8");
    if (nameBuffer.length > 0xffff) {
      throw new Error(`文件名过长：${name}`);
    }
    const localOffset = offset;
    offset += 30 + nameBuffer.length + size;
    if (offset > 0xffffffff) {
      throw new Error("下载内容超过 4 GB，暂不支持打包");
    }
    centralSize += 46 + nameBuffer.length;
    return {
      name,
      nameBuffer,
      path: entry.path,
      size,
      mtime: entry.mtime,
      localOffset,
    };
  });
  if (offset + centralSize + 22 > 0xffffffff) {
    throw new Error("下载内容超过 4 GB，暂不支持打包");
  }
  return { entries: plan, centralSize, offset };
}

function writeChunk(response, buffer) {
  return new Promise((resolve, reject) => {
    if (response.destroyed || response.writableEnded) {
      reject(new Error("客户端已断开下载"));
      return;
    }
    let settled = false;
    const cleanup = () => {
      response.off("error", onError);
      response.off("close", onClose);
    };
    const finish = (error) => {
      if (settled) {
        return;
      }
      settled = true;
      cleanup();
      if (error) {
        reject(error);
      } else {
        resolve();
      }
    };
    const onError = (error) => finish(error);
    const onClose = () => finish(new Error("客户端已断开下载"));
    response.once("error", onError);
    response.once("close", onClose);
    response.write(buffer, (error) => finish(error || null));
  });
}

async function hashFile(handle) {
  const buffer = Buffer.allocUnsafe(64 * 1024);
  let crc = 0xffffffff;
  let size = 0;
  while (true) {
    const { bytesRead } = await handle.read(buffer, 0, buffer.length, size);
    if (bytesRead === 0) {
      break;
    }
    crc = updateCrc32(crc, buffer.subarray(0, bytesRead));
    size += bytesRead;
  }
  return {
    crc: (crc ^ 0xffffffff) >>> 0,
    size,
  };
}

async function writeZip(response, entries) {
  const { entries: plan } = createZipPlan(entries);
  const centralParts = [];
  const buffer = Buffer.allocUnsafe(64 * 1024);
  let offset = 0;

  for (const entry of plan) {
    const handle = await fs.promises.open(entry.path, "r");
    try {
      const { crc, size } = await hashFile(handle);
      if (size > 0xffffffff) {
        throw new Error(`文件过大，无法打包：${entry.name}`);
      }
      const timestamp = dosDateTime(entry.mtime);
      const localHeader = Buffer.alloc(30);
      localHeader.writeUInt32LE(0x04034b50, 0);
      localHeader.writeUInt16LE(20, 4);
      localHeader.writeUInt16LE(0x0800, 6);
      localHeader.writeUInt16LE(0, 8);
      localHeader.writeUInt16LE(timestamp.time, 10);
      localHeader.writeUInt16LE(timestamp.date, 12);
      localHeader.writeUInt32LE(crc, 14);
      localHeader.writeUInt32LE(size, 18);
      localHeader.writeUInt32LE(size, 22);
      localHeader.writeUInt16LE(entry.nameBuffer.length, 26);
      localHeader.writeUInt16LE(0, 28);
      await writeChunk(response, localHeader);
      await writeChunk(response, entry.nameBuffer);
      offset += localHeader.length + entry.nameBuffer.length;

      let position = 0;
      while (position < size) {
        const { bytesRead } = await handle.read(
          buffer,
          0,
          Math.min(buffer.length, size - position),
          position,
        );
        if (bytesRead === 0) {
          throw new Error(`文件在下载过程中发生变化：${entry.name}`);
        }
        await writeChunk(response, buffer.subarray(0, bytesRead));
        position += bytesRead;
        offset += bytesRead;
      }

      const centralHeader = Buffer.alloc(46);
      centralHeader.writeUInt32LE(0x02014b50, 0);
      centralHeader.writeUInt16LE(0x0314, 4);
      centralHeader.writeUInt16LE(20, 6);
      centralHeader.writeUInt16LE(0x0800, 8);
      centralHeader.writeUInt16LE(0, 10);
      centralHeader.writeUInt16LE(timestamp.time, 12);
      centralHeader.writeUInt16LE(timestamp.date, 14);
      centralHeader.writeUInt32LE(crc, 16);
      centralHeader.writeUInt32LE(size, 20);
      centralHeader.writeUInt32LE(size, 24);
      centralHeader.writeUInt16LE(entry.nameBuffer.length, 28);
      centralHeader.writeUInt32LE(offset - size - 30 - entry.nameBuffer.length, 42);
      centralHeader.writeUInt32LE((0o100644 << 16) >>> 0, 38);
      centralParts.push(centralHeader, entry.nameBuffer);
    } finally {
      await handle.close();
    }
  }

  const centralOffset = offset;
  for (const part of centralParts) {
    await writeChunk(response, part);
    offset += part.length;
  }
  const centralSize = offset - centralOffset;
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0);
  end.writeUInt16LE(plan.length, 8);
  end.writeUInt16LE(plan.length, 10);
  end.writeUInt32LE(centralSize, 12);
  end.writeUInt32LE(centralOffset, 16);
  await writeChunk(response, end);
  response.end();
}

module.exports = {
  createZipPlan,
  writeZip,
};
