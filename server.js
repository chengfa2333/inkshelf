const { createApp } = require("./src/app");
const { loadConfig } = require("./src/config");

const config = loadConfig();
const runtime = createApp(config);
let autoScanTimer = null;
let shuttingDown = false;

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

async function shutdown(signal) {
  if (shuttingDown) {
    return;
  }
  shuttingDown = true;
  console.log(`${signal} received, shutting down`);
  if (autoScanTimer) {
    clearInterval(autoScanTimer);
  }
  const serverClosed = new Promise((resolve) => runtime.server.close(resolve));
  setTimeout(() => process.exit(1), 10_000).unref();
  try {
    await Promise.all([serverClosed, runtime.flush()]);
    process.exit(0);
  } catch (error) {
    console.error(`Shutdown flush failed: ${error.message}`);
    process.exit(1);
  }
}

process.on("SIGINT", () => void shutdown("SIGINT"));
process.on("SIGTERM", () => void shutdown("SIGTERM"));
