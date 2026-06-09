# PhishGuard

A Chrome extension that detects phishing and social engineering patterns in Gmail in real time, powered by Claude AI.

## Demo

**[Watch the quick walkthrough on Loom](https://www.loom.com/share/ae64a1bbddec4abea680b4e72029f013)**

### Legitimate email — low risk

![PhishGuard analysing a legitimate email — low risk](icons/screenshot-positive.png)

### Phishing email — high risk

![PhishGuard detecting a phishing email — high risk](icons/screenshot-negative.png)

## How it works

1. Open any email in Gmail
2. Click the PhishGuard extension icon
3. Click **Analyse this email**
4. Get a structured risk assessment in seconds — risk level, score, detected signals, and a recommendation

PhishGuard reads the email directly from the Gmail DOM (subject, sender, body, links) and sends it to the Claude API for analysis. It identifies signals like:

- Sender domain spoofing (display name vs actual email mismatch)
- Brand impersonation (lookalike domains mimicking known brands)
- Urgency and pressure language
- Link destination mismatches (display text ≠ actual URL)
- Payment or credential harvesting patterns
- Reply-To address manipulation

## Setup

### Prerequisites

- Google Chrome
- An [Anthropic API key](https://console.anthropic.com) (free tier available)

### Installation

1. Clone this repo:
   ```bash
   git clone https://github.com/faizanahmkhan/phishguard.git
   ```

2. Open Chrome and go to `chrome://extensions/`

3. Enable **Developer mode** (top right toggle)

4. Click **Load unpacked** and select the `phishguard` folder

5. Click the PhishGuard icon in your toolbar and add your Anthropic API key

### API key

Your key is stored locally using `chrome.storage.local` and is only ever sent to `api.anthropic.com`. It is never logged or transmitted anywhere else.

### API cost

PhishGuard uses Claude Haiku 4.5, Anthropic's fastest and cheapest model. Each scan typically costs a fraction of a cent (~1,500 input tokens + ~400 output tokens). Casual personal use is usually well within the free tier.

## Privacy

When you click **Analyse this email**, the following data from the open Gmail message is sent to [Anthropic's API](https://api.anthropic.com) for analysis:

- Email subject
- Sender name and email address
- Reply-To address (if present)
- Email body text (capped at 3,000 characters)
- External links (URL and display text)

Your Anthropic API key is stored locally in Chrome and is only used to authenticate requests to Anthropic. No data is sent to any other server.

## Disclaimer

PhishGuard is an AI-assisted tool, not a guarantee of safety. Claude can miss sophisticated phishing attempts or flag legitimate emails. Always verify suspicious messages through official channels before clicking links or sharing credentials.

## Development

No build step required — edit files and reload the extension.

1. Load the extension once via **Load unpacked** (see Installation above)
2. After code changes, go to `chrome://extensions/` and click the **refresh** icon on PhishGuard
3. If you changed `src/content.js`, also refresh the Gmail tab
4. For popup UI work: right-click the extension icon → **Inspect popup**

| File changed | Action |
|---|---|
| `popup.html` / `popup.js` | Reload extension, reopen popup |
| `src/background.js` | Reload extension |
| `src/content.js` | Reload extension + refresh Gmail tab |
| `manifest.json` | Reload extension |

## Project structure

```
phishguard/
├── manifest.json         # Chrome Manifest V3 config
├── popup.html            # Extension popup UI
├── popup.js              # Popup controller and result renderer
├── src/
│   ├── content.js        # Gmail DOM scraper (content script)
│   └── background.js     # Claude API integration (service worker)
└── icons/
    ├── icon16.png
    ├── icon48.png
    ├── icon128.png
    ├── screenshot-positive.png
    └── screenshot-negative.png
```

## Tech

- **Chrome Extensions Manifest V3** — content scripts, service workers, `chrome.storage`
- **Claude Haiku 4.5** — fast, cost-efficient model for real-time analysis
- **Vanilla JS** — no build step, load unpacked and go

## Limitations

- Gmail only (Chrome, web version)
- Requires an Anthropic API key (bring your own)
- Gmail's DOM selectors can change — if extraction stops working, open an issue

## Roadmap

- Outlook Web support
- Analysis history / log
- Bulk scan for inbox triage
- Optional: webhook integration for team alerts
