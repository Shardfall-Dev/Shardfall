/* Shardfall movement step — what one 50 ms step of a walking player does, as a pure function shared by the game server
   (authoritative) and the online client (prediction). It is src/game.js playerMove for the online subset: walk and sprint
   speeds from the rules (SF.WALK, SF.SPRINT × the game's MOVE_SCALE), the slower pace below a quarter stick, armour speed
   and encumbrance (SF.EQ), shallows slowing to 80 %, Wyrmhold's blood channels slowing by a quarter, the axis-separated slide on shared/collision.js, sprint stamina drain and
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
    const moved = (dx || dy) ? COL.moveBy(world, s, dx, dy) : 0;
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

  /* ctxFor(SF, ch) — the movement context for a character from the shared rules (src/rules.js, src/equipment.js) */
  /* UOR-5c: a rider (ch.mount set: offline the saved horse row, on the server the horse's kind) walks at SK.RIDE.walk and gallops at
     SK.RIDE.sprint × a foot run, for SK.RIDE.drain of the stamina; the one world constant MOVE_SCALE still applies in step */
  M.ctxFor = function (SF, ch) {
    const R = ch && ch.mount && !ch.ghost && SF.SK && SF.SK.RIDE;
    if (R) return { walk: SF.WALK * R.walk, sprint: SF.SPRINT * R.walk * R.sprint, drain: SF.SPRINT_DRAIN * R.drain, regen: SF.STAM_REGEN, delay: SF.STAM_DELAY, stamMax: SF.maxStam(ch),
      armourSpd: SF.EQ.effective(ch).spd || 0, enc: SF.EQ.encumbrance(ch), ghost: false, ride: true };
    return { walk: SF.WALK, sprint: SF.SPRINT, drain: SF.SPRINT_DRAIN, regen: SF.STAM_REGEN, delay: SF.STAM_DELAY, stamMax: SF.maxStam(ch),
      armourSpd: SF.EQ.effective(ch).spd || 0, enc: SF.EQ.encumbrance(ch), ghost: !!ch.ghost };
  };
  return M;
});
