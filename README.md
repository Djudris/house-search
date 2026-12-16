# House finder

Run `node server.mjs` and open http://localhost:8787.

Click Refresh listings to scan all pages of SS.com house-sale listings in Rīga, Rīgas rajons, Jelgava and district, Ogre and district, and Jūrmala. Listings with a numeric asking price up to €180,000 are included. Summer houses and renovation properties are included because they share the source category.

Requires network access to www.ss.com. The local server falls back to Cloudflare DNS over HTTPS when system DNS fails, without changing system settings. Run `node scan.mjs` to update the initial server snapshot. Source access failures appear in the interface. Results and favourites are stored in the browser. Local refresh is manual. A five-minute GitHub Actions workflow and Discord notifications are prepared; see [DEPLOY.md](DEPLOY.md) for deployment and secret setup. They are not active until the project is published to GitHub.

The Cloudflare Worker entry point is dist/server/index.js. Hosting registration is recorded in .openai/hosting.json. Publication has not completed because the execution environment cannot resolve the source repository hostname.

## Flats tab

Open http://localhost:8787/?type=flats. Flats have separate cached results and scan status. Shared favourites are keyed by listing URL.

Flats must cost at most €120,000 and have at least three rooms. Rīga defaults to SS.com building series `Jaun.` or `Renov.`, with an All building types selector. Both regions are collected in full so switching is immediate; Rīgas rajons always includes all building types. Renovation of the apartment alone does not qualify for the default Rīga building filter. The Rīga selector is remembered in the browser. Discord alerts retain the original new/renovated-building criteria for Rīga.

Run `node scan.mjs --flats` to update the initial flats snapshot. The Refresh listings button updates the currently open property tab only.
