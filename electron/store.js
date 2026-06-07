const fs = require("node:fs");
const path = require("node:path");

const DEFAULT_STATE = {
  config: {
    deposit: 200000,
    riskPercent: 1,
    riskSum: 2000,
  },
  trades: [],
  tickerCatalog: {
    tickers: [],
    updatedAt: null,
    failedAt: null,
    source: "empty",
  },
  recentTickers: [],
  futuresSpecs: {
    MMZ5: {
      secid: "MMZ5",
      minstep: 0.05,
      stepprice: 0.5,
      updatedAt: "2025-12-02T16:34:24.385803",
    },
    GDH6: {
      secid: "GDH6",
      minstep: 0.1,
      stepprice: 7.74648,
      updatedAt: "2026-02-12T08:08:41.206858",
    },
  },
};

function createStore(filePath) {
  function ensureDir() {
    fs.mkdirSync(path.dirname(filePath), { recursive: true });
  }

  function read() {
    ensureDir();

    if (!fs.existsSync(filePath)) {
      write(DEFAULT_STATE);
      return structuredClone(DEFAULT_STATE);
    }

    try {
      const parsed = JSON.parse(fs.readFileSync(filePath, "utf8"));
      return {
        ...structuredClone(DEFAULT_STATE),
        ...parsed,
        config: {
          ...DEFAULT_STATE.config,
          ...(parsed.config || {}),
        },
        trades: Array.isArray(parsed.trades) ? parsed.trades : [],
        tickerCatalog: {
          ...DEFAULT_STATE.tickerCatalog,
          ...(parsed.tickerCatalog && typeof parsed.tickerCatalog === "object" ? parsed.tickerCatalog : {}),
          tickers: Array.isArray(parsed.tickerCatalog?.tickers) ? parsed.tickerCatalog.tickers : [],
        },
        recentTickers: Array.isArray(parsed.recentTickers) ? parsed.recentTickers : [],
        futuresSpecs: {
          ...DEFAULT_STATE.futuresSpecs,
          ...(parsed.futuresSpecs && typeof parsed.futuresSpecs === "object" ? parsed.futuresSpecs : {}),
        },
      };
    } catch (error) {
      const backupPath = `${filePath}.${Date.now()}.broken`;
      fs.copyFileSync(filePath, backupPath);
      write(DEFAULT_STATE);
      return structuredClone(DEFAULT_STATE);
    }
  }

  function write(nextState) {
    ensureDir();
    const tmpPath = `${filePath}.tmp`;
    fs.writeFileSync(tmpPath, JSON.stringify(nextState, null, 2), "utf8");
    fs.renameSync(tmpPath, filePath);
  }

  function update(mutator) {
    const current = read();
    const result = mutator(current) || current;
    write(result);
    return result;
  }

  return {
    read,
    write,
    update,
    filePath,
  };
}

module.exports = {
  createStore,
};
