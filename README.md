# Content Desk

A desktop app (Electron, macOS first) for running Andrii Tretiak's writing about Swarmery:

- **Чекає на мене**: comments and messages on LinkedIn and Substack that still wait for a reply. The whole branch is shown, and an item counts as pending only when no reply in its branch is Andrii's.
- **Відповіді**: Claude drafts two variants in Andrii's voice. You edit, then "Опублікувати" opens the exact place in an app window, prefills the text (it is also on the clipboard), and you press the site's own Post button. Nothing is posted without that click.
- **Статті і статистика**: posts from both platforms with views, opens, reactions, comments and shares. Every scan stores a snapshot, so growth over time is visible.
- **Нова стаття**: a studio with four modes: interview (one question at a time), web research with sources, topics and titles, and a draft assembled from the answers with assumptions marked.

## Install on a Mac

### From a release (no Node needed)

Download the zip for your Mac (arm64 for Apple Silicon) from Releases, unzip, move `Content Desk.app` to `/Applications`, then run once:

```bash
xattr -dr com.apple.quarantine "/Applications/Content Desk.app"
```

The build is not signed, so macOS blocks it until the quarantine flag is removed. Every push to main also builds the app in GitHub Actions (artifact `content-desk-mac`); a tag `v*` publishes a release.

### From source

```bash
git clone <this repo> content-desk && cd content-desk
./scripts/install-mac.sh
```

Requires Node.js 22+. The script builds the app, copies it to `/Applications` and puts an alias on the Desktop.

## First run

1. Акаунти і налаштування → Substack → Увійти. Sign in in the window that opens, then close it. Same for LinkedIn.
2. Paste an Anthropic API key (it is checked and stored encrypted with the macOS Keychain via Electron `safeStorage`).
3. Press "Сканувати зараз".

## How data is read

| Platform | How | Notes |
|---|---|---|
| Substack | JSON endpoints through the signed-in session: `/api/v1/post_management/published` (author stats), `/api/v1/post/{id}/comments` | Checked by hand on 2026-12-12. Notes replies are not read yet. |
| LinkedIn | Hidden window of the signed-in session reads `/in/<handle>/recent-activity/all/`, each post page with comments, `/messaging/`, `/notifications/` | LinkedIn has no API for this and its markup changes; selectors live in `electron/connectors/linkedin.cjs`. Scans are rare on purpose (default every 8 hours, max 12 posts opened per scan). |

All data stays on the Mac in `~/Library/Application Support/Content Desk/content-desk.json`. Browser sessions live in the app's own profile, separate from Chrome.

## Adding a network

Create `electron/connectors/<name>.cjs` exporting `{ name, label, login, isSignedIn, scan, reply }`, where `scan(settings)` returns `{ articles, pending }`, and register it in `electron/main.cjs`.

## Development

```bash
npm install
npm run dev     # Vite + Electron with reload
npm test        # pending-detection and store tests
```
