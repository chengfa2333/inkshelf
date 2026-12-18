const fs = require("node:fs");
const path = require("node:path");

const cache = new Map();

const CONTENT_TYPE_ALIASES = new Map([
  ["manga", "manga"],
  ["日漫", "manga"],
  ["manhua", "manhua"],
  ["国漫", "manhua"],
  ["manhwa", "manhwa"],
  ["韩漫", "manhwa"],
  ["comic", "comic"],
  ["欧美漫画", "comic"],
  ["webtoon", "webtoon"],
  ["条漫", "webtoon"],
  ["doujinshi", "doujinshi"],
  ["同人志", "doujinshi"],
  ["artbook", "artbook"],
  ["画集", "artbook"],
  ["novel", "novel"],
  ["light novel", "novel"],
  ["轻小说", "novel"],
  ["other", "other"],
  ["其他", "other"],
]);

const AGE_RATING_ALIASES = new Map([
  ["all", "all"],
  ["all ages", "all"],
  ["全年龄", "all"],
  ["teen", "teen"],
  ["青少年", "teen"],
  ["mature", "mature"],
  ["成熟内容", "mature"],
  ["explicit", "explicit"],
  ["成人", "explicit"],
  ["成人内容", "explicit"],
  ["18+", "explicit"],
  ["r18", "explicit"],
  ["unknown", "unknown"],
  ["未分级", "unknown"],
]);

const LANGUAGE_ALIASES = new Map([
  ["zh", "zh"],
  ["chinese", "zh"],
  ["中文", "zh"],
  ["ja", "ja"],
  ["japanese", "ja"],
  ["日文", "ja"],
  ["日语", "ja"],
  ["en", "en"],
  ["english", "en"],
  ["英文", "en"],
  ["ko", "ko"],
  ["korean", "ko"],
  ["韩文", "ko"],
  ["韩语", "ko"],
  ["other", "other"],
  ["其他", "other"],
]);

const STATUS_ALIASES = new Map([
  ["unknown", "unknown"],
  ["未知", "unknown"],
  ["ongoing", "ongoing"],
  ["连载", "ongoing"],
  ["连载中", "ongoing"],
  ["completed", "completed"],
  ["完结", "completed"],
  ["已完结", "completed"],
  ["hiatus", "hiatus"],
  ["休刊", "hiatus"],
  ["cancelled", "cancelled"],
  ["canceled", "cancelled"],
  ["已取消", "cancelled"],
]);

const KEY_ALIASES = {
  标题: "title",
  名称: "title",
  title: "title",
  原标题: "originalTitle",
  原名: "originalTitle",
  originaltitle: "originalTitle",
  "original title": "originalTitle",
  alternativetitle: "originalTitle",
  排序标题: "sortTitle",
  排序名称: "sortTitle",
  sorttitle: "sortTitle",
  "sort title": "sortTitle",
  原作: "originalWork",
  原作作品: "originalWork",
  originalwork: "originalWork",
  "original work": "originalWork",
  作者: "author",
  author: "author",
  社团: "circle",
  社团名: "circle",
  同人社团: "circle",
  circle: "circle",
  circlename: "circle",
  doujincircle: "circle",
  "doujin circle": "circle",
  标签: "tags",
  tags: "tags",
  简介: "description",
  description: "description",
  summary: "description",
  类型: "contentType",
  type: "contentType",
  分级: "ageRating",
  年龄分级: "ageRating",
  rating: "ageRating",
  age: "ageRating",
  语言: "language",
  language: "language",
  发布日期: "releaseDate",
  出版日期: "releaseDate",
  releasedate: "releaseDate",
  "release date": "releaseDate",
  状态: "status",
  status: "status",
};

function normalizeKey(key) {
  return KEY_ALIASES[String(key || "").trim().toLocaleLowerCase()] || null;
}

function parseList(value) {
  const source = String(value || "").trim();
  if (!source) {
    return [];
  }
  const unwrapped =
    source.startsWith("[") && source.endsWith("]")
      ? source.slice(1, -1)
      : source;
  return unwrapped
    .split(/[,，]/)
    .map((item) => item.trim().replace(/^["']|["']$/g, "").replace(/^#/, ""))
    .filter(Boolean);
}

function aliasValue(map, value) {
  return map.get(String(value || "").trim().toLocaleLowerCase()) || "";
}

function parseFrontmatter(lines) {
  const result = {};
  for (const line of lines) {
    const match = line.match(/^\s*([^:#]+)\s*:\s*(.*)\s*$/);
    if (!match) {
      continue;
    }
    const key = normalizeKey(match[1]);
    if (!key) {
      continue;
    }
    result[key] = match[2];
  }
  return {
    title: String(result.title || "").trim().replace(/^["']|["']$/g, ""),
    originalTitle: String(result.originalTitle || "")
      .trim()
      .replace(/^["']|["']$/g, ""),
    sortTitle: String(result.sortTitle || "")
      .trim()
      .replace(/^["']|["']$/g, ""),
    originalWork: String(result.originalWork || "")
      .trim()
      .replace(/^["']|["']$/g, ""),
    author: String(result.author || "").trim().replace(/^["']|["']$/g, ""),
    circle: String(result.circle || "").trim().replace(/^["']|["']$/g, ""),
    tags: parseList(result.tags),
    description: String(result.description || "").trim().replace(/^["']|["']$/g, ""),
    contentType: aliasValue(CONTENT_TYPE_ALIASES, result.contentType),
    ageRating: aliasValue(AGE_RATING_ALIASES, result.ageRating),
    language: aliasValue(LANGUAGE_ALIASES, result.language),
    releaseDate: String(result.releaseDate || "").trim(),
    status: aliasValue(STATUS_ALIASES, result.status),
  };
}

function parseMarkdown(text) {
  let lines = String(text || "").replace(/^\uFEFF/, "").split(/\r?\n/);
  let frontmatter = {};
  if (lines[0]?.trim() === "---") {
    const end = lines.findIndex((line, index) => index > 0 && line.trim() === "---");
    if (end > 0) {
      frontmatter = parseFrontmatter(lines.slice(1, end));
      lines = lines.slice(end + 1);
    }
  }

  const result = {
    title: frontmatter.title || "",
    originalTitle: frontmatter.originalTitle || "",
    sortTitle: frontmatter.sortTitle || "",
    originalWork: frontmatter.originalWork || "",
    author: frontmatter.author || "",
    circle: frontmatter.circle || "",
    tags: frontmatter.tags || [],
    description: frontmatter.description || "",
    contentType: frontmatter.contentType || "",
    ageRating: frontmatter.ageRating || "",
    language: frontmatter.language || "",
    releaseDate: frontmatter.releaseDate || "",
    status: frontmatter.status || "",
  };
  let collectingDescription = false;
  const descriptionLines = [];

  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line) {
      if (collectingDescription) {
        descriptionLines.push("");
      }
      continue;
    }
    const heading = line.match(/^#\s+(.+)$/);
    if (heading) {
      if (!result.title) {
        result.title = heading[1].trim();
      }
      collectingDescription = false;
      continue;
    }
    const field = line
      .replace(/^[-*>]\s*/, "")
      .match(/^([^:：]+)\s*[:：]\s*(.+)$/);
    if (field) {
      const key = normalizeKey(field[1]);
      const value = field[2].trim();
      if (key === "title" && !result.title) {
        result.title = value;
      } else if (key === "originalTitle" && !result.originalTitle) {
        result.originalTitle = value;
      } else if (key === "sortTitle" && !result.sortTitle) {
        result.sortTitle = value;
      } else if (key === "originalWork" && !result.originalWork) {
        result.originalWork = value;
      } else if (key === "author" && !result.author) {
        result.author = value;
      } else if (key === "circle" && !result.circle) {
        result.circle = value;
      } else if (key === "tags" && result.tags.length === 0) {
        result.tags = parseList(value);
      } else if (key === "description") {
        collectingDescription = true;
        if (!result.description) {
          result.description = value;
        }
      } else if (key === "contentType" && !result.contentType) {
        result.contentType = aliasValue(CONTENT_TYPE_ALIASES, value);
      } else if (key === "ageRating" && !result.ageRating) {
        result.ageRating = aliasValue(AGE_RATING_ALIASES, value);
      } else if (key === "language" && !result.language) {
        result.language = aliasValue(LANGUAGE_ALIASES, value);
      } else if (key === "releaseDate" && !result.releaseDate) {
        result.releaseDate = value;
      } else if (key === "status" && !result.status) {
        result.status = aliasValue(STATUS_ALIASES, value);
      }
      continue;
    }
    if (collectingDescription) {
      descriptionLines.push(line);
    }
  }

  if (!result.description && descriptionLines.length) {
    result.description = descriptionLines.join("\n").trim();
  }
  result.tags = [...new Set(result.tags)];
  return result;
}

function readMarkdownMetadata(filePath) {
  if (!filePath) {
    return {
      title: "",
      originalTitle: "",
      sortTitle: "",
      originalWork: "",
      author: "",
      circle: "",
      tags: [],
      description: "",
      contentType: "",
      ageRating: "",
      language: "",
      releaseDate: "",
      status: "",
    };
  }
  try {
    const stat = fs.statSync(filePath);
    const cached = cache.get(filePath);
    if (cached && cached.mtimeMs === stat.mtimeMs && cached.size === stat.size) {
      return cached.data;
    }
    const data = parseMarkdown(fs.readFileSync(filePath, "utf8"));
    cache.set(filePath, { mtimeMs: stat.mtimeMs, size: stat.size, data });
    return data;
  } catch {
    return {
      title: "",
      originalTitle: "",
      sortTitle: "",
      originalWork: "",
      author: "",
      circle: "",
      tags: [],
      description: "",
      contentType: "",
      ageRating: "",
      language: "",
      releaseDate: "",
      status: "",
    };
  }
}

function serializeMarkdown(metadata, fallbackTitle = "") {
  const title = metadata.title || fallbackTitle || "未命名系列";
  const frontmatter = [
    "---",
    `title: ${JSON.stringify(title)}`,
    `originalTitle: ${JSON.stringify(metadata.originalTitle || "")}`,
    `sortTitle: ${JSON.stringify(metadata.sortTitle || "")}`,
    `originalWork: ${JSON.stringify(metadata.originalWork || "")}`,
    `author: ${JSON.stringify(metadata.author || "")}`,
    `circle: ${JSON.stringify(metadata.circle || "")}`,
    `tags: [${(metadata.tags || []).map((tag) => JSON.stringify(tag.name)).join(", ")}]`,
    `type: ${metadata.contentType || ""}`,
    `ageRating: ${metadata.ageRating || ""}`,
    `language: ${metadata.language || ""}`,
    `releaseDate: ${metadata.releaseDate || ""}`,
    `status: ${metadata.status || ""}`,
    "---",
  ];
  const body = [
    `# ${title}`,
    metadata.originalTitle ? `原标题：${metadata.originalTitle}` : "",
    metadata.author ? `作者：${metadata.author}` : "",
    metadata.circle ? `社团：${metadata.circle}` : "",
    metadata.tags?.length
      ? `标签：${metadata.tags.map((tag) => tag.name).join("，")}`
      : "",
    metadata.description ? `简介：${metadata.description}` : "",
  ].filter(Boolean);
  return `${frontmatter.join("\n")}\n\n${body.join("\n\n")}\n`;
}

async function writeSeriesMarkdown(series, metadata) {
  if (!series?.absolutePath) {
    throw new Error("无法确定系列目录");
  }
  const filePath =
    series.markdownPath || path.join(series.absolutePath, "ComicInfo.md");
  const temporaryPath = `${filePath}.${process.pid}.tmp`;
  await fs.promises.writeFile(
    temporaryPath,
    serializeMarkdown(metadata, series.title),
    "utf8",
  );
  await fs.promises.rename(temporaryPath, filePath);
  return filePath;
}

module.exports = {
  parseMarkdown,
  readMarkdownMetadata,
  serializeMarkdown,
  writeSeriesMarkdown,
};
