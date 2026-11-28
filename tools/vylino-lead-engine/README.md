# VYLINO Lead Engine V1 — development only

This module normalizes and reviews opportunities, separates notification-only alerts, and builds a candidate EspoCRM Lead payload. No network requests, outbound messages, database writes, or deployment are performed.

## Run regression tests

Requires Node.js with ES modules. From the repository root:

```sh
node --input-type=module -e 'import {selfTest} from "./tools/vylino-lead-engine/core.mjs"; const r=selfTest(); console.table(r); if(r.some(t=>!t.pass)) process.exit(1)'
```

29 synthetic tests passed in the development JavaScript runtime. Run the same suite in the actual deployment environment before proceeding. The scoring inputs (explicitNeed, open, serviceFit, channelAllowed, suppressed) are attestations from a trusted source-review process, not proof independently collected by this module.

## Workflow

1. Discover direct requests via authorized inbox alerts and permitted source feeds. Keep stable source IDs and original URLs; do not use email tracking links as CRM identities.
2. Resolve each alert to its original project in the authorized provider dashboard. A notification alone is pending-alert, not qualified.
3. Verify freshness, open status, explicit requirements, channel permission, and service fit; budget/country may remain unknown.
4. Review via uniqueReview(items, now, knownKeys, knownUrls). The caller must load durable known IDs/URLs from its private queue each run. The module's in-memory duplicate checks do not ensure concurrency or cross-run uniqueness.
5. Review and approve a candidate before crmPayload. The boolean parameter is NOT an authentication or authorization boundary. Enforce server-side approval and revalidate before submission.
6. Map only the standard fields checked in repository metadata. Never expose private leads, API keys, raw email contents or private notification links in this public repository.

## Next integration gate — not yet passed

- Provision a restricted API user and a staging CRM; store credentials only in server-side secret storage.
- Read-only connectivity and permission check, then verify field types and API version on staging.
- Add durable private queue, transactional unique source key, canonical project identity, cross-source reconciliation and audit logs. Review privacy/suppression and retention policies.
- Test synthetic insert/read-back and replay; test authorization failure, 429/backoff, timeout/ambiguous commit, concurrency, invalid data, partial failures, and recovery. Never retry an ambiguous write without reconciliation.
- Confirm that no production workflows, customer data, notifications or email sends are triggered; test rollback and review deployment plan.
- Keep production disabled until all critical tests pass and deployment is approved.

Known gaps: no source adapters or persistent storage yet; URL normalization is conservative, not a universal identity resolver; cross-source duplicate matching and CRM connection are unverified; API delivery and scheduled task integration are separate from this pure module. Do not describe this as a live lead ingestion service.
