const state = {
  tickers: [],
  recentTickers: [],
  trades: [],
  config: null,
  currentCalculation: null,
  selectedTicker: null,
  selectedCloseTradeId: null,
  tickerSuggestionIndex: -1,
  pendingDeleteTrade: null,
  deletedTradeForUndo: null,
  priceRequestId: 0,
  journalFilter: "all",
  activeView: "planning",
  storage: null,
};

const elements = {
  appLayout: document.querySelector("#appLayout"),
  appViewButtons: document.querySelectorAll("[data-app-view]"),
  viewPanels: document.querySelectorAll("[data-view-panel]"),
  planningMenuMeta: document.querySelector("#planningMenuMeta"),
  journalMenuMeta: document.querySelector("#journalMenuMeta"),
  depositInput: document.querySelector("#depositInput"),
  riskInput: document.querySelector("#riskInput"),
  saveConfigBtn: document.querySelector("#saveConfigBtn"),
  riskSumLabel: document.querySelector("#riskSumLabel"),
  headerDepositLabel: document.querySelector("#headerDepositLabel"),
  headerRiskPerTradeLabel: document.querySelector("#headerRiskPerTradeLabel"),
  headerOpenRiskMetric: document.querySelector("#headerOpenRiskMetric"),
  openRiskLabel: document.querySelector("#openRiskLabel"),
  openRiskLimit: document.querySelector("#openRiskLimit"),
  openRiskLimitLabel: document.querySelector("#openRiskLimitLabel"),
  openRiskMeter: document.querySelector("#openRiskMeter"),
  realizedPnlLabel: document.querySelector("#realizedPnlLabel"),
  instrumentType: document.querySelector("#instrumentType"),
  sideInput: document.querySelector("#sideInput"),
  tickerSearchInput: document.querySelector("#tickerSearchInput"),
  tickerSuggestions: document.querySelector("#tickerSuggestions"),
  tickerValidation: document.querySelector("#tickerValidation"),
  recentTickers: document.querySelector("#recentTickers"),
  refreshTickersBtn: document.querySelector("#refreshTickersBtn"),
  entryInput: document.querySelector("#entryInput"),
  priceStatus: document.querySelector("#priceStatus"),
  entryValidation: document.querySelector("#entryValidation"),
  stopInput: document.querySelector("#stopInput"),
  stopValidation: document.querySelector("#stopValidation"),
  stopPointsInput: document.querySelector("#stopPointsInput"),
  stopPointsValidation: document.querySelector("#stopPointsValidation"),
  stockStopField: document.querySelector("#stockStopField"),
  futureStopField: document.querySelector("#futureStopField"),
  noteInput: document.querySelector("#noteInput"),
  calcResult: document.querySelector("#calcResult"),
  saveHint: document.querySelector("#saveHint"),
  tradeForm: document.querySelector("#tradeForm"),
  saveTradeBtn: document.querySelector("#saveTradeBtn"),
  positionsList: document.querySelector("#positionsList"),
  journalList: document.querySelector("#journalList"),
  journalFilterButtons: document.querySelectorAll("[data-journal-filter]"),
  openCountLabel: document.querySelector("#openCountLabel"),
  storagePath: document.querySelector("#storagePath"),
  selectStorageBtn: document.querySelector("#selectStorageBtn"),
  resetStorageBtn: document.querySelector("#resetStorageBtn"),
  storageStatus: document.querySelector("#storageStatus"),
  closeDialog: document.querySelector("#closeDialog"),
  closeTitle: document.querySelector("#closeTitle"),
  closeForm: document.querySelector("#closeForm"),
  closePriceInput: document.querySelector("#closePriceInput"),
  closeQtyInput: document.querySelector("#closeQtyInput"),
  closeNoteInput: document.querySelector("#closeNoteInput"),
  closePreview: document.querySelector("#closePreview"),
  closeValidation: document.querySelector("#closeValidation"),
  closeQtyButtons: document.querySelectorAll("[data-close-part]"),
  confirmCloseBtn: document.querySelector("#confirmCloseBtn"),
  deleteDialog: document.querySelector("#deleteDialog"),
  deleteTitle: document.querySelector("#deleteTitle"),
  deleteContext: document.querySelector("#deleteContext"),
  deleteForm: document.querySelector("#deleteForm"),
  confirmDeleteBtn: document.querySelector("#confirmDeleteBtn"),
  toast: document.querySelector("#toast"),
};

function escapeHtml(value) {
  return String(value ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll("\"", "&quot;")
    .replaceAll("'", "&#039;");
}

function normalizeSearch(value) {
  return String(value || "")
    .trim()
    .toLowerCase()
    .replaceAll("ё", "е");
}

function tickerKey(ticker) {
  return `${ticker.type}:${ticker.symbol}`;
}

function formatMoney(value, digits = 2) {
  if (value == null || Number.isNaN(Number(value))) {
    return "—";
  }

  return new Intl.NumberFormat("ru-RU", {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  }).format(Number(value)) + " ₽";
}

function formatNumber(value, digits = 2) {
  if (value == null || Number.isNaN(Number(value))) {
    return "—";
  }

  return new Intl.NumberFormat("ru-RU", {
    minimumFractionDigits: 0,
    maximumFractionDigits: digits,
  }).format(Number(value));
}

function formatPercent(value, digits = 0) {
  if (value == null || Number.isNaN(Number(value))) {
    return "—";
  }

  return `${formatNumber(value, digits)}%`;
}

function formatInputPrice(value) {
  return Number(value).toFixed(6).replace(/0+$/, "").replace(/\.$/, "");
}

function formatDate(value) {
  return new Intl.DateTimeFormat("ru-RU", {
    day: "2-digit",
    month: "2-digit",
    year: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  }).format(new Date(value));
}

function setPriceStatus(message, isError = false) {
  elements.priceStatus.textContent = message || "";
  elements.priceStatus.classList.toggle("error", Boolean(isError));
}

function showToast(message, action) {
  elements.toast.innerHTML = `
    <span>${escapeHtml(message)}</span>
    ${action ? `<button type="button" data-toast-action="${escapeHtml(action.id)}">${escapeHtml(action.label)}</button>` : ""}
  `;
  elements.toast.hidden = false;
  window.clearTimeout(showToast.timer);
  showToast.timer = window.setTimeout(() => {
    elements.toast.hidden = true;
  }, 3600);
}

function selectedTicker() {
  const type = elements.instrumentType.value;

  if (state.selectedTicker?.type === type) {
    return state.selectedTicker;
  }

  const query = elements.tickerSearchInput.value.trim().split(/[ ·]/)[0].toUpperCase();
  return state.tickers.find((ticker) => (
    ticker.type === type && ticker.active !== false && ticker.symbol === query
  )) || null;
}

function currentPayload() {
  const ticker = selectedTicker();
  return {
    instrumentType: elements.instrumentType.value,
    side: elements.sideInput.value,
    symbol: ticker ? ticker.symbol : "",
    name: ticker ? ticker.name : "",
    entryPrice: elements.entryInput.value,
    stopPrice: elements.stopInput.value,
    stopPoints: elements.stopPointsInput.value,
    note: elements.noteInput.value,
  };
}

function tickersForCurrentType() {
  const type = elements.instrumentType.value;
  return state.tickers.filter((ticker) => ticker.type === type);
}

function hydrateRecentTicker(recentTicker) {
  const freshTicker = state.tickers.find((ticker) => tickerKey(ticker) === tickerKey(recentTicker));
  return freshTicker || {
    ...recentTicker,
    active: false,
  };
}

function renderRecentTickers() {
  const type = elements.instrumentType.value;
  const recent = state.recentTickers
    .filter((ticker) => ticker.type === type)
    .map(hydrateRecentTicker)
    .slice(0, 8);

  elements.recentTickers.innerHTML = recent.length
    ? recent.map((ticker) => `
      <button
        class="recent-ticker ${ticker.active === false ? "inactive" : ""}"
        type="button"
        data-symbol="${escapeHtml(ticker.symbol)}"
        data-type="${escapeHtml(ticker.type)}"
        ${ticker.active === false ? "disabled" : ""}
        title="${ticker.active === false ? "Не найден в актуальном списке MOEX" : escapeHtml(ticker.name)}"
      >
        ${escapeHtml(ticker.symbol)}
      </button>
    `).join("")
    : "<span class=\"recent-empty\">Последние выбранные появятся здесь</span>";
}

function matchTickerScore(ticker, query) {
  if (!query) return 1000;

  const symbol = normalizeSearch(ticker.symbol);
  const name = normalizeSearch(ticker.name);
  const fullName = normalizeSearch(ticker.fullName);
  const isin = normalizeSearch(ticker.isin);

  if (symbol === query) return 0;
  if (symbol.startsWith(query)) return 10;
  if (name === query) return 15;
  if (name.startsWith(query)) return 20;
  if (fullName.startsWith(query)) return 30;
  if (symbol.includes(query)) return 40;
  if (name.includes(query)) return 50;
  if (fullName.includes(query)) return 60;
  if (isin.includes(query)) return 70;
  return null;
}

function findTickerMatches(query) {
  const normalizedQuery = normalizeSearch(query);
  return tickersForCurrentType()
    .map((ticker) => ({
      ticker,
      score: matchTickerScore(ticker, normalizedQuery),
    }))
    .filter((match) => match.score !== null)
    .sort((a, b) => {
      if (a.ticker.active !== b.ticker.active) {
        return a.ticker.active === false ? 1 : -1;
      }
      if (a.score !== b.score) {
        return a.score - b.score;
      }
      return a.ticker.symbol.localeCompare(b.ticker.symbol, "ru");
    })
    .slice(0, 10)
    .map((match) => match.ticker);
}

function renderTickerSuggestions() {
  const query = elements.tickerSearchInput.value.trim();
  const matches = findTickerMatches(query);

  if (!query || !matches.length) {
    elements.tickerSuggestions.hidden = true;
    elements.tickerSuggestions.innerHTML = "";
    state.tickerSuggestionIndex = -1;
    return;
  }

  if (state.tickerSuggestionIndex >= matches.length) {
    state.tickerSuggestionIndex = matches.length - 1;
  }

  elements.tickerSuggestions.innerHTML = matches.map((ticker, index) => `
    <button
      class="ticker-suggestion ${ticker.active === false ? "inactive" : ""} ${index === state.tickerSuggestionIndex ? "active" : ""}"
      type="button"
      data-symbol="${escapeHtml(ticker.symbol)}"
      data-type="${escapeHtml(ticker.type)}"
      data-index="${index}"
      ${ticker.active === false ? "disabled" : ""}
    >
      <span class="ticker-suggestion-symbol">${escapeHtml(ticker.symbol)}</span>
      <span>
        <strong>${escapeHtml(ticker.name)}</strong>
        <small>${escapeHtml(ticker.fullName || ticker.board || "MOEX")}</small>
      </span>
      <em>${ticker.active === false ? "не торгуется" : escapeHtml(ticker.board || "MOEX")}</em>
    </button>
  `).join("");
  elements.tickerSuggestions.hidden = false;
}

function hideTickerSuggestions() {
  elements.tickerSuggestions.hidden = true;
  state.tickerSuggestionIndex = -1;
}

function setSelectedTicker(ticker) {
  state.selectedTicker = ticker;
  elements.tickerSearchInput.value = `${ticker.symbol} · ${ticker.name}`;
  elements.entryInput.value = "";
  setPriceStatus("");
  hideTickerSuggestions();
  renderValidationMessages();
}

function findTickerByDataset(dataset) {
  return state.tickers.find((ticker) => (
    ticker.symbol === dataset.symbol && ticker.type === dataset.type
  ));
}

function suggestionButtons() {
  return [...elements.tickerSuggestions.querySelectorAll("button[data-symbol]:not(:disabled)")];
}

async function selectActiveTickerSuggestion() {
  const buttons = suggestionButtons();
  const button = buttons[state.tickerSuggestionIndex >= 0 ? state.tickerSuggestionIndex : 0];
  if (!button) return false;

  const ticker = findTickerByDataset(button.dataset);
  if (!ticker || ticker.active === false) return false;

  await selectTickerAndLoadPrice(ticker);
  return true;
}

function moveTickerSuggestion(delta) {
  const buttons = suggestionButtons();
  if (!buttons.length) return;

  state.tickerSuggestionIndex = state.tickerSuggestionIndex < 0
    ? (delta > 0 ? 0 : buttons.length - 1)
    : (state.tickerSuggestionIndex + delta + buttons.length) % buttons.length;
  renderTickerSuggestions();
  const activeButton = elements.tickerSuggestions.querySelector(".ticker-suggestion.active");
  activeButton?.scrollIntoView({ block: "nearest" });
}

function rememberRecentLocally(ticker) {
  state.recentTickers = [
    {
      symbol: ticker.symbol,
      name: ticker.name,
      fullName: ticker.fullName,
      type: ticker.type,
      market: ticker.market,
      board: ticker.board,
      selectedAt: new Date().toISOString(),
    },
    ...state.recentTickers.filter((item) => tickerKey(item) !== tickerKey(ticker)),
  ].slice(0, 12);
  renderRecentTickers();
}

async function loadMarketPriceForTicker(ticker) {
  const requestId = state.priceRequestId + 1;
  state.priceRequestId = requestId;
  setPriceStatus("Запрашиваю цену MOEX...");

  try {
    const result = await window.riskApi.getMarketPrice({
      symbol: ticker.symbol,
      instrumentType: ticker.type,
    });

    if (requestId !== state.priceRequestId || !state.selectedTicker || tickerKey(ticker) !== tickerKey(state.selectedTicker)) {
      return false;
    }

    if (!result?.ok) {
      setPriceStatus(result?.error || "Не удалось получить цену MOEX", true);
      return false;
    }

    elements.entryInput.value = formatInputPrice(result.data.price);
    const time = result.data.updateTime || result.data.systemTime;
    setPriceStatus(`Цена MOEX: ${formatMoney(result.data.price)}${time ? ` · ${time}` : ""}`);
    return true;
  } catch (error) {
    if (requestId === state.priceRequestId) {
      setPriceStatus(`Не удалось получить цену: ${error.message}`, true);
    }
    return false;
  }
}

async function selectTickerAndLoadPrice(ticker) {
  setSelectedTicker(ticker);
  await loadMarketPriceForTicker(ticker);
  await calculate();
}

function renderConfig() {
  elements.depositInput.value = state.config.deposit;
  elements.riskInput.value = state.config.riskPercent;
  elements.riskSumLabel.textContent = formatMoney(state.config.riskSum);
  elements.headerDepositLabel.textContent = formatMoney(state.config.deposit, 0);
  elements.headerRiskPerTradeLabel.textContent = formatMoney(state.config.riskSum, 0);
}

function validationState(payload = currentPayload()) {
  const tickerQuery = elements.tickerSearchInput.value.trim();
  const entry = Number(payload.entryPrice);
  const stop = Number(payload.stopPrice);
  const stopPoints = Number(payload.stopPoints);
  const messages = {
    ticker: "",
    entry: "",
    stop: "",
    stopPoints: "",
    save: "",
  };

  if (!payload.symbol) {
    messages.ticker = tickerQuery ? "Выберите тикер из списка MOEX." : "Тикер не выбран.";
  }

  if (!payload.entryPrice) {
    messages.entry = payload.symbol
      ? "Укажите цену входа. Если MOEX не вернул цену, введите её вручную."
      : "Цена входа нужна для расчёта.";
  } else if (!Number.isFinite(entry) || entry <= 0) {
    messages.entry = "Цена входа должна быть больше нуля.";
  }

  if (payload.instrumentType === "stock") {
    if (!payload.stopPrice) {
      messages.stop = "Укажите стоп-лосс.";
    } else if (!Number.isFinite(stop) || stop <= 0) {
      messages.stop = "Стоп должен быть больше нуля.";
    } else if (Number.isFinite(entry) && entry > 0) {
      const invalidLong = payload.side === "long" && stop >= entry;
      const invalidShort = payload.side === "short" && stop <= entry;
      if (invalidLong || invalidShort) {
        messages.stop = payload.side === "long"
          ? "Для лонга стоп должен быть ниже входа."
          : "Для шорта стоп должен быть выше входа.";
      }
    }
  } else if (!payload.stopPoints) {
    messages.stopPoints = "Укажите длину стопа в пунктах.";
  } else if (!Number.isFinite(stopPoints) || stopPoints <= 0) {
    messages.stopPoints = "Длина стопа должна быть больше нуля.";
  }

  messages.save = Object.values(messages).find(Boolean) || "";
  return messages;
}

function renderValidationMessages(messages = validationState()) {
  elements.tickerValidation.textContent = messages.ticker || "";
  elements.entryValidation.textContent = messages.entry || "";
  elements.stopValidation.textContent = messages.stop || "";
  elements.stopPointsValidation.textContent = messages.stopPoints || "";
  elements.saveHint.textContent = state.currentCalculation
    ? "Позиция рассчитана, можно сохранить."
    : (messages.save || "Сохранение станет доступно после корректного расчёта.");
  elements.saveHint.classList.toggle("ready", Boolean(state.currentCalculation));
}

function renderCalculation() {
  const calc = state.currentCalculation;

  if (!calc) {
    elements.calcResult.classList.add("muted");
    elements.calcResult.innerHTML = "Заполните параметры сделки, чтобы увидеть размер позиции.";
    elements.saveTradeBtn.disabled = true;
    renderValidationMessages();
    return;
  }

  elements.calcResult.classList.remove("muted");
  elements.saveTradeBtn.disabled = false;

  const extraFuture = calc.instrumentType === "future"
    ? `
      <div class="metric"><span>Шаг / цена шага</span><strong>${formatNumber(calc.minstep, 5)} / ${formatMoney(calc.stepprice)}</strong></div>
      <div class="metric"><span>Теоретический лот</span><strong>${formatNumber(calc.workingLot, 4)}</strong></div>
    `
    : `
      <div class="metric"><span>Длина стопа</span><strong>${formatMoney(calc.stopLength)}</strong></div>
      <div class="metric"><span>Стоп, %</span><strong>${formatNumber(calc.stopPercent)}%</strong></div>
    `;

  elements.calcResult.innerHTML = `
    <div class="metrics primary-metrics">
      <div class="metric featured"><span>Количество</span><strong>${formatNumber(calc.quantity, 0)}</strong></div>
      <div class="metric featured"><span>Факт. риск</span><strong>${formatMoney(calc.riskRub)}</strong></div>
      <div class="metric featured"><span>Маржа</span><strong>${formatMoney(calc.margin)}</strong></div>
    </div>
    <div class="metrics secondary-metrics">
      <div class="metric"><span>Риск к депозиту</span><strong>${formatPercent(calc.riskPercentOfDeposit, 2)}</strong></div>
      ${extraFuture}
    </div>
  `;
  renderValidationMessages();
}

function tradeTitle(trade) {
  const side = trade.side === "long" ? "лонг" : "шорт";
  const type = trade.instrumentType === "future" ? "фьючерс" : "акция";
  return `${trade.symbol} · ${type}, ${side}`;
}

function pnlClass(value) {
  if (Number(value) > 0) return "profit";
  if (Number(value) < 0) return "loss";
  return "";
}

function sideLabel(side) {
  return side === "long" ? "Лонг" : "Шорт";
}

function statusLabel(status) {
  return status === "open" ? "Открыта" : "Закрыта";
}

function statusClass(trade) {
  if (trade.status === "open") return "status-open";
  if (Number(trade.realizedPnl) > 0) return "status-profit";
  if (Number(trade.realizedPnl) < 0) return "status-loss";
  return "status-closed";
}

function riskTone(openRisk, limit) {
  if (!limit) return "normal";
  const ratio = openRisk / limit;
  if (ratio >= 1) return "danger";
  if (ratio >= 0.8) return "warning";
  return "normal";
}

function renderCloseRows(trade) {
  const closes = trade.closeEvents || [];
  return closes.length
    ? closes.map((event) => `
      <div class="close-row">
        <span>${formatDate(event.closedAt)}</span>
        <span>${formatMoney(event.closePrice)}</span>
        <span>${formatNumber(event.quantity, 0)} шт.</span>
        <strong class="${pnlClass(event.pnl)}">${formatMoney(event.pnl)}</strong>
        <span>${escapeHtml(event.note || "")}</span>
      </div>
    `).join("")
    : "<span class=\"muted\">Фиксаций пока нет</span>";
}

function renderPositionRow(trade) {
  return `
    <article class="position-row">
      <div class="position-main">
        <strong>${escapeHtml(trade.symbol)}</strong>
        <span>${sideLabel(trade.side)}</span>
      </div>
      <div class="position-stats">
        <span>Ост. <strong>${formatNumber(trade.remainingQuantity, 0)}</strong></span>
        <span>Риск <strong>${formatMoney(trade.riskRub, 0)}</strong></span>
        <span>PnL <strong class="${pnlClass(trade.realizedPnl)}">${formatMoney(trade.realizedPnl, 0)}</strong></span>
      </div>
      <div class="position-actions">
        <button data-action="close" data-id="${trade.id}">Закрыть</button>
        <button class="danger" data-action="delete" data-id="${trade.id}" aria-label="Удалить ${escapeHtml(trade.symbol)}">Удалить</button>
      </div>
    </article>
  `;
}

function renderTradeRow(trade) {
  const isOpen = trade.status === "open";

  return `
    <article class="trade-row">
      <details>
        <summary>
          <span>${formatDate(trade.createdAt)}</span>
          <strong>${escapeHtml(trade.symbol)}</strong>
          <span>${sideLabel(trade.side)}</span>
          <span>${formatMoney(trade.entryPrice)}</span>
          <span>${formatMoney(trade.stopPrice)}</span>
          <span>${formatMoney(trade.riskRub, 0)}</span>
          <span>${formatNumber(trade.remainingQuantity, 0)} / ${formatNumber(trade.quantity, 0)}</span>
          <strong class="${pnlClass(trade.realizedPnl)}">${formatMoney(trade.realizedPnl, 0)}</strong>
          <span class="status-chip ${statusClass(trade)}">${statusLabel(trade.status)}</span>
          <span class="row-actions">
            ${isOpen ? `<button data-action="close" data-id="${trade.id}">Закрыть</button>` : ""}
            <button class="danger" data-action="delete" data-id="${trade.id}">Удалить</button>
          </span>
        </summary>
        <div class="trade-detail">
          <div class="trade-detail-grid">
            <div><span>Инструмент</span><strong>${escapeHtml(tradeTitle(trade))}</strong></div>
            <div><span>Маржа</span><strong>${formatMoney(trade.margin)}</strong></div>
            <div><span>Заметка</span><strong>${escapeHtml(trade.note || "—")}</strong></div>
          </div>
          <div class="close-list">${renderCloseRows(trade)}</div>
        </div>
      </details>
    </article>
  `;
}

function renderJournalTable(trades) {
  return `
    <div class="journal-table">
      <div class="journal-table-head">
        <span>Дата</span>
        <span>Тикер</span>
        <span>Напр.</span>
        <span>Вход</span>
        <span>Стоп</span>
        <span>Риск</span>
        <span>Остаток</span>
        <span>PnL</span>
        <span>Статус</span>
        <span></span>
      </div>
      ${trades.map(renderTradeRow).join("")}
    </div>
  `;
}

function renderTrades() {
  const openTrades = state.trades.filter((trade) => trade.status === "open");
  const openRisk = openTrades.reduce((sum, trade) => sum + Number(trade.riskRub || 0), 0);
  const realizedPnl = state.trades.reduce((sum, trade) => sum + Number(trade.realizedPnl || 0), 0);
  const journalTrades = state.trades.filter((trade) => (
    state.journalFilter === "all" || trade.status === state.journalFilter
  ));

  elements.openCountLabel.textContent = `${openTrades.length} активных`;
  elements.planningMenuMeta.textContent = `${openTrades.length} активных`;
  elements.journalMenuMeta.textContent = `${state.trades.length} ${tradeCountLabel(state.trades.length)}`;
  elements.openRiskLabel.textContent = formatMoney(openRisk);
  elements.realizedPnlLabel.textContent = formatMoney(realizedPnl);
  elements.realizedPnlLabel.className = pnlClass(realizedPnl);
  elements.openRiskLimitLabel.textContent = `${formatMoney(openRisk, 0)} / ${formatMoney(state.config?.riskSum || 0, 0)}`;

  const tone = riskTone(openRisk, state.config?.riskSum || 0);
  const ratio = state.config?.riskSum ? Math.min(100, (openRisk / state.config.riskSum) * 100) : 0;
  elements.headerOpenRiskMetric.className = `risk-primary risk-${tone}`;
  elements.openRiskLimit.className = `risk-limit risk-${tone}`;
  elements.openRiskMeter.style.width = `${ratio}%`;

  elements.positionsList.innerHTML = openTrades.length
    ? openTrades.map(renderPositionRow).join("")
    : "<div class=\"empty\">Открытых позиций нет. Рассчитайте сделку и сохраните её.</div>";

  elements.journalList.innerHTML = journalTrades.length
    ? renderJournalTable(journalTrades)
    : "<div class=\"empty\">По выбранному фильтру сделок нет.</div>";
}

function renderStorageInfo(storage) {
  state.storage = storage;
  elements.storagePath.textContent = storage.storagePath;
  elements.storagePath.title = storage.storagePath;
  elements.storageStatus.textContent = storage.isDefaultStorage
    ? "Используется стандартная папка Electron."
    : "Используется выбранная пользователем папка.";
  elements.resetStorageBtn.disabled = Boolean(storage.isDefaultStorage);
}

function tradeCountLabel(count) {
  const lastTwoDigits = count % 100;
  const lastDigit = count % 10;

  if (lastTwoDigits >= 11 && lastTwoDigits <= 14) {
    return "записей";
  }

  if (lastDigit === 1) {
    return "запись";
  }

  if (lastDigit >= 2 && lastDigit <= 4) {
    return "записи";
  }

  return "записей";
}

function setActiveView(view) {
  state.activeView = view;
  elements.appLayout.classList.toggle("planning-view", view === "planning");
  elements.appLayout.classList.toggle("journal-view", view === "journal");

  elements.appViewButtons.forEach((button) => {
    const isActive = button.dataset.appView === view;
    button.classList.toggle("active", isActive);
    button.setAttribute("aria-current", isActive ? "page" : "false");
  });

  elements.viewPanels.forEach((panel) => {
    panel.hidden = panel.dataset.viewPanel !== view;
  });
}

function renderInstrumentMode() {
  const isFuture = elements.instrumentType.value === "future";
  elements.stockStopField.hidden = isFuture;
  elements.futureStopField.hidden = !isFuture;

  if (state.selectedTicker?.type !== elements.instrumentType.value) {
    state.selectedTicker = null;
    elements.tickerSearchInput.value = "";
    setPriceStatus("");
  }

  renderRecentTickers();
  renderTickerSuggestions();
  renderValidationMessages();
}

async function calculate() {
  const payload = currentPayload();
  const validation = validationState(payload);
  const hasTickerQuery = elements.tickerSearchInput.value.trim();
  const hasBase = payload.symbol && payload.entryPrice;
  const hasStop = payload.instrumentType === "future" ? payload.stopPoints : payload.stopPrice;

  if (hasTickerQuery && !payload.symbol) {
    state.currentCalculation = null;
    elements.saveTradeBtn.disabled = true;
    elements.calcResult.classList.add("muted");
    elements.calcResult.textContent = "Выберите тикер из списка MOEX.";
    renderValidationMessages(validation);
    return;
  }

  if (!hasBase || !hasStop) {
    state.currentCalculation = null;
    renderCalculation();
    renderValidationMessages(validation);
    return;
  }

  if (validation.save) {
    state.currentCalculation = null;
    elements.saveTradeBtn.disabled = true;
    elements.calcResult.classList.add("muted");
    elements.calcResult.textContent = validation.save;
    renderValidationMessages(validation);
    return;
  }

  try {
    state.currentCalculation = await window.riskApi.calculateTrade(payload);
    renderCalculation();
  } catch (error) {
    state.currentCalculation = null;
    elements.saveTradeBtn.disabled = true;
    elements.calcResult.classList.add("muted");
    elements.calcResult.textContent = error.message;
    renderValidationMessages({
      ...validation,
      save: error.message,
    });
  }
}

async function loadTickers() {
  state.tickers = await window.riskApi.getTickers();
  renderRecentTickers();
  renderTickerSuggestions();
}

function applyAppState(appState) {
  if (Array.isArray(appState.tickers) && appState.tickers.length) {
    state.tickers = appState.tickers;
  }
  state.recentTickers = Array.isArray(appState.recentTickers) ? appState.recentTickers : [];
  state.config = appState.config;
  state.trades = appState.trades;
  renderStorageInfo({
    storagePath: appState.storagePath,
    storageDirectory: appState.storageDirectory,
    defaultStoragePath: appState.defaultStoragePath,
    storageConfigPath: appState.storageConfigPath,
    isDefaultStorage: appState.isDefaultStorage,
  });
  renderConfig();
  renderRecentTickers();
  renderTrades();
}

async function loadState() {
  applyAppState(await window.riskApi.getState());
}

async function applyStorageResult(result, message) {
  if (!result || result.canceled) {
    return;
  }

  applyAppState(result.state);
  state.currentCalculation = null;
  renderInstrumentMode();
  await calculate();
  showToast(message);
}

function closePnlPreview(trade, closePrice, quantity) {
  const price = Number(closePrice);
  const qty = Math.floor(Number(quantity));
  if (!Number.isFinite(price) || price <= 0 || !Number.isFinite(qty) || qty <= 0) {
    return null;
  }

  const direction = trade.side === "short" ? -1 : 1;
  const pointValue = trade.instrumentType === "future"
    ? Number(trade.stepprice) / Number(trade.minstep)
    : 1;

  return (price - Number(trade.entryPrice)) * direction * qty * pointValue;
}

function renderClosePreview() {
  const trade = state.trades.find((item) => item.id === state.selectedCloseTradeId);
  if (!trade) return;

  const qty = Math.floor(Number(elements.closeQtyInput.value));
  const price = Number(elements.closePriceInput.value);
  const remainingAfter = Number(trade.remainingQuantity) - (Number.isFinite(qty) ? qty : 0);
  const pnl = closePnlPreview(trade, price, qty);
  let message = "";

  if (!Number.isFinite(price) || price <= 0) {
    message = "Укажите цену закрытия.";
  } else if (!Number.isFinite(qty) || qty <= 0) {
    message = "Укажите количество для закрытия.";
  } else if (qty > Number(trade.remainingQuantity)) {
    message = "Нельзя закрыть больше оставшегося количества.";
  }

  elements.closeValidation.textContent = message;
  elements.confirmCloseBtn.disabled = Boolean(message);
  elements.closePreview.innerHTML = `
    <div><span>Предварительный PnL</span><strong class="${pnlClass(pnl)}">${pnl == null ? "—" : formatMoney(pnl)}</strong></div>
    <div><span>Останется</span><strong>${message && remainingAfter < 0 ? "—" : formatNumber(Math.max(0, remainingAfter), 0)} шт.</strong></div>
  `;
}

function openCloseDialog(tradeId) {
  const trade = state.trades.find((item) => item.id === tradeId);
  if (!trade) return;

  state.selectedCloseTradeId = tradeId;
  elements.closeTitle.textContent = `${trade.symbol}: закрыть позицию`;
  elements.closeQtyInput.max = trade.remainingQuantity;
  elements.closeQtyInput.value = trade.remainingQuantity;
  elements.closePriceInput.value = "";
  elements.closeNoteInput.value = "";
  renderClosePreview();
  elements.closeDialog.showModal();
}

async function deleteTrade(tradeId) {
  const trade = state.trades.find((item) => item.id === tradeId);
  if (!trade) return;

  state.pendingDeleteTrade = trade;
  elements.deleteTitle.textContent = `Удалить ${trade.symbol}?`;
  elements.deleteContext.innerHTML = `
    <div><span>Дата сделки</span><strong>${formatDate(trade.createdAt)}</strong></div>
    <div><span>Инструмент</span><strong>${escapeHtml(tradeTitle(trade))}</strong></div>
    <p>Будет удалена сделка вместе со всеми фиксациями результата.</p>
  `;
  elements.deleteDialog.showModal();
}

async function confirmDeleteTrade() {
  const trade = state.pendingDeleteTrade;
  if (!trade) return;

  state.trades = await window.riskApi.deleteTrade(trade.id);
  state.deletedTradeForUndo = trade;
  state.pendingDeleteTrade = null;
  renderTrades();
  elements.deleteDialog.close();
  showToast("Сделка удалена", { id: "undo-delete", label: "Отменить" });
}

async function undoDeleteTrade() {
  if (!state.deletedTradeForUndo) return;

  state.trades = await window.riskApi.restoreTrade(state.deletedTradeForUndo);
  state.deletedTradeForUndo = null;
  renderTrades();
  showToast("Удаление отменено");
}

async function handleTradeAction(event) {
  const button = event.target.closest("button[data-action]");
  if (!button) return;

  event.preventDefault();
  event.stopPropagation();

  const action = button.dataset.action;
  const tradeId = button.dataset.id;

  if (action === "close") {
    openCloseDialog(tradeId);
  }

  if (action === "delete") {
    await deleteTrade(tradeId);
  }
}

async function init() {
  await loadTickers();
  await loadState();
  renderInstrumentMode();
  setActiveView(state.activeView);
  await calculate();

  elements.saveConfigBtn.addEventListener("click", async () => {
    try {
      state.config = await window.riskApi.setConfig({
        deposit: elements.depositInput.value,
        riskPercent: elements.riskInput.value,
      });
      renderConfig();
      await calculate();
      showToast("Настройки риска сохранены");
    } catch (error) {
      showToast(error.message);
    }
  });

  [
    elements.instrumentType,
    elements.sideInput,
    elements.entryInput,
    elements.stopInput,
    elements.stopPointsInput,
  ].forEach((element) => {
    element.addEventListener("input", async () => {
      if (element === elements.instrumentType) {
        renderInstrumentMode();
      }
      if (element === elements.entryInput) {
        setPriceStatus("");
      }
      await calculate();
    });
  });

  elements.tickerSearchInput.addEventListener("input", async () => {
    state.selectedTicker = null;
    state.priceRequestId += 1;
    state.tickerSuggestionIndex = -1;
    setPriceStatus("");
    renderTickerSuggestions();
    await calculate();
  });

  elements.tickerSearchInput.addEventListener("focus", () => {
    renderTickerSuggestions();
  });

  elements.tickerSearchInput.addEventListener("keydown", async (event) => {
    if (event.key === "ArrowDown") {
      event.preventDefault();
      moveTickerSuggestion(1);
    }

    if (event.key === "ArrowUp") {
      event.preventDefault();
      moveTickerSuggestion(-1);
    }

    if (event.key === "Enter" && !elements.tickerSuggestions.hidden) {
      event.preventDefault();
      await selectActiveTickerSuggestion();
    }

    if (event.key === "Escape") {
      hideTickerSuggestions();
    }
  });

  elements.tickerSuggestions.addEventListener("click", async (event) => {
    const button = event.target.closest("button[data-symbol]");
    if (!button) return;

    const ticker = findTickerByDataset(button.dataset);
    if (!ticker || ticker.active === false) return;

    await selectTickerAndLoadPrice(ticker);
  });

  elements.recentTickers.addEventListener("click", async (event) => {
    const button = event.target.closest("button[data-symbol]");
    if (!button) return;

    const ticker = findTickerByDataset(button.dataset);
    if (!ticker || ticker.active === false) return;

    await selectTickerAndLoadPrice(ticker);
  });

  elements.refreshTickersBtn.addEventListener("click", async () => {
    elements.refreshTickersBtn.disabled = true;
    elements.refreshTickersBtn.classList.add("loading");
    elements.refreshTickersBtn.textContent = "";
    try {
      state.tickers = await window.riskApi.refreshTickers();
      renderRecentTickers();
      renderTickerSuggestions();
      await calculate();
      showToast("Список MOEX обновлён");
    } catch (error) {
      showToast(error.message);
    } finally {
      elements.refreshTickersBtn.disabled = false;
      elements.refreshTickersBtn.classList.remove("loading");
      elements.refreshTickersBtn.textContent = "⟳";
    }
  });

  elements.selectStorageBtn.addEventListener("click", async () => {
    elements.selectStorageBtn.disabled = true;
    try {
      const result = await window.riskApi.selectStorageDirectory();
      await applyStorageResult(result, "Путь хранения обновлён");
    } catch (error) {
      showToast(error.message);
    } finally {
      elements.selectStorageBtn.disabled = false;
    }
  });

  elements.resetStorageBtn.addEventListener("click", async () => {
    elements.resetStorageBtn.disabled = true;
    try {
      const result = await window.riskApi.resetStorageDirectory();
      await applyStorageResult(result, "Возвращён стандартный путь хранения");
    } catch (error) {
      showToast(error.message);
    } finally {
      elements.resetStorageBtn.disabled = Boolean(state.storage?.isDefaultStorage);
    }
  });

  document.addEventListener("click", (event) => {
    if (!event.target.closest(".ticker-picker")) {
      hideTickerSuggestions();
    }
  });

  elements.tradeForm.addEventListener("submit", async (event) => {
    event.preventDefault();
    try {
      const ticker = selectedTicker();
      state.trades = await window.riskApi.saveTrade(currentPayload());
      if (ticker) {
        rememberRecentLocally(ticker);
      }
      elements.noteInput.value = "";
      renderTrades();
      showToast("Открытая позиция сохранена");
    } catch (error) {
      showToast(error.message);
    }
  });

  elements.positionsList.addEventListener("click", handleTradeAction);
  elements.journalList.addEventListener("click", handleTradeAction);
  elements.appViewButtons.forEach((button) => {
    button.addEventListener("click", () => {
      setActiveView(button.dataset.appView);
    });
  });
  elements.journalFilterButtons.forEach((button) => {
    button.addEventListener("click", () => {
      state.journalFilter = button.dataset.journalFilter;
      elements.journalFilterButtons.forEach((item) => {
        item.classList.toggle("active", item === button);
      });
      renderTrades();
    });
  });

  elements.confirmCloseBtn.addEventListener("click", async () => {
    try {
      const result = await window.riskApi.addClose({
        tradeId: state.selectedCloseTradeId,
        closePrice: elements.closePriceInput.value,
        quantity: elements.closeQtyInput.value,
        note: elements.closeNoteInput.value,
      });
      state.trades = result.trades;
      renderTrades();
      elements.closeDialog.close();
      showToast("Результат сделки сохранён");
    } catch (error) {
      showToast(error.message);
    }
  });

  [elements.closePriceInput, elements.closeQtyInput].forEach((input) => {
    input.addEventListener("input", renderClosePreview);
  });

  elements.closeQtyButtons.forEach((button) => {
    button.addEventListener("click", () => {
      const trade = state.trades.find((item) => item.id === state.selectedCloseTradeId);
      if (!trade) return;

      const part = Number(button.dataset.closePart) / 100;
      elements.closeQtyInput.value = Math.max(1, Math.floor(Number(trade.remainingQuantity) * part));
      renderClosePreview();
    });
  });

  elements.confirmDeleteBtn.addEventListener("click", async () => {
    try {
      await confirmDeleteTrade();
    } catch (error) {
      showToast(error.message);
    }
  });

  elements.deleteDialog.addEventListener("close", () => {
    if (elements.deleteDialog.returnValue === "cancel") {
      state.pendingDeleteTrade = null;
    }
  });

  elements.toast.addEventListener("click", async (event) => {
    const button = event.target.closest("[data-toast-action]");
    if (!button) return;

    if (button.dataset.toastAction === "undo-delete") {
      try {
        await undoDeleteTrade();
      } catch (error) {
        showToast(error.message);
      }
    }
  });
}

init().catch((error) => {
  showToast(error.message);
});
