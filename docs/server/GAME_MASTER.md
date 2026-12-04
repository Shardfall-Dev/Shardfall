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

### How it works

- `POST /api/gm/login {password}` needs a signed-in session (cookie + CSRF). Right password and an allowed account mark that
  session as GM (`game.sessions.gm_at`, migration `20261128190000_game_master.sql`). A new sign-in never carries it over.
- `GET /api/gm/status`, `POST /api/gm/logout`, `GET /api/gm/players`, `POST /api/gm/broadcast {text}`, `POST /api/gm/kick {characterId}`, `GET /api/gm/quarantine?limit=N` (stored items set aside at load, MP-02-05: [ITEM_INTEGRITY.md](ITEM_INTEGRITY.md)), `GET /api/gm/economy` (the economy journal's audit: sources, sinks, supply against the gold that exists; read-only, audited; [ECONOMY_LEDGER.md](ECONOMY_LEDGER.md)).
- The realtime protocol gains one server message, `notice` (`{ from: 'gm', text }`); a removed player gets `kicked` with reason `gm_kick`.
- Every attempt (`gm.login`, `gm.login_failed`) and every GM action is written to `game.audit_events`. The password never is.
