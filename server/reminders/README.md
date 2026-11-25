# Episode reminder service

Runtime: Node.js 24 or newer (native TypeScript stripping and built-in SQLite).
This service is optional: the TV's watched history and library work without it.

From the repository root, install dependencies with `npm ci`, then run:

```sh
REMINDER_DB=/var/lib/cinesphere/reminders.sqlite npm run reminders:serve
```

The API binds to 127.0.0.1:8787 by default; PORT overrides the port. Put an HTTPS
reverse proxy in front of it. Restrict the origin to this service, limit request
bodies to 32 KB, rate-limit enrollment separately (e.g. 5 requests per IP per
hour) and regular API traffic (120 requests per IP per minute). The built-in
per-minute limiter is an additional single-process bound. Do not enable CORS:
the TV's native proxy makes requests. Keep the database directory private to the
service user. The service creates schema version 1 on startup.

Run the checker from an independent hourly scheduler, with the same database:

```sh
REMINDER_DB=/var/lib/cinesphere/reminders.sqlite npm run reminders:check
```

Supply TMDB_TOKEN through the host's secret environment configuration for the
checker. Do not put it in cron text, command arguments, logs, git or the TV app.
The checker reuses metadata for six hours, loads regular-season episode lists,
uses bounded upstream calls, and prints only counts. It exits nonzero if any
show fails. Overlapping jobs use a five-minute database lease. Monitor nonzero
exits, missed hourly runs and /health. Deploy one API process per database;
SQLite must be on durable local storage, not a network filesystem.

After deploying, open a followed show's TV details and select Connect reminder
service. Enter the HTTPS origin (no path). Native enrollment creates an anonymous
household credential in the TV app's private data directory. The web UI and
paired phone never receive it. Disconnect deletes the remote household before
removing the local credential; if offline, retry later. A reinstall requires
new enrollment and loses the previous household's access; administrators should
remove abandoned household records according to their retention policy.

Follows and unfollow tombstones are retried as versioned desired state before
retrieving the inbox. Dismissals are queued locally until acknowledged. Initial
follow baselines suppress historical alerts. Unknown dates and specials do not
produce reminders. Air dates indicate original airing, not provider availability.
A phone does not receive push notifications in this release.

Back up SQLite with its online backup API or `VACUUM INTO` while writes are
coordinated; do not copy only the main database while WAL writes are active.
Before rollout, restore a backup to a separate directory and verify household
access, subscriptions and acknowledged reminders. Roll back application code
only while schema version remains compatible. Never downgrade a newer database
without a tested migration/restore procedure.

Checks: `npm test -- tests/show-service.test.ts tests/show-api.test.ts
 tests/show-fetch.test.ts tests/show-reminder-sync.test.ts` and
`npm run check:types`. Native credential proxy: `npm run test:native`.
Deployment, real TMDB credential verification and physical TV/phone sign-off
remain required before release.

The additive `/v1/sync` response includes `outcomes` for each submitted follow:
`seriesId`, `status` (`applied`, `ignored`, or `conflict`), effective `following`,
`remindersEnabled`, and `clientRevision`. One transaction applies the entire
validated batch; stale/equal-conflicting entries do not block unrelated entries.
Duplicate entries are evaluated in submitted order. Storage errors roll back
all changes. PUT retains its 409 behavior. Older clients ignore outcomes; newer
clients accept old responses without outcomes, but old servers still return
409 for stale batches. Upgrade the service to enable conflict reconciliation.
The TV retains local choices until the user adopts server settings or explicitly
changes a show's setting; retries alone never increment revisions.

While checking, the worker renews the five-minute lease every minute and before
starting/applying each show. Each show has a four-minute budget, including retries
and season requests. Losing ownership cancels the active fetch and stops further
shows; the abandoned show counts as failed. A busy lease returns `skipped: true`
with zero checks/failures. A show timeout counts as failed and permits subsequent
shows only while the worker still owns the lease. Renewal and request timers are
cleared on exit; release is scoped to the owner so it cannot delete a successor's
lease. No provider or deployment acceptance is implied by the local tests.
