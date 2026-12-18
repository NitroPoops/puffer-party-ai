# Puffer Party Rare Answer Finder

A Chrome Manifest V3 extension for practising category trivia on [Krillion](https://krillion.io/party). Pick a question and suggestions appear as the model writes them. A compact layout keeps the question and first batch together on typical laptop screens.

## Install locally

1. Download and extract the project. No build step is required.
2. Open `chrome://extensions`, enable **Developer mode**, and click **Load unpacked**.
3. Choose the **extension** folder containing manifest.json. If you downloaded the extension-only ZIP, choose its extracted folder.
4. Open the toolbar popup. Save your own OpenAI API key and choose GPT-6.1 Terra (default), [GPT-6.2 Sol](https://developers.openai.com/api/docs/models/gpt-6.2-sol) or a compatible custom Responses API model.
5. Refresh Krillion. Use the extension for private practice where assistance is permitted.

## Controls

| Action | Result |
| --- | --- |
| Pick question | Click the question on the page to search once. Escape cancels selection. |
| Find answers or Enter | Search the editable question. Shift + Enter inserts a line break. |
| Auto-search | Search when the selected question changes. Off on first install to limit spending. |
| Click an answer | Copy it. The extension never submits guesses. |
| Tick or Undo | Hide a suggestion or restore the last hidden one. |
| + 10 more | Request a fresh batch while excluding earlier suggestions. |
| Drag the header, minimise or press Alt + Q | Move, collapse or hide the panel. |

## How autocorrect works

The game can accept a different word from the one a player typed. The content script observes the current player's success bubble (`.pf-seat.me .pf-say.ok`) and matches its displayed answer after normalising case, Unicode and spacing. If you type Kea and the game accepts Kiwi, only Kiwi disappears. A rejected guess, an unmatched spelling or another player's answer leaves the list alone. Use the tick if the site's markup changes or a synonym doesn't match.

A Shadow DOM isolates the panel styles. A Chrome runtime port streams parsed answers from the service worker. Changing questions disconnects the previous request. The panel keeps up to 50 initial batches in memory. New requests can still incur charges. Rarity labels and hints are model estimates and the game may reject suggestions.

## Privacy and distribution

The content script runs on krillion.io. Chrome local extension storage holds the API key, model, selected question selector and auto-search preference. Local storage is not an encrypted vault. Remove the key from the toolbar popup on shared machines. Never bundle a real key in source code.

Searches send the selected or manually entered question and any excluded suggestions to the OpenAI Responses API with storage disabled for the response. Selecting a large page element can include unrelated text. Check the selection before enabling automatic searches. The extension has no analytics or developer server. Review [OpenAI data controls](https://platform.openai.com/docs/guides/your-data) before use.

## Development

Run the browser test from the repository root with Python 3.12.

```sh
python -m pip install playwright
python -m playwright install chromium
python tests/smoke.py
```

The default test loads the unpacked extension into Chromium and simulates a game and API stream. GitHub Actions runs the same command. Set HEADLESS_SHELL to a Chromium headless shell executable for a fallback test with simulated extension APIs. The fallback passed during development. The full extension run, a live API call and a live game still need verification.

Before releasing, check a private round with an accepted correction, a rejected guess, consecutive categories and a long prompt. Confirm model access and review game rules. For a store build, zip the contents of extension with manifest.json at the archive root. No affiliation with Krillion or OpenAI.
