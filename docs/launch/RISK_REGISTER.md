# Risk register (launch)

Launch-level risks. Server design risks stay in [docs/server/MP_RISK_REGISTER.md](../server/MP_RISK_REGISTER.md). Likelihood
and impact: H / M / L. Exploit details are never written here (PL-05): security risks are named by area only.

| Id | Risk | L | I | Mitigation | Owner | State |
| --- | --- | --- | --- | --- | --- | --- |
| LR-01 | **Fly shared-CPU quota.** shared-cpu-1x has a 6.25 % baseline with a burst balance. The world tick runs constantly; a crowd above the baseline drains the balance and the Machine is throttled, so tick times jump after minutes or hours, not at once. In-process runner soaks cannot show this. | M | H | Measure on staging with Fly's balance metric during a 2 h hold (PL-04-04); size production from it (shared-cpu-2x/4x raise the quota, performance-1x has a full core; cost is the owner's call). | lead → owner | open |
| LR-02 | **No off-site backups yet**, and a production deploy skips its pre-deploy backup silently while backups are off. | H | H | Owner R2 + age steps; make the deploy fail closed once the realm has characters (PL-02-03). Supabase Pro daily backups are a second copy. | owner + lead | open |
| LR-03 | Auth identities are not in our backups (Supabase owns them). Losing the Supabase project loses logins even if game data is restored. | L | H | Pro daily backups; document restore; consider periodic export of `auth.users` ids ↔ `auth_subject` mapping. | lead | open |
| LR-04 | Database link not certificate-verified (`no-verify`). | L | M | Supabase CA certificate into `DATABASE_CA_CERT` (PL-01-07). | owner + lead | open |
| LR-05 | Realm reachable directly at `*.fly.dev` and without Cloudflare until the origin lock is on; player IPs and per-IP limits wrong behind a proxy if misconfigured. | M | M | Handoff steps 4–5 in order; probe verifies (PL-01-06). | owner + lead | open |
| LR-06 | High-severity dependency advisories in the web framework and WebSocket library (one is a memory-exhaustion DoS). | M | H | Upgrade (PL-05-01, #599). The upgrade itself would have collapsed per-IP limits realm-wide (Fastify 5.12 ignores hop counts); #599 handles it. | lead | in PR |
| LR-07 | No durable ban, suspension or mute; GM accounts without MFA. Strangers in the beta could not be removed durably. | H | H | PL-11-01, PL-11-02 before the closed beta. | worker | open |
| LR-08 | No alerting and no automatic restart of a stalled tick: an outage at night is found by players. | H | M | PL-03-01 free watch workflow + Discord; PL-03-02 watchdog. | lead + worker | open |
| LR-09 | One Machine per realm (fencing): no failover; a host fault is downtime until Fly restarts it. | M | M | Accept for beta; RTO documented; runbook. | lead | accepted (beta) |
| LR-10 | Supabase per-IP auth limits are realm-wide unless IP forwarding works (all calls come from the Fly IP). | M | M | Limits raised to 600/1,800; IP forwarding + `SUPABASE_SECRET_KEY` on production (#576); verify on staging under a login storm (PL-04-06). | lead | partly |
| LR-11 | Brevo free plan: 300 mails a day; a launch-day sign-up wave could exceed it and stop confirmation mail. | M | M | Count expected sign-ups; Google/Discord sign-in avoids mail; plan an upgrade decision for the owner before the stress weekend. | lead → owner | open |
| LR-12 | Crafting economy overhaul unfinished (CRAFT-05..23); a permanent realm opened before CRAFT-23 locks in a bad economy. | H | H | Beta progress may be wiped (owner's call); permanent realm waits for G7. | crafting lead | open |
| LR-13 | Merge line long (13+ PRs) and several stale PRs; release candidate drift. | H | M | Freeze in PL-15; close stale PRs with the owner. | coordinator | open |
| LR-14 | Staging is 512 MB while production is 1 GB: staging numbers understate production memory headroom, but CPU behaviour matches. | M | L | Resize staging to 1 GB for capacity runs (PL-04-02). | lead | open |
| LR-15 | Real-device coverage depends on the owner's hardware and time; emulation is not certification. | H | M | Owner task list with short scripts (PL-10). | owner | open |
| LR-16 | Single owner and AI-run operations: no human on call during the beta. | M | H | Alerts to the owner's phone (Discord), published maintenance hours, conservative admission. | owner | open |
