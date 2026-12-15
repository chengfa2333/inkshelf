const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const zlib = require("node:zlib");
const { after, before, test } = require("node:test");
const { readZipImage, readZipIndex } = require("../src/archive");
const { createApp } = require("../src/app");

function crc32(buffer) {
  let crc = 0xffffffff;
  for (const byte of buffer) {
    crc ^= byte;
    for (let bit = 0; bit < 8; bit += 1) {
      crc = (crc >>> 1) ^ (crc & 1 ? 0xedb88320 : 0);
    }
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function makeZip(files) {
  const localParts = [];
  const centralParts = [];
  let localOffset = 0;
  for (const [name, content] of files) {
    const nameBuffer = Buffer.from(name);
    const data = Buffer.from(content);
    const compressed = zlib.deflateRawSync(data);
    const checksum = crc32(data);
    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50, 0);
    local.writeUInt16LE(20, 4);
    local.writeUInt16LE(0x0800, 6);
    local.writeUInt16LE(8, 8);
    local.writeUInt32LE(checksum, 14);
    local.writeUInt32LE(compressed.length, 18);
    local.writeUInt32LE(data.length, 22);
    local.writeUInt16LE(nameBuffer.length, 26);
    localParts.push(local, nameBuffer, compressed);

    const central = Buffer.alloc(46);
    central.writeUInt32LE(0x02014b50, 0);
    central.writeUInt16LE(0x0314, 4);
    central.writeUInt16LE(20, 6);
    central.writeUInt16LE(0x0800, 8);
    central.writeUInt16LE(8, 10);
    central.writeUInt32LE(checksum, 16);
    central.writeUInt32LE(compressed.length, 20);
    central.writeUInt32LE(data.length, 24);
    central.writeUInt16LE(nameBuffer.length, 28);
    central.writeUInt32LE(localOffset, 42);
    centralParts.push(central, nameBuffer);
    localOffset += local.length + nameBuffer.length + compressed.length;
  }
  const centralDirectory = Buffer.concat(centralParts);
  const eocd = Buffer.alloc(22);
  eocd.writeUInt32LE(0x06054b50, 0);
  eocd.writeUInt16LE(files.length, 8);
  eocd.writeUInt16LE(files.length, 10);
  eocd.writeUInt32LE(centralDirectory.length, 12);
  eocd.writeUInt32LE(localOffset, 16);
  return Buffer.concat([...localParts, centralDirectory, eocd]);
}

function svgPage(label) {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="600" height="900"><rect width="600" height="900" fill="#243447"/><text x="300" y="450" fill="#fff" font-size="72" text-anchor="middle">${label}</text></svg>`;
}

function listStoredZipEntries(buffer) {
  let eocd = buffer.length - 22;
  while (eocd >= 0 && buffer.readUInt32LE(eocd) !== 0x06054b50) {
    eocd -= 1;
  }
  assert.ok(eocd >= 0, "missing ZIP directory");
  const count = buffer.readUInt16LE(eocd + 10);
  const centralSize = buffer.readUInt32LE(eocd + 12);
  const centralOffset = buffer.readUInt32LE(eocd + 16);
  let cursor = centralOffset;
  const entries = [];
  for (let index = 0; index < count; index += 1) {
    assert.equal(buffer.readUInt32LE(cursor), 0x02014b50);
    const method = buffer.readUInt16LE(cursor + 10);
    const size = buffer.readUInt32LE(cursor + 24);
    const nameLength = buffer.readUInt16LE(cursor + 28);
    const extraLength = buffer.readUInt16LE(cursor + 30);
    const commentLength = buffer.readUInt16LE(cursor + 32);
    const localOffset = buffer.readUInt32LE(cursor + 42);
    const name = buffer
      .subarray(cursor + 46, cursor + 46 + nameLength)
      .toString("utf8");
    entries.push({ name, method, size, localOffset });
    cursor += 46 + nameLength + extraLength + commentLength;
  }
  assert.equal(cursor, centralOffset + centralSize);
  return entries;
}

function storedEntryData(buffer, entry) {
  assert.equal(entry.method, 0);
  assert.equal(buffer.readUInt32LE(entry.localOffset), 0x04034b50);
  const nameLength = buffer.readUInt16LE(entry.localOffset + 26);
  const extraLength = buffer.readUInt16LE(entry.localOffset + 28);
  const start = entry.localOffset + 30 + nameLength + extraLength;
  return buffer.subarray(start, start + entry.size);
}

let temporaryRoot;
let runtime;
let baseUrl;
let originalArchive;

const authHeaders = {
  Authorization: `Basic ${Buffer.from("reader:secret").toString("base64")}`,
};

async function request(pathname, options = {}) {
  return fetch(`${baseUrl}${pathname}`, options);
}

before(async () => {
  temporaryRoot = await fs.promises.mkdtemp(
    path.join(os.tmpdir(), "inkshelf-download-test-"),
  );
  const comicsDir = path.join(temporaryRoot, "comics");
  const dataDir = path.join(temporaryRoot, "data");

  const singleFolder = path.join(comicsDir, "单本图片漫画");
  await fs.promises.mkdir(singleFolder, { recursive: true });
  await fs.promises.writeFile(
    path.join(singleFolder, "cover.svg"),
    svgPage("Folder Cover"),
  );
  await fs.promises.writeFile(
    path.join(singleFolder, "001.svg"),
    svgPage("Folder 01"),
  );
  await fs.promises.writeFile(
    path.join(singleFolder, "002.svg"),
    svgPage("Folder 02"),
  );

  originalArchive = makeZip([
    ["01.svg", svgPage("Original 01")],
    ["02.svg", svgPage("Original 02")],
  ]);
  await fs.promises.writeFile(
    path.join(comicsDir, "原始压缩包.cbz"),
    originalArchive,
  );

  const collection = path.join(comicsDir, "合集");
  await fs.promises.mkdir(collection, { recursive: true });
  await fs.promises.writeFile(
    path.join(collection, "cover.svg"),
    svgPage("Collection Cover"),
  );
  await fs.promises.writeFile(
    path.join(collection, "001.svg"),
    svgPage("Collection 01"),
  );
  await fs.promises.writeFile(
    path.join(collection, "第02话.cbz"),
    makeZip([["01.svg", svgPage("Collection 02")]]),
  );
  await fs.promises.writeFile(
    path.join(collection, "第03话.cbz"),
    makeZip([["01.svg", svgPage("Collection 03")]]),
  );

  runtime = createApp({
    comicsDir,
    dataDir,
    appUser: "reader",
    appPassword: "secret",
  });
  await runtime.library.scan();
  await new Promise((resolve) => runtime.server.listen(0, "127.0.0.1", resolve));
  baseUrl = `http://127.0.0.1:${runtime.server.address().port}`;
});

after(async () => {
  await new Promise((resolve) => runtime.server.close(resolve));
  await fs.promises.rm(temporaryRoot, { recursive: true, force: true });
});

test("downloads require authentication", async () => {
  const response = await request("/api/comics/000000000000000000000000/download");
  assert.equal(response.status, 401);
  assert.match(response.headers.get("www-authenticate"), /Basic/);
});

test("folder comics download as a valid CBZ archive", async () => {
  const { series } = await (
    await request("/api/series", { headers: authHeaders })
  ).json();
  const folderSeries = series.find((item) => item.title === "单本图片漫画");
  const chapter = folderSeries.chapters[0];
  const response = await request(`/api/comics/${chapter.id}/download`, {
    headers: authHeaders,
  });
  assert.equal(response.status, 200);
  assert.equal(response.headers.get("content-type"), "application/zip");
  assert.equal(response.headers.get("cache-control"), "no-store");
  assert.match(response.headers.get("content-disposition"), /\.cbz/);
  const buffer = Buffer.from(await response.arrayBuffer());
  assert.equal(buffer.subarray(0, 4).toString("hex"), "504b0304");

  const zipPath = path.join(temporaryRoot, "folder-download.cbz");
  await fs.promises.writeFile(zipPath, buffer);
  const index = await readZipIndex(zipPath);
  assert.deepEqual(
    index.entries.map((entry) => entry.name),
    ["001.svg", "002.svg", "cover.svg"],
  );
  const first = await readZipImage(zipPath, index.entries[0]);
  assert.match(first.data.toString("utf8"), /Folder 01/);
  assert.deepEqual(
    first.data,
    await fs.promises.readFile(
      path.join(temporaryRoot, "comics", "单本图片漫画", "001.svg"),
    ),
  );
});

test("archive comics download the original file byte-for-byte", async () => {
  const { series } = await (
    await request("/api/series", { headers: authHeaders })
  ).json();
  const archive = series
    .flatMap((item) => item.chapters)
    .find((chapter) => chapter.title === "原始压缩包");
  assert.ok(archive);
  const response = await request(`/api/comics/${archive.id}/download`, {
    headers: authHeaders,
  });
  assert.equal(response.status, 200);
  assert.match(
    decodeURIComponent(response.headers.get("content-disposition")),
    /原始压缩包\.cbz/,
  );
  const buffer = Buffer.from(await response.arrayBuffer());
  assert.deepEqual(buffer, originalArchive);
});

test("series downloads bundle chapters and preserve nested archives", async () => {
  const { series } = await (
    await request("/api/series", { headers: authHeaders })
  ).json();
  const collection = series.find(
    (item) => item.title === "合集" && item.chapterCount === 3,
  );
  assert.ok(collection);
  const response = await request(`/api/series/${collection.id}/download`, {
    headers: authHeaders,
  });
  assert.equal(response.status, 200);
  assert.equal(response.headers.get("content-type"), "application/zip");
  assert.match(response.headers.get("content-disposition"), /\.zip/);
  const buffer = Buffer.from(await response.arrayBuffer());
  const entries = listStoredZipEntries(buffer);
  assert.deepEqual(
    entries.map((entry) => entry.name),
    [
      "01 - 第02话.cbz",
      "02 - 第03话.cbz",
      "03 - 合集/cover.svg",
      "03 - 合集/001.svg",
    ],
  );
  const secondArchive = storedEntryData(
    buffer,
    entries.find((entry) => entry.name === "01 - 第02话.cbz"),
  );
  assert.deepEqual(
    secondArchive,
    await fs.promises.readFile(path.join(temporaryRoot, "comics", "合集", "第02话.cbz")),
  );
  assert.deepEqual(
    storedEntryData(
      buffer,
      entries.find((entry) => entry.name === "03 - 合集/001.svg"),
    ),
    await fs.promises.readFile(
      path.join(temporaryRoot, "comics", "合集", "001.svg"),
    ),
  );
});
