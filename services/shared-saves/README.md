# Shared saved properties

The public dashboard uses https://maju-mekletajs-davis.bighoneysuckle65.chatgpt.site for shared saves. It is a Sites-hosted Cloudflare Worker with a D1 database. Source and schema are mirrored here; its editable hosting checkout is `/Users/davis.judris/sites/house-search-saves/.sites-checkout`.

Every visitor to the dashboard can read and modify the same list, as requested. There are no individual accounts or private lists. CORS allows the deployed GitHub Pages origin and local port 8787. Each browser obtains an anonymous, signed, one-hour write session from POST `/api/session`. It is authorized for this one public shared list. Runtime secret `SAVE_SIGNING_KEY` is held only by the backend; it is never built into the dashboard.

- GET `/api/saves` reads the saved snapshots.
- PUT `/api/saves` saves a validated listing with an idempotent upsert.
- DELETE `/api/saves?id=...` unsaves one listing.
- Writes require a signed session in `Authorization: Bearer ...`.

Saving one property never replaces the entire list, avoiding overwrites when two visitors save different items. Saved snapshots persist after an ad leaves the active scan. Saved mode displays them regardless of normal price/region/building filters, with a notice if absent from current results. Search still applies. Houses and flats remain on their respective tabs.

The client refreshes shared saves every ten seconds while the tab is visible and on returning to the tab. Failures are shown explicitly. Old browser favourites are migrated once per device to the shared list when the app loads. The list is stored outside scan snapshots and is unaffected by cron scans or deployments.

Schema migrations are immutable after deployment. Copy subsequent Worker and migration changes into the hosting checkout and publish using the Sites workflow; a GitHub Pages deployment alone does not deploy this API.
