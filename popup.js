const DEFAULTS = { enabled: true, mode: "hide", strict: false };
const els = {
  enabled: document.getElementById("enabled"),
  mode: document.getElementById("mode"),
  strict: document.getElementById("strict"),
};

chrome.storage.sync.get(DEFAULTS, (s) => {
  els.enabled.checked = s.enabled;
  els.mode.value = s.mode;
  els.strict.checked = s.strict;
});

els.enabled.addEventListener("change", () => chrome.storage.sync.set({ enabled: els.enabled.checked }));
els.mode.addEventListener("change", () => chrome.storage.sync.set({ mode: els.mode.value }));
els.strict.addEventListener("change", () => chrome.storage.sync.set({ strict: els.strict.checked }));
