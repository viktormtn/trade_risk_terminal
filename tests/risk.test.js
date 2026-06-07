const assert = require("node:assert/strict");
const {
  buildConfig,
  calculateStockPosition,
  calculateFuturePosition,
  calculateClosePnl,
  summarizePosition,
} = require("../src/risk");

const config = buildConfig(200000, 1);
assert.equal(config.riskSum, 2000);

const longStock = calculateStockPosition({
  side: "long",
  entryPrice: 300,
  stopPrice: 285,
  config,
});
assert.equal(longStock.quantity, 133);
assert.equal(longStock.riskRub, 1995);

const shortStock = calculateStockPosition({
  side: "short",
  entryPrice: 300,
  stopPrice: 315,
  config,
});
assert.equal(shortStock.quantity, 133);
assert.equal(shortStock.riskRub, 1995);

const future = calculateFuturePosition({
  secid: "MMZ5",
  side: "long",
  entryPrice: 5000,
  stopPoints: 200,
  spec: { minstep: 0.05, stepprice: 0.5 },
  config,
});
assert.equal(future.quantity, 1);
assert.equal(future.riskRub, 2000);
assert.equal(future.stopPrice, 4800);

const pnl = calculateClosePnl(longStock, 330, 10);
assert.equal(pnl, 300);

const position = {
  ...longStock,
  closeEvents: [{ quantity: 10, pnl: 300 }],
};
assert.deepEqual(summarizePosition(position), {
  closedQuantity: 10,
  remainingQuantity: 123,
  realizedPnl: 300,
  status: "open",
});

console.log("risk tests passed");
