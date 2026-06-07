const fs = require("node:fs");
const path = require("node:path");

const DATA_FILE_NAME = "risk-manager-data.json";
const STORAGE_CONFIG_FILE = "storage-config.json";

function normalizePath(filePath) {
  return path.resolve(String(filePath || ""));
}

function pathsEqual(left, right) {
  const leftPath = normalizePath(left);
  const rightPath = normalizePath(right);

  if (process.platform === "win32") {
    return leftPath.toLowerCase() === rightPath.toLowerCase();
  }

  return leftPath === rightPath;
}

function defaultDataFilePath(userDataPath) {
  return path.join(userDataPath, DATA_FILE_NAME);
}

function storageConfigPath(userDataPath) {
  return path.join(userDataPath, STORAGE_CONFIG_FILE);
}

function dataFilePathForDirectory(directoryPath) {
  if (!directoryPath) {
    throw new Error("Папка хранения не выбрана");
  }

  return path.join(normalizePath(directoryPath), DATA_FILE_NAME);
}

function readStorageConfig(userDataPath) {
  const configPath = storageConfigPath(userDataPath);

  if (!fs.existsSync(configPath)) {
    return {};
  }

  try {
    return JSON.parse(fs.readFileSync(configPath, "utf8"));
  } catch (error) {
    return {};
  }
}

function readConfiguredDataFilePath(userDataPath) {
  const config = readStorageConfig(userDataPath);
  const configuredPath = typeof config.dataFilePath === "string" ? config.dataFilePath.trim() : "";

  if (!configuredPath) {
    return defaultDataFilePath(userDataPath);
  }

  return normalizePath(configuredPath);
}

function writeStorageConfig(userDataPath, dataFilePath) {
  const configPath = storageConfigPath(userDataPath);
  fs.mkdirSync(path.dirname(configPath), { recursive: true });

  const payload = {
    dataFilePath: normalizePath(dataFilePath),
    updatedAt: new Date().toISOString(),
  };
  const tmpPath = `${configPath}.tmp`;
  fs.writeFileSync(tmpPath, JSON.stringify(payload, null, 2), "utf8");
  fs.renameSync(tmpPath, configPath);
  return payload;
}

function storageMeta(userDataPath, dataFilePath) {
  const normalizedDataPath = normalizePath(dataFilePath);
  const defaultPath = defaultDataFilePath(userDataPath);

  return {
    storagePath: normalizedDataPath,
    storageDirectory: path.dirname(normalizedDataPath),
    defaultStoragePath: defaultPath,
    storageConfigPath: storageConfigPath(userDataPath),
    isDefaultStorage: pathsEqual(normalizedDataPath, defaultPath),
  };
}

module.exports = {
  DATA_FILE_NAME,
  STORAGE_CONFIG_FILE,
  dataFilePathForDirectory,
  defaultDataFilePath,
  pathsEqual,
  readConfiguredDataFilePath,
  readStorageConfig,
  storageConfigPath,
  storageMeta,
  writeStorageConfig,
};
