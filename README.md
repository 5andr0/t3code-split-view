# Split View

An unofficial custom desktop frontend derived from the MIT-licensed T3 Code source. Independent of T3 Tools, Inc. This project is not affiliated with, maintained by, or endorsed by T3 Tools.

## Install

1. Check your desktop version in Settings → About. Download the corresponding **Split-View.zip** from [Releases](https://github.com/5andr0/t3code-split-view/releases), including the exact Nightly number if applicable.
2. Extract into a dedicated folder. Keep separate folders for stable and Nightly. Save unsent work.
3. In the official desktop application, choose **View → Use Custom Frontend…** and select the extracted folder containing `index.html`. On Windows, press Alt to reveal the menu.

Only trust a frontend whose publisher and code you trust. It has access to conversations and connected environments. The standard desktop and server updater remains in place. **View → Restore Bundled Frontend** works even if the custom UI fails to start.

## Updates

**Settings → About → Split View** checks the public GitHub feed for your installed desktop version at startup and hourly. Choose **Update and reload** and select the same folder to grant write access. Save your drafts first. Enable **Install at startup** if you want to authorize automatic installation on a future launch. On Windows, Electron may require a click after restarting. Choose **Update and reload** in the notification to renew write access. If the folder has moved, choose it again. No additional application, account token, or scheduled task is required on the desktop.

Updates are fetched over HTTPS from the repository compiled into the frontend. The updater verifies both ZIPs against the publisher's SHA-256 manifest and stages files in a separate build directory before switching the entry point. The manifest and files share the same trust boundary. **Roll back** restores the previous local build and turns off automatic installation. Keep the current and previous build folders for rollback. Older versions in `split-builds` are retained on disk. Never share a folder between channels.

## Split panes and migration

Ctrl-click (Command-click on macOS) or right-click a sidebar thread to open another pane. Drag threads to edges to split, or to the center to replace. Alt-click selects multiple threads. Drag dividers to resize, double-click to reset, and use the pane close button to return to a single chat.

Enable native thread groups in Labs for each target environment. In All projects, choose **Import custom folders…** under Thread groups and preview the old profile's private `client-settings.json`. The importer skips ambiguous, inaccessible and already grouped threads. The old General folder stays ungrouped. Keep personal settings files out of this repository.

## Publishing

GitHub Actions checks upstream tags once a day at 04:17 UTC. A push to main rebuilds the latest stable and Nightly. Run **Build Split View** manually for any other exact version. A merge conflict or failed build blocks publication for that version. Each successful build produces a portable archive and a version-specific update feed. GitHub may delay scheduled runs or pause them after 60 days of repository inactivity.

The integration patch targets upstream commit `67ee179b5bcfe8d8110bb62283f41c4f1304204d`. New web modules live in `src/`. The build uses the contract exports available in the target checkout. Translations merge by key, preserving upstream copy. The build jobs have read-only repository access. Only the separate publishing job can write releases and feeds.
