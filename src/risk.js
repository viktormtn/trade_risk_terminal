const FUT_SECID_RE = /^[A-Z0-9-]{2,10}$/;

function roundMoney(value) {
  return Math.round((Number(value) + Number.EPSILON) * 100) / 100;
}

function toFiniteNumber(value, fieldName) {
  const number = Number(value);
  if (!Number.isFinite(number)) {
    throw new Error(`${fieldName} должно быть числом`);
  }
  return number;
}

function buildConfig(deposit, riskPercent) {
  const safeDeposit = toFiniteNumber(deposit, "Депозит");
  const safeRiskPercent = toFiniteNumber(riskPercent, "Риск");

  if (safeDeposit <= 0) {
    throw new Error("Депозит должен быть больше нуля");
  }

  if (safeRiskPercent <= 0) {
    throw new Error("Риск должен быть больше нуля");
  }

  return {
    deposit: safeDeposit,
    riskPercent: safeRiskPercent,
    riskSum: safeDeposit * (safeRiskPercent / 100),
  };
}

function calculateStockPosition({ side, entryPrice, stopPrice, config }) {
  const price = toFiniteNumber(entryPrice, "Цена входа");
  const stop = toFiniteNumber(stopPrice, "Стоп");
  const cfg = buildConfig(config.deposit, config.riskPercent);

  if (!["long", "short"].includes(side)) {
    throw new Error("Для акции нужна сторона long или short");
  }

  if (price <= 0) {
    throw new Error("Цена входа должна быть больше нуля");
  }

  const stopLength = side === "long" ? price - stop : stop - price;
  if (stopLength <= 0) {
    throw new Error(side === "long" ? "Для лонга стоп должен быть ниже цены входа" : "Для шорта стоп должен быть выше цены входа");
  }

  const quantity = Math.floor(cfg.riskSum / stopLength);
  if (quantity <= 0) {
    throw new Error("Риск слишком мал для такого стопа");
  }

  const margin = quantity * price;
  const riskRub = quantity * stopLength;
  const stopPercent = -100 * (stopLength / price);
  const riskPercentOfDeposit = 100 * (riskRub / cfg.deposit);

  return {
    instrumentType: "stock",
    side,
    entryPrice: price,
    stopPrice: stop,
    stopLength,
    stopPercent,
    quantity,
    margin,
    riskRub,
    riskPercentOfDeposit,
    targetRiskPercent: cfg.riskPercent,
    targetRiskRub: cfg.riskSum,
  };
}

function calculateFuturePosition({ secid, side, entryPrice, stopPoints, spec, config }) {
  const cleanSecid = String(secid || "").trim().toUpperCase();
  const price = entryPrice === "" || entryPrice == null ? null : toFiniteNumber(entryPrice, "Цена входа");
  const stop = toFiniteNumber(stopPoints, "Длина стопа");
  const minstep = toFiniteNumber(spec && spec.minstep, "MINSTEP");
  const stepprice = toFiniteNumber(spec && spec.stepprice, "STEPPRICE");
  const cfg = buildConfig(config.deposit, config.riskPercent);

  if (!FUT_SECID_RE.test(cleanSecid)) {
    throw new Error("SECID должен содержать 2-10 латинских букв, цифр или дефис");
  }

  if (!["long", "short"].includes(side)) {
    throw new Error("Для фьючерса нужна сторона long или short");
  }

  if (price !== null && price <= 0) {
    throw new Error("Цена входа должна быть больше нуля");
  }

  if (stop <= 0) {
    throw new Error("Длина стопа должна быть больше нуля");
  }

  if (minstep <= 0 || stepprice <= 0) {
    throw new Error("MINSTEP и STEPPRICE должны быть больше нуля");
  }

  const stepsInStop = stop / minstep;
  const workingLot = cfg.riskSum / stepsInStop / stepprice;
  const quantity = Math.floor(workingLot);

  if (quantity <= 0) {
    throw new Error("Риск слишком мал для заданного стопа");
  }

  const riskRub = stepsInStop * stepprice * quantity;
  const riskPercentOfDeposit = 100 * (riskRub / cfg.deposit);
  const stopPrice = price == null ? null : side === "long" ? price - stop : price + stop;

  return {
    instrumentType: "future",
    side,
    secid: cleanSecid,
    entryPrice: price,
    stopPrice,
    stopPoints: stop,
    minstep,
    stepprice,
    stepsInStop,
    workingLot,
    quantity,
    margin: price == null ? null : price * quantity,
    riskRub,
    riskPercentOfDeposit,
    targetRiskPercent: cfg.riskPercent,
    targetRiskRub: cfg.riskSum,
  };
}

function calculateClosePnl(position, closePrice, quantityToClose) {
  const price = toFiniteNumber(closePrice, "Цена закрытия");
  const qty = Math.floor(toFiniteNumber(quantityToClose, "Количество"));

  if (price <= 0) {
    throw new Error("Цена закрытия должна быть больше нуля");
  }

  if (qty <= 0) {
    throw new Error("Количество закрытия должно быть больше нуля");
  }

  const entry = toFiniteNumber(position.entryPrice, "Цена входа");
  const direction = position.side === "short" ? -1 : 1;
  const pointValue = position.instrumentType === "future"
    ? toFiniteNumber(position.stepprice, "STEPPRICE") / toFiniteNumber(position.minstep, "MINSTEP")
    : 1;

  const pnl = (price - entry) * direction * qty * pointValue;
  return roundMoney(pnl);
}

function summarizePosition(position) {
  const closeEvents = Array.isArray(position.closeEvents) ? position.closeEvents : [];
  const closedQuantity = closeEvents.reduce((sum, event) => sum + Number(event.quantity || 0), 0);
  const realizedPnl = closeEvents.reduce((sum, event) => sum + Number(event.pnl || 0), 0);
  const remainingQuantity = Math.max(0, Number(position.quantity || 0) - closedQuantity);
  const status = remainingQuantity <= 0 ? "closed" : "open";

  return {
    closedQuantity,
    remainingQuantity,
    realizedPnl: roundMoney(realizedPnl),
    status,
  };
}

module.exports = {
  FUT_SECID_RE,
  buildConfig,
  calculateStockPosition,
  calculateFuturePosition,
  calculateClosePnl,
  summarizePosition,
  roundMoney,
};
