/* Shardfall movement step — what one 50 ms step of a walking player does, as a pure function shared by the game server
   (authoritative) and the online client (prediction). It is src/game.js playerMove for the online subset: walk and sprint
   speeds from the rules (SF.WALK, SF.SPRINT × the game's MOVE_SCALE), the slower pace below a quarter stick, armour speed
   and encumbrance (SF.EQ), shallows slowing to 80 %, Wyrmhold's blood channels slowing by a quarter, the slide of M.walk on shared/collision.js, sprint stamina drain and
   regeneration, and the game's 8-way facing with its hysteresis. UMD: CommonJS in node, SF_MOVEMENT in the browser.
   What the client may send is only an intent — a direction, how far the stick is pushed, sprint on or off. Where the character
   ends up, how fast it went and what it cost is computed here, on the server, from the server's own state. */
(function (root, factory) {
  const M = factory(root);
  if (typeof module !== 'undefined' && module.exports) module.exports = M; else root.SF_MOVEMENT = M;
})(typeof globalThis !== 'undefined' ? globalThis : this, function (root) {
  'use strict';
  const M = {};
  M.STEP = 0.05;              // seconds: the game's fixed simulation step (src/living.js STEPPER) and the server tick
  M.MOVE_SCALE = 1.0;         // = SF.MOVE_SCALE (src/rules.js), the one world speed constant: rules speeds (m/s) onto the tile scale (1.5 before v0.82)
  M.SHALLOWS = 9;             // T.SH
  M.SLOW = .25;               // = SF.PROC.DEFS.hamstring.mag: a weapon's Hamstring on a character (the PvP law, part 3b; s.sl on the movement clock)
  M.WADE = .25;               // = SF.TRAP.slow: wading a blood channel (shared/collision.js wadeAt, MP-05-09g) as src/wyrmhold.js whTick's trap slow
  M.SECT_ANG = [90, 135, 180, 225, 270, 315, 0, 45];   // atlas order S, SW, W, NW, N, NE, E, SE (game.js)
  const angDiff = (a, b) => Math.abs(((a - b) % 360 + 540) % 360 - 180);

  /* input normalisation: anything a client sends becomes a legal intent (a unit direction or none, want 0–1, a boolean) */
  M.cleanInput = function (i) {
    const num = v => v === undefined || v === null ? 0 : typeof v === 'number' ? v : NaN;
    let x = num(i && i.x), y = num(i && i.y), want = num(i && i.want);
    if (!Number.isFinite(x) || !Number.isFinite(y) || !Number.isFinite(want)) return { x: 0, y: 0, want: 0, sprint: false };
    const l = Math.hypot(x, y); if (l < 1e-6 || want <= 0) return { x: 0, y: 0, want: 0, sprint: false };
    return { x: x / l, y: y / l, want: Math.min(1, want), sprint: !!(i && i.sprint) };
  };

  /* facing (game.js updateFacing): the 8-way sector for a velocity, kept while within 27.5° of the current one */
  M.facing = function (sect, vx, vy) {
    if (Math.hypot(vx, vy) < .35) return sect;
    const sx = vx - vy, sy = (vx + vy) * .5; let ang = Math.atan2(sy, sx) * 180 / Math.PI; if (ang < 0) ang += 360;
    if (sect !== undefined && sect !== null && angDiff(ang, M.SECT_ANG[sect]) <= 27.5) return sect;
    return ((Math.round((ang - 90) / 45) % 8) + 8) % 8;
  };

  /* walk(can, pos, dx, dy): a player's own step over the ground, shared by the offline game and the online step. It is the plain
     axis-separated slide (collision.js moveBy) wherever nothing is in the way. Where one axis is blocked it helps the way a person
     would, and only ever onto ground can() allows:
     - a lip: door frames and corner posts stand 2 to 3 cm proud of their wall, which stopped a body sliding along it dead;
     - an opening passed in mid-step: the gap in a doorway is narrower than a running step, so a slide could jump clean over it;
     - an opening just beside a nearly straight push (EASE.reach), on the side it leans to: you step sideways into the doorway instead
       of standing at its jamb;
     - a doorway you have just missed, on the side the push leans away from (issue #732): aim at a door a little askew and you met the far
       jamb, and the slide then took you along the wall, away from the door. You are drawn back into it, when it is an opening with
       something on its far side too (EASE.gap: a doorway or a gate; the open end of a wall is no doorway, there the slide stays) and
       the push is straight enough for how far back it lies (EASE.back less that distance: about 24° at .4 m, 37° at .2 m). The
       allowance grows as you near the opening, and the nearer of two openings wins, so one step never undoes the last. */
  M.EASE = { lip: .06, reach: .5, ahead: .3, straight: .35, back: .8, gap: 3 };
  M.walk = function (can, pos, dx, dy) {
    const x0 = pos.x, y0 = pos.y, len = Math.hypot(dx, dy); if (!len) return 0;
    const xOk = !dx || can(x0 + dx, y0), x1 = xOk ? x0 + dx : x0, yOk = !dy || can(x1, y0 + dy);
    if (!xOk || !yOk) { if (!yOk && Math.abs(dy) >= len * .05 && ease(can, pos, dx, dy, len, false)) return Math.abs(pos.x - x0) + Math.abs(pos.y - y0);
      if (!xOk && Math.abs(dx) >= len * .05 && ease(can, pos, dx, dy, len, true)) return Math.abs(pos.x - x0) + Math.abs(pos.y - y0); }
    pos.x = x1; if (yOk) pos.y = y0 + dy;
    return Math.abs(pos.x - x0) + Math.abs(pos.y - y0);
  };
  /* the blocked axis is "fore" (x when alongX), the other is "side" */
  function ease(can, pos, dx, dy, len, alongX) {
    const f = alongX ? dx : dy, d = alongX ? dy : dx, far = f + Math.sign(f) * M.EASE.ahead;
    const at = (side, fore) => alongX ? can(pos.x + fore, pos.y + side) : can(pos.x + side, pos.y + fore);
    const go = (side, fore) => { if (alongX) { pos.x += fore; pos.y += side; } else { pos.x += side; pos.y += fore; } return true; };
    for (let i = 1; i < 4 && d; i++) { const s = d * i / 4; if (!at(s, 0)) break; if (at(s, f) && at(s, far)) return go(s, f); }
    /* against the way the push leans only for a lip, and only when that way is a wall (a slide along it): the next steps would undo it,
       and whoever walks to a point rocked beside a post for good (Rivet Row at Mynoc's forge). A push that leans to neither side
       (the keys) may take either */
    const doorway = (g, s) => { for (let w = .15; w <= M.EASE.gap; w += .15) if (!at(g * (s + w), f)) return true; return false; };
    const away = d ? -Math.sign(d) : 1, lean = Math.abs(d) > len * .02;
    for (const g of !lean || !at(d, 0) ? [away, -away] : [-away]) for (let s = .02; s <= M.EASE.lip + 1e-9; s += .02) { if (!at(g * s, 0)) break; if (at(g * s, f) && at(g * s, far)) return go(g * s, f); }
    const tilt = Math.abs(d) / len, shut = [false, false];
    for (let s = M.EASE.lip + .06; s <= M.EASE.reach + 1e-9; s += .06) for (let k = 0; k < 2; k++) {   // outward, both sides at once: the nearest opening
      if (shut[k]) continue; const back = lean && k === 0, g = k ? -away : away;
      if (tilt >= (back ? M.EASE.back - s : M.EASE.straight) || !at(g * s, 0)) { shut[k] = true; continue; }
      if (at(g * s, f) && at(g * s, far) && (!back || doorway(g, s))) return go(g * Math.min(s, len), 0);
    }
    return false;
  }

  /* stairs (MP-05-01, game.js worldTick): standing on a stair tile takes you to its other end, then the stair rests for a moment
     (STAIR_CD by the stair's kind: 1.5 s for a dungeon stair, 0.8 s for a house stair) so you do not bounce straight back. Part of
     the step, so the server, the client's prediction and its replay all take the same stair on the same step. */
  M.STAIR_CD = [1.5, .8];
  /* step(world, s, input, ctx, COL) → { moved, speed, sprinting, stair }. Mutates s = { x, y, stam, lastDrain, sect, t, sc }.
     ctx (from the rules, computed by the caller from the character): { walk, sprint, drain, regen, delay, stamMax, armourSpd, enc: { speed, stam, run }, ghost }
     COL: shared/collision.js. dt is always M.STEP. */
  M.step = function (world, s, input, ctx, COL) {
    const dt = M.STEP; s.t = (s.t || 0) + dt;
    const i = M.cleanInput(input);
    let sprint = i.sprint && i.want > 0 && !ctx.ghost && s.stam > 0 && ctx.enc.run;
    let sp = (sprint ? ctx.sprint : ctx.walk) * (i.want > .25 ? 1 : .6) * M.MOVE_SCALE;
    sp *= (1 - (ctx.armourSpd || 0)) * ctx.enc.speed;
    if (COL.tileAt(world, Math.floor(s.x), Math.floor(s.y)) === M.SHALLOWS) sp *= .8;
    if (COL.wadeAt && COL.wadeAt(world, s.x, s.y)) sp *= 1 - M.WADE;   // MP-05-09g: a blood channel slows the wader while it stands in one
    if (s.sl && s.t <= s.sl) sp *= 1 - M.SLOW;   // the PvP law, part 3b: a Hamstring slows the struck character's steps until s.sl on its movement clock
    const dx = i.x * sp * dt, dy = i.y * sp * dt;
    const moved = (dx || dy) ? M.walk((x, y) => COL.canStand(world, x, y), s, dx, dy) : 0;
    s.sect = M.facing(s.sect, i.x * i.want, i.y * i.want);
    if (sprint && moved > 0) { s.stam = Math.max(0, s.stam - ctx.drain * ctx.enc.stam * dt); s.lastDrain = s.t; }
    else if (s.t - (s.lastDrain ?? -99) > ctx.delay) s.stam = Math.min(ctx.stamMax, s.stam + ctx.regen * dt);
    let stair = null;
    const st = COL.stairAt ? COL.stairAt(world, s.x, s.y) : null;
    if (st && s.t > (s.sc || 0)) { s.x = st[2]; s.y = st[3]; s.sc = s.t + M.STAIR_CD[st[4] ? 1 : 0]; stair = st; }
    return { moved, speed: moved / dt, sprinting: sprint && moved > 0, stair };
  };

  /* prey flight (owner, 2026-12-03: "critters running too fast, no way to chase them"). A timid creature running from a character
     bolts for M.PREY.burstT seconds at no more than M.PREY.burst m/s (under SF.SPRINT 5.3), then runs on at M.PREY.run m/s (under
     SF.WALK 4.1), so a walking character closes in slowly and a running one quickly, UO-style. One burst per scare: it has to rest
     M.PREY.rest seconds before it can bolt again, and a creature below half health limps (× M.PREY.limp). Never faster than its
     own speed (a sheep stays a sheep). Pure, shared by the game (src/game.js aiMon) and the server (creatures.ts). */
  M.PREY = { burst: 4.6, burstT: 2, run: 3.4, rest: 30, limp: .8 };
  M.preyFlee = function (speed, since, fresh, hurt) {
    const v = fresh && since < M.PREY.burstT ? M.PREY.burst : M.PREY.run * (hurt ? M.PREY.limp : 1);
    return Math.min(speed, v);
  };

  /* flight that turns at the water (2026-12-17, owner: "animals running away get stuck on river"). A fleeing creature used to run
     straight away from its threat and only sidestep once that step had got it nowhere, always to its own left; pressed into a bank or
     a corner of river it crept along the bank, then back, and stood there while you walked up to it. Now it looks a little way ahead
     (FLEE.look, metres) on its line of flight; if that ground is water, a wall or a cliff it takes the nearest open heading, turning
     in FLEE.turns steps (degrees) either side, up to past the threat's flank, so it runs along the bank, round the bend, or darts past
     you out of a corner, the way game animals do. Once it has turned to one side it holds that side FLEE.hold s (no dithering at a
     bank met head-on, no shuffling to and fro in the crook of a bend: it follows the bank round on that side, the other side only
     when that one is shut). Without a side held it takes whichever side opens at the smaller turn. open(dx, dy) says whether the creature
     could stand at that offset from where it is (game.js canStand, the server's foot); it is asked twice a step on open ground, and
     only at a bank up to ~20 times, so the tick stays cheap. Returns [hx, hy, side] (a unit heading; side 0: straight on, ±1: which
     way it turned) or null when nothing near is open (the callers then break for home, as before). Pure: game (src/game.js aiMon
     'flee') and server (creatures.ts 'flee') alike. */
  M.FLEE = { look: [.6, 1.4], turns: [30, 60, 90, 120, 150], hold: 2, window: 1.5, gain: .8, calm: 4 };
  M.fleeWay = function (ux, uy, open, side) {
    const clear = (hx, hy) => { for (const r of M.FLEE.look) if (!open(hx * r, hy * r)) return false; return true; };
    if (clear(ux, uy)) return [ux, uy, 0];
    const at = (deg, s) => { const a = deg * Math.PI / 180 * s, c = Math.cos(a), n = Math.sin(a); return [ux * c - uy * n, ux * n + uy * c]; };
    if (side) { for (const s of [side, -side]) for (const deg of M.FLEE.turns) { const [hx, hy] = at(deg, s); if (clear(hx, hy)) return [hx, hy, s]; } return null; }
    for (const deg of M.FLEE.turns) for (const s of [1, -1]) { const [hx, hy] = at(deg, s); if (clear(hx, hy)) return [hx, hy, s]; }
    return null;
  };

  /* a flight that gets nowhere (2026-12-18, owner: "pets still stuck", a red deer frozen against the sea shore by an idle wolf). Where
     no heading is open (a cove, a dead-end gully, water and rock on every side but the threat's) fleeWay has nothing to offer, and the
     old "cornered: break for home" step shuffles to and fro on the spot for as long as the threat stays in sight, which for a sated
     wolf lying nearby is for ever. fleeStuck(o, x, y, t) is asked once a flee step: every FLEE.window s it compares where the creature
     is with where it was; under FLEE.gain m from where it was (a flight runs metres in that time; one shuffling to and fro in a corner stays within a stride) and the flight is given up (the caller sends it home by its
     routed walk, round whatever hemmed it in, and lets it ignore that fright for FLEE.calm s, so it does not bolt straight back into
     the same corner). A held creature (rooted, bound) is never asked. o.fleeProg is scratch, never saved. Pure: game and server. */
  M.fleeStuck = function (o, x, y, t) {
    const g = o.fleeProg;
    if (!g || t - g.t > M.FLEE.window * 2 || t < g.t) { o.fleeProg = { t: t, x: x, y: y }; return false; }   // a new flight (or one resumed after a pause)
    if (t - g.t < M.FLEE.window) return false;
    const moved = Math.hypot(x - g.x, y - g.y); o.fleeProg = { t: t, x: x, y: y };
    return moved < M.FLEE.gain;
  };

  /* a pack that surrounds (2026-12-23, "make enemies fight smarter"). The members of a pack used to run at their quarry in one file and
     stand in a knot on the side they came from. Now the leader comes straight on and each follower takes its own place round the
     quarry, measured from the side the leader is on (PACK.slots, degrees: the flanks first, then behind), so wolves fan out as they
     close and bite from several sides. A follower within PACK.near m of the quarry that is not yet on its place (more than
     PACK.on degrees off it) runs round at arm's length (its reach + PACK.ring, drawing in as it goes: PACK.close of its distance),
     PACK.step degrees at a time, the shorter way; on its place, or far off, or in reach, it comes straight in as before.
     It is readable and beatable: the pack takes a moment to form up (the ones running round bite later, never sooner); with a wall,
     water or a cliff at your back nothing can stand behind you, so they come from the front (the callers step round only onto open
     ground, and straight on where the way round is shut); and a pack whose leader falls has no shape left: the rest come straight
     on, as a pack always did. packFlank(tx, ty, lx, ly, x, y, slot, reach) gives the point to run to, or null for "straight in".
     slot 0 is the leader's own. Nothing here draws dice or keeps a record, so it costs a dozen multiplications for a follower on
     the hunt and nothing for anyone else. Pure: game (src/game.js aiMon 'chase') and server (creatures.ts 'stalk') alike. */
  M.PACK = { near: 9, ring: 1, close: .8, on: 28, step: 40, slots: [0, 80, -80, 150, -150] };
  M.packSlot = function (n) { return 1 + (Math.abs(n | 0) % (M.PACK.slots.length - 1)); };   // a follower's place, from its own number (packmates are born with numbers in a row)
  const PK = { c: M.PACK.slots.map(a => Math.cos(a * Math.PI / 180)), s: M.PACK.slots.map(a => Math.sin(a * Math.PI / 180)), on: Math.cos(M.PACK.on * Math.PI / 180), sc: Math.cos(M.PACK.step * Math.PI / 180), ss: Math.sin(M.PACK.step * Math.PI / 180) };
  M.packFlank = function (tx, ty, lx, ly, x, y, slot, reach) {
    if (!(slot > 0)) return null;
    const ux = x - tx, uy = y - ty, dd = Math.hypot(ux, uy); if (dd > M.PACK.near || dd <= reach * 1.1 || dd < .05) return null;
    const bx = lx - tx, by = ly - ty, bl = Math.hypot(bx, by); if (bl < .05) return null;
    const px = (bx * PK.c[slot] - by * PK.s[slot]) / bl, py = (bx * PK.s[slot] + by * PK.c[slot]) / bl;   // its place: the leader's side, turned
    const dot = (ux * px + uy * py) / dd; if (dot >= PK.on) return null;   // on its place: in it goes
    const side = ux * py - uy * px >= 0 ? 1 : -1, r = Math.max(reach + M.PACK.ring, dd * M.PACK.close) / dd;
    return [tx + (ux * PK.sc - uy * PK.ss * side) * r, ty + (ux * PK.ss * side + uy * PK.sc) * r];
  };

  /* a coward that fetches help (2026-12-24, "make enemies fight smarter"). A badly hurt bandit, hound or dire wolf already broke off and
     ran once (its species' `flee`). Now, if another of its kind stands idle within FETCH.kinds m and not behind you, it cries out and
     runs there instead; when it comes within FETCH.near m, up to FETCH.max of them go to the place where it was struck, look round for
     FETCH.look s and fight whoever they notice there, by their ordinary senses.
     It is readable and beatable: it cries out as it turns, it limps (it runs no faster than it ever fled), and killed on the way it
     fetches nobody; walk off or hide and they find no one and go home. Those who were fetched never fetch others, a runner does it once in
     FETCH.rest s, nobody new comes into the world (so there is no extra loot), and it is never done against a Greenhand, nor by or to
     anyone who lives within FETCH.soft m of Abeerdoom's gates, where packs come singly on purpose (src/wilds.js WILDS_STARTER; footpads
     are left out altogether). FETCH.gates are AB_PLAN's gates (the offline test compares them). Pure, game and server alike. */
  M.FETCH = { kinds: { bandit: 34, hound: 34, dire_wolf: 36 }, cry: { bandit: 'Help! To me!', hound: '*yelps for its pack*', dire_wolf: '*howls for its pack*' },
    near: 4, call: 8, max: 2, run: 14, come: 20, look: 4, rest: 120, behind: .35, soft: 350, gates: [[631.5, 990.5], [302.5, 1112.5], [362.5, 869.5]] };
  /* how far one of this kind, whose home is (hx, hy), runs for help; 0: it does not, and is not fetched either */
  M.fetchRange = function (type, hx, hy) {
    const r = Object.prototype.hasOwnProperty.call(M.FETCH.kinds, type) ? M.FETCH.kinds[type] : 0; if (!r) return 0;
    for (const g of M.FETCH.gates) if (Math.hypot(hx - g[0], hy - g[1]) < M.FETCH.soft) return 0;
    return r;
  };
  /* is the way from (x, y) to help at (hx, hy) clear of the foe at (fx, fy)? not when the foe stands on that side */
  M.fetchOpen = function (x, y, hx, hy, fx, fy) {
    const ax = hx - x, ay = hy - y, bx = fx - x, by = fy - y, al = Math.hypot(ax, ay), bl = Math.hypot(bx, by);
    return al < .05 || bl < .05 || (ax * bx + ay * by) / (al * bl) < M.FETCH.behind;
  };

  /* crowd steering (2026-12-14, owner: "can we work on better AI for NPC"): a walker that would walk into someone ahead of it eases
     round them instead of walking through them. Townsfolk, the road's passers-by and creatures, offline (src/living.js navStep,
     game.js aiMon) and online (server townsfolk, roadlife, creatures), call this once a step with the bodies within CROWD.look
     (flat [x, y, x, y, ...] in buf, n of them), the direction they mean to go (a unit vector) and their pace (spd, m/s: they look
     about CROWD.lookT s of walk ahead, crowdLook); it returns the direction to step.
     · only someone ahead (within CROWD.look along the way, nearer than the walker's goal `reach`) and across the way (within
       CROWD.pass of the line) is in the way; the nearest and most central one decides how far to turn, up to CROWD.turn;
     · the side is the far side from them, or, met head-on (within CROWD.centre of the line), the side the one ahead leaves more
       room on, and dead in line (CROWD.same) the walker's own left: two walkers meeting see the same of each other, so they part
       instead of dancing. Only the one dead ahead settles it, never a companion at the walker's shoulder (2027-01-01: that made
       both step the same way); once chosen a side is held CROWD.hold s (no flip-flop as the two draw level). Someone at the very
       edge of the way counts for nothing and more as they come nearer the line (CROWD.edge), so a file abreast pushes nobody;
     · the turn eases in and out (CROWD.ease s), so the line of walk bends instead of jerking; facing stays on the path;
     · bodies already overlapping (nearer than CROWD.body) push the walker apart (a crowd thins out, never stacks), a little along the
       way (CROWD.push) and firmly to the side (CROWD.shove);
     · the callers leave out whoever stands within CROWD.atGoal of the walker's goal (a guard walking up to his merchant, a
       customer to a keeper): that one is where it is going, not in its way;
     · the callers step the way round only when it is open (at least CROWD.free of the step made); walled that way (a corridor, a
       stair head), they step straight on, as before, and never pin themselves against a wall to give someone room.
     st is the walker's own small record ({ side, until, off; quiet: the callers' next look when nobody was near, CROWD.quiet s on });
     nothing here draws dice, so offline and online agree. */
  M.CROWD = { look: 1.4, lookT: 1.1, lookMax: 2.8, pass: .8, body: .5, turn: 1.8, hold: .8, ease: .12, push: 1.2, shove: 8, centre: .12, quiet: .2, free: .8, atGoal: 1.2, edge: 3, same: .01 };
  M.crowdLook = spd => Math.min(M.CROWD.lookMax, Math.max(M.CROWD.look, (spd || 0) * M.CROWD.lookT));   // how far ahead a walker looks: about a second of its own walk
  /* how far a walker searches for others: its look, plus what it and someone coming the other way (up to a run, ~6 m/s) can close
     while it rests a quiet spell (CROWD.quiet). Searching only the look let two files meet inside it unseen when a quiet spell
     happened to start just before (a sheep files check: 0.5 m or 0.15 m at closest by the phase of the clock, 2026-12-15) */
  M.crowdSeek = spd => M.crowdLook(spd) + ((spd || 0) + 6) * M.CROWD.quiet;
  M.crowdSteer = function (st, x, y, dx, dy, buf, n, now, dt, reach, spd) {
    const C = M.CROWD, L0 = M.crowdLook(spd), look = Math.min(L0, reach === undefined ? L0 : reach);
    let lat = 0, near = 0, central = 0, px = 0, py = 0, cl = 0;
    for (let i = 0; i < n; i++) {
      const rx = buf[2 * i] - x, ry = buf[2 * i + 1] - y, d = Math.hypot(rx, ry);
      if (d < C.body) { if (d > 1e-6) { px -= rx / d * (C.body - d); py -= ry / d * (C.body - d); } }
      const along = rx * dx + ry * dy; if (along <= 0 || along > look) continue;
      const l = rx * -dy + ry * dx, al = Math.abs(l); if (al >= C.pass) continue;   // l > 0: on the walker's left
      const w = 1 - al / C.pass, u = ((1 - along / (L0 + .01)) * .55 + w * .45) * Math.min(1, w * C.edge);
      if (al < C.centre) { if (u > central) { central = u; cl = l; } } else lat += l > 0 ? -u : u;   // away from each one, the nearest and most central counting most
      if (u > near) near = u;
    }
    /* someone dead ahead: the side already chosen (held CROWD.hold s), else the far side from them, else the walker's own left */
    if (central) { if (!(st.until > now && st.side)) st.side = cl > C.same ? -1 : 1; st.until = now + C.hold; lat += near * st.side; } else if (!(st.until > now)) st.side = 0;
    const target = Math.max(-1, Math.min(1, lat)) * C.turn, k = 1 - Math.exp(-dt / C.ease);
    st.off = (st.off || 0) + (target - (st.off || 0)) * k; if (Math.abs(st.off) < 1e-3 && !target) st.off = 0;
    if (!st.off && !px && !py) return [dx, dy];
    const aside = (px * -dy + py * dx) * (C.shove - C.push), turn = st.off + aside;
    const ox = dx + -dy * turn + px * C.push, oy = dy + dx * turn + py * C.push, L = Math.hypot(ox, oy);
    return L > 1e-6 ? [ox / L, oy / L] : [dx, dy];
  };

  /* the sidestep of a blocked actor (2026-12-23, owner: "why npcs shaking and jumping instead of walking"). Walking straight at a goal
     with something in the way, an actor steps to its side; where the next straight step slides it back, it went to and fro on the spot
     many times a second. J is the actor's own record (never saved).
     sideNote, after a step while not held: measures SIDE.window s of walking from a sidestep on. Ground covered but mostly undone means
       there is no way on: the actor is held. Following a wall is not to and fro, so the way round a post or a corner stays.
     sideOk: may it sidestep? Not while held, unless its goal is SIDE.goal m from the one it was held from; SIDE.away m off, it is over.
     sideStay, held, after the straight step alone: true when it should stand instead (the caller puts it back). It stands until the way
       is open (SIDE.go of a step) or its packmates have pushed it SIDE.drift m (more than they keep between them, .7, so they settle); then it walks straight till it is stopped again. */
  M.SIDE = { window: .3, path: .12, net: .4, goal: 1, away: 2, go: .8, stop: .3, drift: .8 };
  M.sideOk = function (J, x, y, tx, ty) {
    if (!J.held) return true;
    if (Math.hypot(x - J.ax, y - J.ay) > M.SIDE.away) { J.held = false; J.t = undefined; return true; }
    return Math.hypot(tx - J.tx, ty - J.ty) > M.SIDE.goal;   // another goal (a step toward home between two chases): free for that one, the record stays
  };
  M.sideNote = function (J, now, side, x0, y0, x, y, tx, ty) {
    if (J.t === undefined || now - J.t > M.SIDE.window * 2) { if (!side) return; J.t = now; J.x = x0; J.y = y0; J.path = 0; }   // a window opens with a sidestep
    J.path += Math.hypot(x - x0, y - y0); if (now - J.t < M.SIDE.window) return;
    if (J.path > M.SIDE.path && Math.hypot(x - J.x, y - J.y) < J.path * M.SIDE.net) { J.held = J.still = true; J.x = J.ax = x; J.y = J.ay = y; J.tx = tx; J.ty = ty; }
    J.t = undefined;
  };
  M.sideStay = function (J, s, x0, y0, x, y) {
    const d = Math.hypot(x - x0, y - y0);
    if (J.still && d < s * M.SIDE.go && Math.hypot(x0 - J.x, y0 - J.y) <= M.SIDE.drift) return true;
    J.still = d < s * M.SIDE.stop; if (J.still) { J.x = x0; J.y = y0; } return J.still;
  };

  /* ctxFor(SF, ch) — the movement context for a character from the shared rules (src/rules.js, src/equipment.js) */
  /* UOR-5c: a rider (ch.mount set: offline the saved horse row, on the server the horse's kind) walks at SK.RIDE.walk and gallops at
     SK.RIDE.sprint × a foot run, for SK.RIDE.drain of the stamina; the one world constant MOVE_SCALE still applies in step */
  M.ctxFor = function (SF, ch) {
    const R = ch && ch.mount && !ch.ghost && SF.SK && SF.SK.RIDE;
    if (R) return { walk: SF.WALK * R.walk, sprint: SF.SPRINT * R.sprint, drain: SF.SPRINT_DRAIN * R.drain, regen: SF.STAM_REGEN, delay: SF.STAM_DELAY, stamMax: SF.maxStam(ch),
      armourSpd: SF.EQ.effective(ch).spd || 0, enc: SF.EQ.encumbrance(ch), ghost: false, ride: true };
    return { walk: SF.WALK, sprint: SF.SPRINT, drain: SF.SPRINT_DRAIN, regen: SF.STAM_REGEN, delay: SF.STAM_DELAY, stamMax: SF.maxStam(ch),
      armourSpd: SF.EQ.effective(ch).spd || 0, enc: SF.EQ.encumbrance(ch), ghost: !!ch.ghost };
  };
  return M;
});
