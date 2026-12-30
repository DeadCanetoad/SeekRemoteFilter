# Remote Filter for SEEK

A small browser extension that hides or dims jobs on [SEEK](https://www.seek.com.au) that aren't genuinely remote.

SEEK has its own Remote filter, but some ads listed as remote still expect regular office days. This extension checks what each ad in the search results says as well as how SEEK labels it.

It works on `seek.com`, `seek.com.au` and `seek.co.nz`, in Chrome (and other Chromium browsers) and Firefox 128 or later.

> This is an independent project. It is not affiliated with or endorsed by SEEK.

## Install from source

Download or clone this repository, then:

**Chrome / Edge**

1. Open `chrome://extensions` (or `edge://extensions`).
2. Turn on **Developer mode**.
3. Choose **Load unpacked** and select the project folder.

**Firefox**

1. Open `about:debugging` and choose **This Firefox**.
2. Choose **Load Temporary Add-on** and select `manifest.json`.

Firefox removes temporary add-ons when it closes.

## Use

The filter is **off** when first installed. A badge appears at the bottom left of SEEK pages:

- **Click** the badge to turn the filter on or off.
- **Right-click** the badge for settings.

The same settings are available from the extension's toolbar button.

| Setting | Default | What it does |
|---|---|---|
| Filter enabled | Off | Turns filtering on or off. |
| Non-remote jobs | Dim | **Dim** fades them until you hover; **Hide** removes them from the list. |
| Strict mode | On | Also filters jobs that never mention remote or working from home. |

SEEK doesn't label on-site jobs, so with strict mode off most of them will still be shown.

## How jobs are classified

1. **Labelled Hybrid by SEEK:** filtered.
2. **Labelled Remote by SEEK:** kept, unless the ad mentions office days (such as "2 days per week in the office") or says it is office-based or partially remote. A clear phrase like "fully remote" overrides this.
3. **No label:** judged by its wording. Phrases like "fully remote" keep it; phrases like "hybrid", "on-site" or "office-based" filter it. If neither appears, strict mode decides.

Only the text shown in the search results is checked, not the full job ad, so some jobs will be misjudged. It's worth reading the ad before ruling a job in or out.

## Privacy

The extension collects no data and makes no network requests. Its only permission is `storage`, used to save your three settings. Your browser may sync those settings between your devices if you have sync turned on.

## Development

There is no build step or dependencies. After changing a file, reload the extension and refresh the SEEK page.

| File | Purpose |
|---|---|
| `content.js` | Finds and classifies job cards; adds the badge and settings panel |
| `content.css` | Styles for filtered jobs, the badge and the panel |
| `popup.html`, `popup.js` | Toolbar popup |
| `manifest.json` | Extension manifest (Manifest V3) |

To tune the filter, edit the pattern lists at the top of `content.js`.

To package a release, raise `version` in `manifest.json`, then run this in PowerShell 7:

```powershell
Compress-Archive -Path manifest.json, content.js, content.css, popup.html, popup.js, icons -DestinationPath RemoteFilter.zip -Force
```
