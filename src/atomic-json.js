const fs = require("node:fs/promises");
const path = require("node:path");

class AtomicJsonWriter {
  constructor(filePath) {
    this.filePath = filePath;
    this.chain = Promise.resolve();
    this.sequence = 0;
  }

  write(data) {
    const snapshot = JSON.stringify(data, null, 2);
    const operation = this.chain.then(async () => {
      await fs.mkdir(path.dirname(this.filePath), { recursive: true });
      this.sequence += 1;
      const temporaryPath = `${this.filePath}.${process.pid}.${this.sequence}.tmp`;
      await fs.writeFile(temporaryPath, snapshot, {
        encoding: "utf8",
        mode: 0o600,
      });
      await fs.rename(temporaryPath, this.filePath);
    });
    this.chain = operation.catch(() => undefined);
    return operation;
  }

  flush() {
    return this.chain;
  }
}

module.exports = { AtomicJsonWriter };
