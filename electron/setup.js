const form = document.getElementById("setup-form");
const statusEl = document.getElementById("status");
const saveBtn = document.getElementById("saveBtn");
const nextBtn = document.getElementById("nextBtn");
const backBtn = document.getElementById("backBtn");
const refreshBtn = document.getElementById("refreshBtn");

const apiKeyEl = document.getElementById("apiKey");
const pasteApiKeyBtn = document.getElementById("pasteApiKeyBtn");
const toggleApiKeyBtn = document.getElementById("toggleApiKeyBtn");
const vaultIdEl = document.getElementById("vaultId");
const storeIdEl = document.getElementById("storeId");
const passwordEl = document.getElementById("password");
const passwordConfirmEl = document.getElementById("passwordConfirm");
const dataRootEl = document.getElementById("dataRoot");
const browseDataRootBtn = document.getElementById("browseDataRootBtn");
const requirePasswordEl = document.getElementById("requirePassword");
const retrievalBackendEl = document.getElementById("retrievalBackend");
const assistantModeEl = document.getElementById("assistantMode");
const sourceModeEl = document.getElementById("sourceMode");
const requireCitationsEl = document.getElementById("requireCitations");
const allowWebToolsEl = document.getElementById("allowWebTools");
const cloudIndexOptInEl = document.getElementById("cloudIndexOptIn");

const apiHintEl = document.getElementById("apiHint");
const passwordHintEl = document.getElementById("passwordHint");
const backendHintEl = document.getElementById("backendHint");
const dataHintEl = document.getElementById("dataHint");
const dataRootScopeHintEl = document.getElementById("dataRootScopeHint");
const assistantHintEl = document.getElementById("assistantHint");
const metaEl = document.getElementById("meta");
const googleFieldsEl = document.getElementById("googleFields");

const stepSections = Array.from(document.querySelectorAll("section[data-step]"));
const stepPills = Array.from(document.querySelectorAll("[data-step-pill]"));

let cachedState = null;
let currentStep = 1;
let selectedDataRootBookmark = "";
let selectedDataRootBookmarkPath = "";

function normalizeStoreId(value) {
  const raw = String(value || "").trim();
  if (!raw) {
    return "";
  }
  if (raw.startsWith("fileSearchStores/")) {
    return raw;
  }
  return `fileSearchStores/${raw}`;
}

function validGoogleApiKey(value) {
  return /^AIza[0-9A-Za-z_-]{20,}$/.test(String(value || "").trim());
}

function normalizeBackend(value) {
  return String(value || "").toLowerCase() === "chroma" ? "chroma" : "google";
}

function normalizeAssistantMode(value) {
  return String(value || "").toLowerCase() === "general" ? "general" : "grounded";
}

function normalizeSourceMode(value) {
  const raw = String(value || "").trim().toLowerCase();
  if (raw === "files + web") {
    return "Files + Web";
  }
  if (raw === "web only") {
    return "Web only";
  }
  return "Files only";
}

function assistantDefaults(mode) {
  if (normalizeAssistantMode(mode) === "general") {
    return {
      sourceMode: "Files only",
      requireCitations: false,
      allowWebTools: false,
    };
  }
  return {
    sourceMode: "Files only",
    requireCitations: true,
    allowWebTools: false,
  };
}

function setStatus(message, tone = "") {
  statusEl.textContent = message || "";
  statusEl.className = `status${tone ? ` ${tone}` : ""}`;
}

function setBusy(busy) {
  const disabled = Boolean(busy);
  [
    apiKeyEl,
    vaultIdEl,
    storeIdEl,
    passwordEl,
    passwordConfirmEl,
    dataRootEl,
    browseDataRootBtn,
    requirePasswordEl,
    retrievalBackendEl,
    pasteApiKeyBtn,
    toggleApiKeyBtn,
    assistantModeEl,
    sourceModeEl,
    requireCitationsEl,
    allowWebToolsEl,
    cloudIndexOptInEl,
    saveBtn,
    nextBtn,
    backBtn,
    refreshBtn,
  ].forEach((el) => {
    if (el) {
      el.disabled = disabled;
    }
  });
}

async function pasteApiKeyFromClipboard() {
  try {
    if (window.edithDesktop && typeof window.edithDesktop.clipboardReadText === "function") {
      const res = await window.edithDesktop.clipboardReadText();
      const text = String((res && res.text) || "").trim();
      if (text) {
        apiKeyEl.value = text;
        setStatus("API key pasted from clipboard.", "success");
        return;
      }
    }
  } catch (_) {
    // fallback below
  }
  try {
    if (navigator.clipboard && typeof navigator.clipboard.readText === "function") {
      const text = String(await navigator.clipboard.readText()).trim();
      if (text) {
        apiKeyEl.value = text;
        setStatus("API key pasted from clipboard.", "success");
        return;
      }
    }
  } catch (_) {
    // no-op
  }
  setStatus("Clipboard read failed. Use Cmd+V to paste your API key.", "error");
}

async function pickDataRootFolder() {
  if (!window.edithDesktop || typeof window.edithDesktop.pickDataFolder !== "function") {
    setStatus("Folder picker is unavailable in this build. Enter the path manually.", "error");
    return;
  }
  try {
    const response = await window.edithDesktop.pickDataFolder({
      defaultPath: dataRootEl.value.trim() || ((cachedState && cachedState.config && cachedState.config.dataRoot) || ""),
    });
    if (!response || !response.ok) {
      if (response && response.canceled) {
        setStatus("Folder selection canceled.");
        return;
      }
      setStatus((response && response.error) || "Unable to select folder.", "error");
      return;
    }
    dataRootEl.value = String(response.path || "").trim();
    selectedDataRootBookmarkPath = dataRootEl.value;
    selectedDataRootBookmark = String(response.bookmark || "").trim();
    if (dataRootScopeHintEl) {
      if (response.sandboxed && selectedDataRootBookmark) {
        dataRootScopeHintEl.textContent = "Sandbox bookmark saved for this folder.";
      } else if (response.sandboxed) {
        dataRootScopeHintEl.textContent = "Sandbox mode detected, but no bookmark was returned.";
      } else {
        dataRootScopeHintEl.textContent = "Folder selected.";
      }
    }
    setStatus("Library folder selected.", "success");
  } catch (err) {
    setStatus(`Folder picker failed: ${String(err)}`, "error");
  }
}

function updateAssistantHints() {
  const mode = normalizeAssistantMode(assistantModeEl.value);
  if (mode === "general") {
    assistantHintEl.textContent =
      "General mode favors broader writing style, but web remains off until you explicitly enable it.";
  } else {
    assistantHintEl.textContent =
      "Grounded mode prioritizes file-backed answers with strict citation defaults.";
  }
}

function applyAssistantPreset(mode) {
  const d = assistantDefaults(mode);
  sourceModeEl.value = d.sourceMode;
  requireCitationsEl.checked = d.requireCitations;
  allowWebToolsEl.checked = d.allowWebTools;
}

function updateBackendHints() {
  const backend = normalizeBackend(retrievalBackendEl.value);
  const googleMode = backend === "google";

  googleFieldsEl.classList.toggle("hidden", !googleMode);
  backendHintEl.textContent = googleMode
    ? "Google mode queries File Search and requires vault and storage ids."
    : "Chroma mode keeps indexing local on this device. Vault and storage ids are optional.";
  dataHintEl.textContent = googleMode
    ? "Optional. Useful for indexing and local import workflows."
    : "Recommended for local Chroma indexing and sync workflows.";
  if (cloudIndexOptInEl) {
    cloudIndexOptInEl.disabled = !googleMode;
    if (!googleMode) {
      cloudIndexOptInEl.checked = false;
    }
  }
}

function showStep(stepNumber) {
  currentStep = Math.min(4, Math.max(1, Number(stepNumber) || 1));

  stepSections.forEach((section) => {
    const isCurrent = Number(section.getAttribute("data-step")) === currentStep;
    section.classList.toggle("hidden", !isCurrent);
  });

  stepPills.forEach((pill) => {
    const isCurrent = Number(pill.getAttribute("data-step-pill")) === currentStep;
    pill.classList.toggle("active", isCurrent);
  });

  backBtn.disabled = currentStep <= 1;
  nextBtn.classList.toggle("hidden", currentStep >= 4);
  saveBtn.classList.toggle("hidden", currentStep < 4);
}

function validateStep(stepNumber) {
  const backend = normalizeBackend(retrievalBackendEl.value);
  const requirePassword = requirePasswordEl.checked;
  const hasStoredApi = cachedState && cachedState.hasApiKey;
  const hasStoredPassword = cachedState && cachedState.hasPassword;

  if (stepNumber === 1) {
    const nextKey = apiKeyEl.value.trim();
    if (!nextKey && !hasStoredApi) {
      return "Google API key is required.";
    }
    if (nextKey && !validGoogleApiKey(nextKey)) {
      return "Google API key format is invalid.";
    }
  }

  if (stepNumber === 2) {
    if (passwordEl.value && passwordEl.value !== passwordConfirmEl.value) {
      return "Password confirmation does not match.";
    }
    if (requirePassword && !passwordEl.value && !hasStoredPassword) {
      return "Edith password is required.";
    }
  }

  if (stepNumber === 3) {
    const assistantMode = normalizeAssistantMode(assistantModeEl.value);
    const sourceMode = normalizeSourceMode(sourceModeEl.value);
    if (!["google", "chroma"].includes(backend)) {
      return "Select a valid retrieval backend.";
    }
    if (!["grounded", "general"].includes(assistantMode)) {
      return "Select a valid assistant mode.";
    }
    if (!["Files only", "Files + Web", "Web only"].includes(sourceMode)) {
      return "Select a valid source mode.";
    }
  }

  if (stepNumber === 4 && backend === "google") {
    if (!normalizeStoreId(vaultIdEl.value)) {
      return "Edith vault id is required in Google mode.";
    }
    if (!normalizeStoreId(storeIdEl.value || vaultIdEl.value)) {
      return "Edith storage id is required in Google mode.";
    }
  }

  return "";
}

function applySetupState(state) {
  cachedState = state || {};
  const config = (state && state.config) || {};

  retrievalBackendEl.value = normalizeBackend(config.retrievalBackend || "chroma");
  assistantModeEl.value = normalizeAssistantMode(config.assistantMode || "grounded");
  sourceModeEl.value = normalizeSourceMode(config.sourceMode || assistantDefaults(assistantModeEl.value).sourceMode);
  requireCitationsEl.checked =
    typeof config.requireCitations === "boolean"
      ? config.requireCitations
      : assistantDefaults(assistantModeEl.value).requireCitations;
  allowWebToolsEl.checked =
    typeof config.allowWebTools === "boolean"
      ? config.allowWebTools
      : assistantDefaults(assistantModeEl.value).allowWebTools;
  vaultIdEl.value = config.vaultId || "";
  storeIdEl.value = config.storeId || "";
  dataRootEl.value = config.dataRoot || "";
  selectedDataRootBookmark = "";
  selectedDataRootBookmarkPath = "";
  if (dataRootScopeHintEl) {
    dataRootScopeHintEl.textContent = config.hasDataRootBookmark
      ? "Sandbox bookmark already saved for this folder."
      : "";
  }
  requirePasswordEl.checked = config.requirePassword !== false;
  if (cloudIndexOptInEl) {
    cloudIndexOptInEl.checked = config.cloudIndexOptIn === true;
  }

  apiKeyEl.value = "";
  passwordEl.value = "";
  passwordConfirmEl.value = "";

  apiHintEl.textContent = state && state.hasApiKey
    ? "Stored API key detected. Leave blank to keep current value."
    : "Required. No API key is stored yet.";

  passwordHintEl.textContent = state && state.hasPassword
    ? "Stored password hash detected. Leave blank to keep current value."
    : "Required when password protection is enabled.";

  const encryptionText = state && state.encryptionAvailable
    ? "OS encryption available"
    : "OS encryption unavailable";
  const configPath = state && state.configPath ? state.configPath : "Unknown path";
  metaEl.textContent = `${encryptionText}. Configuration path: ${configPath}`;

  updateAssistantHints();
  updateBackendHints();
  showStep(1);

  if (state && state.configured) {
    setStatus("Configuration loaded. Continue through steps to update and relaunch.");
  } else {
    setStatus("Complete the four setup steps to launch Edith.");
  }
}

async function loadState() {
  setBusy(true);
  setStatus("Loading setup state...");
  try {
    const state = await window.edithDesktop.getSetupState();
    applySetupState(state || {});
  } catch (err) {
    setStatus(`Unable to load setup state: ${String(err)}`, "error");
  } finally {
    setBusy(false);
  }
}

nextBtn.addEventListener("click", () => {
  const error = validateStep(currentStep);
  if (error) {
    setStatus(error, "error");
    return;
  }
  showStep(currentStep + 1);
  setStatus("");
});

backBtn.addEventListener("click", () => {
  showStep(currentStep - 1);
  setStatus("");
});

refreshBtn.addEventListener("click", () => {
  void loadState();
});

pasteApiKeyBtn.addEventListener("click", () => {
  void pasteApiKeyFromClipboard();
});

if (browseDataRootBtn) {
  browseDataRootBtn.addEventListener("click", () => {
    void pickDataRootFolder();
  });
}

toggleApiKeyBtn.addEventListener("click", () => {
  const masked = apiKeyEl.type === "password";
  apiKeyEl.type = masked ? "text" : "password";
  toggleApiKeyBtn.textContent = masked ? "Hide" : "Show";
});

retrievalBackendEl.addEventListener("change", () => {
  updateBackendHints();
});

assistantModeEl.addEventListener("change", () => {
  applyAssistantPreset(assistantModeEl.value);
  updateAssistantHints();
});

form.addEventListener("submit", async (event) => {
  event.preventDefault();

  for (let step = 1; step <= 4; step += 1) {
    const error = validateStep(step);
    if (error) {
      showStep(step);
      setStatus(error, "error");
      return;
    }
  }

  const payload = {
    apiKey: apiKeyEl.value.trim(),
    password: passwordEl.value,
    assistantMode: normalizeAssistantMode(assistantModeEl.value),
    sourceMode: normalizeSourceMode(sourceModeEl.value),
    requireCitations: Boolean(requireCitationsEl.checked),
    allowWebTools: Boolean(allowWebToolsEl.checked),
    cloudIndexOptIn: Boolean(cloudIndexOptInEl && cloudIndexOptInEl.checked),
    retrievalBackend: normalizeBackend(retrievalBackendEl.value),
    vaultId: normalizeStoreId(vaultIdEl.value),
    storeId: normalizeStoreId(storeIdEl.value || vaultIdEl.value),
    dataRoot: dataRootEl.value.trim(),
    dataRootBookmark: "",
    requirePassword: requirePasswordEl.checked,
  };

  const priorDataRoot =
    (cachedState && cachedState.config && typeof cachedState.config.dataRoot === "string"
      ? cachedState.config.dataRoot
      : "").trim();
  if (payload.dataRoot) {
    if (selectedDataRootBookmark && payload.dataRoot === selectedDataRootBookmarkPath) {
      payload.dataRootBookmark = selectedDataRootBookmark;
    } else if (payload.dataRoot === priorDataRoot && cachedState && cachedState.config && cachedState.config.hasDataRootBookmark) {
      payload.dataRootBookmark = "__KEEP_PREVIOUS__";
    }
  }

  setBusy(true);
  setStatus("Saving configuration and launching Edith...");

  try {
    const result = await window.edithDesktop.saveSetup(payload);
    if (!result || !result.ok) {
      const errors = result && Array.isArray(result.errors) ? result.errors : ["Unknown setup error."];
      setStatus(errors.join(" "), "error");
      setBusy(false);
      return;
    }
    setStatus("Saved. Launching workspace...", "success");
  } catch (err) {
    setStatus(`Save failed: ${String(err)}`, "error");
    setBusy(false);
  }
});

void loadState();
