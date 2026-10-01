# LinkedIn Contact Extractor — Chrome Extension

A Manifest V3 Chrome extension that extracts **email addresses** and **phone numbers** from LinkedIn profiles.

## How it works

1. **Contact info modal** – clicks the "Contact info" link on the profile, waits for LinkedIn's modal to load, and pulls `mailto:` / `tel:` links plus any plain-text contact details rendered inside it.
2. **Page scan** – regex-scans the full visible page text for email and phone patterns (catches anything in the About section or elsewhere).

Results from both sources are deduplicated and shown in the popup.

> **Note:** LinkedIn only reveals contact info to first-degree connections (or when the profile owner has made it public). The extension cannot bypass that — it works with whatever LinkedIn shows to the logged-in user.

---

## Installation (load unpacked)

1. Open **Chrome** → `chrome://extensions`
2. Enable **Developer mode** (top-right toggle)
3. Click **Load unpacked** and select the `extension/` folder in this repo
4. Navigate to any `linkedin.com/in/…` profile
5. Click the extension icon in the toolbar

---

## File layout

```
extension/
├── manifest.json   Manifest V3 config
├── content.js      Injected into LinkedIn profile pages
├── popup.html      Extension popup UI
├── popup.js        Popup logic (messages content script, renders results)
└── icons/
    ├── icon16.png
    ├── icon48.png
    └── icon128.png
```

---

## Popup features

- **Profile card** – shows the person's name and headline
- **Email / Phone sections** – each item has a one-click **Copy** button
- **Copy all as CSV** – copies every found item in `type,value` CSV format
- **Re-extract** – re-runs extraction without reloading the page

---

## Limitations & tips

| Situation | What happens |
|---|---|
| Not connected to the person | Modal shows "Connect to see contact info"; the page-scan fallback still runs |
| LinkedIn changes its DOM | Modal selectors may need updating in `content.js` (`getModal()`) |
| Phone/email in About section | Picked up automatically by the page-scan regex |
