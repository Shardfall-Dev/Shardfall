# The waiting line of a full realm

When the realm is full, a new arrival is not turned away: the page takes a place in a line, shows it, and goes in by itself when a
place frees up. Code: `server/src/realtime/waitline.ts` (the line), `line.ts` (its routes), `gateway.ts` (`admit`, `lineJoin`),
`src/online.js` (`onLine`, `onLineHtml`).

## How it works

1. The page opens its socket. Full (108 of 120 in production) or somebody already waiting: closed 1013 "server full".
2. `POST /api/line/join` (signed in, like any change) gives a ticket and a place. Then `POST /api/line/poll { ticket }` is asked again
   as often as the server says: every 4 seconds for the first ten, a minute from the 150th on.
3. At its turn the answer is `go`: a place is kept for 10 seconds and the page opens its socket.

No socket is held while waiting. A question reads no database and writes no log row. 3,000 people waiting ask about 57 times a second.

## Rules

- **Order.** Whoever came first goes first. Opening a socket directly does not help: while anybody waits, `admit` lets a new arrival in
  only at its turn.
- **A page that drops** keeps its place for `WS_LINE_HOLD_SECONDS` (180). While it is quiet those behind it are let in, and when it is
  back in time it is again before everyone who came after it. The place is the account's, so a reload or another device finds it.
- **One place per account.** An address (IPv6 by its /64) holds at most `WS_MAX_PER_IP` places, its open sockets counted in.
- **A place given and not used** goes to the next one. The account is remembered for a day, also if it leaves
  and joins again: it goes in if a place is free as it asks, but no place is kept for it and nobody waits behind it. From the
  third one on it is at the end of the line and goes in after everybody who is still asking, those who come later too.
- **No line for** a player whose character is still in the world, and for Game Masters: their reserved places are as before.
- **An account that is playing** in another window gets no second place.
- Signing out, a ban or suspension, closing the account and "Leave the line" give the place up.
- A ticket opens nothing by itself: the socket needs the account's session, and the place belongs to that account.

The line is in memory only. After a server restart the pages join again by themselves, in the order in which they ask.

## Settings and what to watch

`WS_LINE_MAX` (5000; 0 turns the line off, the page then just tries again) and `WS_LINE_HOLD_SECONDS` (180, 10 to 3600). `/api/ready`
(`realtime.line`) and `/api/metrics` carry `waiting`, `kept` (places given, page not in yet), `quiet` (dropped, place still held),
`entered10m`, and totals: `joined`, `entered`, `lapsed`, `left`, `wasted`, `toEnd`, `refusedFull`, `refusedIp`.

## Tests

`tests/server/unit/waitline.test.ts` (order, holds, 5,000 waiting), `tests/server/waiting-line.test.ts` (bots on a real server with six
places), `tests/e2e/line_flow.ts` (the screen on a computer and a phone; run by hand).
