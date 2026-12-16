const DEFAULT_UPDATE_URL =
  "https://raw.githubusercontent.com/chengfa2333/inkshelf/main/package.json";

function parseVersion(value) {
  const match = String(value || "")
    .trim()
    .match(/^v?(\d+)\.(\d+)\.(\d+)(?:[-+].*)?$/);
  if (!match) {
    throw new Error(`无效版本号：${value}`);
  }
  return [Number(match[1]), Number(match[2]), Number(match[3])];
}

function compareVersions(left, right) {
  const a = parseVersion(left);
  const b = parseVersion(right);
  for (let index = 0; index < 3; index += 1) {
    if (a[index] !== b[index]) {
      return a[index] - b[index];
    }
  }
  return 0;
}

async function checkForUpdates({
  currentVersion,
  updateUrl = process.env.INKSHELF_UPDATE_URL || DEFAULT_UPDATE_URL,
  fetchImpl = globalThis.fetch,
  timeoutMs = 8000,
  now = () => new Date(),
}) {
  if (typeof fetchImpl !== "function") {
    throw new Error("当前 Node.js 环境不支持 fetch");
  }
  parseVersion(currentVersion);
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const response = await fetchImpl(updateUrl, {
      headers: {
        Accept: "application/json",
        "User-Agent": `InkShelf/${currentVersion}`,
      },
      signal: controller.signal,
    });
    if (!response.ok) {
      throw new Error(`更新服务返回 HTTP ${response.status}`);
    }
    const latest = await response.json();
    const latestVersion = String(latest.version || "");
    const comparison = compareVersions(latestVersion, currentVersion);
    return {
      currentVersion,
      latestVersion,
      updateAvailable: comparison > 0,
      checkedAt: now().toISOString(),
      repository: "https://github.com/chengfa2333/inkshelf",
      autoUpdate: "watchtower",
    };
  } catch (error) {
    if (error?.name === "AbortError") {
      throw new Error("检查更新超时");
    }
    throw error;
  } finally {
    clearTimeout(timeoutId);
  }
}

module.exports = { checkForUpdates, compareVersions, parseVersion };
