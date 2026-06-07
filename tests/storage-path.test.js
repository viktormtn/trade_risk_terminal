const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const {
  DATA_FILE_NAME,
  dataFilePathForDirectory,
  defaultDataFilePath,
  pathsEqual,
  readConfiguredDataFilePath,
  storageConfigPath,
  storageMeta,
  writeStorageConfig,
} = require("../electron/storage-path");

const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), "trade-risk-storage-"));

try {
  const userDataPath = path.join(tmpRoot, "user-data");
  const customDir = path.join(tmpRoot, "custom-data");
  const customDataPath = path.join(customDir, DATA_FILE_NAME);

  assert.equal(defaultDataFilePath(userDataPath), path.join(userDataPath, DATA_FILE_NAME));
  assert.equal(readConfiguredDataFilePath(userDataPath), defaultDataFilePath(userDataPath));
  assert.equal(dataFilePathForDirectory(customDir), customDataPath);

  const config = writeStorageConfig(userDataPath, customDataPath);
  assert.equal(config.dataFilePath, path.resolve(customDataPath));
  assert.equal(readConfiguredDataFilePath(userDataPath), path.resolve(customDataPath));
  assert.equal(fs.existsSync(storageConfigPath(userDataPath)), true);

  const meta = storageMeta(userDataPath, customDataPath);
  assert.equal(meta.storagePath, path.resolve(customDataPath));
  assert.equal(meta.storageDirectory, path.resolve(customDir));
  assert.equal(meta.isDefaultStorage, false);

  assert.equal(pathsEqual(customDataPath, path.resolve(customDataPath)), true);
  console.log("storage path tests passed");
} finally {
  fs.rmSync(tmpRoot, { recursive: true, force: true });
}
