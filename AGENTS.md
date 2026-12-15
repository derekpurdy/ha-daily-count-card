# Project Instructions

## Home Assistant Marketplace Best Practices

Always reference and follow the official Home Assistant Marketplace contributor guidelines at **https://contributors.home-assistant.io/marketplace/** whenever modifying this repository's card code, metadata, documentation, or release configuration.

Key guidelines to uphold for a dashboard card (`plugin` category):

- **Reference the live docs:** Check https://contributors.home-assistant.io/marketplace/ (including the general requirements, dashboard/plugin publishing, `hacs.json`, and release guides) when updating packaging, metadata, versioning, or distribution workflows.
- **No build on install:** Keep `ha-daily-count-card.js` directly usable as a self-contained JavaScript module (no runtime dependencies or build step required on the user's Home Assistant instance; if a build step is ever introduced, publish the compiled bundle as a GitHub Release asset).
- **Repository & `hacs.json` metadata:** Keep `hacs.json` at the repository root valid and consistent with the card filename (`ha-daily-count-card.js`) and supported Home Assistant versions.
- **Documentation & visuals:** Keep `README.md` accurate and ensure screenshots in `screenshots/` remain up to date so the card previews properly in the Marketplace catalog.
- **Custom card conventions:** Preserve standard Home Assistant custom card APIs (`customElements.define`, `setConfig`, `set hass`, `getCardSize` / `getGridOptions`, card picker registration, and visual editor support).
- **Releases:** Distribute versions through formal GitHub Releases with clear release notes so Home Assistant update tracking works as expected.

## Verification

- After editing `ha-daily-count-card.js`, verify JavaScript syntax with:
  ```sh
  node --check ha-daily-count-card.js
  ```
