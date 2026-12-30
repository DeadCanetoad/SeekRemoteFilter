// SEEK True Remote Filter - content script
// Runs on every SEEK page. Looks at each job card in the search results,
// decides whether it looks genuinely remote, and hides/dims it if not.

const DEFAULTS = { enabled: false, mode: "dim", strict: true };
let settings = { ...DEFAULTS };

// ---------- 1. Classification rules (edit these to tune the filter) ----------

// Phrases that suggest the role is NOT fully remote.
const NOT_REMOTE_PATTERNS = [
  /\bhybrid\b/,
  /\bon[- ]?site\b/,
  /\bin[- ]the[- ]office\b/,
  /\bin[- ]office\b/,
  /\boffice[- ]based\b/,
  /\bin[- ]person\b/,
  /\b(one|two|three|four|[1-4])\s*days?\s*(a|per|each|in the|\/)\s*(week|wk|office)/,
  /\b(one|two|three|four|[1-4])\s*days?\s*(wfh|work(ing)? from home|remote)/,
  /\bpartially remote\b/,
  /\bpart[- ]remote\b/,
  /\bflexible (work|working) (location|arrangement)s?\b.*\boffice\b/,
  /\bcbd\b.*\boffice\b/,
];

// Phrases that clearly say the role IS fully remote. These override the
// "not remote" patterns above (e.g. "fully remote, no office required").
const STRONG_REMOTE_PATTERNS = [
  /\bfully[- ]remote\b/,
  /\b100\s?%\s*remote\b/,
  /\bremote[- ]first\b/,
  /\bremote[- ]only\b/,
  /\bwork(ing)? from anywhere\b/,
  /\bno office\b/,
  /\bfully (work from home|wfh)\b/,
  /\b100\s?%\s*(work from home|wfh)\b/,
];

// Weak "remote" signals - used only in strict mode.
const ANY_REMOTE_PATTERNS = [/\bremote\b/, /\bwork from home\b/, /\bwfh\b/, /\bwork-from-home\b/];

// Signs that a job SEEK labels "Remote" still expects regular office days.
// Deliberately narrower than NOT_REMOTE_PATTERNS: a bare "hybrid", "on-site" or
// "3 days per week" is often harmless in these ads ("hybrid cloud", part-time).
const OFFICE_DAYS_PATTERNS = [
  /\b(one|two|three|four|five|[1-5])\s*days?\s*((a|per|each)\s*(week|wk|fortnight|month)\s*)?(in|at)\s*(the |our )?([a-z]+ )?office\b/,
  /\b(one|two|three|four|[1-4])\s*days?\s*(wfh|work(ing)? from home|remote)\b/,
  /\boffice[- ]based\b/,
  /\bpartially remote\b/,
  /\bpart[- ]remote\b/,
];

// label: SEEK's own work arrangement, e.g. "(Remote)" or "(Hybrid)". SEEK shows
// no label on on-site jobs, so those (and any new label) fall back to the text.
function classify(text, label = "") {
  const t = text.toLowerCase();
  if (/\bhybrid\b|\bon[- ]?site\b/i.test(label)) return "not-remote";
  if (/\bremote\b/i.test(label)) {
    if (STRONG_REMOTE_PATTERNS.some((re) => re.test(t))) return "remote";
    return OFFICE_DAYS_PATTERNS.some((re) => re.test(t)) ? "not-remote" : "remote";
  }
  if (STRONG_REMOTE_PATTERNS.some((re) => re.test(t))) return "remote";
  if (NOT_REMOTE_PATTERNS.some((re) => re.test(t))) return "not-remote";
  if (settings.strict && !ANY_REMOTE_PATTERNS.some((re) => re.test(t))) return "not-remote";
  return "remote";
}

// ---------- 2. Finding job cards on the page ----------

function findCards() {
  const cards = new Set();
  document
    .querySelectorAll(
      '[data-automation="normalJob"], [data-automation="premiumJob"], article[data-card-type="JobCard"]'
    )
    .forEach((el) => cards.add(el));

  // Fallback if SEEK renames the card attribute: start from the title link.
  if (cards.size === 0) {
    document.querySelectorAll('[data-automation="jobTitle"]').forEach((a) => {
      const card = a.closest("article") || a.closest("li") || a.parentElement?.parentElement;
      if (card) cards.add(card);
    });
  }
  return cards;
}

// Joins the card's text with spaces. Unlike innerText, the result is the same
// whether or not the card is hidden, so hiding a card can't change its status.
function textOf(node) {
  const walker = document.createTreeWalker(node, NodeFilter.SHOW_TEXT);
  const parts = [];
  while (walker.nextNode()) parts.push(walker.currentNode.data);
  return parts.join(" ").replace(/\s+/g, " ").trim();
}

function arrangementLabel(card) {
  const labelEl = card.querySelector('[data-testid="work-arrangement"]');
  return labelEl ? textOf(labelEl) : "";
}

// ---------- 3. Applying the result ----------

function applyToCard(card) {
  if (!settings.enabled) {
    card.removeAttribute("data-rf-status");
    return false;
  }
  const status = classify(textOf(card), arrangementLabel(card));
  card.setAttribute("data-rf-status", status);
  card.setAttribute("data-rf-mode", settings.mode);
  return status === "not-remote";
}

// Only touches the page when the text differs, so idle re-runs change nothing.
function setPillText(text) {
  if (pill.textContent !== text) pill.textContent = text;
}

let pill;
function updatePill(filteredCount, total) {
  if (!pill) {
    pill = document.createElement("div");
    pill.id = "rf-pill";
    pill.addEventListener("click", () => {
      // Clicking the badge toggles the filter on/off (saved across pages and sessions).
      chrome.storage.sync.set({ enabled: !settings.enabled });
    });
    pill.addEventListener("contextmenu", (e) => {
      e.preventDefault(); // suppress the browser's normal right-click menu
      togglePanel();
    });
    document.body.appendChild(pill);
  }
  pill.dataset.state = settings.enabled ? "on" : "off";
  if (!settings.enabled) {
    setPillText("Remote filter available \u2013 click to enable");
    pill.title = "Click to hide hybrid / on-site jobs. Right-click for settings.";
  } else if (total === 0) {
    setPillText("Remote filter: on (click to disable)");
    pill.title = "Click to turn the filter off. Right-click for settings.";
  } else {
    const verb = settings.mode === "hide" ? "hidden" : "dimmed";
    setPillText(`Remote filter: ${filteredCount} of ${total} ${verb} (right-click for options)`);
    pill.title = "Click to turn the filter off. Right-click for settings.";
  }
  syncPanel();
}

// ---------- Settings panel (right-click the badge) ----------

let panel, panelEls;

function el(tag, props = {}, children = []) {
  const node = document.createElement(tag);
  Object.assign(node, props);
  children.forEach((c) => node.append(c));
  return node;
}

function buildPanel() {
  const enabled = el("input", { type: "checkbox" });
  const strict = el("input", { type: "checkbox" });
  const mode = el("select", {}, [
    el("option", { value: "hide", textContent: "Hide them" }),
    el("option", { value: "dim", textContent: "Dim them (hover to see)" }),
  ]);

  enabled.addEventListener("change", () => chrome.storage.sync.set({ enabled: enabled.checked }));
  strict.addEventListener("change", () => chrome.storage.sync.set({ strict: strict.checked }));
  mode.addEventListener("change", () => chrome.storage.sync.set({ mode: mode.value }));

  panel = el("div", { id: "rf-panel" }, [
    el("h3", { textContent: "SEEK True Remote Filter" }),
    el("label", {}, [enabled, " Filter enabled"]),
    el("label", {}, ["Non-remote jobs:", mode]),
    el("label", {}, [strict, " Strict mode"]),
    el("small", { textContent: "Strict also hides jobs that never mention remote / work from home." }),
  ]);
  panelEls = { enabled, strict, mode };
  document.body.appendChild(panel);

  // Close on Escape or when clicking anywhere outside the panel/badge.
  document.addEventListener("keydown", (e) => e.key === "Escape" && (panel.style.display = "none"));
  document.addEventListener("click", (e) => {
    if (!panel.contains(e.target) && e.target !== pill) panel.style.display = "none";
  }, true);
}

function syncPanel() {
  if (!panel) return;
  panelEls.enabled.checked = settings.enabled;
  panelEls.strict.checked = settings.strict;
  panelEls.mode.value = settings.mode;
}

function togglePanel() {
  if (!panel) buildPanel();
  syncPanel();
  panel.style.display = panel.style.display === "block" ? "none" : "block";
}

function run() {
  const cards = findCards();
  let filtered = 0;
  cards.forEach((card) => {
    if (applyToCard(card)) filtered++;
  });
  updatePill(filtered, cards.size);
}

// ---------- 4. Keep up with SEEK's dynamic page ----------
// SEEK is a single-page app: results load and change without page reloads,
// so we watch for DOM changes and re-run (debounced).

let timer;
const observer = new MutationObserver((mutations) => {
  // Ignore our own badge/panel updates, otherwise run() would retrigger itself.
  const isOurs = (node) => pill?.contains(node) || panel?.contains(node);
  if (mutations.every((m) => isOurs(m.target))) return;
  clearTimeout(timer);
  timer = setTimeout(run, 250);
});

function init() {
  chrome.storage.sync.get(DEFAULTS, (stored) => {
    settings = { ...DEFAULTS, ...stored };
    run();
    observer.observe(document.body, { childList: true, subtree: true });
  });
}

// React instantly when settings are changed in the popup.
chrome.storage.onChanged.addListener((changes) => {
  for (const key in changes) settings[key] = changes[key].newValue;
  run();
});

init();
