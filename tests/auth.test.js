const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { after, before, test } = require("node:test");
const { createApp } = require("../src/app");
const { AuthStore } = require("../src/auth");

function svgPage(label) {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="600" height="900"><rect width="600" height="900" fill="#243447"/><text x="300" y="450" fill="#fff" font-size="72" text-anchor="middle">${label}</text></svg>`;
}

function cookieFrom(response) {
  const header = response.headers.get("set-cookie") || "";
  return header.split(";")[0];
}

let temporaryRoot;
let runtime;
let baseUrl;
let adminCookie;
let series;

async function request(pathname, options = {}) {
  return fetch(`${baseUrl}${pathname}`, options);
}

async function jsonRequest(pathname, options = {}) {
  return request(pathname, {
    ...options,
    headers: {
      "Content-Type": "application/json",
      ...(options.headers || {}),
    },
  });
}

before(async () => {
  temporaryRoot = await fs.promises.mkdtemp(
    path.join(os.tmpdir(), "inkshelf-auth-test-"),
  );
  const comicsDir = path.join(temporaryRoot, "comics");
  const dataDir = path.join(temporaryRoot, "data");
  for (const name of ["漫画甲", "漫画乙"]) {
    const folder = path.join(comicsDir, name);
    await fs.promises.mkdir(folder, { recursive: true });
    await fs.promises.writeFile(
      path.join(folder, "001.svg"),
      svgPage(`${name} 01`),
    );
  }
  runtime = createApp({
    comicsDir,
    dataDir,
    appUser: "admin",
    appPassword: "",
  });
  await runtime.library.scan();
  await new Promise((resolve) => runtime.server.listen(0, "127.0.0.1", resolve));
  baseUrl = `http://127.0.0.1:${runtime.server.address().port}`;
});

after(async () => {
  await new Promise((resolve) => runtime.server.close(resolve));
  await fs.promises.rm(temporaryRoot, { recursive: true, force: true });
});

test("account mode serves the login shell publicly and protects APIs", async () => {
  const page = await request("/");
  assert.equal(page.status, 200);
  assert.match(await page.text(), /InkShelf|书架/);

  const status = await (await request("/api/auth/status")).json();
  assert.equal(status.mode, "accounts");
  assert.equal(status.setupRequired, true);
  assert.equal(status.authenticated, false);

  const protectedResponse = await request("/api/series");
  assert.equal(protectedResponse.status, 401);
  assert.equal((await protectedResponse.json()).code, "AUTH_REQUIRED");
});

test("first-run setup creates an administrator and session", async () => {
  const setup = await jsonRequest("/api/auth/setup", {
    method: "POST",
    body: JSON.stringify({
      username: "adminuser",
      displayName: "管理员",
      password: "adminpass",
    }),
  });
  assert.equal(setup.status, 200);
  adminCookie = cookieFrom(setup);
  assert.match(adminCookie, /^inkshelf_session=/);
  const payload = await setup.json();
  assert.equal(payload.user.username, "adminuser");
  assert.equal(payload.user.isAdmin, true);
  assert.equal(payload.setupRequired, false);

  const libraryResponse = await request("/api/series", {
    headers: { Cookie: adminCookie },
  });
  assert.equal(libraryResponse.status, 200);
  series = (await libraryResponse.json()).series;
  assert.equal(series.length, 2);

  const duplicateSetup = await jsonRequest("/api/auth/setup", {
    method: "POST",
    body: JSON.stringify({
      username: "second",
      password: "anotherpass",
    }),
  });
  assert.equal(duplicateSetup.status, 409);
});

test("passwords are verified and logout revokes the session", async () => {
  const wrong = await jsonRequest("/api/auth/login", {
    method: "POST",
    body: JSON.stringify({ username: "adminuser", password: "wrongpass" }),
  });
  assert.equal(wrong.status, 401);

  const login = await jsonRequest("/api/auth/login", {
    method: "POST",
    body: JSON.stringify({ username: "adminuser", password: "adminpass" }),
  });
  assert.equal(login.status, 200);
  const loginCookie = cookieFrom(login);
  const me = await request("/api/auth/me", {
    headers: { Cookie: loginCookie },
  });
  assert.equal(me.status, 200);
  assert.equal((await me.json()).user.username, "adminuser");

  const logout = await jsonRequest("/api/auth/logout", {
    method: "POST",
    headers: { Cookie: loginCookie },
    body: "{}",
  });
  assert.equal(logout.status, 200);
  assert.match(logout.headers.get("set-cookie"), /Max-Age=0/);
  const afterLogout = await request("/api/series", {
    headers: { Cookie: loginCookie },
  });
  assert.equal(afterLogout.status, 401);
});

test("user groups restrict library, state and downloads", async () => {
  const allowedSeries = series[0];
  const deniedSeries = series[1];
  const groupResponse = await jsonRequest("/api/groups", {
    method: "POST",
    headers: { Cookie: adminCookie },
    body: JSON.stringify({
      name: "限定读者",
      description: "只能阅读漫画甲",
      allAccess: false,
      seriesIds: [allowedSeries.id],
    }),
  });
  assert.equal(groupResponse.status, 201);
  const group = (await groupResponse.json()).group;

  const userResponse = await jsonRequest("/api/users", {
    method: "POST",
    headers: { Cookie: adminCookie },
    body: JSON.stringify({
      username: "reader01",
      displayName: "普通读者",
      password: "readerpass",
      groupIds: [group.id],
      isAdmin: false,
    }),
  });
  assert.equal(userResponse.status, 201);
  const user = (await userResponse.json()).user;
  assert.equal(user.isAdmin, false);

  const login = await jsonRequest("/api/auth/login", {
    method: "POST",
    body: JSON.stringify({ username: "reader01", password: "readerpass" }),
  });
  assert.equal(login.status, 200);
  const readerCookie = cookieFrom(login);
  const readerAuth = await login.json();

  const visible = await (
    await request("/api/series", { headers: { Cookie: readerCookie } })
  ).json();
  assert.deepEqual(
    visible.series.map((item) => item.id),
    [allowedSeries.id],
  );

  const allowedDownload = await request(
    `/api/series/${allowedSeries.id}/download`,
    { headers: { Cookie: readerCookie } },
  );
  assert.equal(allowedDownload.status, 200);
  await allowedDownload.arrayBuffer();

  const deniedDownload = await request(
    `/api/series/${deniedSeries.id}/download`,
    { headers: { Cookie: readerCookie } },
  );
  assert.equal(deniedDownload.status, 403);

  const scan = await jsonRequest("/api/scan", {
    method: "POST",
    headers: { Cookie: readerCookie },
    body: "{}",
  });
  assert.equal(scan.status, 403);

  const ownClient = `inkshelf-${readerAuth.user.id}`;
  const ownState = await request(
    `/api/state?clientId=${encodeURIComponent(ownClient)}`,
    { headers: { Cookie: readerCookie } },
  );
  assert.equal(ownState.status, 200);
  const foreignState = await request(
    "/api/state?clientId=someone-else",
    { headers: { Cookie: readerCookie } },
  );
  assert.equal(foreignState.status, 403);

  const expandedGroup = await jsonRequest(`/api/groups/${group.id}`, {
    method: "PUT",
    headers: { Cookie: adminCookie },
    body: JSON.stringify({
      name: group.name,
      description: group.description,
      allAccess: true,
      seriesIds: [],
    }),
  });
  assert.equal(expandedGroup.status, 200);
  const expandedVisible = await (
    await request("/api/series", { headers: { Cookie: readerCookie } })
  ).json();
  assert.equal(expandedVisible.series.length, 2);

  const changedPassword = await jsonRequest(`/api/users/${user.id}`, {
    method: "PUT",
    headers: { Cookie: adminCookie },
    body: JSON.stringify({ password: "newreaderpass" }),
  });
  assert.equal(changedPassword.status, 200);
  const revokedSession = await request("/api/auth/me", {
    headers: { Cookie: readerCookie },
  });
  assert.equal(revokedSession.status, 401);
  const oldPassword = await jsonRequest("/api/auth/login", {
    method: "POST",
    body: JSON.stringify({ username: "reader01", password: "readerpass" }),
  });
  assert.equal(oldPassword.status, 401);
  const newPassword = await jsonRequest("/api/auth/login", {
    method: "POST",
    body: JSON.stringify({ username: "reader01", password: "newreaderpass" }),
  });
  assert.equal(newPassword.status, 200);
});

test("repeated failed logins are rate limited with Retry-After", async () => {
  const created = await jsonRequest("/api/users", {
    method: "POST",
    headers: { Cookie: adminCookie },
    body: JSON.stringify({
      username: "ratelimit01",
      displayName: "限速测试",
      password: "correctpass",
      groupIds: [],
      isAdmin: false,
    }),
  });
  assert.equal(created.status, 201);

  for (let attempt = 0; attempt < 5; attempt += 1) {
    const failed = await jsonRequest("/api/auth/login", {
      method: "POST",
      body: JSON.stringify({
        username: "ratelimit01",
        password: "wrongpass",
      }),
    });
    assert.equal(failed.status, 401);
  }

  const blocked = await jsonRequest("/api/auth/login", {
    method: "POST",
    body: JSON.stringify({
      username: "ratelimit01",
      password: "correctpass",
    }),
  });
  assert.equal(blocked.status, 429);
  assert.ok(Number(blocked.headers.get("retry-after")) > 0);
});

test("corrupted authentication data fails closed", async () => {
  const root = await fs.promises.mkdtemp(
    path.join(os.tmpdir(), "inkshelf-corrupt-auth-"),
  );
  try {
    const dataDir = path.join(root, "data");
    await fs.promises.mkdir(dataDir, { recursive: true });
    await fs.promises.writeFile(
      path.join(dataDir, "auth.json"),
      "{not valid json",
      "utf8",
    );
    assert.throws(
      () =>
        createApp({
          comicsDir: path.join(root, "comics"),
          dataDir,
          appUser: "admin",
          appPassword: "",
        }),
      /认证数据无法加载/,
    );
  } finally {
    await fs.promises.rm(root, { recursive: true, force: true });
  }
});

test("concurrent setup only creates one administrator", async () => {
  const root = await fs.promises.mkdtemp(
    path.join(os.tmpdir(), "inkshelf-concurrent-setup-"),
  );
  try {
    const store = new AuthStore(root);
    const results = await Promise.allSettled([
      store.setup({ username: "adminone", password: "passwordone" }),
      store.setup({ username: "admintwo", password: "passwordtwo" }),
    ]);
    assert.equal(results.filter((result) => result.status === "fulfilled").length, 1);
    assert.equal(results.filter((result) => result.status === "rejected").length, 1);
    assert.equal(results.find((result) => result.status === "rejected").reason.statusCode, 409);
    assert.equal(new AuthStore(root).data.users.length, 1);
  } finally {
    await fs.promises.rm(root, { recursive: true, force: true });
  }
});

test("concurrent creation of the same username is serialized", async () => {
  const root = await fs.promises.mkdtemp(
    path.join(os.tmpdir(), "inkshelf-concurrent-user-"),
  );
  try {
    const store = new AuthStore(root);
    await store.setup({ username: "adminone", password: "passwordone" });
    const results = await Promise.allSettled([
      store.createUser({ username: "duplicate", password: "passwordone" }),
      store.createUser({ username: "duplicate", password: "passwordtwo" }),
    ]);
    assert.equal(results.filter((result) => result.status === "fulfilled").length, 1);
    assert.equal(results.find((result) => result.status === "rejected").reason.statusCode, 409);
    assert.equal(new AuthStore(root).data.users.length, 2);
  } finally {
    await fs.promises.rm(root, { recursive: true, force: true });
  }
});

test("the last administrator and current account are protected", async () => {
  const users = await (
    await request("/api/users", { headers: { Cookie: adminCookie } })
  ).json();
  const admin = users.users.find((user) => user.username === "adminuser");

  const demote = await jsonRequest(`/api/users/${admin.id}`, {
    method: "PUT",
    headers: { Cookie: adminCookie },
    body: JSON.stringify({ isAdmin: false }),
  });
  assert.equal(demote.status, 400);

  const removeSelf = await request(`/api/users/${admin.id}`, {
    method: "DELETE",
    headers: { Cookie: adminCookie },
  });
  assert.equal(removeSelf.status, 400);
});
