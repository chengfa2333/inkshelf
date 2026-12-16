const crypto = require("node:crypto");
const fs = require("node:fs");
const path = require("node:path");
const { promisify } = require("node:util");
const { AtomicJsonWriter } = require("./atomic-json");

const USERNAME_PATTERN = /^[A-Za-z0-9][A-Za-z0-9_.-]{2,31}$/;
const ID_PATTERN = /^[a-f0-9]{16}$/;
const SERIES_ID_PATTERN = /^[a-f0-9]{24}$/;
const SESSION_TTL_MS = 30 * 24 * 60 * 60 * 1000;
const scryptAsync = promisify(crypto.scrypt);

function isPlainObject(value) {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}

function fail(message, statusCode = 400) {
  const error = new Error(message);
  error.statusCode = statusCode;
  throw error;
}

function hashPassword(password, salt = crypto.randomBytes(16).toString("hex")) {
  const derived = crypto.scryptSync(password, salt, 64).toString("hex");
  return `${salt}:${derived}`;
}

function verifyPassword(password, stored) {
  if (typeof stored !== "string" || !stored.includes(":")) {
    return false;
  }
  const [salt, expectedHex] = stored.split(":");
  if (!salt || !/^[a-f0-9]{128}$/i.test(expectedHex || "")) {
    return false;
  }
  const actual = crypto.scryptSync(password, salt, 64);
  const expected = Buffer.from(expectedHex, "hex");
  return actual.length === expected.length && crypto.timingSafeEqual(actual, expected);
}

async function hashPasswordAsync(password, salt = crypto.randomBytes(16).toString("hex")) {
  const derived = (await scryptAsync(password, salt, 64)).toString("hex");
  return `${salt}:${derived}`;
}

async function verifyPasswordAsync(password, stored) {
  if (typeof stored !== "string" || !stored.includes(":")) {
    return false;
  }
  const [salt, expectedHex] = stored.split(":");
  if (!salt || !/^[a-f0-9]{128}$/i.test(expectedHex || "")) {
    return false;
  }
  const actual = await scryptAsync(password, salt, 64);
  const expected = Buffer.from(expectedHex, "hex");
  return actual.length === expected.length && crypto.timingSafeEqual(actual, expected);
}

function publicUser(user) {
  return {
    id: user.id,
    username: user.username,
    displayName: user.displayName,
    isAdmin: Boolean(user.isAdmin),
    groupIds: [...user.groupIds],
    createdAt: user.createdAt,
    updatedAt: user.updatedAt,
  };
}

function validatePassword(password) {
  if (typeof password !== "string" || password.length < 8) {
    fail("密码至少需要 8 个字符");
  }
  if (password.length > 128) {
    fail("密码不能超过 128 个字符");
  }
  return password;
}

class AuthStore {
  constructor(dataDir) {
    this.dataDir = dataDir;
    this.filePath = path.join(dataDir, "auth.json");
    this.writer = new AtomicJsonWriter(this.filePath);
    this.data = { version: 1, users: [], groups: [], sessions: [] };
    this.dummyPasswordHash = hashPassword("inkshelf-invalid-password");
    this.writeQueue = Promise.resolve();
    this.load();
  }

  withWriteLock(operation) {
    const run = this.writeQueue.then(operation, operation);
    this.writeQueue = run.then(
      () => undefined,
      () => undefined,
    );
    return run;
  }

  load() {
    fs.mkdirSync(this.dataDir, { recursive: true });
    try {
      const parsed = JSON.parse(fs.readFileSync(this.filePath, "utf8"));
      if (
        !parsed ||
        parsed.version !== 1 ||
        !Array.isArray(parsed.users) ||
        !Array.isArray(parsed.groups) ||
        !Array.isArray(parsed.sessions)
      ) {
        throw new Error("数据结构或版本无效");
      }
      this.data = parsed;
    } catch (error) {
      if (error.code === "ENOENT") {
        return;
      }
      throw new Error(
        `认证数据无法加载，请检查或恢复 ${this.filePath}：${error.message}`,
      );
    }
    const now = Date.now();
    const activeSessions = this.data.sessions.filter(
      (session) =>
        session &&
        typeof session.tokenHash === "string" &&
        Date.parse(session.expiresAt || 0) > now,
    );
    if (activeSessions.length !== this.data.sessions.length) {
      this.data.sessions = activeSessions;
      this.save().catch((error) => {
        console.error(`Authentication data migration failed: ${error.message}`);
      });
    }
  }

  save() {
    return this.writer.write(this.data);
  }

  flush() {
    return this.writer.flush();
  }

  setupRequired() {
    return this.data.users.length === 0;
  }

  statusFor(user) {
    return {
      mode: "accounts",
      setupRequired: this.setupRequired(),
      authenticated: Boolean(user),
      user: user ? publicUser(user) : null,
      counts: {
        users: this.data.users.length,
        groups: this.data.groups.length,
      },
    };
  }

  async createSession(user) {
    const token = crypto.randomBytes(32).toString("hex");
    const tokenHash = crypto.createHash("sha256").update(token).digest("hex");
    const expiresAt = new Date(Date.now() + SESSION_TTL_MS).toISOString();
    this.data.sessions.push({
      tokenHash,
      userId: user.id,
      createdAt: new Date().toISOString(),
      expiresAt,
    });
    this.data.sessions = this.data.sessions.slice(-500);
    await this.save();
    return { token, expiresAt };
  }

  authenticateToken(token) {
    if (typeof token !== "string" || !/^[a-f0-9]{64}$/i.test(token)) {
      return null;
    }
    const tokenHash = crypto.createHash("sha256").update(token).digest("hex");
    const session = this.data.sessions.find((item) => item.tokenHash === tokenHash);
    if (!session) {
      return null;
    }
    if (Date.parse(session.expiresAt || 0) <= Date.now()) {
      this.data.sessions = this.data.sessions.filter(
        (item) => item.tokenHash !== tokenHash,
      );
      this.save().catch((error) => {
        console.error(`Expired session cleanup failed: ${error.message}`);
      });
      return null;
    }
    const user = this.data.users.find((item) => item.id === session.userId);
    return user ? publicUser(user) : null;
  }

  async revokeToken(token) {
    if (typeof token !== "string") {
      return;
    }
    const tokenHash = crypto.createHash("sha256").update(token).digest("hex");
    const next = this.data.sessions.filter((item) => item.tokenHash !== tokenHash);
    if (next.length !== this.data.sessions.length) {
      this.data.sessions = next;
      await this.save();
    }
  }

  normalizeUsername(value) {
    const username = String(value || "").trim();
    if (!USERNAME_PATTERN.test(username)) {
      fail("用户名需为 3–32 位字母、数字、点、下划线或连字符");
    }
    const duplicate = this.data.users.find(
      (user) => user.username.toLocaleLowerCase() === username.toLocaleLowerCase(),
    );
    if (duplicate) {
      fail("用户名已存在", 409);
    }
    return username;
  }

  normalizeDisplayName(value, fallback) {
    const displayName = String(value || "").trim() || fallback;
    if (displayName.length > 40) {
      fail("显示名称不能超过 40 个字符");
    }
    return displayName;
  }

  setup(input) {
    return this.withWriteLock(() => this.setupUnlocked(input));
  }

  async setupUnlocked(input) {
    if (!this.setupRequired()) {
      fail("系统已经完成初始化", 409);
    }
    if (!isPlainObject(input)) {
      fail("初始化信息无效");
    }
    const username = this.normalizeUsername(input.username);
    const password = validatePassword(input.password);
    const displayName = this.normalizeDisplayName(input.displayName, username);
    const now = new Date().toISOString();
    const adminGroup = {
      id: crypto.randomBytes(8).toString("hex"),
      name: "管理员",
      description: "拥有全部漫画访问权与系统管理权限",
      allAccess: true,
      seriesIds: [],
      system: true,
      createdAt: now,
      updatedAt: now,
    };
    const readerGroup = {
      id: crypto.randomBytes(8).toString("hex"),
      name: "普通读者",
      description: "默认可阅读全部漫画，可在用户组管理中调整",
      allAccess: true,
      seriesIds: [],
      system: false,
      createdAt: now,
      updatedAt: now,
    };
    const user = {
      id: crypto.randomBytes(8).toString("hex"),
      username,
      displayName,
      isAdmin: true,
      groupIds: [adminGroup.id, readerGroup.id],
      passwordHash: await hashPasswordAsync(password),
      createdAt: now,
      updatedAt: now,
    };
    this.data.groups = [adminGroup, readerGroup];
    this.data.users = [user];
    const session = await this.createSession(user);
    return { user: publicUser(user), session };
  }

  async login(usernameValue, password) {
    const username = String(usernameValue || "").trim();
    const user = this.data.users.find(
      (item) => item.username.toLocaleLowerCase() === username.toLocaleLowerCase(),
    );
    const valid = await verifyPasswordAsync(
      String(password || ""),
      user?.passwordHash || this.dummyPasswordHash,
    );
    if (!user || !valid) {
      fail("用户名或密码错误", 401);
    }
    return {
      user: publicUser(user),
      session: await this.createSession(user),
    };
  }

  listGroups() {
    return this.data.groups.map((group) => ({ ...group, seriesIds: [...group.seriesIds] }));
  }

  getGroup(id) {
    return this.data.groups.find((group) => group.id === id) || null;
  }

  normalizeGroup(input, validSeriesIds, existing = null) {
    if (!isPlainObject(input)) {
      fail("用户组信息无效");
    }
    const name = String(input.name || "").trim();
    if (!name || name.length > 40) {
      fail("用户组名称需为 1–40 个字符");
    }
    const duplicate = this.data.groups.find(
      (group) =>
        group.id !== existing?.id &&
        group.name.toLocaleLowerCase() === name.toLocaleLowerCase(),
    );
    if (duplicate) {
      fail("用户组名称已存在", 409);
    }
    const description = String(input.description || "").trim();
    if (description.length > 200) {
      fail("用户组说明不能超过 200 个字符");
    }
    const allAccess = existing?.system ? true : Boolean(input.allAccess);
    if (!Array.isArray(input.seriesIds || [])) {
      fail("漫画权限必须是数组");
    }
    const rawSeriesIds = input.seriesIds || [];
    const seriesIds = [
      ...new Set(
        rawSeriesIds.map((id) => {
          if (!SERIES_ID_PATTERN.test(String(id)) || !validSeriesIds.has(id)) {
            fail("用户组包含不存在的漫画");
          }
          return id;
        }),
      ),
    ];
    return {
      name,
      description,
      allAccess,
      seriesIds: allAccess ? [] : seriesIds,
    };
  }

  async createGroup(input, validSeriesIds) {
    const now = new Date().toISOString();
    const normalized = this.normalizeGroup(input, validSeriesIds);
    const group = {
      id: crypto.randomBytes(8).toString("hex"),
      ...normalized,
      system: false,
      createdAt: now,
      updatedAt: now,
    };
    this.data.groups.push(group);
    await this.save();
    return { ...group, seriesIds: [...group.seriesIds] };
  }

  async updateGroup(id, input, validSeriesIds) {
    const index = this.data.groups.findIndex((group) => group.id === id);
    if (index < 0) {
      fail("用户组不存在", 404);
    }
    const existing = this.data.groups[index];
    const normalized = this.normalizeGroup(input, validSeriesIds, existing);
    this.data.groups[index] = {
      ...existing,
      ...normalized,
      updatedAt: new Date().toISOString(),
    };
    await this.save();
    return { ...this.data.groups[index], seriesIds: [...this.data.groups[index].seriesIds] };
  }

  async deleteGroup(id) {
    const group = this.getGroup(id);
    if (!group) {
      fail("用户组不存在", 404);
    }
    if (group.system) {
      fail("系统内置的管理员组不能删除");
    }
    this.data.groups = this.data.groups.filter((item) => item.id !== id);
    for (const user of this.data.users) {
      user.groupIds = user.groupIds.filter((groupId) => groupId !== id);
    }
    await this.save();
  }

  normalizeGroupIds(value) {
    if (!Array.isArray(value)) {
      fail("用户组列表无效");
    }
    const groupIds = [...new Set(value.map((id) => String(id)))];
    for (const groupId of groupIds) {
      if (!this.getGroup(groupId)) {
        fail("用户组不存在");
      }
    }
    return groupIds;
  }

  listUsers() {
    return this.data.users.map(publicUser);
  }

  getUser(id) {
    return this.data.users.find((user) => user.id === id) || null;
  }

  createUser(input) {
    return this.withWriteLock(() => this.createUserUnlocked(input));
  }

  async createUserUnlocked(input) {
    if (!isPlainObject(input)) {
      fail("用户信息无效");
    }
    const username = this.normalizeUsername(input.username);
    const password = validatePassword(input.password);
    const displayName = this.normalizeDisplayName(input.displayName, username);
    const groupIds = this.normalizeGroupIds(input.groupIds || []);
    const isAdmin = Boolean(input.isAdmin);
    if (isAdmin) {
      const adminGroup = this.data.groups.find((group) => group.system);
      if (adminGroup && !groupIds.includes(adminGroup.id)) {
        groupIds.unshift(adminGroup.id);
      }
    }
    const now = new Date().toISOString();
    const user = {
      id: crypto.randomBytes(8).toString("hex"),
      username,
      displayName,
      isAdmin,
      groupIds,
      passwordHash: await hashPasswordAsync(password),
      createdAt: now,
      updatedAt: now,
    };
    this.data.users.push(user);
    await this.save();
    return publicUser(user);
  }

  updateUser(id, input, actorId, keepToken = "") {
    return this.withWriteLock(() =>
      this.updateUserUnlocked(id, input, actorId, keepToken),
    );
  }

  async updateUserUnlocked(id, input, actorId, keepToken = "") {
    const index = this.data.users.findIndex((user) => user.id === id);
    if (index < 0) {
      fail("用户不存在", 404);
    }
    if (!isPlainObject(input)) {
      fail("用户信息无效");
    }
    const existing = this.data.users[index];
    const isAdmin =
      input.isAdmin === undefined ? existing.isAdmin : Boolean(input.isAdmin);
    const adminCount = this.data.users.filter((user) => user.isAdmin).length;
    if (existing.isAdmin && !isAdmin && adminCount <= 1) {
      fail("系统至少需要保留一名管理员");
    }
    if (id === actorId && !isAdmin) {
      fail("不能取消当前登录账号的管理员权限");
    }
    let groupIds =
      input.groupIds === undefined
        ? [...existing.groupIds]
        : this.normalizeGroupIds(input.groupIds);
    if (isAdmin) {
      const adminGroup = this.data.groups.find((group) => group.system);
      if (adminGroup && !groupIds.includes(adminGroup.id)) {
        groupIds.unshift(adminGroup.id);
      }
    }
    const displayName =
      input.displayName === undefined
        ? existing.displayName
        : this.normalizeDisplayName(input.displayName, existing.username);
    const updated = {
      ...existing,
      displayName,
      isAdmin,
      groupIds,
      updatedAt: new Date().toISOString(),
    };
    let passwordChanged = false;
    if (input.password !== undefined && input.password !== "") {
      updated.passwordHash = await hashPasswordAsync(validatePassword(input.password));
      passwordChanged = true;
    }
    this.data.users[index] = updated;
    if (passwordChanged) {
      const keepTokenHash = keepToken
        ? crypto.createHash("sha256").update(keepToken).digest("hex")
        : "";
      this.data.sessions = this.data.sessions.filter(
        (session) => session.userId !== id || session.tokenHash === keepTokenHash,
      );
    }
    await this.save();
    return publicUser(updated);
  }

  async deleteUser(id, actorId) {
    const user = this.getUser(id);
    if (!user) {
      fail("用户不存在", 404);
    }
    if (id === actorId) {
      fail("不能删除当前登录账号");
    }
    if (user.isAdmin && this.data.users.filter((item) => item.isAdmin).length <= 1) {
      fail("系统至少需要保留一名管理员");
    }
    this.data.users = this.data.users.filter((item) => item.id !== id);
    this.data.sessions = this.data.sessions.filter((session) => session.userId !== id);
    await this.save();
  }

  allowedSeriesIds(user) {
    if (!user || user.isAdmin) {
      return null;
    }
    const allowed = new Set();
    for (const groupId of user.groupIds || []) {
      const group = this.getGroup(groupId);
      if (!group) {
        continue;
      }
      if (group.allAccess) {
        return null;
      }
      for (const seriesId of group.seriesIds) {
        allowed.add(seriesId);
      }
    }
    return allowed;
  }

  canAccessSeries(user, seriesId) {
    const allowed = this.allowedSeriesIds(user);
    return allowed === null || allowed.has(seriesId);
  }
}

class LoginRateLimiter {
  constructor({
    maxFailures = 5,
    windowMs = 15 * 60 * 1000,
    blockMs = 15 * 60 * 1000,
  } = {}) {
    this.maxFailures = maxFailures;
    this.windowMs = windowMs;
    this.blockMs = blockMs;
    this.entries = new Map();
  }

  check(key) {
    const entry = this.entries.get(key);
    if (!entry) {
      return;
    }
    const now = Date.now();
    if (entry.blockedUntil && entry.blockedUntil > now) {
      const error = new Error("登录尝试过于频繁，请稍后再试");
      error.statusCode = 429;
      error.retryAfterSeconds = Math.max(1, Math.ceil((entry.blockedUntil - now) / 1000));
      throw error;
    }
    if (entry.blockedUntil || now - entry.firstFailureAt > this.windowMs) {
      this.entries.delete(key);
    }
  }

  recordFailure(key) {
    const now = Date.now();
    let entry = this.entries.get(key);
    if (!entry || now - entry.firstFailureAt > this.windowMs) {
      entry = { failures: 0, firstFailureAt: now, blockedUntil: 0 };
    }
    entry.failures += 1;
    if (entry.failures >= this.maxFailures) {
      entry.blockedUntil = now + this.blockMs;
    }
    this.entries.set(key, entry);
    if (this.entries.size > 5000) {
      for (const [storedKey, stored] of this.entries) {
        if (
          (stored.blockedUntil && stored.blockedUntil <= now) ||
          (!stored.blockedUntil && now - stored.firstFailureAt > this.windowMs)
        ) {
          this.entries.delete(storedKey);
        }
      }
    }
  }

  recordSuccess(key) {
    this.entries.delete(key);
  }
}

module.exports = {
  AuthStore,
  ID_PATTERN,
  LoginRateLimiter,
  publicUser,
};
