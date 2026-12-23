const assert = require("node:assert/strict");
const { test } = require("node:test");
const {
  checkForUpdates,
  compareVersions,
  parseVersion,
  triggerWatchtowerUpdate,
} = require("../src/update-checker");

test("semantic versions are parsed and compared", () => {
  assert.deepEqual(parseVersion("v2.16.1"), [2, 16, 1]);
  assert.ok(compareVersions("2.16.1", "2.16.0") > 0);
  assert.equal(compareVersions("2.16.0", "2.16.0"), 0);
  assert.ok(compareVersions("2.15.9", "2.16.0") < 0);
  assert.throws(() => parseVersion("latest"), /无效版本号/);
});

test("update checker reports when a newer version is available", async () => {
  const result = await checkForUpdates({
    currentVersion: "2.16.0",
    now: () => new Date("2026-12-16T00:00:00.000Z"),
    fetchImpl: async () => ({
      ok: true,
      json: async () => ({ version: "2.17.0" }),
    }),
  });
  assert.equal(result.currentVersion, "2.16.0");
  assert.equal(result.latestVersion, "2.17.0");
  assert.equal(result.updateAvailable, true);
  assert.equal(result.checkedAt, "2026-12-16T00:00:00.000Z");
});

test("update checker reports current version when up to date", async () => {
  const result = await checkForUpdates({
    currentVersion: "2.16.0",
    fetchImpl: async () => ({
      ok: true,
      json: async () => ({ version: "2.16.0" }),
    }),
  });
  assert.equal(result.updateAvailable, false);
});

test("update checker surfaces HTTP errors", async () => {
  await assert.rejects(
    () =>
      checkForUpdates({
        currentVersion: "2.16.0",
        fetchImpl: async () => ({ ok: false, status: 503 }),
      }),
    /HTTP 503/,
  );
});

test("triggerWatchtowerUpdate requires a configured token", async () => {
  await assert.rejects(
    () => triggerWatchtowerUpdate({ token: "" }),
    (error) => error.statusCode === 501 && /WATCHTOWER_HTTP_API_TOKEN/.test(error.message),
  );
});

test("triggerWatchtowerUpdate posts bearer token to Watchtower HTTP API", async () => {
  let capturedUrl = "";
  let capturedOptions = null;
  const result = await triggerWatchtowerUpdate({
    triggerUrl: "http://watchtower:8080/v1/update",
    token: "secret-token",
    now: () => new Date("2026-12-23T14:00:00.000Z"),
    fetchImpl: async (url, options) => {
      capturedUrl = url;
      capturedOptions = options;
      return { ok: true, status: 200 };
    },
  });
  assert.equal(capturedUrl, "http://watchtower:8080/v1/update");
  assert.equal(capturedOptions.method, "POST");
  assert.equal(capturedOptions.headers.Authorization, "Bearer secret-token");
  assert.equal(result.triggered, true);
  assert.equal(result.triggeredAt, "2026-12-23T14:00:00.000Z");
});

test("triggerWatchtowerUpdate surfaces HTTP errors", async () => {
  await assert.rejects(
    () =>
      triggerWatchtowerUpdate({
        triggerUrl: "http://watchtower:8080/v1/update",
        token: "wrong-token",
        fetchImpl: async () => ({ ok: false, status: 401 }),
      }),
    (error) => error.statusCode === 502 && /HTTP 401/.test(error.message),
  );
});
