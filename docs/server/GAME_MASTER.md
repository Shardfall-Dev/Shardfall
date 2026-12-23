# Game Master (v0.44)

A Game Master (GM) is a player with extra tools. There are two places to be one.

## Offline (the browser build, GitHub Pages)

Title screen → **Game Master sign-in** → the GM password. A **GM** button then appears in the game (bottom left) and opens the
GM menu: Spawn (every creature, townsfolk role and item, grouped and searchable), Skills (any value, or all at once), Stats, and
Player and world (god mode, unseen by creatures, heal, resurrect, gold, teleport, save). Tick **Remember on this device** to stay
a GM in this browser; **Leave Game Master mode** ends it.

The page holds only `GM_OFFLINE_HASH` in `src/gm.js`: a salted PBKDF2-SHA256 hash (600,000 rounds), checked with the browser's
WebCrypto. **This is not security.** The build is a public web page and an offline single-player game: anyone can try passwords
against the hash on their own computer, and anyone can change the game in the browser's developer tools. It keeps players out of
the GM menu by accident, nothing more. Do not reuse that password anywhere that matters.

Change the offline password: `npm run gm:hash -- --offline`, paste the printed line into `GM_OFFLINE_HASH` in `src/gm.js`,
rebuild, open a PR. Never commit the password itself.

## Online (the Shardfall server)

Sign in with your account → **Game Master** in the online header → the GM password. The server checks it against
`GM_PASSWORD_HASH`, a salted scrypt hash (N = 2^17, r = 8, p = 1) kept as a host secret: it is not in the repository, the
database or any page.

GM tools online: who is online, a notice to everyone, removing a character from the realm, the help queue, compensations
(grant, revoke) and live events in the world (SBX-8: groups of creatures, heralds, props, event chests, going unseen; see
"Live events" below). Skills and stats stay in the offline GM menu.

### Set it up

1. On a computer with the repository: `npm install`, then `npm run gm:hash`. Type the password twice (it is not shown). It prints
   one line that starts with `scrypt$`.
2. Put that line in the server's secret store as `GM_PASSWORD_HASH` (local development: in `.env`, which git ignores).
   Use a long password that is **different** from the offline one.
3. `GM_ACCOUNT_IDS` — only these account UUIDs may become GM (find yours in `game.accounts`). **Required in production and
   staging** (`NODE_ENV=production`): with `GM_PASSWORD_HASH` set and no list the server refuses to start. Only in local
   development may it be left out, when any signed-in account that knows the password can.
4. Restart the server. A malformed hash, or a plain password put there by mistake, stops the server with a clear message.
5. **Two-factor (PL-11-02, always on in production and staging).** Each GM account sets up an authenticator app once: sign in,
   open Game Master, press *Set up authenticator* (you may be asked for your account password again), add the key to the app
   and enter its code. From then on the GM sign-in takes the GM password **and** the app's 6-digit code. Supabase Auth must have
   TOTP multi-factor enabled (Authentication → Multi-Factor; on by default for supabase.co projects).

| Variable | Default | Meaning |
| --- | --- | --- |
| `GM_PASSWORD_HASH` | empty (GM off, `/api/gm/*` answers 404) | the scrypt line from `npm run gm:hash` |
| `GM_ACCOUNT_IDS` | empty (development only: any account; production refuses to start if GM is on) | comma-separated account UUIDs allowed to become GM |
| `GM_SESSION_MINUTES` | 120 | how long a GM sign-in lasts |
| `GM_LOGIN_ATTEMPTS_PER_15_MINUTES` | 5 | GM password attempts per IP |
| `GM_ROLES` | empty | MP-09-02: `account-uuid=role` pairs (observer, moderator, admin), comma separated; an account named here may be GM too |
| `GM_ADMIN_FRESH_MINUTES` | 15 | an admin's compensations need a GM sign-in at most this old |
| `GM_REQUIRE_MFA` | on in production (cannot be turned off there: the server refuses to start), off in development and tests | PL-11-02: every GM route needs the session at Supabase assurance level `aal2` |

MP-08d: the `help` permission (moderator and admin) answers players' help pages: `/api/gm/pages*`, see [HELP.md](HELP.md).
An observer can read the queue.

### How it works

- `POST /api/gm/login {password}` needs a signed-in session (cookie + CSRF). Right password and an allowed account mark that
  session as GM (`game.sessions.gm_at`, migration `20261128190000_game_master.sql`). A new sign-in never carries it over.
- `GET /api/gm/status`, `POST /api/gm/logout`, `GET /api/gm/players`, `POST /api/gm/broadcast {text}`, `POST /api/gm/kick {characterId}`, `GET /api/gm/quarantine?limit=N` (stored items set aside at load, MP-02-05: [ITEM_INTEGRITY.md](ITEM_INTEGRITY.md)), `GET /api/gm/economy` (the economy journal's audit: sources, sinks, supply against the gold that exists; read-only, audited; [ECONOMY_LEDGER.md](ECONOMY_LEDGER.md)).
- `GET /api/gm/hearthwake` (read) and `POST /api/gm/hearthwake {mode: auto|on|off}` (moderator): the Hearthwake winter event for this realm ([../design/HEARTHWAKE.md](../design/HEARTHWAKE.md)); audited as `gm.hearthwake`, heard by everyone online at once (`combat { k: 'hearthwake', on, mode }`), not saved: a restart goes back to the `HEARTHWAKE` setting (default `auto`, the calendar).
- The realtime protocol gains one server message, `notice` (`{ from: 'gm', text }`); a removed player gets `kicked` with reason `gm_kick`.
- Every attempt (`gm.login`, `gm.login_failed`) and every GM action is written to `game.audit_events`. The password never is.
- PL-11-02 two-factor: `POST /api/gm/login {password, code?}`. With `GM_REQUIRE_MFA` the right password is not enough: the
  session must be at `aal2`, which the `code` (6 digits from the account's verified TOTP factor) does by a Supabase challenge and
  verify; the new tokens replace the session's. Answers: `gm_mfa_required` (no code), `gm_mfa_setup` (no authenticator yet),
  `gm_mfa_denied` (wrong or expired code). Every other GM route re-reads the session's assurance level from its Supabase access
  token and refuses with `gm_mfa_required` (audited `gm.mfa_refused`) below `aal2`, so a GM flag set any other way opens nothing;
  an unreadable token or an unreachable provider also refuses (fail closed). `GET /api/gm/status` adds `mfa: { required, aal }`.
  Set-up: `POST /api/gm/mfa/enroll` (an allowed GM account, signed in again within the re-auth window; old unfinished set-ups
  are removed) returns `{ factorId, secret, uri, qr }`; `POST /api/gm/mfa/confirm {factorId, code}` verifies it and leaves the
  session at `aal2`. Audited: `gm.mfa_enroll_started`, `gm.mfa_enrolled`, `gm.mfa_enroll_failed`, `gm.mfa_verified`.
- PL-11-01 bans, suspensions and mutes: [SANCTIONS.md](SANCTIONS.md).
- PL-03-06 suspicious-activity log (`GET /api/gm/suspicions`, read; `POST /api/gm/suspicions/:id/review`, moderator): [SUSPICIOUS_ACTIVITY.md](SUSPICIOUS_ACTIVITY.md).

## Roles (MP-09-02)

Every GM acts with one role, set by the host in `GM_ROLES` (never by the database, the session or the page):

| Role | May |
| --- | --- |
| `observer` | read: who is online, a character's items, the economy audit, the quarantine, the compensation log |
| `moderator` | an observer's reads, a notice to everyone, removing a character from the realm (the v0.44 tools), the help queue, live events (`event`: start and stop, groups that drop nothing, heralds, props, going unseen) |
| `admin` | a moderator's tools, compensations (grant, revoke) and an event's value (event chests, groups with their loot, rewards) |

An account in `GM_ACCOUNT_IDS` without a `GM_ROLES` entry is a moderator, which is what every GM could do before roles. In local
development with neither list, anyone who knows the password is a moderator: `admin` is only ever given by name. A route the role
does not allow answers 403 `gm_forbidden` and is written to `game.audit_events` as `gm.forbidden`. `GET /api/gm/status` and the
login answer say the role (`role`) and its permissions (`can`). Roles are read when the server starts.

## Compensations (MP-09-02)

A compensation corrects what a character holds after a fault: an item a crash lost, a duplicate to take back, a refund. It never
edits or deletes history: it is a new transaction in the economy journal ([ECONOMY_LEDGER.md](ECONOMY_LEDGER.md)), written in the
same database transaction as the character's items.

- `POST /api/gm/grant { characterId, itemDef, qty, container?: 'pack' | 'bank', reason, requestId, compensates? }`: new items from
  nothing. Gold up to 1,000,000, other stacks up to 10,000, separate pieces up to 20 (each its own item, made as loot is). Into the
  backpack only within what the character can carry (else refused whole: grant it to the bank).
- `POST /api/gm/revoke { characterId, itemId, qty?, reason, requestId, compensates? }`: the item with that id (all of it, or `qty`
  of a stack) leaves the world, from the backpack, the bank or what the character wears.
- Both: the role `admin`, a GM sign-in within `GM_ADMIN_FRESH_MINUTES` (else 403 `gm_reauth`: sign in as GM again), a closed schema
  (any other key, a fraction, a negative or oversized number is 400), a reason of 8 to 500 characters, and a `requestId` (a UUID):
  the same command sent again answers `replayed: true` with the first transaction and changes nothing (also after a restart:
  the journal row keeps the id and a fingerprint of the command); the same id for any other command (another character, item or
  quantity) is 409 `request_id_used`. Ids are compared in lower case. `compensates` must be a transaction in the journal (404 `no_such_transaction`).
- The journal row: op `gm.grant` or `gm.revoke`, category `gm_grant` (a source) or `gm_revoke` (a sink) when gold moved, the items,
  and in `detail` the GM's account, role, the reason and `compensates`. Its retry key is `gm:<requestId>`.
- A character in play is changed in the world (as one of its own commands, put back if anything throws), sees its new inventory at
  once, and the answer comes when its write has committed (`online: true, saved: true`). A character whose own command is still
  unconfirmed, or whose last write failed, answers 409 `busy`: try again.
- A character not in play is read, changed and written in the save queue, behind every write already queued for it, in one
  transaction with the journal row and the `gm.command` audit row; a hello for it waits for that write. It is checked again at its
  turn in the queue: a character that came into play or is joining meanwhile, or whose last write failed, answers 409 `busy`
  (that failed write's retry would otherwise write the items from memory over the change). A character with a stored item that
  no longer fits the rules is refused (409) until its next load into play has set that item aside. A character in its reconnect
  grace is still in the world and takes the in-play way.
- Audit: `gm.command.requested` (the whole command) before anything runs, then `gm.command` (with the journal transaction) or
  `gm.command.refused` (with the code and reason: also a stale sign-in, a reused or in-flight request id, an unknown transaction);
  a repeat is `gm.command.replayed`.
- `GET /api/gm/characters?name=` (any role): the character with that exact name (any case). The panel's *Give back a lost item* form
  (admin only) uses it, then `POST /api/gm/grant`. The form takes an item by its name in the game or by its id.
- `GET /api/gm/characters/:id/items` (any role): a character's items with their ids, the live ones when it is in play.
  `GET /api/gm/commands?characterId=&limit=` (any role): the compensations made, newest first.
- Not yet: a second factor for admins, restoring a quarantined row as it was (grant a replacement instead), teleporting anywhere
  online (a GM goes to a help page's place only).

## Live events (SBX-8)

The GM menu online (**Live events**) runs events in the world, for launch and holidays: an orc raid on a town gate, a herald
calling a race, a fair with stalls and braziers, a prize chest at the finish. Code: `server/src/gm/events.ts` (rules, limits,
schemas, the prop list), `server/src/gm/eventroutes.ts` (routes), `server/src/world/gmevents.ts` (the realm's events), page
`src/online.js` (`onGmEventsHtml`, `owGmDecor`). Tests: `tests/server/gm-events.test.ts`.

A point is `x`, `y` in tiles, or left out: where the GM's own character stands (it must be in play, in the event's realm).
Nothing of an event is saved: a restart ends every event, with its creatures, heralds and props (an event chest is ordinary
ground and stays).

| Route | Role | What |
| --- | --- | --- |
| `GET /api/gm/events` | any | the running events: groups (alive / raised), heralds, props, chests, and the limits |
| `POST /api/gm/events {name, realm?}` | moderator | start an event (at most 3 at once in a realm); the realm is your character's, or `realm` |
| `POST /api/gm/events/stop {eventId}` | moderator | everything of the event leaves the world; its chests stay and decay |
| `POST /api/gm/events/spawn {eventId, type, count, name?, x?, y?, loot?, reason?}` | moderator; with `loot: 'normal'` an admin with a fresh sign-in and a reason | a group of 1-20 creatures of one **existing** species round the point (town ground too, never inside a house), named as you like; at most 60 alive per event. They act like the wild and **drop nothing** unless raised with their loot |
| `POST /api/gm/events/despawn {eventId, group}` | moderator | the group's living creatures leave without dying |
| `POST /api/gm/events/herald {eventId, herald?, name?, line, every?, x?, y?}` | moderator | a new herald (a crier, "Name, herald of Event") at the point, or `herald` (h1…) given a new line; it cries the line overhead to those in view, again every `every` seconds (20-900; 0 once). At most 6 |
| `POST /api/gm/events/herald/remove {eventId, herald}` | moderator | the herald goes |
| `POST /api/gm/events/decor {eventId, kind, x?, y?}` | moderator | a prop from the town kit (`GM_DECOR`: banners, braziers, torches, stalls, benches, barrels…), drawn by every client in the realm; never a collider. At most 40 |
| `POST /api/gm/events/decor/remove {eventId, decor}` | moderator | the prop goes |
| `POST /api/gm/events/chest {eventId, requestId, reason, items: [{itemDef, qty}], name?, x?, y?}` | admin, fresh sign-in | an event chest: new items in a pile at the point (an hour before it decays), one line per kind, the compensations' limits per line (1,000,000 gold, 10,000 of a stack, 20 pieces). At most 10 |
| `POST /api/gm/hide {on}` | moderator | your own character goes unseen: hidden from players and creatures; walking keeps it, searches (Detecting Hidden, Unveil) do not find it, any act (a blow, a spell, a skill) shows it. Not saved |
| `POST /api/gm/grant {…, event}` | admin, fresh sign-in | a one-off reward: a compensation (above) whose journal row names the event |

- **The journal.** Whatever an event brings into the world is category `gm_event` (a source): the chest's row (op `gm.chest`)
  names the GM, the role, the reason and the event, keeps the request id (`gm:<uuid>`) and is written with the realm's ground
  row that first holds the items; the loot of a group raised with its loot is an ordinary `loot` row with category `gm_event` and
  the event and the GM in its detail. A chest's request id is applied once (in flight, done in this process, or in the journal);
  the same id for another chest is 409 `request_id_used`. Event creatures without loot leave empty bodies.
- **Audit.** Every request is written to `game.audit_events`: `gm.event.start`, `.stop`, `.spawn`, `.despawn`, `.herald`,
  `.herald_remove`, `.decor`, `.decor_remove`, `.hide`, `.chest_requested`, `.chest`, `.chest_replayed`, and `gm.event.refused`
  with the code and reason for every refusal; a role without the permission is `gm.forbidden` (403).
- **Players see** creatures with the name the GM gave them, heralds as criers (folk ids `gmh:<event>:<n>`, lines as `folk {say}`),
  and props (`welcome.gmdecor`, `combat { k: 'gmdecor', list }`; `shared/protocol.js`).

