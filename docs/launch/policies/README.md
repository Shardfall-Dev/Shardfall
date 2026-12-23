# Launch rules and policies: drafts for the owner

**Drafts, not in force.** Nothing here is published on the website or in the game. The owner approves the wording; a lawyer
should read the privacy policy and the terms first.

| File | Launch item |
| --- | --- |
| [COMMUNITY_RULES.md](COMMUNITY_RULES.md) | PL-11-03: rules, sanctions, appeals |
| [PRIVACY_POLICY.md](PRIVACY_POLICY.md) | PL-12-01 |
| [TERMS_OF_USE.md](TERMS_OF_USE.md) | PL-12-01 |
| [SUPPORT.md](SUPPORT.md) | PL-12-01: support page |
| [../../server/RUNBOOKS.md](../../server/RUNBOOKS.md) | PL-03-04: runbooks |

A gap only the owner can fill is marked **[OWNER: …]**. Find them all with `grep -rn "OWNER:" docs/launch/policies`. Do not
commit a home address, a personal e-mail or another personal detail before deciding to publish it: this repository is public.

The texts describe `main` on 2026-12-23. Check them again against the release candidate, above all the privacy policy after
any change to what the server stores.

## Closed beta notice

`site/content/pages/privacy.md` is the short version for the closed beta, served at `/privacy.html`. It names "the Anniabreen
team" and support@anniabreen.com (owner, 2026-12-23).

**To do before the public launch:** put the company's registered name and address on the privacy pages and the terms. No
registered company is confirmed yet, so no page calls Anniabreen one.

## Before publishing

1. Fill every **[OWNER: …]** gap.
2. Have a lawyer read the privacy policy and the terms (GDPR, the law on services provided electronically, consumer law,
   children's consent).
3. Add what the game does not do yet and these texts need:
   - a link to the terms, the privacy policy and the rules on the sign-up screen, with a box to accept them and an age check;
   - "Download my data" leaves out sanctions and suspicious-activity records: answer requests for those by hand;
   - a way to appeal that a banned player can reach (the support address).
4. Publish with the website (`site/content/pages/`), in a separate change the owner approves.
