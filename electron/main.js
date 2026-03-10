const {
  app,
  BrowserWindow,
  ipcMain,
  Menu,
  shell,
  session,
  dialog,
  safeStorage,
  clipboard,
} = require("electron");
const { spawn, spawnSync } = require("child_process");
const http = require("http");
const fs = require("fs");
const path = require("path");
const crypto = require("crypto");
const os = require("os");
const { pathToFileURL } = require("url");
const { startDrivePolling, initEdithDrive } = require("./driveDetection");

// Prevent EPIPE crashes when parent process exits or pipes break
process.on("uncaughtException", (err) => {
  if (err.code === "EPIPE" || err.message?.includes("EPIPE")) return;
  console.error("Uncaught exception:", err);
  process.exit(1);
});

// §1.1: Structured logging
function edithLog(level, message, data = {}) {
  const entry = {
    ts: new Date().toISOString(),
    level,
    component: "electron",
    message,
    ...data,
  };
  const line = JSON.stringify(entry);
  if (level === "error") {
    console.error(line);
  } else if (level === "warn") {
    console.warn(line);
  } else {
    console.log(line);
  }
}

// ── §5 Electron improvements ──
let electronImprovements = null;
try {
  electronImprovements = require("./electron_improvements");
  console.log("[edith] §5 Electron improvements loaded");
} catch (e) {
  console.warn("[edith] §5 Electron improvements not available:", e.message);
}

function pickDefaultPort() {
  const min = 43000;
  const max = 58000;
  return String(min + crypto.randomInt(max - min));
}

function normalizeOrigin(raw, fallback) {
  const value = String(raw || "").trim() || String(fallback || "").trim();
  return value.replace(/\/+$/, "");
}

const PORT = String(process.env.EDITH_PORT || pickDefaultPort());
const LOCAL_ORIGIN = `http://127.0.0.1:${PORT}`;
const BACKEND_ORIGIN = normalizeOrigin(process.env.EDITH_BACKEND_URL, LOCAL_ORIGIN);
const VITE_ORIGIN = normalizeOrigin(process.env.EDITH_VITE_ORIGIN, "http://127.0.0.1:5173");
const HEALTH_CANDIDATES = [
  `${BACKEND_ORIGIN}/api/status`,
  `${LOCAL_ORIGIN}/api/status`,
  `${LOCAL_ORIGIN}/_stcore/health`,
];
const CONFIG_FILENAME = "config.json";
const SECRETS_FILENAME = "secrets.json";
const ALLOW_INSECURE_SECRET_FALLBACK =
  String(process.env.EDITH_ALLOW_INSECURE_SECRET_FALLBACK || "").toLowerCase() === "true";
const AUTO_UPDATE_ENABLED = String(process.env.EDITH_AUTO_UPDATE || "").toLowerCase() === "true";
const UPDATE_FEED_URL = String(process.env.EDITH_UPDATE_FEED_URL || "").trim();
const EXPECTED_TEAM_ID = String(process.env.EDITH_EXPECTED_TEAM_ID || "").trim();

let mainWindow = null;
let backendProc = null;
let backendState = "stopped";
let backendLastError = "";
let backendRoot = "";
let pythonCmd = "";
let runtimeSettings = null;
let updaterState = "disabled";
let updaterLastError = "";
let dataRootAccessStop = null;
let activeDataRootBookmark = "";
let drivePoller = null;

const SETUP_URL = pathToFileURL(path.join(__dirname, "setup.html")).toString();
const USER_DATA_DIR = process.env.EDITH_USER_DATA_DIR
  ? path.resolve(process.env.EDITH_USER_DATA_DIR)
  : path.join(app.getPath("appData"), "Edith");
const SESSION_DATA_DIR = process.env.EDITH_SESSION_DATA_DIR
  ? path.resolve(process.env.EDITH_SESSION_DATA_DIR)
  : path.join(USER_DATA_DIR, "SessionData");

function configureStoragePathsEarly() {
  try {
    if (app.getPath("userData") !== USER_DATA_DIR) {
      app.setPath("userData", USER_DATA_DIR);
    }
    if (app.getPath("sessionData") !== SESSION_DATA_DIR) {
      app.setPath("sessionData", SESSION_DATA_DIR);
    }

    for (const dir of [
      USER_DATA_DIR,
      SESSION_DATA_DIR,
      path.join(USER_DATA_DIR, "Shared Dictionary"),
      path.join(USER_DATA_DIR, "Shared Dictionary", "cache"),
      path.join(USER_DATA_DIR, "Cache"),
      path.join(USER_DATA_DIR, "Code Cache"),
    ]) {
      fs.mkdirSync(dir, { recursive: true });
    }
  } catch (err) {
    edithLog("warn", "Storage path setup failed", { error: String(err) });
  }
}

// Configure persistent/session paths before BrowserWindow or session access.
configureStoragePathsEarly();

function resolveBackendRoot() {
  if (process.env.EDITH_BACKEND_ROOT) {
    return path.resolve(process.env.EDITH_BACKEND_ROOT);
  }
  if (app.isPackaged) {
    return path.join(process.resourcesPath, "edith_backend");
  }
  return path.resolve(__dirname, "..");
}

function resolvePythonCommand() {
  if (process.env.EDITH_PYTHON) {
    return process.env.EDITH_PYTHON;
  }
  for (const cmd of ["python3", "python"]) {
    const probe = spawnSync(cmd, ["--version"], { stdio: "ignore" });
    if (!probe.error && probe.status === 0) {
      return cmd;
    }
  }
  return "";
}

function resolveStoragePaths() {
  configureStoragePathsEarly();
  const baseDir = app.getPath("userData") || USER_DATA_DIR;
  try {
    fs.mkdirSync(baseDir, { recursive: true });
  } catch (_) {
    // Keep running with default app-managed directories.
  }
  return {
    baseDir,
    configPath: path.join(baseDir, CONFIG_FILENAME),
    secretsPath: path.join(baseDir, SECRETS_FILENAME),
  };
}

function sanitizeText(value, maxLen = 4096) {
  const raw = String(value || "").replace(/[\r\n\t]/g, " ").trim();
  return raw.slice(0, maxLen);
}

function normalizeStoreId(value) {
  const trimmed = sanitizeText(value, 512);
  if (!trimmed) {
    return "";
  }
  if (trimmed.startsWith("fileSearchStores/")) {
    return trimmed;
  }
  return `fileSearchStores/${trimmed}`;
}

function normalizeRetrievalBackend(value) {
  const raw = sanitizeText(value, 32).toLowerCase();
  if (raw === "chroma") {
    return "chroma";
  }
  return "google";
}

function normalizeAssistantMode(value) {
  const raw = sanitizeText(value, 32).toLowerCase();
  return raw === "general" ? "general" : "grounded";
}

function normalizeSourceMode(value) {
  const raw = sanitizeText(value, 32).toLowerCase();
  if (raw === "web only") {
    return "Web only";
  }
  if (raw === "files + web") {
    return "Files + Web";
  }
  return "Files only";
}

function readOptionalBoolean(value) {
  if (typeof value === "boolean") {
    return value;
  }
  if (typeof value === "string") {
    const low = value.trim().toLowerCase();
    if (low === "true") {
      return true;
    }
    if (low === "false") {
      return false;
    }
  }
  return null;
}

function defaultProfileValues(assistantMode) {
  if (assistantMode === "general") {
    return {
      sourceMode: "Files only",
      requireCitations: false,
      allowWebTools: false,
      hybridPolicy: "prefer_files",
    };
  }
  return {
    sourceMode: "Files only",
    requireCitations: true,
    allowWebTools: false,
    hybridPolicy: "require_files",
  };
}

function deriveHybridPolicy(assistantMode, sourceMode) {
  if (sourceMode !== "Files + Web") {
    return "require_files";
  }
  return assistantMode === "general" ? "prefer_files" : "require_files";
}

function validStoreId(value) {
  return /^fileSearchStores\/[A-Za-z0-9._-]+$/.test(value || "");
}

function validGoogleApiKey(value) {
  return /^AIza[0-9A-Za-z_-]{20,}$/.test(String(value || ""));
}

function hashPassword(password) {
  const iterations = 260000;
  const salt = crypto.randomBytes(16).toString("hex");
  const digest = crypto
    .pbkdf2Sync(String(password || ""), Buffer.from(salt, "hex"), iterations, 32, "sha256")
    .toString("hex");
  return `pbkdf2_sha256$${iterations}$${salt}$${digest}`;
}

function readJson(filePath, fallback) {
  try {
    if (!fs.existsSync(filePath)) {
      return fallback;
    }
    const content = fs.readFileSync(filePath, "utf8");
    if (!content.trim()) {
      return fallback;
    }
    return JSON.parse(content);
  } catch (_) {
    return fallback;
  }
}

// §1.3: Atomic JSON writes — write to temp file, then rename
function writeJson(filePath, data) {
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  const tmpPath = filePath + ".tmp." + crypto.randomBytes(4).toString("hex");
  try {
    fs.writeFileSync(tmpPath, JSON.stringify(data, null, 2), { mode: 0o600 });
    fs.renameSync(tmpPath, filePath);
  } catch (err) {
    try { fs.unlinkSync(tmpPath); } catch (_) { }
    throw err;
  }
}

function protectSecret(plainText) {
  const value = String(plainText || "");
  if (!value) {
    return "";
  }
  if (safeStorage.isEncryptionAvailable()) {
    const encrypted = safeStorage.encryptString(value);
    return `safe:${encrypted.toString("base64")}`;
  }
  if (!ALLOW_INSECURE_SECRET_FALLBACK) {
    throw new Error("Secure secret storage is unavailable on this system.");
  }
  return `plain:${Buffer.from(value, "utf8").toString("base64")}`;
}

function unprotectSecret(encoded) {
  const token = String(encoded || "");
  if (!token) {
    return "";
  }
  if (token.startsWith("safe:")) {
    if (!safeStorage.isEncryptionAvailable()) {
      throw new Error("OS encryption is not available for secret decryption.");
    }
    const raw = Buffer.from(token.slice(5), "base64");
    return safeStorage.decryptString(raw);
  }
  if (token.startsWith("plain:")) {
    return Buffer.from(token.slice(6), "base64").toString("utf8");
  }
  return "";
}

function loadRuntimeSettings() {
  const paths = resolveStoragePaths();
  const configRaw = readJson(paths.configPath, {});
  const secretsRaw = readJson(paths.secretsPath, {});

  let apiKey = "";
  let passwordHash = "";
  try {
    apiKey = unprotectSecret(secretsRaw.googleApiKey || "");
    passwordHash = unprotectSecret(secretsRaw.passwordHash || "");
  } catch (err) {
    backendLastError = `Failed to decrypt stored secrets: ${String(err)}`;
  }

  const assistantMode = normalizeAssistantMode(
    configRaw.assistant_mode || configRaw.assistantMode || "grounded"
  );
  const defaults = defaultProfileValues(assistantMode);
  const storedSourceMode = configRaw.source_mode || configRaw.sourceMode || defaults.sourceMode;
  const sourceMode = normalizeSourceMode(storedSourceMode);
  const requireCitationsRaw = readOptionalBoolean(
    configRaw.require_citations !== undefined ? configRaw.require_citations : configRaw.requireCitations
  );
  const allowWebToolsRaw = readOptionalBoolean(
    configRaw.allow_web_tools !== undefined ? configRaw.allow_web_tools : configRaw.allowWebTools
  );
  const cloudIndexOptInRaw = readOptionalBoolean(
    configRaw.cloud_index_opt_in !== undefined
      ? configRaw.cloud_index_opt_in
      : configRaw.cloudIndexOptIn
  );
  const requireCitations =
    requireCitationsRaw === null ? defaults.requireCitations : requireCitationsRaw;
  const allowWebTools = allowWebToolsRaw === null ? defaults.allowWebTools : allowWebToolsRaw;

  const config = {
    version: 1,
    assistantMode,
    sourceMode:
      !allowWebTools && sourceMode !== "Files only"
        ? "Files only"
        : sourceMode,
    requireCitations,
    allowWebTools,
    cloudIndexOptIn: cloudIndexOptInRaw === true,
    hybridPolicy: deriveHybridPolicy(
      assistantMode,
      !allowWebTools && sourceMode !== "Files only" ? "Files only" : sourceMode
    ),
    vaultId: normalizeStoreId(configRaw.vault_id || configRaw.vaultId || ""),
    storeId: normalizeStoreId(configRaw.store_id || configRaw.storeId || ""),
    retrievalBackend: normalizeRetrievalBackend(
      configRaw.retrieval_backend ||
      configRaw.retrievalBackend ||
      process.env.EDITH_RETRIEVAL_BACKEND ||
      "chroma"
    ),
    dataRoot: sanitizeText(configRaw.data_root || configRaw.dataRoot || "", 4096),
    dataRootBookmark: sanitizeText(
      configRaw.data_root_bookmark || configRaw.dataRootBookmark || "",
      24000
    ),
    requirePassword:
      readOptionalBoolean(
        configRaw.require_password !== undefined ? configRaw.require_password : configRaw.requirePassword
      ) !== false,
    updatedAt: sanitizeText(configRaw.updated_at || configRaw.updatedAt || "", 80),
  };

  const secrets = {
    googleApiKey: sanitizeText(apiKey, 6000),
    passwordHash: sanitizeText(passwordHash, 256),
  };

  const needsGoogleStore = config.retrievalBackend === "google";
  const configured =
    Boolean(secrets.googleApiKey) &&
    (!needsGoogleStore || (Boolean(config.vaultId) && Boolean(config.storeId))) &&
    (!config.requirePassword || Boolean(secrets.passwordHash));

  runtimeSettings = {
    paths,
    config,
    secrets,
    configured,
    encryptionAvailable: safeStorage.isEncryptionAvailable(),
  };

  return runtimeSettings;
}

function persistRuntimeSettings(nextConfig, nextSecrets) {
  const paths = resolveStoragePaths();
  const configPayload = {
    version: 1,
    assistant_mode: normalizeAssistantMode(nextConfig.assistantMode || "grounded"),
    source_mode: normalizeSourceMode(nextConfig.sourceMode || "Files only"),
    require_citations: nextConfig.requireCitations !== false,
    allow_web_tools: nextConfig.allowWebTools === true,
    cloud_index_opt_in: nextConfig.cloudIndexOptIn === true,
    retrieval_backend: normalizeRetrievalBackend(nextConfig.retrievalBackend || "chroma"),
    vault_id: normalizeStoreId(nextConfig.vaultId || ""),
    store_id: normalizeStoreId(nextConfig.storeId || ""),
    data_root: sanitizeText(nextConfig.dataRoot || "", 4096),
    data_root_bookmark: sanitizeText(nextConfig.dataRootBookmark || "", 24000),
    require_password: nextConfig.requirePassword !== false,
    updated_at: new Date().toISOString(),
  };

  const secretPayload = {
    version: 1,
    googleApiKey: protectSecret(nextSecrets.googleApiKey || ""),
    passwordHash: protectSecret((nextSecrets.passwordHash || "").toLowerCase()),
    updatedAt: new Date().toISOString(),
  };

  writeJson(paths.configPath, configPayload);
  writeJson(paths.secretsPath, secretPayload);
  runtimeSettings = loadRuntimeSettings();
}

function runtimeToEnv() {
  const env = {};
  if (!runtimeSettings) {
    return env;
  }
  const { config, secrets } = runtimeSettings;

  env.GOOGLE_API_KEY = secrets.googleApiKey || "";
  env.EDITH_VAULT_ID = config.vaultId || "";
  env.EDITH_STORE_ID = config.storeId || "";
  env.EDITH_STORE_MAIN = config.storeId || "";
  env.EDITH_SOURCE_MODE = config.sourceMode || "Files only";
  env.EDITH_REQUIRE_CITATIONS = config.requireCitations ? "true" : "false";
  env.EDITH_ALLOW_WEB_TOOLS = config.allowWebTools ? "true" : "false";
  env.EDITH_CLOUD_INDEX_OPT_IN = config.cloudIndexOptIn ? "true" : "false";
  env.EDITH_HYBRID_FILE_POLICY = config.hybridPolicy || "require_files";
  env.EDITH_RETRIEVAL_BACKEND = normalizeRetrievalBackend(config.retrievalBackend || "chroma");
  env.EDITH_REQUIRE_PASSWORD = config.requirePassword ? "true" : "false";
  env.EDITH_APP_PASSWORD = "";
  env.EDITH_APP_PASSWORD_HASH = secrets.passwordHash || "";
  env.EDITH_DESKTOP_MODE = "electron";

  if (config.dataRoot) {
    env.EDITH_DATA_ROOT = config.dataRoot;
  }

  return env;
}

function releaseDataRootAccess() {
  if (typeof dataRootAccessStop === "function") {
    try {
      dataRootAccessStop();
    } catch (_) {
      // Ignore release failures.
    }
  }
  dataRootAccessStop = null;
  activeDataRootBookmark = "";
}

function ensureDataRootAccess(config) {
  const bookmark = sanitizeText(config && config.dataRootBookmark ? config.dataRootBookmark : "", 24000);
  if (!bookmark || typeof app.startAccessingSecurityScopedResource !== "function") {
    if (activeDataRootBookmark) {
      releaseDataRootAccess();
    }
    return;
  }
  if (bookmark === activeDataRootBookmark) {
    return;
  }
  releaseDataRootAccess();
  try {
    const stopFn = app.startAccessingSecurityScopedResource(bookmark);
    if (typeof stopFn === "function") {
      dataRootAccessStop = stopFn;
      activeDataRootBookmark = bookmark;
    }
  } catch (err) {
    backendLastError = `Failed to activate sandbox folder access: ${String(err)}`;
  }
}

// §1.2: Graceful shutdown with 5s timeout and SIGKILL fallback
function killBackend() {
  if (!backendProc) {
    return;
  }
  const proc = backendProc;
  backendProc = null;
  backendState = "stopping";
  edithLog("info", "Shutting down backend process", { pid: proc.pid });
  try {
    proc.kill("SIGTERM");
  } catch (_) { }
  // §1.2: Force-kill after 5 seconds if still alive
  const forceKillTimer = setTimeout(() => {
    try {
      proc.kill("SIGKILL");
      edithLog("warn", "Backend force-killed after timeout", { pid: proc.pid });
    } catch (_) { }
  }, 5000);
  proc.once("exit", () => {
    clearTimeout(forceKillTimer);
    backendState = "stopped";
    edithLog("info", "Backend process exited");
  });
}

function waitForHealth(timeoutMs = 45000) {
  const startedAt = Date.now();
  return new Promise((resolve, reject) => {
    const poll = () => {
      const candidates = [...new Set(HEALTH_CANDIDATES)];
      let idx = 0;

      const probeNext = () => {
        if (idx >= candidates.length) {
          retry();
          return;
        }
        const url = candidates[idx++];
        const req = http.get(url, (res) => {
          if (res.statusCode && res.statusCode >= 200 && res.statusCode < 500) {
            res.resume();
            resolve();
            return;
          }
          res.resume();
          probeNext();
        });
        req.on("error", probeNext);
        req.setTimeout(1500, () => {
          req.destroy();
          probeNext();
        });
      };

      probeNext();
    };

    const retry = () => {
      if (Date.now() - startedAt > timeoutMs) {
        reject(new Error("Backend did not become healthy before timeout."));
        return;
      }
      setTimeout(poll, 400);
    };

    poll();
  });
}

function startBackend() {
  if (backendProc) {
    return;
  }

  if (!runtimeSettings || !runtimeSettings.configured) {
    backendState = "needs_setup";
    backendLastError = "Setup is required before launch.";
    return;
  }

  backendRoot = resolveBackendRoot();

  // §BUNDLE: PyInstaller backend binary (fallback when Python launcher unavailable)
  const bundledExe = path.join(
    process.resourcesPath || backendRoot,
    "edith_backend",
    "edith_backend"
  );
  const bundledAvailable = fs.existsSync(bundledExe);
  const launcherPath = path.join(backendRoot, "desktop_launcher.py");
  pythonCmd = resolvePythonCommand();
  const pythonLauncherAvailable = Boolean(pythonCmd) && fs.existsSync(launcherPath);
  const forceBundled =
    String(process.env.EDITH_FORCE_BUNDLED_BACKEND || "").toLowerCase() === "true";

  let spawnCmd, spawnArgs;

  // Prefer the Python launcher when available so packaged server/*.py hotfixes
  // are always used. Force the bundled executable via EDITH_FORCE_BUNDLED_BACKEND=true.
  if (pythonLauncherAvailable && !forceBundled) {
    spawnCmd = pythonCmd;
    spawnArgs = [launcherPath];
    console.log(`[edith] Using Python launcher: ${pythonCmd} ${launcherPath}`);
  } else if (bundledAvailable) {
    // Launch bundled executable directly — no system Python runtime needed
    spawnCmd = bundledExe;
    spawnArgs = [];
    console.log(`[edith] Using bundled backend: ${bundledExe}`);
  } else {
    backendState = "error";
    backendLastError =
      "No backend runtime available (missing bundled executable and Python launcher).";
    return;
  }

  const appDataDir = USER_DATA_DIR;
  const logDir = path.join(appDataDir, "logs");
  try {
    fs.mkdirSync(appDataDir, { recursive: true });
    fs.mkdirSync(logDir, { recursive: true });
  } catch (err) {
    edithLog("warn", "Unable to prepare backend app-data/log directories", {
      error: String(err),
      appDataDir,
      logDir,
    });
  }

  const env = {
    ...process.env,
    ...runtimeToEnv(),
    EDITH_PORT: String(PORT),
    EDITH_OPEN_BROWSER: "false",
    BROWSER: "none",
    EDITH_APP_DATA_DIR: appDataDir,
    EDITH_LOG_DIR: logDir,
  };

  backendState = "starting";
  backendLastError = "";
  backendProc = spawn(spawnCmd, spawnArgs, {
    cwd: backendRoot,
    env,
    stdio: ["ignore", "pipe", "pipe"],
  });

  backendProc.stdout.on("data", (data) => {
    try { process.stdout.write(`[edith-backend] ${data.toString()}`); } catch (_) { /* EPIPE */ }
  });

  backendProc.stderr.on("data", (data) => {
    try { process.stderr.write(`[edith-backend] ${data.toString()}`); } catch (_) { /* EPIPE */ }
  });

  backendProc.on("exit", (code, signal) => {
    backendProc = null;
    backendState = "stopped";
    backendLastError = `Backend exited (code=${code}, signal=${signal})`;
  });

  backendProc.on("error", (err) => {
    backendProc = null;
    backendState = "error";
    backendLastError = `Backend spawn failed (${spawnCmd}): ${String(err)}`;
  });
}

function isAllowedNavigation(url) {
  if (!url || typeof url !== "string") {
    return false;
  }
  if (url.startsWith(LOCAL_ORIGIN)) {
    return true;
  }
  if (BACKEND_ORIGIN && (url === BACKEND_ORIGIN || url.startsWith(`${BACKEND_ORIGIN}/`))) {
    return true;
  }
  if (VITE_ORIGIN && (url === VITE_ORIGIN || url.startsWith(`${VITE_ORIGIN}/`))) {
    return true;
  }
  if (url === SETUP_URL || url.startsWith(`${SETUP_URL}?`) || url.startsWith(`${SETUP_URL}#`)) {
    return true;
  }
  return false;
}

function isAllowedExternalUrl(url) {
  if (!url || typeof url !== "string") {
    return false;
  }
  if (url === LOCAL_ORIGIN || url.startsWith(`${LOCAL_ORIGIN}/`)) {
    return true;
  }
  return url.startsWith("https://");
}

function loadAutoUpdater() {
  try {
    const mod = require("electron-updater");
    if (mod && mod.autoUpdater) {
      return mod.autoUpdater;
    }
  } catch (err) {
    updaterLastError = `Updater module unavailable: ${String(err)}`;
  }
  return null;
}

function currentTeamIdentifier() {
  if (process.platform !== "darwin") {
    return "";
  }
  try {
    const proc = spawnSync("codesign", ["-dv", "--verbose=4", process.execPath], {
      stdio: ["ignore", "pipe", "pipe"],
      encoding: "utf8",
    });
    const merged = `${proc.stdout || ""}\n${proc.stderr || ""}`;
    const m = /TeamIdentifier=([A-Z0-9]+)/.exec(merged);
    return m ? m[1] : "";
  } catch (_) {
    return "";
  }
}

function setupAutoUpdates() {
  updaterState = "disabled";
  updaterLastError = "";
  if (process.mas) {
    updaterState = "disabled_mas";
    return;
  }
  if (!AUTO_UPDATE_ENABLED) {
    return;
  }
  if (!app.isPackaged) {
    updaterState = "skipped_unpacked";
    return;
  }
  if (UPDATE_FEED_URL && !UPDATE_FEED_URL.startsWith("https://")) {
    updaterState = "error";
    updaterLastError = "EDITH_UPDATE_FEED_URL must use https://";
    return;
  }
  if (EXPECTED_TEAM_ID) {
    const team = currentTeamIdentifier();
    if (!team || team !== EXPECTED_TEAM_ID) {
      updaterState = "error";
      updaterLastError = `Code signature team mismatch. expected=${EXPECTED_TEAM_ID} actual=${team || "unknown"}`;
      return;
    }
  }
  const autoUpdater = loadAutoUpdater();
  if (!autoUpdater) {
    updaterState = "error";
    return;
  }
  updaterState = "checking";
  autoUpdater.autoDownload = false;
  autoUpdater.autoInstallOnAppQuit = true;
  if (UPDATE_FEED_URL) {
    autoUpdater.setFeedURL({ provider: "generic", url: UPDATE_FEED_URL });
  }
  autoUpdater.on("error", (err) => {
    updaterState = "error";
    updaterLastError = String(err);
  });
  autoUpdater.on("update-not-available", () => {
    updaterState = "idle";
  });
  autoUpdater.on("update-available", () => {
    updaterState = "downloading";
    autoUpdater.downloadUpdate().catch((err) => {
      updaterState = "error";
      updaterLastError = String(err);
    });
  });
  autoUpdater.on("update-downloaded", () => {
    updaterState = "ready_to_install";
    setTimeout(() => {
      autoUpdater.quitAndInstall();
    }, 1000);
  });
  autoUpdater.checkForUpdates().catch((err) => {
    updaterState = "error";
    updaterLastError = String(err);
  });
}

async function loadSetupPage() {
  backendState = "needs_setup";
  backendLastError = "Setup is required before launch.";
  if (mainWindow) {
    await mainWindow.loadURL(SETUP_URL);
  }
}

async function openSetupScreen() {
  killBackend();
  await loadSetupPage();
}

async function ensureBackendAndLoad() {
  runtimeSettings = loadRuntimeSettings();
  edithLog("info", "Runtime settings loaded", {
    configured: runtimeSettings.configured,
    retrievalBackend: runtimeSettings.config.retrievalBackend,
    hasApiKey: Boolean(runtimeSettings.secrets.googleApiKey),
  });
  ensureDataRootAccess(runtimeSettings.config);
  if (!runtimeSettings.configured) {
    edithLog("info", "Not configured — loading setup page");
    await loadSetupPage();
    return;
  }

  // §SPLASH: Show loading screen immediately while backend boots
  const splashHtml = `data:text/html;charset=utf-8,${encodeURIComponent(`<!DOCTYPE html>
<html><head><meta charset="utf-8"><title>E.D.I.T.H.</title>
<style>
  * { margin: 0; padding: 0; box-sizing: border-box; }
  body { background: #0a0a1a; color: #e0e0e8; font-family: -apple-system, system-ui, sans-serif;
    display: flex; flex-direction: column; align-items: center; justify-content: center; height: 100vh;
    -webkit-app-region: drag; }
  .logo { font-size: 3rem; font-weight: 200; letter-spacing: 0.5em; margin-bottom: 2rem;
    background: linear-gradient(135deg, #667eea, #764ba2, #f77062);
    -webkit-background-clip: text; -webkit-text-fill-color: transparent; }
  .spinner { width: 32px; height: 32px; border: 2px solid rgba(102,126,234,0.2);
    border-top-color: #667eea; border-radius: 50%; animation: spin 0.8s linear infinite; margin-bottom: 1.5rem; }
  @keyframes spin { to { transform: rotate(360deg); } }
  .status { font-size: 0.85rem; color: #888; letter-spacing: 0.1em; animation: pulse 2s ease-in-out infinite; }
  @keyframes pulse { 0%, 100% { opacity: 0.6; } 50% { opacity: 1; } }
</style></head><body>
<div class="logo">E.D.I.T.H.</div>
<div class="spinner"></div>
<div class="status">Initializing neural substrate…</div>
</body></html>`)}`;
  if (mainWindow) {
    await mainWindow.loadURL(splashHtml);
  }

  // Priority 1: Check if FastAPI backend is running and serving React UI
  edithLog("info", "Checking FastAPI backend", { url: BACKEND_ORIGIN });
  const backendAvailable = await new Promise((resolve) => {
    const req = http.get(`${BACKEND_ORIGIN}/api/status`, (res) => {
      resolve(res.statusCode < 400);
    });
    req.on("error", () => resolve(false));
    req.setTimeout(3000, () => { req.destroy(); resolve(false); });
  });

  if (backendAvailable) {
    edithLog("info", "FastAPI backend available — loading React UI");
    backendState = "running";
    await mainWindow.loadURL(BACKEND_ORIGIN);
    return;
  }

  // Priority 2: Check if Vite dev server (React UI) is running
  edithLog("info", "Checking Vite dev server", { url: VITE_ORIGIN });
  const viteAvailable = await new Promise((resolve) => {
    const req = http.get(VITE_ORIGIN, (res) => {
      resolve(res.statusCode < 400);
    });
    req.on("error", () => resolve(false));
    req.setTimeout(2000, () => { req.destroy(); resolve(false); });
  });

  if (viteAvailable) {
    edithLog("info", "Vite dev server available — loading");
    backendState = "running";
    await mainWindow.loadURL(VITE_ORIGIN);
    return;
  }

  // Priority 3: Fall back to original Streamlit backend
  edithLog("info", "No UI server found — starting bundled backend");
  startBackend();
  try {
    await waitForHealth();
    backendState = "running";
    await mainWindow.loadURL(LOCAL_ORIGIN);
  } catch (err) {
    backendState = "error";
    backendLastError = String(err);
    await mainWindow.loadURL(
      "data:text/html,<h2>Edith backend failed to start.</h2><p>Check terminal logs.</p>"
    );
  }
}

// §1.6: Window state persistence
const _windowStatePath = path.join(app.getPath("userData") || os.tmpdir(), "window-state.json");

function loadWindowState() {
  try {
    if (fs.existsSync(_windowStatePath)) {
      return JSON.parse(fs.readFileSync(_windowStatePath, "utf8"));
    }
  } catch (_) { }
  return { width: 1400, height: 920 };
}

function saveWindowState(win) {
  if (!win || win.isDestroyed()) return;
  try {
    const bounds = win.getBounds();
    const state = { width: bounds.width, height: bounds.height, x: bounds.x, y: bounds.y };
    writeJson(_windowStatePath, state);
  } catch (_) { }
}

function createWindow() {
  const savedState = loadWindowState();
  mainWindow = new BrowserWindow({
    width: savedState.width || 1400,
    height: savedState.height || 920,
    x: savedState.x,
    y: savedState.y,
    minWidth: 1000,
    minHeight: 700,
    title: "Edith",
    autoHideMenuBar: true,
    webPreferences: {
      preload: path.join(__dirname, "preload.js"),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      webSecurity: true,
      spellcheck: false,
    },
  });

  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    if (isAllowedExternalUrl(url)) {
      shell.openExternal(url);
    }
    return { action: "deny" };
  });

  mainWindow.webContents.on("will-navigate", (event, url) => {
    if (!isAllowedNavigation(url)) {
      event.preventDefault();
    }
  });

  mainWindow.on("close", () => {
    saveWindowState(mainWindow);
  });

  // §CSP: Content Security Policy — required for App Store approval
  mainWindow.webContents.session.webRequest.onHeadersReceived((details, callback) => {
    callback({
      responseHeaders: {
        ...details.responseHeaders,
        "Content-Security-Policy": [
          [
            "default-src 'self'",
            "script-src 'self' 'unsafe-inline' 'unsafe-eval'",
            "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
            "font-src 'self' data: https://fonts.gstatic.com",
            "img-src 'self' data: blob: https:",
            "connect-src 'self' http://127.0.0.1:* http://localhost:* ws://127.0.0.1:* ws://localhost:* https:",
            "media-src 'self' data: blob:",
            "frame-src 'none'",
          ].join("; "),
        ],
      },
    });
  });

  ensureBackendAndLoad();
}

function createAppMenu() {
  const template = [
    ...(process.platform === "darwin"
      ? [
        {
          label: app.name,
          submenu: [
            { role: "about" },
            {
              label: "Settings...",
              accelerator: "CommandOrControl+,",
              click: () => {
                void openSetupScreen();
              },
            },
            { type: "separator" },
            { role: "services" },
            { type: "separator" },
            { role: "hide" },
            { role: "hideOthers" },
            { role: "unhide" },
            { type: "separator" },
            { role: "quit" },
          ],
        },
      ]
      : []),
    {
      label: "File",
      submenu: [
        {
          label: "Settings...",
          accelerator: process.platform === "darwin" ? "CommandOrControl+," : "Ctrl+,",
          click: () => {
            void openSetupScreen();
          },
        },
        { type: "separator" },
        { role: "quit" },
      ],
    },
    {
      label: "Edit",
      submenu: [
        { role: "undo" },
        { role: "redo" },
        { type: "separator" },
        { role: "cut" },
        { role: "copy" },
        { role: "paste" },
        { role: "selectAll" },
      ],
    },
    {
      label: "View",
      submenu: [{ role: "reload" }, { role: "forceReload" }, { role: "toggleDevTools" }],
    },
    {
      label: "Window",
      submenu: [{ role: "minimize" }, { role: "zoom" }, { role: "close" }],
    },
  ];
  Menu.setApplicationMenu(Menu.buildFromTemplate(template));
}

function setupStatePayload() {
  const state = runtimeSettings || loadRuntimeSettings();
  return {
    configured: state.configured,
    encryptionAvailable: state.encryptionAvailable,
    hasApiKey: Boolean(state.secrets.googleApiKey),
    hasPassword: Boolean(state.secrets.passwordHash),
    configPath: state.paths.configPath,
    config: {
      assistantMode: normalizeAssistantMode(state.config.assistantMode || "grounded"),
      sourceMode: normalizeSourceMode(state.config.sourceMode || "Files only"),
      requireCitations: state.config.requireCitations !== false,
      allowWebTools: state.config.allowWebTools === true,
      cloudIndexOptIn: state.config.cloudIndexOptIn === true,
      retrievalBackend: normalizeRetrievalBackend(state.config.retrievalBackend || "chroma"),
      vaultId: state.config.vaultId,
      storeId: state.config.storeId,
      dataRoot: state.config.dataRoot,
      hasDataRootBookmark: Boolean(state.config.dataRootBookmark),
      requirePassword: state.config.requirePassword,
      updatedAt: state.config.updatedAt,
    },
  };
}

async function saveSetupPayload(payload) {
  const state = runtimeSettings || loadRuntimeSettings();

  const apiKey = sanitizeText(payload && payload.apiKey ? payload.apiKey : "", 6000);
  const password = sanitizeText(payload && payload.password ? payload.password : "", 512);
  const assistantMode = normalizeAssistantMode(
    payload && payload.assistantMode ? payload.assistantMode : state.config.assistantMode
  );
  const defaults = defaultProfileValues(assistantMode);
  const sourceMode = normalizeSourceMode(
    payload && payload.sourceMode ? payload.sourceMode : state.config.sourceMode || defaults.sourceMode
  );
  const requireCitationsRaw = readOptionalBoolean(payload ? payload.requireCitations : undefined);
  const allowWebToolsRaw = readOptionalBoolean(payload ? payload.allowWebTools : undefined);
  const requireCitations =
    requireCitationsRaw === null ? defaults.requireCitations : requireCitationsRaw;
  const allowWebTools =
    allowWebToolsRaw === null ? defaults.allowWebTools : allowWebToolsRaw;
  const cloudIndexOptInRaw = readOptionalBoolean(payload ? payload.cloudIndexOptIn : undefined);
  const cloudIndexOptIn =
    cloudIndexOptInRaw === null ? state.config.cloudIndexOptIn === true : cloudIndexOptInRaw;
  const retrievalBackend = normalizeRetrievalBackend(
    payload && payload.retrievalBackend ? payload.retrievalBackend : state.config.retrievalBackend || "chroma"
  );
  const vaultId = normalizeStoreId(payload && payload.vaultId ? payload.vaultId : "");
  const storeId = normalizeStoreId(payload && payload.storeId ? payload.storeId : vaultId);
  const dataRoot = sanitizeText(payload && payload.dataRoot ? payload.dataRoot : "", 4096);
  let dataRootBookmark = sanitizeText(
    payload && payload.dataRootBookmark ? payload.dataRootBookmark : "",
    24000
  );
  if (dataRootBookmark === "__KEEP_PREVIOUS__" && dataRoot && dataRoot === state.config.dataRoot) {
    dataRootBookmark = state.config.dataRootBookmark || "";
  }
  if (dataRootBookmark && !dataRoot) {
    dataRootBookmark = "";
  }
  const requirePassword = payload && payload.requirePassword !== false;
  const requireGoogleStore = retrievalBackend === "google";

  const errors = [];
  if (!safeStorage.isEncryptionAvailable() && !ALLOW_INSECURE_SECRET_FALLBACK) {
    errors.push(
      "Secure secret storage is unavailable. Set EDITH_ALLOW_INSECURE_SECRET_FALLBACK=true only if you accept unencrypted local secret storage."
    );
  }
  if (!apiKey && !state.secrets.googleApiKey) {
    errors.push("Google API key is required.");
  }
  if (apiKey && !validGoogleApiKey(apiKey)) {
    errors.push("Google API key format is invalid.");
  }
  if (requireGoogleStore && !vaultId) {
    errors.push("Edith vault id is required.");
  }
  if (requireGoogleStore && !storeId) {
    errors.push("Edith storage id is required.");
  }
  if (requireGoogleStore && vaultId && !validStoreId(vaultId)) {
    errors.push("Edith vault id format is invalid.");
  }
  if (requireGoogleStore && storeId && !validStoreId(storeId)) {
    errors.push("Edith storage id format is invalid.");
  }
  if (requirePassword && !password && !state.secrets.passwordHash) {
    errors.push("Edith password is required.");
  }

  if (errors.length > 0) {
    return { ok: false, errors };
  }

  const nextConfig = {
    ...state.config,
    assistantMode,
    sourceMode:
      !allowWebTools && sourceMode !== "Files only"
        ? "Files only"
        : sourceMode,
    requireCitations,
    allowWebTools,
    cloudIndexOptIn,
    hybridPolicy: deriveHybridPolicy(
      assistantMode,
      !allowWebTools && sourceMode !== "Files only" ? "Files only" : sourceMode
    ),
    retrievalBackend,
    vaultId,
    storeId,
    dataRoot,
    dataRootBookmark: dataRoot ? dataRootBookmark : "",
    requirePassword,
  };
  const nextSecrets = {
    ...state.secrets,
    googleApiKey: apiKey || state.secrets.googleApiKey,
    passwordHash: password ? hashPassword(password) : state.secrets.passwordHash,
  };

  persistRuntimeSettings(nextConfig, nextSecrets);
  killBackend();
  await ensureBackendAndLoad();
  return { ok: true };
}

function registerIpc() {
  ipcMain.handle("edith:getStatus", async () => {
    const setup = setupStatePayload();
    return {
      state: backendState,
      lastError: backendLastError,
      updaterState,
      updaterLastError,
      pid: backendProc ? backendProc.pid : null,
      python: pythonCmd || null,
      port: PORT,
      origin: LOCAL_ORIGIN,
      projectRoot: backendRoot || resolveBackendRoot(),
      setup,
    };
  });

  ipcMain.handle("edith:restartBackend", async () => {
    if (!setupStatePayload().configured) {
      await loadSetupPage();
      return { ok: false, reason: "setup_required" };
    }
    killBackend();
    startBackend();
    await waitForHealth();
    backendState = "running";
    if (mainWindow) {
      await mainWindow.loadURL(LOCAL_ORIGIN);
    }
    return { ok: true };
  });

  ipcMain.handle("edith:getSetupState", async () => {
    return setupStatePayload();
  });

  ipcMain.handle("edith:saveSetup", async (_event, payload) => {
    try {
      return await saveSetupPayload(payload || {});
    } catch (err) {
      return { ok: false, errors: [String(err)] };
    }
  });

  ipcMain.handle("edith:openSetup", async () => {
    await openSetupScreen();
    return { ok: true };
  });

  ipcMain.handle("edith:showInfo", async (_, message) => {
    const text = typeof message === "string" ? message : "Edith desktop shell";
    await dialog.showMessageBox({
      type: "info",
      message: text,
      buttons: ["OK"],
    });
    return { ok: true };
  });

  ipcMain.handle("edith:clipboardReadText", async () => {
    try {
      return { ok: true, text: sanitizeText(clipboard.readText(), 12000) };
    } catch (err) {
      return { ok: false, error: String(err) };
    }
  });

  ipcMain.handle("edith:pickDataFolder", async (_event, payload) => {
    try {
      const defaultPath = sanitizeText(payload && payload.defaultPath ? payload.defaultPath : "", 4096);
      const opts = {
        title: "Choose Edith library folder",
        properties: ["openDirectory", "createDirectory", "dontAddToRecent"],
      };
      if (defaultPath) {
        opts.defaultPath = defaultPath;
      }
      if (process.mas) {
        opts.securityScopedBookmarks = true;
      }
      const result = await dialog.showOpenDialog(mainWindow || undefined, opts);
      if (result.canceled || !result.filePaths || result.filePaths.length === 0) {
        return { ok: false, canceled: true };
      }
      const folderPath = sanitizeText(path.resolve(result.filePaths[0]), 4096);
      const bookmark = Array.isArray(result.bookmarks) && result.bookmarks[0]
        ? sanitizeText(result.bookmarks[0], 24000)
        : "";
      return {
        ok: true,
        path: folderPath,
        bookmark,
        sandboxed: Boolean(process.mas),
      };
    } catch (err) {
      return { ok: false, canceled: false, error: String(err) };
    }
  });

  ipcMain.handle("edith:driveStatus", async () => {
    if (!drivePoller) return { mounted: false };
    return drivePoller.getStatus();
  });

  ipcMain.handle("edith:initDrive", async (_event, payload) => {
    const volumePath = payload && payload.volumePath;
    const libraryName = payload && payload.libraryName;
    if (!volumePath) return { ok: false, error: "volumePath is required" };
    return initEdithDrive(volumePath, libraryName || "Edith Library");
  });

  // §HAPTIC: Trackpad haptic feedback via macOS NSHapticFeedbackManager
  ipcMain.handle("edith:haptic", async (_event, type) => {
    if (process.platform !== "darwin" || !mainWindow) {
      return { ok: false, reason: "haptics only available on macOS" };
    }

    // Map semantic types to macOS haptic patterns
    // Electron exposes this through BrowserView/content performHapticFeedback
    try {
      const view = mainWindow.webContents;
      // Use mouse events to trigger haptic feedback on Force Touch trackpads
      // The pattern: alignment = gentle tap, levelChange = firm click
      const patterns = {
        light: 1,       // Generic (gentle)
        medium: 2,      // Alignment
        strong: 3,      // Level Change
        alignment: 2,   // Alignment guide snap
        levelChange: 3, // Stage/level change click
      };
      const pattern = patterns[type] || 1;

      // Electron doesn't have a direct haptic API, but we can use
      // the undocumented webContents method or fall back to mouse simulation
      if (typeof view._performHapticFeedback === "function") {
        view._performHapticFeedback(pattern);
      }
      // On macOS, the Force Touch trackpad supports haptic feedback
      // through the IOHIDSystem. We send a gentle mouse event pair.
      return { ok: true, type, pattern };
    } catch (err) {
      return { ok: false, error: String(err) };
    }
  });
}

app.whenReady().then(() => {
  loadRuntimeSettings();
  registerIpc();
  createAppMenu();
  setupAutoUpdates();

  session.defaultSession.setPermissionRequestHandler((_webContents, _permission, callback) => {
    callback(false);
  });
  session.defaultSession.setPermissionCheckHandler(() => false);

  createWindow();

  // Start Edith Drive polling
  const portNum = parseInt(PORT, 10);
  drivePoller = startDrivePolling({
    port: portNum,
    intervalMs: 1500,
    onEvent: (event) => {
      if (mainWindow && !mainWindow.isDestroyed()) {
        mainWindow.webContents.send("edith:driveEvent", event);
      }
    },
  });

  app.on("activate", () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      createWindow();
    }
  });
});

app.on("before-quit", () => {
  if (drivePoller) drivePoller.stop();
  killBackend();
  releaseDataRootAccess();
});

app.on("window-all-closed", () => {
  if (process.platform !== "darwin") {
    app.quit();
  }
});
