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

GM tools online (what the server simulates today): who is online, a notice to everyone in the lobby, and removing a character
from the realm. In-world powers (spawn, items, skills) arrive with server-authoritative gameplay.

### Set it up

1. On a computer with the repository: `npm install`, then `npm run gm:hash`. Type the password twice (it is not shown). It prints
   one line that starts with `scrypt$`.
2. Put that line in the server's secret store as `GM_PASSWORD_HASH` (local development: in `.env`, which git ignores).
   Use a long password that is **different** from the offline one.
3. `GM_ACCOUNT_IDS` — only these account UUIDs may become GM (find yours in `game.accounts`). **Required in production and
   staging** (`NODE_ENV=production`): with `GM_PASSWORD_HASH` set and no list the server refuses to start. Only in local
   development may it be left out, when any signed-in account that knows the password can.
4. Restart the server. A malformed hash, or a plain password put there by mistake, stops the server with a clear message.

| Variable | Default | Meaning |
| --- | --- | --- |
| `GM_PASSWORD_HASH` | empty (GM off, `/api/gm/*` answers 404) | the scrypt line from `npm run gm:hash` |
| `GM_ACCOUNT_IDS` | empty (development only: any account; production refuses to start if GM is on) | comma-separated account UUIDs allowed to become GM |
| `GM_SESSION_MINUTES` | 120 | how long a GM sign-in lasts |
| `GM_LOGIN_ATTEMPTS_PER_15_MINUTES` | 5 | GM password attempts per IP |
| `GM_ROLES` | empty | MP-09-02: `account-uuid=role` pairs (observer, moderator, admin), comma separated; an account named here may be GM too |
| `GM_ADMIN_FRESH_MINUTES` | 15 | an admin's compensations need a GM sign-in at most this old |

MP-08d: the `help` permission (moderator and admin) answers players' help pages: `/api/gm/pages*`, see [HELP.md](HELP.md).
An observer can read the queue.

### How it works

- `POST /api/gm/login {password}` needs a signed-in session (cookie + CSRF). Right password and an allowed account mark that
  session as GM (`game.sessions.gm_at`, migration `20261128190000_game_master.sql`). A new sign-in never carries it over.
- `GET /api/gm/status`, `POST /api/gm/logout`, `GET /api/gm/players`, `POST /api/gm/broadcast {text}`, `POST /api/gm/kick {characterId}`, `GET /api/gm/quarantine?limit=N` (stored items set aside at load, MP-02-05: [ITEM_INTEGRITY.md](ITEM_INTEGRITY.md)), `GET /api/gm/economy` (the economy journal's audit: sources, sinks, supply against the gold that exists; read-only, audited; [ECONOMY_LEDGER.md](ECONOMY_LEDGER.md)).
- `GET /api/gm/hearthwake` (read) and `POST /api/gm/hearthwake {mode: auto|on|off}` (moderator): the Hearthwake winter event for this realm ([../design/HEARTHWAKE.md](../design/HEARTHWAKE.md)); audited as `gm.hearthwake`, heard by everyone online at once (`combat { k: 'hearthwake', on, mode }`), not saved: a restart goes back to the `HEARTHWAKE` setting (default `auto`, the calendar).
- The realtime protocol gains one server message, `notice` (`{ from: 'gm', text }`); a removed player gets `kicked` with reason `gm_kick`.
- Every attempt (`gm.login`, `gm.login_failed`) and every GM action is written to `game.audit_events`. The password never is.

## Roles (MP-09-02)

Every GM acts with one role, set by the host in `GM_ROLES` (never by the database, the session or the page):

| Role | May |
| --- | --- |
| `observer` | read: who is online, a character's items, the economy audit, the quarantine, the compensation log |
| `moderator` | an observer's reads, a notice to everyone, removing a character from the realm (the v0.44 tools) |
| `admin` | a moderator's tools and compensations (grant, revoke) |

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
- `GET /api/gm/characters/:id/items` (any role): a character's items with their ids, the live ones when it is in play.
  `GET /api/gm/commands?characterId=&limit=` (any role): the compensations made, newest first.
- Not yet: a second factor for admins, restoring a quarantined row as it was (grant a replacement instead), spawning or teleporting
  online.

