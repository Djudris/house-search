# House finder

Live dashboard: https://djudris.github.io/house-search/

GitHub Pages is deployed. The active GitHub Actions workflow requests a scan every five minutes and sends new-match alerts to Discord using the encrypted `DISCORD_WEBHOOK_URL` repository secret. Scheduled runs can be delayed by GitHub.

Run `node server.mjs` and open http://localhost:8787.

Click Refresh listings to scan all pages of SS.com house-sale listings in Rīga, Rīgas rajons, Jelgava and district, Ogre and district, and Jūrmala. Listings with a numeric asking price up to €180,000 are included. Summer houses and renovation properties are included because they share the source category.

Requires network access to www.ss.com. The local server falls back to Cloudflare DNS over HTTPS when system DNS fails, without changing system settings. Run `node scan.mjs` to update the initial server snapshot. Source access failures appear in the interface. Results are cached in the browser. Saved properties are shared globally through a hosted database and sync across devices. Local refresh is manual. Hosted scanning and Discord notifications are active; see [DEPLOY.md](DEPLOY.md) for configuration.

The local server and static-page generator share dist/server/index.js. GitHub Pages serves the generated public/ dashboard and snapshots. No Cloudflare account is required.

## Flats tab

Open http://localhost:8787/?type=flats. Flats have separate cached results and scan status. Shared saved properties are keyed by listing URL.

Flats must cost at most €120,000 and have at least three rooms. Rīga defaults to all building types, with an optional New & renovated buildings filter for SS.com series `Jaun.` and `Renov.`. Both regions are collected in full so switching is immediate; Rīgas rajons always includes all building types. Renovation of the apartment alone does not qualify for the default Rīga building filter. The Rīga selector is remembered in the browser. Discord alerts retain the original new/renovated-building criteria for Rīga.

Run `node scan.mjs --flats` to update the initial flats snapshot. The Refresh listings button updates the currently open property tab only.

## Pagination and shared saves

Both tabs show 24 properties per page, with 48 and 96 also available. Filters reset to the first page. Everyone on the site uses the same saved list; changes sync automatically within ten seconds. Browser favourites migrate once when loading this update. See [the shared saves service](services/shared-saves/README.md).

The open page reloads published listing snapshots every minute and when brought back into view. The scan status shows the age of the last successful scan and marks it overdue after 15 minutes. A fresh page check is distinct from a fresh SS.com crawl: GitHub scheduled workflows can be delayed.

## Ad date sorting

Ad date: newest first is the default on Houses, Flats and BMW. Price and oldest-first sorting remain available, using SS.com's reported `Datums` timestamp in Latvia time. Dates are shown on cards and missing dates sort last. This is separate from scan time or first discovery. Dates are cached; current first-page ads are refreshed regularly and older ads at least daily when scans run.

## BMW garage

Open `bmw.html` on the hosted site, or `/?type=cars` locally. The entry is tucked into **More searches** in the footer. This is a discreet entry, not access control; the page remains public.

The scanner covers all BMW sale listings across Latvia, accepting model years 2014 onward, prices through €10,000 inclusive, engines at least 2.0 L, and automatic transmission confirmed from the ad's structured field. Manual and unverified transmissions are excluded. It caches detail checks, revisits first-page candidates regularly, and refreshes older checks daily when scans run. Ad dates, pagination, mileage/year sorting, stricter filters, and shared saves are supported. Cars are scanned by the same workflow; they are not added to the existing property-notification stream.

Run `node scan.mjs --cars` for a manual BMW scan. As with the property views, GitHub's scheduled-trigger delays remain an external limitation; the UI reports the actual scan age.

The BMW garage includes an optional **GT / Gran Turismo only** checkbox. Matching checks the model, listing title and full ad description; it recognises GT, G.T., model-attached abbreviations, Gran Turismo / GranTurismo / Tourismo spelling variants, and Cyrillic forms. It avoids GTI/GTS badge matches. This is broad text matching, so an ad mentioning another GT can also match. The option starts off and remembers your selection. Saved-car snapshots preserve their GT classification without storing the full description.

The BMW garage hides 1 and 2 Series by default. Check **Show 1 & 2 Series** to include them immediately; this preference is remembered in the browser. The crawler still collects them so no rescan is needed. X1 and X2 stay visible. The series filter also applies to the saved-cars view without removing saved records.

All three views now include **Sync all now**, backed by the shared service's `/api/sync` endpoint. Once its server-only `GITHUB_SCAN_TOKEN` is configured, this starts the complete GitHub scan workflow. Opening a page with results older than five minutes requests a scan automatically; duplicate tabs reuse a running scan. Until the secret is configured, the control is explicitly disabled. **Reload listings** continues to fetch published snapshots only.
