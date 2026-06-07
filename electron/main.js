const path = require("node:path");
const fs = require("node:fs");
const { app, BrowserWindow, dialog, ipcMain } = require("electron");
const { createStore } = require("./store");
const {
  dataFilePathForDirectory,
  defaultDataFilePath,
  pathsEqual,
  readConfiguredDataFilePath,
  storageMeta,
  writeStorageConfig,
} = require("./storage-path");
const {
  buildConfig,
  calculateStockPosition,
  calculateFuturePosition,
  calculateClosePnl,
  summarizePosition,
} = require("../src/risk");

const MOEX_FUT_URL = "https://iss.moex.com/iss/engines/futures/markets/forts/boards/RFUD/securities/{secid}.json?iss.only=securities&iss.meta=off";
const MOEX_STOCKS_URL = "https://iss.moex.com/iss/engines/stock/markets/shares/boards/TQBR/securities.json?iss.only=securities&iss.meta=off&securities.columns=SECID,SHORTNAME,SECNAME,ISIN,BOARDID";
const MOEX_FUTURES_URL = "https://iss.moex.com/iss/engines/futures/markets/forts/boards/RFUD/securities.json?iss.only=securities&iss.meta=off&securities.columns=SECID,SHORTNAME,SECNAME,BOARDID";
const MOEX_STOCK_PRICE_URL = "https://iss.moex.com/iss/engines/stock/markets/shares/boards/{board}/securities/{secid}.json?iss.only=marketdata&iss.meta=off&marketdata.columns=SECID,LAST,MARKETPRICE2,LCURRENTPRICE,WAPRICE,SYSTIME,UPDATETIME";
const MOEX_FUT_PRICE_URL = "https://iss.moex.com/iss/engines/futures/markets/forts/boards/{board}/securities/{secid}.json?iss.only=marketdata&iss.meta=off&marketdata.columns=SECID,LAST,LCURRENTPRICE,SETTLEPRICE,SYSTIME,UPDATETIME";
const TICKER_CACHE_TTL_MS = 24 * 60 * 60 * 1000;
const TICKER_REFRESH_RETRY_MS = 60 * 60 * 1000;
const RECENT_TICKERS_LIMIT = 12;
const PRICE_FIELDS_BY_TYPE = {
  stock: ["LAST", "LCURRENTPRICE", "MARKETPRICE2", "WAPRICE"],
  future: ["LAST", "LCURRENTPRICE", "SETTLEPRICE"],
};
const MOEX_FETCH_HEADERS = {
  Accept: "application/json",
  "Cache-Control": "no-cache",
  "User-Agent": "TradeRiskManager/0.1",
};

let store;
let tickerRefreshPromise = null;

function userDataPath() {
  return app.getPath("userData");
}

function nowIso() {
  return new Date().toISOString();
}

function makeId(prefix) {
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 9)}`;
}

function delay(ms) {
  return new Promise((resolve) => {
    setTimeout(resolve, ms);
  });
}

function normalizeMoexFetchError(error, label) {
  if (error?.name === "TimeoutError" || error?.name === "AbortError") {
    return new Error(`${label}: MOEX не ответил за отведённое время`);
  }

  if (error?.status) {
    return error;
  }

  return new Error(`${label}: временно не удалось получить данные MOEX`);
}

async function fetchMoexJson(url, options = {}) {
  const timeoutMs = options.timeoutMs || 7000;
  const attempts = options.attempts || 3;
  const label = options.label || "MOEX ISS";
  let lastError = null;

  for (let attempt = 1; attempt <= attempts; attempt += 1) {
    try {
      const response = await fetch(url, {
        headers: MOEX_FETCH_HEADERS,
        signal: AbortSignal.timeout(timeoutMs),
      });

      if (!response.ok) {
        const error = new Error(`${label} HTTP ${response.status}`);
        error.status = response.status;

        if (response.status < 500 || attempt === attempts) {
          throw error;
        }

        lastError = error;
      } else {
        return response.json();
      }
    } catch (error) {
      lastError = error;

      if (attempt === attempts || error?.status < 500) {
        throw normalizeMoexFetchError(error, label);
      }
    }

    await delay(250 * attempt);
  }

  throw normalizeMoexFetchError(lastError, label);
}

function mapTrade(trade) {
  return {
    ...trade,
    ...summarizePosition(trade),
  };
}

function readBundledTickers() {
  const tickersPath = path.join(__dirname, "..", "data", "tickers.json");
  return JSON.parse(fs.readFileSync(tickersPath, "utf8")).map((ticker) => ({
    ...ticker,
    market: "MOEX",
    active: ticker.active !== false,
    source: "bundled",
  }));
}

function tableRows(table) {
  const columns = table.columns || [];
  const rows = table.data || [];
  const colIndex = Object.fromEntries(columns.map((name, index) => [name, index]));
  return rows.map((row) => ({ row, colIndex }));
}

function normalizeTickerSymbol(value) {
  return String(value || "").trim().toUpperCase();
}

function compactTicker(ticker) {
  const symbol = normalizeTickerSymbol(ticker.symbol || ticker.secid);
  return {
    symbol,
    name: String(ticker.name || ticker.shortName || ticker.fullName || symbol).trim(),
    fullName: String(ticker.fullName || ticker.name || "").trim(),
    isin: String(ticker.isin || "").trim(),
    type: ticker.type,
    market: "MOEX",
    board: ticker.board || "",
    active: ticker.active !== false,
    source: ticker.source || "moex",
    updatedAt: ticker.updatedAt || nowIso(),
    inactiveSince: ticker.active === false ? ticker.inactiveSince || nowIso() : undefined,
  };
}

async function fetchMoexTickerList() {
  const [stocksData, futuresData] = await Promise.all([
    fetchMoexJson(MOEX_STOCKS_URL, { timeoutMs: 9000, label: "MOEX ISS stocks" }),
    fetchMoexJson(MOEX_FUTURES_URL, { timeoutMs: 9000, label: "MOEX ISS futures" }),
  ]);

  const updatedAt = nowIso();
  const stocks = tableRows(stocksData.securities || {})
    .map(({ row, colIndex }) => compactTicker({
      symbol: row[colIndex.SECID],
      name: row[colIndex.SHORTNAME],
      fullName: row[colIndex.SECNAME],
      isin: row[colIndex.ISIN],
      type: "stock",
      board: row[colIndex.BOARDID],
      active: true,
      updatedAt,
    }))
    .filter((ticker) => ticker.symbol);

  const futures = tableRows(futuresData.securities || {})
    .map(({ row, colIndex }) => compactTicker({
      symbol: row[colIndex.SECID],
      name: row[colIndex.SHORTNAME],
      fullName: row[colIndex.SECNAME],
      type: "future",
      board: row[colIndex.BOARDID],
      active: true,
      updatedAt,
    }))
    .filter((ticker) => ticker.symbol);

  return [...stocks, ...futures];
}

function mergeTickerCatalog(previousTickers, freshTickers) {
  const freshByKey = new Map();
  freshTickers.forEach((ticker) => {
    freshByKey.set(`${ticker.type}:${ticker.symbol}`, ticker);
  });

  const missingPrevious = previousTickers
    .map(compactTicker)
    .filter((ticker) => ticker.symbol && !freshByKey.has(`${ticker.type}:${ticker.symbol}`))
    .map((ticker) => ({
      ...ticker,
      active: false,
      inactiveSince: ticker.inactiveSince || nowIso(),
    }));

  return [...freshByKey.values(), ...missingPrevious].sort((a, b) => {
    if (a.type !== b.type) {
      return a.type === "stock" ? -1 : 1;
    }
    if (a.active !== b.active) {
      return a.active ? -1 : 1;
    }
    return a.symbol.localeCompare(b.symbol, "ru");
  });
}

function tickerCatalogFromState(state) {
  const cached = Array.isArray(state.tickerCatalog?.tickers) ? state.tickerCatalog.tickers : [];
  if (cached.length) {
    return cached.map(compactTicker);
  }

  return readBundledTickers();
}

function getHydratedState() {
  const state = store.read();
  return {
    ...state,
    tickers: tickerCatalogFromState(state),
    trades: state.trades.map(mapTrade),
    recentTickers: Array.isArray(state.recentTickers) ? state.recentTickers : [],
    ...storageMeta(userDataPath(), store.filePath),
  };
}

function shouldRefreshTickerCatalog(state, force = false) {
  if (force) return true;

  const catalog = state.tickerCatalog || {};
  const hasTickers = Array.isArray(catalog.tickers) && catalog.tickers.length > 0;
  const updatedAtMs = catalog.updatedAt ? Date.parse(catalog.updatedAt) : 0;
  const failedAtMs = catalog.failedAt ? Date.parse(catalog.failedAt) : 0;
  const now = Date.now();

  if (failedAtMs && now - failedAtMs < TICKER_REFRESH_RETRY_MS) {
    return false;
  }

  return !hasTickers || !updatedAtMs || now - updatedAtMs > TICKER_CACHE_TTL_MS;
}

async function getTickerCatalog(options = {}) {
  const state = store.read();
  const currentTickers = tickerCatalogFromState(state);

  if (!shouldRefreshTickerCatalog(state, Boolean(options.force))) {
    return currentTickers;
  }

  if (!tickerRefreshPromise) {
    tickerRefreshPromise = (async () => {
      try {
        const freshTickers = await fetchMoexTickerList();
        const mergedTickers = mergeTickerCatalog(currentTickers, freshTickers);
        const nextState = store.update((draft) => {
          draft.tickerCatalog = {
            tickers: mergedTickers,
            updatedAt: nowIso(),
            failedAt: null,
            source: "moex",
          };
        });
        return tickerCatalogFromState(nextState);
      } catch (error) {
        store.update((draft) => {
          draft.tickerCatalog = {
            ...(draft.tickerCatalog || {}),
            tickers: Array.isArray(draft.tickerCatalog?.tickers) ? draft.tickerCatalog.tickers : currentTickers,
            failedAt: nowIso(),
            source: draft.tickerCatalog?.source || "fallback",
            lastError: error.message,
          };
        });
        return currentTickers;
      } finally {
        tickerRefreshPromise = null;
      }
    })();
  }

  return tickerRefreshPromise;
}

function findTicker(symbol, type) {
  const cleanSymbol = normalizeTickerSymbol(symbol);
  const state = store.read();
  return tickerCatalogFromState(state).find((ticker) => (
    ticker.symbol === cleanSymbol && ticker.type === type
  ));
}

function ensureTradableTicker(payload) {
  const type = payload.instrumentType;
  const ticker = findTicker(payload.symbol, type);

  if (!ticker) {
    throw new Error("Выберите тикер из списка MOEX");
  }

  if (ticker.active === false) {
    throw new Error(`${ticker.symbol} больше не найден среди активных инструментов MOEX`);
  }

  return ticker;
}

function rememberRecentTicker(draft, ticker) {
  const selectedAt = nowIso();
  const cleanTicker = compactTicker({ ...ticker, selectedAt });
  const nextRecent = [
    {
      symbol: cleanTicker.symbol,
      name: cleanTicker.name,
      fullName: cleanTicker.fullName,
      type: cleanTicker.type,
      market: cleanTicker.market,
      board: cleanTicker.board,
      selectedAt,
    },
    ...(Array.isArray(draft.recentTickers) ? draft.recentTickers : []).filter((item) => (
      item.symbol !== cleanTicker.symbol || item.type !== cleanTicker.type
    )),
  ];

  draft.recentTickers = nextRecent.slice(0, RECENT_TICKERS_LIMIT);
}

async function fetchFutureSpecFromMoex(secid) {
  const cleanSecid = String(secid || "").trim().toUpperCase();
  const data = await fetchMoexJson(MOEX_FUT_URL.replace("{secid}", encodeURIComponent(cleanSecid)));
  const table = data.securities || {};
  const columns = table.columns || [];
  const rows = table.data || [];

  if (!rows.length) {
    throw new Error("Инструмент не найден на доске RFUD");
  }

  const colIndex = Object.fromEntries(columns.map((name, index) => [name, index]));
  const row = rows[0];
  const minstep = Number(row[colIndex.MINSTEP]);
  const stepprice = Number(row[colIndex.STEPPRICE]);

  if (!Number.isFinite(minstep) || !Number.isFinite(stepprice)) {
    throw new Error("MOEX вернул неполную спецификацию");
  }

  return {
    secid: cleanSecid,
    minstep,
    stepprice,
    updatedAt: nowIso(),
  };
}

async function getFutureSpec(secid) {
  const cleanSecid = String(secid || "").trim().toUpperCase();
  const state = store.read();
  const cached = state.futuresSpecs[cleanSecid];

  if (cached) {
    return cached;
  }

  const spec = await fetchFutureSpecFromMoex(cleanSecid);
  store.update((draft) => {
    draft.futuresSpecs[cleanSecid] = spec;
  });
  return spec;
}

function buildMoexPriceUrl(ticker) {
  const secid = encodeURIComponent(ticker.symbol);
  const board = encodeURIComponent(ticker.board || (ticker.type === "future" ? "RFUD" : "TQBR"));
  const template = ticker.type === "future" ? MOEX_FUT_PRICE_URL : MOEX_STOCK_PRICE_URL;
  return template
    .replace("{board}", board)
    .replace("{secid}", secid);
}

function pickMarketPrice(type, row, colIndex) {
  for (const field of PRICE_FIELDS_BY_TYPE[type] || []) {
    const value = Number(row[colIndex[field]]);
    if (Number.isFinite(value) && value > 0) {
      return {
        price: value,
        field,
      };
    }
  }

  return null;
}

async function fetchMarketPriceFromMoex(symbol, type) {
  const ticker = ensureTradableTicker({ symbol, instrumentType: type });
  const data = await fetchMoexJson(buildMoexPriceUrl(ticker), {
    label: `MOEX ${ticker.symbol}`,
  });
  const table = data.marketdata || {};
  const columns = table.columns || [];
  const rows = table.data || [];

  if (!rows.length) {
    throw new Error("MOEX не вернул рыночные данные по тикеру");
  }

  const colIndex = Object.fromEntries(columns.map((name, index) => [name, index]));
  const row = rows[0];
  const picked = pickMarketPrice(type, row, colIndex);

  if (!picked) {
    throw new Error("MOEX не вернул текущую цену по тикеру");
  }

  return {
    symbol: ticker.symbol,
    type: ticker.type,
    board: ticker.board,
    price: picked.price,
    priceField: picked.field,
    systemTime: row[colIndex.SYSTIME] || null,
    updateTime: row[colIndex.UPDATETIME] || null,
    updatedAt: nowIso(),
    source: "moex",
  };
}

function createWindow() {
  const mainWindow = new BrowserWindow({
    width: 1280,
    height: 860,
    minWidth: 1040,
    minHeight: 720,
    title: "Trade Risk Manager",
    backgroundColor: "#f4f6f8",
    webPreferences: {
      preload: path.join(__dirname, "preload.js"),
      contextIsolation: true,
      nodeIntegration: false,
    },
  });

  mainWindow.loadFile(path.join(__dirname, "..", "renderer", "index.html"));

  if (process.env.ELECTRON_SMOKE_TEST === "1") {
    mainWindow.webContents.once("did-finish-load", () => {
      setTimeout(() => app.quit(), 300);
    });
  }
}

async function chooseStorageSwitchMode(targetFilePath, ownerWindow) {
  if (!fs.existsSync(targetFilePath)) {
    return "copy-current";
  }

  const result = await dialog.showMessageBox(ownerWindow, {
    type: "question",
    title: "Файл данных уже существует",
    message: "В выбранной папке уже есть журнал Trade Risk Manager.",
    detail: "Можно открыть существующий файл или заменить его текущим журналом и настройками.",
    buttons: ["Использовать существующий", "Скопировать текущие данные", "Отмена"],
    defaultId: 1,
    cancelId: 2,
    noLink: true,
  });

  if (result.response === 0) {
    return "use-existing";
  }

  if (result.response === 1) {
    return "copy-current";
  }

  return "cancel";
}

async function switchStoragePath(targetFilePath, ownerWindow) {
  if (pathsEqual(targetFilePath, store.filePath)) {
    return {
      canceled: false,
      state: getHydratedState(),
    };
  }

  const mode = await chooseStorageSwitchMode(targetFilePath, ownerWindow);
  if (mode === "cancel") {
    return {
      canceled: true,
      state: getHydratedState(),
    };
  }

  if (mode === "copy-current") {
    const currentState = store.read();
    const targetStore = createStore(targetFilePath);
    targetStore.write(currentState);
  }

  writeStorageConfig(userDataPath(), targetFilePath);
  store = createStore(targetFilePath);
  tickerRefreshPromise = null;

  return {
    canceled: false,
    state: getHydratedState(),
  };
}

function registerIpc() {
  ipcMain.handle("app:getTickers", async () => getTickerCatalog());

  ipcMain.handle("app:refreshTickers", async () => getTickerCatalog({ force: true }));

  ipcMain.handle("app:getState", () => getHydratedState());

  ipcMain.handle("app:selectStorageDirectory", async (event) => {
    const ownerWindow = BrowserWindow.fromWebContents(event.sender);
    const result = await dialog.showOpenDialog(ownerWindow, {
      title: "Выберите папку для журнала и настроек",
      buttonLabel: "Выбрать папку",
      properties: ["openDirectory", "createDirectory"],
    });

    if (result.canceled || !result.filePaths.length) {
      return {
        canceled: true,
        state: getHydratedState(),
      };
    }

    return switchStoragePath(dataFilePathForDirectory(result.filePaths[0]), ownerWindow);
  });

  ipcMain.handle("app:resetStorageDirectory", async (event) => (
    switchStoragePath(defaultDataFilePath(userDataPath()), BrowserWindow.fromWebContents(event.sender))
  ));

  ipcMain.handle("app:setConfig", (_event, payload) => {
    const config = buildConfig(payload.deposit, payload.riskPercent);
    return store.update((draft) => {
      draft.config = config;
    }).config;
  });

  ipcMain.handle("app:calculateTrade", async (_event, payload) => {
    const state = store.read();
    ensureTradableTicker(payload);

    if (payload.instrumentType === "stock") {
      return calculateStockPosition({
        side: payload.side,
        entryPrice: payload.entryPrice,
        stopPrice: payload.stopPrice,
        config: state.config,
      });
    }

    const spec = await getFutureSpec(payload.symbol);
    return calculateFuturePosition({
      secid: payload.symbol,
      side: payload.side,
      entryPrice: payload.entryPrice,
      stopPoints: payload.stopPoints,
      spec,
      config: state.config,
    });
  });

  ipcMain.handle("app:saveTrade", async (_event, payload) => {
    const state = store.read();
    const ticker = ensureTradableTicker(payload);
    const base = payload.instrumentType === "stock"
      ? calculateStockPosition({
        side: payload.side,
        entryPrice: payload.entryPrice,
        stopPrice: payload.stopPrice,
        config: state.config,
      })
      : calculateFuturePosition({
        secid: payload.symbol,
        side: payload.side,
        entryPrice: payload.entryPrice,
        stopPoints: payload.stopPoints,
        spec: await getFutureSpec(payload.symbol),
        config: state.config,
      });

    const symbol = String(payload.symbol || base.secid || "").trim().toUpperCase();
    const trade = {
      ...base,
      id: makeId("trade"),
      symbol,
      name: ticker.name || payload.name || symbol,
      note: String(payload.note || "").trim(),
      createdAt: nowIso(),
      closeEvents: [],
    };

    const nextState = store.update((draft) => {
      draft.trades.unshift(trade);
      rememberRecentTicker(draft, ticker);
    });

    return nextState.trades.map(mapTrade);
  });

  ipcMain.handle("app:deleteTrade", (_event, tradeId) => {
    const nextState = store.update((draft) => {
      draft.trades = draft.trades.filter((trade) => trade.id !== tradeId);
    });
    return nextState.trades.map(mapTrade);
  });

  ipcMain.handle("app:restoreTrade", (_event, trade) => {
    if (!trade?.id) {
      throw new Error("Не удалось восстановить сделку");
    }

    const nextState = store.update((draft) => {
      if (!draft.trades.some((item) => item.id === trade.id)) {
        draft.trades.unshift(trade);
      }
    });
    return nextState.trades.map(mapTrade);
  });

  ipcMain.handle("app:addClose", (_event, payload) => {
    let updatedTrade = null;
    const nextState = store.update((draft) => {
      const trade = draft.trades.find((item) => item.id === payload.tradeId);
      if (!trade) {
        throw new Error("Сделка не найдена");
      }

      const summary = summarizePosition(trade);
      const quantity = Math.floor(Number(payload.quantity || summary.remainingQuantity));
      if (quantity > summary.remainingQuantity) {
        throw new Error("Нельзя закрыть больше оставшегося количества");
      }

      const pnl = calculateClosePnl(trade, payload.closePrice, quantity);
      trade.closeEvents.push({
        id: makeId("close"),
        closePrice: Number(payload.closePrice),
        quantity,
        pnl,
        closedAt: nowIso(),
        note: String(payload.note || "").trim(),
      });
      updatedTrade = mapTrade(trade);
    });

    return {
      trade: updatedTrade,
      trades: nextState.trades.map(mapTrade),
    };
  });

  ipcMain.handle("app:getFutureSpec", async (_event, secid) => getFutureSpec(secid));

  ipcMain.handle("app:getMarketPrice", async (_event, payload) => {
    try {
      return {
        ok: true,
        data: await fetchMarketPriceFromMoex(payload?.symbol, payload?.instrumentType || payload?.type),
      };
    } catch (error) {
      return {
        ok: false,
        error: error.message || "Не удалось получить цену MOEX",
      };
    }
  });
}

app.whenReady().then(() => {
  store = createStore(readConfiguredDataFilePath(userDataPath()));
  registerIpc();
  createWindow();

  app.on("activate", () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      createWindow();
    }
  });
});

app.on("window-all-closed", () => {
  if (process.platform !== "darwin") {
    app.quit();
  }
});
