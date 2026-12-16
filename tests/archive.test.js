const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const zlib = require("node:zlib");
const { after, before, test } = require("node:test");
const {
  createZipImageStream,
  readZipIndex,
  readZipText,
} = require("../src/archive");

let temporaryRoot;

before(async () => {
  temporaryRoot = await fs.promises.mkdtemp(
    path.join(os.tmpdir(), "inkshelf-archive-test-"),
  );
});

after(async () => {
  await fs.promises.rm(temporaryRoot, { recursive: true, force: true });
});

function crc32(buffer) {
  let value = 0xffffffff;
  for (const byte of buffer) {
    value ^= byte;
    for (let bit = 0; bit < 8; bit += 1) {
      value = value & 1 ? 0xedb88320 ^ (value >>> 1) : value >>> 1;
    }
  }
  return (value ^ 0xffffffff) >>> 0;
}

function makeOneEntryZip(
  name,
  data,
  { declaredSize = data.length, declaredCrc = crc32(data), method = 8 } = {},
) {
  const nameBuffer = Buffer.from(name, "utf8");
  const compressed = method === 8 ? zlib.deflateRawSync(data) : data;
  const local = Buffer.alloc(30);
  local.writeUInt32LE(0x04034b50, 0);
  local.writeUInt16LE(20, 4);
  local.writeUInt16LE(0x0800, 6);
  local.writeUInt16LE(method, 8);
  local.writeUInt32LE(declaredCrc, 14);
  local.writeUInt32LE(compressed.length, 18);
  local.writeUInt32LE(declaredSize, 22);
  local.writeUInt16LE(nameBuffer.length, 26);

  const central = Buffer.alloc(46);
  central.writeUInt32LE(0x02014b50, 0);
  central.writeUInt16LE(20, 4);
  central.writeUInt16LE(20, 6);
  central.writeUInt16LE(0x0800, 8);
  central.writeUInt16LE(method, 10);
  central.writeUInt32LE(declaredCrc, 16);
  central.writeUInt32LE(compressed.length, 20);
  central.writeUInt32LE(declaredSize, 24);
  central.writeUInt16LE(nameBuffer.length, 28);

  const centralOffset = local.length + nameBuffer.length + compressed.length;
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0);
  end.writeUInt16LE(1, 8);
  end.writeUInt16LE(1, 10);
  end.writeUInt32LE(central.length + nameBuffer.length, 12);
  end.writeUInt32LE(centralOffset, 16);
  return Buffer.concat([local, nameBuffer, compressed, central, nameBuffer, end]);
}

test("ZIP metadata is readable when CRC and bounds are valid", async () => {
  const file = path.join(temporaryRoot, "valid.cbz");
  await fs.promises.writeFile(file, makeOneEntryZip("ComicInfo.md", Buffer.from("# 标题\n简介")));
  const index = await readZipIndex(file);
  assert.equal(index.markdownEntries.length, 1);
  const text = await readZipText(file, index.markdownEntries[0]);
  assert.match(text, /标题/);
});

test("ZIP decompression is capped even when the declared size lies", async () => {
  const file = path.join(temporaryRoot, "bomb.cbz");
  const data = Buffer.alloc(3 * 1024 * 1024, 0);
  await fs.promises.writeFile(
    file,
    makeOneEntryZip("ComicInfo.md", data, { declaredSize: 10 }),
  );
  const index = await readZipIndex(file);
  await assert.rejects(
    () => readZipText(file, index.markdownEntries[0]),
    /大小限制|解压/,
  );
});

test("ZIP entries with invalid CRC are rejected", async () => {
  const file = path.join(temporaryRoot, "bad-crc.cbz");
  const data = Buffer.from("# 标题");
  await fs.promises.writeFile(
    file,
    makeOneEntryZip("ComicInfo.md", data, { declaredCrc: 0 }),
  );
  const index = await readZipIndex(file);
  await assert.rejects(
    () => readZipText(file, index.markdownEntries[0]),
    /CRC 校验失败/,
  );
});

test("ZIP central directory outside the file bounds is rejected", async () => {
  const file = path.join(temporaryRoot, "bad-central.cbz");
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0);
  end.writeUInt16LE(1, 8);
  end.writeUInt16LE(1, 10);
  end.writeUInt32LE(0x1000, 12);
  end.writeUInt32LE(0, 16);
  await fs.promises.writeFile(file, end);
  await assert.rejects(() => readZipIndex(file), /范围无效/);
});

test("AppleDouble archive entries are ignored", async () => {
  const file = path.join(temporaryRoot, "apple-double.cbz");
  await fs.promises.writeFile(
    file,
    makeOneEntryZip("pages/._001.jpg", Buffer.from("not an image")),
  );
  const index = await readZipIndex(file);
  assert.equal(index.entries.length, 0);
});

test("streaming ZIP images validate and return the complete payload", async () => {
  const file = path.join(temporaryRoot, "stream-image.cbz");
  const payload = Buffer.from("streamed-image-bytes");
  await fs.promises.writeFile(file, makeOneEntryZip("pages/001.jpg", payload));
  const index = await readZipIndex(file);
  const page = await createZipImageStream(file, index.entries[0]);
  const chunks = [];
  for await (const chunk of page.stream) {
    chunks.push(chunk);
  }
  assert.deepEqual(Buffer.concat(chunks), payload);
  assert.equal(page.size, payload.length);
  assert.equal(page.mime, "image/jpeg");
});

test("streaming ZIP images fail when CRC is invalid", async () => {
  const file = path.join(temporaryRoot, "stream-bad-crc.cbz");
  await fs.promises.writeFile(
    file,
    makeOneEntryZip("pages/001.jpg", Buffer.from("bad-crc"), {
      declaredCrc: 0,
    }),
  );
  const index = await readZipIndex(file);
  const page = await createZipImageStream(file, index.entries[0]);
  await assert.rejects(async () => {
    for await (const _chunk of page.stream) {
      // Consume the stream so _flush performs the CRC check.
    }
  }, /CRC 校验失败/);
});
