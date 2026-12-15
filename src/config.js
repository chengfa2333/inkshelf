const path = require("node:path");

function envValue(name, fallback) {
  const value = process.env[name];
  return value === undefined || value === "" ? fallback : value;
}

function loadConfig(overrides = {}) {
  return {
    port: Number(overrides.port ?? envValue("PORT", 14777)),
    comicsDir: path.resolve(
      overrides.comicsDir ?? envValue("COMICS_DIR", path.join(process.cwd(), "comics")),
    ),
    dataDir: path.resolve(
      overrides.dataDir ?? envValue("DATA_DIR", path.join(process.cwd(), "data")),
    ),
    appUser: overrides.appUser ?? envValue("APP_USER", "admin"),
    appPassword: overrides.appPassword ?? envValue("APP_PASSWORD", ""),
    autoScanSeconds: Number(
      overrides.autoScanSeconds ?? envValue("AUTO_SCAN_INTERVAL", 60),
    ),
  };
}

module.exports = { loadConfig };
