const { contextBridge, ipcRenderer } = require("electron");

contextBridge.exposeInMainWorld("riskApi", {
  getTickers: () => ipcRenderer.invoke("app:getTickers"),
  refreshTickers: () => ipcRenderer.invoke("app:refreshTickers"),
  getState: () => ipcRenderer.invoke("app:getState"),
  selectStorageDirectory: () => ipcRenderer.invoke("app:selectStorageDirectory"),
  resetStorageDirectory: () => ipcRenderer.invoke("app:resetStorageDirectory"),
  setConfig: (payload) => ipcRenderer.invoke("app:setConfig", payload),
  calculateTrade: (payload) => ipcRenderer.invoke("app:calculateTrade", payload),
  saveTrade: (payload) => ipcRenderer.invoke("app:saveTrade", payload),
  deleteTrade: (tradeId) => ipcRenderer.invoke("app:deleteTrade", tradeId),
  restoreTrade: (trade) => ipcRenderer.invoke("app:restoreTrade", trade),
  addClose: (payload) => ipcRenderer.invoke("app:addClose", payload),
  getFutureSpec: (secid) => ipcRenderer.invoke("app:getFutureSpec", secid),
  getMarketPrice: (payload) => ipcRenderer.invoke("app:getMarketPrice", payload),
});
