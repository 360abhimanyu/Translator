const STORAGE_KEY = "azureTranslatorSettings.v1";
const TRANSLATOR_ENDPOINT = "https://api.cognitive.microsofttranslator.com";

function qs(id) {
  const element = document.getElementById(id);
  if (!element) throw new Error(`Missing element: #${id}`);
  return element;
}

function now() {
  return new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", second: "2-digit" });
}

function appendLog(line) {
  const logEl = qs("log");
  const prefix = `[${now()}] `;
  logEl.textContent = `${logEl.textContent}${logEl.textContent ? "\n" : ""}${prefix}${line}`;
  logEl.scrollTop = logEl.scrollHeight;
}

function setBadge(id, text, kind) {
  const el = qs(id);
  el.textContent = text;
  if (kind === "good") el.style.borderColor = "rgba(46, 229, 157, 0.35)";
  else if (kind === "bad") el.style.borderColor = "rgba(255, 90, 106, 0.35)";
  else el.style.borderColor = "rgba(255, 255, 255, 0.18)";
}

function loadSettings() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return { key: "", region: "" };
    const parsed = JSON.parse(raw);
    return { key: String(parsed.key || ""), region: String(parsed.region || "") };
  } catch {
    return { key: "", region: "" };
  }
}

function saveSettings(settings) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(settings));
}

function clearSettings() {
  localStorage.removeItem(STORAGE_KEY);
}

function updateSettingsStatus() {
  const { key, region } = loadSettings();
  if (key && region) setBadge("settingsStatus", "Settings: saved", "good");
  else if (key || region) setBadge("settingsStatus", "Settings: partial", "neutral");
  else setBadge("settingsStatus", "Settings: not saved", "neutral");
}

function getConnectionOrThrow() {
  const key = qs("translatorKey").value.trim();
  const region = qs("translatorRegion").value.trim();
  if (!key) throw new Error("Missing Translator key. Paste your key in Connection → Translator key.");
  if (!region) throw new Error("Missing region. Enter your region (e.g. eastus).");
  return { key, region };
}

function setCharCount() {
  const input = qs("inputText").value || "";
  qs("charCount").textContent = String(input.length);
}

function option(label, value) {
  const opt = document.createElement("option");
  opt.value = value;
  opt.textContent = label;
  return opt;
}

function formatLangLabel(code, details) {
  const name = details?.name || code;
  const nativeName = details?.nativeName;
  if (nativeName && nativeName !== name) return `${name} — ${nativeName} (${code})`;
  return `${name} (${code})`;
}

async function fetchLanguages() {
  const url = `${TRANSLATOR_ENDPOINT}/languages?api-version=3.0&scope=translation`;
  const res = await fetch(url, { method: "GET" });
  if (!res.ok) throw new Error(`Failed to load language list (${res.status}).`);
  const json = await res.json();
  const map = json?.translation || {};
  return map;
}

function fillLanguageSelects(langMap) {
  const fromSel = qs("fromLang");
  const toSel = qs("toLang");

  fromSel.innerHTML = "";
  toSel.innerHTML = "";

  fromSel.appendChild(option("Auto Detect", "auto"));

  const items = Object.entries(langMap)
    .map(([code, details]) => ({ code, details }))
    .sort((a, b) => (a.details?.name || a.code).localeCompare(b.details?.name || b.code));

  for (const item of items) {
    const label = formatLangLabel(item.code, item.details);
    fromSel.appendChild(option(label, item.code));
    toSel.appendChild(option(label, item.code));
  }

  // sensible defaults
  fromSel.value = "auto";
  toSel.value = items.some((x) => x.code === "en") ? "en" : (items[0]?.code || "en");
}

async function reloadLanguages() {
  setBadge("apiStatus", "API: loading languages…", "neutral");
  appendLog("Loading languages…");
  try {
    const map = await fetchLanguages();
    fillLanguageSelects(map);
    appendLog(`Loaded ${Object.keys(map).length} languages.`);
    setBadge("apiStatus", "API: idle", "good");
  } catch (err) {
    setBadge("apiStatus", "API: languages failed", "bad");
    appendLog(err instanceof Error ? err.message : String(err));
    // fallback minimal set
    const fallback = {
      en: { name: "English", nativeName: "English" },
      hi: { name: "Hindi", nativeName: "हिन्दी" },
      fr: { name: "French", nativeName: "Français" },
      de: { name: "German", nativeName: "Deutsch" },
      es: { name: "Spanish", nativeName: "Español" },
      ja: { name: "Japanese", nativeName: "日本語" },
      "zh-Hans": { name: "Chinese (Simplified)", nativeName: "中文(简体)" },
      ru: { name: "Russian", nativeName: "Русский" },
      ar: { name: "Arabic", nativeName: "العربية" },
      ko: { name: "Korean", nativeName: "한국어" },
    };
    fillLanguageSelects(fallback);
    appendLog("Loaded fallback language list.");
  }
}

function setDetected(lang, score) {
  qs("detectedLang").textContent = lang || "—";
  qs("detectedScore").textContent = typeof score === "number" ? score.toFixed(2) : "—";
}

async function translate() {
  const input = qs("inputText").value.trim();
  if (!input) {
    appendLog("Enter input text to translate.");
    return;
  }

  const { key, region } = getConnectionOrThrow();
  const from = qs("fromLang").value;
  const to = qs("toLang").value;
  if (!to) throw new Error("Select a target language (To).");

  setBadge("apiStatus", "API: translating…", "neutral");
  appendLog(`Translating (${from} → ${to})…`);
  setDetected(null, null);

  const params = new URLSearchParams({ "api-version": "3.0", to });
  if (from && from !== "auto") params.set("from", from);
  const url = `${TRANSLATOR_ENDPOINT}/translate?${params.toString()}`;

  const res = await fetch(url, {
    method: "POST",
    headers: {
      "Ocp-Apim-Subscription-Key": key,
      "Ocp-Apim-Subscription-Region": region,
      "Content-Type": "application/json",
    },
    body: JSON.stringify([{ text: input }]),
  });

  if (!res.ok) {
    const text = await res.text().catch(() => "");
    throw new Error(`Translate failed (${res.status}). ${text}`.trim());
  }

  const json = await res.json();
  const item = Array.isArray(json) ? json[0] : null;
  const translated = item?.translations?.[0]?.text;
  if (!translated) throw new Error("No translation returned.");

  qs("outputText").value = translated;

  if (from === "auto") {
    const detected = item?.detectedLanguage?.language;
    const score = item?.detectedLanguage?.score;
    setDetected(detected || "—", typeof score === "number" ? score : null);
  }

  setBadge("apiStatus", "API: done", "good");
  appendLog("Done.");
}

async function copyToClipboard(text) {
  if (!navigator.clipboard) throw new Error("Clipboard API unavailable in this browser context.");
  await navigator.clipboard.writeText(text);
}

async function pasteFromClipboard() {
  if (!navigator.clipboard) throw new Error("Clipboard API unavailable in this browser context.");
  return await navigator.clipboard.readText();
}

function wireUi() {
  const settings = loadSettings();
  qs("translatorKey").value = settings.key;
  qs("translatorRegion").value = settings.region;
  updateSettingsStatus();

  qs("toggleKeyVisibility").addEventListener("click", () => {
    const input = qs("translatorKey");
    input.type = input.type === "password" ? "text" : "password";
  });

  qs("saveSettings").addEventListener("click", () => {
    const key = qs("translatorKey").value.trim();
    const region = qs("translatorRegion").value.trim();
    saveSettings({ key, region });
    updateSettingsStatus();
    appendLog("Saved settings locally.");
  });

  qs("clearSettings").addEventListener("click", () => {
    clearSettings();
    qs("translatorKey").value = "";
    qs("translatorRegion").value = "";
    updateSettingsStatus();
    appendLog("Cleared settings.");
  });

  qs("reloadLang").addEventListener("click", async () => {
    await reloadLanguages();
  });

  qs("swapLang").addEventListener("click", () => {
    const fromSel = qs("fromLang");
    const toSel = qs("toLang");
    const from = fromSel.value;
    const to = toSel.value;
    if (from === "auto") {
      // can't swap into auto reliably; just set 'from' = current 'to'
      fromSel.value = to;
      return;
    }
    fromSel.value = to;
    toSel.value = from;
  });

  qs("doTranslate").addEventListener("click", async () => {
    try {
      await translate();
    } catch (err) {
      setBadge("apiStatus", "API: error", "bad");
      appendLog(err instanceof Error ? err.message : String(err));
    }
  });

  qs("clearAll").addEventListener("click", () => {
    qs("inputText").value = "";
    qs("outputText").value = "";
    setDetected(null, null);
    setCharCount();
  });

  qs("copyOutput").addEventListener("click", async () => {
    try {
      await copyToClipboard(qs("outputText").value);
      appendLog("Copied output to clipboard.");
    } catch (err) {
      appendLog(err instanceof Error ? err.message : String(err));
    }
  });

  qs("pasteInput").addEventListener("click", async () => {
    try {
      const text = await pasteFromClipboard();
      qs("inputText").value = text || "";
      setCharCount();
      appendLog("Pasted into input.");
    } catch (err) {
      appendLog(err instanceof Error ? err.message : String(err));
    }
  });

  qs("inputText").addEventListener("input", setCharCount);
}

async function init() {
  setBadge("apiStatus", "API: idle", "neutral");
  setCharCount();
  wireUi();
  await reloadLanguages();
  appendLog("Ready.");
}

document.addEventListener("DOMContentLoaded", () => {
  init().catch((err) => appendLog(err instanceof Error ? err.message : String(err)));
});

