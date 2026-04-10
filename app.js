const STORAGE_KEYS = {
  canvass: "greenCanvasTools.canvass",
  leaflet: "greenCanvasTools.leaflet",
  auth: "greenCanvasTools.auth"
};

const ACCESS_LEVELS = {
  PUBLIC: "public",
  PROTECTED: "protected"
};

const DAY_MS = 24 * 60 * 60 * 1000;
const DATASET_CRYPTO_VERSION = 1;
const DATASET_KDF_ITERATIONS = 250000;

// Replace these hashes before production use.
const PASSWORD_HASHES = {
  app: "006383066a7a0a1bd0ed637ed613becb3dd448ba0df01cd318ff6ebe7b5b56a2" // change-me-protected
};

const state = {
  activeToolId: "home",
  pendingUnlockToolId: null,
  initializedTools: new Set(),
  auth: readAuthState(),
  dataset: null,
  datasetRefreshers: []
};

const TOOL_REGISTRY = [
  { id: "home", title: "Home", access: ACCESS_LEVELS.PUBLIC, panelId: "tool-home", init: () => {} },
  {
    id: "canvassing",
    title: "Canvassing",
    access: ACCESS_LEVELS.PROTECTED,
    panelId: "tool-canvassing",
    init: setupCanvassingTool
  },
  {
    id: "leaflet",
    title: "Leaflet Planner",
    access: ACCESS_LEVELS.PROTECTED,
    panelId: "tool-leaflet",
    init: setupLeafletTool
  },
  {
    id: "zone-admin",
    title: "Zone Planner",
    access: ACCESS_LEVELS.PROTECTED,
    panelId: "tool-zone-admin",
    init: setupZoneAdminTool
  }
];

const dom = {
  nav: document.getElementById("tool-nav"),
  panels: document.querySelectorAll("[data-tool-panel]"),
  authStatus: document.getElementById("auth-status"),
  signOut: document.getElementById("sign-out"),
  unlockCard: document.getElementById("unlock-card"),
  unlockTitle: document.getElementById("unlock-title"),
  unlockHelp: document.getElementById("unlock-help"),
  unlockForm: document.getElementById("unlock-form"),
  unlockPassphrase: document.getElementById("unlock-passphrase"),
  unlockError: document.getElementById("unlock-error"),
  datasetSummary: document.getElementById("dataset-summary")
};

init();

function init() {
  renderToolNavigation();
  wireGlobalActions();
  selectTool("home");
  updateAuthStatus();
  updateDatasetSummary();
}

function wireGlobalActions() {
  dom.signOut.addEventListener("click", () => {
    state.auth = { protectedUntil: 0, unlockedPassphrase: "" };
    state.dataset = null;
    writeAuthState(state.auth);
    updateAuthStatus();
    notifyDatasetChanged();

    const currentTool = findTool(state.activeToolId);
    if (currentTool && !hasAccess(currentTool.access)) {
      showUnlockForTool(currentTool.id);
    }

    renderToolNavigation();
  });

  dom.unlockForm.addEventListener("submit", async (event) => {
    event.preventDefault();
    dom.unlockError.textContent = "";

    const passphrase = dom.unlockPassphrase.value;
    if (!passphrase) return;

    const targetTool = findTool(state.pendingUnlockToolId);
    if (!targetTool) return;

    const isValid = await isPassphraseValid(passphrase, targetTool.access);
    if (!isValid) {
      dom.unlockError.textContent = "Invalid passphrase for this tool.";
      return;
    }

    grantAccess(targetTool.access);
    state.auth.unlockedPassphrase = passphrase;
    writeAuthState(state.auth);
    dom.unlockPassphrase.value = "";
    dom.unlockCard.classList.add("hidden");
    updateAuthStatus();
    renderToolNavigation();
    selectTool(targetTool.id);
  });
}

function renderToolNavigation() {
  dom.nav.innerHTML = "";

  for (const tool of TOOL_REGISTRY) {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "tool-nav-btn";
    button.dataset.toolId = tool.id;

    const locked = !hasAccess(tool.access);
    const lockLabel = locked ? " (locked)" : "";
    button.textContent = `${tool.title}${lockLabel}`;

    if (tool.id === state.activeToolId) {
      button.classList.add("active");
    }

    button.addEventListener("click", () => selectTool(tool.id));
    dom.nav.appendChild(button);
  }
}

function selectTool(toolId) {
  const tool = findTool(toolId);
  if (!tool) return;

  state.activeToolId = toolId;
  hideAllPanels();
  renderToolNavigation();

  if (!hasAccess(tool.access)) {
    showUnlockForTool(tool.id);
    return;
  }

  hideUnlockCard();
  ensureToolInitialized(tool);
  showPanel(tool.panelId);
}

function ensureToolInitialized(tool) {
  if (state.initializedTools.has(tool.id)) return;
  tool.init();
  state.initializedTools.add(tool.id);
}

function showUnlockForTool(toolId) {
  const tool = findTool(toolId);
  if (!tool) return;

  state.pendingUnlockToolId = tool.id;
  dom.unlockTitle.textContent = `Unlock ${tool.title}`;
  dom.unlockHelp.textContent = "Enter the shared passphrase to continue. Access is cached for 24 hours.";
  dom.unlockError.textContent = "";
  dom.unlockCard.classList.remove("hidden");
}

function hideUnlockCard() {
  state.pendingUnlockToolId = null;
  dom.unlockCard.classList.add("hidden");
}

function hideAllPanels() {
  for (const panel of dom.panels) {
    panel.classList.add("hidden");
  }
}

function showPanel(panelId) {
  const panel = document.getElementById(panelId);
  if (panel) panel.classList.remove("hidden");
}

function findTool(toolId) {
  return TOOL_REGISTRY.find((tool) => tool.id === toolId);
}

function readData(key) {
  try {
    return JSON.parse(localStorage.getItem(key) || "[]");
  } catch {
    return [];
  }
}

function writeData(key, value) {
  localStorage.setItem(key, JSON.stringify(value));
}

function readAuthState() {
  try {
    const parsed = JSON.parse(localStorage.getItem(STORAGE_KEYS.auth) || "{}");
    const now = Date.now();
    const protectedUntil = Number(parsed.protectedUntil) > now ? Number(parsed.protectedUntil) : 0;
    return {
      protectedUntil,
      unlockedPassphrase: protectedUntil > 0 ? String(parsed.unlockedPassphrase || "") : ""
    };
  } catch {
    return { protectedUntil: 0, unlockedPassphrase: "" };
  }
}

function writeAuthState(authState) {
  localStorage.setItem(STORAGE_KEYS.auth, JSON.stringify(authState));
}

function hasAccess(accessLevel) {
  if (accessLevel === ACCESS_LEVELS.PUBLIC) return true;
  return state.auth.protectedUntil > Date.now();
}

function grantAccess(accessLevel) {
  if (accessLevel === ACCESS_LEVELS.PUBLIC) return;
  state.auth.protectedUntil = Date.now() + DAY_MS;
  writeAuthState(state.auth);
}

function updateAuthStatus() {
  const protectedLeftMs = state.auth.protectedUntil - Date.now();

  if (protectedLeftMs > 0) {
    dom.authStatus.textContent = `Unlocked (${hoursRemaining(protectedLeftMs)}h left)`;
    return;
  }

  dom.authStatus.textContent = "Locked";
}

function hoursRemaining(ms) {
  return Math.max(1, Math.ceil(ms / (60 * 60 * 1000)));
}

async function isPassphraseValid(passphrase, accessLevel) {
  const passphraseHash = await sha256Hex(passphrase);
  return passphraseHash === PASSWORD_HASHES.app;
}

function getUnlockedDatasetPassphrase() {
  if (!hasAccess(ACCESS_LEVELS.PROTECTED) || !state.auth.unlockedPassphrase) {
    throw new Error("Unlock the app first to use dataset encryption/decryption.");
  }
  return state.auth.unlockedPassphrase;
}

async function sha256Hex(input) {
  const data = new TextEncoder().encode(input);
  const digest = await crypto.subtle.digest("SHA-256", data);
  const bytes = Array.from(new Uint8Array(digest));
  return bytes.map((b) => b.toString(16).padStart(2, "0")).join("");
}

function toBase64(bytes) {
  let binary = "";
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  return btoa(binary);
}

function fromBase64(base64) {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i);
  return bytes;
}

async function deriveDatasetKey(passphrase, salt, iterations) {
  const baseKey = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(passphrase),
    "PBKDF2",
    false,
    ["deriveKey"]
  );
  return crypto.subtle.deriveKey(
    { name: "PBKDF2", hash: "SHA-256", salt, iterations },
    baseKey,
    { name: "AES-GCM", length: 256 },
    false,
    ["encrypt", "decrypt"]
  );
}

function validateEncryptedDatasetBundle(bundle) {
  if (!bundle || typeof bundle !== "object") throw new Error("Bundle must be an object.");
  if (bundle.version !== DATASET_CRYPTO_VERSION) throw new Error("Unsupported dataset bundle version.");
  if (bundle.algorithm !== "AES-GCM") throw new Error("Unsupported encryption algorithm.");
  if (!bundle.kdf || bundle.kdf.name !== "PBKDF2" || bundle.kdf.hash !== "SHA-256") {
    throw new Error("Invalid KDF configuration.");
  }
  if (!Number.isInteger(bundle.kdf.iterations) || bundle.kdf.iterations < 50000) {
    throw new Error("Invalid KDF iterations.");
  }
  if (typeof bundle.kdf.salt !== "string" || !bundle.kdf.salt) throw new Error("Missing KDF salt.");
  if (typeof bundle.iv !== "string" || !bundle.iv) throw new Error("Missing IV.");
  if (typeof bundle.ciphertext !== "string" || !bundle.ciphertext) throw new Error("Missing ciphertext.");
}

async function encryptDatasetPayload(payload, passphrase) {
  const normalized = normalizeDataset(payload);
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const key = await deriveDatasetKey(passphrase, salt, DATASET_KDF_ITERATIONS);
  const plaintext = new TextEncoder().encode(JSON.stringify(normalized));
  const encryptedBuffer = await crypto.subtle.encrypt({ name: "AES-GCM", iv }, key, plaintext);

  return {
    version: DATASET_CRYPTO_VERSION,
    algorithm: "AES-GCM",
    kdf: {
      name: "PBKDF2",
      hash: "SHA-256",
      iterations: DATASET_KDF_ITERATIONS,
      salt: toBase64(salt)
    },
    iv: toBase64(iv),
    ciphertext: toBase64(new Uint8Array(encryptedBuffer)),
    meta: { createdAt: new Date().toISOString() }
  };
}

async function decryptDatasetPayload(bundle, passphrase) {
  validateEncryptedDatasetBundle(bundle);
  const salt = fromBase64(bundle.kdf.salt);
  const iv = fromBase64(bundle.iv);
  const ciphertext = fromBase64(bundle.ciphertext);
  const key = await deriveDatasetKey(passphrase, salt, bundle.kdf.iterations);
  const decryptedBuffer = await crypto.subtle.decrypt({ name: "AES-GCM", iv }, key, ciphertext);
  const payload = JSON.parse(new TextDecoder().decode(decryptedBuffer));
  return normalizeDataset(payload);
}

function downloadJsonFile(filename, data) {
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: "application/json;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  link.click();
  URL.revokeObjectURL(url);
}

function createEmptyDataset() {
  return { wards: [], zones: [], addresses: [], registerHouseholds: [] };
}

function normalizePostcode(value) {
  const compact = String(value || "").toUpperCase().replace(/\s+/g, "");
  if (!compact) return "";
  if (compact.length <= 3) return compact;
  return `${compact.slice(0, -3)} ${compact.slice(-3)}`;
}

function parsePostcodes(input) {
  const raw = String(input || "")
    .split(/[\n,;]+/)
    .map((part) => normalizePostcode(part))
    .filter(Boolean);
  return Array.from(new Set(raw));
}

function normalizeDataset(dataset) {
  const source = dataset && typeof dataset === "object" ? dataset : {};
  const wards = Array.isArray(source.wards) ? source.wards : [];
  const zones = Array.isArray(source.zones) ? source.zones : [];
  const registerHouseholds = Array.isArray(source.registerHouseholds) ? source.registerHouseholds : [];

  const normalizedWards = wards
    .map((ward) => ({
      id: ward.id || crypto.randomUUID(),
      name: String(ward.name || "").trim()
    }))
    .filter((ward) => ward.name);

  const wardIds = new Set(normalizedWards.map((ward) => ward.id));

  const normalizedZones = zones
    .map((zone) => ({
      id: zone.id || crypto.randomUUID(),
      wardId: zone.wardId,
      name: String(zone.name || "").trim(),
      postcodes: Array.isArray(zone.postcodes) ? parsePostcodes(zone.postcodes.join(",")) : parsePostcodes(""),
      geometry: normalizeZoneGeometry(zone.geometry)
    }))
    .filter((zone) => wardIds.has(zone.wardId) && zone.name);

  const normalizedHouseholds = registerHouseholds
    .map((address) => ({
      id: address.id || crypto.randomUUID(),
      wardId: address.wardId,
      address: String(address.address || "").trim(),
      postcode: normalizePostcode(address.postcode),
      eligibleVoters: Number.isFinite(Number(address.eligibleVoters)) ? Math.max(0, Number(address.eligibleVoters)) : 0
    }))
    .filter((address) => wardIds.has(address.wardId) && address.address && address.postcode);

  const normalizedAddresses = rebuildDerivedAddresses(normalizedZones, normalizedHouseholds);

  return {
    wards: normalizedWards,
    zones: normalizedZones,
    addresses: normalizedAddresses,
    registerHouseholds: normalizedHouseholds
  };
}

function normalizeZoneGeometry(value) {
  if (!value) return null;
  if (typeof value === "object") return value;
  if (typeof value === "string") {
    try {
      const parsed = JSON.parse(value);
      return parsed && typeof parsed === "object" ? parsed : null;
    } catch {
      return null;
    }
  }
  return null;
}

function rebuildDerivedAddresses(zones, households) {
  const result = [];
  const zoneMapByWard = new Map();
  for (const zone of zones) {
    const key = zone.wardId;
    if (!zoneMapByWard.has(key)) zoneMapByWard.set(key, []);
    zoneMapByWard.get(key).push(zone);
  }

  for (const household of households) {
    const wardZones = zoneMapByWard.get(household.wardId) || [];
    const zone = wardZones.find((item) => item.postcodes.includes(household.postcode));
    if (!zone) continue;
    result.push({
      id: `${household.wardId}|${zone.id}|${household.postcode}|${household.address}`.replace(/[^\w| -]/g, "_"),
      zoneId: zone.id,
      address: household.address,
      postcode: household.postcode,
      eligibleVoters: household.eligibleVoters
    });
  }

  return result;
}

function withDataset() {
  if (!state.dataset) state.dataset = createEmptyDataset();
  return state.dataset;
}

function registerDatasetRefresher(refresher) {
  state.datasetRefreshers.push(refresher);
}

function notifyDatasetChanged() {
  updateDatasetSummary();
  for (const refresher of state.datasetRefreshers) refresher();
}

function updateDatasetSummary() {
  if (!state.dataset) {
    dom.datasetSummary.textContent = "No decrypted dataset loaded in this session.";
    return;
  }
  dom.datasetSummary.textContent = summarizeDataset(state.dataset);
}

function summarizeDataset(data) {
  return `Decrypted dataset loaded (wards: ${data.wards.length}, zones: ${data.zones.length}, households: ${(data.registerHouseholds || []).length}, zone addresses: ${data.addresses.length}).`;
}

function todayUkString() {
  return new Date().toLocaleDateString("en-GB");
}

function escapeCsv(value) {
  const text = String(value ?? "").replace(/"/g, "\"\"");
  return `"${text}"`;
}

function exportCsv(filename, headers, rows) {
  const lines = [headers.map(escapeCsv).join(",")];
  for (const row of rows) lines.push(row.map(escapeCsv).join(","));
  const blob = new Blob([lines.join("\n")], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  link.click();
  URL.revokeObjectURL(url);
}

function findWardById(wardId) {
  const data = state.dataset;
  return data ? data.wards.find((ward) => ward.id === wardId) : null;
}

function findZoneById(zoneId) {
  const data = state.dataset;
  return data ? data.zones.find((zone) => zone.id === zoneId) : null;
}

function findAddressById(addressId) {
  const data = state.dataset;
  return data ? data.addresses.find((address) => address.id === addressId) : null;
}

function setupCanvassingTool() {
  const form = document.getElementById("canvass-form");
  const wardSelect = document.getElementById("canvass-ward");
  const zoneSelect = document.getElementById("canvass-zone");
  const addressSelect = document.getElementById("canvass-address");
  const supportSelect = document.getElementById("canvass-support");
  const followupSelect = document.getElementById("canvass-followup");
  const notesInput = document.getElementById("canvass-notes");
  const tableBody = document.getElementById("canvass-body");
  const filterInput = document.getElementById("canvass-filter");
  const exportButton = document.getElementById("export-canvass");
  const warning = document.getElementById("canvass-data-warning");

  function setSelectOptions(select, options, placeholder) {
    select.innerHTML = "";
    const first = document.createElement("option");
    first.value = "";
    first.textContent = placeholder;
    select.appendChild(first);
    for (const option of options) {
      const node = document.createElement("option");
      node.value = option.value;
      node.textContent = option.label;
      select.appendChild(node);
    }
  }

  function renderSelectors() {
    const data = state.dataset;
    if (!data || data.wards.length === 0 || data.zones.length === 0 || data.addresses.length === 0) {
      warning.classList.remove("hidden");
      setSelectOptions(wardSelect, [], "No wards loaded");
      setSelectOptions(zoneSelect, [], "No zones loaded");
      setSelectOptions(addressSelect, [], "No addresses loaded");
      wardSelect.disabled = true;
      zoneSelect.disabled = true;
      addressSelect.disabled = true;
      return;
    }

    warning.classList.add("hidden");
    wardSelect.disabled = false;
    zoneSelect.disabled = false;
    addressSelect.disabled = false;

    const selectedWardId = wardSelect.value;
    setSelectOptions(
      wardSelect,
      data.wards.map((ward) => ({ value: ward.id, label: ward.name })),
      "Select ward"
    );
    wardSelect.value = data.wards.some((ward) => ward.id === selectedWardId) ? selectedWardId : data.wards[0].id;

    const wardZones = data.zones.filter((zone) => zone.wardId === wardSelect.value);
    const selectedZoneId = zoneSelect.value;
    setSelectOptions(
      zoneSelect,
      wardZones.map((zone) => ({ value: zone.id, label: zone.name })),
      wardZones.length ? "Select zone" : "No zones for ward"
    );
    zoneSelect.value = wardZones.some((zone) => zone.id === selectedZoneId) ? selectedZoneId : (wardZones[0]?.id || "");

    const zoneAddresses = data.addresses.filter((address) => address.zoneId === zoneSelect.value);
    const selectedAddressId = addressSelect.value;
    setSelectOptions(
      addressSelect,
      zoneAddresses.map((address) => ({
        value: address.id,
        label: `${address.address} (${address.postcode}, voters ${address.eligibleVoters})`
      })),
      zoneAddresses.length ? "Select address" : "No addresses for zone"
    );
    addressSelect.value = zoneAddresses.some((address) => address.id === selectedAddressId)
      ? selectedAddressId
      : (zoneAddresses[0]?.id || "");
  }

  function renderRecords() {
    const records = readData(STORAGE_KEYS.canvass);
    const query = filterInput.value.trim().toLowerCase();
    const filtered = query
      ? records.filter((record) =>
          [
            record.wardName,
            record.zoneName,
            record.address,
            record.postcode,
            record.support,
            record.followup,
            record.notes
          ]
            .join(" ")
            .toLowerCase()
            .includes(query)
        )
      : records;

    tableBody.innerHTML = "";
    for (const record of filtered) {
      const tr = document.createElement("tr");
      tr.innerHTML = `
        <td>${record.date}</td>
        <td>${record.wardName || ""}</td>
        <td>${record.zoneName || ""}</td>
        <td>${record.address || ""}</td>
        <td>${record.postcode || ""}</td>
        <td>${record.eligibleVoters ?? ""}</td>
        <td>${record.support}</td>
        <td>${record.followup}</td>
        <td>${record.notes || ""}</td>
        <td><button class="action-btn delete" data-type="canvass-delete" data-id="${record.id}">Delete</button></td>
      `;
      tableBody.appendChild(tr);
    }
  }

  wardSelect.addEventListener("change", renderSelectors);
  zoneSelect.addEventListener("change", renderSelectors);

  form.addEventListener("submit", (event) => {
    event.preventDefault();
    const ward = findWardById(wardSelect.value);
    const zone = findZoneById(zoneSelect.value);
    const address = findAddressById(addressSelect.value);
    if (!ward || !zone || !address) return;

    const records = readData(STORAGE_KEYS.canvass);
    records.unshift({
      id: crypto.randomUUID(),
      date: todayUkString(),
      wardId: ward.id,
      wardName: ward.name,
      zoneId: zone.id,
      zoneName: zone.name,
      addressId: address.id,
      address: address.address,
      postcode: address.postcode,
      eligibleVoters: address.eligibleVoters,
      support: supportSelect.value,
      followup: followupSelect.value,
      notes: notesInput.value.trim()
    });
    writeData(STORAGE_KEYS.canvass, records);
    form.reset();
    renderSelectors();
    renderRecords();
  });

  document.addEventListener("click", (event) => {
    const target = event.target;
    if (!(target instanceof HTMLButtonElement)) return;
    if (target.dataset.type !== "canvass-delete" || !target.dataset.id) return;
    const records = readData(STORAGE_KEYS.canvass).filter((record) => record.id !== target.dataset.id);
    writeData(STORAGE_KEYS.canvass, records);
    renderRecords();
  });

  filterInput.addEventListener("input", renderRecords);

  exportButton.addEventListener("click", () => {
    const records = readData(STORAGE_KEYS.canvass);
    exportCsv(
      "canvass-records.csv",
      ["Date", "Ward", "Zone", "Address", "Postcode", "Eligible Voters", "Support", "Follow-up", "Notes"],
      records.map((record) => [
        record.date,
        record.wardName,
        record.zoneName,
        record.address,
        record.postcode,
        record.eligibleVoters,
        record.support,
        record.followup,
        record.notes
      ])
    );
  });

  const refresh = () => {
    renderSelectors();
    renderRecords();
  };
  registerDatasetRefresher(refresh);
  refresh();
}

function setupLeafletTool() {
  const form = document.getElementById("leaflet-form");
  const wardSelect = document.getElementById("leaflet-ward");
  const zoneSelect = document.getElementById("leaflet-zone");
  const volunteerInput = document.getElementById("leaflet-volunteer");
  const typeInput = document.getElementById("leaflet-type");
  const dateInput = document.getElementById("leaflet-date");
  const assignedInput = document.getElementById("leaflet-assigned");
  const tableBody = document.getElementById("leaflet-body");
  const exportButton = document.getElementById("export-leaflet");
  const warning = document.getElementById("leaflet-data-warning");

  function setSelectOptions(select, options, placeholder) {
    select.innerHTML = "";
    const first = document.createElement("option");
    first.value = "";
    first.textContent = placeholder;
    select.appendChild(first);
    for (const option of options) {
      const node = document.createElement("option");
      node.value = option.value;
      node.textContent = option.label;
      select.appendChild(node);
    }
  }

  function renderSelectors() {
    const data = state.dataset;
    if (!data || data.wards.length === 0 || data.zones.length === 0) {
      warning.classList.remove("hidden");
      setSelectOptions(wardSelect, [], "No wards loaded");
      setSelectOptions(zoneSelect, [], "No zones loaded");
      wardSelect.disabled = true;
      zoneSelect.disabled = true;
      return;
    }

    warning.classList.add("hidden");
    wardSelect.disabled = false;
    zoneSelect.disabled = false;

    const selectedWardId = wardSelect.value;
    setSelectOptions(
      wardSelect,
      data.wards.map((ward) => ({ value: ward.id, label: ward.name })),
      "Select ward"
    );
    wardSelect.value = data.wards.some((ward) => ward.id === selectedWardId) ? selectedWardId : data.wards[0].id;

    const wardZones = data.zones.filter((zone) => zone.wardId === wardSelect.value);
    const selectedZoneId = zoneSelect.value;
    setSelectOptions(
      zoneSelect,
      wardZones.map((zone) => ({ value: zone.id, label: zone.name })),
      wardZones.length ? "Select zone" : "No zones for ward"
    );
    zoneSelect.value = wardZones.some((zone) => zone.id === selectedZoneId) ? selectedZoneId : (wardZones[0]?.id || "");
  }

  function renderLeaflets() {
    const rounds = readData(STORAGE_KEYS.leaflet);
    tableBody.innerHTML = "";

    for (const round of rounds) {
      const complete = round.complete ?? (round.status === "Complete");
      const assigned = round.assigned === "Yes" ? "Yes" : "No";
      const buttonLabel = complete ? "Mark incomplete" : "Mark complete";
      const tr = document.createElement("tr");
      tr.innerHTML = `
        <td>${round.date}</td>
        <td>${round.wardName || ""}</td>
        <td>${round.zoneName || round.zone || ""}</td>
        <td>${round.volunteer || ""}</td>
        <td>${round.type || ""}</td>
        <td>${assigned}</td>
        <td><span class="status-pill ${complete ? "done" : ""}">${complete ? "Yes" : "No"}</span></td>
        <td>
          <button class="action-btn" data-type="leaflet-toggle" data-id="${round.id}">${buttonLabel}</button>
          <button class="action-btn delete" data-type="leaflet-delete" data-id="${round.id}">Delete</button>
        </td>
      `;
      tableBody.appendChild(tr);
    }
  }

  wardSelect.addEventListener("change", renderSelectors);

  form.addEventListener("submit", (event) => {
    event.preventDefault();
    const ward = findWardById(wardSelect.value);
    const zone = findZoneById(zoneSelect.value);
    if (!ward || !zone) return;

    const rounds = readData(STORAGE_KEYS.leaflet);
    rounds.unshift({
      id: crypto.randomUUID(),
      date: dateInput.value,
      wardId: ward.id,
      wardName: ward.name,
      zoneId: zone.id,
      zoneName: zone.name,
      volunteer: volunteerInput.value.trim(),
      type: typeInput.value.trim(),
      assigned: assignedInput.value,
      complete: false
    });
    writeData(STORAGE_KEYS.leaflet, rounds);
    form.reset();
    assignedInput.value = "No";
    renderSelectors();
    renderLeaflets();
  });

  document.addEventListener("click", (event) => {
    const target = event.target;
    if (!(target instanceof HTMLButtonElement)) return;
    const { type, id } = target.dataset;
    if (!type || !id) return;

    if (type === "leaflet-delete") {
      const rounds = readData(STORAGE_KEYS.leaflet).filter((round) => round.id !== id);
      writeData(STORAGE_KEYS.leaflet, rounds);
      renderLeaflets();
      return;
    }

    if (type === "leaflet-toggle") {
      const rounds = readData(STORAGE_KEYS.leaflet).map((round) =>
        round.id === id
          ? { ...round, complete: !(round.complete ?? (round.status === "Complete")) }
          : round
      );
      writeData(STORAGE_KEYS.leaflet, rounds);
      renderLeaflets();
    }
  });

  exportButton.addEventListener("click", () => {
    const rounds = readData(STORAGE_KEYS.leaflet);
    exportCsv(
      "leaflet-rounds.csv",
      ["Planned Date", "Ward", "Zone", "Volunteer", "Leaflet", "Assigned", "Complete"],
      rounds.map((round) => [
        round.date,
        round.wardName || "",
        round.zoneName || round.zone || "",
        round.volunteer || "",
        round.type || "",
        round.assigned === "Yes" ? "Yes" : "No",
        round.complete ?? (round.status === "Complete") ? "Yes" : "No"
      ])
    );
  });

  const refresh = () => {
    renderSelectors();
    renderLeaflets();
  };
  registerDatasetRefresher(refresh);
  refresh();
}

function setupZoneAdminTool() {
  const datasetNewButton = document.getElementById("dataset-new");
  const datasetApplyButton = document.getElementById("dataset-apply");
  const datasetDiscardButton = document.getElementById("dataset-discard");
  const draftStatus = document.getElementById("dataset-draft-status");
  const datasetLoadBackupButton = document.getElementById("dataset-load-backup");
  const encryptedFileInput = document.getElementById("dataset-encrypted-file");
  const decryptOutput = document.getElementById("dataset-decrypt-output");
  const adminWardSelector = document.getElementById("admin-ward-selector");

  const registerUploadForm = document.getElementById("register-upload-form");
  const registerCsvFile = document.getElementById("register-csv-file");
  const registerUploadOutput = document.getElementById("register-upload-output");

  const postcodePicker = document.getElementById("register-postcode-picker");
  const postcodePickerCancel = document.getElementById("postcode-picker-cancel");
  const postcodePickerReplace = document.getElementById("postcode-picker-replace");
  const postcodePickerAppend = document.getElementById("postcode-picker-append");

  const zoneSaveOutput = document.getElementById("zone-save-output");
  const wardForm = document.getElementById("ward-form");
  const wardNameInput = document.getElementById("ward-name");
  const wardCancel = document.getElementById("ward-cancel");
  const wardBody = document.getElementById("ward-body");

  const zoneForm = document.getElementById("zone-form");
  const zoneNameInput = document.getElementById("zone-name");
  const zonePostcodesInput = document.getElementById("zone-postcodes");
  const zoneGeometryInput = document.getElementById("zone-geometry");
  const zoneCancel = document.getElementById("zone-cancel");
  const zoneBody = document.getElementById("zone-body");

  const addressBody = document.getElementById("address-body");

  const zoneMapToggle = document.getElementById("zone-map-toggle");
  const zoneMapLocate = document.getElementById("zone-map-locate");
  const zoneMapPanel = document.querySelector(".zone-map-panel");
  const zoneMapCanvas = document.getElementById("zone-map-canvas");
  const zoneMapWarning = document.getElementById("zone-map-warning");

  const encryptForm = document.getElementById("dataset-encrypt-form");
  const encryptOutput = document.getElementById("dataset-encrypt-output");

  let editingWardId = null;
  let editingZoneId = null;
  let activeWardId = "";
  let draftDataset = createEmptyDataset();
  let hasDraftChanges = false;
  let prePickerPostcodes = [];
  let zoneMap = null;
  let zoneGeoLayer = null;
  let zoneMarkerLayer = null;
  let zoneLocateMarker = null;

  const REQUIRED_REGISTER_HEADERS = [
    "Elector Number Prefix",
    "Elector Number",
    "Elector Number Suffix",
    "Elector Markers",
    "Elector DOB",
    "Elector Surname",
    "Elector Forename",
    "PostCode",
    "Address1",
    "Address2",
    "Address3",
    "Address4",
    "Address5",
    "Address6"
  ];

  function markDirty(message) {
    hasDraftChanges = true;
    updateDraftStatus(message || "Draft has unsaved changes.");
  }

  function updateDraftStatus(message) {
    const suffix = hasDraftChanges ? "Unsaved draft changes present." : "Draft synced with applied dataset.";
    draftStatus.textContent = `${message || ""} ${suffix}`.trim();
  }

  function currentData() {
    return draftDataset;
  }

  function setSelectOptions(select, options, placeholder, selectedValue) {
    select.innerHTML = "";
    const first = document.createElement("option");
    first.value = "";
    first.textContent = placeholder;
    select.appendChild(first);
    for (const option of options) {
      const node = document.createElement("option");
      node.value = option.value;
      node.textContent = option.label;
      select.appendChild(node);
    }
    if (selectedValue && options.some((option) => option.value === selectedValue)) {
      select.value = selectedValue;
    }
  }

  function resetWardForm() {
    editingWardId = null;
    wardForm.reset();
  }

  function resetZoneForm() {
    editingZoneId = null;
    zoneForm.reset();
    zoneGeometryInput.value = "";
  }

  function getActiveWard() {
    return currentData().wards.find((ward) => ward.id === activeWardId) || null;
  }

  function setActiveWard(wardId, force) {
    if (!force && hasDraftChanges && wardId !== activeWardId) {
      adminWardSelector.value = activeWardId;
      updateDraftStatus("Apply or discard draft changes before switching ward.");
      return false;
    }
    activeWardId = wardId;
    adminWardSelector.value = wardId;
    renderAll();
    return true;
  }

  function ensureActiveWardExists() {
    const data = currentData();
    if (!data.wards.some((ward) => ward.id === activeWardId)) {
      activeWardId = data.wards[0]?.id || "";
    }
  }

  function getWardPostcodes(wardId) {
    const data = currentData();
    const values = data.registerHouseholds
      .filter((entry) => entry.wardId === wardId)
      .map((entry) => entry.postcode);
    return Array.from(new Set(values)).sort((a, b) => a.localeCompare(b));
  }

  function getZoneOverlapPostcodes(zoneId, wardId, postcodes) {
    const data = currentData();
    const overlaps = [];
    for (const zone of data.zones) {
      if (zone.wardId !== wardId || zone.id === zoneId) continue;
      const conflict = postcodes.filter((postcode) => zone.postcodes.includes(postcode));
      if (conflict.length > 0) overlaps.push(...conflict);
    }
    return Array.from(new Set(overlaps));
  }

  function renderPostcodePicker() {
    postcodePicker.innerHTML = "";
    const options = getWardPostcodes(activeWardId);
    for (const postcode of options) {
      const node = document.createElement("option");
      node.value = postcode;
      node.textContent = postcode;
      if (prePickerPostcodes.includes(postcode)) node.selected = true;
      postcodePicker.appendChild(node);
    }
  }

  function applyPickerSelection(mode) {
    const selected = Array.from(postcodePicker.selectedOptions).map((option) => option.value);
    if (mode === "replace") {
      zonePostcodesInput.value = selected.join("\n");
      return;
    }
    if (mode === "append") {
      const merged = Array.from(new Set([...parsePostcodes(zonePostcodesInput.value), ...selected]));
      zonePostcodesInput.value = merged.join("\n");
      return;
    }
    zonePostcodesInput.value = prePickerPostcodes.join("\n");
  }

  function parseCsv(text) {
    const rows = [];
    let i = 0;
    let row = [];
    let cell = "";
    let inQuotes = false;

    while (i < text.length) {
      const char = text[i];
      const next = text[i + 1];
      if (inQuotes) {
        if (char === "\"" && next === "\"") {
          cell += "\"";
          i += 2;
          continue;
        }
        if (char === "\"") {
          inQuotes = false;
          i += 1;
          continue;
        }
        cell += char;
        i += 1;
        continue;
      }

      if (char === "\"") {
        inQuotes = true;
        i += 1;
        continue;
      }
      if (char === ",") {
        row.push(cell);
        cell = "";
        i += 1;
        continue;
      }
      if (char === "\n") {
        row.push(cell);
        rows.push(row);
        row = [];
        cell = "";
        i += 1;
        continue;
      }
      if (char === "\r") {
        i += 1;
        continue;
      }
      cell += char;
      i += 1;
    }
    row.push(cell);
    if (row.some((entry) => entry.length > 0)) rows.push(row);
    return rows;
  }

  function importRegisterCsv(text, wardId) {
    const data = currentData();
    const rows = parseCsv(text);
    if (rows.length < 2) throw new Error("CSV has no data rows.");

    const header = rows[0].map((value) => value.trim());
    for (const required of REQUIRED_REGISTER_HEADERS) {
      if (!header.includes(required)) throw new Error(`Missing required column: ${required}`);
    }

    const index = Object.fromEntries(header.map((name, idx) => [name, idx]));
    const dedupe = new Set();
    const householdMap = new Map();
    const warnings = [];

    for (const row of rows.slice(1)) {
      const electorKey = [
        row[index["Elector Number Prefix"]] || "",
        row[index["Elector Number"]] || "",
        row[index["Elector Number Suffix"]] || ""
      ]
        .map((entry) => entry.trim().toUpperCase())
        .join("|");
      if (!electorKey.replace(/\|/g, "")) continue;
      if (dedupe.has(electorKey)) continue;
      dedupe.add(electorKey);

      const postcode = normalizePostcode(row[index.PostCode] || "");
      const addressParts = ["Address1", "Address2", "Address3", "Address4", "Address5", "Address6"]
        .map((key) => (row[index[key]] || "").trim())
        .filter(Boolean);
      const addressText = Array.from(new Set(addressParts)).join(", ");
      if (!postcode || !addressText) {
        warnings.push(`Skipped row for elector ${electorKey} due to missing address or postcode.`);
        continue;
      }

      const householdKey = `${wardId}|${postcode}|${addressText.toUpperCase()}`;
      const existing = householdMap.get(householdKey) || {
        id: crypto.randomUUID(),
        wardId,
        address: addressText,
        postcode,
        eligibleVoters: 0
      };
      existing.eligibleVoters += 1;
      householdMap.set(householdKey, existing);
    }

    data.registerHouseholds = data.registerHouseholds.filter((entry) => entry.wardId !== wardId);
    data.registerHouseholds.push(...householdMap.values());
    data.addresses = rebuildDerivedAddresses(data.zones, data.registerHouseholds);
    markDirty(`Register imported for ward. Households: ${householdMap.size}.`);
    return { households: householdMap.size, warnings };
  }

  function renderWardTable() {
    const data = currentData();
    wardBody.innerHTML = "";
    for (const ward of data.wards) {
      const tr = document.createElement("tr");
      tr.innerHTML = `
        <td>${ward.name}</td>
        <td>
          <button class="action-btn" data-type="ward-edit" data-id="${ward.id}">Edit</button>
          <button class="action-btn delete" data-type="ward-delete" data-id="${ward.id}">Delete</button>
        </td>
      `;
      wardBody.appendChild(tr);
    }
  }

  function renderZoneTable() {
    const data = currentData();
    const zones = data.zones.filter((zone) => zone.wardId === activeWardId);
    zoneBody.innerHTML = "";
    for (const zone of zones) {
      const tr = document.createElement("tr");
      tr.innerHTML = `
        <td>${zone.name}</td>
        <td>${zone.postcodes.join(", ")}</td>
        <td>
          <button class="action-btn" data-type="zone-edit" data-id="${zone.id}">Edit</button>
          <button class="action-btn delete" data-type="zone-delete" data-id="${zone.id}">Delete</button>
        </td>
      `;
      zoneBody.appendChild(tr);
    }
  }

  function renderAddressTable() {
    const data = currentData();
    const zoneId = editingZoneId || data.zones.find((zone) => zone.wardId === activeWardId)?.id || "";
    const addresses = data.addresses.filter((address) => address.zoneId === zoneId);
    addressBody.innerHTML = "";
    for (const address of addresses) {
      const tr = document.createElement("tr");
      tr.innerHTML = `
        <td>${address.address}</td>
        <td>${address.postcode}</td>
        <td>${address.eligibleVoters}</td>
      `;
      addressBody.appendChild(tr);
    }
  }

  function renderWardSelector() {
    const data = currentData();
    ensureActiveWardExists();
    setSelectOptions(
      adminWardSelector,
      data.wards.map((ward) => ({ value: ward.id, label: ward.name })),
      data.wards.length ? "Select ward" : "Create ward first",
      activeWardId
    );
  }

  function ensureMap() {
    if (zoneMap || typeof L === "undefined") return;
    zoneMap = L.map(zoneMapCanvas).setView([54.9, -1.4], 12);
    L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
      maxZoom: 19,
      attribution: "&copy; OpenStreetMap contributors"
    }).addTo(zoneMap);
    zoneGeoLayer = L.geoJSON(null, {
      style: {
        color: "#1d6c39",
        weight: 2,
        fillColor: "#2f8f4e",
        fillOpacity: 0.2
      }
    }).addTo(zoneMap);
    zoneMarkerLayer = L.layerGroup().addTo(zoneMap);
  }

  function renderZoneMap() {
    ensureMap();
    if (!zoneMap || !zoneGeoLayer || !zoneMarkerLayer) return;

    zoneGeoLayer.clearLayers();
    zoneMarkerLayer.clearLayers();

    const activeZone = currentData().zones.find((zone) => zone.id === editingZoneId)
      || currentData().zones.find((zone) => zone.wardId === activeWardId)
      || null;

    if (!activeZone) {
      zoneMapWarning.textContent = "Select or edit a zone to view map data.";
      return;
    }

    const zoneAddresses = currentData().addresses.filter((address) => address.zoneId === activeZone.id);
    for (const address of zoneAddresses) {
      if (typeof address.lat === "number" && typeof address.lng === "number") {
        L.circleMarker([address.lat, address.lng], { radius: 5, color: "#1d6c39" })
          .bindTooltip(`${address.address} (${address.eligibleVoters})`)
          .addTo(zoneMarkerLayer);
      }
    }

    const geometry = normalizeZoneGeometry(activeZone.geometry);
    if (geometry) {
      zoneGeoLayer.addData(geometry);
      const bounds = zoneGeoLayer.getBounds();
      if (bounds.isValid()) {
        zoneMap.fitBounds(bounds.pad(0.1));
      }
      zoneMapWarning.textContent = "Zone geometry loaded.";
    } else if (zoneMarkerLayer.getLayers().length > 0) {
      const markerBounds = L.featureGroup(zoneMarkerLayer.getLayers()).getBounds();
      if (markerBounds.isValid()) zoneMap.fitBounds(markerBounds.pad(0.25));
      zoneMapWarning.textContent = "No zone geometry. Showing address markers only.";
    } else {
      zoneMapWarning.textContent = "Geometry unavailable for selected zone. Editing remains enabled.";
    }
  }

  function renderAll() {
    renderWardSelector();
    renderWardTable();
    renderZoneTable();
    renderAddressTable();
    renderPostcodePicker();
    renderZoneMap();
    if (zoneMap) {
      setTimeout(() => zoneMap.invalidateSize(), 0);
    }
  }

  datasetNewButton.addEventListener("click", () => {
    draftDataset = createEmptyDataset();
    activeWardId = "";
    hasDraftChanges = true;
    resetWardForm();
    resetZoneForm();
    renderAll();
    updateDraftStatus("Created new empty draft dataset.");
    decryptOutput.textContent = "Created new empty draft dataset.";
  });

  datasetLoadBackupButton.addEventListener("click", async () => {
    decryptOutput.textContent = "";
    const file = encryptedFileInput.files && encryptedFileInput.files[0];
    if (!file) {
      decryptOutput.textContent = "Select encrypted backup file.";
      return;
    }
    try {
      const passphrase = getUnlockedDatasetPassphrase();
      const bundle = JSON.parse(await file.text());
      draftDataset = await decryptDatasetPayload(bundle, passphrase);
      activeWardId = draftDataset.wards[0]?.id || "";
      hasDraftChanges = false;
      resetWardForm();
      resetZoneForm();
      renderAll();
      updateDraftStatus("Draft loaded from encrypted dataset.");
      decryptOutput.textContent = "Decryption successful. Draft loaded for admin editing.";
    } catch (error) {
      const message = error instanceof Error ? error.message : "Decryption failed.";
      decryptOutput.textContent = `Decryption error: ${message}`;
    }
  });

  datasetApplyButton.addEventListener("click", () => {
    state.dataset = normalizeDataset(JSON.parse(JSON.stringify(currentData())));
    hasDraftChanges = false;
    updateDraftStatus("Draft applied to active dataset.");
    notifyDatasetChanged();
  });

  datasetDiscardButton.addEventListener("click", () => {
    draftDataset = normalizeDataset(JSON.parse(JSON.stringify(state.dataset || createEmptyDataset())));
    activeWardId = draftDataset.wards[0]?.id || "";
    hasDraftChanges = false;
    resetWardForm();
    resetZoneForm();
    renderAll();
    updateDraftStatus("Draft discarded and reset to applied dataset.");
  });

  adminWardSelector.addEventListener("change", () => {
    setActiveWard(adminWardSelector.value, false);
  });

  wardForm.addEventListener("submit", (event) => {
    event.preventDefault();
    const data = currentData();
    const name = wardNameInput.value.trim();
    if (!name) return;
    if (editingWardId) {
      const ward = data.wards.find((item) => item.id === editingWardId);
      if (ward) ward.name = name;
    } else {
      const id = crypto.randomUUID();
      data.wards.push({ id, name });
      if (!activeWardId) activeWardId = id;
    }
    resetWardForm();
    renderAll();
    markDirty("Ward saved in draft.");
  });

  wardCancel.addEventListener("click", resetWardForm);

  registerUploadForm.addEventListener("submit", async (event) => {
    event.preventDefault();
    registerUploadOutput.textContent = "";
    const ward = getActiveWard();
    const file = registerCsvFile.files && registerCsvFile.files[0];
    if (!ward || !file) {
      registerUploadOutput.textContent = "Select active ward and CSV file.";
      return;
    }
    try {
      const text = await file.text();
      const result = importRegisterCsv(text, ward.id);
      renderAll();
      registerUploadOutput.textContent = `Register replaced for ${ward.name}. Households: ${result.households}. ${result.warnings[0] || ""}`.trim();
    } catch (error) {
      const message = error instanceof Error ? error.message : "Upload failed.";
      registerUploadOutput.textContent = `Upload error: ${message}`;
    }
  });

  zonePostcodesInput.addEventListener("focus", () => {
    prePickerPostcodes = parsePostcodes(zonePostcodesInput.value);
    renderPostcodePicker();
  });
  postcodePickerCancel.addEventListener("click", () => applyPickerSelection("cancel"));
  postcodePickerReplace.addEventListener("click", () => applyPickerSelection("replace"));
  postcodePickerAppend.addEventListener("click", () => applyPickerSelection("append"));

  zoneForm.addEventListener("submit", (event) => {
    event.preventDefault();
    const data = currentData();
    const wardId = activeWardId;
    const name = zoneNameInput.value.trim();
    const postcodes = parsePostcodes(zonePostcodesInput.value);
    const geometryText = zoneGeometryInput.value.trim();
    const geometry = geometryText ? normalizeZoneGeometry(geometryText) : null;
    if (geometryText && !geometry) {
      zoneSaveOutput.textContent = "Invalid GeoJSON in zone geometry field.";
      return;
    }
    zoneSaveOutput.textContent = "";
    if (!wardId || !name || postcodes.length === 0) {
      zoneSaveOutput.textContent = "Ward, zone name, and postcodes are required.";
      return;
    }

    const overlap = getZoneOverlapPostcodes(editingZoneId, wardId, postcodes);
    if (overlap.length > 0) {
      zoneSaveOutput.textContent = `Blocked: postcode overlap with another zone in this ward (${overlap.join(", ")}).`;
      return;
    }

    const knownPostcodes = new Set(getWardPostcodes(wardId));
    const unknown = postcodes.filter((postcode) => !knownPostcodes.has(postcode));
    const warning = unknown.length > 0 ? `Warning: unknown register postcodes (${unknown.join(", ")}).` : "";

    if (editingZoneId) {
      const zone = data.zones.find((item) => item.id === editingZoneId);
      if (zone) {
        zone.wardId = wardId;
        zone.name = name;
        zone.postcodes = postcodes;
        zone.geometry = geometry;
      }
    } else {
      data.zones.push({ id: crypto.randomUUID(), wardId, name, postcodes, geometry });
    }
    data.addresses = rebuildDerivedAddresses(data.zones, data.registerHouseholds);
    resetZoneForm();
    renderAll();
    markDirty(`Zone saved in draft. ${warning}`.trim());
    zoneSaveOutput.textContent = warning || "Zone saved.";
  });

  zoneCancel.addEventListener("click", resetZoneForm);

  document.addEventListener("click", (event) => {
    const target = event.target;
    if (!(target instanceof HTMLButtonElement)) return;
    const { type, id } = target.dataset;
    if (!type || !id) return;
    const data = currentData();

    if (type === "ward-edit") {
      const ward = data.wards.find((item) => item.id === id);
      if (!ward) return;
      editingWardId = ward.id;
      wardNameInput.value = ward.name;
      return;
    }

    if (type === "ward-delete") {
      data.wards = data.wards.filter((item) => item.id !== id);
      const removedZoneIds = data.zones.filter((zone) => zone.wardId === id).map((zone) => zone.id);
      data.zones = data.zones.filter((zone) => zone.wardId !== id);
      data.registerHouseholds = data.registerHouseholds.filter((entry) => entry.wardId !== id);
      data.addresses = rebuildDerivedAddresses(data.zones, data.registerHouseholds);
      resetWardForm();
      renderAll();
      markDirty("Ward deleted from draft.");
      return;
    }

    if (type === "zone-edit") {
      const zone = data.zones.find((item) => item.id === id);
      if (!zone) return;
      setActiveWard(zone.wardId, true);
      editingZoneId = zone.id;
      zoneNameInput.value = zone.name;
      zonePostcodesInput.value = zone.postcodes.join("\n");
      zoneGeometryInput.value = zone.geometry ? JSON.stringify(zone.geometry, null, 2) : "";
      prePickerPostcodes = [...zone.postcodes];
      renderPostcodePicker();
      renderZoneMap();
      return;
    }

    if (type === "zone-delete") {
      data.zones = data.zones.filter((item) => item.id !== id);
      if (editingZoneId === id) editingZoneId = null;
      data.addresses = rebuildDerivedAddresses(data.zones, data.registerHouseholds);
      resetZoneForm();
      renderAll();
      markDirty("Zone deleted from draft.");
    }
  });

  zoneMapToggle.addEventListener("click", () => {
    zoneMapPanel.classList.toggle("collapsed");
    zoneMapToggle.textContent = zoneMapPanel.classList.contains("collapsed") ? "Expand map" : "Collapse map";
    if (zoneMap && !zoneMapPanel.classList.contains("collapsed")) {
      setTimeout(() => zoneMap.invalidateSize(), 0);
    }
  });

  zoneMapLocate.addEventListener("click", () => {
    ensureMap();
    if (!zoneMap || !navigator.geolocation) {
      zoneMapWarning.textContent = "GPS unavailable in this browser.";
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (position) => {
        const latLng = [position.coords.latitude, position.coords.longitude];
        if (zoneLocateMarker) zoneMap.removeLayer(zoneLocateMarker);
        zoneLocateMarker = L.circleMarker(latLng, {
          radius: 7,
          color: "#1d6c39",
          fillColor: "#2f8f4e",
          fillOpacity: 0.9
        }).addTo(zoneMap);
        zoneLocateMarker.bindTooltip("Your location").openTooltip();
        zoneMap.setView(latLng, Math.max(zoneMap.getZoom(), 15));
        zoneMapWarning.textContent = "Showing your current location.";
      },
      () => {
        zoneMapWarning.textContent = "Location permission denied or unavailable.";
      },
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 60000 }
    );
  });

  encryptForm.addEventListener("submit", async (event) => {
    event.preventDefault();
    encryptOutput.textContent = "";
    try {
      const passphrase = getUnlockedDatasetPassphrase();
      const bundle = await encryptDatasetPayload(currentData(), passphrase);
      downloadJsonFile("dataset.encrypted.json", bundle);
      encryptOutput.textContent = `Encrypted successfully (version ${bundle.version}).`;
    } catch (error) {
      const message = error instanceof Error ? error.message : "Encryption failed.";
      encryptOutput.textContent = `Encryption error: ${message}`;
    }
  });

  draftDataset = normalizeDataset(JSON.parse(JSON.stringify(state.dataset || createEmptyDataset())));
  activeWardId = draftDataset.wards[0]?.id || "";
  hasDraftChanges = false;
  updateDraftStatus("Draft initialized from applied dataset.");
  renderAll();
}
