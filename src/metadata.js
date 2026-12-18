const fs = require("node:fs");
const path = require("node:path");
const { AtomicJsonWriter } = require("./atomic-json");

const COMIC_ID_PATTERN = /^[a-f0-9]{24}$/;
const MAX_TAGS = 64;
const MAX_LINKS = 20;
const CONTENT_TYPES = new Set([
  "",
  "manga",
  "manhua",
  "manhwa",
  "comic",
  "webtoon",
  "doujinshi",
  "artbook",
  "novel",
  "other",
]);
const AGE_RATINGS = new Set(["", "all", "teen", "mature", "explicit", "unknown"]);
const LANGUAGES = new Set(["", "zh", "ja", "en", "ko", "other"]);
const STATUSES = new Set(["", "unknown", "ongoing", "completed", "hiatus", "cancelled"]);

function emptyMetadata() {
  return {
    title: "",
    originalTitle: "",
    sortTitle: "",
    originalWork: "",
    author: "",
    circle: "",
    contentType: "",
    ageRating: "",
    language: "",
    releaseDate: "",
    status: "",
    description: "",
    tags: [],
    links: [],
    coverMode: "default",
    coverValue: "",
    updatedAt: null,
  };
}

function choiceValue(value, field, allowed) {
  const normalized = textValue(value, field, 32);
  if (!allowed.has(normalized)) {
    throw new Error(`${field}选项无效`);
  }
  return normalized;
}

function textValue(value, field, maxLength) {
  if (value === undefined || value === null) {
    return "";
  }
  if (typeof value !== "string") {
    throw new Error(`${field}格式无效`);
  }
  const normalized = value.trim();
  if (normalized.length > maxLength) {
    throw new Error(`${field}不能超过 ${maxLength} 个字符`);
  }
  return normalized;
}

function normalizeUrl(value) {
  const raw = textValue(value, "外网链接", 1000);
  if (!raw) {
    return "";
  }

  let parsed;
  try {
    parsed = new URL(raw);
  } catch {
    throw new Error("外网链接不是有效网址");
  }
  if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
    throw new Error("外网链接只能使用 http 或 https");
  }
  return parsed.toString();
}

function normalizeTags(value) {
  if (value === undefined || value === null) {
    return [];
  }
  if (!Array.isArray(value)) {
    throw new Error("标签格式无效");
  }
  if (value.length > MAX_TAGS) {
    throw new Error(`最多添加 ${MAX_TAGS} 个标签`);
  }

  const result = [];
  const seen = new Set();
  for (const item of value) {
    if (typeof item === "string") {
      const name = textValue(item, "标签名", 48);
      if (!name || seen.has(`local:${name.toLocaleLowerCase()}:`)) {
        continue;
      }
      seen.add(`local:${name.toLocaleLowerCase()}:`);
      result.push({ name, type: "local", source: "", url: "" });
      continue;
    }
    if (!item || typeof item !== "object") {
      continue;
    }
    const name = textValue(item.name, "标签名", 48);
    if (!name) {
      continue;
    }
    const type = item.type === "external" ? "external" : "local";
    const source =
      type === "external" ? textValue(item.source, "标签来源", 60) : "";
    const url = type === "external" ? normalizeUrl(item.url) : "";
    const key = `${type}:${name.toLocaleLowerCase()}:${source.toLocaleLowerCase()}`;
    if (seen.has(key)) {
      continue;
    }
    seen.add(key);
    result.push({ name, type, source, url });
  }
  return result;
}

function normalizeLinks(value) {
  if (value === undefined || value === null) {
    return [];
  }
  if (!Array.isArray(value)) {
    throw new Error("来源网址格式无效");
  }
  if (value.length > MAX_LINKS) {
    throw new Error(`最多添加 ${MAX_LINKS} 个来源网址`);
  }

  const result = [];
  const seen = new Set();
  for (const item of value) {
    if (!item || typeof item !== "object") {
      throw new Error("来源网址格式无效");
    }
    const rawUrl = textValue(item.url, "来源网址", 1000);
    if (!rawUrl) {
      continue;
    }
    const url = normalizeUrl(rawUrl);
    if (seen.has(url)) {
      continue;
    }
    const fallbackLabel = new URL(url).hostname.replace(/^www\./i, "");
    const label = textValue(item.label, "来源名称", 80) || fallbackLabel;
    seen.add(url);
    result.push({ label, url });
  }
  return result;
}

function storedTags(value) {
  if (!Array.isArray(value)) {
    return [];
  }
  return value
    .filter(
      (tag) =>
        tag &&
        typeof tag === "object" &&
        typeof tag.name === "string" &&
        tag.name.trim(),
    )
    .map((tag) => ({
      name: tag.name.trim().slice(0, 48),
      type: tag.type === "external" ? "external" : "local",
      source: typeof tag.source === "string" ? tag.source.slice(0, 60) : "",
      url:
        tag.type === "external" && typeof tag.url === "string"
          ? tag.url
          : "",
    }));
}

function storedLinks(value) {
  if (!Array.isArray(value)) {
    return [];
  }
  const links = [];
  for (const link of value) {
    if (!link || typeof link !== "object") {
      continue;
    }
    try {
      const url = normalizeUrl(link.url);
      const label =
        typeof link.label === "string" && link.label.trim()
          ? link.label.trim().slice(0, 80)
          : new URL(url).hostname;
      links.push({ label, url });
    } catch {
      // Ignore manually corrupted entries instead of exposing unsafe links.
    }
  }
  return links;
}

class MetadataStore {
  constructor(dataDir) {
    this.filePath = path.join(dataDir, "metadata.json");
    this.dataDir = dataDir;
    this.writer = new AtomicJsonWriter(this.filePath);
    this.data = { version: 1, comics: {}, chapterOverrides: {} };
    this.load();
  }

  load() {
    fs.mkdirSync(this.dataDir, { recursive: true });
    try {
      const parsed = JSON.parse(fs.readFileSync(this.filePath, "utf8"));
      if (
        parsed &&
        parsed.version === 1 &&
        parsed.comics &&
        typeof parsed.comics === "object" &&
        !Array.isArray(parsed.comics)
      ) {
        this.data = parsed;
        if (!parsed.chapterOverrides || typeof parsed.chapterOverrides !== "object") {
          parsed.chapterOverrides = {};
        }
      }
    } catch (error) {
      if (error.code !== "ENOENT") {
        console.warn(`Comic metadata could not be loaded: ${error.message}`);
      }
    }
  }

  save() {
    return this.writer.write(this.data);
  }

  flush() {
    return this.writer.flush();
  }

  get(comicId) {
    if (!COMIC_ID_PATTERN.test(comicId || "")) {
      return emptyMetadata();
    }
    const stored = this.data.comics[comicId];
    if (!stored || typeof stored !== "object") {
      return emptyMetadata();
    }
    return {
      title: typeof stored.title === "string" ? stored.title : "",
      originalTitle:
        typeof stored.originalTitle === "string" ? stored.originalTitle : "",
      sortTitle: typeof stored.sortTitle === "string" ? stored.sortTitle : "",
      originalWork:
        typeof stored.originalWork === "string" ? stored.originalWork : "",
      author: typeof stored.author === "string" ? stored.author : "",
      circle: typeof stored.circle === "string" ? stored.circle : "",
      contentType:
        typeof stored.contentType === "string" && CONTENT_TYPES.has(stored.contentType)
          ? stored.contentType
          : "",
      ageRating:
        typeof stored.ageRating === "string" && AGE_RATINGS.has(stored.ageRating)
          ? stored.ageRating
          : "",
      language:
        typeof stored.language === "string" && LANGUAGES.has(stored.language)
          ? stored.language
          : "",
      releaseDate:
        typeof stored.releaseDate === "string" ? stored.releaseDate : "",
      status:
        typeof stored.status === "string" && STATUSES.has(stored.status)
          ? stored.status
          : "",
      description:
        typeof stored.description === "string" ? stored.description : "",
      tags: storedTags(stored.tags),
      links: storedLinks(stored.links),
      coverMode:
        ["default", "local", "url"].includes(stored.coverMode)
          ? stored.coverMode
          : "default",
      coverValue:
        typeof stored.coverValue === "string" ? stored.coverValue : "",
      updatedAt: stored.updatedAt || null,
    };
  }

  ensureSeries(series) {
    if (this.data.comics[series.id]) {
      return this.get(series.id);
    }

    let latestId = null;
    let latestUpdatedAt = 0;
    for (const chapter of series.chapters || []) {
      const candidate = this.data.comics[chapter.id];
      const updatedAt = Date.parse(candidate?.updatedAt || 0);
      if (candidate && updatedAt > latestUpdatedAt) {
        latestId = chapter.id;
        latestUpdatedAt = updatedAt;
      }
    }

    if (!latestId) {
      return emptyMetadata();
    }

    const migrated = { ...this.data.comics[latestId] };
    this.data.comics[series.id] = migrated;
    for (const chapter of series.chapters || []) {
      delete this.data.comics[chapter.id];
    }
    this.save().catch((error) => {
      console.error(`Comic metadata migration failed: ${error.message}`);
    });
    return this.get(series.id);
  }

  resolveSeries(series, embedded = {}) {
    const stored = this.ensureSeries(series);
    return {
      ...stored,
      title: stored.title || embedded.title || "",
      originalTitle:
        stored.originalTitle || embedded.originalTitle || "",
      sortTitle: stored.sortTitle || embedded.sortTitle || "",
      originalWork: stored.originalWork || embedded.originalWork || "",
      author: stored.author || embedded.author || "",
      circle: stored.circle || embedded.circle || "",
      description: stored.description || embedded.description || "",
      contentType: stored.contentType || embedded.contentType || "",
      ageRating: stored.ageRating || embedded.ageRating || "",
      language: stored.language || embedded.language || "",
      releaseDate: stored.releaseDate || embedded.releaseDate || "",
      status: stored.status || embedded.status || "",
      tags:
        stored.tags.length > 0
          ? stored.tags
          : (embedded.tags || []).map((name) => ({
              name,
              type: "local",
              source: "",
              url: "",
            })),
    };
  }

  async set(comicId, input) {
    if (!COMIC_ID_PATTERN.test(comicId || "")) {
      throw new Error("无效的漫画标识");
    }
    const existing = this.data.comics[comicId] || {};
    const metadata = {
      title: textValue(input.title, "标题", 160),
      originalTitle: textValue(input.originalTitle, "原标题", 200),
      sortTitle: textValue(input.sortTitle, "排序标题", 160),
      originalWork: textValue(input.originalWork, "原作", 200),
      author: textValue(input.author, "作者", 200),
      circle: textValue(input.circle, "社团", 200),
      contentType: choiceValue(input.contentType, "类型", CONTENT_TYPES),
      ageRating: choiceValue(input.ageRating, "年龄分级", AGE_RATINGS),
      language: choiceValue(input.language, "语言", LANGUAGES),
      releaseDate: textValue(input.releaseDate, "出版日期", 32),
      status: choiceValue(input.status, "状态", STATUSES),
      description: textValue(input.description, "简介", 5000),
      tags: normalizeTags(input.tags),
      links: normalizeLinks(input.links),
      coverMode: ["default", "local", "url"].includes(existing.coverMode)
        ? existing.coverMode
        : "default",
      coverValue:
        typeof existing.coverValue === "string" ? existing.coverValue : "",
      updatedAt: new Date().toISOString(),
    };
    this.data.comics[comicId] = metadata;
    await this.save();
    return metadata;
  }

  async setCover(comicId, mode, value = "") {
    if (!COMIC_ID_PATTERN.test(comicId || "")) {
      throw new Error("无效的漫画标识");
    }
    if (!["default", "local", "url"].includes(mode)) {
      throw new Error("封面类型无效");
    }
    const existing = this.get(comicId);
    const metadata = {
      ...existing,
      coverMode: mode,
      coverValue: textValue(value, "封面地址", 1000),
      updatedAt: new Date().toISOString(),
    };
    this.data.comics[comicId] = metadata;
    await this.save();
    return metadata;
  }

  chapterOverrides(seriesId) {
    if (!COMIC_ID_PATTERN.test(seriesId || "")) {
      return {};
    }
    const overrides = this.data.chapterOverrides?.[seriesId];
    return overrides && typeof overrides === "object" ? overrides : {};
  }

  async setChapter(seriesId, chapterId, input) {
    if (!COMIC_ID_PATTERN.test(seriesId || "") || !COMIC_ID_PATTERN.test(chapterId || "")) {
      throw new Error("无效的章节标识");
    }
    const order = Number(input.order);
    if (!Number.isInteger(order) || order < 1 || order > 9999) {
      throw new Error("章节顺序必须是 1 到 9999 的整数");
    }
    const override = {
      title: textValue(input.title, "章节标题", 200) || "未命名章节",
      description: textValue(input.description, "章节简介", 5000),
      order,
      updatedAt: new Date().toISOString(),
    };
    if (!this.data.chapterOverrides) {
      this.data.chapterOverrides = {};
    }
    if (!this.data.chapterOverrides[seriesId]) {
      this.data.chapterOverrides[seriesId] = {};
    }
    this.data.chapterOverrides[seriesId][chapterId] = override;
    await this.save();
    return override;
  }

  async removeChapter(seriesId, chapterId) {
    if (!this.data.chapterOverrides?.[seriesId]?.[chapterId]) {
      return;
    }
    delete this.data.chapterOverrides[seriesId][chapterId];
    await this.save();
  }

  async remove(comicId) {
    if (!COMIC_ID_PATTERN.test(comicId || "")) {
      throw new Error("无效的漫画标识");
    }
    if (this.data.comics[comicId]) {
      delete this.data.comics[comicId];
      await this.save();
    }
    return emptyMetadata();
  }
}

module.exports = { MetadataStore };
