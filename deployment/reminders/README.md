# Deployment preparation

These files are prepared only. No host, DNS, certificates or credentials have
been created, and no service has been deployed. The user selected preparation
only on 2026-11-07.

On a Linux host with Docker Compose, check out this repository at
`/opt/cinesphere` (or adjust WorkingDirectory in the service unit).
Copy `reminders.env.example` to `reminders.env`, set the TMDB service credential
through your host's secret provisioning, and restrict its permissions. Never
include the filled file in a build context or image.

Build and start the API:

```sh
docker compose -f deployment/reminders/compose.yaml build api
docker compose -f deployment/reminders/compose.yaml up -d api
```

The port is published on host loopback only. Configure your existing HTTPS
reverse proxy for this service and the request/enrollment limits documented in
[the service guide](../../server/reminders/README.md). Do not publish port 8787
directly to the internet. No reverse proxy or certificate issuer is selected.

Install the service/timer templates in `/etc/systemd/system`, adjust the checkout
path if needed, then enable `cinesphere-reminders-check.timer`. The hourly
checker runs independently from API requests and catches missed runs after host
restart. Monitor systemd failures and API readiness. Run the checker manually
once and verify counts before enabling its timer.

Use the durable `reminder-data` volume for both API and checker; do not delete
it during container recreation. Back up with SQLite's online backup mechanism
and test a restore to a separate volume before rollout. See the service guide
for rollout/rollback and household deletion behavior.

Container build, Compose startup, HTTPS routing, real TMDB and physical TV
acceptance remain unverified. Local Node/SQLite/API tests do not close them.
