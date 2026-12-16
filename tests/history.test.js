const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { after, before, test } = require("node:test");
const { createApp } = require("../src/app");
const { ReadingStore } = require("../src/store");

function svgPage(label) {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="600" height="900"><rect width="600" height="900" fill="#243447"/><text x="300" y="450" fill="#fff" font-size="72" text-anchor="middle">${label}</text></svg>`;
}

let temporaryRoot;
let runtime;
let baseUrl;
let comicId;

const authHeaders = {
  Authorization: `Basic ${Buffer.from("reader:secret").toString("base64")}`,
};
const clientId = "history-test-client";

async function request(pathname, options = {}) {
  return fetch(`${baseUrl}${pathname}`, options);
}

before(async () => {
  temporaryRoot = await fs.promises.mkdtemp(
    path.join(os.tmpdir(), "inkshelf-history-test-"),
  );
  const comicsDir = path.join(temporaryRoot, "comics");
  const dataDir = path.join(temporaryRoot, "data");
  const folder = path.join(comicsDir, "历史测试");
  await fs.promises.mkdir(folder, { recursive: true });
  await fs.promises.writeFile(path.join(folder, "001.svg"), svgPage("01"));
  await fs.promises.writeFile(path.join(folder, "002.svg"), svgPage("02"));
  await fs.promises.writeFile(path.join(folder, "003.svg"), svgPage("03"));
  runtime = createApp({
    comicsDir,
    dataDir,
    appUser: "reader",
    appPassword: "secret",
  });
  await runtime.library.scan();
  comicId = runtime.library.comics[0].id;
  await new Promise((resolve) => runtime.server.listen(0, "127.0.0.1", resolve));
  baseUrl = `http://127.0.0.1:${runtime.server.address().port}`;
});

after(async () => {
  await new Promise((resolve) => runtime.server.close(resolve));
  await fs.promises.rm(temporaryRoot, { recursive: true, force: true });
});

test("reading progress creates, updates and sorts history entries", async () => {
  const empty = await request(`/api/history?clientId=${clientId}`, {
    headers: authHeaders,
  });
  assert.equal(empty.status, 200);
  assert.deepEqual((await empty.json()).history, []);

  for (const page of [0, 2]) {
    const response = await request("/api/progress", {
      method: "PUT",
      headers: { ...authHeaders, "Content-Type": "application/json" },
      body: JSON.stringify({
        clientId,
        comicId,
        page,
        total: 3,
      }),
    });
    assert.equal(response.status, 200);
    const payload = await response.json();
    assert.equal(payload.historyEntry.page, page);
  }

  const historyResponse = await request(`/api/history?clientId=${clientId}`, {
    headers: authHeaders,
  });
  assert.equal(historyResponse.status, 200);
  const { history } = await historyResponse.json();
  assert.equal(history.length, 1);
  assert.equal(history[0].comicId, comicId);
  assert.equal(history[0].page, 2);
  assert.equal(history[0].total, 3);
  assert.equal(history[0].readCount, 1);
  assert.ok(Date.parse(history[0].firstReadAt));
  assert.ok(Date.parse(history[0].lastReadAt));
});

test("history entries can be removed without resetting reading progress", async () => {
  const remove = await request(
    `/api/history/${comicId}?clientId=${clientId}`,
    { method: "DELETE", headers: authHeaders },
  );
  assert.equal(remove.status, 200);
  assert.deepEqual((await remove.json()).history, []);

  const state = await (
    await request(`/api/state?clientId=${clientId}`, {
      headers: authHeaders,
    })
  ).json();
  assert.equal(state.progress[comicId].page, 2);
  assert.deepEqual(state.history, {});

  await request("/api/progress", {
    method: "PUT",
    headers: { ...authHeaders, "Content-Type": "application/json" },
    body: JSON.stringify({ clientId, comicId, page: 1, total: 3 }),
  });
  const clear = await request(`/api/history?clientId=${clientId}`, {
    method: "DELETE",
    headers: authHeaders,
  });
  assert.equal(clear.status, 200);
  assert.deepEqual((await clear.json()).history, []);
});

test("legacy progress entries are backfilled into history on load", async () => {
  const dataDir = path.join(temporaryRoot, "legacy-data");
  await fs.promises.mkdir(dataDir, { recursive: true });
  const updatedAt = "2026-01-02T03:04:05.000Z";
  await fs.promises.writeFile(
    path.join(dataDir, "reading-state.json"),
    JSON.stringify({
      version: 1,
      clients: {
        "legacy-client": {
          progress: {
            [comicId]: { page: 1, total: 3, updatedAt },
          },
          favorites: {},
        },
      },
    }),
  );
  const store = new ReadingStore(dataDir);
  const history = store.getHistory("legacy-client");
  assert.equal(history.length, 1);
  assert.equal(history[0].page, 1);
  assert.equal(history[0].readCount, 1);
  assert.equal(history[0].lastReadAt, updatedAt);
});

test("concurrent progress writes are serialized and leave valid JSON", async () => {
  const dataDir = path.join(temporaryRoot, "concurrent-reading-data");
  const store = new ReadingStore(dataDir);
  await Promise.all(
    Array.from({ length: 25 }, (_, page) =>
      store.setProgress("concurrent-client", comicId, page, 25),
    ),
  );
  const reloaded = new ReadingStore(dataDir);
  const state = reloaded.get("concurrent-client");
  assert.equal(state.progress[comicId].page, 24);
  assert.equal(state.progress[comicId].total, 25);
});
