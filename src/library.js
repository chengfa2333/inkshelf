const crypto = require("node:crypto");
const fs = require("node:fs");
const path = require("node:path");
const {
  imageMime,
  isArchive,
  isImage,
  createZipImageStream,
  readZipIndex,
  readZipText,
} = require("./archive");
const { parseMarkdown } = require("./markdown");

const IGNORED_DIRECTORIES = new Set([
  ".git",
  ".svn",
  ".Trash",
  "@eaDir",
  "#recycle",
  "node_modules",
]);
const MAX_ARCHIVE_CACHE_ENTRIES = 2000;
const MAX_FOLDER_CACHE_ENTRIES = 2000;

function comicId(type, relativePath) {
  return crypto.createHash("sha256").update(`${type}:${relativePath}`).digest("hex").slice(0, 24);
}

function displayTitle(relativePath, rootDir) {
  const candidate =
    relativePath === "." ? path.basename(rootDir) : path.basename(relativePath);
  return path.basename(candidate, path.extname(candidate)).trim() || "未命名漫画";
}

function parentLabel(relativePath) {
  const parent = path.posix.dirname(relativePath);
  return parent === "." ? "漫画库" : parent;
}

function containerPath(relativePath, type) {
  if (type === "folder") {
    return relativePath;
  }
  const parent = path.posix.dirname(relativePath);
  return parent === "." ? "." : parent;
}

const CHINESE_DIGITS = ["零", "一", "二", "三", "四", "五", "六", "七", "八", "九"];

function chineseNumber(value) {
  if (value <= 10) {
    return value === 10 ? "十" : CHINESE_DIGITS[value];
  }
  if (value < 20) {
    return `十${CHINESE_DIGITS[value - 10]}`;
  }
  if (value < 100) {
    const tens = Math.floor(value / 10);
    const ones = value % 10;
    return `${CHINESE_DIGITS[tens]}十${ones ? CHINESE_DIGITS[ones] : ""}`;
  }
  return String(value);
}

function chapterLabel(index) {
  return `第${chineseNumber(index + 1)}话`;
}

function sortByName(left, right) {
  return left.localeCompare(right, "zh-CN", { numeric: true, sensitivity: "base" });
}

function isMarkdown(fileName) {
  return path.extname(fileName).toLowerCase() === ".md";
}

function markdownPriority(fileName) {
  const normalized = fileName.toLocaleLowerCase();
  if (normalized === "comicinfo.md") {
    return 0;
  }
  if (normalized === "metadata.md") {
    return 1;
  }
  return 2;
}

class ComicLibrary {
  constructor(rootDir) {
    this.rootDir = rootDir;
    this.comics = [];
    this.byId = new Map();
    this.series = [];
    this.seriesById = new Map();
    this.seriesByComicId = new Map();
    this.archiveCache = new Map();
    this.folderCache = new Map();
    this.scanPromise = null;
    this.lastScannedAt = null;
    this.scanError = null;
  }

  ensureScanned() {
    if (this.lastScannedAt) {
      return Promise.resolve(this.comics);
    }
    return this.scan();
  }

  scan() {
    if (this.scanPromise) {
      return this.scanPromise;
    }

    this.scanPromise = this.performScan()
      .catch((error) => {
        this.scanError = error.message;
        throw error;
      })
      .finally(() => {
        this.scanPromise = null;
      });
    return this.scanPromise;
  }

  async performScan() {
    await fs.promises.mkdir(this.rootDir, { recursive: true });
    const found = [];
    await this.walk(this.rootDir, found, 0);
    found.sort((left, right) => sortByName(left.title, right.title));

    const nextById = new Map();
    for (const comic of found) {
      nextById.set(comic.id, comic);
    }

    this.comics = found;
    this.byId = nextById;
    this.rebuildSeries();
    this.lastScannedAt = new Date().toISOString();
    this.scanError = null;

    const activeArchives = new Set(
      found.filter((comic) => comic.type === "archive").map((comic) => comic.absolutePath),
    );
    for (const archivePath of this.archiveCache.keys()) {
      if (!activeArchives.has(archivePath)) {
        this.archiveCache.delete(archivePath);
      }
    }

    const activeFolders = new Set(
      found.filter((comic) => comic.type === "folder").map((comic) => comic.absolutePath),
    );
    for (const folderPath of this.folderCache.keys()) {
      if (!activeFolders.has(folderPath)) {
        this.folderCache.delete(folderPath);
      }
    }

    return this.comics;
  }

  async walk(directory, found, depth) {
    if (depth > 16) {
      return;
    }

    let entries;
    try {
      entries = await fs.promises.readdir(directory, { withFileTypes: true });
    } catch (error) {
      if (depth === 0) {
        throw error;
      }
      return;
    }

    entries.sort((left, right) => sortByName(left.name, right.name));
    const imageFiles = [];
    const coverFiles = [];
    const archiveFiles = [];
    const markdownFiles = [];

    for (const entry of entries) {
      if (entry.name.startsWith("._")) {
        continue;
      }
      if (entry.isFile() && isImage(entry.name)) {
        if (path.basename(entry.name, path.extname(entry.name)).toLocaleLowerCase() === "cover") {
          coverFiles.push(entry.name);
        } else {
          imageFiles.push(entry.name);
        }
      } else if (entry.isFile() && isArchive(entry.name)) {
        archiveFiles.push(entry.name);
      } else if (entry.isFile() && isMarkdown(entry.name)) {
        markdownFiles.push(entry.name);
      }
    }
    markdownFiles.sort(
      (left, right) =>
        markdownPriority(left) - markdownPriority(right) ||
        sortByName(left, right),
    );
    const markdownPath = markdownFiles.length
      ? path.join(directory, markdownFiles[0])
      : null;
    let folderCoverPath = coverFiles.length
      ? path.join(directory, coverFiles[0])
      : null;
    let coverUpdatedAt = null;
    if (folderCoverPath) {
      try {
        coverUpdatedAt = (await fs.promises.stat(folderCoverPath)).mtime.toISOString();
      } catch {
        folderCoverPath = null;
      }
    }

    if (imageFiles.length > 0) {
      const relativePath = this.relative(directory);
      let dirMtimeMs = 0;
      try {
        dirMtimeMs = Math.trunc((await fs.promises.stat(directory)).mtimeMs);
      } catch {
        dirMtimeMs = 0;
      }
      const folderSignature = `${dirMtimeMs}|${imageFiles.length}|${imageFiles[0]}|${imageFiles[imageFiles.length - 1]}|${coverUpdatedAt || ""}`;
      const cachedFolder = this.folderCache.get(directory);
      let pages;
      let newestMs;
      if (cachedFolder && cachedFolder.signature === folderSignature) {
        pages = cachedFolder.pages;
        newestMs = cachedFolder.newestMs;
      } else {
        pages = [];
        newestMs = 0;
        for (const imageName of imageFiles) {
          const absolutePath = path.join(directory, imageName);
          let stat;
          try {
            stat = await fs.promises.stat(absolutePath);
          } catch {
            continue;
          }
          newestMs = Math.max(newestMs, stat.mtimeMs);
          pages.push({
            name: imageName,
            size: stat.size,
            mime: imageMime(imageName),
            absolutePath,
          });
        }
        this.folderCache.set(directory, { signature: folderSignature, pages, newestMs });
        while (this.folderCache.size > MAX_FOLDER_CACHE_ENTRIES) {
          this.folderCache.delete(this.folderCache.keys().next().value);
        }
      }

      found.push(
        this.folderComic(
          directory,
          relativePath,
          pages,
          new Date(newestMs).toISOString(),
          markdownPath,
          folderCoverPath,
          coverUpdatedAt,
        ),
      );
    }

    for (const archiveName of archiveFiles) {
      const absolutePath = path.join(directory, archiveName);
      try {
        const { index, embeddedMetadata } = await this.archiveRecord(absolutePath);
        if (index.entries.length === 0) {
          continue;
        }
        const archiveCoverIndex = index.entries.findIndex(
          (entry) =>
            path.posix
              .basename(entry.name, path.posix.extname(entry.name))
              .toLocaleLowerCase() === "cover",
        );
        const relativePath = this.relative(absolutePath);
        found.push({
          id: comicId("archive", relativePath),
          type: "archive",
          title: displayTitle(relativePath, this.rootDir),
          parent: parentLabel(relativePath),
          relativePath,
          containerPath: containerPath(relativePath, "archive"),
          markdownPath,
          embeddedMetadata,
          coverPath: folderCoverPath,
          coverPageIndex: archiveCoverIndex >= 0 ? archiveCoverIndex : 0,
          coverUpdatedAt:
            coverUpdatedAt ||
            (archiveCoverIndex >= 0 ? index.updatedAt : null),
          absolutePath,
          pageCount: index.entries.length,
          pages: index.entries.map((entry) => ({
            name: path.posix.basename(entry.name),
            size: entry.uncompressedSize,
            mime: imageMime(entry.name),
          })),
          updatedAt: index.updatedAt,
          etag: index.etag,
        });
      } catch (error) {
        found.push({
          id: comicId("archive-error", this.relative(absolutePath)),
          type: "archive-error",
          title: displayTitle(this.relative(absolutePath), this.rootDir),
          parent: parentLabel(this.relative(absolutePath)),
          relativePath: this.relative(absolutePath),
          containerPath: containerPath(this.relative(absolutePath), "archive-error"),
          markdownPath,
          absolutePath,
          pageCount: 0,
          pages: [],
          updatedAt: new Date(0).toISOString(),
          etag: null,
          error: error.message,
        });
      }
    }

    const directories = entries
      .filter(
        (entry) =>
          entry.isDirectory() &&
          !entry.name.startsWith(".") &&
          !IGNORED_DIRECTORIES.has(entry.name),
      )
      .map((entry) => entry.name);

    for (const directoryName of directories) {
      await this.walk(path.join(directory, directoryName), found, depth + 1);
    }
  }

  folderComic(
    directory,
    relativePath,
    pages,
    updatedAt,
    markdownPath,
    coverPath,
    coverUpdatedAt,
  ) {
    const newestMs = Date.parse(updatedAt);
    return {
      id: comicId("folder", relativePath),
      type: "folder",
      title: displayTitle(relativePath, this.rootDir),
      parent: parentLabel(relativePath),
      relativePath,
      containerPath: containerPath(relativePath, "folder"),
      markdownPath,
      coverPath,
      coverPageIndex: 0,
      coverUpdatedAt,
      absolutePath: directory,
      pageCount: pages.length,
      pages,
      updatedAt,
      etag: `"${pages.length}-${Number.isFinite(newestMs) ? newestMs.toString(16) : "0"}"`,
    };
  }

  relative(absolutePath) {
    return path.relative(this.rootDir, absolutePath).replaceAll("\\", "/") || ".";
  }

  async archiveRecord(archivePath) {
    const stat = await fs.promises.stat(archivePath);
    const cached = this.archiveCache.get(archivePath);
    const version = `${stat.size}:${Math.trunc(stat.mtimeMs)}`;
    if (cached && cached.version === version) {
      this.archiveCache.delete(archivePath);
      this.archiveCache.set(archivePath, cached);
      return cached;
    }

    const index = await readZipIndex(archivePath);
    let embeddedMetadata = {};
    if (index.markdownEntries.length > 0) {
      try {
        const markdown = await readZipText(archivePath, index.markdownEntries[0]);
        embeddedMetadata = parseMarkdown(markdown);
      } catch {
        embeddedMetadata = {};
      }
    }
    const record = { version, index, embeddedMetadata };
    this.archiveCache.set(archivePath, record);
    while (this.archiveCache.size > MAX_ARCHIVE_CACHE_ENTRIES) {
      this.archiveCache.delete(this.archiveCache.keys().next().value);
    }
    return record;
  }

  async archiveIndex(archivePath) {
    const record = await this.archiveRecord(archivePath);
    return record.index;
  }

  rebuildSeries() {
    const groups = new Map();
    for (const comic of this.comics) {
      if (comic.type === "archive-error") {
        continue;
      }
      const key = comic.containerPath || containerPath(comic.relativePath, comic.type);
      if (!groups.has(key)) {
        groups.set(key, []);
      }
      groups.get(key).push(comic);
    }

    const series = [];
    const seriesById = new Map();
    const seriesByComicId = new Map();
    for (const [key, chapters] of groups) {
      chapters.sort((left, right) => sortByName(left.title, right.title));
      const id = comicId("series", key);
      const title =
        key === "." ? path.basename(this.rootDir) : path.basename(key) || "未命名系列";
      const displayChapters = chapters.map((chapter, index) => {
        chapter.seriesId = id;
        chapter.chapterLabel = chapterLabel(index);
        chapter.chapterOrder = index + 1;
        seriesByComicId.set(chapter.id, id);
        return chapter;
      });
      const updatedAt = displayChapters.reduce(
        (latest, chapter) =>
          Date.parse(chapter.updatedAt) > Date.parse(latest)
            ? chapter.updatedAt
            : latest,
        displayChapters[0].updatedAt,
      );
      const item = {
        id,
        type: "series",
        title,
        parent: key === "." ? "漫画库" : parentLabel(key),
        relativePath: key,
        containerPath: key,
        absolutePath: path.join(this.rootDir, key === "." ? "" : key),
        coverChapterId: displayChapters[0].id,
        coverPath:
          displayChapters.find((chapter) => chapter.coverPath)?.coverPath || null,
        coverPageIndex:
          displayChapters.find((chapter) => chapter.coverPath)?.coverPageIndex || 0,
        coverUpdatedAt:
          displayChapters.find((chapter) => chapter.coverUpdatedAt)
            ?.coverUpdatedAt || null,
        pageCount: displayChapters.reduce(
          (total, chapter) => total + chapter.pageCount,
          0,
        ),
        chapterCount: displayChapters.length,
        markdownPath:
          displayChapters.find((chapter) => chapter.markdownPath)?.markdownPath ||
          null,
        updatedAt,
        chapters: displayChapters,
      };
      series.push(item);
      seriesById.set(id, item);
    }

    series.sort((left, right) => sortByName(left.title, right.title));
    this.series = series;
    this.seriesById = seriesById;
    this.seriesByComicId = seriesByComicId;
  }

  get(id) {
    const comic = this.byId.get(id);
    if (!comic || comic.type === "archive-error") {
      return null;
    }
    return comic;
  }

  getSeries(id) {
    return this.seriesById.get(id) || null;
  }

  getSeriesForComic(comicId) {
    const seriesId = this.seriesByComicId.get(comicId);
    return seriesId ? this.seriesById.get(seriesId) || null : null;
  }

  getEntity(id) {
    return this.getSeries(id) || this.get(id);
  }

  publicComic(comic) {
    return {
      id: comic.id,
      type: comic.type,
      title: comic.title,
      parent: comic.parent,
      relativePath: comic.relativePath,
      pageCount: comic.pageCount,
      pages: comic.pages.map((page) => ({
        name: page.name,
        size: page.size,
        mime: page.mime,
      })),
      updatedAt: comic.updatedAt,
    };
  }

  publicSeries(series, { includeChapters = true } = {}) {
    return {
      id: series.id,
      type: "series",
      title: series.title,
      parent: series.parent,
      relativePath: series.relativePath,
      coverChapterId: series.coverChapterId,
      coverUpdatedAt: series.coverUpdatedAt,
      pageCount: series.pageCount,
      chapterCount: series.chapterCount,
      updatedAt: series.updatedAt,
      chapters: includeChapters
        ? series.chapters.map((chapter) => ({
            id: chapter.id,
            type: chapter.type,
            title: chapter.embeddedMetadata?.title || chapter.title,
            label: chapter.chapterLabel,
            order: chapter.chapterOrder,
            pageCount: chapter.pageCount,
            updatedAt: chapter.updatedAt,
            author: chapter.embeddedMetadata?.author || "",
            circle: chapter.embeddedMetadata?.circle || "",
            description: chapter.embeddedMetadata?.description || "",
            tags: (chapter.embeddedMetadata?.tags || []).map((name) => ({
              name,
              type: "local",
              source: "",
              url: "",
            })),
          }))
        : undefined,
    };
  }

  listSeries({ query = "", sort = "title" } = {}) {
    const normalizedQuery = query.trim().toLocaleLowerCase();
    let series = this.series;
    if (normalizedQuery) {
      series = series.filter((item) =>
        `${item.title} ${item.parent} ${item.relativePath}`
          .toLocaleLowerCase()
          .includes(normalizedQuery),
      );
    }
    const sorted = [...series];
    if (sort === "updated") {
      sorted.sort((left, right) => Date.parse(right.updatedAt) - Date.parse(left.updatedAt));
    } else {
      sorted.sort((left, right) => sortByName(left.title, right.title));
    }
    return sorted.map((item) => this.publicSeries(item, { includeChapters: false }));
  }

  list({ query = "", sort = "title" } = {}) {
    const normalizedQuery = query.trim().toLocaleLowerCase();
    let comics = this.comics;

    if (normalizedQuery) {
      comics = comics.filter((comic) =>
        `${comic.title} ${comic.parent} ${comic.relativePath}`
          .toLocaleLowerCase()
          .includes(normalizedQuery),
      );
    }

    const sorted = [...comics];
    if (sort === "updated") {
      sorted.sort((left, right) => Date.parse(right.updatedAt) - Date.parse(left.updatedAt));
    } else {
      sorted.sort((left, right) => sortByName(left.title, right.title));
    }

    return sorted.map((comic) => ({
      ...this.publicComic(comic),
      pages: undefined,
      error: comic.error || null,
    }));
  }

  async page(comic, pageIndex) {
    if (!Number.isInteger(pageIndex) || pageIndex < 0 || pageIndex >= comic.pageCount) {
      return null;
    }

    if (comic.type === "folder") {
      const page = comic.pages[pageIndex];
      const stat = await fs.promises.stat(page.absolutePath);
      return {
        filePath: page.absolutePath,
        size: stat.size,
        mime: page.mime,
        name: page.name,
      };
    }

    const index = await this.archiveIndex(comic.absolutePath);
    return createZipImageStream(comic.absolutePath, index.entries[pageIndex]);
  }

  async cover(comic) {
    return this.page(comic, 0);
  }
}

module.exports = { ComicLibrary };
