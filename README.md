# West Side Labs Toolkit Hub

Self-updating static hub for **West Side Labs** (`https://west-side-labs.github.io/`) and single-source generator for the [`nwest88` GitHub profile README](https://github.com/nwest88).

Zero runtime dependencies (Node.js 22+ ESM + built-in `node:test`).

## How it works

1. **Multi-source auto-discovery**: Queries public non-fork, non-archived repositories across `West-Side-Labs` and `nwest88` (excluding profile repos, this hub repo, and items listed in `site/config.json` `exclude`).
2. **Curated private lab cards**: Merges `source: "curated"` entries from `site/config.json` so private builds (`AI-OS`, `Power Platform Delivery Kit`) appear cleanly without exposing private source code.
3. **Bookmarklets & metadata**: Detects `javascript:` bookmarklets (when enabled), extracts `package.json` versions or latest release tags, and pulls README demo media (falling back to deterministic SVG cover visuals).
4. **Single-source profile sync**: Outputs `_site/profile/README.md` alongside `_site/index.html` from the same `site/config.json` manifest so your GitHub profile grid never drifts behind the hub.
5. **Deterministic deploy gate**: Computes a `contentHash` in `_site/build.json` (excluding `generatedAt`) so GitHub Actions only deploys when site output actually changes.

## Local commands

```bash
npm test
npm run build
npm run serve
```

To sync the generated profile README into a local clone of `nwest88/nwest88`:

```bash
node site/build.mjs --sync-profile "C:\projects\nwest88\README.md"
```

To build only the profile README:

```bash
npm run build:profile
```

## One-time GitHub Pages setup

1. Push this repository to `West-Side-Labs/west-side-labs.github.io` (`main` branch).
2. Open **Settings > Pages > Build and deployment > Source** and select **GitHub Actions**.
3. Run **Actions > Toolkit site > Run workflow** (or wait for the hourly cron).

## Credits

Architecture inspired by [kevins.github.io](https://github.com/kevins/kevins.github.io).
