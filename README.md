# House finder

Live dashboard: https://djudris.github.io/house-search/

GitHub Pages is deployed. The active GitHub Actions workflow requests a scan every five minutes and sends new-match alerts to Discord using the encrypted `DISCORD_WEBHOOK_URL` repository secret. Scheduled runs can be delayed by GitHub.

Run `node server.mjs` and open http://localhost:8787.

Click Refresh listings to scan all pages of SS.com house-sale listings in Rīga, Rīgas rajons, Jelgava and district, Ogre and district, and Jūrmala. Listings with a numeric asking price up to €180,000 are included. Summer houses and renovation properties are included because they share the source category.

Requires network access to www.ss.com. The local server falls back to Cloudflare DNS over HTTPS when system DNS fails, without changing system settings. Run `node scan.mjs` to update the initial server snapshot. Source access failures appear in the interface. Results and favourites are stored in the browser. Local refresh is manual. Hosted scanning and Discord notifications are active; see [DEPLOY.md](DEPLOY.md) for configuration.

The local server and static-page generator share dist/server/index.js. GitHub Pages serves the generated public/ dashboard and snapshots. No Cloudflare account is required.

## Flats tab

Open http://localhost:8787/?type=flats. Flats have separate cached results and scan status. Shared favourites are keyed by listing URL.

Flats must cost at most €120,000 and have at least three rooms. Rīga defaults to SS.com building series `Jaun.` or `Renov.`, with an All building types selector. Both regions are collected in full so switching is immediate; Rīgas rajons always includes all building types. Renovation of the apartment alone does not qualify for the default Rīga building filter. The Rīga selector is remembered in the browser. Discord alerts retain the original new/renovated-building criteria for Rīga.

Run `node scan.mjs --flats` to update the initial flats snapshot. The Refresh listings button updates the currently open property tab only.
