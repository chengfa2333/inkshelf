const fs = require("node:fs");
const path = require("node:path");

const CLIENT_ID_PATTERN = /^[A-Za-z0-9_-]{8,96}$/;
const COMIC_ID_PATTERN = /^[a-f0-9]{24}$/;

function emptyClient() {
  return {
    progress: {},
    favorites: {},
    history: {},
  };
}

function isPlainObject(value) {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}

class ReadingStore {
  constructor(dataDir) {
    this.dataDir = dataDir;
    this.filePath = path.join(dataDir, "reading-state.json");
    this.data = { version: 1, clients: {} };
    this.load();
  }

  load() {
    fs.mkdirSync(this.dataDir, { recursive: true });
    try {
      const parsed = JSON.parse(fs.readFileSync(this.filePath, "utf8"));
      if (parsed && parsed.version === 1 && isPlainObject(parsed.clients)) {
        this.data = parsed;
        let migrated = false;
        for (const client of Object.values(this.data.clients)) {
          if (!isPlainObject(client)) {
            continue;
          }
          if (!isPlainObject(client.history)) {
            client.history = {};
            migrated = true;
          }
          if (isPlainObject(client.progress)) {
            for (const [comicId, progress] of Object.entries(client.progress)) {
              if (
                COMIC_ID_PATTERN.test(comicId) &&
                isPlainObject(progress) &&
                Number.isInteger(progress.page) &&
                Number.isInteger(progress.total) &&
                progress.total > 0 &&
                !isPlainObject(client.history[comicId])
              ) {
                const timestamp = progress.updatedAt || new Date().toISOString();
                client.history[comicId] = {
                  comicId,
                  page: progress.page,
                  total: progress.total,
                  firstReadAt: timestamp,
                  lastReadAt: timestamp,
                  readCount: 1,
                };
                migrated = true;
              }
            }
          }
        }
        if (migrated) {
          this.save();
        }
      }
    } catch (error) {
      if (error.code !== "ENOENT") {
        console.warn(`Reading state could not be loaded: ${error.message}`);
      }
    }
  }

  save() {
    const temporaryPath = `${this.filePath}.${process.pid}.tmp`;
    fs.writeFileSync(temporaryPath, JSON.stringify(this.data, null, 2));
    fs.renameSync(temporaryPath, this.filePath);
  }

  client(clientId) {
    if (!CLIENT_ID_PATTERN.test(clientId || "")) {
      throw new Error("无效的设备标识");
    }
    if (!isPlainObject(this.data.clients[clientId])) {
      this.data.clients[clientId] = emptyClient();
    }
    const client = this.data.clients[clientId];
    if (!isPlainObject(client.progress)) {
      client.progress = {};
    }
    if (!isPlainObject(client.favorites)) {
      client.favorites = {};
    }
    if (!isPlainObject(client.history)) {
      client.history = {};
    }
    return client;
  }

  get(clientId) {
    const client = this.client(clientId);
    return JSON.parse(JSON.stringify(client));
  }

  setProgress(clientId, comicId, page, total) {
    if (!COMIC_ID_PATTERN.test(comicId || "")) {
      throw new Error("无效的漫画标识");
    }
    if (!Number.isInteger(page) || !Number.isInteger(total) || total < 1) {
      throw new Error("无效的阅读进度");
    }

    const safePage = Math.max(0, Math.min(page, total - 1));
    const client = this.client(clientId);
    client.progress[comicId] = {
      page: safePage,
      total,
      updatedAt: new Date().toISOString(),
    };
    const now = client.progress[comicId].updatedAt;
    const previous = isPlainObject(client.history[comicId])
      ? client.history[comicId]
      : null;
    const isNewSession =
      !previous ||
      Date.parse(now) - Date.parse(previous.lastReadAt || 0) > 30 * 60 * 1000;
    client.history[comicId] = {
      comicId,
      page: safePage,
      total,
      firstReadAt: previous?.firstReadAt || now,
      lastReadAt: now,
      readCount: Math.max(1, Number(previous?.readCount) || 0) + (isNewSession && previous ? 1 : 0),
    };
    this.save();
    return client.progress[comicId];
  }

  getHistory(clientId) {
    const client = this.client(clientId);
    return Object.values(client.history)
      .filter((entry) => isPlainObject(entry) && COMIC_ID_PATTERN.test(entry.comicId || ""))
      .sort((left, right) => Date.parse(right.lastReadAt || 0) - Date.parse(left.lastReadAt || 0))
      .map((entry) => ({ ...entry }));
  }

  removeHistory(clientId, comicId) {
    if (!COMIC_ID_PATTERN.test(comicId || "")) {
      throw new Error("无效的漫画标识");
    }
    const client = this.client(clientId);
    delete client.history[comicId];
    this.save();
    return this.getHistory(clientId);
  }

  clearHistory(clientId) {
    const client = this.client(clientId);
    client.history = {};
    this.save();
    return [];
  }

  setFavorite(clientId, comicId, favorite) {
    if (!COMIC_ID_PATTERN.test(comicId || "")) {
      throw new Error("无效的漫画标识");
    }

    const client = this.client(clientId);
    if (favorite) {
      client.favorites[comicId] = new Date().toISOString();
    } else {
      delete client.favorites[comicId];
    }
    this.save();
    return Boolean(client.favorites[comicId]);
  }
}

module.exports = { CLIENT_ID_PATTERN, ReadingStore };
