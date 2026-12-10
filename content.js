// SEEK True Remote Filter - content script
// Runs on every SEEK page. Looks at each job card in the search results,
// decides whether it looks genuinely remote, and hides/dims it if not.

const DEFAULTS = { enabled: true, mode: "hide", strict: false };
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

function classify(text) {
  const t = text.toLowerCase();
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

// ---------- 3. Applying the result ----------

function applyToCard(card) {
  if (!settings.enabled) {
    card.removeAttribute("data-rf-status");
    return false;
  }
  const status = classify(card.innerText || card.textContent || "");
  card.setAttribute("data-rf-status", status);
  card.setAttribute("data-rf-mode", settings.mode);
  return status === "not-remote";
}

let pill;
function updatePill(filteredCount, total) {
  if (!pill) {
    pill = document.createElement("div");
    pill.id = "rf-pill";
    document.body.appendChild(pill);
  }
  if (!settings.enabled || total === 0) {
    pill.style.display = "none";
    return;
  }
  pill.style.display = "block";
  const verb = settings.mode === "hide" ? "hidden" : "dimmed";
  pill.textContent = `Remote filter: ${filteredCount} of ${total} ${verb}`;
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
const observer = new MutationObserver(() => {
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
