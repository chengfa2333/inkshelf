const { createApp } = require("./src/app");
const { loadConfig } = require("./src/config");

const config = loadConfig();
const runtime = createApp(config);
let autoScanTimer = null;

runtime.library
  .scan()
  .then(() => {
    console.log(
      `Library scan complete: ${runtime.library.series.length} series / ${runtime.library.comics.length} chapters in ${config.comicsDir}`,
    );
  })
  .catch((error) => {
    console.error(`Initial library scan failed: ${error.message}`);
  });

runtime.server.listen(config.port, "0.0.0.0", () => {
  console.log(`InkShelf is listening on http://0.0.0.0:${config.port}`);
  console.log(`Comics: ${config.comicsDir}`);
  console.log(`Password protection: ${config.appPassword ? "enabled" : "disabled"}`);
  console.log(
    `Automatic scan: ${
      config.autoScanSeconds > 0 ? `${config.autoScanSeconds}s` : "disabled"
    }`,
  );
});

if (Number.isFinite(config.autoScanSeconds) && config.autoScanSeconds > 0) {
  autoScanTimer = setInterval(() => {
    runtime.library.scan().catch((error) => {
      console.error(`Automatic library scan failed: ${error.message}`);
    });
  }, config.autoScanSeconds * 1000);
  autoScanTimer.unref();
}

function shutdown(signal) {
  console.log(`${signal} received, shutting down`);
  if (autoScanTimer) {
    clearInterval(autoScanTimer);
  }
  runtime.server.close(() => process.exit(0));
  setTimeout(() => process.exit(1), 10_000).unref();
}

process.on("SIGINT", () => shutdown("SIGINT"));
process.on("SIGTERM", () => shutdown("SIGTERM"));
