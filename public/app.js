import { createApiClient } from "./js/api-client.js";

(() => {
  "use strict";

  let CLIENT_ID = "inkshelf-shared-library";
  const SETTINGS_KEY = "inkshelf.reader-settings.v1";
  const SORT_KEY = "inkshelf.sort.v1";
  const CHAPTER_SORT_KEY = "inkshelf.chapter-sort.v1";
  const DETAIL_CACHE_LIMIT = 100;
  const APPEARANCE_KEY = "inkshelf.appearance.v2";
  const LEGACY_APPEARANCE_KEY = "inkshelf.appearance.v1";
  const MAX_HISTORY_PAGE_LABEL = 10_000;
  const SUPPORTS_CSS_ZOOM =
    typeof CSS !== "undefined" &&
    typeof CSS.supports === "function" &&
    CSS.supports("zoom", "1.5");

  const DEFAULT_SETTINGS = Object.freeze({
    mode: "single",
    direction: "rtl",
    fit: "screen",
    theme: "ink",
    autoRefresh: true,
  });
  const CONTENT_TYPE_LABELS = Object.freeze({
    manga: "日漫",
    manhua: "国漫",
    manhwa: "韩漫",
    comic: "欧美漫画",
    webtoon: "条漫",
    doujinshi: "同人志",
    artbook: "画集",
    novel: "轻小说",
    other: "其他",
  });
  const AGE_RATING_LABELS = Object.freeze({
    all: "全年龄",
    teen: "青少年",
    mature: "成熟内容",
    explicit: "成人内容",
    unknown: "未分级",
  });
  const LANGUAGE_LABELS = Object.freeze({
    zh: "中文",
    ja: "日文",
    en: "英文",
    ko: "韩文",
    other: "其他",
  });
  const STATUS_LABELS = Object.freeze({
    unknown: "未知",
    ongoing: "连载中",
    completed: "已完结",
    hiatus: "休刊",
    cancelled: "已取消",
  });
  const FONT_STACKS = Object.freeze({
    system:
      '-apple-system, BlinkMacSystemFont, "SF Pro Display", "SF Pro Text", "Segoe UI Variable", "Segoe UI", "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", "Noto Sans CJK SC", sans-serif',
    serif:
      '"Iowan Old Style", "Palatino Linotype", "Songti SC", "STSong", SimSun, Georgia, serif',
    mono:
      '"SFMono-Regular", "Cascadia Code", Consolas, "Microsoft YaHei", monospace',
  });
  const DEFAULT_APPEARANCE = Object.freeze({
    appName: "书架",
    fontSize: 18,
    sidebarWidth: 260,
    fontFamily: "system",
  });

  function element(id) {
    return document.getElementById(id);
  }

  const ui = {
    appShell: element("appShell"),
    siteHeader: element("siteHeader"),
    headerContext: element("headerContext"),
    headerBackButton: element("headerBackButton"),
    headerSeriesTitle: element("headerSeriesTitle"),
    brandName: element("brandName"),
    brandSeal: element("brandSeal"),
    sidebar: element("sidebar"),
    sidebarToggleButton: element("sidebarToggleButton"),
    sidebarScrim: element("sidebarScrim"),
    searchInput: element("searchInput"),
    refreshButton: element("refreshButton"),
    rescanButton: element("rescanButton"),
    settingsButton: element("settingsButton"),
    allCount: element("allCount"),
    recentCount: element("recentCount"),
    favoriteCount: element("favoriteCount"),
    historyCount: element("historyCount"),
    customShelvesNav: element("customShelvesNav"),
    newShelfButton: element("newShelfButton"),
    shelfManageButton: element("shelfManageButton"),
    sidebarAccount: element("sidebarAccount"),
    currentUserButton: element("currentUserButton"),
    currentUserAvatar: element("currentUserAvatar"),
    currentUserName: element("currentUserName"),
    currentUserMeta: element("currentUserMeta"),
    logoutButton: element("logoutButton"),
    appVersionLabel: element("appVersionLabel"),
    checkUpdateButton: element("checkUpdateButton"),
    applyUpdateButton: element("applyUpdateButton"),
    updateStatusText: element("updateStatusText"),
    libraryHero: element("libraryHero"),
    heroEyebrow: element("heroEyebrow"),
    heroTitle: element("heroTitle"),
    heroDescription: element("heroDescription"),
    heroComicCount: element("heroComicCount"),
    heroPageCount: element("heroPageCount"),
    heroProgressCount: element("heroProgressCount"),
    libraryTitle: element("libraryTitle"),
    libraryPage: element("libraryPage"),
    librarySubtitle: element("librarySubtitle"),
    sortSelect: element("sortSelect"),
    typeFilter: element("typeFilter"),
    ratingFilter: element("ratingFilter"),
    comicGrid: element("comicGrid"),
    libraryTools: element("libraryTools"),
    historyPanel: element("historyPanel"),
    historySummary: element("historySummary"),
    clearHistoryButton: element("clearHistoryButton"),
    historyList: element("historyList"),
    emptyState: element("emptyState"),
    emptyTitle: element("emptyTitle"),
    emptyDescription: element("emptyDescription"),
    emptyScanButton: element("emptyScanButton"),
    seriesPage: element("seriesPage"),
    seriesBackdrop: element("seriesBackdrop"),
    seriesCoverImage: element("seriesCoverImage"),
    seriesFavoriteButton: element("seriesFavoriteButton"),
    continueSeriesButton: element("continueSeriesButton"),
    editSeriesButton: element("editSeriesButton"),
    seriesHeroType: element("seriesHeroType"),
    seriesHeroPages: element("seriesHeroPages"),
    seriesHeroTime: element("seriesHeroTime"),
    seriesProgressRing: element("seriesProgressRing"),
    seriesProgressText: element("seriesProgressText"),
    seriesKicker: element("seriesKicker"),
    seriesDetailTitle: element("seriesDetailTitle"),
    seriesOriginalTitle: element("seriesOriginalTitle"),
    seriesDetailOriginalWorkRow: element("seriesDetailOriginalWorkRow"),
    seriesDetailOriginalWork: element("seriesDetailOriginalWork"),
    seriesDetailAuthor: element("seriesDetailAuthor"),
    seriesDetailCircleRow: element("seriesDetailCircleRow"),
    seriesDetailCircle: element("seriesDetailCircle"),
    seriesDetailType: element("seriesDetailType"),
    seriesDetailRating: element("seriesDetailRating"),
    seriesDetailLanguage: element("seriesDetailLanguage"),
    seriesDetailReleaseDate: element("seriesDetailReleaseDate"),
    seriesDetailStatus: element("seriesDetailStatus"),
    seriesDetailSource: element("seriesDetailSource"),
    seriesDetailTags: element("seriesDetailTags"),
    seriesDetailDescription: element("seriesDetailDescription"),
    seriesChapterCount: element("seriesChapterCount"),
    seriesChapterSort: element("seriesChapterSort"),
    seriesPageEditButton: element("seriesPageEditButton"),
    seriesDownloadButton: element("seriesDownloadButton"),
    seriesChaptersTab: element("seriesChaptersTab"),
    seriesDescriptionSection: element("seriesDescriptionSection"),
    seriesFactsSection: element("seriesFactsSection"),
    seriesChapterList: element("seriesChapterList"),
    readerShell: element("readerShell"),
    readerHeader: element("readerHeader"),
    closeReaderButton: element("closeReaderButton"),
    readerTitle: element("readerTitle"),
    readerLocation: element("readerLocation"),
    previousChapterButton: element("previousChapterButton"),
    nextChapterButton: element("nextChapterButton"),
    metadataEditButton: element("metadataEditButton"),
    favoriteButton: element("favoriteButton"),
    modeButton: element("modeButton"),
    readerModeSelect: element("readerModeSelect"),
    directionButton: element("directionButton"),
    fitButton: element("fitButton"),
    readerFitSelect: element("readerFitSelect"),
    zoomOutButton: element("zoomOutButton"),
    zoomInButton: element("zoomInButton"),
    zoomLabel: element("zoomLabel"),
    pageTrayButton: element("pageTrayButton"),
    readerDownloadButton: element("readerDownloadButton"),
    fullscreenButton: element("fullscreenButton"),
    readerSettingsButton: element("readerSettingsButton"),
    readerMoreButton: element("readerMoreButton"),
    readerControlsPopover: element("readerControlsPopover"),
    readerStage: element("readerStage"),
    pageCanvas: element("pageCanvas"),
    previousZone: element("previousZone"),
    nextZone: element("nextZone"),
    readerLoading: element("readerLoading"),
    readerMessage: element("readerMessage"),
    readerMessageText: element("readerMessageText"),
    readerFooter: element("readerFooter"),
    pageCounter: element("pageCounter"),
    pageRange: element("pageRange"),
    pageHoverBubble: element("pageHoverBubble"),
    readerPageIndicator: element("readerPageIndicator"),
    readerPageJumpForm: element("readerPageJumpForm"),
    readerPageJumpInput: element("readerPageJumpInput"),
    readerNextChapterPrompt: element("readerNextChapterPrompt"),
    readerNextChapterLabel: element("readerNextChapterLabel"),
    progressRead: element("progressRead"),
    previousButton: element("previousButton"),
    nextButton: element("nextButton"),
    pageTray: element("pageTray"),
    closePageTrayButton: element("closePageTrayButton"),
    pageTrayGrid: element("pageTrayGrid"),
    pageTrayCount: element("pageTrayCount"),
    chapterDialog: element("chapterDialog"),
    chapterSeriesTitle: element("chapterSeriesTitle"),
    chapterSeriesMeta: element("chapterSeriesMeta"),
    chapterSeriesDescription: element("chapterSeriesDescription"),
    chapterList: element("chapterList"),
    closeChapterDialogButton: element("closeChapterDialogButton"),
    chapterEditDialog: element("chapterEditDialog"),
    chapterEditForm: element("chapterEditForm"),
    chapterEditTitle: element("chapterEditTitle"),
    chapterEditOrder: element("chapterEditOrder"),
    chapterEditDescription: element("chapterEditDescription"),
    chapterEditSource: element("chapterEditSource"),
    chapterEditError: element("chapterEditError"),
    closeChapterEditButton: element("closeChapterEditButton"),
    cancelChapterEditButton: element("cancelChapterEditButton"),
    resetChapterButton: element("resetChapterButton"),
    saveChapterButton: element("saveChapterButton"),
    coverLightbox: element("coverLightbox"),
    coverLightboxImage: element("coverLightboxImage"),
    closeCoverLightboxButton: element("closeCoverLightboxButton"),
    settingsDialog: element("settingsDialog"),
    settingMode: element("settingMode"),
    settingDirection: element("settingDirection"),
    settingFit: element("settingFit"),
    settingTheme: element("settingTheme"),
    settingAppName: element("settingAppName"),
    settingFontFamily: element("settingFontFamily"),
    settingFontSize: element("settingFontSize"),
    settingFontSizeValue: element("settingFontSizeValue"),
    settingSidebarWidth: element("settingSidebarWidth"),
    settingSidebarWidthValue: element("settingSidebarWidthValue"),
    settingAutoRefresh: element("settingAutoRefresh"),
    metadataCoverMode: element("metadataCoverMode"),
    metadataCoverFile: element("metadataCoverFile"),
    metadataCoverUrl: element("metadataCoverUrl"),
    metadataCoverPreview: element("metadataCoverPreview"),
    coverLocalField: element("coverLocalField"),
    coverUrlField: element("coverUrlField"),
    metadataDialog: element("metadataDialog"),
    metadataForm: element("metadataForm"),
    metadataSourcePath: element("metadataSourcePath"),
    metadataTitle: element("metadataTitle"),
    metadataOriginalTitle: element("metadataOriginalTitle"),
    metadataSortTitle: element("metadataSortTitle"),
    metadataAuthor: element("metadataAuthor"),
    metadataCircle: element("metadataCircle"),
    metadataOriginalWorkField: element("metadataOriginalWorkField"),
    metadataOriginalWork: element("metadataOriginalWork"),
    metadataTags: element("metadataTags"),
    metadataContentType: element("metadataContentType"),
    metadataAgeRating: element("metadataAgeRating"),
    metadataLanguage: element("metadataLanguage"),
    metadataReleaseDate: element("metadataReleaseDate"),
    metadataStatus: element("metadataStatus"),
    metadataDescription: element("metadataDescription"),
    metadataLinkList: element("metadataLinkList"),
    metadataFormError: element("metadataFormError"),
    metadataShelfList: element("metadataShelfList"),
    addMetadataLinkButton: element("addMetadataLinkButton"),
    resetMetadataButton: element("resetMetadataButton"),
    cancelMetadataButton: element("cancelMetadataButton"),
    closeMetadataButton: element("closeMetadataButton"),
    knownAuthors: element("knownAuthors"),
    knownCircles: element("knownCircles"),
    knownTags: element("knownTags"),
    shelfDialog: element("shelfDialog"),
    shelfForm: element("shelfForm"),
    shelfDialogTitle: element("shelfDialogTitle"),
    shelfName: element("shelfName"),
    shelfDescription: element("shelfDescription"),
    shelfSeriesList: element("shelfSeriesList"),
    shelfFormError: element("shelfFormError"),
    closeShelfDialogButton: element("closeShelfDialogButton"),
    cancelShelfButton: element("cancelShelfButton"),
    deleteShelfButton: element("deleteShelfButton"),
    saveShelfButton: element("saveShelfButton"),
    authGate: element("authGate"),
    authForm: element("authForm"),
    authKicker: element("authKicker"),
    authTitle: element("authTitle"),
    authDescription: element("authDescription"),
    authUsername: element("authUsername"),
    authDisplayNameField: element("authDisplayNameField"),
    authDisplayName: element("authDisplayName"),
    authPassword: element("authPassword"),
    authError: element("authError"),
    authSubmitButton: element("authSubmitButton"),
    authFootnote: element("authFootnote"),
    userAdminDialog: element("userAdminDialog"),
    closeUserAdminButton: element("closeUserAdminButton"),
    groupsAdminTab: element("groupsAdminTab"),
    usersAdminTab: element("usersAdminTab"),
    groupsAdminPanel: element("groupsAdminPanel"),
    usersAdminPanel: element("usersAdminPanel"),
    newGroupButton: element("newGroupButton"),
    newUserButton: element("newUserButton"),
    groupAdminList: element("groupAdminList"),
    userAdminList: element("userAdminList"),
    groupEditorDialog: element("groupEditorDialog"),
    groupEditorForm: element("groupEditorForm"),
    groupEditorTitle: element("groupEditorTitle"),
    groupEditName: element("groupEditName"),
    groupEditDescription: element("groupEditDescription"),
    groupEditAllAccess: element("groupEditAllAccess"),
    groupSeriesEditor: element("groupSeriesEditor"),
    groupSeriesList: element("groupSeriesList"),
    groupEditorError: element("groupEditorError"),
    deleteGroupButton: element("deleteGroupButton"),
    closeGroupEditorButton: element("closeGroupEditorButton"),
    cancelGroupEditorButton: element("cancelGroupEditorButton"),
    saveGroupButton: element("saveGroupButton"),
    userEditorDialog: element("userEditorDialog"),
    userEditorForm: element("userEditorForm"),
    userEditorTitle: element("userEditorTitle"),
    userEditUsername: element("userEditUsername"),
    userEditDisplayName: element("userEditDisplayName"),
    userEditPassword: element("userEditPassword"),
    userEditPasswordLabel: element("userEditPasswordLabel"),
    userEditPasswordHint: element("userEditPasswordHint"),
    userEditIsAdmin: element("userEditIsAdmin"),
    userGroupList: element("userGroupList"),
    userEditorError: element("userEditorError"),
    deleteUserButton: element("deleteUserButton"),
    closeUserEditorButton: element("closeUserEditorButton"),
    cancelUserEditorButton: element("cancelUserEditorButton"),
    saveUserButton: element("saveUserButton"),
    toast: element("toast"),
  };

  const state = {
    auth: {
      mode: null,
      user: null,
      setupRequired: false,
    },
    comics: [],
    shelves: [],
    reading: {
      progress: {},
      favorites: {},
      history: {},
    },
    view: "all",
    query: "",
    typeFilter: "",
    ratingFilter: "",
    sort: readStorage(SORT_KEY, "alpha"),
    settings: loadSettings(),
    appearance: loadAppearance(),
    librarySignature: "",
    scannedAt: null,
    loading: false,
    reader: null,
    readerControlsTimer: null,
    readerControlsFrame: 0,
    readerLayoutFrame: 0,
    readerLayoutOptions: null,
    autoRefreshTimer: null,
    pageObserver: null,
    pageLoadObserver: null,
    stageResizeObserver: null,
    progressTimer: null,
    toastTimer: null,
    detailCache: new Map(),
    initPromise: null,
    sidebarCloseTimer: null,
    seriesViewId: null,
    chapterSort: readStorage(CHAPTER_SORT_KEY, "order"),
    pendingCoverDataUrl: "",
    editingChapter: null,
    metadataComicId: null,
    editingShelfId: null,
    adminGroups: [],
    adminUsers: [],
    editingGroupId: null,
    editingUserId: null,
    appStarted: false,
    appVersion: "",
    appRevision: "",
  };

  const { apiJson, apiPut } = createApiClient({
    getState: () => state,
    onUnauthorized: () => window.location.reload(),
  });

  function readStorage(key, fallback) {
    try {
      return localStorage.getItem(key) || fallback;
    } catch {
      return fallback;
    }
  }

  function writeStorage(key, value) {
    try {
      localStorage.setItem(key, value);
    } catch {
      // The reader still works when private browsing disables storage.
    }
  }

  function isAdminUser() {
    return Boolean(state.auth.user?.isAdmin);
  }

  function setAuthUser(user) {
    state.auth.user = user;
    CLIENT_ID = user?.clientId || "inkshelf-shared-library";
    const displayName = user?.displayName || user?.username || "未登录";
    ui.currentUserName.textContent = displayName;
    ui.currentUserAvatar.textContent = displayName.charAt(0) || "书";
    const groupNames =
      user?.groupNames?.length
        ? user.groupNames
        : (user?.groupIds || [])
            .map((id) => state.adminGroups.find((group) => group.id === id)?.name)
            .filter(Boolean);
    ui.currentUserMeta.textContent = user?.isAdmin
      ? "管理员"
      : groupNames.slice(0, 2).join("、") || "普通用户";
    const admin = isAdminUser();
    ui.currentUserButton.title = admin ? "用户与用户组" : displayName;
    ui.logoutButton.hidden = state.auth.mode === "basic";
    ui.rescanButton.hidden = !admin;
    ui.newShelfButton.hidden = !admin;
    if (!admin) {
      ui.shelfManageButton.hidden = true;
    }
    ui.editSeriesButton.hidden = !admin;
    ui.seriesPageEditButton.hidden = !admin;
    ui.metadataEditButton.hidden = !admin;
  }

  function showAuthGate(status) {
    state.auth.mode = status.mode;
    state.auth.setupRequired = Boolean(status.setupRequired);
    const setup = Boolean(status.setupRequired);
    ui.authGate.hidden = false;
    ui.appShell.inert = true;
    ui.appShell.setAttribute("aria-hidden", "true");
    ui.authKicker.textContent = setup ? "FIRST-TIME SETUP" : "WELCOME BACK";
    ui.authTitle.textContent = setup ? "创建管理员账号" : "登录书架";
    ui.authDescription.textContent = setup
      ? "首次使用需要设置管理员用户名和密码。密码至少 8 个字符。"
      : "请输入账号和密码继续阅读。";
    ui.authUsername.value = setup ? "admin" : "";
    ui.authUsername.readOnly = false;
    ui.authDisplayNameField.hidden = !setup;
    ui.authDisplayName.value = "";
    ui.authPassword.value = "";
    ui.authPassword.autocomplete = setup ? "new-password" : "current-password";
    ui.authSubmitButton.textContent = setup ? "创建并进入" : "登录";
    ui.authFootnote.textContent = setup
      ? "账号、密码哈希和用户组保存在应用数据目录，不会写入漫画目录。"
      : "账号由管理员创建；登录状态保持 30 天。";
    ui.authError.hidden = true;
    document.body.classList.add("auth-open");
    requestAnimationFrame(() => {
      (setup ? ui.authPassword : ui.authUsername).focus();
    });
  }

  function hideAuthGate() {
    ui.authGate.hidden = true;
    ui.appShell.inert = false;
    ui.appShell.removeAttribute("aria-hidden");
    document.body.classList.remove("auth-open");
  }

  async function handleAuthSubmit(event) {
    event.preventDefault();
    ui.authError.hidden = true;
    ui.authSubmitButton.disabled = true;
    const setup = state.auth.setupRequired;
    const payload = {
      username: ui.authUsername.value.trim(),
      password: ui.authPassword.value,
    };
    if (setup) {
      payload.displayName = ui.authDisplayName.value.trim();
    }
    try {
      const status = await apiJson(
        setup ? "/api/auth/setup" : "/api/auth/login",
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        },
      );
      state.auth.mode = status.mode;
      state.auth.setupRequired = false;
      setAuthUser(status.user);
      hideAuthGate();
      await startApplication();
    } catch (error) {
      ui.authError.textContent = error.message;
      ui.authError.hidden = false;
    } finally {
      ui.authSubmitButton.disabled = false;
    }
  }

  async function initializeAuth() {
    const status = await apiJson("/api/auth/status");
    state.auth.mode = status.mode;
    state.auth.setupRequired = Boolean(status.setupRequired);
    if (status.authenticated && status.user) {
      setAuthUser(status.user);
      hideAuthGate();
      return true;
    }
    showAuthGate(status);
    return false;
  }

  async function logoutCurrentUser() {
    try {
      await apiJson("/api/auth/logout", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: "{}",
      });
    } catch {
      // The local session is cleared even if the network request fails.
    }
    location.reload();
  }

  function loadSettings() {
    try {
      const stored = JSON.parse(readStorage(SETTINGS_KEY, "{}"));
      const settings = {
        ...DEFAULT_SETTINGS,
        ...(stored && typeof stored === "object" ? stored : {}),
      };
      if (settings.mode === "webtoon") {
        settings.mode = "vertical";
      }
      if (!["single", "double", "vertical", "horizontal"].includes(settings.mode)) {
        settings.mode = "single";
      }
      if (settings.fit === "contain") {
        settings.fit = "screen";
      }
      if (!["original", "width", "height", "screen"].includes(settings.fit)) {
        settings.fit = "screen";
      }
      return settings;
    } catch {
      return { ...DEFAULT_SETTINGS };
    }
  }

  function saveSettings() {
    writeStorage(SETTINGS_KEY, JSON.stringify(state.settings));
  }

  function loadAppearance() {
    try {
      const currentRaw = readStorage(APPEARANCE_KEY, "");
      const stored = JSON.parse(
        currentRaw || readStorage(LEGACY_APPEARANCE_KEY, "{}"),
      );
      const appearance = {
        ...DEFAULT_APPEARANCE,
        ...(stored && typeof stored === "object" ? stored : {}),
      };
      if (
        !currentRaw &&
        appearance.fontSize === 16
      ) {
        appearance.fontSize = DEFAULT_APPEARANCE.fontSize;
      }
      return appearance;
    } catch {
      return { ...DEFAULT_APPEARANCE };
    }
  }

  function applyAppearance() {
    const appearance = state.appearance;
    const appName = String(appearance.appName || "").trim() || "书架";
    const fontSize = Math.min(20, Math.max(14, Number(appearance.fontSize) || 18));
    const sidebarWidth = Math.min(
      360,
      Math.max(210, Number(appearance.sidebarWidth) || 260),
    );
    const fontFamily = FONT_STACKS[appearance.fontFamily]
      ? appearance.fontFamily
      : "system";
    document.documentElement.style.fontSize = `${fontSize}px`;
    document.documentElement.style.setProperty(
      "--sidebar-expanded-width",
      `${sidebarWidth}px`,
    );
    document.documentElement.style.setProperty(
      "--sans",
      FONT_STACKS[fontFamily],
    );
    document.documentElement.style.setProperty(
      "--serif",
      FONT_STACKS[fontFamily],
    );
    ui.brandName.textContent = appName;
    ui.brandSeal.textContent = appName.charAt(0) || "书";
    ui.settingAppName.value = appName;
    ui.settingFontFamily.value = fontFamily;
    ui.settingFontSize.value = String(fontSize);
    ui.settingFontSizeValue.textContent = `${fontSize} px`;
    ui.settingSidebarWidth.value = String(sidebarWidth);
    ui.settingSidebarWidthValue.textContent = `${sidebarWidth} px`;
    if (!state.reader && !state.seriesViewId) {
      document.title = `${appName} · 漫画阅读器`;
    }
  }

  function saveAppearance() {
    writeStorage(APPEARANCE_KEY, JSON.stringify(state.appearance));
    applyAppearance();
  }

  function appDocumentTitle(subtitle) {
    return `${subtitle} · ${state.appearance.appName || "书架"}`;
  }

  function makeElement(tagName, className, text) {
    const node = document.createElement(tagName);
    if (className) {
      node.className = className;
    }
    if (text !== undefined) {
      node.textContent = text;
    }
    return node;
  }

  function heartIcon() {
    const wrapper = document.createElement("span");
    wrapper.innerHTML =
      '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m12 20.2-1.4-1.3C5.4 14.3 2 11.2 2 7.4A4.4 4.4 0 0 1 6.4 3c2 0 3.7 1 4.6 2.5A5.5 5.5 0 0 1 15.6 3 4.4 4.4 0 0 1 20 7.4c0 3.8-3.4 6.9-8.6 11.5Z"></path></svg>';
    return wrapper.firstElementChild;
  }

  function svgIcon(paths) {
    const wrapper = document.createElement("span");
    wrapper.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true">${paths}</svg>`;
    return wrapper.firstElementChild;
  }

  function editIcon() {
    return svgIcon(
      '<path d="M12 20h9"></path><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L8 18l-4 1 1-4Z"></path>',
    );
  }

  function externalIcon() {
    return svgIcon(
      '<path d="M14 3h7v7"></path><path d="m10 14 11-11"></path><path d="M21 14v5a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h5"></path>',
    );
  }

  function trashIcon() {
    return svgIcon(
      '<path d="M3 6h18"></path><path d="M8 6V4h8v2"></path><path d="m19 6-1 14H6L5 6"></path><path d="M10 11v5M14 11v5"></path>',
    );
  }

  function tagName(tag) {
    return typeof tag === "string" ? tag : tag?.name || "";
  }

  function tagList(comic) {
    return Array.isArray(comic.tags)
      ? comic.tags.map(tagName).filter(Boolean)
      : [];
  }

  function linkList(comic) {
    return Array.isArray(comic.links)
      ? comic.links.filter(
          (link) =>
            link &&
            typeof link.url === "string" &&
            /^https?:\/\//i.test(link.url),
        )
      : [];
  }

  function contentTypeLabel(value) {
    return CONTENT_TYPE_LABELS[value] || "";
  }

  function ageRatingLabel(value) {
    return AGE_RATING_LABELS[value] || "";
  }

  function languageLabel(value) {
    return LANGUAGE_LABELS[value] || "";
  }

  function statusLabel(value) {
    return STATUS_LABELS[value] || "";
  }

  function formatNumber(value) {
    return new Intl.NumberFormat("zh-CN").format(Number(value) || 0);
  }

  function formatCompact(value) {
    return new Intl.NumberFormat("zh-CN", {
      notation: "compact",
      maximumFractionDigits: 1,
    }).format(Number(value) || 0);
  }

  const alphaCollator = new Intl.Collator("en", {
    numeric: true,
    sensitivity: "base",
  });
  const chineseCollator = new Intl.Collator("zh-CN-u-co-pinyin", {
    numeric: true,
    sensitivity: "base",
  });

  function characterCategory(value) {
    const first = String(value || "").trim().charAt(0);
    if (/^[A-Za-z]$/.test(first)) {
      return 0;
    }
    if (/^[0-9]$/.test(first)) {
      return 1;
    }
    if (/\p{Script=Han}/u.test(first)) {
      return 2;
    }
    return 3;
  }

  function leadingNumber(value) {
    const match = String(value || "").match(/(\d+(?:\.\d+)?)/);
    return match ? Number(match[1]) : null;
  }

  function sortTitleFor(comic) {
    return String(comic?.sortTitle || "").trim() || String(comic?.title || "");
  }

  function compareSeries(left, right, mode = state.sort) {
    const leftTitle = sortTitleFor(left);
    const rightTitle = sortTitleFor(right);
    if (mode === "name") {
      return (
        chineseCollator.compare(leftTitle, rightTitle) ||
        alphaCollator.compare(leftTitle, rightTitle)
      );
    }
    if (mode === "author") {
      const leftAuthor =
        String(left.author || "").trim() || String(left.circle || "").trim();
      const rightAuthor =
        String(right.author || "").trim() || String(right.circle || "").trim();
      if (leftAuthor && !rightAuthor) {
        return -1;
      }
      if (!leftAuthor && rightAuthor) {
        return 1;
      }
      return (
        chineseCollator.compare(leftAuthor, rightAuthor) ||
        chineseCollator.compare(leftTitle, rightTitle)
      );
    }
    if (mode === "updated") {
      return Date.parse(right.updatedAt || 0) - Date.parse(left.updatedAt || 0);
    }
    if (mode === "numeric") {
      const leftNumber = leadingNumber(leftTitle);
      const rightNumber = leadingNumber(rightTitle);
      if (leftNumber !== null && rightNumber !== null && leftNumber !== rightNumber) {
        return leftNumber - rightNumber;
      }
      if (leftNumber !== null && rightNumber === null) {
        return -1;
      }
      if (leftNumber === null && rightNumber !== null) {
        return 1;
      }
      return alphaCollator.compare(leftTitle, rightTitle);
    }
    if (mode === "chinese") {
      const categoryDiff =
        (/\p{Script=Han}/u.test(leftTitle.charAt(0)) ? 0 : 1) -
        (/\p{Script=Han}/u.test(rightTitle.charAt(0)) ? 0 : 1);
      return categoryDiff || chineseCollator.compare(leftTitle, rightTitle);
    }
    return (
      characterCategory(leftTitle) - characterCategory(rightTitle) ||
      alphaCollator.compare(leftTitle, rightTitle)
    );
  }

  function compareChapters(left, right, mode = state.chapterSort) {
    if (mode === "reverse") {
      return right.order - left.order;
    }
    if (mode === "title") {
      return alphaCollator.compare(left.title, right.title);
    }
    if (mode === "numeric") {
      const leftNumber = leadingNumber(left.title);
      const rightNumber = leadingNumber(right.title);
      if (leftNumber !== null && rightNumber !== null && leftNumber !== rightNumber) {
        return leftNumber - rightNumber;
      }
      if (leftNumber !== null && rightNumber === null) {
        return -1;
      }
      if (leftNumber === null && rightNumber !== null) {
        return 1;
      }
      return alphaCollator.compare(left.title, right.title);
    }
    return left.order - right.order;
  }

  function pageUrl(comicId, pageIndex) {
    return `/api/comics/${comicId}/pages/${pageIndex}`;
  }

  function coverUrl(comic) {
    const revision = [
      comic.metadataUpdatedAt,
      comic.coverUpdatedAt,
      comic.updatedAt,
    ]
      .map((value) => Date.parse(value || 0))
      .filter(Number.isFinite);
    const version = revision.length
      ? new Date(Math.max(...revision)).toISOString()
      : "";
    return `/api/series/${comic.id}/cover?v=${encodeURIComponent(
      version,
    )}`;
  }

  function showToast(message, duration = 2600) {
    clearTimeout(state.toastTimer);
    ui.toast.textContent = message;
    ui.toast.classList.add("is-visible");
    state.toastTimer = setTimeout(() => {
      ui.toast.classList.remove("is-visible");
    }, duration);
  }

  function renderSkeletons() {
    ui.comicGrid.replaceChildren();
    ui.emptyState.hidden = true;
    for (let index = 0; index < 10; index += 1) {
      const card = makeElement("div", "skeleton-card");
      card.append(
        makeElement("div", "skeleton-cover"),
        makeElement("div", "skeleton-line"),
        makeElement("div", "skeleton-line short"),
      );
      ui.comicGrid.append(card);
    }
  }

  function normalizeReading(payload) {
    return {
      progress:
        payload && typeof payload.progress === "object" && payload.progress
          ? payload.progress
          : {},
      favorites:
        payload && typeof payload.favorites === "object" && payload.favorites
          ? payload.favorites
          : {},
      history:
        payload && typeof payload.history === "object" && payload.history
          ? payload.history
          : {},
    };
  }

  async function loadLibrary({ showSkeleton = true, silent = false } = {}) {
    if (state.loading) {
      return state.initPromise;
    }

    state.loading = true;
    if (showSkeleton && state.comics.length === 0) {
      renderSkeletons();
    }

    state.initPromise = (async () => {
      let changed = true;
      try {
        const [libraryPayload, readingPayload] = await Promise.all([
          apiJson("/api/series"),
          apiJson(`/api/state?clientId=${encodeURIComponent(CLIENT_ID)}`),
        ]);
        const nextComics = Array.isArray(libraryPayload.series)
          ? libraryPayload.series
          : [];
        const nextShelves = Array.isArray(libraryPayload.shelves)
          ? libraryPayload.shelves
          : [];
        const nextSignature = JSON.stringify({
          series: nextComics,
          shelves: nextShelves,
        });
        changed = nextSignature !== state.librarySignature;
        state.librarySignature = nextSignature;
        state.comics = nextComics;
        state.shelves = nextShelves;
        state.scannedAt = libraryPayload.scannedAt || null;
        state.reading = normalizeReading(readingPayload);
        state.detailCache.clear();
      } catch (error) {
        if (!silent) {
          state.comics = [];
          state.shelves = [];
          state.reading = normalizeReading(null);
          showToast(error.message, 5000);
        }
      } finally {
        state.loading = false;
        if (!silent || changed) {
          renderLibrary();
          if (state.seriesViewId) {
            const series = state.comics.find(
              (item) => item.id === state.seriesViewId,
            );
            if (series) {
              showSeriesPage(series);
            }
          }
        }
      }
    })();

    return state.initPromise;
  }

  function progressFor(comic) {
    const chapters = Array.isArray(comic.chapters) ? comic.chapters : [];
    let pagesRead = 0;
    let latestTime = 0;
    let latestChapterId = null;
    let latestPage = 0;
    for (const chapter of chapters) {
      const progress = state.reading.progress[chapter.id];
      if (
        !progress ||
        !Number.isInteger(progress.page) ||
        !Number.isInteger(progress.total) ||
        progress.total <= 0
      ) {
        continue;
      }
      pagesRead += Math.min(progress.page + 1, chapter.pageCount || progress.total);
      const updatedAt = Date.parse(progress.updatedAt || 0);
      if (updatedAt >= latestTime) {
        latestTime = updatedAt;
        latestChapterId = chapter.id;
        latestPage = progress.page;
      }
    }
    if (!latestChapterId || !comic.pageCount) {
      return null;
    }
    return {
      page: Math.max(0, pagesRead - 1),
      total: comic.pageCount,
      updatedAt: new Date(latestTime || Date.now()).toISOString(),
      latestChapterId,
      latestPage,
    };
  }

  function isFavorite(comicOrId) {
    if (typeof comicOrId === "string") {
      return Boolean(state.reading.favorites[comicOrId]);
    }
    if (!comicOrId) {
      return false;
    }
    return (
      Boolean(state.reading.favorites[comicOrId.id]) ||
      (comicOrId.chapters || []).some(
        (chapter) => Boolean(state.reading.favorites[chapter.id]),
      )
    );
  }

  function filteredComics() {
    const query = state.query.trim().toLocaleLowerCase();
    let comics = [...state.comics];

    if (state.view === "recent") {
      comics = comics.filter((comic) => progressFor(comic));
    } else if (state.view === "favorites") {
      comics = comics.filter((comic) => isFavorite(comic));
    } else if (state.view.startsWith("shelf:")) {
      const shelfId = state.view.slice(6);
      const shelf = state.shelves.find((item) => item.id === shelfId);
      const ids = new Set(shelf?.seriesIds || []);
      comics = comics.filter((comic) => ids.has(comic.id));
    }

    if (state.typeFilter) {
      comics = comics.filter((comic) =>
        state.typeFilter === "__unset__"
          ? !comic.contentType
          : comic.contentType === state.typeFilter,
      );
    }
    if (state.ratingFilter) {
      comics = comics.filter((comic) =>
        state.ratingFilter === "__unset__"
          ? !comic.ageRating
          : comic.ageRating === state.ratingFilter,
      );
    }

    if (query) {
      comics = comics.filter((comic) => {
        const searchText = [
          comic.title,
          comic.sourceTitle,
          comic.originalTitle,
          comic.sortTitle,
          comic.originalWork,
          comic.author,
          comic.circle,
          contentTypeLabel(comic.contentType),
          ageRatingLabel(comic.ageRating),
          languageLabel(comic.language),
          statusLabel(comic.status),
          comic.releaseDate,
          comic.description,
          comic.parent,
          comic.relativePath,
          ...tagList(comic),
          ...linkList(comic).map((link) => `${link.label} ${link.url}`),
          ...(comic.chapters || []).map(
            (chapter) => `${chapter.label || ""} ${chapter.title || ""}`,
          ),
        ]
          .join(" ")
          .toLocaleLowerCase();
        return searchText.includes(query);
      });
    }

    if (state.view === "recent") {
      comics.sort(
        (left, right) =>
          Date.parse(progressFor(right)?.updatedAt || 0) -
          Date.parse(progressFor(left)?.updatedAt || 0),
      );
    } else {
      comics.sort((left, right) => compareSeries(left, right));
    }

    return comics;
  }

  function shelfSeriesCount(shelf) {
    const ids = new Set(shelf.seriesIds || []);
    return state.comics.filter((comic) => ids.has(comic.id)).length;
  }

  function historyRecords() {
    const lookup = new Map();
    for (const series of state.comics) {
      for (const chapter of series.chapters || []) {
        lookup.set(chapter.id, { series, chapter });
      }
    }
    return Object.values(state.reading.history || {})
      .map((entry) => {
        const match = lookup.get(entry.comicId);
        return match
          ? {
              ...entry,
              series: match.series,
              chapter: match.chapter,
              updatedMs: Date.parse(entry.lastReadAt || 0) || 0,
            }
          : null;
      })
      .filter(Boolean)
      .sort((left, right) => right.updatedMs - left.updatedMs);
  }

  function filteredHistoryRecords() {
    let records = historyRecords();
    if (state.typeFilter) {
      records = records.filter((record) =>
        state.typeFilter === "__unset__"
          ? !record.series.contentType
          : record.series.contentType === state.typeFilter,
      );
    }
    if (state.ratingFilter) {
      records = records.filter((record) =>
        state.ratingFilter === "__unset__"
          ? !record.series.ageRating
          : record.series.ageRating === state.ratingFilter,
      );
    }
    const query = state.query.trim().toLocaleLowerCase();
    if (query) {
      records = records.filter((record) =>
        [
          record.series.title,
          record.series.author,
          record.series.circle,
          record.series.parent,
          record.chapter.label,
          record.chapter.title,
          ...tagList(record.series),
        ]
          .join(" ")
          .toLocaleLowerCase()
          .includes(query),
      );
    }
    return records;
  }

  function formatHistoryTime(value) {
    const timestamp = Date.parse(value || 0);
    if (!Number.isFinite(timestamp)) {
      return "时间未知";
    }
    const elapsed = Math.max(0, Date.now() - timestamp);
    if (elapsed < 60 * 1000) {
      return "刚刚";
    }
    if (elapsed < 60 * 60 * 1000) {
      return `${Math.floor(elapsed / 60000)} 分钟前`;
    }
    const date = new Date(timestamp);
    const now = new Date();
    const sameDay =
      date.getFullYear() === now.getFullYear() &&
      date.getMonth() === now.getMonth() &&
      date.getDate() === now.getDate();
    const time = date.toLocaleTimeString("zh-CN", {
      hour: "2-digit",
      minute: "2-digit",
      hour12: false,
    });
    if (sameDay) {
      return `今天 ${time}`;
    }
    return `${date.getMonth() + 1} 月 ${date.getDate()} 日 ${time}`;
  }

  function replaceLocalHistory(entries) {
    state.reading.history = Object.fromEntries(
      (entries || [])
        .filter((entry) => entry?.comicId)
        .map((entry) => [entry.comicId, entry]),
    );
  }

  async function removeHistoryEntry(comicId) {
    try {
      const result = await apiJson(
        `/api/history/${comicId}?clientId=${encodeURIComponent(CLIENT_ID)}`,
        { method: "DELETE" },
      );
      replaceLocalHistory(result.history);
      renderLibrary();
      showToast("已从历史记录中移除");
    } catch (error) {
      showToast(error.message, 4000);
    }
  }

  async function clearHistory() {
    if (historyRecords().length === 0) {
      return;
    }
    if (!window.confirm("确定清空全部阅读历史吗？阅读进度和收藏不会被重置。")) {
      return;
    }
    try {
      await apiJson(
        `/api/history?clientId=${encodeURIComponent(CLIENT_ID)}`,
        { method: "DELETE" },
      );
      state.reading.history = {};
      renderLibrary();
      showToast("阅读历史已清空");
    } catch (error) {
      showToast(error.message, 4000);
    }
  }

  function triggerEnterAnimation(target, className = "is-view-entering") {
    if (!target) {
      return;
    }
    target.classList.remove(className);
    void target.offsetWidth;
    target.classList.add(className);
  }

  function pulsePop(target) {
    if (!target) {
      return;
    }
    target.classList.remove("is-popping");
    void target.offsetWidth;
    target.classList.add("is-popping");
    target.addEventListener(
      "animationend",
      () => target.classList.remove("is-popping"),
      { once: true },
    );
  }

  function syncRangeProgress(pageIndex, totalPages) {
    const max = Math.max(1, totalPages - 1);
    const pct = totalPages <= 1 ? 100 : Math.min(100, Math.max(0, (pageIndex / max) * 100));
    ui.pageRange.style.setProperty("--range-progress", `${pct.toFixed(2)}%`);
  }

  function renderHistoryPanel(records) {
    ui.historySummary.textContent =
      records.length > 0
        ? `共 ${formatNumber(records.length)} 条记录，按最后阅读时间排序`
        : "还没有阅读历史";
    ui.clearHistoryButton.hidden = records.length === 0;
    ui.historyList.replaceChildren();
    if (records.length === 0) {
      const empty = makeElement("div", "history-empty");
      empty.append(
        makeElement("strong", "", "还没有阅读记录"),
        makeElement("p", "", "打开任意章节并开始阅读后，这里会记录时间和阅读位置。"),
      );
      ui.historyList.append(empty);
      return;
    }
    records.forEach((record, index) => {
      const item = makeElement("article", "history-item");
      item.style.setProperty("--stagger-index", String(Math.min(index, 16)));
      const open = makeElement("button", "history-open-button");
      open.type = "button";
      open.addEventListener("click", () =>
        openComic(record.comicId, record.page),
      );
      const coverWrap = makeElement("span", "history-cover");
      const cover = document.createElement("img");
      cover.src = coverUrl(record.series);
      cover.alt = "";
      cover.loading = "lazy";
      coverWrap.append(cover);
      const copy = makeElement("span", "history-copy");
      copy.append(
        makeElement("strong", "", record.series.title),
        makeElement(
          "span",
          "history-chapter",
          `${record.chapter.label || ""}${record.chapter.label ? " · " : ""}${record.chapter.title || "未命名章节"}`,
        ),
        makeElement(
          "small",
          "",
          `第 ${formatNumber(Math.min(record.page + 1, record.total || record.page + 1))} / ${formatNumber(record.total || record.page + 1)} 页 · ${formatHistoryTime(record.lastReadAt)}${record.readCount > 1 ? ` · 已阅读 ${record.readCount} 次` : ""}`,
        ),
      );
      open.append(coverWrap, copy);
      const resume = makeElement("span", "history-resume", "继续阅读");
      resume.append(svgIcon('<path d="m9 7 8 5-8 5Z"></path>'));
      open.append(resume);
      const remove = makeElement("button", "history-remove-button");
      remove.type = "button";
      remove.title = "从历史记录中移除";
      remove.setAttribute("aria-label", `从历史记录中移除《${record.series.title}》`);
      remove.append(svgIcon('<path d="M6 6l12 12M18 6 6 18"></path>'));
      remove.addEventListener("click", () => removeHistoryEntry(record.comicId));
      item.append(open, remove);
      ui.historyList.append(item);
    });
  }

  function renderCustomShelves() {
    ui.customShelvesNav.replaceChildren();
    if (state.shelves.length === 0) {
      ui.customShelvesNav.append(
        makeElement("p", "shelf-empty", "还没有自定义书架，点击右上角 + 新建。"),
      );
      return;
    }

    for (const shelf of state.shelves) {
      const button = makeElement("button", "nav-item");
      button.type = "button";
      button.dataset.view = `shelf:${shelf.id}`;
      button.classList.toggle("is-active", state.view === button.dataset.view);
      button.append(
        svgIcon(
          '<path d="M4 5.5A2.5 2.5 0 0 1 6.5 3H20v18H6.5A2.5 2.5 0 0 1 4 18.5Z"></path><path d="M8 3v18"></path>',
        ),
        makeElement("span", "", shelf.name),
        makeElement("b", "", String(shelfSeriesCount(shelf))),
      );
      button.addEventListener("click", () => selectView(button.dataset.view));
      ui.customShelvesNav.append(button);
    }
  }

  function selectView(view) {
    state.view = view;
    if (state.seriesViewId) {
      state.seriesViewId = null;
      ui.seriesPage.hidden = true;
      ui.libraryPage.hidden = false;
      ui.siteHeader.classList.remove("is-series");
      ui.headerContext.hidden = true;
      history.replaceState(null, "", "#/");
    }
    document.querySelectorAll(".nav-item").forEach((navItem) => {
      navItem.classList.toggle("is-active", navItem.dataset.view === view);
    });
    toggleSidebar(false);
    renderLibrary();
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function toggleSidebar(force) {
    const isCurrentlyOpen =
      ui.sidebar.classList.contains("is-open") &&
      !ui.sidebar.classList.contains("is-closing");
    const open = force ?? !isCurrentlyOpen;
    clearTimeout(state.sidebarCloseTimer);
    if (open) {
      ui.sidebar.classList.remove("is-closing");
      ui.sidebarScrim.hidden = false;
      ui.sidebar.classList.add("is-open");
      requestAnimationFrame(() => ui.appShell.classList.add("sidebar-open"));
    } else if (ui.sidebar.classList.contains("is-open")) {
      ui.sidebar.classList.add("is-closing");
      ui.appShell.classList.remove("sidebar-open");
      state.sidebarCloseTimer = setTimeout(() => {
        if (ui.sidebar.classList.contains("is-closing")) {
          ui.sidebar.classList.remove("is-open", "is-closing");
          ui.sidebarScrim.hidden = true;
        }
      }, 200);
    } else {
      ui.appShell.classList.remove("sidebar-open");
      ui.sidebarScrim.hidden = true;
    }
    ui.sidebarToggleButton.setAttribute("aria-expanded", String(open));
  }

  function renderLibrary() {
    const shelfId = state.view.startsWith("shelf:") ? state.view.slice(6) : null;
    const activeShelf = shelfId
      ? state.shelves.find((shelf) => shelf.id === shelfId)
      : null;
    if (shelfId && !activeShelf) {
      state.view = "all";
    }
    const recentComics = state.comics.filter((comic) => progressFor(comic));
    const favoriteComics = state.comics.filter((comic) => isFavorite(comic));
    const visibleComics = filteredComics();
    const allHistory = historyRecords();
    const visibleHistory = filteredHistoryRecords();
    const isHistoryView = state.view === "history";
    const totalPages = state.comics.reduce((total, comic) => total + (comic.pageCount || 0), 0);

    ui.allCount.textContent = String(state.comics.length);
    ui.recentCount.textContent = String(recentComics.length);
    ui.favoriteCount.textContent = String(favoriteComics.length);
    ui.historyCount.textContent = String(allHistory.length);
    ui.heroComicCount.textContent = formatCompact(state.comics.length);
    ui.heroPageCount.textContent = formatCompact(totalPages);
    ui.heroProgressCount.textContent = formatCompact(recentComics.length);
    ui.shelfManageButton.hidden = !activeShelf || !isAdminUser();
    ui.libraryTools.hidden = isHistoryView;
    ui.comicGrid.hidden = isHistoryView;
    ui.historyPanel.hidden = !isHistoryView;
    ui.sortSelect.value = state.sort;
    ui.typeFilter.value = state.typeFilter;
    ui.ratingFilter.value = state.ratingFilter;
    const filtersActive = Boolean(state.typeFilter || state.ratingFilter);
    const hasFilterQuery = filtersActive || Boolean(state.query.trim());

    const viewCopy = {
      all: {
        title: "全部书架",
        heroTitle: "漫画库",
        eyebrow: "PERSONAL LIBRARY",
        description:
          state.comics.length > 0
            ? `已收录 ${formatNumber(state.comics.length)} 本漫画，共 ${formatNumber(totalPages)} 页。挑一本书，从上次停下的地方继续。`
            : "把漫画文件夹或 CBZ/ZIP 文件放入漫画库，系统会把它们整理成一座私人的书架。",
      },
      recent: {
        title: "继续阅读",
        heroTitle: "继续阅读",
        eyebrow: "READING HISTORY",
        description:
          recentComics.length > 0
            ? `你有 ${formatNumber(recentComics.length)} 本漫画正在阅读，阅读进度会在你的设备间同步。`
            : "读过一页之后，故事会出现在这里，方便随时接着看。",
      },
      history: {
        title: "阅读历史",
        heroTitle: "阅读历史",
        eyebrow: "READING TIMELINE",
        description:
          allHistory.length > 0
            ? `保留最近 ${formatNumber(allHistory.length)} 条章节阅读记录，可从这里直接回到上次停下的位置。`
            : "开始阅读后，章节、页码和最后阅读时间会自动记录在这里。",
      },
      favorites: {
        title: "我的收藏",
        heroTitle: "我的收藏",
        eyebrow: "FAVORITES",
        description:
          favoriteComics.length > 0
            ? `${formatNumber(favoriteComics.length)} 本漫画被你留在了收藏里。`
            : "把喜欢的封面左上角点亮，它们会集中出现在这里。",
      },
      shelf: activeShelf
        ? {
            title: activeShelf.name,
            heroTitle: activeShelf.name,
            eyebrow: "CUSTOM BOOKSHELF",
            description:
              activeShelf.description ||
              `这个书架收录了 ${formatNumber(shelfSeriesCount(activeShelf))} 个系列。`,
          }
        : null,
    }[activeShelf ? "shelf" : state.view];

    if (hasFilterQuery) {
      ui.libraryTitle.textContent = "筛选结果";
      ui.heroTitle.textContent = "筛选结果";
      ui.heroEyebrow.textContent = "FILTERED LIBRARY";
      ui.heroDescription.textContent = isHistoryView
        ? `找到 ${formatNumber(visibleHistory.length)} 条符合当前条件的历史记录。`
        : `找到 ${formatNumber(visibleComics.length)} 本符合当前条件的漫画。`;
    } else {
      ui.libraryTitle.textContent = viewCopy.title;
      ui.heroTitle.textContent = viewCopy.heroTitle;
      ui.heroEyebrow.textContent = viewCopy.eyebrow;
      ui.heroDescription.textContent = viewCopy.description;
    }

    const filterNotes = [];
    if (state.query.trim()) {
      filterNotes.push(`搜索“${state.query.trim()}”`);
    }
    if (state.typeFilter) {
      filterNotes.push(
        `类型：${state.typeFilter === "__unset__" ? "未设置" : contentTypeLabel(state.typeFilter)}`,
      );
    }
    if (state.ratingFilter) {
      filterNotes.push(
        `分级：${state.ratingFilter === "__unset__" ? "未设置" : ageRatingLabel(state.ratingFilter)}`,
      );
    }
    const queryNote = filterNotes.length ? ` · ${filterNotes.join(" · ")}` : "";
    ui.librarySubtitle.textContent = isHistoryView
      ? `${formatNumber(visibleHistory.length)} 条历史记录${queryNote}`
      : `${formatNumber(visibleComics.length)} 本${queryNote}`;

    ui.comicGrid.replaceChildren();

    if (state.loading && state.comics.length === 0) {
      renderSkeletons();
      return;
    }

    if (isHistoryView) {
      ui.emptyState.hidden = true;
      renderHistoryPanel(visibleHistory);
      renderCustomShelves();
      return;
    }

    state.libraryRenderToken = (state.libraryRenderToken || 0) + 1;
    const renderToken = state.libraryRenderToken;
    const CHUNK_SIZE = 48;
    const appendChunk = (startIndex) => {
      if (renderToken !== state.libraryRenderToken) {
        return;
      }
      const fragment = document.createDocumentFragment();
      const endIndex = Math.min(startIndex + CHUNK_SIZE, visibleComics.length);
      for (let index = startIndex; index < endIndex; index += 1) {
        const card = createComicCard(visibleComics[index]);
        card.style.setProperty("--stagger-index", String(Math.min(index, 14)));
        fragment.append(card);
      }
      ui.comicGrid.append(fragment);
      if (endIndex < visibleComics.length) {
        requestAnimationFrame(() => appendChunk(endIndex));
      }
    };
    appendChunk(0);

    ui.emptyState.hidden = visibleComics.length > 0;
    if (visibleComics.length === 0) {
      if (hasFilterQuery) {
        ui.emptyTitle.textContent = "没有找到这本书";
        ui.emptyDescription.textContent = "试试调整搜索关键词、类型或年龄分级筛选。";
        ui.emptyScanButton.textContent = "重新扫描";
      } else if (state.view === "recent") {
        ui.emptyTitle.textContent = "还没有阅读记录";
        ui.emptyDescription.textContent = "从书架打开一本漫画，阅读进度会自动记录在这里。";
        ui.emptyScanButton.textContent = "重新扫描";
      } else if (state.view === "favorites") {
        ui.emptyTitle.textContent = "收藏夹还是空的";
        ui.emptyDescription.textContent = "在书架封面上点亮心形按钮，就能把喜欢的漫画收进来。";
        ui.emptyScanButton.textContent = "重新扫描";
      } else {
        ui.emptyTitle.textContent = "书架还是空的";
        ui.emptyDescription.textContent =
          "把漫画文件夹或 CBZ/ZIP 文件放入映射到 /comics 的目录，然后重新扫描。";
        ui.emptyScanButton.textContent = "重新扫描";
      }
    }
    renderCustomShelves();
  }

  function filterByValue(value) {
    const query = String(value || "").trim();
    if (!query) {
      return;
    }
    state.view = "all";
    state.query = query;
    state.typeFilter = "";
    state.ratingFilter = "";
    ui.searchInput.value = query;
    document.querySelectorAll(".nav-item").forEach((navItem) => {
      navItem.classList.toggle("is-active", navItem.dataset.view === "all");
    });
    renderLibrary();
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function createComicCard(comic) {
    const progress = progressFor(comic);
    const percent =
      progress && progress.total > 0
        ? Math.min(100, Math.max(0, Math.round(((progress.page + 1) / progress.total) * 100)))
        : 0;
    const card = makeElement("article", "comic-card");
    if (comic.error || comic.type === "archive-error") {
      card.classList.add("is-error");
    }
    card.dataset.comicId = comic.id;

    const frame = makeElement("div", "cover-frame");
    const coverButton = makeElement("button", "cover-button");
    coverButton.type = "button";
    coverButton.setAttribute("aria-label", `打开《${comic.title}》`);

    const placeholder = makeElement("div", "cover-placeholder");
    placeholder.append(
      makeElement("span", "placeholder-kicker", comic.error ? "FILE ERROR" : "INKSHELF"),
      makeElement("span", "placeholder-title", comic.title),
    );
    coverButton.append(placeholder);

    if (!comic.error && comic.type !== "archive-error" && comic.pageCount > 0) {
      const image = document.createElement("img");
      image.className = "cover-image";
      image.alt = "";
      image.loading = "lazy";
      image.decoding = "async";
      image.src = coverUrl(comic);
      if (image.complete && image.naturalWidth > 0) {
        image.classList.add("is-loaded");
      } else {
        image.addEventListener("load", () => image.classList.add("is-loaded"), { once: true });
      }
      image.addEventListener("error", () => image.remove(), { once: true });
      coverButton.append(image);
    }

    coverButton.addEventListener("click", () => openSeries(comic.id));
    frame.append(coverButton);

    const favorite = makeElement("button", "favorite-toggle");
    favorite.type = "button";
    favorite.title = isFavorite(comic) ? "取消收藏" : "加入收藏";
    favorite.setAttribute("aria-label", favorite.title);
    favorite.classList.toggle("is-favorite", isFavorite(comic));
    favorite.append(heartIcon());
    favorite.addEventListener("click", () => toggleFavorite(comic.id));
    frame.append(favorite);

    if (comic.type !== "archive-error" && isAdminUser()) {
      const edit = makeElement("button", "metadata-edit-toggle");
      edit.type = "button";
      edit.title = "编辑标题、作者、标签和来源";
      edit.setAttribute("aria-label", `编辑《${comic.title}》的信息`);
      edit.append(editIcon());
      edit.addEventListener("click", () => openMetadataEditor(comic.id));
      frame.append(edit);
    }

    const contentType = contentTypeLabel(comic.contentType);
    const ageRating = ageRatingLabel(comic.ageRating);
    if (contentType || ageRating) {
      const badges = makeElement("div", "content-badges");
      if (contentType) {
        badges.append(makeElement("span", "content-badge", contentType));
      }
      if (ageRating) {
        badges.append(
          makeElement(
            "span",
            `content-badge rating-badge rating-${comic.ageRating}`,
            ageRating,
          ),
        );
      }
      frame.append(badges);
    }

    if (progress) {
      frame.append(makeElement("span", "read-badge", `已读 ${percent}%`));
    }

    if (progress) {
      const bar = document.createElement("progress");
      bar.className = "read-progress";
      bar.max = 100;
      bar.value = percent;
      bar.setAttribute("aria-label", `阅读进度 ${percent}%`);
      frame.append(bar);
    }

    const info = makeElement("div", "comic-info");
    info.append(makeElement("h3", "comic-title", comic.title));
    if (comic.author) {
      const author = makeElement("button", "comic-author", `作者 · ${comic.author}`);
      author.type = "button";
      author.title = `搜索作者：${comic.author}`;
      author.addEventListener("click", () => filterByValue(comic.author));
      info.append(author);
    }
    if (comic.circle) {
      const circle = makeElement("button", "comic-author", `社团 · ${comic.circle}`);
      circle.type = "button";
      circle.title = `搜索社团：${comic.circle}`;
      circle.addEventListener("click", () => filterByValue(comic.circle));
      info.append(circle);
    }

    const tags = tagList(comic);
    if (tags.length > 0) {
      const tagRow = makeElement("div", "tag-row");
      for (const name of tags.slice(0, 3)) {
        const tag = makeElement("button", "tag-chip", `# ${name}`);
        tag.type = "button";
        tag.title = `搜索标签：${name}`;
        tag.addEventListener("click", () => filterByValue(name));
        tagRow.append(tag);
      }
      info.append(tagRow);
    }

    const links = linkList(comic);
    if (links.length > 0) {
      const sourceRow = makeElement("div", "source-row");
      for (const link of links.slice(0, 1)) {
        const source = document.createElement("a");
        source.className = "source-chip";
        source.href = link.url;
        source.target = "_blank";
        source.rel = "noopener noreferrer";
        source.title = link.url;
        source.textContent = link.label || "外部来源";
        sourceRow.append(source);
      }
      info.append(sourceRow);
    }

    const meta = makeElement("div", "comic-meta");
    meta.append(
      makeElement(
        "span",
        "",
        `${formatNumber(comic.chapterCount || 1)} 话 · ${formatNumber(comic.pageCount)} 页`,
      ),
      makeElement("i", ""),
      makeElement("span", "", comic.parent || "漫画库"),
    );
    info.append(meta);
    card.append(frame, info);
    return card;
  }

  function updateComicCardProgress(comicId) {
    const comic = state.comics.find((item) => item.id === comicId);
    const card = ui.comicGrid.querySelector(`[data-comic-id="${comicId}"]`);
    const frame = card?.querySelector(".cover-frame");
    if (!comic || !frame) {
      return false;
    }

    for (const stale of frame.querySelectorAll(".read-badge, .read-progress")) {
      stale.remove();
    }

    const progress = progressFor(comic);
    if (!progress) {
      return true;
    }
    const percent =
      progress.total > 0
        ? Math.min(
            100,
            Math.max(0, Math.round(((progress.page + 1) / progress.total) * 100)),
          )
        : 0;
    frame.append(makeElement("span", "read-badge", `已读 ${percent}%`));
    const bar = document.createElement("progress");
    bar.className = "read-progress";
    bar.max = 100;
    bar.value = percent;
    bar.setAttribute("aria-label", `阅读进度 ${percent}%`);
    frame.append(bar);
    return true;
  }

  function scheduleLibraryRefreshAfterReader(comicId) {
    if (!comicId) {
      return;
    }
    requestAnimationFrame(() => {
      if (state.reader || ui.libraryPage.hidden) {
        return;
      }
      if (state.view === "recent" || state.view === "history") {
        renderLibrary();
        return;
      }
      const recentComics = state.comics.filter((comic) => progressFor(comic));
      ui.recentCount.textContent = String(recentComics.length);
      ui.historyCount.textContent = String(historyRecords().length);
      ui.heroProgressCount.textContent = formatCompact(recentComics.length);
      updateComicCardProgress(comicId);
    });
  }

  async function quickRefreshLibrary() {
    if (ui.refreshButton.classList.contains("is-busy")) {
      return;
    }
    ui.refreshButton.classList.add("is-busy");
    ui.refreshButton.disabled = true;
    try {
      await loadLibrary({ showSkeleton: false });
      showToast("书架已刷新");
    } catch (error) {
      showToast(error.message, 5000);
    } finally {
      ui.refreshButton.classList.remove("is-busy");
      ui.refreshButton.disabled = false;
    }
  }

  async function rescanLibrary() {
    if (ui.rescanButton.classList.contains("is-busy")) {
      return;
    }
    ui.rescanButton.classList.add("is-busy");
    ui.rescanButton.disabled = true;
    ui.refreshButton.disabled = true;
    ui.emptyScanButton.disabled = true;
    try {
      const scan = await apiJson("/api/scan", { method: "POST" });
      showToast(`扫描完成，共 ${formatNumber(scan.count)} 个系列`);
      await loadLibrary({ showSkeleton: false });
    } catch (error) {
      showToast(error.message, 5000);
    } finally {
      ui.rescanButton.classList.remove("is-busy");
      ui.rescanButton.disabled = false;
      ui.refreshButton.disabled = false;
      ui.emptyScanButton.disabled = false;
    }
  }

  function startAutoRefresh() {
    clearInterval(state.autoRefreshTimer);
    state.autoRefreshTimer = null;
    if (!state.settings.autoRefresh) {
      return;
    }
    state.autoRefreshTimer = setInterval(() => {
      if (document.visibilityState === "visible" && !state.loading) {
        loadLibrary({ showSkeleton: false, silent: true });
      }
    }, 30_000);
  }

  async function loadAppVersion() {
    try {
      const health = await apiJson("/api/health");
      state.appVersion = health.version || "";
      state.appRevision = health.revision || "";
      ui.appVersionLabel.textContent = state.appVersion
        ? `v${state.appVersion}`
        : "v未知";
      ui.appVersionLabel.title = state.appRevision
        ? `revision ${state.appRevision}`
        : "";
    } catch {
      ui.appVersionLabel.textContent = "v未知";
    }
  }

  async function checkForUpdates() {
    if (ui.checkUpdateButton.disabled) {
      return;
    }
    ui.checkUpdateButton.disabled = true;
    ui.checkUpdateButton.textContent = "检查中…";
    ui.updateStatusText.textContent = "正在连接 GitHub…";
    try {
      const result = await apiJson("/api/update/check");
      state.latestAvailableVersion = result.updateAvailable ? result.latestVersion : "";
      if (result.updateAvailable) {
        if (isAdminUser()) {
          ui.applyUpdateButton.hidden = false;
          ui.applyUpdateButton.textContent = `立即更新 v${result.latestVersion}`;
          ui.updateStatusText.textContent = result.canTriggerUpdate
            ? `发现新版本 v${result.latestVersion}，点击即可拉取镜像更新`
            : `发现 v${result.latestVersion}（需先在 compose.yaml 开启一键更新通道）`;
        } else {
          ui.applyUpdateButton.hidden = true;
          ui.updateStatusText.textContent = `发现 v${result.latestVersion}，请联系管理员更新`;
        }
        ui.checkUpdateButton.textContent = "再次检查";
        showToast(`发现新版本 v${result.latestVersion}`, 5000);
      } else {
        ui.applyUpdateButton.hidden = true;
        ui.updateStatusText.textContent = `当前已是最新版本 · v${result.currentVersion}`;
        ui.checkUpdateButton.textContent = "已是最新";
        showToast("当前已是最新版本");
      }
    } catch (error) {
      ui.updateStatusText.textContent = `检查失败：${error.message}`;
      ui.checkUpdateButton.textContent = "重新检查";
      showToast(error.message, 5000);
    } finally {
      ui.checkUpdateButton.disabled = false;
    }
  }

  async function waitForServerRestart(previousVersion, previousRevision) {
    let sawDisconnect = false;
    const deadline = Date.now() + 180_000;
    while (Date.now() < deadline) {
      await new Promise((resolve) => setTimeout(resolve, 2500));
      try {
        const response = await fetch("/api/health", { cache: "no-store" });
        if (!response.ok) {
          sawDisconnect = true;
          continue;
        }
        const health = await response.json();
        const versionChanged =
          (health.version && previousVersion && health.version !== previousVersion) ||
          (health.revision && previousRevision && health.revision !== previousRevision);
        if (versionChanged || sawDisconnect) {
          ui.updateStatusText.textContent = `已更新至 v${health.version || previousVersion}，正在刷新…`;
          showToast("更新完成，正在刷新页面…", 3000);
          setTimeout(() => window.location.reload(), 900);
          return true;
        }
      } catch {
        sawDisconnect = true;
        ui.updateStatusText.textContent = "容器正在重启，等待重新连接…";
      }
    }
    return false;
  }

  async function applyUpdate() {
    if (!ui.applyUpdateButton || ui.applyUpdateButton.disabled) {
      return;
    }
    const previousVersion = state.appVersion || "";
    const previousRevision = state.appRevision || "";
    ui.applyUpdateButton.disabled = true;
    ui.checkUpdateButton.disabled = true;
    ui.applyUpdateButton.textContent = "更新中…";
    ui.updateStatusText.textContent = "正在通知 Watchtower 拉取最新镜像…";
    let triggered = false;
    try {
      const result = await apiJson("/api/update/apply", { method: "POST" });
      triggered = Boolean(result?.triggered);
      ui.updateStatusText.textContent = "镜像拉取与重启已触发，等待服务恢复…";
      showToast("正在后台更新镜像，完成后将自动刷新", 5000);
    } catch (error) {
      if (error.status) {
        ui.updateStatusText.textContent = error.message;
        ui.applyUpdateButton.textContent = state.latestAvailableVersion
          ? `立即更新 v${state.latestAvailableVersion}`
          : "重试更新";
        ui.applyUpdateButton.disabled = false;
        ui.checkUpdateButton.disabled = false;
        showToast(error.message, 6000);
        return;
      }
      // Network drop during POST usually means Watchtower already restarted InkShelf.
      triggered = true;
      ui.updateStatusText.textContent = "服务正在重启更新，等待重新连接…";
    }

    if (triggered) {
      const reloaded = await waitForServerRestart(previousVersion, previousRevision);
      if (!reloaded) {
        ui.updateStatusText.textContent = "更新已触发，请稍后手动刷新页面确认版本";
        ui.applyUpdateButton.textContent = "重新检查";
        ui.applyUpdateButton.disabled = false;
        ui.checkUpdateButton.disabled = false;
      }
    }
  }

  async function getComicDetail(comicId) {
    if (state.detailCache.has(comicId)) {
      const cached = state.detailCache.get(comicId);
      state.detailCache.delete(comicId);
      state.detailCache.set(comicId, cached);
      return cached;
    }
    const detail = await apiJson(`/api/comics/${comicId}`);
    cacheComicDetail(comicId, detail);
    return detail;
  }

  function cacheComicDetail(comicId, detail) {
    state.detailCache.delete(comicId);
    state.detailCache.set(comicId, detail);
    while (state.detailCache.size > DETAIL_CACHE_LIMIT) {
      state.detailCache.delete(state.detailCache.keys().next().value);
    }
  }

  function showSeriesPage(series, { updateHistory = false } = {}) {
    if (!series) {
      showToast("系列不存在");
      return;
    }
    const isFreshEntry = ui.seriesPage.hidden || state.seriesViewId !== series.id;
    state.seriesViewId = series.id;
    ui.libraryPage.hidden = true;
    ui.seriesPage.hidden = false;
    if (isFreshEntry) {
      triggerEnterAnimation(ui.seriesPage, "is-view-entering");
    }
    ui.siteHeader.classList.add("is-series");
    ui.headerContext.hidden = false;
    ui.headerSeriesTitle.textContent = series.title;
    document.title = appDocumentTitle(series.title);

    const cover = coverUrl(series);
    ui.seriesCoverImage.src = cover;
    ui.seriesCoverImage.alt = series.title;
    ui.seriesBackdrop.src = cover;
    ui.seriesDetailTitle.textContent = series.title;
    ui.seriesOriginalTitle.textContent = series.originalTitle || "";
    ui.seriesOriginalTitle.hidden = !series.originalTitle;
    ui.seriesDownloadButton.href = `/api/series/${series.id}/download`;
    const downloadLabel =
      series.chapterCount > 1
        ? `下载全部 ${formatNumber(series.chapterCount)} 个章节`
        : "下载整部漫画";
    ui.seriesDownloadButton.title = downloadLabel;
    ui.seriesDownloadButton.setAttribute("aria-label", downloadLabel);
    ui.seriesKicker.textContent = `${formatNumber(series.chapterCount)} CHAPTERS`;
    ui.seriesHeroType.textContent =
      contentTypeLabel(series.contentType) || "漫画";
    ui.seriesHeroPages.textContent = `${formatNumber(series.pageCount)} 页`;
    const estimatedHours = series.pageCount > 0 ? series.pageCount / 400 : 0;
    ui.seriesHeroTime.textContent =
      estimatedHours > 0 ? `~${estimatedHours.toFixed(1)} 小时` : "~0 小时";
    ui.seriesChaptersTab.classList.add("is-active");
    ui.seriesDetailAuthor.textContent = series.author || "未知";
    const circle = String(series.circle || "").trim();
    ui.seriesDetailCircle.textContent = circle;
    ui.seriesDetailCircleRow.hidden = !circle;
    const originalWork =
      series.contentType === "doujinshi"
        ? String(series.originalWork || "").trim()
        : "";
    ui.seriesDetailOriginalWork.textContent = originalWork;
    ui.seriesDetailOriginalWorkRow.hidden = !originalWork;
    ui.seriesDetailType.textContent = contentTypeLabel(series.contentType) || "未设置";
    ui.seriesDetailRating.textContent =
      ageRatingLabel(series.ageRating) || "未设置";
    ui.seriesDetailLanguage.textContent =
      languageLabel(series.language) || "未设置";
    ui.seriesDetailReleaseDate.textContent = series.releaseDate || "未设置";
    ui.seriesDetailStatus.textContent =
      statusLabel(series.status) || "未设置";
    const sourceLinks = linkList(series);
    ui.seriesDetailSource.replaceChildren();
    ui.seriesDetailSource.classList.toggle("has-links", sourceLinks.length > 0);
    if (sourceLinks.length > 0) {
      for (const sourceLink of sourceLinks) {
        const sourceLabel = sourceLink.label || "外部来源";
        const source = document.createElement("a");
        source.className = "series-source-link is-link";
        source.textContent = sourceLabel;
        source.href = sourceLink.url;
        source.target = "_blank";
        source.rel = "noopener noreferrer";
        source.title = `在外网新标签中打开：${sourceLink.url}`;
        source.setAttribute("aria-label", `打开外网来源：${sourceLabel}`);
        ui.seriesDetailSource.append(source);
      }
    } else {
      ui.seriesDetailSource.textContent = "本地图源";
    }
    ui.seriesDetailDescription.textContent =
      series.description || "暂无简介。";
    ui.seriesDetailTags.replaceChildren();
    for (const tag of tagList(series)) {
      ui.seriesDetailTags.append(makeElement("span", "series-tag", tag));
    }

    const favorite = isFavorite(series);
    ui.seriesFavoriteButton.classList.toggle("is-favorite", favorite);
    ui.seriesFavoriteButton.querySelector("span").textContent = favorite
      ? "已收藏"
      : "收藏";
    ui.seriesFavoriteButton.title = favorite ? "取消收藏" : "收藏";
    ui.seriesFavoriteButton.setAttribute(
      "aria-label",
      favorite ? "取消收藏" : "收藏",
    );

    const progress = progressFor(series);
    const progressPercent =
      progress && progress.total > 0
        ? Math.min(
            100,
            Math.max(0, Math.round(((progress.page + 1) / progress.total) * 100)),
          )
        : 0;
    ui.seriesProgressRing.style.setProperty(
      "--series-progress",
      String(progressPercent),
    );
    ui.seriesProgressText.textContent = `${progressPercent}%`;
    ui.continueSeriesButton.querySelector("span").textContent = progress
      ? "继续"
      : "开始阅读";
    ui.continueSeriesButton.dataset.chapterId =
      progress?.latestChapterId || series.chapters[0]?.id || "";
    ui.continueSeriesButton.dataset.page = String(progress?.latestPage || 0);

    ui.seriesChapterCount.textContent = `${formatNumber(series.chapterCount)} 个章节`;
    ui.seriesChapterSort.value = state.chapterSort;
    ui.seriesChapterList.replaceChildren();
    const sortedChapters = [...series.chapters].sort((left, right) =>
      compareChapters(left, right),
    );
    sortedChapters.forEach((chapter, chapterIdx) => {
      const chapterProgress = state.reading.progress[chapter.id];
      const percent =
        chapterProgress && chapter.pageCount
          ? Math.min(
              100,
              Math.round(
                ((chapterProgress.page + 1) / chapter.pageCount) * 100,
              ),
            )
          : 0;
      const row = makeElement("button", "series-chapter-card");
      row.type = "button";
      row.setAttribute(
        "aria-label",
        `${chapter.label}：${chapter.title}，${formatNumber(chapter.pageCount)} 页`,
      );
      const cover = makeElement("span", "series-chapter-cover");
      const coverImage = document.createElement("img");
      coverImage.src = `/api/comics/${chapter.id}/cover`;
      coverImage.alt = "";
      coverImage.loading = "lazy";
      coverImage.decoding = "async";
      coverImage.addEventListener(
        "error",
        () => coverImage.classList.add("is-missing"),
        { once: true },
      );
      cover.append(coverImage);
      if (chapterProgress) {
        const progressTrack = makeElement("span", "series-chapter-progress-track");
        const progressValue = makeElement("i", "series-chapter-progress-value");
        progressValue.style.width = `${percent}%`;
        progressTrack.append(progressValue);
        cover.append(progressTrack);
      }
      const play = makeElement("span", "series-chapter-play");
      play.setAttribute("aria-hidden", "true");
      play.append(svgIcon('<path d="m9 7 8 5-8 5Z"></path>'));
      cover.append(play);
      const cardCopy = makeElement("span", "series-chapter-copy");
      cardCopy.append(
        makeElement("strong", "", chapter.title),
        makeElement(
          "small",
          "",
          `${chapter.label} · ${formatNumber(chapter.pageCount)} 页${
            chapterProgress ? ` · 已读 ${percent}%` : ""
          }`,
        ),
      );
      row.append(cover, cardCopy);
      const hoverCard = makeElement("div", "chapter-hover-card");
      hoverCard.append(
        makeElement("strong", "", chapter.label),
        makeElement(
          "p",
          "",
          chapter.description ||
            series.description ||
            "该章节暂未提供简介。",
        ),
      );
      const chapterTags = (chapter.tags || []).map(tagName).filter(Boolean);
      if (chapter.circle || chapter.author || chapterTags.length) {
        hoverCard.append(
          makeElement(
            "small",
            "",
            [
              chapter.circle ? `社团：${chapter.circle}` : "",
              chapter.author ? `作者：${chapter.author}` : "",
              chapterTags.length ? `标签：${chapterTags.join("、")}` : "",
            ]
              .filter(Boolean)
              .join(" · "),
          ),
        );
      }
      row.append(hoverCard);
      row.addEventListener("click", () => openComic(chapter.id));
      const item = makeElement("div", "series-chapter-item");
      item.style.setProperty("--stagger-index", String(Math.min(chapterIdx, 16)));
      item.append(row);
      if (isAdminUser()) {
        const edit = makeElement("button", "chapter-edit-button");
        edit.type = "button";
        edit.title = "编辑章节";
        edit.setAttribute("aria-label", `编辑${chapter.label}`);
        edit.append(
          svgIcon('<path d="M5 12h.01M12 12h.01M19 12h.01"></path>'),
        );
        edit.addEventListener("click", () => openChapterEditor(series, chapter));
        item.append(edit);
      }
      ui.seriesChapterList.append(item);
    });

    if (updateHistory) {
      history.pushState(
        { seriesView: true, seriesId: series.id },
        "",
        `#/series/${series.id}`,
      );
    }
    window.scrollTo({ top: 0, behavior: "instant" });
  }

  function hideSeriesPage() {
    state.seriesViewId = null;
    ui.seriesPage.hidden = true;
    ui.libraryPage.hidden = false;
    triggerEnterAnimation(ui.libraryPage, "is-view-entering");
    ui.siteHeader.classList.remove("is-series");
    ui.headerContext.hidden = true;
    document.title = appDocumentTitle("漫画阅读器");
    renderLibrary();
  }

  function openChapterEditor(series, chapter) {
    state.editingChapter = { seriesId: series.id, chapterId: chapter.id };
    ui.chapterEditTitle.value = chapter.title || "";
    ui.chapterEditOrder.value = String(chapter.order || 1);
    ui.chapterEditDescription.value = chapter.description || "";
    const sourceParts = [
      chapter.circle ? `社团：${chapter.circle}` : "",
      chapter.author ? `作者：${chapter.author}` : "",
      (chapter.tags || []).map(tagName).filter(Boolean).length
        ? `标签：${(chapter.tags || []).map(tagName).filter(Boolean).join("、")}`
        : "",
      chapter.overrideUpdatedAt ? "当前使用手动修改信息" : "当前读取章节 Markdown",
    ].filter(Boolean);
    ui.chapterEditSource.textContent = sourceParts.join(" · ");
    ui.resetChapterButton.hidden = !chapter.overrideUpdatedAt;
    ui.chapterEditError.hidden = true;
    ui.chapterEditDialog.showModal();
    requestAnimationFrame(() => ui.chapterEditTitle.focus());
  }

  function closeChapterEditor() {
    ui.chapterEditDialog.close();
    state.editingChapter = null;
  }

  async function saveChapterEditor(event) {
    event.preventDefault();
    if (!state.editingChapter) {
      return;
    }
    ui.saveChapterButton.disabled = true;
    ui.chapterEditError.hidden = true;
    try {
      const result = await apiPut(
        `/api/series/${state.editingChapter.seriesId}/chapters/${state.editingChapter.chapterId}`,
        {
          title: ui.chapterEditTitle.value,
          order: Number(ui.chapterEditOrder.value),
          description: ui.chapterEditDescription.value,
        },
      );
      const markdownWarning =
        result.markdownSynced === false
          ? `；Markdown 同步失败：${result.markdownError || "目录不可写"}`
          : "";
      const index = state.comics.findIndex(
        (series) => series.id === result.series.id,
      );
      if (index >= 0) {
        state.comics[index] = result.series;
      }
      closeChapterEditor();
      showSeriesPage(result.series);
      showToast("章节信息已保存");
    } catch (error) {
      ui.chapterEditError.textContent = error.message;
      ui.chapterEditError.hidden = false;
    } finally {
      ui.saveChapterButton.disabled = false;
    }
  }

  async function resetChapterEditor() {
    if (!state.editingChapter) {
      return;
    }
    try {
      const result = await apiJson(
        `/api/series/${state.editingChapter.seriesId}/chapters/${state.editingChapter.chapterId}`,
        { method: "DELETE" },
      );
      const index = state.comics.findIndex(
        (series) => series.id === result.series.id,
      );
      if (index >= 0) {
        state.comics[index] = result.series;
      }
      closeChapterEditor();
      showSeriesPage(result.series);
      showToast("已恢复章节 Markdown 信息");
    } catch (error) {
      ui.chapterEditError.textContent = error.message;
      ui.chapterEditError.hidden = false;
    }
  }

  function openSeries(seriesId) {
    const series = state.comics.find((item) => item.id === seriesId);
    if (!series) {
      showToast("系列不存在");
      return;
    }
    showSeriesPage(series, { updateHistory: true });
  }

  function openChapterDialog(series) {
    ui.chapterSeriesTitle.textContent = series.title;
    const meta = [
      `${formatNumber(series.chapterCount)} 话`,
      `${formatNumber(series.pageCount)} 页`,
      series.circle ? `社团：${series.circle}` : "",
      series.author ? `作者：${series.author}` : "",
      contentTypeLabel(series.contentType),
      ageRatingLabel(series.ageRating),
    ].filter(Boolean);
    ui.chapterSeriesMeta.textContent = meta.join(" · ");
    ui.chapterSeriesDescription.textContent = series.description || "";
    ui.chapterSeriesDescription.hidden = !series.description;
    ui.chapterList.replaceChildren();

    for (const chapter of series.chapters) {
      const progress = state.reading.progress[chapter.id];
      const percent =
        progress && chapter.pageCount > 0
          ? Math.min(
              100,
              Math.round(((progress.page + 1) / chapter.pageCount) * 100),
            )
          : 0;
      const button = makeElement("button", "chapter-item");
      button.type = "button";
      button.append(
        makeElement("span", "chapter-label", chapter.label),
        (() => {
          const name = makeElement("span", "chapter-name");
          name.append(
            makeElement("strong", "", chapter.title),
            makeElement(
              "small",
              "",
              progress ? `已读 ${percent}%` : "尚未阅读",
            ),
          );
          return name;
        })(),
        makeElement("span", "chapter-pages", `${formatNumber(chapter.pageCount)} 页`),
      );
      button.addEventListener("click", () => {
        ui.chapterDialog.close();
        openComic(chapter.id);
      });
      ui.chapterList.append(button);
    }

    if (typeof ui.chapterDialog.showModal === "function") {
      ui.chapterDialog.showModal();
    } else {
      ui.chapterDialog.setAttribute("open", "");
    }
  }

  async function openComic(
    comicId,
    requestedPage = null,
    fromHistory = false,
    replaceHistory = false,
  ) {
    if (state.reader?.id === comicId) {
      if (requestedPage !== null) {
        goToPage(requestedPage, { updateHistory: false });
      }
      return;
    }

    try {
      const detail = await getComicDetail(comicId);
      if (!Array.isArray(detail.pages) || detail.pages.length === 0) {
        showToast("这本漫画没有可阅读的图片");
        return;
      }

      const storedProgress = state.reading.progress[comicId];
      let initialPage =
        requestedPage !== null ? requestedPage : storedProgress?.page || 0;
      if (state.settings.mode === "double") {
        initialPage -= initialPage % 2;
      }
      initialPage = Math.max(0, Math.min(initialPage, detail.pages.length - 1));

      state.reader = {
        ...detail,
        page: initialPage,
        mode: state.settings.mode,
        direction: state.settings.direction,
        fit: state.settings.fit,
        theme: state.settings.theme,
        zoom: 1,
        savedPage: -1,
        lastTurnDirection: "fade",
      };
      const displayTitle =
        detail.seriesTitle && detail.chapterLabel
          ? `${detail.seriesTitle} · ${detail.chapterLabel}`
          : detail.title;

      clearTimeout(state.readerCloseTimer);
      ui.readerShell.classList.remove("is-closing");
      ui.readerShell.hidden = false;
      triggerEnterAnimation(ui.readerShell, "is-entering");
      ui.readerPageJumpForm.hidden = true;
      ui.readerControlsPopover.hidden = true;
      document.body.classList.add("reader-open");
      ui.appShell.inert = true;
      ui.appShell.setAttribute("aria-hidden", "true");
      document.title = appDocumentTitle(displayTitle);
      ui.readerShell.classList.remove("theme-ink", "theme-paper", "theme-sepia");
      ui.readerShell.classList.add(`theme-${state.reader.theme}`);
      ui.readerTitle.textContent = displayTitle;
      ui.readerDownloadButton.href = `/api/comics/${comicId}/download`;
      ui.readerDownloadButton.title = "下载当前章节";
      ui.readerDownloadButton.setAttribute("aria-label", "下载当前章节");
      ui.pageRange.max = String(detail.pages.length - 1);
      ui.pageTrayCount.textContent = `${formatNumber(detail.pages.length)} 页`;
      updateFavoriteButton();
      applyReaderZoom();
      ensureStageResizeObserver();
      renderReader();
      updateChapterNavigation();
      showReaderControls();

      if (!fromHistory) {
        const historyMethod = replaceHistory ? "replaceState" : "pushState";
        history[historyMethod](
          { reader: true, comicId },
          "",
          `#/read/${comicId}/${initialPage + 1}`,
        );
      }

      requestAnimationFrame(() => ui.readerStage.focus({ preventScroll: true }));
    } catch (error) {
      showToast(error.message, 5000);
    }
  }

  function updateChapterNavigation() {
    if (!state.reader) {
      return;
    }
    const series = state.comics.find(
      (item) => item.id === state.reader.seriesId,
    );
    const chapters = series?.chapters || [];
    const index = chapters.findIndex(
      (chapter) => chapter.id === state.reader.id,
    );
    ui.previousChapterButton.disabled = index <= 0;
    ui.nextChapterButton.disabled = index < 0 || index >= chapters.length - 1;
    ui.previousChapterButton.title =
      index > 0 ? `上一章：${chapters[index - 1].label}` : "已经是第一章";
    ui.nextChapterButton.title =
      index >= 0 && index < chapters.length - 1
        ? `下一章：${chapters[index + 1].label}`
        : "已经是最后一章";
  }

  function switchChapter(delta) {
    if (!state.reader) {
      return;
    }
    const series = state.comics.find(
      (item) => item.id === state.reader.seriesId,
    );
    const chapters = series?.chapters || [];
    const index = chapters.findIndex(
      (chapter) => chapter.id === state.reader.id,
    );
    const target = chapters[index + delta];
    if (target) {
      openComic(target.id, 0, false, true);
    }
  }

  function applyReaderZoom() {
    if (!state.reader) {
      return;
    }
    const zoom = Math.min(3, Math.max(0.5, state.reader.zoom || 1));
    state.reader.zoom = zoom;
    ui.readerStage.style.setProperty("--reader-zoom", String(zoom));
    ui.readerStage.classList.toggle("is-zoomed", zoom > 1.001);
    ui.zoomLabel.textContent = `${Math.round(zoom * 100)}%`;
  }

  function setReaderZoom(value, focusPoint = null) {
    if (!state.reader) {
      return;
    }
    const canvas = ui.pageCanvas;
    const prevClientW = canvas.clientWidth;
    const prevClientH = canvas.clientHeight;
    const prevScrollW = Math.max(1, canvas.scrollWidth);
    const prevScrollH = Math.max(1, canvas.scrollHeight);
    let ratioX = (canvas.scrollLeft + canvas.clientWidth / 2) / prevScrollW;
    let ratioY = (canvas.scrollTop + canvas.clientHeight / 2) / prevScrollH;
    if (focusPoint) {
      const rect = canvas.getBoundingClientRect();
      const relX = focusPoint.clientX - rect.left;
      const relY = focusPoint.clientY - rect.top;
      ratioX = (canvas.scrollLeft + relX) / prevScrollW;
      ratioY = (canvas.scrollTop + relY) / prevScrollH;
    }

    state.reader.zoom = Math.min(3, Math.max(0.5, value));
    applyReaderZoom();
    if (
      !SUPPORTS_CSS_ZOOM ||
      canvas.clientWidth !== prevClientW ||
      canvas.clientHeight !== prevClientH
    ) {
      updateReaderLayout();
    }

    const nextScrollW = Math.max(1, canvas.scrollWidth);
    const nextScrollH = Math.max(1, canvas.scrollHeight);
    canvas.scrollTo({
      left: Math.max(0, ratioX * nextScrollW - canvas.clientWidth / 2),
      top: Math.max(0, ratioY * nextScrollH - canvas.clientHeight / 2),
      behavior: "auto",
    });

    showReaderControls();
    ui.readerPageJumpForm.hidden = true;
  }

  function setSizedImage(image, width, height) {
    const w = Math.max(1, Math.floor(width));
    const h = Math.max(1, Math.floor(height));
    image.style.width = `${w}px`;
    image.style.height = `${h}px`;
    image.dataset.sized = "true";
  }

  function clearSizedImage(image) {
    if (
      image.dataset.sized !== "true" &&
      !image.style.width &&
      !image.style.height
    ) {
      return;
    }
    delete image.dataset.sized;
    image.style.removeProperty("width");
    image.style.removeProperty("height");
  }

  function computeSingleImageSize(nw, nh, availW, availH, fit, zoom) {
    if (fit === "original") {
      return { width: nw * zoom, height: nh * zoom };
    }
    if (fit === "width") {
      const w = availW * zoom;
      return { width: w, height: (nh / nw) * w };
    }
    if (fit === "height") {
      const h = availH * zoom;
      return { width: (nw / nh) * h, height: h };
    }
    const scale = Math.min(availW / nw, availH / nh) * zoom;
    return { width: nw * scale, height: nh * scale };
  }

  function applyLayoutPass(reader, fit, zoom, availW, availH) {
    if (reader.mode === "vertical") {
      for (const image of ui.pageCanvas.querySelectorAll(".webtoon-page img")) {
        if (image.complete && image.naturalWidth > 0 && image.naturalHeight > 0) {
          const size = computeSingleImageSize(
            image.naturalWidth,
            image.naturalHeight,
            availW,
            availH,
            fit,
            zoom,
          );
          setSizedImage(image, size.width, size.height);
        } else {
          clearSizedImage(image);
        }
      }
      return;
    }

    if (reader.mode === "horizontal") {
      for (const image of ui.pageCanvas.querySelectorAll(".horizontal-page img")) {
        if (image.complete && image.naturalWidth > 0 && image.naturalHeight > 0) {
          const size = computeSingleImageSize(
            image.naturalWidth,
            image.naturalHeight,
            availW,
            availH,
            fit,
            zoom,
          );
          setSizedImage(image, size.width, size.height);
        } else {
          clearSizedImage(image);
        }
      }
      return;
    }

    const images = [...ui.pageCanvas.querySelectorAll(".page-images img")];
    if (images.length === 0) {
      return;
    }
    if (images.length === 1) {
      const [image] = images;
      if (image.complete && image.naturalWidth > 0 && image.naturalHeight > 0) {
        const size = computeSingleImageSize(
          image.naturalWidth,
          image.naturalHeight,
          availW,
          availH,
          fit,
          zoom,
        );
        setSizedImage(image, size.width, size.height);
      } else {
        clearSizedImage(image);
      }
      return;
    }

    const [img1, img2] = images;
    const m1 =
      img1.complete && img1.naturalWidth > 0 && img1.naturalHeight > 0
        ? { nw: img1.naturalWidth, nh: img1.naturalHeight }
        : null;
    const m2 =
      img2.complete && img2.naturalWidth > 0 && img2.naturalHeight > 0
        ? { nw: img2.naturalWidth, nh: img2.naturalHeight }
        : null;
    if (!m1) {
      clearSizedImage(img1);
    }
    if (!m2) {
      clearSizedImage(img2);
    }
    if (!m1 && !m2) {
      return;
    }

    const p1 = m1 || m2;
    const p2 = m2 || m1;
    const gap = 2;
    const r1 = p1.nw / p1.nh;
    const r2 = p2.nw / p2.nh;
    const totalR = r1 + r2;

    if (fit === "original") {
      if (m1) setSizedImage(img1, m1.nw * zoom, m1.nh * zoom);
      if (m2) setSizedImage(img2, m2.nw * zoom, m2.nh * zoom);
      return;
    }
    if (fit === "width") {
      const spreadW = Math.max(2, availW * zoom - gap);
      const h = spreadW / totalR;
      const hPx = Math.max(1, Math.floor(h));
      const w1Px = Math.max(1, Math.floor(r1 * h));
      const w2Px = Math.max(
        1,
        Math.min(Math.floor(spreadW) - w1Px, Math.floor(r2 * h)),
      );
      if (m1) setSizedImage(img1, w1Px, hPx);
      if (m2) setSizedImage(img2, w2Px, hPx);
      return;
    }
    if (fit === "height") {
      const h = availH * zoom;
      if (m1) setSizedImage(img1, r1 * h, h);
      if (m2) setSizedImage(img2, r2 * h, h);
      return;
    }
    const h = Math.min(availH, Math.max(2, availW - gap) / totalR) * zoom;
    const hPx = Math.max(1, Math.floor(h));
    const maxTotalW = Math.max(2, Math.floor(availW * zoom) - gap);
    const w1Px = Math.max(1, Math.floor(r1 * h));
    const w2Px = Math.max(
      1,
      Math.min(maxTotalW - w1Px, Math.floor(r2 * h)),
    );
    if (m1) setSizedImage(img1, w1Px, hPx);
    if (m2) setSizedImage(img2, w2Px, hPx);
  }

  function updateReaderLayout({
    preserveContinuousPage = false,
    resetPagedScroll = false,
  } = {}) {
    if (!state.reader || ui.readerShell.hidden) {
      return;
    }
    const stageW = ui.readerStage.clientWidth;
    const stageH = ui.readerStage.clientHeight;
    if (stageW <= 0 || stageH <= 0) {
      return;
    }

    const reader = state.reader;
    const fit = ["original", "width", "height", "screen"].includes(reader.fit)
      ? reader.fit
      : "screen";
    const zoom = Math.min(3, Math.max(0.5, reader.zoom || 1));
    const layoutZoom = SUPPORTS_CSS_ZOOM ? 1 : zoom;

    let verticalAnchor = null;
    if (preserveContinuousPage && reader.mode === "vertical") {
      const wrapper = ui.pageCanvas.querySelector(
        `.webtoon-page[data-page-index="${reader.page}"]`,
      );
      if (wrapper) {
        const oldHeight = Math.max(1, wrapper.offsetHeight);
        const within = ui.pageCanvas.scrollTop - wrapper.offsetTop;
        verticalAnchor = {
          wrapper,
          fraction: Math.max(0, Math.min(1, within / oldHeight)),
        };
      }
    }
    let horizontalAnchor = null;
    if (preserveContinuousPage && reader.mode === "horizontal") {
      horizontalAnchor = ui.pageCanvas.querySelector(
        `.horizontal-page[data-page-index="${reader.page}"]`,
      );
    }

    const cw1 = ui.pageCanvas.clientWidth || stageW;
    const ch1 = ui.pageCanvas.clientHeight || stageH;
    applyLayoutPass(reader, fit, layoutZoom, cw1, ch1);

    const cw2 = ui.pageCanvas.clientWidth || stageW;
    const ch2 = ui.pageCanvas.clientHeight || stageH;
    if (cw2 !== cw1 || ch2 !== ch1) {
      applyLayoutPass(reader, fit, layoutZoom, cw2, ch2);
    }

    if (reader.mode === "vertical") {
      if (verticalAnchor) {
        const nextTop =
          verticalAnchor.wrapper.offsetTop +
          verticalAnchor.fraction * verticalAnchor.wrapper.offsetHeight;
        const nextLeft = Math.max(
          0,
          (ui.pageCanvas.scrollWidth - ui.pageCanvas.clientWidth) / 2,
        );
        ui.pageCanvas.scrollTo({
          top: Math.max(0, nextTop),
          left: nextLeft,
          behavior: "auto",
        });
      }
      return;
    }

    if (reader.mode === "horizontal") {
      if (horizontalAnchor) {
        const left =
          horizontalAnchor.offsetLeft -
          Math.max(
            0,
            (ui.pageCanvas.clientWidth - horizontalAnchor.offsetWidth) / 2,
          );
        ui.pageCanvas.scrollTo({
          top: 0,
          left: Math.max(0, left),
          behavior: "auto",
        });
      }
      return;
    }

    if (resetPagedScroll) {
      const startLeft =
        reader.direction === "rtl"
          ? Math.max(0, ui.pageCanvas.scrollWidth - ui.pageCanvas.clientWidth)
          : 0;
      ui.pageCanvas.scrollTo({ top: 0, left: startLeft, behavior: "auto" });
    }
  }

  function scheduleReaderLayout(options = {}) {
    if (!state.reader || ui.readerShell.hidden) {
      return;
    }
    const pending = state.readerLayoutOptions || {};
    state.readerLayoutOptions = {
      preserveContinuousPage: Boolean(
        options.preserveContinuousPage || pending.preserveContinuousPage,
      ),
      resetPagedScroll: Boolean(
        options.resetPagedScroll || pending.resetPagedScroll,
      ),
    };
    if (state.readerLayoutFrame) {
      return;
    }
    state.readerLayoutFrame = requestAnimationFrame(() => {
      state.readerLayoutFrame = 0;
      const nextOptions = state.readerLayoutOptions || {};
      state.readerLayoutOptions = null;
      updateReaderLayout(nextOptions);
    });
  }

  function cancelScheduledReaderLayout() {
    if (state.readerLayoutFrame) {
      cancelAnimationFrame(state.readerLayoutFrame);
    }
    state.readerLayoutFrame = 0;
    state.readerLayoutOptions = null;
  }

  function ensureStageResizeObserver() {
    if (state.stageResizeObserver || typeof ResizeObserver !== "function") {
      return;
    }
    state.stageResizeObserver = new ResizeObserver(() => {
      if (state.reader && !ui.readerShell.hidden) {
        scheduleReaderLayout({ preserveContinuousPage: true });
      }
    });
    state.stageResizeObserver.observe(ui.readerStage);
  }

  function showReaderControls() {
    if (!state.reader) {
      return;
    }
    if (state.readerControlsTimer !== null) {
      clearTimeout(state.readerControlsTimer);
    }
    if (ui.readerShell.classList.contains("controls-hidden")) {
      ui.readerShell.classList.remove("controls-hidden");
    }
    state.readerControlsTimer = setTimeout(() => {
      state.readerControlsTimer = null;
      if (
        state.reader &&
        ui.pageTray.hidden &&
        !ui.settingsDialog.open &&
        !ui.metadataDialog.open &&
        !ui.coverLightbox.open &&
        ui.readerControlsPopover.hidden
      ) {
        ui.readerShell.classList.add("controls-hidden");
      }
    }, 2800);
  }

  function clearReaderControlsTimer() {
    if (state.readerControlsTimer !== null) {
      clearTimeout(state.readerControlsTimer);
      state.readerControlsTimer = null;
    }
    if (ui.readerShell.classList.contains("controls-hidden")) {
      ui.readerShell.classList.remove("controls-hidden");
    }
  }

  function handleReaderPointerMove(event) {
    if (
      event.target.closest?.(
        ".reader-header, .reader-footer, .page-tray, .reader-controls-popover",
      )
    ) {
      clearReaderControlsTimer();
      return;
    }
    if (state.readerControlsFrame) {
      return;
    }
    state.readerControlsFrame = requestAnimationFrame(() => {
      state.readerControlsFrame = 0;
      if (state.reader && !ui.readerShell.hidden) {
        showReaderControls();
      }
    });
  }

  function readerStep() {
    return state.reader?.mode === "double" ? 2 : 1;
  }

  function applyReaderClasses() {
    if (!state.reader) {
      return;
    }
    ui.readerStage.classList.remove(
      "mode-single",
      "mode-double",
      "mode-vertical",
      "mode-horizontal",
      "direction-rtl",
      "direction-ltr",
      "fit-original",
      "fit-width",
      "fit-height",
      "fit-screen",
      "fit-contain",
    );
    ui.readerStage.classList.add(
      `mode-${state.reader.mode}`,
      `direction-${state.reader.direction}`,
      `fit-${state.reader.fit}`,
    );
    ui.modeButton.textContent = {
      single: "单页",
      double: "双页",
      vertical: "纵向连续",
      horizontal: "横向连续",
    }[state.reader.mode];
    const directionValue =
      state.reader.direction === "rtl" ? "右开" : "左开";
    const fitValue = {
      original: "原始大小",
      width: "适配宽度",
      height: "适配高度",
      screen: "适配屏幕",
    }[state.reader.fit];
    const directionLabel = ui.directionButton.querySelector("b");
    if (directionLabel) {
      directionLabel.textContent = directionValue;
    } else {
      ui.directionButton.textContent = directionValue;
    }
    ui.fitButton.textContent = fitValue;
    ui.readerModeSelect.value = state.reader.mode;
    ui.readerFitSelect.value = state.reader.fit;
    const horizontalStack = ui.pageCanvas.querySelector(".horizontal-stack");
    if (horizontalStack) {
      horizontalStack.classList.toggle("is-rtl", state.reader.direction === "rtl");
      horizontalStack.classList.toggle("is-ltr", state.reader.direction !== "rtl");
    }
  }

  function renderReader() {
    if (!state.reader) {
      return;
    }
    disconnectPageObserver();
    disconnectPageLoadObserver();
    applyReaderClasses();
    ui.readerMessage.hidden = true;
    ui.readerLoading.hidden = false;

    if (state.reader.mode === "vertical") {
      renderContinuousVertical();
    } else if (state.reader.mode === "horizontal") {
      renderContinuousHorizontal();
    } else {
      renderPagedReader();
    }
    updateReaderChrome();
    scheduleProgress();
  }

  function renderPagedReader() {
    const reader = state.reader;
    const step = readerStep();
    const indexes =
      reader.mode === "double"
        ? [reader.page, reader.page + 1].filter((index) => index < reader.pages.length)
        : [reader.page];
    const imageList = makeElement("div", "page-images");
    const turnDir = reader.lastTurnDirection || "fade";
    if (turnDir === "left") {
      imageList.classList.add("turn-from-left");
    } else if (turnDir === "right") {
      imageList.classList.add("turn-from-right");
    } else {
      imageList.classList.add("turn-fade");
    }
    reader.lastTurnDirection = "fade";

    if (indexes.length === 1) {
      imageList.classList.add("is-single-sheet");
    }

    let completedImages = 0;
    let imageFailed = false;
    const finishLoading = () => {
      completedImages += 1;
      scheduleReaderLayout();
      if (!imageFailed && completedImages >= indexes.length) {
        ui.readerLoading.hidden = true;
      }
    };

    for (const pageIndex of indexes) {
      const image = document.createElement("img");
      image.alt = `${reader.title}，第 ${pageIndex + 1} 页`;
      image.decoding = "async";
      image.fetchPriority = pageIndex === reader.page ? "high" : "auto";
      image.src = pageUrl(reader.id, pageIndex);
      image.addEventListener("load", finishLoading, { once: true });
      image.addEventListener(
        "error",
        () => {
          if (!imageFailed) {
            imageFailed = true;
            ui.readerLoading.hidden = true;
            ui.readerMessage.hidden = false;
            ui.readerMessageText.textContent = `第 ${pageIndex + 1} 页无法读取，请检查原文件。`;
          }
        },
        { once: true },
      );
      imageList.append(image);
    }

    ui.pageCanvas.replaceChildren(imageList);
    updateReaderLayout({ resetPagedScroll: true });

    setTimeout(() => {
      if (!imageFailed) {
        ui.readerLoading.hidden = true;
      }
    }, 2500);

    preloadUpcomingPages(step);
  }

  function preloadUpcomingPages(step) {
    if (!state.reader) {
      return;
    }
    if (!state.preloadedImages) {
      state.preloadedImages = new Map();
    }
    const targets = [
      state.reader.page + step,
      state.reader.page + step * 2,
      state.reader.page + step * 3,
      state.reader.page - step,
    ];
    for (const target of targets) {
      if (target < 0 || target >= state.reader.pages.length) {
        continue;
      }
      const src = pageUrl(state.reader.id, target);
      if (state.preloadedImages.has(src)) {
        continue;
      }
      const image = new Image();
      image.decoding = "async";
      image.src = src;
      if (typeof image.decode === "function") {
        image.decode().catch(() => {});
      }
      state.preloadedImages.set(src, image);
      while (state.preloadedImages.size > 16) {
        state.preloadedImages.delete(state.preloadedImages.keys().next().value);
      }
    }
  }

  function renderContinuousVertical() {
    const reader = state.reader;
    const stack = makeElement("div", "webtoon-stack");
    const wrappers = [];

    for (let index = 0; index < reader.pages.length; index += 1) {
      const wrapper = makeElement("section", "webtoon-page");
      wrapper.dataset.pageIndex = String(index);
      const eager = Math.abs(index - reader.page) <= 2;
      const image = document.createElement("img");
      image.alt = `${reader.title}，第 ${index + 1} 页`;
      image.decoding = "async";
      image.draggable = false;
      if (!eager) {
        wrapper.classList.add("is-pending");
        image.loading = "lazy";
        image.dataset.src = pageUrl(reader.id, index);
      }
      image.addEventListener(
        "load",
        () => {
          wrapper.classList.remove("is-pending");
          if (state.reader?.mode === "vertical") {
            scheduleReaderLayout({ preserveContinuousPage: true });
          }
        },
        { once: true },
      );
      image.addEventListener(
        "error",
        () => {
          wrapper.classList.remove("is-pending");
          showToast(`第 ${index + 1} 页无法读取`);
        },
        { once: true },
      );
      if (eager) {
        image.loading = "eager";
        image.fetchPriority = index === reader.page ? "high" : "auto";
        image.src = pageUrl(reader.id, index);
      }
      const number = makeElement("span", "webtoon-page-number", String(index + 1));
      wrapper.append(image, number);
      stack.append(wrapper);
      wrappers.push(wrapper);
    }

    ui.pageCanvas.replaceChildren(stack);
    updateReaderLayout();
    ui.readerLoading.hidden = true;
    requestAnimationFrame(() => {
      if (!state.reader || !stack.isConnected) {
        return;
      }
      updateReaderLayout();
      const target = wrappers[state.reader.page];
      if (target) {
        ui.pageCanvas.scrollTo({ top: target.offsetTop, left: 0, behavior: "auto" });
      }
      setupContinuousObserver(wrappers);
      setupLazyPageLoader(wrappers, "vertical");
    });
  }

  function renderContinuousHorizontal() {
    const reader = state.reader;
    const stack = makeElement(
      "div",
      `horizontal-stack ${
        reader.direction === "rtl" ? "is-rtl" : "is-ltr"
      }`,
    );
    const wrappers = [];

    for (let index = 0; index < reader.pages.length; index += 1) {
      const wrapper = makeElement("section", "horizontal-page");
      wrapper.dataset.pageIndex = String(index);
      const eager = Math.abs(index - reader.page) <= 2;
      const image = document.createElement("img");
      image.alt = `${reader.title}，第 ${index + 1} 页`;
      image.decoding = "async";
      image.draggable = false;
      if (!eager) {
        wrapper.classList.add("is-pending");
        image.loading = "lazy";
        image.dataset.src = pageUrl(reader.id, index);
      }
      image.addEventListener(
        "load",
        () => {
          wrapper.classList.remove("is-pending");
          if (state.reader?.mode === "horizontal") {
            scheduleReaderLayout({ preserveContinuousPage: true });
          }
        },
        { once: true },
      );
      image.addEventListener(
        "error",
        () => {
          wrapper.classList.remove("is-pending");
          showToast(`第 ${index + 1} 页无法读取`);
        },
        { once: true },
      );
      if (eager) {
        image.loading = "eager";
        image.fetchPriority = index === reader.page ? "high" : "auto";
        image.src = pageUrl(reader.id, index);
      }
      wrapper.append(
        image,
        makeElement("span", "webtoon-page-number", String(index + 1)),
      );
      stack.append(wrapper);
      wrappers.push(wrapper);
    }

    ui.pageCanvas.replaceChildren(stack);
    updateReaderLayout();
    ui.readerLoading.hidden = true;
    requestAnimationFrame(() => {
      if (!state.reader || !stack.isConnected) {
        return;
      }
      updateReaderLayout();
      const target = wrappers[state.reader.page];
      if (target) {
        const left =
          target.offsetLeft -
          Math.max(0, (ui.pageCanvas.clientWidth - target.clientWidth) / 2);
        ui.pageCanvas.scrollTo({ top: 0, left, behavior: "auto" });
      }
      setupContinuousObserver(wrappers);
      setupLazyPageLoader(wrappers, "horizontal");
    });
  }

  function setupLazyPageLoader(wrappers, mode) {
    disconnectPageLoadObserver();
    const pendingWrappers = wrappers.filter((wrapper) =>
      wrapper.classList.contains("is-pending"),
    );
    if (pendingWrappers.length === 0) {
      return;
    }

    const loadWrapper = (wrapper) => {
      const image = wrapper.querySelector("img[data-src]");
      if (!image) {
        return;
      }
      const source = image.dataset.src;
      delete image.dataset.src;
      image.src = source;
    };

    if (typeof IntersectionObserver !== "function") {
      for (const wrapper of pendingWrappers) {
        loadWrapper(wrapper);
      }
      return;
    }

    state.pageLoadObserver = new IntersectionObserver(
      (entries, observer) => {
        for (const entry of entries) {
          if (!entry.isIntersecting) {
            continue;
          }
          loadWrapper(entry.target);
          observer.unobserve(entry.target);
        }
      },
      {
        root: ui.pageCanvas,
        rootMargin: mode === "vertical" ? "1200px 0px" : "0px 1200px",
        threshold: 0,
      },
    );
    for (const wrapper of pendingWrappers) {
      state.pageLoadObserver.observe(wrapper);
    }
  }

  function disconnectPageLoadObserver() {
    if (state.pageLoadObserver) {
      state.pageLoadObserver.disconnect();
      state.pageLoadObserver = null;
    }
  }

  function setupContinuousObserver(wrappers) {
    disconnectPageObserver();
    let bestIndex = state.reader.page;
    let bestScore = -1;
    state.pageObserver = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          const rootArea = entry.rootBounds
            ? Math.max(1, entry.rootBounds.width * entry.rootBounds.height)
            : 1;
          const visibleArea =
            entry.intersectionRect.width * entry.intersectionRect.height;
          const score = Math.max(entry.intersectionRatio, visibleArea / rootArea);
          if (score > bestScore) {
            bestScore = score;
            bestIndex = Number(entry.target.dataset.pageIndex);
          }
        }

        if (bestIndex !== state.reader.page && bestScore >= 0.2) {
          state.reader.page = bestIndex;
          updateReaderChrome();
          scheduleProgress();
          replaceReaderHash();
        }
        bestScore = -1;
      },
      {
        root: ui.pageCanvas,
        threshold: [0, 0.05, 0.1, 0.2, 0.45, 0.7, 1],
      },
    );
    for (const wrapper of wrappers) {
      state.pageObserver.observe(wrapper);
    }
  }

  function disconnectPageObserver() {
    if (state.pageObserver) {
      state.pageObserver.disconnect();
      state.pageObserver = null;
    }
  }

  function updateReaderChrome() {
    if (!state.reader) {
      return;
    }
    const reader = state.reader;
    const total = reader.pages.length;
    const percent = Math.min(100, Math.round(((reader.page + 1) / total) * 100));
    const isRtl = reader.direction === "rtl";

    const creditLabel = [
      reader.circle ? `社团：${reader.circle}` : "",
      reader.author ? `作者：${reader.author}` : "",
    ]
      .filter(Boolean)
      .join(" · ");
    ui.readerLocation.textContent = `第 ${formatNumber(reader.page + 1)} 页 · 共 ${formatNumber(total)} 页${
      creditLabel ? ` · ${creditLabel}` : ""
    }`;
    ui.pageCounter.textContent = `${formatNumber(reader.page + 1)} / ${formatNumber(total)}`;
    ui.readerPageIndicator.textContent = `${formatNumber(reader.page + 1)} / ${formatNumber(total)}`;
    ui.readerPageJumpInput.max = String(total);
    ui.pageRange.max = String(total - 1);
    ui.pageRange.value = String(reader.page);
    syncRangeProgress(reader.page, total);
    ui.progressRead.textContent = `已读 ${percent}%`;

    const previousPage = reader.mode === "double" ? reader.page - 2 : reader.page - 1;
    const nextPage = reader.mode === "double" ? reader.page + 2 : reader.page + 1;
    ui.previousButton.disabled = previousPage < 0;
    ui.nextButton.disabled = nextPage >= total;

    ui.previousZone.setAttribute("aria-label", isRtl ? "下一页" : "上一页");
    ui.nextZone.setAttribute("aria-label", isRtl ? "上一页" : "下一页");
    ui.previousZone.disabled = isRtl ? nextPage >= total : previousPage < 0;
    ui.nextZone.disabled = isRtl ? previousPage < 0 : nextPage >= total;

    const currentPageButton = ui.pageTrayGrid.querySelector(".page-jump.is-current");
    const nextPageButton = ui.pageTrayGrid.querySelector(
      `.page-jump[data-page-index="${reader.page}"]`,
    );
    if (currentPageButton !== nextPageButton) {
      currentPageButton?.classList.remove("is-current");
      nextPageButton?.classList.add("is-current");
    }
    const series = state.comics.find((item) => item.id === reader.seriesId);
    const chapterIndex =
      series?.chapters.findIndex((chapter) => chapter.id === reader.id) ?? -1;
    const nextChapter =
      series && chapterIndex >= 0 ? series.chapters[chapterIndex + 1] : null;
    const showNextChapter = Boolean(nextChapter && reader.page >= total - 1);
    ui.readerNextChapterPrompt.hidden = !showNextChapter;
    ui.readerNextChapterLabel.textContent = nextChapter
      ? nextChapter.label
      : "";
    updateFavoriteButton();
    updateChapterNavigation();
  }

  function replaceReaderHash() {
    if (!state.reader) {
      return;
    }
    history.replaceState(
      { reader: true, comicId: state.reader.id },
      "",
      `#/read/${state.reader.id}/${Math.min(
        state.reader.page + 1,
        MAX_HISTORY_PAGE_LABEL,
      )}`,
    );
  }

  function scheduleProgress() {
    if (!state.reader) {
      return;
    }
    const reader = state.reader;
    const now = new Date().toISOString();
    state.reading.progress[reader.id] = {
      page: reader.page,
      total: reader.pages.length,
      updatedAt: now,
    };
    const previous = state.reading.history?.[reader.id];
    const newSession =
      !previous ||
      Date.parse(now) - Date.parse(previous.lastReadAt || 0) > 30 * 60 * 1000;
    state.reading.history[reader.id] = {
      comicId: reader.id,
      page: reader.page,
      total: reader.pages.length,
      firstReadAt: previous?.firstReadAt || now,
      lastReadAt: now,
      readCount: previous
        ? Math.max(1, Number(previous.readCount) || 1) + (newSession ? 1 : 0)
        : 1,
    };
    reader.savedPage = reader.page;
    clearTimeout(state.progressTimer);
    state.progressTimer = setTimeout(() => flushProgress(), 650);
  }

  async function flushProgress(keepalive = false) {
    clearTimeout(state.progressTimer);
    const reader = state.reader;
    const progress = reader ? state.reading.progress[reader.id] : null;
    if (!reader || !progress) {
      return;
    }

    try {
      const result = await apiPut(
        "/api/progress",
        {
          clientId: CLIENT_ID,
          comicId: reader.id,
          page: progress.page,
          total: progress.total,
        },
        keepalive,
      );
      if (result?.historyEntry) {
        state.reading.history[reader.id] = result.historyEntry;
      }
    } catch (error) {
      if (!keepalive && error.status !== 401) {
        showToast(`阅读进度暂未同步：${error.message}`);
      }
    }
  }

  function goToPage(pageIndex, { updateHistory = true, scroll = true } = {}) {
    if (!state.reader) {
      return;
    }
    const reader = state.reader;
    const target = Math.max(0, Math.min(Math.trunc(pageIndex), reader.pages.length - 1));
    if (target === reader.page) {
      return;
    }

    showReaderControls();
    const previousPage = reader.page;
    const step = readerStep();
    if (Math.abs(target - previousPage) <= step) {
      const isForward = target > previousPage;
      const isRtl = reader.direction === "rtl";
      reader.lastTurnDirection = isRtl
        ? isForward
          ? "left"
          : "right"
        : isForward
          ? "right"
          : "left";
    } else {
      reader.lastTurnDirection = "fade";
    }
    reader.page = target;
    if (reader.mode === "vertical") {
      if (scroll) {
        const wrapper = ui.pageCanvas.querySelector(
          `.webtoon-page[data-page-index="${target}"]`,
        );
        if (wrapper) {
          ui.pageCanvas.scrollTo({ top: wrapper.offsetTop, left: 0, behavior: "smooth" });
        }
      }
      updateReaderChrome();
    } else if (reader.mode === "horizontal") {
      if (scroll) {
        const wrapper = ui.pageCanvas.querySelector(
          `.horizontal-page[data-page-index="${target}"]`,
        );
        if (wrapper) {
          const left =
            wrapper.offsetLeft -
            Math.max(
              0,
              (ui.pageCanvas.clientWidth - wrapper.clientWidth) / 2,
            );
          ui.pageCanvas.scrollTo({ left, top: 0, behavior: "smooth" });
        }
      }
      updateReaderChrome();
    } else {
      renderPagedReader();
      updateReaderChrome();
    }

    scheduleProgress();
    if (updateHistory) {
      replaceReaderHash();
    }
  }

  function navigatePages(delta) {
    if (!state.reader) {
      return;
    }
    const step = state.reader.mode === "double" ? 2 : 1;
    goToPage(state.reader.page + delta * step);
  }

  function closeReader({ updateHistory = true } = {}) {
    if (!state.reader) {
      return;
    }
    const closingComicId = state.reader.seriesId || state.reader.id;
    flushProgress();
    disconnectPageObserver();
    disconnectPageLoadObserver();
    cancelScheduledReaderLayout();
    if (state.readerControlsFrame) {
      cancelAnimationFrame(state.readerControlsFrame);
      state.readerControlsFrame = 0;
    }
    clearTimeout(state.readerControlsTimer);
    state.readerControlsTimer = null;
    ui.readerShell.classList.remove("controls-hidden");
    ui.readerStage.style.removeProperty("--reader-zoom");
    ui.readerStage.classList.remove("is-zoomed");
    if (state.stageResizeObserver) {
      state.stageResizeObserver.disconnect();
      state.stageResizeObserver = null;
    }
    state.reader = null;
    ui.readerPageJumpForm.hidden = true;
    ui.readerControlsPopover.hidden = true;
    ui.pageTray.classList.remove("is-open");
    ui.pageTray.hidden = true;
    ui.readerShell.classList.remove("is-entering");
    ui.readerShell.classList.add("is-closing");
    clearTimeout(state.readerCloseTimer);
    state.readerCloseTimer = setTimeout(() => {
      if (!state.reader) {
        ui.readerShell.hidden = true;
        ui.readerShell.classList.remove("is-closing");
      }
    }, 180);
    document.body.classList.remove("reader-open");
    ui.appShell.inert = false;
    ui.appShell.removeAttribute("aria-hidden");
    document.title = appDocumentTitle("漫画阅读器");
    if (updateHistory) {
      if (history.state?.reader) {
        history.back();
      } else {
        history.replaceState(null, "", "#/");
      }
    }
    scheduleLibraryRefreshAfterReader(closingComicId);
  }

  function updateFavoriteButton() {
    if (!state.reader) {
      return;
    }
    const series = state.comics.find(
      (comic) => comic.id === state.reader.seriesId,
    );
    const favorite = isFavorite(series);
    ui.favoriteButton.classList.toggle("is-favorite", favorite);
    ui.favoriteButton.title = favorite ? "取消收藏" : "加入收藏";
    ui.favoriteButton.setAttribute("aria-label", ui.favoriteButton.title);
  }

  async function toggleFavorite(comicId) {
    const series = state.comics.find((comic) => comic.id === comicId);
    const nextValue = !isFavorite(series);
    const legacyChapterIds =
      series?.chapters
        ?.filter((chapter) => Boolean(state.reading.favorites[chapter.id]))
        .map((chapter) => chapter.id) || [];
    if (nextValue) {
      state.reading.favorites[comicId] = new Date().toISOString();
    } else {
      delete state.reading.favorites[comicId];
      for (const chapterId of legacyChapterIds) {
        delete state.reading.favorites[chapterId];
      }
    }

    if (state.reader?.seriesId === comicId) {
      updateFavoriteButton();
      pulsePop(ui.favoriteButton);
    } else if (state.seriesViewId === comicId) {
      showSeriesPage(series);
      pulsePop(ui.seriesFavoriteButton);
    } else {
      renderLibrary();
      const cardFav = ui.comicGrid.querySelector(
        `.comic-card[data-comic-id="${CSS.escape(comicId)}"] .favorite-toggle`,
      );
      pulsePop(cardFav);
    }

    try {
      await Promise.all([
        apiPut("/api/favorite", {
          clientId: CLIENT_ID,
          comicId,
          favorite: nextValue,
        }),
        ...legacyChapterIds.map((chapterId) =>
          apiPut("/api/favorite", {
            clientId: CLIENT_ID,
            comicId: chapterId,
            favorite: false,
          }),
        ),
      ]);
      if (state.reader?.seriesId === comicId) {
        updateFavoriteButton();
      } else if (state.seriesViewId === comicId) {
        showSeriesPage(series);
      } else {
        renderLibrary();
      }
      showToast(nextValue ? "已加入收藏" : "已取消收藏", 1600);
    } catch (error) {
      if (nextValue) {
        delete state.reading.favorites[comicId];
      } else {
        state.reading.favorites[comicId] = new Date().toISOString();
        for (const chapterId of legacyChapterIds) {
          state.reading.favorites[chapterId] = new Date().toISOString();
        }
      }
      if (state.reader?.seriesId === comicId) {
        updateFavoriteButton();
      } else if (state.seriesViewId === comicId) {
        showSeriesPage(series);
      } else {
        renderLibrary();
      }
      showToast(error.message, 4000);
    }
  }

  function togglePageTray(force) {
    if (!state.reader) {
      return;
    }
    const isCurrentlyOpen = !ui.pageTray.hidden && ui.pageTray.classList.contains("is-open");
    const shouldOpen = force ?? !isCurrentlyOpen;
    clearTimeout(state.pageTrayCloseTimer);
    if (shouldOpen) {
      renderPageTray();
      clearReaderControlsTimer();
      ui.pageTray.hidden = false;
      requestAnimationFrame(() => ui.pageTray.classList.add("is-open"));
    } else {
      showReaderControls();
      ui.pageTray.classList.remove("is-open");
      state.pageTrayCloseTimer = setTimeout(() => {
        if (!ui.pageTray.classList.contains("is-open")) {
          ui.pageTray.hidden = true;
        }
      }, 280);
    }
  }

  function renderPageTray() {
    if (!state.reader) {
      return;
    }
    const fragment = document.createDocumentFragment();
    for (let index = 0; index < state.reader.pages.length; index += 1) {
      const button = makeElement("button", "page-jump", String(index + 1));
      button.type = "button";
      button.dataset.pageIndex = String(index);
      button.classList.toggle("is-current", index === state.reader.page);
      button.addEventListener("click", () => {
        goToPage(index);
        togglePageTray(false);
      });
      fragment.append(button);
    }
    ui.pageTrayGrid.replaceChildren(fragment);
    ui.pageTrayCount.textContent = `${formatNumber(state.reader.pages.length)} 页`;
    requestAnimationFrame(() => {
      ui.pageTrayGrid.querySelector(".is-current")?.scrollIntoView({ block: "center" });
    });
  }

  function setReaderMode(mode) {
    if (!state.reader) {
      return;
    }
    state.reader.mode = mode;
    if (mode === "double") {
      state.reader.page -= state.reader.page % 2;
    }
    state.settings.mode = mode;
    saveSettings();
    renderReader();
    replaceReaderHash();
  }

  function cycleMode() {
    if (!state.reader) {
      return;
    }
    const modes = ["single", "double", "vertical", "horizontal"];
    const next = modes[(modes.indexOf(state.reader.mode) + 1) % modes.length];
    setReaderMode(next);
  }

  function cycleDirection() {
    if (!state.reader) {
      return;
    }
    state.reader.direction = state.reader.direction === "rtl" ? "ltr" : "rtl";
    state.settings.direction = state.reader.direction;
    saveSettings();
    applyReaderClasses();
    updateReaderChrome();
  }

  function cycleFit() {
    if (!state.reader) {
      return;
    }
    const modes = ["screen", "width", "height", "original"];
    state.reader.fit =
      modes[(modes.indexOf(state.reader.fit) + 1) % modes.length];
    state.settings.fit = state.reader.fit;
    state.reader.zoom = 1;
    saveSettings();
    applyReaderZoom();
    applyReaderClasses();
    updateReaderLayout({
      preserveContinuousPage: true,
      resetPagedScroll: true,
    });
  }

  function setReaderFit(fit) {
    if (!state.reader) {
      return;
    }
    state.reader.fit = ["original", "width", "height", "screen"].includes(fit)
      ? fit
      : "screen";
    state.settings.fit = state.reader.fit;
    state.reader.zoom = 1;
    saveSettings();
    applyReaderZoom();
    applyReaderClasses();
    updateReaderLayout({
      preserveContinuousPage: true,
      resetPagedScroll: true,
    });
    showReaderControls();
  }

  async function toggleFullscreen() {
    try {
      if (document.fullscreenElement) {
        await document.exitFullscreen();
      } else {
        await document.documentElement.requestFullscreen();
      }
    } catch {
      showToast("当前浏览器不允许进入全屏");
    }
  }

  function populateKnownMetadata() {
    const authors = new Set();
    const circles = new Set();
    const tags = new Set();
    for (const comic of state.comics) {
      if (comic.author) {
        authors.add(comic.author);
      }
      if (comic.circle) {
        circles.add(comic.circle);
      }
      for (const tag of tagList(comic)) {
        tags.add(tag);
      }
    }

    const authorOptions = document.createDocumentFragment();
    for (const author of [...authors].sort((left, right) => left.localeCompare(right, "zh-CN"))) {
      const option = document.createElement("option");
      option.value = author;
      authorOptions.append(option);
    }
    ui.knownAuthors.replaceChildren(authorOptions);

    const circleOptions = document.createDocumentFragment();
    for (const circle of [...circles].sort((left, right) => left.localeCompare(right, "zh-CN"))) {
      const option = document.createElement("option");
      option.value = circle;
      circleOptions.append(option);
    }
    ui.knownCircles.replaceChildren(circleOptions);

    const tagOptions = document.createDocumentFragment();
    for (const tag of [...tags].sort((left, right) => left.localeCompare(right, "zh-CN"))) {
      const option = document.createElement("option");
      option.value = tag;
      tagOptions.append(option);
    }
    ui.knownTags.replaceChildren(tagOptions);
  }

  function setMetadataError(message) {
    ui.metadataFormError.textContent = message || "";
    ui.metadataFormError.hidden = !message;
  }

  function updateMetadataLinkOpen(openButton, value) {
    try {
      const url = new URL(value.trim());
      if (url.protocol !== "http:" && url.protocol !== "https:") {
        throw new Error("unsupported");
      }
      openButton.href = url.toString();
      openButton.classList.remove("is-disabled");
      openButton.setAttribute("aria-disabled", "false");
    } catch {
      openButton.removeAttribute("href");
      openButton.classList.add("is-disabled");
      openButton.setAttribute("aria-disabled", "true");
    }
  }

  function createMetadataLinkRow(link) {
    const sourceLink = link || { label: "", url: "" };
    const row = makeElement("div", "metadata-link-row");
    const label = document.createElement("input");
    label.className = "metadata-link-label";
    label.type = "text";
    label.maxLength = 80;
    label.placeholder = "名称，如 E-Hentai";
    label.value = sourceLink.label || "";

    const url = document.createElement("input");
    url.className = "metadata-link-url";
    url.type = "url";
    url.maxLength = 1000;
    url.placeholder = "https://…";
    url.value = sourceLink.url || "";

    const openButton = document.createElement("a");
    openButton.className = "metadata-link-action is-disabled";
    openButton.target = "_blank";
    openButton.rel = "noopener noreferrer";
    openButton.title = "打开来源网址";
    openButton.setAttribute("aria-label", "打开来源网址");
    openButton.append(externalIcon());
    updateMetadataLinkOpen(openButton, url.value);
    url.addEventListener("input", () => updateMetadataLinkOpen(openButton, url.value));

    const removeButton = makeElement("button", "metadata-link-action");
    removeButton.type = "button";
    removeButton.title = "删除这个网址";
    removeButton.setAttribute("aria-label", "删除这个网址");
    removeButton.append(trashIcon());
    removeButton.addEventListener("click", () => {
      row.remove();
      ensureMetadataLinkEmptyState();
    });

    row.append(label, url, openButton, removeButton);
    return { row, labelInput: label, urlInput: url };
  }

  function ensureMetadataLinkEmptyState() {
    if (ui.metadataLinkList.querySelector(".metadata-link-row")) {
      ui.metadataLinkList.querySelector(".metadata-link-empty")?.remove();
      return;
    }
    if (!ui.metadataLinkList.querySelector(".metadata-link-empty")) {
      ui.metadataLinkList.append(
        makeElement("p", "metadata-link-empty", "尚未添加外网来源。"),
      );
    }
  }

  function addMetadataLink(link, focus = false) {
    ui.metadataLinkList.querySelector(".metadata-link-empty")?.remove();
    const created = createMetadataLinkRow(link);
    ui.metadataLinkList.append(created.row);
    if (focus) {
      (link?.label ? created.urlInput : created.labelInput).focus();
    }
    ensureMetadataLinkEmptyState();
  }

  function renderMetadataLinks(links) {
    ui.metadataLinkList.replaceChildren();
    for (const link of links) {
      addMetadataLink(link);
    }
    ensureMetadataLinkEmptyState();
  }

  function collectMetadataLinks() {
    return [...ui.metadataLinkList.querySelectorAll(".metadata-link-row")]
      .map((row) => ({
        label: row.querySelector(".metadata-link-label").value.trim(),
        url: row.querySelector(".metadata-link-url").value.trim(),
      }))
      .filter((link) => link.label || link.url);
  }

  function updateCoverEditor() {
    const mode = ui.metadataCoverMode.value;
    ui.coverLocalField.hidden = mode !== "local";
    ui.coverUrlField.hidden = mode !== "url";
    if (mode === "url" && ui.metadataCoverUrl.value.trim()) {
      ui.metadataCoverPreview.src = ui.metadataCoverUrl.value.trim();
    }
  }

  function updateMetadataOriginalWorkField() {
    ui.metadataOriginalWorkField.hidden =
      ui.metadataContentType.value !== "doujinshi";
  }

  function readCoverFile(file) {
    if (!file) {
      return;
    }
    if (!/^image\/(png|jpeg|webp|gif|avif)$/.test(file.type)) {
      setMetadataError("本地封面仅支持 PNG、JPEG、WEBP、GIF 或 AVIF");
      ui.metadataCoverFile.value = "";
      return;
    }
    if (file.size > 10 * 1024 * 1024) {
      setMetadataError("封面图片不能超过 10 MB");
      ui.metadataCoverFile.value = "";
      return;
    }
    const reader = new FileReader();
    reader.addEventListener("load", () => {
      state.pendingCoverDataUrl = String(reader.result || "");
      if (state.pendingCoverDataUrl) {
        ui.metadataCoverPreview.src = state.pendingCoverDataUrl;
      }
    });
    reader.readAsDataURL(file);
  }

  function renderMetadataShelves(seriesId) {
    ui.metadataShelfList.replaceChildren();
    if (state.shelves.length === 0) {
      ui.metadataShelfList.append(
        makeElement(
          "span",
          "shelf-empty-inline",
          "还没有自定义书架，请先在左侧新建。",
        ),
      );
      return;
    }
    for (const shelf of state.shelves) {
      const label = makeElement("label", "shelf-checkbox");
      const checkbox = document.createElement("input");
      checkbox.type = "checkbox";
      checkbox.value = shelf.id;
      checkbox.checked = shelf.seriesIds.includes(seriesId);
      label.append(checkbox, makeElement("span", "", shelf.name));
      ui.metadataShelfList.append(label);
    }
  }

  function selectedMetadataShelfIds() {
    return [...ui.metadataShelfList.querySelectorAll('input[type="checkbox"]:checked')].map(
      (checkbox) => checkbox.value,
    );
  }

  function openMetadataEditor(comicId = state.reader?.seriesId) {
    if (!isAdminUser()) {
      showToast("只有管理员可以编辑漫画信息");
      return;
    }
    const comic = state.comics.find((item) => item.id === comicId);
    if (!comic || comic.type === "archive-error") {
      showToast("无法编辑这本漫画的信息");
      return;
    }

    state.metadataComicId = comic.id;
    populateKnownMetadata();
    ui.metadataTitle.value =
      comic.title && comic.title !== comic.sourceTitle ? comic.title : "";
    ui.metadataOriginalTitle.value = comic.originalTitle || "";
    ui.metadataSortTitle.value = comic.sortTitle || "";
    ui.metadataAuthor.value = comic.author || "";
    ui.metadataCircle.value = comic.circle || "";
    ui.metadataOriginalWork.value = comic.originalWork || "";
    ui.metadataContentType.value = comic.contentType || "";
    updateMetadataOriginalWorkField();
    ui.metadataAgeRating.value = comic.ageRating || "";
    ui.metadataLanguage.value = comic.language || "";
    ui.metadataReleaseDate.value = comic.releaseDate || "";
    ui.metadataStatus.value = comic.status || "";
    ui.metadataTags.value = tagList(comic).join("，");
    ui.metadataDescription.value = comic.description || "";
    ui.metadataSourcePath.textContent = `原始名称：${comic.sourceTitle || comic.title} · ${comic.relativePath}`;
    renderMetadataLinks(linkList(comic));
    renderMetadataShelves(comic.id);
    state.pendingCoverDataUrl = "";
    ui.metadataCoverFile.value = "";
    ui.metadataCoverMode.value = comic.coverMode || "default";
    ui.metadataCoverUrl.value =
      comic.coverMode === "url" ? comic.coverValue || "" : "";
    ui.metadataCoverPreview.src = coverUrl(comic);
    updateCoverEditor();
    setMetadataError("");

    if (typeof ui.metadataDialog.showModal === "function") {
      ui.metadataDialog.showModal();
    } else {
      ui.metadataDialog.setAttribute("open", "");
    }
    requestAnimationFrame(() => ui.metadataTitle.focus());
  }

  function closeMetadataEditor() {
    if (typeof ui.metadataDialog.close === "function") {
      ui.metadataDialog.close();
    } else {
      ui.metadataDialog.removeAttribute("open");
    }
    state.metadataComicId = null;
  }

  function applyComicMetadataUpdate(updatedSeries) {
    if (!updatedSeries?.id) {
      return;
    }
    const index = state.comics.findIndex((comic) => comic.id === updatedSeries.id);
    if (index >= 0) {
      state.comics[index] = { ...state.comics[index], ...updatedSeries };
    }

    for (const chapter of updatedSeries.chapters || []) {
      const cached = state.detailCache.get(chapter.id);
      if (cached) {
        cacheComicDetail(chapter.id, {
          ...cached,
          seriesTitle: updatedSeries.title,
          sortTitle: updatedSeries.sortTitle,
          originalWork: updatedSeries.originalWork,
          author: updatedSeries.author,
          circle: updatedSeries.circle,
          contentType: updatedSeries.contentType,
          ageRating: updatedSeries.ageRating,
          language: updatedSeries.language,
          releaseDate: updatedSeries.releaseDate,
          status: updatedSeries.status,
          description: updatedSeries.description,
          tags: updatedSeries.tags,
          links: updatedSeries.links,
        });
      }
    }

    if (state.reader?.seriesId === updatedSeries.id) {
      Object.assign(state.reader, {
        title: updatedSeries.title,
        originalTitle: updatedSeries.originalTitle,
        sortTitle: updatedSeries.sortTitle,
        originalWork: updatedSeries.originalWork,
        seriesTitle: updatedSeries.title,
        sourceTitle: updatedSeries.sourceTitle,
        author: updatedSeries.author,
        circle: updatedSeries.circle,
        contentType: updatedSeries.contentType,
        ageRating: updatedSeries.ageRating,
        language: updatedSeries.language,
        releaseDate: updatedSeries.releaseDate,
        status: updatedSeries.status,
        description: updatedSeries.description,
        tags: updatedSeries.tags,
        links: updatedSeries.links,
      });
      const displayTitle = state.reader.chapterLabel
        ? `${state.reader.seriesTitle} · ${state.reader.chapterLabel}`
        : state.reader.seriesTitle;
      ui.readerTitle.textContent = displayTitle;
      document.title = appDocumentTitle(displayTitle);
      updateReaderChrome();
    }
    renderLibrary();
    if (state.seriesViewId === updatedSeries.id) {
      showSeriesPage(updatedSeries);
    }
  }

  async function saveMetadata(event) {
    event.preventDefault();
    if (!state.metadataComicId) {
      return;
    }

    const saveButton = ui.metadataForm.querySelector('button[type="submit"]');
    saveButton.disabled = true;
    saveButton.textContent = "保存中…";
    setMetadataError("");
    try {
      const tags = ui.metadataTags.value
        .split(/[,，]/)
        .map((name) => name.trim())
        .filter(Boolean)
        .map((name) => ({
          name,
          type: "local",
          source: "",
          url: "",
        }));
      const result = await apiPut(
        `/api/series/${state.metadataComicId}/metadata`,
        {
          title: ui.metadataTitle.value,
          originalTitle: ui.metadataOriginalTitle.value,
          sortTitle: ui.metadataSortTitle.value,
          originalWork: ui.metadataOriginalWork.value,
          author: ui.metadataAuthor.value,
          circle: ui.metadataCircle.value,
          contentType: ui.metadataContentType.value,
          ageRating: ui.metadataAgeRating.value,
          language: ui.metadataLanguage.value,
          releaseDate: ui.metadataReleaseDate.value,
          status: ui.metadataStatus.value,
          tags,
          description: ui.metadataDescription.value,
          links: collectMetadataLinks(),
        },
      );
      const previousSeries = state.comics.find(
        (series) => series.id === state.metadataComicId,
      );
      const coverMode = ui.metadataCoverMode.value;
      let finalSeries = result.series;
      if (coverMode === "default") {
        const coverResult = await apiPut(
          `/api/series/${state.metadataComicId}/cover`,
          { mode: "default" },
        );
        finalSeries = coverResult.series;
      } else if (coverMode === "url") {
        const url = ui.metadataCoverUrl.value.trim();
        if (!url) {
          throw new Error("请输入封面图片 URL");
        }
        const coverResult = await apiPut(
          `/api/series/${state.metadataComicId}/cover`,
          { mode: "url", url },
        );
        finalSeries = coverResult.series;
      } else if (state.pendingCoverDataUrl) {
        const coverResult = await apiPut(
          `/api/series/${state.metadataComicId}/cover`,
          { mode: "local", dataUrl: state.pendingCoverDataUrl },
        );
        finalSeries = coverResult.series;
      } else if (previousSeries?.coverMode !== "local") {
        throw new Error("请选择一张本地封面图片");
      }
      const membership = await apiPut("/api/shelves/memberships", {
        seriesId: state.metadataComicId,
        shelfIds: selectedMetadataShelfIds(),
      });
      state.shelves = membership.shelves;
      applyComicMetadataUpdate(finalSeries);
      closeMetadataEditor();
      showToast(`漫画信息已保存${markdownWarning}`, markdownWarning ? 5200 : 2600);
    } catch (error) {
      setMetadataError(error.message);
    } finally {
      saveButton.disabled = false;
      saveButton.textContent = "保存信息";
    }
  }

  async function resetMetadata() {
    if (!state.metadataComicId) {
      return;
    }
    if (!window.confirm("确定恢复原始标题，并清空作者、社团、标签、简介和来源网址吗？")) {
      return;
    }

    ui.resetMetadataButton.disabled = true;
    try {
      const result = await apiJson(
        `/api/series/${state.metadataComicId}/metadata`,
        { method: "DELETE" },
      );
      const coverResult = await apiPut(
        `/api/series/${state.metadataComicId}/cover`,
        { mode: "default" },
      );
      applyComicMetadataUpdate(coverResult.series || result.series);
      closeMetadataEditor();
      showToast("已恢复原始信息");
    } catch (error) {
      setMetadataError(error.message);
    } finally {
      ui.resetMetadataButton.disabled = false;
    }
  }

  function setShelfError(message) {
    ui.shelfFormError.textContent = message || "";
    ui.shelfFormError.hidden = !message;
  }

  function renderShelfSeriesSelection(shelf = null) {
    ui.shelfSeriesList.replaceChildren();
    if (state.comics.length === 0) {
      ui.shelfSeriesList.append(
        makeElement("p", "shelf-empty-inline", "漫画库中还没有系列。"),
      );
      return;
    }
    const selected = new Set(shelf?.seriesIds || []);
    for (const series of state.comics) {
      const label = makeElement("label", "series-checkbox");
      const checkbox = document.createElement("input");
      checkbox.type = "checkbox";
      checkbox.value = series.id;
      checkbox.checked = selected.has(series.id);
      label.append(
        checkbox,
        makeElement(
          "span",
          "",
          `${series.title} · ${formatNumber(series.chapterCount)} 话`,
        ),
      );
      ui.shelfSeriesList.append(label);
    }
  }

  function openShelfDialog(shelfId = null) {
    const shelf = shelfId
      ? state.shelves.find((item) => item.id === shelfId)
      : null;
    if (shelfId && !shelf) {
      showToast("书架不存在");
      return;
    }
    state.editingShelfId = shelf?.id || null;
    ui.shelfDialogTitle.textContent = shelf ? "编辑书架" : "新建书架";
    ui.shelfName.value = shelf?.name || "";
    ui.shelfDescription.value = shelf?.description || "";
    ui.deleteShelfButton.hidden = !shelf;
    setShelfError("");
    renderShelfSeriesSelection(shelf);

    if (typeof ui.shelfDialog.showModal === "function") {
      ui.shelfDialog.showModal();
    } else {
      ui.shelfDialog.setAttribute("open", "");
    }
    requestAnimationFrame(() => ui.shelfName.focus());
  }

  function closeShelfDialog() {
    if (typeof ui.shelfDialog.close === "function") {
      ui.shelfDialog.close();
    } else {
      ui.shelfDialog.removeAttribute("open");
    }
    state.editingShelfId = null;
  }

  async function saveShelf(event) {
    event.preventDefault();
    const seriesIds = [
      ...ui.shelfSeriesList.querySelectorAll('input[type="checkbox"]:checked'),
    ].map((checkbox) => checkbox.value);
    ui.saveShelfButton.disabled = true;
    ui.saveShelfButton.textContent = "保存中…";
    setShelfError("");
    try {
      const path = state.editingShelfId
        ? `/api/shelves/${state.editingShelfId}`
        : "/api/shelves";
      const result = await apiJson(path, {
        method: state.editingShelfId ? "PUT" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: ui.shelfName.value,
          description: ui.shelfDescription.value,
          seriesIds,
        }),
      });
      state.shelves = result.shelves;
      const createdId = result.shelf.id;
      closeShelfDialog();
      if (!state.view.startsWith("shelf:")) {
        state.view = `shelf:${createdId}`;
      }
      renderLibrary();
      showToast("书架已保存");
    } catch (error) {
      setShelfError(error.message);
    } finally {
      ui.saveShelfButton.disabled = false;
      ui.saveShelfButton.textContent = "保存书架";
    }
  }

  async function deleteShelf() {
    if (!state.editingShelfId) {
      return;
    }
    const shelf = state.shelves.find((item) => item.id === state.editingShelfId);
    if (!window.confirm(`确定删除书架“${shelf?.name || ""}”吗？漫画文件不会被删除。`)) {
      return;
    }
    ui.deleteShelfButton.disabled = true;
    try {
      const result = await apiJson(`/api/shelves/${state.editingShelfId}`, {
        method: "DELETE",
      });
      state.shelves = result.shelves;
      if (state.view === `shelf:${state.editingShelfId}`) {
        state.view = "all";
      }
      closeShelfDialog();
      renderLibrary();
      showToast("书架已删除");
    } catch (error) {
      setShelfError(error.message);
    } finally {
      ui.deleteShelfButton.disabled = false;
    }
  }

  function syncSettingsFields() {
    ui.settingMode.value = state.reader?.mode || state.settings.mode;
    ui.settingDirection.value = state.reader?.direction || state.settings.direction;
    ui.settingFit.value = state.reader?.fit || state.settings.fit;
    ui.settingTheme.value = state.reader?.theme || state.settings.theme;
    ui.settingAutoRefresh.checked = Boolean(state.settings.autoRefresh);
  }

  function openSettings() {
    syncSettingsFields();
    if (state.reader) {
      clearReaderControlsTimer();
    }
    if (typeof ui.settingsDialog.showModal === "function") {
      ui.settingsDialog.showModal();
    } else {
      ui.settingsDialog.setAttribute("open", "");
    }
  }

  function changeSettings() {
    state.settings.mode = ui.settingMode.value;
    state.settings.direction = ui.settingDirection.value;
    state.settings.fit = ui.settingFit.value;
    state.settings.theme = ui.settingTheme.value;
    saveSettings();

    if (state.reader) {
      const modeChanged = state.reader.mode !== state.settings.mode;
      const fitChanged = state.reader.fit !== state.settings.fit;
      state.reader.mode = state.settings.mode;
      if (state.reader.mode === "double") {
        state.reader.page -= state.reader.page % 2;
      }
      state.reader.direction = state.settings.direction;
      state.reader.fit = state.settings.fit;
      state.reader.theme = state.settings.theme;
      if (fitChanged) {
        state.reader.zoom = 1;
        applyReaderZoom();
      }
      ui.readerShell.classList.remove("theme-ink", "theme-paper", "theme-sepia");
      ui.readerShell.classList.add(`theme-${state.reader.theme}`);
      if (modeChanged) {
        renderReader();
      } else {
        applyReaderClasses();
        updateReaderLayout({
          preserveContinuousPage: true,
          resetPagedScroll: fitChanged,
        });
        updateReaderChrome();
      }
      replaceReaderHash();
    }
  }

  function routeFromLocation() {
    const seriesMatch = location.hash.match(/^#\/series\/([a-f0-9]{24})$/);
    if (seriesMatch) {
      if (state.reader) {
        closeReader({ updateHistory: false });
      }
      const series = state.comics.find((item) => item.id === seriesMatch[1]);
      if (series) {
        showSeriesPage(series);
      } else {
        state.view = "all";
        hideSeriesPage();
      }
      return;
    }

    const match = location.hash.match(/^#\/read\/([a-f0-9]{24})(?:\/(\d+))?$/);
    if (!match) {
      if (state.reader) {
        closeReader({ updateHistory: false });
      }
      if (state.seriesViewId) {
        hideSeriesPage();
      }
      return;
    }

    const comicId = match[1];
    const page = match[2] ? Math.max(0, Number(match[2]) - 1) : null;
    if (state.reader?.id === comicId) {
      if (page !== null && page !== state.reader.page) {
        goToPage(page, { updateHistory: false });
      }
      return;
    }
    openComic(comicId, page, true);
  }

  function adminGroupName(groupId) {
    return state.adminGroups.find((group) => group.id === groupId)?.name || "";
  }

  function renderAdminGroups() {
    ui.groupAdminList.replaceChildren();
    if (state.adminGroups.length === 0) {
      ui.groupAdminList.append(
        makeElement("p", "user-admin-empty", "还没有用户组。"),
      );
      return;
    }
    for (const group of state.adminGroups) {
      const row = makeElement("article", "user-admin-row");
      const avatar = makeElement(
        "span",
        "user-admin-avatar group-avatar",
        group.name.charAt(0) || "组",
      );
      const copy = makeElement("div", "user-admin-row-copy");
      copy.append(
        makeElement("strong", "", group.name),
        makeElement(
          "small",
          "",
          group.allAccess
            ? "可访问全部漫画"
            : `可访问 ${group.seriesIds.length} 部漫画`,
        ),
      );
      if (group.description) {
        copy.append(makeElement("p", "", group.description));
      }
      const badges = makeElement("div", "user-admin-badges");
      if (group.system) {
        badges.append(makeElement("span", "admin-pill", "系统"));
      }
      const members = state.adminUsers.filter((user) =>
        user.groupIds.includes(group.id),
      ).length;
      badges.append(makeElement("span", "admin-pill", `${members} 人`));
      const edit = makeElement("button", "secondary-button compact-button", "编辑");
      edit.type = "button";
      edit.addEventListener("click", () => openGroupEditor(group.id));
      row.append(avatar, copy, badges, edit);
      ui.groupAdminList.append(row);
    }
  }

  function renderAdminUsers() {
    ui.userAdminList.replaceChildren();
    if (state.adminUsers.length === 0) {
      ui.userAdminList.append(
        makeElement("p", "user-admin-empty", "还没有用户。"),
      );
      return;
    }
    for (const user of state.adminUsers) {
      const row = makeElement("article", "user-admin-row");
      const avatar = makeElement(
        "span",
        "user-admin-avatar",
        (user.displayName || user.username).charAt(0).toUpperCase(),
      );
      const copy = makeElement("div", "user-admin-row-copy");
      copy.append(
        makeElement("strong", "", user.displayName || user.username),
        makeElement("small", "", `@${user.username}`),
      );
      const groups = user.groupIds.map(adminGroupName).filter(Boolean);
      if (groups.length) {
        copy.append(makeElement("p", "", groups.join(" · ")));
      }
      const badges = makeElement("div", "user-admin-badges");
      if (user.isAdmin) {
        badges.append(makeElement("span", "admin-pill is-admin", "管理员"));
      }
      if (user.id === state.auth.user?.id) {
        badges.append(makeElement("span", "admin-pill", "当前账号"));
      }
      const edit = makeElement("button", "secondary-button compact-button", "编辑");
      edit.type = "button";
      edit.addEventListener("click", () => openUserEditor(user.id));
      row.append(avatar, copy, badges, edit);
      ui.userAdminList.append(row);
    }
  }

  function setGroupEditorError(message = "") {
    ui.groupEditorError.textContent = message;
    ui.groupEditorError.hidden = !message;
  }

  function updateGroupAllAccessState() {
    const allAccess = ui.groupEditAllAccess.checked;
    ui.groupSeriesEditor.classList.toggle("is-disabled", allAccess);
    for (const checkbox of ui.groupSeriesList.querySelectorAll("input")) {
      checkbox.disabled = allAccess || ui.groupEditAllAccess.disabled;
    }
  }

  function openGroupEditor(groupId = null) {
    const group = groupId
      ? state.adminGroups.find((item) => item.id === groupId)
      : null;
    state.editingGroupId = group?.id || null;
    ui.groupEditorTitle.textContent = group ? "编辑用户组" : "新建用户组";
    ui.groupEditName.value = group?.name || "";
    ui.groupEditDescription.value = group?.description || "";
    ui.groupEditAllAccess.checked = group?.allAccess ?? false;
    ui.groupEditAllAccess.disabled = Boolean(group?.system);
    ui.groupSeriesList.replaceChildren();
    for (const series of state.comics) {
      const label = makeElement("label", "group-series-option");
      const checkbox = document.createElement("input");
      checkbox.type = "checkbox";
      checkbox.value = series.id;
      checkbox.checked = Boolean(group?.seriesIds?.includes(series.id));
      label.append(
        checkbox,
        makeElement("span", "group-series-cover"),
      );
      const cover = document.createElement("img");
      cover.src = coverUrl(series);
      cover.alt = "";
      label.lastElementChild.append(cover);
      label.append(makeElement("span", "group-series-name", series.title));
      ui.groupSeriesList.append(label);
    }
    ui.deleteGroupButton.hidden = !group || Boolean(group.system);
    setGroupEditorError();
    updateGroupAllAccessState();
    ui.groupEditorDialog.showModal();
    requestAnimationFrame(() => ui.groupEditName.focus());
  }

  function closeGroupEditor() {
    if (ui.groupEditorDialog.open) {
      ui.groupEditorDialog.close();
    }
    state.editingGroupId = null;
  }

  async function saveGroupEditor(event) {
    event.preventDefault();
    setGroupEditorError();
    ui.saveGroupButton.disabled = true;
    const seriesIds = [
      ...ui.groupSeriesList.querySelectorAll('input[type="checkbox"]:checked'),
    ].map((checkbox) => checkbox.value);
    const payload = {
      name: ui.groupEditName.value.trim(),
      description: ui.groupEditDescription.value.trim(),
      allAccess: ui.groupEditAllAccess.checked,
      seriesIds,
    };
    try {
      const path = state.editingGroupId
        ? `/api/groups/${state.editingGroupId}`
        : "/api/groups";
      const result = await apiJson(path, {
        method: state.editingGroupId ? "PUT" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      state.adminGroups = result.groups;
      closeGroupEditor();
      renderAdminGroups();
      setAuthUser(state.auth.user);
      showToast("用户组已保存");
    } catch (error) {
      setGroupEditorError(error.message);
    } finally {
      ui.saveGroupButton.disabled = false;
    }
  }

  async function deleteCurrentGroup() {
    if (!state.editingGroupId) {
      return;
    }
    const group = state.adminGroups.find((item) => item.id === state.editingGroupId);
    if (!window.confirm(`确定删除用户组“${group?.name || ""}”吗？`)) {
      return;
    }
    try {
      const result = await apiJson(`/api/groups/${state.editingGroupId}`, {
        method: "DELETE",
      });
      state.adminGroups = result.groups;
      state.adminUsers = result.users || state.adminUsers;
      closeGroupEditor();
      renderAdminGroups();
      renderAdminUsers();
      setAuthUser(state.auth.user);
      showToast("用户组已删除");
    } catch (error) {
      setGroupEditorError(error.message);
    }
  }

  function setUserEditorError(message = "") {
    ui.userEditorError.textContent = message;
    ui.userEditorError.hidden = !message;
  }

  function openUserEditor(userId = null) {
    const user = userId
      ? state.adminUsers.find((item) => item.id === userId)
      : null;
    state.editingUserId = user?.id || null;
    ui.userEditorTitle.textContent = user ? "编辑用户" : "新建用户";
    ui.userEditUsername.value = user?.username || "";
    ui.userEditUsername.disabled = Boolean(user);
    ui.userEditDisplayName.value = user?.displayName || "";
    ui.userEditPassword.value = "";
    ui.userEditPassword.required = !user;
    ui.userEditPasswordLabel.textContent = user ? "新密码" : "初始密码";
    ui.userEditPasswordHint.textContent = user
      ? "留空表示不修改密码；如需修改至少输入 8 个字符。"
      : "至少 8 个字符。";
    ui.userEditIsAdmin.checked = Boolean(user?.isAdmin);
    ui.userGroupList.replaceChildren();
    for (const group of state.adminGroups) {
      const label = makeElement("label", "group-check-option");
      const checkbox = document.createElement("input");
      checkbox.type = "checkbox";
      checkbox.value = group.id;
      checkbox.checked = Boolean(user?.groupIds?.includes(group.id));
      label.append(
        checkbox,
        makeElement("span", "", group.name),
        makeElement(
          "small",
          "",
          group.allAccess ? "全部漫画" : `${group.seriesIds.length} 部漫画`,
        ),
      );
      ui.userGroupList.append(label);
    }
    ui.deleteUserButton.hidden = !user || user.id === state.auth.user?.id;
    setUserEditorError();
    ui.userEditorDialog.showModal();
    requestAnimationFrame(() =>
      (user ? ui.userEditDisplayName : ui.userEditUsername).focus(),
    );
  }

  function closeUserEditor() {
    if (ui.userEditorDialog.open) {
      ui.userEditorDialog.close();
    }
    state.editingUserId = null;
  }

  async function saveUserEditor(event) {
    event.preventDefault();
    setUserEditorError();
    ui.saveUserButton.disabled = true;
    const groupIds = [
      ...ui.userGroupList.querySelectorAll('input[type="checkbox"]:checked'),
    ].map((checkbox) => checkbox.value);
    const payload = {
      displayName: ui.userEditDisplayName.value.trim(),
      isAdmin: ui.userEditIsAdmin.checked,
      groupIds,
    };
    if (!state.editingUserId) {
      payload.username = ui.userEditUsername.value.trim();
    }
    if (ui.userEditPassword.value) {
      payload.password = ui.userEditPassword.value;
    }
    try {
      const path = state.editingUserId
        ? `/api/users/${state.editingUserId}`
        : "/api/users";
      const result = await apiJson(path, {
        method: state.editingUserId ? "PUT" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      state.adminUsers = result.users;
      const editedSelf = state.editingUserId === state.auth.user?.id;
      closeUserEditor();
      renderAdminUsers();
      renderAdminGroups();
      if (editedSelf) {
        setAuthUser({
          ...result.user,
          clientId: `inkshelf-${result.user.id}`,
        });
      }
      showToast("用户已保存");
    } catch (error) {
      setUserEditorError(error.message);
    } finally {
      ui.saveUserButton.disabled = false;
    }
  }

  async function deleteCurrentUser() {
    if (!state.editingUserId) {
      return;
    }
    const user = state.adminUsers.find((item) => item.id === state.editingUserId);
    if (!window.confirm(`确定删除用户“${user?.username || ""}”吗？`)) {
      return;
    }
    try {
      const result = await apiJson(`/api/users/${state.editingUserId}`, {
        method: "DELETE",
      });
      state.adminUsers = result.users;
      closeUserEditor();
      renderAdminUsers();
      renderAdminGroups();
      showToast("用户已删除");
    } catch (error) {
      setUserEditorError(error.message);
    }
  }

  async function openUserAdminDialog() {
    if (!isAdminUser() || state.auth.mode !== "accounts") {
      showToast(
        state.auth.mode === "basic"
          ? "当前使用 APP_PASSWORD 兼容模式，移除该变量后可使用用户组系统"
          : "只有管理员可以管理用户与用户组",
        4000,
      );
      return;
    }
    try {
      const [groupsPayload, usersPayload] = await Promise.all([
        apiJson("/api/groups"),
        apiJson("/api/users"),
      ]);
      state.adminGroups = groupsPayload.groups || [];
      state.adminUsers = usersPayload.users || [];
      setAuthUser(state.auth.user);
      renderAdminGroups();
      renderAdminUsers();
      ui.groupsAdminTab.classList.add("is-active");
      ui.usersAdminTab.classList.remove("is-active");
      ui.groupsAdminPanel.hidden = false;
      ui.usersAdminPanel.hidden = true;
      ui.userAdminDialog.showModal();
    } catch (error) {
      showToast(error.message, 4000);
    }
  }

  function bindAuthEvents() {
    ui.authForm.addEventListener("submit", handleAuthSubmit);
    ui.logoutButton.addEventListener("click", logoutCurrentUser);
    ui.currentUserButton.addEventListener("click", openUserAdminDialog);
    ui.closeUserAdminButton.addEventListener("click", () => {
      ui.userAdminDialog.close();
    });
    ui.groupsAdminTab.addEventListener("click", () => {
      ui.groupsAdminTab.classList.add("is-active");
      ui.usersAdminTab.classList.remove("is-active");
      ui.groupsAdminPanel.hidden = false;
      ui.usersAdminPanel.hidden = true;
    });
    ui.usersAdminTab.addEventListener("click", () => {
      ui.usersAdminTab.classList.add("is-active");
      ui.groupsAdminTab.classList.remove("is-active");
      ui.usersAdminPanel.hidden = false;
      ui.groupsAdminPanel.hidden = true;
    });
    ui.newGroupButton.addEventListener("click", () => openGroupEditor());
    ui.newUserButton.addEventListener("click", () => openUserEditor());
    ui.groupEditorForm.addEventListener("submit", saveGroupEditor);
    ui.closeGroupEditorButton.addEventListener("click", closeGroupEditor);
    ui.cancelGroupEditorButton.addEventListener("click", closeGroupEditor);
    ui.deleteGroupButton.addEventListener("click", deleteCurrentGroup);
    ui.groupEditAllAccess.addEventListener("change", updateGroupAllAccessState);
    ui.userEditorForm.addEventListener("submit", saveUserEditor);
    ui.closeUserEditorButton.addEventListener("click", closeUserEditor);
    ui.cancelUserEditorButton.addEventListener("click", closeUserEditor);
    ui.deleteUserButton.addEventListener("click", deleteCurrentUser);
  }

  function bindEvents() {
    document.querySelectorAll(".nav-item").forEach((button) => {
      button.addEventListener("click", () => {
        selectView(button.dataset.view || "all");
      });
    });
    ui.sidebarToggleButton.addEventListener("click", () => toggleSidebar());
    ui.sidebarScrim.addEventListener("click", () => toggleSidebar(false));
    ui.headerBackButton.addEventListener("click", () => {
      if (history.state?.seriesView) {
        history.back();
      } else {
        location.hash = "#/";
      }
    });

    let searchDebounceTimer = null;
    ui.searchInput.addEventListener("input", () => {
      state.query = ui.searchInput.value;
      clearTimeout(searchDebounceTimer);
      searchDebounceTimer = setTimeout(() => {
        renderLibrary();
      }, 120);
    });

    ui.sortSelect.addEventListener("change", () => {
      state.sort = ui.sortSelect.value;
      writeStorage(SORT_KEY, state.sort);
      renderLibrary();
    });
    ui.typeFilter.addEventListener("change", () => {
      state.typeFilter = ui.typeFilter.value;
      renderLibrary();
    });
    ui.ratingFilter.addEventListener("change", () => {
      state.ratingFilter = ui.ratingFilter.value;
      renderLibrary();
    });

    ui.refreshButton.addEventListener("click", quickRefreshLibrary);
    ui.rescanButton.addEventListener("click", rescanLibrary);
    ui.emptyScanButton.addEventListener("click", rescanLibrary);
    ui.clearHistoryButton.addEventListener("click", clearHistory);
    ui.newShelfButton.addEventListener("click", () => openShelfDialog());
    ui.shelfManageButton.addEventListener("click", () => {
      if (state.view.startsWith("shelf:")) {
        openShelfDialog(state.view.slice(6));
      }
    });
    ui.settingsButton.addEventListener("click", openSettings);
    ui.checkUpdateButton.addEventListener("click", checkForUpdates);
    ui.applyUpdateButton?.addEventListener("click", applyUpdate);
    ui.readerSettingsButton.addEventListener("click", () => {
      ui.readerControlsPopover.hidden = true;
      openSettings();
    });
    ui.metadataEditButton.addEventListener("click", () => {
      if (state.reader) {
        ui.readerControlsPopover.hidden = true;
        openMetadataEditor(state.reader.seriesId);
      }
    });
    ui.readerMoreButton.addEventListener("click", () => {
      const willOpen = ui.readerControlsPopover.hidden;
      ui.readerControlsPopover.hidden = !willOpen;
      showReaderControls();
      if (willOpen) {
        clearReaderControlsTimer();
      }
    });
    ui.readerDownloadButton.addEventListener("click", () => {
      ui.readerControlsPopover.hidden = true;
      showToast("正在准备下载…", 1800);
    });
    ui.seriesDownloadButton.addEventListener("click", () => {
      showToast("正在准备下载…", 1800);
    });
    ui.seriesFavoriteButton.addEventListener("click", () => {
      if (state.seriesViewId) {
        toggleFavorite(state.seriesViewId);
      }
    });
    ui.seriesChaptersTab.addEventListener("click", () => {
      ui.seriesChaptersTab.classList.add("is-active");
      ui.seriesChapterList.scrollIntoView({
        behavior: "smooth",
        block: "start",
      });
    });
    const openCoverLightbox = () => {
      if (!ui.seriesCoverImage.src) {
        return;
      }
      ui.coverLightboxImage.src = ui.seriesCoverImage.src;
      ui.coverLightbox.showModal();
    };
    ui.seriesCoverImage.addEventListener("click", openCoverLightbox);
    ui.seriesCoverImage.addEventListener("keydown", (event) => {
      if (event.key === "Enter" || event.key === " ") {
        event.preventDefault();
        openCoverLightbox();
      }
    });
    ui.closeCoverLightboxButton.addEventListener("click", () => {
      ui.coverLightbox.close();
    });
    ui.coverLightbox.addEventListener("click", (event) => {
      if (event.target === ui.coverLightbox) {
        ui.coverLightbox.close();
      }
    });
    ui.continueSeriesButton.addEventListener("click", () => {
      const chapterId = ui.continueSeriesButton.dataset.chapterId;
      if (chapterId) {
        openComic(chapterId, Number(ui.continueSeriesButton.dataset.page || 0));
      }
    });
    ui.editSeriesButton.addEventListener("click", () => {
      if (state.seriesViewId) {
        openMetadataEditor(state.seriesViewId);
      }
    });
    ui.seriesPageEditButton.addEventListener("click", () => {
      if (state.seriesViewId) {
        openMetadataEditor(state.seriesViewId);
      }
    });
    ui.seriesChapterSort.addEventListener("change", () => {
      state.chapterSort = ui.seriesChapterSort.value;
      writeStorage(CHAPTER_SORT_KEY, state.chapterSort);
      const series = state.comics.find(
        (item) => item.id === state.seriesViewId,
      );
      if (series) {
        showSeriesPage(series);
      }
    });
    ui.closeReaderButton.addEventListener("click", () => closeReader());
    ui.favoriteButton.addEventListener("click", () => {
      if (state.reader) {
        toggleFavorite(state.reader.seriesId);
      }
    });
    ui.modeButton.addEventListener("click", cycleMode);
    ui.readerModeSelect.addEventListener("change", () => {
      setReaderMode(ui.readerModeSelect.value);
    });
    ui.directionButton.addEventListener("click", cycleDirection);
    ui.fitButton.addEventListener("click", cycleFit);
    ui.readerFitSelect.addEventListener("change", () => {
      setReaderFit(ui.readerFitSelect.value);
    });
    ui.pageTrayButton.addEventListener("click", () => {
      ui.readerControlsPopover.hidden = true;
      togglePageTray();
    });
    ui.closePageTrayButton.addEventListener("click", () => togglePageTray(false));
    ui.fullscreenButton.addEventListener("click", toggleFullscreen);
    ui.previousButton.addEventListener("click", () => navigatePages(-1));
    ui.nextButton.addEventListener("click", () => navigatePages(1));
    ui.previousChapterButton.addEventListener("click", () => switchChapter(-1));
    ui.nextChapterButton.addEventListener("click", () => switchChapter(1));
    ui.zoomOutButton.addEventListener("click", () => {
      if (state.reader) {
        setReaderZoom(state.reader.zoom - 0.25);
      }
    });
    ui.zoomInButton.addEventListener("click", () => {
      if (state.reader) {
        setReaderZoom(state.reader.zoom + 0.25);
      }
    });
    ui.zoomLabel.addEventListener("click", () => setReaderZoom(1));
    ui.readerPageIndicator.addEventListener("click", () => {
      if (!state.reader) {
        return;
      }
      showReaderControls();
      ui.readerPageJumpForm.hidden = false;
      ui.readerPageJumpInput.value = String(state.reader.page + 1);
      requestAnimationFrame(() => {
        ui.readerPageJumpInput.focus();
        ui.readerPageJumpInput.select();
      });
    });
    ui.readerPageJumpForm.addEventListener("submit", (event) => {
      event.preventDefault();
      if (!state.reader) {
        return;
      }
      const page = Math.max(
        1,
        Math.min(
          state.reader.pages.length,
          Number(ui.readerPageJumpInput.value) || 1,
        ),
      );
      ui.readerPageJumpForm.hidden = true;
      goToPage(page - 1);
    });
    ui.readerNextChapterPrompt.addEventListener("click", () => switchChapter(1));
    ui.pageCanvas.addEventListener("dblclick", (event) => {
      if (event.target instanceof HTMLImageElement && state.reader) {
        setReaderZoom(state.reader.zoom === 1 ? 1.75 : 1, {
          clientX: event.clientX,
          clientY: event.clientY,
        });
      }
    });
    ui.readerShell.addEventListener("mousemove", handleReaderPointerMove, {
      passive: true,
    });
    ui.readerShell.addEventListener(
      "pointerdown",
      (event) => {
        if (
          !ui.readerControlsPopover.hidden &&
          !event.target.closest?.(
            ".reader-controls-popover, #readerMoreButton",
          )
        ) {
          ui.readerControlsPopover.hidden = true;
        }
        showReaderControls();
      },
      { passive: true },
    );
    ui.readerShell.addEventListener("touchstart", showReaderControls, {
      passive: true,
    });
    window.addEventListener("resize", () => {
      if (state.reader && !ui.readerShell.hidden) {
        scheduleReaderLayout({ preserveContinuousPage: true });
      }
    });
    ui.readerHeader.addEventListener("mouseenter", clearReaderControlsTimer);
    ui.readerFooter.addEventListener("mouseenter", clearReaderControlsTimer);
    ui.readerHeader.addEventListener("mouseleave", showReaderControls);
    ui.readerFooter.addEventListener("mouseleave", showReaderControls);

    const forwardHotzoneWheel = (event) => {
      if (!state.reader || event.ctrlKey) {
        return;
      }
      ui.pageCanvas.scrollBy({
        left: event.deltaX,
        top: event.deltaY,
        behavior: "auto",
      });
    };
    ui.previousZone.addEventListener("wheel", forwardHotzoneWheel, {
      passive: true,
    });
    ui.nextZone.addEventListener("wheel", forwardHotzoneWheel, {
      passive: true,
    });
    ui.previousZone.addEventListener("click", () => {
      if (state.reader) {
        navigatePages(state.reader.direction === "rtl" ? 1 : -1);
      }
    });
    ui.nextZone.addEventListener("click", () => {
      if (state.reader) {
        navigatePages(state.reader.direction === "rtl" ? -1 : 1);
      }
    });

    ui.pageRange.addEventListener("change", () => {
      goToPage(Number(ui.pageRange.value));
    });
    ui.pageRange.addEventListener("input", () => {
      if (!state.reader) {
        return;
      }
      const value = Number(ui.pageRange.value);
      const percent = Math.min(
        100,
        Math.round(((value + 1) / state.reader.pages.length) * 100),
      );
      ui.pageCounter.textContent = `${formatNumber(value + 1)} / ${formatNumber(
        state.reader.pages.length,
      )}`;
      syncRangeProgress(value, state.reader.pages.length);
      ui.progressRead.textContent = `已读 ${percent}%`;
    });

    const syncHeaderScrollState = () => {
      ui.siteHeader.classList.toggle("is-scrolled", window.scrollY > 12);
    };
    window.addEventListener("scroll", syncHeaderScrollState, { passive: true });
    syncHeaderScrollState();
    const updatePageHover = (event) => {
      if (!state.reader) {
        return;
      }
      const rect = ui.pageRange.getBoundingClientRect();
      const fraction = Math.min(
        1,
        Math.max(0, (event.clientX - rect.left) / rect.width),
      );
      const page = Math.round(
        fraction * Math.max(0, state.reader.pages.length - 1),
      );
      ui.pageHoverBubble.textContent = `第 ${formatNumber(page + 1)} 页`;
      const wrapRect = ui.pageHoverBubble.parentElement.getBoundingClientRect();
      ui.pageHoverBubble.style.left = `${event.clientX - wrapRect.left}px`;
      ui.pageHoverBubble.hidden = false;
    };
    ui.pageRange.addEventListener("pointermove", updatePageHover);
    ui.pageRange.addEventListener("pointerleave", () => {
      ui.pageHoverBubble.hidden = true;
    });

    for (const control of [
      ui.settingMode,
      ui.settingDirection,
      ui.settingFit,
      ui.settingTheme,
    ]) {
      control.addEventListener("change", changeSettings);
    }
    ui.settingAppName.addEventListener("change", () => {
      state.appearance.appName = ui.settingAppName.value;
      saveAppearance();
    });
    ui.settingFontFamily.addEventListener("change", () => {
      state.appearance.fontFamily = ui.settingFontFamily.value;
      saveAppearance();
    });
    ui.settingFontSize.addEventListener("input", () => {
      state.appearance.fontSize = Number(ui.settingFontSize.value);
      saveAppearance();
    });
    ui.settingSidebarWidth.addEventListener("input", () => {
      state.appearance.sidebarWidth = Number(ui.settingSidebarWidth.value);
      saveAppearance();
    });
    ui.settingAutoRefresh.addEventListener("change", () => {
      state.settings.autoRefresh = ui.settingAutoRefresh.checked;
      saveSettings();
      startAutoRefresh();
    });

    ui.metadataForm.addEventListener("submit", saveMetadata);
    ui.metadataContentType.addEventListener("change", updateMetadataOriginalWorkField);
    ui.metadataCoverMode.addEventListener("change", updateCoverEditor);
    ui.metadataCoverFile.addEventListener("change", () => {
      readCoverFile(ui.metadataCoverFile.files?.[0]);
    });
    ui.metadataCoverUrl.addEventListener("input", () => {
      if (ui.metadataCoverUrl.value.trim()) {
        ui.metadataCoverPreview.src = ui.metadataCoverUrl.value.trim();
      }
    });
    ui.addMetadataLinkButton.addEventListener("click", () => addMetadataLink(null, true));
    ui.closeMetadataButton.addEventListener("click", closeMetadataEditor);
    ui.cancelMetadataButton.addEventListener("click", closeMetadataEditor);
    ui.resetMetadataButton.addEventListener("click", resetMetadata);

    ui.metadataDialog.addEventListener("click", (event) => {
      if (event.target !== ui.metadataDialog) {
        return;
      }
      const rect = ui.metadataDialog.getBoundingClientRect();
      const outside =
        event.clientX < rect.left ||
        event.clientX > rect.right ||
        event.clientY < rect.top ||
        event.clientY > rect.bottom;
      if (outside) {
        closeMetadataEditor();
      }
    });
    ui.metadataDialog.addEventListener("close", () => {
      state.metadataComicId = null;
    });

    ui.shelfForm.addEventListener("submit", saveShelf);
    ui.closeShelfDialogButton.addEventListener("click", closeShelfDialog);
    ui.cancelShelfButton.addEventListener("click", closeShelfDialog);
    ui.deleteShelfButton.addEventListener("click", deleteShelf);
    ui.shelfDialog.addEventListener("click", (event) => {
      if (event.target !== ui.shelfDialog) {
        return;
      }
      const rect = ui.shelfDialog.getBoundingClientRect();
      const outside =
        event.clientX < rect.left ||
        event.clientX > rect.right ||
        event.clientY < rect.top ||
        event.clientY > rect.bottom;
      if (outside) {
        closeShelfDialog();
      }
    });
    ui.shelfDialog.addEventListener("close", () => {
      state.editingShelfId = null;
    });

    ui.closeChapterDialogButton.addEventListener("click", () => {
      ui.chapterDialog.close();
    });
    ui.chapterDialog.addEventListener("click", (event) => {
      if (event.target !== ui.chapterDialog) {
        return;
      }
      const rect = ui.chapterDialog.getBoundingClientRect();
      const outside =
        event.clientX < rect.left ||
        event.clientX > rect.right ||
        event.clientY < rect.top ||
        event.clientY > rect.bottom;
      if (outside) {
        ui.chapterDialog.close();
      }
    });
    ui.chapterEditForm.addEventListener("submit", saveChapterEditor);
    ui.closeChapterEditButton.addEventListener("click", closeChapterEditor);
    ui.cancelChapterEditButton.addEventListener("click", closeChapterEditor);
    ui.resetChapterButton.addEventListener("click", resetChapterEditor);
    ui.chapterEditDialog.addEventListener("click", (event) => {
      if (event.target !== ui.chapterEditDialog) {
        return;
      }
      const rect = ui.chapterEditDialog.getBoundingClientRect();
      const outside =
        event.clientX < rect.left ||
        event.clientX > rect.right ||
        event.clientY < rect.top ||
        event.clientY > rect.bottom;
      if (outside) {
        closeChapterEditor();
      }
    });
    ui.chapterEditDialog.addEventListener("close", () => {
      state.editingChapter = null;
    });

    ui.settingsDialog.addEventListener("click", (event) => {
      if (event.target !== ui.settingsDialog) {
        return;
      }
      const rect = ui.settingsDialog.getBoundingClientRect();
      const outside =
        event.clientX < rect.left ||
        event.clientX > rect.right ||
        event.clientY < rect.top ||
        event.clientY > rect.bottom;
      if (outside) {
        ui.settingsDialog.close();
      }
    });
    ui.settingsDialog.addEventListener("close", () => {
      if (state.reader) {
        showReaderControls();
      }
    });

    document.addEventListener("keydown", handleKeydown);
    document.addEventListener("visibilitychange", () => {
      if (document.visibilityState === "hidden" && state.reader) {
        flushProgress(true);
      } else if (
        document.visibilityState === "visible" &&
        state.settings.autoRefresh
      ) {
        loadLibrary({ showSkeleton: false, silent: true });
      }
    });
    window.addEventListener("beforeunload", () => {
      if (state.reader) {
        flushProgress(true);
      }
    });
    window.addEventListener("popstate", routeFromLocation);
    window.addEventListener("hashchange", routeFromLocation);

    ui.readerStage.addEventListener(
      "touchstart",
      (event) => {
        if (
          !state.reader ||
          state.reader.mode === "vertical" ||
          state.reader.mode === "horizontal" ||
          event.touches.length !== 1
        ) {
          state.reader.touchStart = null;
          return;
        }
        state.reader.touchStart = {
          x: event.touches[0].clientX,
          y: event.touches[0].clientY,
          at: Date.now(),
        };
      },
      { passive: true },
    );

    ui.readerStage.addEventListener(
      "touchend",
      (event) => {
        const start = state.reader?.touchStart;
        state.reader && (state.reader.touchStart = null);
        if (!start || !state.reader || !event.changedTouches.length) {
          return;
        }
        const touch = event.changedTouches[0];
        const dx = touch.clientX - start.x;
        const dy = touch.clientY - start.y;
        const elapsed = Date.now() - start.at;
        if (elapsed < 600 && Math.abs(dx) > 52 && Math.abs(dx) > Math.abs(dy) * 1.2) {
          navigatePages(dx < 0 ? 1 : -1);
        }
      },
      { passive: true },
    );
  }

  function handleKeydown(event) {
    const target = event.target;
    const isFormControl =
      target instanceof HTMLInputElement ||
      target instanceof HTMLSelectElement ||
      target instanceof HTMLTextAreaElement;

    if (
      event.key === "/" &&
      !isFormControl &&
      !state.reader &&
      !ui.settingsDialog.open &&
      !ui.metadataDialog.open &&
      !ui.shelfDialog.open &&
      !ui.chapterDialog.open &&
      !ui.chapterEditDialog.open &&
      !ui.coverLightbox.open
    ) {
      event.preventDefault();
      ui.searchInput.focus();
      return;
    }

    if (
      event.key === "Escape" &&
      ui.sidebar.classList.contains("is-open")
    ) {
      toggleSidebar(false);
      return;
    }

    if (!state.reader) {
      return;
    }

    showReaderControls();

    if (
      ui.settingsDialog.open ||
      ui.metadataDialog.open ||
      ui.shelfDialog.open ||
      ui.chapterDialog.open ||
      ui.chapterEditDialog.open ||
      ui.coverLightbox.open
    ) {
      return;
    }

    if (event.key === "Escape") {
      if (!ui.readerControlsPopover.hidden) {
        ui.readerControlsPopover.hidden = true;
        return;
      }
      if (!ui.readerPageJumpForm.hidden) {
        ui.readerPageJumpForm.hidden = true;
        return;
      }
      if (!ui.pageTray.hidden) {
        togglePageTray(false);
      } else {
        closeReader();
      }
      return;
    }

    if (isFormControl && target !== ui.pageRange) {
      return;
    }

    const isRtl = state.reader.direction === "rtl";
    const nextKey = isRtl ? "ArrowLeft" : "ArrowRight";
    const previousKey = isRtl ? "ArrowRight" : "ArrowLeft";

    if (
      event.key === nextKey ||
      event.key === "ArrowDown" ||
      (event.code === "Space" && !event.shiftKey)
    ) {
      event.preventDefault();
      navigatePages(1);
    } else if (
      event.key === previousKey ||
      event.key === "ArrowUp" ||
      (event.code === "Space" && event.shiftKey)
    ) {
      event.preventDefault();
      navigatePages(-1);
    } else if (event.key === "Home") {
      event.preventDefault();
      goToPage(0);
    } else if (event.key === "End") {
      event.preventDefault();
      goToPage(state.reader.pages.length - 1);
    } else if (event.key.toLowerCase() === "f") {
      event.preventDefault();
      toggleFullscreen();
    } else if (event.key.toLowerCase() === "t") {
      event.preventDefault();
      togglePageTray();
    } else if (event.key.toLowerCase() === "m") {
      event.preventDefault();
      cycleMode();
    }
  }

  async function startApplication() {
    if (state.appStarted) {
      return;
    }
    state.appStarted = true;
    startAutoRefresh();
    if (!["name", "author", "alpha", "numeric", "chinese", "updated"].includes(state.sort)) {
      state.sort = "alpha";
    }
    if (!["order", "reverse", "title", "numeric"].includes(state.chapterSort)) {
      state.chapterSort = "order";
    }
    ui.sortSelect.value = state.sort;
    bindEvents();
    renderSkeletons();
    await loadAppVersion();
    await loadLibrary();
    routeFromLocation();
  }

  async function init() {
    applyAppearance();
    bindAuthEvents();
    try {
      if (await initializeAuth()) {
        await startApplication();
      }
    } catch (error) {
      showAuthGate({
        mode: "accounts",
        setupRequired: false,
      });
      ui.authError.textContent = `无法连接服务：${error.message}`;
      ui.authError.hidden = false;
    }
  }

  init();
})();
