# Free hosting with GitHub Pages and Discord alerts

This setup uses a public GitHub repository, free standard GitHub Actions runners, and GitHub Pages. No third-party hosting account, paid runner, or npm dependencies are required. The dashboard and listing snapshots are public. Webhook URLs are stored only in Actions secrets. Saved properties use a separate shared database, visible and editable by all site visitors. See `services/shared-saves/README.md`.

## Publish

1. Create an empty public GitHub repository with `main` as its default branch.
2. Push this project to it. Do not upload `.env`, `.openai`, `.git`, `node_modules`, or generated `public/` files.
3. In repository **Settings → Pages → Build and deployment**, choose **GitHub Actions** as the source.
4. Add the Discord secret below. The workflow can run without notification secrets; that publishes the dashboard without alerts.
5. In **Actions → Scan properties and publish → Run workflow**, run on `main`.
6. The deploy step and repository Pages settings show the live `https://USERNAME.github.io/REPOSITORY/` address.

The first push can run before Pages is configured. If that deployment fails, enable Pages and rerun the workflow. Automated data commits use `GITHUB_TOKEN` and do not recursively trigger the push workflow. If an organization prevents workflow write access, enable allowed repository workflow write permissions. Protected default branches need a compatible data-storage strategy or permission for these commits.

## Discord

1. In your chosen Discord server, open **Server Settings → Integrations → Webhooks → New Webhook**. Select the destination channel and copy its webhook URL.
2. In GitHub repository **Settings → Secrets and variables → Actions → New repository secret**, set **`DISCORD_WEBHOOK_URL`** to the copied URL.
3. Run the workflow manually to verify it. Adding this secret enables sending new matching property alerts to that channel on subsequent scans.

Do not put the webhook URL in a source file, issue, or public message. The webhook authorizes posting to its channel. Alerts contain the asking price, area, rooms where available, address, description excerpt, and original SS.com link. Mentions are disabled.

The dashboard’s All building types option applies to Rīga flats on screen. Discord alerts continue to use new/renovated buildings for Rīga, all building types in Rīgas rajons, €120,000 maximum and at least three rooms. House alert criteria are unchanged.

Existing listings are the baseline, so setup does not announce hundreds of old offers. The first newly discovered matching ad will trigger an alert. `data/notification-state.json` remembers delivered listing IDs. Failed delivery is retried on the next successful scan. Listings returning after disappearance do not get announced again; price changes are not currently alerts. A runner crash after sending but before saving history can produce a duplicate on retry.

## Schedule and failures

`.github/workflows/property-monitor.yml` requests a run every five minutes (UTC), using the standard `*/5 * * * *` expression. This is a requested cadence, not a five-minute delivery guarantee: GitHub can delay or drop scheduled jobs. If strict timing becomes essential, use a paid reliable scheduler or an always-on server.

Every run scans all configured results pages for both houses and flats. On a partial source failure, old results from failed regions remain visible with an incomplete-scan status; notifications are withheld for that property type until a full scan succeeds. GitHub Actions reports scan and notification failures. Check the latest scan timestamp in the dashboard and the workflow run logs. GitHub can disable public-repository schedules after 60 days without repository activity; re-enable if needed. Source blocking or rate limits can interrupt retrieval.

The workflow stores snapshots and alert history as commits, then builds and deploys a static site. Only deployment artifacts are uploaded, with one-day retention. Standard public-repository runners and public Pages are currently free within service limits; private repository runs have different allowances. Avoid selecting larger paid runners.

## Local checks

```sh
npm test
npm run build
npm start
```

`npm run build` writes the standalone hosted dashboard to `public/`. Houses use `index.html`; flats use `flats.html`. The open dashboard checks for published listing snapshots every minute and on returning to the tab. Reload listings checks immediately; it does not start a server-side crawl. Scans older than 15 minutes are clearly marked overdue. Photos use the larger SS.com image URLs.

To manually run the scheduled scan without sending notifications:

```sh
DISCORD_WEBHOOK_URL='' TELEGRAM_BOT_TOKEN='' TELEGRAM_CHAT_ID='' npm run scan
```

Telegram is also implemented as an optional alternative using repository secrets `TELEGRAM_BOT_TOKEN` and `TELEGRAM_CHAT_ID`. Leave them unset for Discord-only delivery.
