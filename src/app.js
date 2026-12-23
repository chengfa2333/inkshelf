const crypto = require("node:crypto");
const fs = require("node:fs");
const http = require("node:http");
const path = require("node:path");
const { pipeline } = require("node:stream/promises");
const zlib = require("node:zlib");
const { imageMime } = require("./archive");
const { AuthStore, LoginRateLimiter } = require("./auth");
const { sortCatalogItems } = require("./catalog-order");
const { ComicLibrary } = require("./library");
const { readMarkdownMetadata, writeSeriesMarkdown } = require("./markdown");
const { MetadataStore } = require("./metadata");
const { ReadingStore } = require("./store");
const { ShelfStore } = require("./shelves");
const {
  checkForUpdates,
  getUpdateTriggerConfig,
  triggerWatchtowerUpdate,
} = require("./update-checker");
const { createZipPlan, writeZip } = require("./zip");
const { version: PACKAGE_VERSION } = require("../package.json");

const APP_VERSION = process.env.APP_VERSION || PACKAGE_VERSION;
const APP_REVISION = process.env.APP_REVISION || "dev";

const PUBLIC_DIR = path.join(__dirname, "..", "public");
const MAX_JSON_BODY = 64 * 1024;
const MAX_COVER_BYTES = 10 * 1024 * 1024;
const MAX_COVER_JSON_BODY = 15 * 1024 * 1024;
const MAX_CACHED_ARCHIVE_COVER_BYTES = 15 * 1024 * 1024;
const COMPRESSIBLE_EXTENSIONS = new Set([
  ".html",
  ".css",
  ".js",
  ".json",
  ".svg",
  ".webmanifest",
]);

function acceptsGzip(request) {
  return /\bgzip\b/i.test(String(request?.headers?.["accept-encoding"] || ""));
}

function buildEtag(rawTag) {
  const clean = String(rawTag || "unknown").replaceAll('"', "");
  return `"${clean}"`;
}
const CONTENT_TYPE_LABELS = {
  manga: "日漫",
  manhua: "国漫",
  manhwa: "韩漫",
  comic: "欧美漫画",
  webtoon: "条漫",
  doujinshi: "同人志",
  artbook: "画集",
  novel: "轻小说",
  other: "其他",
};
const AGE_RATING_LABELS = {
  all: "全年龄",
  teen: "青少年",
  mature: "成熟内容",
  explicit: "成人内容",
  unknown: "未分级",
};
const LANGUAGE_LABELS = {
  zh: "中文",
  ja: "日文",
  en: "英文",
  ko: "韩文",
  other: "其他",
};
const STATUS_LABELS = {
  unknown: "未知",
  ongoing: "连载中",
  completed: "已完结",
  hiatus: "休刊",
  cancelled: "已取消",
};

function normalizeRemoteUrl(value) {
  const parsed = new URL(String(value || "").trim());
  if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
    throw new Error("封面 URL 只能使用 http 或 https");
  }
  return parsed.toString();
}

function parseCoverDataUrl(value) {
  const match = String(value || "").match(
    /^data:(image\/(?:png|jpeg|webp|gif|avif));base64,([A-Za-z0-9+/=\s]+)$/,
  );
  if (!match) {
    throw new Error("本地封面仅支持 PNG、JPEG、WEBP、GIF 或 AVIF");
  }
  const data = Buffer.from(match[2].replace(/\s/g, ""), "base64");
  if (data.length === 0 || data.length > MAX_COVER_BYTES) {
    throw new Error("封面图片必须小于 10 MB");
  }
  const extension = {
    "image/png": ".png",
    "image/jpeg": ".jpg",
    "image/webp": ".webp",
    "image/gif": ".gif",
    "image/avif": ".avif",
  }[match[1]];
  return { data, mime: match[1], extension };
}

const CONTENT_TYPES = new Map([
  [".css", "text/css; charset=utf-8"],
  [".html", "text/html; charset=utf-8"],
  [".ico", "image/x-icon"],
  [".js", "text/javascript; charset=utf-8"],
  [".json", "application/json; charset=utf-8"],
  [".png", "image/png"],
  [".svg", "image/svg+xml"],
  [".webmanifest", "application/manifest+json"],
]);

function secureEqual(left, right) {
  const leftBuffer = Buffer.from(String(left));
  const rightBuffer = Buffer.from(String(right));
  return (
    leftBuffer.length === rightBuffer.length &&
    crypto.timingSafeEqual(leftBuffer, rightBuffer)
  );
}

function parseBasicAuthorization(header) {
  if (!header || !header.startsWith("Basic ")) {
    return null;
  }

  try {
    const decoded = Buffer.from(header.slice(6), "base64").toString("utf8");
    const separator = decoded.indexOf(":");
    if (separator < 0) {
      return null;
    }
    return {
      username: decoded.slice(0, separator),
      password: decoded.slice(separator + 1),
    };
  } catch {
    return null;
  }
}

function sendJson(response, statusCode, payload) {
  const raw = Buffer.from(JSON.stringify(payload));
  if (raw.length >= 1024 && acceptsGzip(response.req)) {
    const compressed = zlib.gzipSync(raw, { level: 4 });
    response.writeHead(statusCode, {
      "Content-Type": "application/json; charset=utf-8",
      "Content-Encoding": "gzip",
      "Content-Length": compressed.length,
      Vary: "Accept-Encoding",
      "Cache-Control": "no-store",
    });
    response.end(compressed);
    return;
  }
  response.writeHead(statusCode, {
    "Content-Type": "application/json; charset=utf-8",
    "Content-Length": raw.length,
    "Cache-Control": "no-store",
  });
  response.end(raw);
}

function sendEmpty(response, statusCode) {
  response.writeHead(statusCode, {
    "Cache-Control": "no-store",
    "Content-Length": 0,
  });
  response.end();
}

function parseCookies(header) {
  const cookies = {};
  for (const part of String(header || "").split(";")) {
    const separator = part.indexOf("=");
    if (separator < 0) {
      continue;
    }
    const name = part.slice(0, separator).trim();
    if (!name) {
      continue;
    }
    try {
      cookies[name] = decodeURIComponent(part.slice(separator + 1).trim());
    } catch {
      cookies[name] = part.slice(separator + 1).trim();
    }
  }
  return cookies;
}

function sessionTokenFromRequest(request) {
  return parseCookies(request.headers.cookie).inkshelf_session || "";
}

function setSessionCookie(response, request, session) {
  const secure =
    request.socket.encrypted ||
    String(request.headers["x-forwarded-proto"] || "").toLowerCase() === "https";
  response.setHeader(
    "Set-Cookie",
    `inkshelf_session=${encodeURIComponent(session.token)}; Path=/; HttpOnly; SameSite=Lax; Max-Age=2592000${secure ? "; Secure" : ""}`,
  );
}

function clearSessionCookie(response, request) {
  const secure =
    request.socket.encrypted ||
    String(request.headers["x-forwarded-proto"] || "").toLowerCase() === "https";
  response.setHeader(
    "Set-Cookie",
    `inkshelf_session=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0${secure ? "; Secure" : ""}`,
  );
}

function cleanFileComponent(value, fallback, maxLength = 120) {
  const normalized = String(value || "")
    .normalize("NFC")
    .replace(/[<>:"/\\|?*\u0000-\u001f]/g, "_")
    .replace(/\s+/g, " ")
    .trim()
    .replace(/[. ]+$/g, "");
  return (normalized || fallback).slice(0, maxLength).replace(/[. ]+$/g, "") || fallback;
}

function downloadFileName(title, extension, fallback) {
  return `${cleanFileComponent(title, fallback)}${extension}`;
}

function contentDisposition(filename, extension) {
  const encoded = encodeURIComponent(filename).replace(
    /['()*]/g,
    (character) =>
      `%${character.charCodeAt(0).toString(16).toUpperCase()}`,
  );
  return `attachment; filename="download${extension}"; filename*=UTF-8''${encoded}`;
}

async function prepareZipEntries(items) {
  return Promise.all(
    items.map(async (item) => {
      const stat = await fs.promises.stat(item.path);
      return {
        name: item.name,
        path: item.path,
        size: stat.size,
        mtime: stat.mtime,
      };
    }),
  );
}

function folderChapterEntries(chapter, prefix = "") {
  const entries = [];
  const seenPaths = new Set();
  const add = (filePath, name) => {
    const absolutePath = path.resolve(filePath);
    if (seenPaths.has(absolutePath)) {
      return;
    }
    seenPaths.add(absolutePath);
    entries.push({
      name: prefix ? `${prefix}/${name}` : name,
      path: absolutePath,
    });
  };
  if (chapter.coverPath) {
    add(chapter.coverPath, path.basename(chapter.coverPath));
  }
  for (const page of chapter.pages) {
    add(page.absolutePath, page.name);
  }
  return entries;
}

async function buildComicDownload(comic, title) {
  if (comic.type === "archive") {
    return {
      kind: "archive",
      filePath: comic.absolutePath,
      fileName: path.basename(comic.absolutePath),
      extension: path.extname(comic.absolutePath).toLowerCase() || ".cbz",
    };
  }
  const entries = await prepareZipEntries(folderChapterEntries(comic));
  if (entries.length === 0) {
    throw new Error("这本漫画没有可下载的页面");
  }
  return {
    kind: "zip",
    entries,
    fileName: downloadFileName(title || comic.title, ".cbz", "comic"),
    extension: ".cbz",
  };
}

async function buildSeriesDownload(series, title) {
  if (series.chapters.length === 1) {
    return buildComicDownload(series.chapters[0], title || series.title);
  }
  const items = [];
  for (let index = 0; index < series.chapters.length; index += 1) {
    const chapter = series.chapters[index];
    const chapterName = cleanFileComponent(
      chapter.title,
      `第 ${index + 1} 话`,
      90,
    );
    const prefix = `${String(index + 1).padStart(2, "0")} - ${chapterName}`;
    if (chapter.type === "archive") {
      items.push({
        name: `${prefix}${path.extname(chapter.absolutePath).toLowerCase() || ".cbz"}`,
        path: chapter.absolutePath,
      });
    } else {
      items.push(...folderChapterEntries(chapter, prefix));
    }
  }
  const entries = await prepareZipEntries(items);
  if (entries.length === 0) {
    throw new Error("这个系列没有可下载的章节");
  }
  return {
    kind: "zip",
    entries,
    fileName: downloadFileName(title || series.title, ".zip", "series"),
    extension: ".zip",
  };
}

async function sendDownload(response, download) {
  const disposition = contentDisposition(download.fileName, download.extension);
  if (download.kind === "archive") {
    const stat = await fs.promises.stat(download.filePath);
    response.writeHead(200, {
      "Content-Type": "application/zip",
      "Content-Length": stat.size,
      "Content-Disposition": disposition,
      "Cache-Control": "no-store",
    });
    await pipeline(fs.createReadStream(download.filePath), response);
    return;
  }

  try {
    createZipPlan(download.entries);
  } catch (error) {
    error.statusCode = 413;
    throw error;
  }
  response.writeHead(200, {
    "Content-Type": "application/zip",
    "Content-Disposition": disposition,
    "Cache-Control": "no-store",
  });
  await writeZip(response, download.entries);
}

async function readJson(request, maxBytes = MAX_JSON_BODY) {
  const chunks = [];
  let size = 0;
  for await (const chunk of request) {
    size += chunk.length;
    if (size > maxBytes) {
      const error = new Error("请求内容过大");
      error.statusCode = 413;
      throw error;
    }
    chunks.push(chunk);
  }

  try {
    return JSON.parse(Buffer.concat(chunks).toString("utf8") || "{}");
  } catch {
    const error = new Error("请求内容不是有效 JSON");
    error.statusCode = 400;
    throw error;
  }
}

function setSecurityHeaders(response) {
  response.setHeader("X-Content-Type-Options", "nosniff");
  response.setHeader("X-Frame-Options", "SAMEORIGIN");
  response.setHeader("Referrer-Policy", "no-referrer");
  response.setHeader("Cross-Origin-Resource-Policy", "same-origin");
  response.setHeader(
    "Permissions-Policy",
    "camera=(), microphone=(), geolocation=(), payment=()",
  );
  response.setHeader(
    "Content-Security-Policy",
    [
      "default-src 'self'",
      "img-src 'self' data: blob: https: http:",
      "style-src 'self'",
      "script-src 'self'",
      "font-src 'self'",
      "connect-src 'self'",
      "object-src 'none'",
      "base-uri 'self'",
      "form-action 'self'",
      "frame-ancestors 'self'",
    ].join("; "),
  );
}

function contentTypeFor(filePath) {
  return CONTENT_TYPES.get(path.extname(filePath).toLowerCase()) || "application/octet-stream";
}

function safeStaticPath(pathname) {
  let decoded;
  try {
    decoded = decodeURIComponent(pathname);
  } catch {
    return null;
  }

  const requested = decoded === "/" ? "/index.html" : decoded;
  const resolved = path.resolve(PUBLIC_DIR, `.${requested}`);
  if (resolved !== PUBLIC_DIR && !resolved.startsWith(`${PUBLIC_DIR}${path.sep}`)) {
    return null;
  }
  return resolved;
}

function createApp(config) {
  const library = new ComicLibrary(config.comicsDir);
  const store = new ReadingStore(config.dataDir);
  const metadataStore = new MetadataStore(config.dataDir);
  const shelfStore = new ShelfStore(config.dataDir);
  const authStore = new AuthStore(config.dataDir);
  const accountLoginLimiter = new LoginRateLimiter({ maxFailures: 5 });
  const addressLoginLimiter = new LoginRateLimiter({ maxFailures: 30 });
  const authMode = config.appPassword ? "basic" : "accounts";

  function decorateComic(comic, contextComic = comic) {
    const series = library.getSeriesForComic(comic.id);
    const embedded = series
      ? readMarkdownMetadata(series.markdownPath)
      : {};
    const metadata = series
      ? metadataStore.resolveSeries(series, embedded)
      : metadataStore.get(comic.id);
    return {
      ...comic,
      sourceTitle: comic.title,
      title: metadata.title || series?.title || comic.title,
      originalTitle: metadata.originalTitle,
      sortTitle: metadata.sortTitle,
      originalWork: metadata.originalWork,
      author: metadata.author,
      circle: metadata.circle,
      contentType: metadata.contentType,
      ageRating: metadata.ageRating,
      language: metadata.language,
      releaseDate: metadata.releaseDate,
      status: metadata.status,
      description: metadata.description,
      tags: metadata.tags,
      links: metadata.links,
      coverMode: metadata.coverMode,
      coverValue: metadata.coverMode === "url" ? metadata.coverValue : "",
      metadataUpdatedAt: metadata.updatedAt,
      seriesId: series?.id || null,
      seriesTitle: metadata.title || series?.title || comic.title,
      chapterLabel: contextComic.chapterLabel || "",
    };
  }

  function decorateSeries(series) {
    const embedded = readMarkdownMetadata(series.markdownPath);
    const metadata = metadataStore.resolveSeries(series, embedded);
    const publicSeries = library.publicSeries(series, { includeChapters: true });
    const chapterOverrides = metadataStore.chapterOverrides(series.id);
    const chapters = publicSeries.chapters
      .map((chapter) => {
        const override = chapterOverrides[chapter.id];
        return {
          ...chapter,
          title: override?.title || chapter.title,
          description: override?.description ?? chapter.description,
          order: override?.order || chapter.order,
          overrideUpdatedAt: override?.updatedAt || null,
        };
      })
      .sort((left, right) => left.order - right.order);
    return {
      ...publicSeries,
      sourceTitle: publicSeries.title,
      title: metadata.title || publicSeries.title,
      originalTitle: metadata.originalTitle,
      sortTitle: metadata.sortTitle,
      originalWork: metadata.originalWork,
      author: metadata.author,
      circle: metadata.circle,
      contentType: metadata.contentType,
      ageRating: metadata.ageRating,
      language: metadata.language,
      releaseDate: metadata.releaseDate,
      status: metadata.status,
      description: metadata.description,
      tags: metadata.tags,
      links: metadata.links,
      coverMode: metadata.coverMode,
      coverValue: metadata.coverMode === "url" ? metadata.coverValue : "",
      metadataUpdatedAt: metadata.updatedAt,
      chapters: chapters.map((chapter) => ({
        ...chapter,
        seriesId: series.id,
      })),
    };
  }

  function seriesSearchText(series) {
    return [
      series.title,
      series.sourceTitle,
      series.originalTitle,
      series.sortTitle,
      series.originalWork,
      series.author,
      series.circle,
      CONTENT_TYPE_LABELS[series.contentType] || series.contentType,
      AGE_RATING_LABELS[series.ageRating] || series.ageRating,
      LANGUAGE_LABELS[series.language] || series.language,
      STATUS_LABELS[series.status] || series.status,
      series.releaseDate,
      series.description,
      series.parent,
      series.relativePath,
      ...series.tags.map((tag) => `${tag.name} ${tag.source || ""}`),
      ...series.links.map((link) => `${link.label} ${link.url}`),
      ...series.chapters.map((chapter) => `${chapter.label} ${chapter.title}`),
    ]
      .join(" ")
      .toLocaleLowerCase();
  }

  function validSeriesIds() {
    return new Set(library.series.map((series) => series.id));
  }

  function allowedSeriesFor(request) {
    return authStore.allowedSeriesIds(request.authUser);
  }

  function filterShelvesForRequest(shelves, request) {
    const allowed = allowedSeriesFor(request);
    if (allowed === null) {
      return shelves;
    }
    return shelves.map((shelf) => ({
      ...shelf,
      seriesIds: shelf.seriesIds.filter((seriesId) => allowed.has(seriesId)),
    }));
  }

  function requireAdmin(request) {
    if (!request.authUser?.isAdmin) {
      const error = new Error("需要管理员权限");
      error.statusCode = 403;
      throw error;
    }
  }

  function requireOwnClient(request, clientId) {
    if (
      authMode === "accounts" &&
      request.authUser?.clientId &&
      clientId !== request.authUser.clientId
    ) {
      const error = new Error("不能访问其他用户的数据");
      error.statusCode = 403;
      throw error;
    }
  }

  function accountUserPayload(user) {
    return {
      ...user,
      clientId: `inkshelf-${user.id}`,
      groupNames: (user.groupIds || [])
        .map((groupId) => authStore.getGroup(groupId)?.name)
        .filter(Boolean),
    };
  }

  async function handle(request, response) {
    setSecurityHeaders(response);
    const url = new URL(request.url, "http://localhost");
    const { pathname } = url;

    if (pathname === "/api/health" && request.method === "GET") {
      sendJson(response, 200, {
        status: "ok",
        version: APP_VERSION,
        revision: APP_REVISION,
        series: library.series.length,
        comics: library.comics.length,
        scannedAt: library.lastScannedAt,
      });
      return;
    }

    if (authMode === "basic") {
      if (request.method === "GET" && pathname === "/api/auth/status") {
        sendJson(response, 200, {
          mode: "basic",
          setupRequired: false,
          authenticated: true,
          user: {
            id: "basic",
            username: config.appUser,
            displayName: config.appUser,
            isAdmin: true,
            groupIds: [],
            clientId: "inkshelf-shared-library",
          },
          counts: { users: 1, groups: 0 },
        });
        return;
      }
      const credentials = parseBasicAuthorization(request.headers.authorization);
      const authenticated =
        credentials &&
        secureEqual(credentials.username, config.appUser) &&
        secureEqual(credentials.password, config.appPassword);
      if (!authenticated) {
        response.setHeader(
          "WWW-Authenticate",
          'Basic realm="InkShelf", charset="UTF-8"',
        );
        sendJson(response, 401, { error: "需要登录" });
        return;
      }
      request.authUser = {
        id: "basic",
        username: config.appUser,
        displayName: config.appUser,
        isAdmin: true,
        groupIds: [],
        clientId: "inkshelf-shared-library",
      };
    } else {
      const token = sessionTokenFromRequest(request);
      const sessionUser = token ? authStore.authenticateToken(token) : null;

      if (request.method === "GET" && pathname === "/api/auth/status") {
        const status = authStore.statusFor(sessionUser);
        if (status.user) {
          status.user = accountUserPayload(status.user);
        }
        sendJson(response, 200, status);
        return;
      }

      if (request.method === "POST" && pathname === "/api/auth/setup") {
        const body = await readJson(request);
        const result = await authStore.setup(body);
        setSessionCookie(response, request, result.session);
        sendJson(response, 200, {
          ...authStore.statusFor(result.user),
          user: accountUserPayload(result.user),
        });
        return;
      }

      if (request.method === "POST" && pathname === "/api/auth/login") {
        const body = await readJson(request);
        const addressKey = `ip:${request.socket.remoteAddress || "unknown"}`;
        const usernameKey = String(body.username || "").trim().toLocaleLowerCase();
        const accountKey = `${addressKey}:${usernameKey.slice(0, 64)}`;
        addressLoginLimiter.check(addressKey);
        accountLoginLimiter.check(accountKey);
        let result;
        try {
          result = await authStore.login(body.username, body.password);
        } catch (error) {
          if (error.statusCode === 401) {
            addressLoginLimiter.recordFailure(addressKey);
            accountLoginLimiter.recordFailure(accountKey);
          }
          throw error;
        }
        accountLoginLimiter.recordSuccess(accountKey);
        setSessionCookie(response, request, result.session);
        sendJson(response, 200, {
          ...authStore.statusFor(result.user),
          user: accountUserPayload(result.user),
        });
        return;
      }

      if (request.method === "POST" && pathname === "/api/auth/logout") {
        if (token) {
          await authStore.revokeToken(token);
        }
        clearSessionCookie(response, request);
        sendJson(response, 200, { loggedOut: true });
        return;
      }

      if (!sessionUser) {
        if (pathname.startsWith("/api/")) {
          sendJson(response, 401, {
            error: "需要登录",
            code: "AUTH_REQUIRED",
            setupRequired: authStore.setupRequired(),
          });
          return;
        }
        request.authUser = null;
      } else {
        request.authUser = accountUserPayload(sessionUser);
        request.authToken = token;

        if (request.method === "GET" && pathname === "/api/auth/me") {
          sendJson(response, 200, {
            ...authStore.statusFor(sessionUser),
            user: request.authUser,
          });
          return;
        }
      }
    }

    if (request.method === "GET" && pathname === "/api/update/check") {
      try {
        const result = await checkForUpdates({ currentVersion: APP_VERSION });
        const triggerConfig = getUpdateTriggerConfig();
        sendJson(response, 200, {
          ...result,
          revision: APP_REVISION,
          canTriggerUpdate: triggerConfig.enabled,
        });
      } catch (error) {
        sendJson(response, 502, {
          error: `检查更新失败：${error.message}`,
        });
      }
      return;
    }

    if (request.method === "POST" && pathname === "/api/update/apply") {
      if (authMode === "accounts") {
        requireAdmin(request);
      }
      try {
        const result = await triggerWatchtowerUpdate();
        sendJson(response, 202, {
          ...result,
          message: "已通知 Watchtower 拉取最新镜像并重启服务",
        });
      } catch (error) {
        sendJson(response, error.statusCode || 502, {
          error: error.message || "触发更新失败",
        });
      }
      return;
    }

    if (pathname === "/api/groups" || pathname.startsWith("/api/groups/")) {
      if (authMode !== "accounts") {
        sendJson(response, 403, { error: "兼容密码模式下不能管理用户组" });
        return;
      }
      requireAdmin(request);
      await library.ensureScanned();
      const groupMatch = pathname.match(/^\/api\/groups\/([a-f0-9]{16})$/);
      if (request.method === "GET" && pathname === "/api/groups") {
        sendJson(response, 200, { groups: authStore.listGroups() });
        return;
      }
      if (request.method === "POST" && pathname === "/api/groups") {
        const body = await readJson(request);
        const group = await authStore.createGroup(body, validSeriesIds());
        sendJson(response, 201, { group, groups: authStore.listGroups() });
        return;
      }
      if (request.method === "PUT" && groupMatch) {
        const body = await readJson(request);
        const group = await authStore.updateGroup(
          groupMatch[1],
          body,
          validSeriesIds(),
        );
        sendJson(response, 200, { group, groups: authStore.listGroups() });
        return;
      }
      if (request.method === "DELETE" && groupMatch) {
        await authStore.deleteGroup(groupMatch[1]);
        sendJson(response, 200, {
          groups: authStore.listGroups(),
          users: authStore.listUsers(),
        });
        return;
      }
      sendJson(response, 404, { error: "用户组接口不存在" });
      return;
    }

    if (pathname === "/api/users" || pathname.startsWith("/api/users/")) {
      if (authMode !== "accounts") {
        sendJson(response, 403, { error: "兼容密码模式下不能管理用户" });
        return;
      }
      requireAdmin(request);
      const userMatch = pathname.match(/^\/api\/users\/([a-f0-9]{16})$/);
      if (request.method === "GET" && pathname === "/api/users") {
        sendJson(response, 200, { users: authStore.listUsers() });
        return;
      }
      if (request.method === "POST" && pathname === "/api/users") {
        const body = await readJson(request);
        const user = await authStore.createUser(body);
        sendJson(response, 201, { user, users: authStore.listUsers() });
        return;
      }
      if (request.method === "PUT" && userMatch) {
        const body = await readJson(request);
        const user = await authStore.updateUser(
          userMatch[1],
          body,
          request.authUser.id,
          request.authToken,
        );
        sendJson(response, 200, { user, users: authStore.listUsers() });
        return;
      }
      if (request.method === "DELETE" && userMatch) {
        await authStore.deleteUser(userMatch[1], request.authUser.id);
        sendJson(response, 200, { users: authStore.listUsers() });
        return;
      }
      sendJson(response, 404, { error: "用户接口不存在" });
      return;
    }

    if (
      authMode === "accounts" &&
      request.authUser &&
      !request.authUser.isAdmin
    ) {
      const seriesResource = pathname.match(
        /^\/api\/series\/([a-f0-9]{24})(?:\/|$)/,
      );
      const comicResource = pathname.match(
        /^\/api\/comics\/([a-f0-9]{24})(?:\/|$)/,
      );
      if (seriesResource || comicResource) {
        await library.ensureScanned();
      }
      if (
        seriesResource &&
        !authStore.canAccessSeries(request.authUser, seriesResource[1])
      ) {
        sendJson(response, 403, { error: "当前用户组无权访问这本漫画" });
        return;
      }
      if (comicResource) {
        const comic = library.get(comicResource[1]);
        const seriesId = comic ? library.getSeriesForComic(comic.id)?.id : null;
        if (seriesId && !authStore.canAccessSeries(request.authUser, seriesId)) {
          sendJson(response, 403, { error: "当前用户组无权访问这本漫画" });
          return;
        }
      }
    }

    if (request.method === "GET" && pathname === "/api/series") {
      await library.ensureScanned();
      const query = (url.searchParams.get("q") || "").trim().toLocaleLowerCase();
      const sort = url.searchParams.get("sort") || "title";
      const contentType = url.searchParams.get("type") || "";
      const ageRating = url.searchParams.get("rating") || "";
      let series = library.series.map(decorateSeries);
      const allowedSeries = allowedSeriesFor(request);
      if (allowedSeries !== null) {
        series = series.filter((item) => allowedSeries.has(item.id));
      }
      if (query) {
        series = series.filter((item) => seriesSearchText(item).includes(query));
      }
      if (contentType) {
        series = series.filter((item) =>
          contentType === "__unset__"
            ? !item.contentType
            : item.contentType === contentType,
        );
      }
      if (ageRating) {
        series = series.filter((item) =>
          ageRating === "__unset__" ? !item.ageRating : item.ageRating === ageRating,
        );
      }
      sortCatalogItems(series, sort);
      sendJson(response, 200, {
        series,
        shelves: filterShelvesForRequest(shelfStore.list(), request),
        scannedAt: library.lastScannedAt,
      });
      return;
    }

    if (request.method === "GET" && pathname === "/api/comics") {
      await library.ensureScanned();
      const query = (url.searchParams.get("q") || "").trim().toLocaleLowerCase();
      const sort = url.searchParams.get("sort") || "title";
      let comics = library.list({ query: "", sort: "title" }).map(decorateComic);
      const allowedSeries = allowedSeriesFor(request);
      if (allowedSeries !== null) {
        comics = comics.filter(
          (comic) => comic.seriesId && allowedSeries.has(comic.seriesId),
        );
      }
      const contentType = url.searchParams.get("type") || "";
      const ageRating = url.searchParams.get("rating") || "";
      if (query) {
        comics = comics.filter((comic) =>
          [
            comic.title,
            comic.sourceTitle,
            comic.sortTitle,
            comic.originalWork,
            comic.author,
            comic.circle,
            comic.parent,
            comic.relativePath,
            ...comic.tags.map((tag) => tag.name || tag),
          ]
            .join(" ")
            .toLocaleLowerCase()
            .includes(query),
        );
      }
      if (contentType) {
        comics = comics.filter((comic) =>
          contentType === "__unset__"
            ? !comic.contentType
            : comic.contentType === contentType,
        );
      }
      if (ageRating) {
        comics = comics.filter((comic) =>
          ageRating === "__unset__" ? !comic.ageRating : comic.ageRating === ageRating,
        );
      }
      sortCatalogItems(comics, sort);
      sendJson(response, 200, {
        comics,
        scannedAt: library.lastScannedAt,
      });
      return;
    }

    if (request.method === "POST" && pathname === "/api/scan") {
      requireAdmin(request);
      await library.scan();
      sendJson(response, 200, {
        count: library.series.length,
        chapters: library.comics.length,
        scannedAt: library.lastScannedAt,
      });
      return;
    }

    if (request.method === "GET" && pathname === "/api/shelves") {
      await library.ensureScanned();
      sendJson(response, 200, {
        shelves: filterShelvesForRequest(shelfStore.list(), request),
      });
      return;
    }

    if (request.method === "POST" && pathname === "/api/shelves") {
      requireAdmin(request);
      await library.ensureScanned();
      const body = await readJson(request);
      try {
        const shelf = await shelfStore.create(body, validSeriesIds());
        sendJson(response, 201, { shelf, shelves: shelfStore.list() });
      } catch (error) {
        error.statusCode = 400;
        throw error;
      }
      return;
    }

    if (request.method === "PUT" && pathname === "/api/shelves/memberships") {
      requireAdmin(request);
      await library.ensureScanned();
      const body = await readJson(request);
      try {
        const shelves = await shelfStore.setMembership(
          body.seriesId,
          body.shelfIds,
          validSeriesIds(),
        );
        sendJson(response, 200, { shelves });
      } catch (error) {
        error.statusCode = 400;
        throw error;
      }
      return;
    }

    const shelfMatch = pathname.match(/^\/api\/shelves\/([a-f0-9]{16})$/);
    if (request.method === "PUT" && shelfMatch) {
      requireAdmin(request);
      await library.ensureScanned();
      const body = await readJson(request);
      try {
        const shelf = await shelfStore.update(shelfMatch[1], body, validSeriesIds());
        sendJson(response, 200, { shelf, shelves: shelfStore.list() });
      } catch (error) {
        error.statusCode = 400;
        throw error;
      }
      return;
    }

    if (request.method === "DELETE" && shelfMatch) {
      requireAdmin(request);
      try {
        const shelf = await shelfStore.remove(shelfMatch[1]);
        sendJson(response, 200, { shelf, shelves: shelfStore.list() });
      } catch (error) {
        error.statusCode = 400;
        throw error;
      }
      return;
    }

    if (request.method === "GET" && pathname === "/api/state") {
      const clientId = url.searchParams.get("clientId") || "";
      requireOwnClient(request, clientId);
      sendJson(response, 200, store.get(clientId));
      return;
    }

    if (request.method === "PUT" && pathname === "/api/progress") {
      const body = await readJson(request);
      requireOwnClient(request, body.clientId);
      const progress = await store.setProgress(
        body.clientId,
        body.comicId,
        body.page,
        body.total,
      );
      const historyEntry = store.get(body.clientId).history?.[body.comicId] || null;
      sendJson(response, 200, { progress, historyEntry });
      return;
    }

    if (request.method === "PUT" && pathname === "/api/favorite") {
      const body = await readJson(request);
      requireOwnClient(request, body.clientId);
      const favorite = await store.setFavorite(
        body.clientId,
        body.comicId,
        Boolean(body.favorite),
      );
      sendJson(response, 200, { favorite });
      return;
    }

    if (request.method === "GET" && pathname === "/api/history") {
      const clientId = url.searchParams.get("clientId") || "";
      requireOwnClient(request, clientId);
      await library.ensureScanned();
      const allowed = allowedSeriesFor(request);
      const history = store.getHistory(clientId).filter((entry) => {
        const comic = library.get(entry.comicId);
        if (!comic) {
          return false;
        }
        if (allowed === null) {
          return true;
        }
        const seriesId = library.getSeriesForComic(comic.id)?.id;
        return Boolean(seriesId && allowed.has(seriesId));
      });
      sendJson(response, 200, { history });
      return;
    }

    const historyMatch = pathname.match(
      /^\/api\/history\/([a-f0-9]{24})$/,
    );
    if (request.method === "DELETE" && historyMatch) {
      const clientId = url.searchParams.get("clientId") || "";
      try {
        requireOwnClient(request, clientId);
        const history = await store.removeHistory(clientId, historyMatch[1]);
        sendJson(response, 200, { history });
      } catch (error) {
        error.statusCode = error.statusCode || 400;
        throw error;
      }
      return;
    }

    if (request.method === "DELETE" && pathname === "/api/history") {
      const clientId = url.searchParams.get("clientId") || "";
      try {
        requireOwnClient(request, clientId);
        const history = await store.clearHistory(clientId);
        sendJson(response, 200, { history });
      } catch (error) {
        error.statusCode = error.statusCode || 400;
        throw error;
      }
      return;
    }

    const seriesMetadataMatch = pathname.match(
      /^\/api\/series\/([a-f0-9]{24})\/metadata$/,
    );
    const legacyMetadataMatch = pathname.match(
      /^\/api\/comics\/([a-f0-9]{24})\/metadata$/,
    );
    if (
      (request.method === "PUT" && pathname === "/api/metadata") ||
      (request.method === "PUT" && seriesMetadataMatch) ||
      (request.method === "PUT" && legacyMetadataMatch)
    ) {
      requireAdmin(request);
      const body = await readJson(request);
      await library.ensureScanned();
      let seriesId = seriesMetadataMatch
        ? seriesMetadataMatch[1]
        : body.seriesId || body.comicId;
      if (legacyMetadataMatch) {
        seriesId = library.getSeriesForComic(legacyMetadataMatch[1])?.id;
      }
      const series = library.getSeries(seriesId);
      if (!series) {
        sendJson(response, 404, { error: "系列不存在" });
        return;
      }
      let metadata;
      let markdownSynced = false;
      let markdownError = "";
      try {
        metadata = await metadataStore.set(series.id, body);
        try {
          await writeSeriesMarkdown(series, metadata);
          markdownSynced = true;
        } catch (error) {
          markdownError = error.message;
        }
      } catch (error) {
        error.statusCode = error.statusCode || 400;
        throw error;
      }
      sendJson(response, 200, {
        metadata,
        markdownSynced,
        markdownError,
        series: decorateSeries(series),
        comic: decorateSeries(series),
      });
      return;
    }

    if (
      request.method === "DELETE" &&
      (seriesMetadataMatch || legacyMetadataMatch)
    ) {
      requireAdmin(request);
      await library.ensureScanned();
      const seriesId = seriesMetadataMatch
        ? seriesMetadataMatch[1]
        : library.getSeriesForComic(legacyMetadataMatch[1])?.id;
      const series = library.getSeries(seriesId);
      if (!series) {
        sendJson(response, 404, { error: "系列不存在" });
        return;
      }
      let metadata;
      try {
        if (!series.markdownPath) {
          await fs.promises
            .unlink(path.join(series.absolutePath, "ComicInfo.md"))
            .catch(() => {});
        }
        metadata = await metadataStore.remove(series.id);
      } catch (error) {
        error.statusCode = error.statusCode || 400;
        throw error;
      }
      sendJson(response, 200, {
        metadata,
        series: decorateSeries(series),
        comic: decorateSeries(series),
      });
      return;
    }

    const chapterMatch = pathname.match(
      /^\/api\/series\/([a-f0-9]{24})\/chapters\/([a-f0-9]{24})$/,
    );
    if (request.method === "PUT" && chapterMatch) {
      requireAdmin(request);
      await library.ensureScanned();
      const series = library.getSeries(chapterMatch[1]);
      const chapter = series?.chapters.find((item) => item.id === chapterMatch[2]);
      if (!series || !chapter) {
        sendJson(response, 404, { error: "章节不存在" });
        return;
      }
      const body = await readJson(request);
      try {
        await metadataStore.setChapter(series.id, chapter.id, body);
        sendJson(response, 200, { series: decorateSeries(series) });
      } catch (error) {
        error.statusCode = 400;
        throw error;
      }
      return;
    }

    if (request.method === "DELETE" && chapterMatch) {
      requireAdmin(request);
      await library.ensureScanned();
      const series = library.getSeries(chapterMatch[1]);
      const chapter = series?.chapters.find((item) => item.id === chapterMatch[2]);
      if (!series || !chapter) {
        sendJson(response, 404, { error: "章节不存在" });
        return;
      }
      await metadataStore.removeChapter(series.id, chapter.id);
      sendJson(response, 200, { series: decorateSeries(series) });
      return;
    }

    const seriesCoverMatch = pathname.match(
      /^\/api\/series\/([a-f0-9]{24})\/cover$/,
    );
    if (request.method === "PUT" && seriesCoverMatch) {
      requireAdmin(request);
      await library.ensureScanned();
      const series = library.getSeries(seriesCoverMatch[1]);
      if (!series) {
        sendJson(response, 404, { error: "系列不存在" });
        return;
      }
      const body = await readJson(request, MAX_COVER_JSON_BODY);
      try {
        let mode = body.mode;
        let coverValue = "";
        if (mode === "url") {
          coverValue = normalizeRemoteUrl(body.url);
        } else if (mode === "local") {
          const parsed = parseCoverDataUrl(body.dataUrl);
          const coverDirectory = path.join(config.dataDir, "covers");
          await fs.promises.mkdir(coverDirectory, { recursive: true });
          const fileName = `${series.id}${parsed.extension}`;
          await fs.promises.writeFile(
            path.join(coverDirectory, fileName),
            parsed.data,
          );
          coverValue = fileName;
        } else if (mode !== "default") {
          throw new Error("封面模式无效");
        }
        await metadataStore.setCover(series.id, mode, coverValue);
        sendJson(response, 200, {
          series: decorateSeries(series),
        });
      } catch (error) {
        error.statusCode = 400;
        throw error;
      }
      return;
    }

    if (request.method === "GET" && seriesCoverMatch) {
      await library.ensureScanned();
      const series = library.getSeries(seriesCoverMatch[1]);
      if (!series) {
        sendJson(response, 404, { error: "系列不存在" });
        return;
      }
      const metadata = metadataStore.get(series.id);
      if (metadata.coverMode === "url" && metadata.coverValue) {
        response.writeHead(302, {
          Location: metadata.coverValue,
          "Cache-Control": "no-store",
        });
        response.end();
        return;
      }
      if (metadata.coverMode === "local" && metadata.coverValue) {
        const fileName = path.basename(metadata.coverValue);
        const coverPath = path.join(config.dataDir, "covers", fileName);
        const localEtag = buildEtag(`cover-${metadata.updatedAt || fileName}`);
        if (request.headers["if-none-match"] === localEtag) {
          response.writeHead(304, {
            ETag: localEtag,
            "Cache-Control": "private, max-age=86400, stale-while-revalidate=604800",
          });
          response.end();
          return;
        }
        try {
          const stat = await fs.promises.stat(coverPath);
          response.writeHead(200, {
            "Content-Type": imageMime(fileName) || "application/octet-stream",
            "Content-Length": stat.size,
            "Cache-Control": "private, max-age=86400, stale-while-revalidate=604800",
            ETag: localEtag,
          });
          await pipeline(fs.createReadStream(coverPath), response);
        } catch {
          sendJson(response, 404, { error: "自定义封面不存在" });
        }
        return;
      }
      if (series.coverPath) {
        const folderEtag = buildEtag(`folder-cover-${series.coverUpdatedAt || series.updatedAt}`);
        if (request.headers["if-none-match"] === folderEtag) {
          response.writeHead(304, {
            ETag: folderEtag,
            "Cache-Control": "private, max-age=3600, stale-while-revalidate=86400",
          });
          response.end();
          return;
        }
        try {
          const stat = await fs.promises.stat(series.coverPath);
          response.writeHead(200, {
            "Content-Type":
              imageMime(series.coverPath) || "application/octet-stream",
            "Content-Length": stat.size,
            "Cache-Control": "private, max-age=3600, stale-while-revalidate=86400",
            ETag: folderEtag,
          });
          await pipeline(fs.createReadStream(series.coverPath), response);
          return;
        } catch {
          // Fall back to the first available page below.
        }
      }
      const coverComic = library.get(series.coverChapterId);
      if (!coverComic) {
        sendJson(response, 404, { error: "系列封面不存在" });
        return;
      }
      await sendComicPage(
        response,
        request,
        library,
        coverComic,
        series.coverPageIndex || 0,
        "series-cover",
      );
      return;
    }

    const seriesMatch = pathname.match(/^\/api\/series\/([a-f0-9]{24})$/);
    if (request.method === "GET" && seriesMatch) {
      await library.ensureScanned();
      const series = library.getSeries(seriesMatch[1]);
      if (!series) {
        sendJson(response, 404, { error: "系列不存在" });
        return;
      }
      sendJson(response, 200, decorateSeries(series));
      return;
    }

    const seriesDownloadMatch = pathname.match(
      /^\/api\/series\/([a-f0-9]{24})\/download$/,
    );
    if (request.method === "GET" && seriesDownloadMatch) {
      await library.ensureScanned();
      const series = library.getSeries(seriesDownloadMatch[1]);
      if (!series) {
        sendJson(response, 404, { error: "系列不存在" });
        return;
      }
      const decorated = decorateSeries(series);
      const download = await buildSeriesDownload(series, decorated.title);
      await sendDownload(response, download);
      return;
    }

    const downloadMatch = pathname.match(
      /^\/api\/comics\/([a-f0-9]{24})\/download$/,
    );
    if (request.method === "GET" && downloadMatch) {
      await library.ensureScanned();
      const comic = library.get(downloadMatch[1]);
      if (!comic) {
        sendJson(response, 404, { error: "漫画不存在" });
        return;
      }
      const decorated = decorateComic(library.publicComic(comic), comic);
      const download = await buildComicDownload(comic, decorated.title);
      await sendDownload(response, download);
      return;
    }

    const coverMatch = pathname.match(/^\/api\/comics\/([a-f0-9]{24})\/cover$/);
    if (request.method === "GET" && coverMatch) {
      await library.ensureScanned();
      const comic = library.get(coverMatch[1]);
      if (!comic) {
        sendJson(response, 404, { error: "漫画不存在" });
        return;
      }
      await sendComicPage(response, request, library, comic, 0, "cover");
      return;
    }

    const pageMatch = pathname.match(/^\/api\/comics\/([a-f0-9]{24})\/pages\/(\d+)$/);
    if (request.method === "GET" && pageMatch) {
      await library.ensureScanned();
      const comic = library.get(pageMatch[1]);
      if (!comic) {
        sendJson(response, 404, { error: "漫画不存在" });
        return;
      }
      await sendComicPage(
        response,
        request,
        library,
        comic,
        Number(pageMatch[2]),
        `page-${pageMatch[2]}`,
      );
      return;
    }

    const comicMatch = pathname.match(/^\/api\/comics\/([a-f0-9]{24})$/);
    if (request.method === "GET" && comicMatch) {
      await library.ensureScanned();
      const comic = library.get(comicMatch[1]);
      if (!comic) {
        sendJson(response, 404, { error: "漫画不存在" });
        return;
      }
      sendJson(
        response,
        200,
        decorateComic(library.publicComic(comic), comic),
      );
      return;
    }

    if (pathname.startsWith("/api/")) {
      sendJson(response, 404, { error: "接口不存在" });
      return;
    }

    if (request.method !== "GET" && request.method !== "HEAD") {
      sendJson(response, 405, { error: "方法不允许" });
      return;
    }

    const filePath = safeStaticPath(pathname);
    if (!filePath) {
      sendJson(response, 404, { error: "页面不存在" });
      return;
    }

    let stat;
    try {
      stat = await fs.promises.stat(filePath);
    } catch {
      sendJson(response, 404, { error: "页面不存在" });
      return;
    }
    if (!stat.isFile()) {
      sendJson(response, 404, { error: "页面不存在" });
      return;
    }

    const staticEtag = buildEtag(`static-${stat.size}-${Math.trunc(stat.mtimeMs)}`);
    if (request.headers["if-none-match"] === staticEtag) {
      response.writeHead(304, {
        ETag: staticEtag,
        "Cache-Control": "public, max-age=0, must-revalidate",
      });
      response.end();
      return;
    }

    const ext = path.extname(filePath).toLowerCase();
    const shouldGzip =
      request.method !== "HEAD" &&
      stat.size >= 1024 &&
      COMPRESSIBLE_EXTENSIONS.has(ext) &&
      acceptsGzip(request);

    if (shouldGzip) {
      response.writeHead(200, {
        "Content-Type": contentTypeFor(filePath),
        "Content-Encoding": "gzip",
        Vary: "Accept-Encoding",
        ETag: staticEtag,
        "Cache-Control": "public, max-age=0, must-revalidate",
      });
      await pipeline(fs.createReadStream(filePath), zlib.createGzip({ level: 4 }), response);
      return;
    }

    response.writeHead(200, {
      "Content-Type": contentTypeFor(filePath),
      "Content-Length": stat.size,
      ETag: staticEtag,
      "Cache-Control": "public, max-age=0, must-revalidate",
    });
    if (request.method === "HEAD") {
      response.end();
      return;
    }
    fs.createReadStream(filePath).pipe(response);
  }

  const coverCacheDir = path.join(config.dataDir, "cover-cache");
  const inflightCoverCache = new Map();

  async function ensureArchiveCoverCached(comicLibrary, comic, index, cacheKey) {
    const filePath = path.join(coverCacheDir, `${cacheKey}.bin`);
    try {
      const stat = await fs.promises.stat(filePath);
      if (stat.isFile() && stat.size > 0) {
        return { filePath, size: stat.size };
      }
    } catch {
      // Cache miss — extract once below.
    }

    if (inflightCoverCache.has(cacheKey)) {
      return inflightCoverCache.get(cacheKey);
    }

    const task = (async () => {
      const page = await comicLibrary.page(comic, index);
      if (!page) {
        return null;
      }
      if (!page.stream || page.size > MAX_CACHED_ARCHIVE_COVER_BYTES) {
        return { directPage: page };
      }
      await fs.promises.mkdir(coverCacheDir, { recursive: true });
      const tempPath = `${filePath}.${process.pid}.${Date.now()}.tmp`;
      try {
        await pipeline(page.stream, fs.createWriteStream(tempPath));
        await fs.promises.rename(tempPath, filePath);
        const stat = await fs.promises.stat(filePath);
        return { filePath, size: stat.size, mime: page.mime, name: page.name };
      } catch (error) {
        await fs.promises.rm(tempPath, { force: true }).catch(() => {});
        throw error;
      }
    })().finally(() => {
      inflightCoverCache.delete(cacheKey);
    });

    inflightCoverCache.set(cacheKey, task);
    return task;
  }

  async function sendComicPage(response, request, comicLibrary, comic, index, cacheTag) {
    const etag = buildEtag(`${comic.etag || "unknown"}-${cacheTag}`);
    const cacheControl = "private, max-age=86400, stale-while-revalidate=604800";
    if (request.headers["if-none-match"] === etag) {
      response.writeHead(304, {
        ETag: etag,
        "Cache-Control": cacheControl,
      });
      response.end();
      return;
    }

    const isCoverRequest = cacheTag === "series-cover" || cacheTag === "cover";
    if (isCoverRequest && comic.type === "archive") {
      const pageMeta = comic.pages?.[index];
      if (pageMeta) {
        const cacheKey = crypto
          .createHash("sha256")
          .update(`${comic.id}:${etag}:${index}`)
          .digest("hex")
          .slice(0, 32);
        try {
          const cached = await ensureArchiveCoverCached(comicLibrary, comic, index, cacheKey);
          if (cached?.filePath) {
            response.writeHead(200, {
              "Content-Type": cached.mime || pageMeta.mime || "application/octet-stream",
              "Content-Length": cached.size,
              "Cache-Control": cacheControl,
              ETag: etag,
              "Content-Disposition": `inline; filename*=UTF-8''${encodeURIComponent(cached.name || pageMeta.name || "cover")}`,
            });
            await pipeline(fs.createReadStream(cached.filePath), response);
            return;
          }
          if (cached?.directPage) {
            const page = cached.directPage;
            response.writeHead(200, {
              "Content-Type": page.mime,
              "Content-Length": page.filePath || page.stream ? page.size : page.data.length,
              "Cache-Control": cacheControl,
              ETag: etag,
              "Content-Disposition": `inline; filename*=UTF-8''${encodeURIComponent(page.name)}`,
            });
            if (page.stream) {
              await pipeline(page.stream, response);
              return;
            }
            response.end(page.data);
            return;
          }
        } catch {
          // Fall through to standard page streaming if cache write fails.
        }
      }
    }

    let page;
    try {
      page = await comicLibrary.page(comic, index);
    } catch (error) {
      sendJson(response, 500, { error: `图片读取失败：${error.message}` });
      return;
    }

    if (!page) {
      sendJson(response, 404, { error: "页面不存在" });
      return;
    }

    response.writeHead(200, {
      "Content-Type": page.mime,
      "Content-Length": page.filePath || page.stream ? page.size : page.data.length,
      "Cache-Control": cacheControl,
      ETag: etag,
      "Content-Disposition": `inline; filename*=UTF-8''${encodeURIComponent(page.name)}`,
    });
    if (page.filePath) {
      await pipeline(fs.createReadStream(page.filePath), response);
      return;
    }
    if (page.stream) {
      await pipeline(page.stream, response);
      return;
    }
    response.end(page.data);
  }

  const server = http.createServer((request, response) => {
    handle(request, response).catch((error) => {
      if (!error.statusCode || error.statusCode >= 500) {
        console.error(error);
      }
      if (response.headersSent) {
        response.destroy();
        return;
      }
      if (error.retryAfterSeconds) {
        response.setHeader("Retry-After", String(error.retryAfterSeconds));
      }
      sendJson(response, error.statusCode || 500, {
        error: error.statusCode ? error.message : "服务器内部错误",
      });
    });
  });

  server.requestTimeout = 60_000;
  server.headersTimeout = 65_000;

  function flush() {
    return Promise.all([
      store.flush(),
      metadataStore.flush(),
      shelfStore.flush(),
      authStore.flush(),
    ]);
  }

  return { server, library, store, metadataStore, shelfStore, authStore, config, flush };
}

module.exports = { createApp };
