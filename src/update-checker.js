const DEFAULT_UPDATE_URL =
  "https://raw.githubusercontent.com/chengfa2333/inkshelf/main/package.json";
const DEFAULT_UPDATE_TRIGGER_URL = "http://watchtower:8080/v1/update";

function getUpdateTriggerConfig(env = process.env) {
  const triggerUrl = String(
    env.INKSHELF_UPDATE_TRIGGER_URL || DEFAULT_UPDATE_TRIGGER_URL,
  ).trim();
  const token = String(
    env.WATCHTOWER_HTTP_API_TOKEN || env.INKSHELF_UPDATE_TRIGGER_TOKEN || "",
  ).trim();
  return {
    triggerUrl,
    token,
    enabled: Boolean(triggerUrl && token),
  };
}

async function triggerWatchtowerUpdate({
  triggerUrl = getUpdateTriggerConfig().triggerUrl,
  token = getUpdateTriggerConfig().token,
  fetchImpl = globalThis.fetch,
  timeoutMs = 15000,
  now = () => new Date(),
} = {}) {
  if (typeof fetchImpl !== "function") {
    throw new Error("当前 Node.js 环境不支持 fetch");
  }
  if (!token) {
    const error = new Error(
      "尚未启用一键更新通道：请在 compose.yaml 中启用 Watchtower HTTP API（WATCHTOWER_HTTP_API_UPDATE=true 与 WATCHTOWER_HTTP_API_TOKEN）后重启编排",
    );
    error.statusCode = 501;
    throw error;
  }
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const response = await fetchImpl(triggerUrl, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${token}`,
      },
      signal: controller.signal,
    });
    if (!response.ok) {
      const error = new Error(`Watchtower 更新接口返回 HTTP ${response.status}`);
      error.statusCode = 502;
      throw error;
    }
    return {
      triggered: true,
      triggeredAt: now().toISOString(),
    };
  } catch (error) {
    if (error?.name === "AbortError") {
      const timeoutError = new Error("连接 Watchtower 更新接口超时");
      timeoutError.statusCode = 504;
      throw timeoutError;
    }
    if (!error.statusCode) {
      error.statusCode = 502;
    }
    throw error;
  } finally {
    clearTimeout(timeoutId);
  }
}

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

module.exports = {
  checkForUpdates,
  compareVersions,
  getUpdateTriggerConfig,
  parseVersion,
  triggerWatchtowerUpdate,
};
