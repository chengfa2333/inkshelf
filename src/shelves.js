const crypto = require("node:crypto");
const fs = require("node:fs");
const path = require("node:path");
const { AtomicJsonWriter } = require("./atomic-json");

const SHELF_ID_PATTERN = /^[a-f0-9]{16}$/;
const SERIES_ID_PATTERN = /^[a-f0-9]{24}$/;

function textValue(value, field, maxLength, required = false) {
  if (value === undefined || value === null) {
    if (required) {
      throw new Error(`${field}不能为空`);
    }
    return "";
  }
  if (typeof value !== "string") {
    throw new Error(`${field}格式无效`);
  }
  const normalized = value.trim();
  if (required && !normalized) {
    throw new Error(`${field}不能为空`);
  }
  if (normalized.length > maxLength) {
    throw new Error(`${field}不能超过 ${maxLength} 个字符`);
  }
  return normalized;
}

function normalizeSeriesIds(value) {
  if (value === undefined || value === null) {
    return [];
  }
  if (!Array.isArray(value)) {
    throw new Error("书架漫画格式无效");
  }
  return [...new Set(value.filter((id) => SERIES_ID_PATTERN.test(id)))];
}

class ShelfStore {
  constructor(dataDir) {
    this.dataDir = dataDir;
    this.filePath = path.join(dataDir, "shelves.json");
    this.writer = new AtomicJsonWriter(this.filePath);
    this.data = { version: 1, shelves: [] };
    this.load();
  }

  load() {
    fs.mkdirSync(this.dataDir, { recursive: true });
    try {
      const parsed = JSON.parse(fs.readFileSync(this.filePath, "utf8"));
      if (
        parsed &&
        parsed.version === 1 &&
        Array.isArray(parsed.shelves)
      ) {
        this.data = parsed;
      }
    } catch (error) {
      if (error.code !== "ENOENT") {
        console.warn(`Shelves could not be loaded: ${error.message}`);
      }
    }
  }

  save() {
    return this.writer.write(this.data);
  }

  flush() {
    return this.writer.flush();
  }

  list() {
    return this.data.shelves
      .map((shelf) => ({
        ...shelf,
        seriesIds: [...shelf.seriesIds],
      }))
      .sort((left, right) => left.name.localeCompare(right.name, "zh-CN"));
  }

  ensureUniqueName(name, ignoredId = "") {
    const normalized = name.toLocaleLowerCase();
    if (
      this.data.shelves.some(
        (shelf) =>
          shelf.id !== ignoredId &&
          shelf.name.toLocaleLowerCase() === normalized,
      )
    ) {
      throw new Error("已经有同名书架");
    }
  }

  async create(input, validSeriesIds) {
    const name = textValue(input.name, "书架名称", 80, true);
    const description = textValue(input.description, "书架简介", 500);
    const seriesIds = normalizeSeriesIds(input.seriesIds).filter((id) =>
      validSeriesIds.has(id),
    );
    this.ensureUniqueName(name);
    if (this.data.shelves.length >= 100) {
      throw new Error("最多创建 100 个书架");
    }
    const now = new Date().toISOString();
    const shelf = {
      id: crypto.randomBytes(8).toString("hex"),
      name,
      description,
      seriesIds,
      createdAt: now,
      updatedAt: now,
    };
    this.data.shelves.push(shelf);
    await this.save();
    return shelf;
  }

  async update(id, input, validSeriesIds) {
    if (!SHELF_ID_PATTERN.test(id || "")) {
      throw new Error("无效的书架标识");
    }
    const shelf = this.data.shelves.find((item) => item.id === id);
    if (!shelf) {
      throw new Error("书架不存在");
    }
    const name = textValue(input.name, "书架名称", 80, true);
    this.ensureUniqueName(name, id);
    shelf.name = name;
    shelf.description = textValue(input.description, "书架简介", 500);
    if (input.seriesIds !== undefined) {
      shelf.seriesIds = normalizeSeriesIds(input.seriesIds).filter((seriesId) =>
        validSeriesIds.has(seriesId),
      );
    }
    shelf.updatedAt = new Date().toISOString();
    await this.save();
    return { ...shelf, seriesIds: [...shelf.seriesIds] };
  }

  async remove(id) {
    if (!SHELF_ID_PATTERN.test(id || "")) {
      throw new Error("无效的书架标识");
    }
    const index = this.data.shelves.findIndex((shelf) => shelf.id === id);
    if (index < 0) {
      throw new Error("书架不存在");
    }
    const [removed] = this.data.shelves.splice(index, 1);
    await this.save();
    return removed;
  }

  async setMembership(seriesId, shelfIds, validSeriesIds) {
    if (!SERIES_ID_PATTERN.test(seriesId || "") || !validSeriesIds.has(seriesId)) {
      throw new Error("系列不存在");
    }
    if (!Array.isArray(shelfIds)) {
      throw new Error("书架列表格式无效");
    }
    const selected = new Set(shelfIds.filter((id) => SHELF_ID_PATTERN.test(id)));
    for (const shelf of this.data.shelves) {
      const index = shelf.seriesIds.indexOf(seriesId);
      if (selected.has(shelf.id) && index < 0) {
        shelf.seriesIds.push(seriesId);
        shelf.updatedAt = new Date().toISOString();
      } else if (!selected.has(shelf.id) && index >= 0) {
        shelf.seriesIds.splice(index, 1);
        shelf.updatedAt = new Date().toISOString();
      }
    }
    await this.save();
    return this.list();
  }
}

module.exports = { ShelfStore };
