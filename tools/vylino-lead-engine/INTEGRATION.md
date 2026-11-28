# VYLINO Lead Capture V1 — integration gate

Status: development branch, no production deployment. Node 22.16+ required for node:sqlite.
All lead data, secrets, SQLite DB and backups must stay outside the public repository and outside document roots. Use a dedicated service account and a private 0700 directory; only authorized operators may use this CLI. Set reviewer identity only from authenticated operator context. No automatic outreach.

## Run locally
```sh
export VYLINO_QUEUE_DB="$HOME/.vylino-private/queue.db"
node tools/vylino-lead-engine/cli.mjs ingest /private/path/review-input.json
node tools/vylino-lead-engine/cli.mjs status
```
Input is an array of reviewLead-compatible objects. A Gmail notification or project digest is pending-alert, not a qualified project. A reviewer must resolve the original brief in its authorized dashboard, verify open status, source ID, date and application channel and ingest the actual opportunity separately. Never turn notification metadata into false client details. Do not include unrelated mailbox content or secrets.

## Staging only
1. Create a separate staging EspoCRM with no outbound mail/notifications. Create dedicated Lead read/create API role and user. No delete/update/admin access.
2. Set VYLINO_ESPO_BASE and VYLINO_ESPO_KEY using private environment configuration; never paste keys into repository, task prompts, CLI history or logs.
3. Run CLI health, then ingest a synthetic explicit open project on a test-only source and approve its queue ID with VYLINO_REVIEWER.
4. Set VYLINO_STAGING_HOST to the exact staging hostname and VYLINO_STAGING_APPROVED=YES only after verifying isolation. Run send-staging with the approved synthetic ID. The known live host leads.vylino.com is blocked for writes.
5. Verify persisted ID and CRM record; repeat send and verify it fails, test two workers and crash recovery, permission failure, malformed responses, existing duplicates and backups. On ambiguous delivery do not resend; reconcile manually. Stop every worker before recover-offline.
6. Confirm deployed CRM Lead fields and source options, check cross-source duplicates, existing contact/lead opt-outs, server ACL, actual runtime support and retention. No production enablement until all gates pass.

## QA evidence, 2026-11-28
- Existing core: 29 synthetic checks reported in previous development round; not rerun in this round.
- Queue state machine: 26 assertions executed in an isolated JS runtime using injected review and CRM functions.
- Espo transport: 14 assertions using mocked HTTP; initial test runtime did not provide URL global, strict HTTPS origin validation substituted and mock suite passed.
- Store: 10 assertions executed in local Node 22.16.0 against matching SQLite adapter, including reopening, rollback, second connection, private-directory rejection. Node warns SQLite is experimental in this version.
- CLI wiring committed but not end-to-end executed. GitHub clone unavailable in local test environment; no CI or staging run claimed.
- Not complete: persistent deployment, queue/CLI integration tests, secure API provisioning, actual CRM read/write/readback, cross-source identity and suppression synchronization, feed/search monitoring adapters and production approval. JSON snapshot must not be committed to GitHub.
