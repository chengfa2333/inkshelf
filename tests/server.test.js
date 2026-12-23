const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const zlib = require("node:zlib");
const { after, before, test } = require("node:test");
const { createApp } = require("../src/app");

function crc32(buffer) {
  let crc = 0xffffffff;
  for (const byte of buffer) {
    crc ^= byte;
    for (let bit = 0; bit < 8; bit += 1) {
      crc = (crc >>> 1) ^ (crc & 1 ? 0xedb88320 : 0);
    }
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function makeZip(files) {
  const localParts = [];
  const centralParts = [];
  let localOffset = 0;

  for (const [name, content] of files) {
    const nameBuffer = Buffer.from(name);
    const data = Buffer.from(content);
    const compressed = zlib.deflateRawSync(data);
    const checksum = crc32(data);

    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50, 0);
    local.writeUInt16LE(20, 4);
    local.writeUInt16LE(0x0800, 6);
    local.writeUInt16LE(8, 8);
    local.writeUInt32LE(checksum, 14);
    local.writeUInt32LE(compressed.length, 18);
    local.writeUInt32LE(data.length, 22);
    local.writeUInt16LE(nameBuffer.length, 26);
    localParts.push(local, nameBuffer, compressed);

    const central = Buffer.alloc(46);
    central.writeUInt32LE(0x02014b50, 0);
    central.writeUInt16LE(0x0314, 4);
    central.writeUInt16LE(20, 6);
    central.writeUInt16LE(0x0800, 8);
    central.writeUInt16LE(8, 10);
    central.writeUInt32LE(checksum, 16);
    central.writeUInt32LE(compressed.length, 20);
    central.writeUInt32LE(data.length, 24);
    central.writeUInt16LE(nameBuffer.length, 28);
    central.writeUInt32LE(localOffset, 42);
    centralParts.push(central, nameBuffer);

    localOffset += local.length + nameBuffer.length + compressed.length;
  }

  const centralDirectory = Buffer.concat(centralParts);
  const eocd = Buffer.alloc(22);
  eocd.writeUInt32LE(0x06054b50, 0);
  eocd.writeUInt16LE(files.length, 8);
  eocd.writeUInt16LE(files.length, 10);
  eocd.writeUInt32LE(centralDirectory.length, 12);
  eocd.writeUInt32LE(localOffset, 16);

  return Buffer.concat([...localParts, centralDirectory, eocd]);
}

function svgPage(label) {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="600" height="900"><rect width="600" height="900" fill="#171c22"/><text x="300" y="450" fill="#f3eee6" font-size="72" text-anchor="middle">${label}</text></svg>`;
}

let temporaryRoot;
let comicsDir;
let runtime;
let baseUrl;

const authHeaders = {
  Authorization: `Basic ${Buffer.from("reader:secret").toString("base64")}`,
};

async function request(pathname, options = {}) {
  return fetch(`${baseUrl}${pathname}`, options);
}

before(async () => {
  temporaryRoot = await fs.promises.mkdtemp(path.join(os.tmpdir(), "inkshelf-test-"));
  comicsDir = path.join(temporaryRoot, "comics");
  const dataDir = path.join(temporaryRoot, "data");
  const folderComic = path.join(comicsDir, "作者 A", "纸上旅行");
  await fs.promises.mkdir(folderComic, { recursive: true });
  await fs.promises.writeFile(path.join(folderComic, "001.svg"), svgPage("01"));
  await fs.promises.writeFile(path.join(folderComic, "002.svg"), svgPage("02"));

  const archive = makeZip([
    ["02.svg", svgPage("Archive 02")],
    ["01.svg", svgPage("Archive 01")],
    ["notes.txt", "ignored"],
  ]);
  await fs.promises.writeFile(path.join(comicsDir, "单行本.cbz"), archive);
  const groupedSeries = path.join(comicsDir, "分组系列");
  await fs.promises.mkdir(groupedSeries, { recursive: true });
  await fs.promises.writeFile(
    path.join(groupedSeries, "cover.svg"),
    svgPage("Folder Cover"),
  );
  await fs.promises.writeFile(
    path.join(groupedSeries, "第02话.cbz"),
    makeZip([["01.svg", svgPage("Grouped 02")]]),
  );
  await fs.promises.writeFile(
    path.join(groupedSeries, "第01话.cbz"),
    makeZip([
      ["01.svg", svgPage("Grouped 01")],
      [
        "ComicInfo.md",
        "# 分组第一话\n作者：章节作者\n简介：这是第一话压缩包内的简介。",
      ],
    ]),
  );
  await fs.promises.writeFile(
    path.join(groupedSeries, "ComicInfo.md"),
    [
      "---",
      "title: MD 系列标题",
      "author: MD 作者",
      "circle: MD 社团",
      "tags: [测试标签, 分类]",
      "description: 来自 Markdown 的简介。",
      "type: 日漫",
      "ageRating: 青少年",
      "---",
    ].join("\n"),
  );

  runtime = createApp({
    comicsDir,
    dataDir,
    appUser: "reader",
    appPassword: "secret",
  });
  await runtime.library.scan();
  await new Promise((resolve) => runtime.server.listen(0, "127.0.0.1", resolve));
  baseUrl = `http://127.0.0.1:${runtime.server.address().port}`;
});

after(async () => {
  await new Promise((resolve) => runtime.server.close(resolve));
  await fs.promises.rm(temporaryRoot, { recursive: true, force: true });
});

test("health endpoint is public", async () => {
  const response = await request("/api/health");
  assert.equal(response.status, 200);
  const health = await response.json();
  assert.equal(health.status, "ok");
  assert.equal(health.version, "2.22.0");
  assert.equal(health.revision, "dev");
});

test("series detail source is rendered as a real external link", async () => {
  const page = await (await request("/", { headers: authHeaders })).text();
  assert.match(
    page,
    /<div class="series-source-list" id="seriesDetailSource">本地图源<\/div>/,
  );
  assert.match(page, /<option value="name">按名称<\/option>/);
  assert.match(page, /<option value="author">按作者<\/option>/);
  assert.match(page, /id="metadataSortTitle"/);
  assert.match(page, /id="metadataCircle"/);
  assert.match(page, /id="knownCircles"/);
  assert.match(page, /id="seriesDetailCircleRow"/);
  assert.match(page, /id="metadataOriginalWorkField" hidden/);
  assert.match(page, /id="appVersionLabel"/);
  assert.match(page, /id="checkUpdateButton"/);
  const script = await fs.promises.readFile(
    path.join(__dirname, "..", "public", "app.js"),
    "utf8",
  );
  assert.match(script, /ui\.seriesDetailSource\.replaceChildren\(\)/);
  assert.match(script, /for \(const sourceLink of sourceLinks\)/);
  assert.match(script, /source\.href = sourceLink\.url/);
  assert.match(script, /source\.target = "_blank"/);
  assert.match(script, /source\.rel = "noopener noreferrer"/);
  assert.match(script, /function scheduleReaderLayout\(/);
  assert.match(script, /function setupLazyPageLoader\(/);
  assert.match(script, /state\.pageLoadObserver = new IntersectionObserver/);
  assert.match(script, /readerControlsFrame = requestAnimationFrame/);
  assert.match(script, /const SUPPORTS_CSS_ZOOM =/);
  assert.match(script, /!SUPPORTS_CSS_ZOOM \|\|/);
  assert.match(script, /function scheduleLibraryRefreshAfterReader\(/);
  assert.match(
    script,
    /const nextPageButton = ui\.pageTrayGrid\.querySelector\(/,
  );
  const style = await fs.promises.readFile(
    path.join(__dirname, "..", "public", "style.css"),
    "utf8",
  );
  assert.match(style, /zoom: var\(--reader-zoom, 1\)/);
  assert.match(style, /\.reader-stage\.is-zoomed \.page-hotzone/);
  assert.match(script, /if \(mode === "name"\)/);
  assert.match(script, /if \(mode === "author"\)/);
  assert.match(script, /sortTitle: ui\.metadataSortTitle\.value/);
  assert.match(script, /circle: ui\.metadataCircle\.value/);
  assert.match(script, /ui\.seriesDetailCircleRow\.hidden = !circle/);
  assert.match(script, /async function loadAppVersion\(/);
  assert.match(script, /async function checkForUpdates\(/);
  assert.match(script, /apiJson\("\/api\/update\/check"\)/);
  assert.match(script, /ui\.metadataContentType\.value !== "doujinshi"/);
  assert.match(script, /originalWork: ui\.metadataOriginalWork\.value/);
});

test("library API requires configured authentication", async () => {
  const unauthorized = await request("/api/comics");
  assert.equal(unauthorized.status, 401);
  assert.match(unauthorized.headers.get("www-authenticate"), /Basic/);

  const response = await request("/api/series", { headers: authHeaders });
  assert.equal(response.status, 200);
  const payload = await response.json();
  assert.equal(payload.series.length, 3);
  assert.ok(Array.isArray(payload.shelves));
});

test("archives in one folder become ordered chapters of one series", async () => {
  const response = await request("/api/series", { headers: authHeaders });
  const { series } = await response.json();
  const grouped = series.find((item) => item.chapterCount === 2);
  assert.ok(grouped);
  assert.equal(grouped.title, "MD 系列标题");
  assert.equal(grouped.author, "MD 作者");
  assert.equal(grouped.circle, "MD 社团");
  assert.deepEqual(
    grouped.tags.map((tag) => tag.name),
    ["测试标签", "分类"],
  );
  assert.equal(grouped.chapterCount, 2);
  assert.deepEqual(
    grouped.chapters.map((chapter) => chapter.label),
    ["第一话", "第二话"],
  );
  assert.deepEqual(
    grouped.chapters.map((chapter) => chapter.title),
    ["分组第一话", "第02话"],
  );
  assert.equal(grouped.chapters[0].author, "章节作者");
  assert.match(grouped.chapters[0].description, /第一话压缩包内的简介/);
  const coverResponse = await request(`/api/series/${grouped.id}/cover`, {
    headers: authHeaders,
  });
  assert.equal(coverResponse.status, 200);
  assert.match(await coverResponse.text(), /Folder Cover/);
});

test("chapter title, order and description can be edited independently", async () => {
  const response = await request("/api/series", { headers: authHeaders });
  const { series } = await response.json();
  const grouped = series.find((item) => item.chapterCount === 2);
  const chapter = grouped.chapters[0];

  const updateResponse = await request(
    `/api/series/${grouped.id}/chapters/${chapter.id}`,
    {
      method: "PUT",
      headers: { ...authHeaders, "Content-Type": "application/json" },
      body: JSON.stringify({
        title: "自定义章节标题",
        order: 99,
        description: "自定义章节简介",
      }),
    },
  );
  assert.equal(updateResponse.status, 200);
  const updated = await updateResponse.json();
  const edited = updated.series.chapters.find((item) => item.id === chapter.id);
  assert.equal(edited.title, "自定义章节标题");
  assert.equal(edited.order, 99);
  assert.equal(edited.description, "自定义章节简介");

  const resetResponse = await request(
    `/api/series/${grouped.id}/chapters/${chapter.id}`,
    { method: "DELETE", headers: authHeaders },
  );
  assert.equal(resetResponse.status, 200);
  const resetChapter = (await resetResponse.json()).series.chapters.find(
    (item) => item.id === chapter.id,
  );
  assert.equal(resetChapter.title, "分组第一话");
  assert.match(resetChapter.description, /第一话压缩包内的简介/);
});

test("custom covers support local uploads and remote URLs", async () => {
  const libraryResponse = await request("/api/series", { headers: authHeaders });
  const { series } = await libraryResponse.json();
  const comic = series[0];
  const onePixelPng =
    "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=";

  const localResponse = await request(`/api/series/${comic.id}/cover`, {
    method: "PUT",
    headers: { ...authHeaders, "Content-Type": "application/json" },
    body: JSON.stringify({ mode: "local", dataUrl: onePixelPng }),
  });
  assert.equal(localResponse.status, 200);
  assert.equal((await localResponse.json()).series.coverMode, "local");

  const largeCover = `data:image/png;base64,${Buffer.concat([
    Buffer.from("89504e470d0a1a0a", "hex"),
    Buffer.alloc(80 * 1024, 1),
  ]).toString("base64")}`;
  const largeLocalResponse = await request(`/api/series/${comic.id}/cover`, {
    method: "PUT",
    headers: { ...authHeaders, "Content-Type": "application/json" },
    body: JSON.stringify({ mode: "local", dataUrl: largeCover }),
  });
  assert.equal(largeLocalResponse.status, 200);
  assert.equal((await largeLocalResponse.json()).series.coverMode, "local");

  const coverResponse = await request(`/api/series/${comic.id}/cover`, {
    headers: authHeaders,
  });
  assert.equal(coverResponse.status, 200);
  assert.equal(coverResponse.headers.get("content-type"), "image/png");

  const urlResponse = await request(`/api/series/${comic.id}/cover`, {
    method: "PUT",
    headers: { ...authHeaders, "Content-Type": "application/json" },
    body: JSON.stringify({
      mode: "url",
      url: "https://example.com/cover.jpg",
    }),
  });
  assert.equal(urlResponse.status, 200);
  const redirectResponse = await request(`/api/series/${comic.id}/cover`, {
    headers: authHeaders,
    redirect: "manual",
  });
  assert.equal(redirectResponse.status, 302);
  assert.equal(
    redirectResponse.headers.get("location"),
    "https://example.com/cover.jpg",
  );
});

test("folder and compressed comics expose readable pages", async () => {
  const libraryResponse = await request("/api/comics", { headers: authHeaders });
  const { comics } = await libraryResponse.json();
  const folderComic = comics.find((comic) => comic.type === "folder");
  const archiveComic = comics.find((comic) => comic.sourceTitle === "单行本");

  const cover = await request(`/api/comics/${folderComic.id}/cover`, {
    headers: authHeaders,
  });
  assert.equal(cover.status, 200);
  assert.equal(cover.headers.get("content-type"), "image/svg+xml");
  assert.match(await cover.text(), /<svg/);

  const archivePage = await request(`/api/comics/${archiveComic.id}/pages/1`, {
    headers: authHeaders,
  });
  assert.equal(archivePage.status, 200);
  assert.match(await archivePage.text(), /Archive 02/);
});

test("progress and favorite state persist through the API", async () => {
  const libraryResponse = await request("/api/comics", { headers: authHeaders });
  const { comics } = await libraryResponse.json();
  const comic = comics.find((item) => item.pageCount > 1);

  const progressResponse = await request("/api/progress", {
    method: "PUT",
    headers: { ...authHeaders, "Content-Type": "application/json" },
    body: JSON.stringify({
      clientId: "inkshelf-shared-library",
      comicId: comic.id,
      page: 1,
      total: comic.pageCount,
    }),
  });
  assert.equal(progressResponse.status, 200);

  const favoriteResponse = await request("/api/favorite", {
    method: "PUT",
    headers: { ...authHeaders, "Content-Type": "application/json" },
    body: JSON.stringify({
      clientId: "inkshelf-shared-library",
      comicId: comic.id,
      favorite: true,
    }),
  });
  assert.equal(favoriteResponse.status, 200);

  const stateResponse = await request(
    "/api/state?clientId=inkshelf-shared-library",
    { headers: authHeaders },
  );
  const reading = await stateResponse.json();
  assert.equal(reading.progress[comic.id].page, 1);
  assert.equal(reading.favorites[comic.id] !== undefined, true);
});

test("comic metadata supports editable fields, links and search", async () => {
  const libraryResponse = await request("/api/series", { headers: authHeaders });
  const { series } = await libraryResponse.json();
  const comic = series.find((item) => item.title === "纸上旅行");

  const metadata = {
    title: "自定义标题",
    originalTitle: "Original Title",
    sortTitle: "0000 排序标题",
    originalWork: "原作作品",
    author: "测试作者",
    circle: "测试社团",
    contentType: "manga",
    ageRating: "explicit",
    language: "zh",
    releaseDate: "2026-12-14",
    status: "ongoing",
    description: "一本用于验证搜索和来源链接的漫画。",
    tags: [
      { name: "科幻", type: "local", source: "", url: "" },
      { name: "冒险", type: "local", source: "", url: "" },
    ],
    links: [
      {
        label: "E-Hentai",
        url: "https://e-hentai.org/g/000000/abcdef1234/",
      },
      {
        label: "Kemono",
        url: "https://kemono.su/example/post/1",
      },
    ],
  };
  const updateResponse = await request(`/api/series/${comic.id}/metadata`, {
    method: "PUT",
    headers: { ...authHeaders, "Content-Type": "application/json" },
    body: JSON.stringify(metadata),
  });
  assert.equal(updateResponse.status, 200);
  const updated = await updateResponse.json();
  assert.equal(updated.series.title, "自定义标题");
  assert.equal(updated.series.originalTitle, "Original Title");
  assert.equal(updated.series.sortTitle, "0000 排序标题");
  assert.equal(updated.series.originalWork, "原作作品");
  assert.equal(updated.series.author, "测试作者");
  assert.equal(updated.series.circle, "测试社团");
  assert.equal(updated.series.contentType, "manga");
  assert.equal(updated.series.ageRating, "explicit");
  assert.equal(updated.series.language, "zh");
  assert.equal(updated.series.releaseDate, "2026-12-14");
  assert.equal(updated.series.status, "ongoing");
  assert.equal(updated.markdownSynced, true);
  const syncedMarkdown = await fs.promises.readFile(
    path.join(comicsDir, comic.relativePath, "ComicInfo.md"),
    "utf8",
  );
  assert.match(syncedMarkdown, /language: zh/);
  assert.match(syncedMarkdown, /releaseDate: 2026-12-14/);
  assert.match(syncedMarkdown, /sortTitle: "0000 排序标题"/);
  assert.match(syncedMarkdown, /originalWork: "原作作品"/);
  assert.match(syncedMarkdown, /circle: "测试社团"/);
  assert.match(syncedMarkdown, /社团：测试社团/);
  assert.match(syncedMarkdown, /status: ongoing/);
  assert.equal(updated.series.tags[0].name, "科幻");
  assert.equal(updated.series.links[0].label, "E-Hentai");
  assert.equal(updated.series.links[1].label, "Kemono");
  assert.equal(updated.series.links.length, 2);

  const sortTitleSearch = await request(
    `/api/series?q=${encodeURIComponent("0000 排序标题")}`,
    { headers: authHeaders },
  );
  const sortTitleResult = await sortTitleSearch.json();
  assert.equal(sortTitleResult.series.length, 1);
  assert.equal(sortTitleResult.series[0].id, comic.id);

  const originalWorkSearch = await request(
    `/api/series?q=${encodeURIComponent("原作作品")}`,
    { headers: authHeaders },
  );
  const originalWorkResult = await originalWorkSearch.json();
  assert.equal(originalWorkResult.series.length, 1);
  assert.equal(originalWorkResult.series[0].id, comic.id);

  const nameSorted = await (
    await request("/api/series?sort=name", { headers: authHeaders })
  ).json();
  assert.equal(nameSorted.series[0].id, comic.id);

  const authorSorted = await (
    await request("/api/series?sort=author", { headers: authHeaders })
  ).json();
  assert.equal(authorSorted.series.find((item) => item.id === comic.id).author, "测试作者");

  const authorSearch = await request(
    `/api/series?q=${encodeURIComponent("测试作者")}`,
    { headers: authHeaders },
  );
  const authorResult = await authorSearch.json();
  assert.equal(authorResult.series.length, 1);
  assert.equal(authorResult.series[0].id, comic.id);

  const circleSearch = await request(
    `/api/series?q=${encodeURIComponent("测试社团")}`,
    { headers: authHeaders },
  );
  const circleResult = await circleSearch.json();
  assert.equal(circleResult.series.length, 1);
  assert.equal(circleResult.series[0].id, comic.id);

  const tagSearch = await request(
    `/api/series?q=${encodeURIComponent("冒险")}`,
    { headers: authHeaders },
  );
  assert.equal((await tagSearch.json()).series.length, 1);

  const ratingSearch = await request(
    `/api/series?q=${encodeURIComponent("成人内容")}`,
    { headers: authHeaders },
  );
  assert.equal((await ratingSearch.json()).series.length, 1);

  const typeFilter = await request(
    `/api/series?type=manga&q=${encodeURIComponent("自定义标题")}`,
    {
    headers: authHeaders,
    },
  );
  assert.equal((await typeFilter.json()).series.length, 1);

  const invalidResponse = await request(`/api/series/${comic.id}/metadata`, {
    method: "PUT",
    headers: { ...authHeaders, "Content-Type": "application/json" },
    body: JSON.stringify({
      ...metadata,
      links: [{ label: "不安全链接", url: "javascript:alert(1)" }],
    }),
  });
  assert.equal(invalidResponse.status, 400);

  const resetResponse = await request(`/api/series/${comic.id}/metadata`, {
    method: "DELETE",
    headers: authHeaders,
  });
  assert.equal(resetResponse.status, 200);
  assert.equal((await resetResponse.json()).series.title, comic.sourceTitle);
  await assert.rejects(
    fs.promises.access(path.join(comicsDir, comic.relativePath, "ComicInfo.md")),
  );
});

test("custom shelves can be created, edited and assigned", async () => {
  const libraryResponse = await request("/api/series", { headers: authHeaders });
  const { series } = await libraryResponse.json();
  const first = series[0];
  const second = series[1];

  const createResponse = await request("/api/shelves", {
    method: "POST",
    headers: { ...authHeaders, "Content-Type": "application/json" },
    body: JSON.stringify({
      name: "夜读书架",
      description: "晚上看的漫画",
      seriesIds: [first.id],
    }),
  });
  assert.equal(createResponse.status, 201);
  const created = await createResponse.json();
  assert.equal(created.shelf.name, "夜读书架");
  assert.deepEqual(created.shelf.seriesIds, [first.id]);

  const membershipResponse = await request("/api/shelves/memberships", {
    method: "PUT",
    headers: { ...authHeaders, "Content-Type": "application/json" },
    body: JSON.stringify({
      seriesId: second.id,
      shelfIds: [created.shelf.id],
    }),
  });
  assert.equal(membershipResponse.status, 200);
  const membership = await membershipResponse.json();
  assert.deepEqual(
    new Set(membership.shelves[0].seriesIds),
    new Set([first.id, second.id]),
  );

  const updateResponse = await request(`/api/shelves/${created.shelf.id}`, {
    method: "PUT",
    headers: { ...authHeaders, "Content-Type": "application/json" },
    body: JSON.stringify({
      name: "深夜书架",
      description: "",
      seriesIds: [second.id],
    }),
  });
  assert.equal(updateResponse.status, 200);
  assert.equal((await updateResponse.json()).shelf.name, "深夜书架");

  const deleteResponse = await request(`/api/shelves/${created.shelf.id}`, {
    method: "DELETE",
    headers: authHeaders,
  });
  assert.equal(deleteResponse.status, 200);
  assert.equal((await deleteResponse.json()).shelves.length, 0);
});

test("web assets carry the expected security headers", async () => {
  const response = await request("/", { headers: authHeaders });
  assert.equal(response.status, 200);
  assert.match(response.headers.get("content-security-policy"), /default-src 'self'/);
  assert.equal(response.headers.get("x-content-type-options"), "nosniff");
  const html = await response.text();
  assert.match(html, /书架/);
  assert.match(html, /id="readerFitSelect"/);
  assert.match(html, /<script type="module" src="\/app\.js"><\/script>/);

  const jsResponse = await request("/app.js", { headers: authHeaders });
  assert.equal(jsResponse.status, 200);
  const jsText = await jsResponse.text();
  assert.match(jsText, /function updateReaderLayout\(/);

  const apiModuleResponse = await request("/js/api-client.js", {
    headers: authHeaders,
  });
  assert.equal(apiModuleResponse.status, 200);
  assert.match(apiModuleResponse.headers.get("content-type"), /text\/javascript/);
  assert.match(await apiModuleResponse.text(), /export function createApiClient/);

  const cssResponse = await request("/style.css", { headers: authHeaders });
  assert.equal(cssResponse.status, 200);
  const cssText = await cssResponse.text();
  assert.doesNotMatch(cssText, /max-height:\s*100%\s*!important/);
});
