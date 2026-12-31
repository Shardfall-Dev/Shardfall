/* The realtime gateway — authenticated WebSocket connections, the realm presence list and the bridge to the world loop
   (server-authoritative movement, server/src/world/world.ts).
   Upgrade: same-origin cookie session (no token in the URL), Origin must be allowed, the session must be a full one.
   Policy:
   - one live connection per character: a second connection for the same character takes over and the first is closed (4004);
   - one active character per account per realm: joining with another character of the same account takes over too;
   - a dropped connection keeps the character present for RECONNECT_GRACE_MS, so reconnecting is seamless (no leave + join);
   - leaving the world as in the old days (D-05, owner 2026-12-06, docs/server/LOGOUT.md, server/src/world/logout.ts): a character
     whose player leaves, signs out or loses the connection stays in the world, attackable, for cfg.logoutLingerMs (five minutes)
     unless it rests safely at that moment (inside an inn out of combat, or by its own secure camp with a bedroll): then it leaves
     at once (a lost connection keeps the reconnect grace). While one character of an account lingers, or plays without resting
     safely, another character of the account cannot come into that realm (in_world); a reconnect of the same one resumes it;
   - sign-out, password change, account or character deletion close the affected connections at once (4010);
   - heartbeat every HEARTBEAT_MS; per-connection rate limit, payload limit (MAX_MESSAGE_BYTES) and bounded send queue;
   - outgoing events are batched and flushed on the world tick (50 ms);
   - movement: the client sends intents (move); the world applies them and the positions it computes are the only ones sent;
     positions are saved every 30 s, when a character leaves the world and when the server stops;
   - a hello must carry the release the page was built from (rules hash); another one is refused with release_mismatch before
     the character joins (MP-01-02, src: ../release.ts);
   - the client sends intents and requests only (move, target, war, item, counter, say, resurrect); positions, damage, prices and
     gold are always the server's, and anything else is refused. The welcome's serverAuthoritative stays false until every system
     (magic, crafting, trading) is the server's: `authoritative` says which ones are today;
   - realm fencing (MP-02-01, docs/server/adr/ADR-0001-realm-write-fencing.md): every character and item write carries the
     realm's epoch and the database refuses it once a newer server process has claimed the realm. When this process learns it
     was replaced (a refused write, or the living world's owner check) it stops at once: upgrades and messages are answered
     try_later, every socket is closed with 1013 (the client reconnects, to the new process), and nothing more is saved;
   - acknowledge after commit (MP-02-03): an item or counter command that changes what a character holds is applied in memory at
     once (the tick never waits for the database) but is confirmed — combat { k: 'saved', what } with the request id — only
     when the database transaction that holds it has committed. A character's next such command waits for that commit. If the
     write fails, the client is told at once (k: 'unsaved'), the write is retried within seconds, the character's item and
     counter commands are refused until it is in ("degraded", /api/ready), and the confirmation follows when it commits. A
     crash before then loses the change: the database still has the character as it was, and nothing it dropped is on the
     saved ground (World.settling), so nothing is duplicated. Declared loss window: an item picked up from the ground whose
     write fails, followed by a crash before the retry, can be lost (docs/server/MP_BACKLOG.md MP-02-03). A command sent again
     with the same retry key after a reconnect is answered, never applied twice;
   - the economy journal (MP-02-04, server/src/world/ledger.ts): every purchase, sale, lesson, bank move, drop, take and death
     is a journal row with its own transaction id, written in the same transaction as the character's items (taken when the
     write snapshots them, given back if it fails). The rows keep the command's retry key, so after a restart a character's
     recent keys are read back at hello and a retry is still answered, never applied twice;
   - command exception safety (MP-01-04, R-10): every item and counter command runs in World.command, which puts the
     character, the nearby ground and what is in transit back if the command throws (answered COMMAND_UNDONE); if that fails
     too, this process stops serving and saving (the fencing path) and exits;
   - admission (MP-01-03, R-09): at most cfg.admission.perAccount open sockets per account (the next is closed 4009, and the page
     stops retrying), perIp per client address (closed 4009 too), total on this process (closed 1013 "server full": the page waits in line), and a socket that has not
     said hello within helloMs is closed 1008. Of the total, the last cfg.admission.reserved places are kept for players whose
     character is still in the world (they dropped and are coming back), and the last reservedGm of those for Game Masters
     (Gateway.admit). A page refused "server full" takes a place in the waiting line (waitline.ts, routes in line.ts) and comes
     in by it: while anybody waits, a new arrival is let in only in its turn. The address is Fastify's request.ip, so TRUST_PROXY decides whether
     X-Forwarded-For is believed (only behind a proxy that sets it); behind Cloudflare it is the address Cloudflare states (ops/player-address.ts). */
import { cleanQuests } from '../world/quests';
import { shownName, type Guise } from '../world/guise';
import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import type { WebSocket } from 'ws';
import type { Config } from '../config';
import P = require('../../../shared/protocol');
import CHAT = require('../../../shared/chat');
import GH = require('../../../shared/greenhand');   // the Greenhand standing (docs/design/GREENHAND.md)
import { originAllowed, requestOrigin } from '../auth/guard';
import { sanctionText, type Sessions, type Sanction, type SessionRow } from '../auth/sessions';
import type { Characters } from '../characters/service';
import { COMMAND_UNDONE, UndoFailed, cleanWorkOrders, MOVES_TEXT, type World, type Actor, type SnapCtx, type WorldRows, type HouseFall } from '../world/world';
import { rowsOf, ITEMS, stamp, allItems, shownProps } from '../world/items';
import { applyCmd, journalOf, type GmCmd } from '../gm/commands';
import type { Tx } from '../db/pool';
import type { CraftCmd } from '../world/craft';
import { NPC_UNSURE, type Living } from '../world/living';
import { assertFree, type NpcCustody, type Receipt } from '../world/custody';
import type { Pending } from '../world/npchold';
import { isFenced, type Fence } from '../world/store';
import type { Ledger, Entry as JournalEntry } from '../world/ledger';
import MV = require('../../../shared/movement');
import { cleanIgnores, changeIgnores, ignores } from '../world/ignore';   // MP-08a
import { refuseClient, UPDATE_MESSAGE, type Release } from '../release';
import { lingerLine } from '../world/logout';   // D-05
import type { PlayerAlerts } from '../ops/player-alerts';
import { endOf, stageOf, heldOf, type End, type Steps } from '../ops/steps';
import HS = require('../../../shared/housing');   // MP-08h-02
import WX = require('../../../shared/weather');   // UOR-9a: the welcome carries the server's wall clock (src/weather.js wxSync)
import { isHouseTaken, type House, type HouseStore, type HouseItemWrite } from '../world/housing';
import type { Entry as JournalRow } from '../world/ledger';
import { SaveQueue, Requeue } from './savequeue';   // PL-04-08
import { SHIPS } from '../world/ships';   // UOR-6 step 2
import { HELP, cleanText, pageRefusal, stuckRefusal, hear, heardFor, pageView, type Heard } from '../world/help';   // MP-08d
import type { HelpPages, PageWorld } from '../gm/pages';
const GM_PASSIVE = new Set(['move', 'ignore', 'help', 'guide', 'deed']);   // SBX-8: what a Game Master unseen may send and stay unseen
import { GUIDE, LINES as GUIDE_LINES, GuideDesk, callRefusal, guideRefusal, stepRefusal, callView, listView, type Call as GuideCall } from '../world/guides';   // UOR-9c
import type { GuideBook, GuideWorld } from '../gm/guides';
import type { SuspicionWatch } from '../gm/watch';   // PL-03-06
import { GUEST_SHARE, type Guests } from '../auth/guests';   // playing before signing up
import { WaitLine, type Turn } from './waitline';   // the waiting line of a full realm
import { countryOf, deviceOf, type Device } from '../ops/arrival'; import type { InWorld } from '../ops/live-page';
import { addrPrefix } from '../ops/addr';   // IPv6 by its /64 (anticheat audit 2026-12-18, O-04)

interface Conn {
  id: number; socket: WebSocket; sessionId: string; sessionToken: string; accountId: string; characterId: string | null; realmId: string | null; joining: string | null;
  seq: number; alive: boolean; tokens: number; lastRefill: number; violations: number; outbox: string[]; outboxBytes: number; urgent: boolean; ps: { p: { tick: number; you: unknown; moves: unknown[] }; seq: number; id?: string; texts: string[] | null } | null; closed: boolean; noGrace: boolean; leaving?: boolean; log: any; resyncAt?: number; resyncWait?: ReturnType<typeof setTimeout> | null;
  openedAt: number; bytesIn: number; bytesOut: number; msgsOut: number;   // traffic of this connection, for the health metrics
  ip: string; helloTimer: NodeJS.Timeout | null; lined: boolean; guest: boolean; asked?: boolean; country: string | null; device: Device; ua: string; actedAt: number;   // lined: let in by the waiting line, its character not yet in the world
                            // admission (MP-01-03)
}
interface Entry { since: number; characterId: string; accountId: string; realmId: string; conn: Conn | null; info: ReturnType<typeof P.presenceOf>; graceTimer: NodeJS.Timeout | null; ended?: End; counted?: boolean; leaveAt?: number; lingering?: boolean;
  pos: { x: number; y: number } | null; chat: ReturnType<typeof CHAT.limiter>; heard?: Heard[] }   // heard: MP-08d, the overhead lines this character's page was shown

/* what a character visibly wears (item ids and their look-relevant fields), for others to draw it */
const wornOf = (ch: any) => { const o: Record<string, any> = {}; for (const i of ch.items || []) if (i.container === 'equip' && i.slot) o[i.slot] = Object.assign({}, i.props, { id: i.itemDef }); return o; };
/* SF-QA-021: the per-tick queue is bounded by bytes, not by a message count. It is emptied every tick (50 ms), so it only ever
   holds one tick's worth; a crowd's first view (paced by the world, ENTER_PER_TICK) or a burst of fights is many small messages,
   never a slow consumer. A client that really cannot keep up is caught by the socket's own buffer (MAX_BUFFERED) in write(). */
/* PL-04-08: item and position writes running side by side (the pool has 10 connections: two stay for logins, reads and the
   world's own saves); the realm's key in the save queue */
export const SAVE_LANES = 8, REALM_KEY = 'realm:';
/* anticheat audit 2026-12-18 (PL-05 O-05): a resync rebuilds several realm-wide lists, so one connection gets at most one every
   RESYNC_GAP_MS; one asked for sooner is answered once when the gap is over (a client that really lost its place still gets it) */
export const RESYNC_GAP_MS = 2000;
/* O-07: what the living hear of a ghost (the same moans as offline, src/game.js ghostSpeech) */
export const GHOST_MOANS = ['OOooOOoo', 'oOOoooO', 'OOoo… oOOo'];
const BUCKET = 40, REFILL_PER_S = 20, MAX_OUTBOX_BYTES = 1 << 20, MAX_BUFFERED = 1 << 20, SESSION_CHECK_MS = 30_000, SAVE_MS = 30_000, GROUND_OP_MS = 100;
const DROPPED_MS = 8000;   // a page in the world sends a ping every 5 s: a connection quieter than this has likely lost its network (cameBack)
const HELLO_TIME_MS = 2000;   // a page says hello as soon as its connection opens: one silent this long gives way to a player coming back (admit)
/* SF-QA-021 (tick cost): a 'state' is written as text by hand so that its move rows, which the world shares between every viewer
   of a body that moved (World.moveRow), are turned into text once a tick instead of once per viewer. The result is exactly
   P.encode's text (tests/server/unit/crowd.test.ts). Rows are not changed after they are made, so the cache is safe. */
const rowText = new WeakMap<object, string>();
/* the texts the interest scan made with these very rows (World, MOVES_TEXT), or null */
const scanTexts = (moves: unknown): string[] | null => moves === MOVES_TEXT.moves && MOVES_TEXT.text !== null && MOVES_TEXT.text.length === (moves as unknown[]).length ? MOVES_TEXT.text : null;
/* a text message's frame head as ws writes it (RFC 6455: final, text, unmasked), one character a byte; n: the text's bytes */
export function frameHead(n: number): string {
  if (n < 126) return String.fromCharCode(0x81, n);
  if (n < 65536) return String.fromCharCode(0x81, 126, n >> 8, n & 255);
  return String.fromCharCode(0x81, 127, 0, 0, 0, 0, Math.floor(n / 16777216) & 255, (n >> 16) & 255, (n >> 8) & 255, n & 255);
}
/* which bodies have a row in moves: marked by nid in an array kept from call to call (tick cost, 2026-12-23: a set made for every held
   state was most of the merging). The answer is good until the next call. A nid too large for the array (or not one) is kept in a set */
const MARK_MAX = 1 << 21; let markAt = new Int32Array(4096), markGen = 0;
function marks(moves: number[][]): (nid: number) => boolean {
  if (++markGen >= 0x7fffffff) { markAt.fill(0); markGen = 1; }
  let far: Set<number> | null = null;
  for (let i = 0; i < moves.length; i++) {
    const n = moves[i][0]; if (!(n >= 0 && n < MARK_MAX)) { (far || (far = new Set())).add(n); continue; }
    if (n >= markAt.length) { const a = new Int32Array(Math.min(MARK_MAX, Math.max(n + 1, markAt.length * 2))); a.set(markAt); markAt = a; }
    markAt[n] = markGen;
  }
  const at = markAt, gen = markGen; return n => at[n] === gen || (far !== null && far.has(n));
}
/* texts: the rows of moves as text, one each, when the caller has them (a state held back: Gateway.send) */
export function encodeState(payload: { moves?: unknown[] } & Record<string, unknown>, opts: { id?: string; seq?: number }, texts: string[] | null = scanTexts(payload.moves)): string {
  const { moves, ...rest } = payload; if (!Array.isArray(moves)) return P.encode('state', payload, opts);
  let rows = '';
  if (texts !== null && texts.length === moves.length) rows = texts.join(',');
  else for (let i = 0; i < moves.length; i++) { const r = moves[i] as object; let t = rowText.get(r); if (t === undefined) { t = JSON.stringify(r); rowText.set(r, t); } rows += (i ? ',' : '') + t; }
  const head = JSON.stringify(rest);   // moves goes last, where the world puts it: { tick, you, moves }
  let text = '{"v":' + P.PROTOCOL_VERSION + ',"type":"state","p":' + head.slice(0, -1) + (head.length > 2 ? ',' : '') + '"moves":[' + rows + ']}';
  if (opts.id !== undefined) text += ',"id":' + JSON.stringify(opts.id); if (opts.seq !== undefined) text += ',"seq":' + opts.seq;
  return text + '}';
}
/* MP-02-03: value commands waiting behind an unconfirmed one (per character); request ids remembered per character, and for
   how long; how soon a failed item write is tried again (doubling up to the cap) */
export const HOUSE_PASS = { everyMs: 3_600_000, firstMs: 60_000 };   // MP-08h-05: the houses' upkeep pass, hourly (design 7.1)
export const VALUE = { maxWaiting: 8, rememberIds: 64, rememberMs: 10 * 60_000, retryMs: 1000, retryMaxMs: 15_000, tellMs: 30_000, behindMs: 120_000,   // behindMs (PL-05-06): a character unsaved this long is told to the realm watch
  retryKeyMin: 16 };   // a request id this long (a UUID, a random token) is a retry key, remembered across reconnects; shorter ids are per-connection labels
const SAVING = 'The server is still saving your last change. Try again in a moment.';
/* tick cost at 200 players (2026-12-19): nearly all of the send is the kernel's one socket write per connection per tick (CPU profile:
   writev ~88 %, ws framing and encoding a few %), so only fewer writes make it cheaper. With busyAt or more connections open, a
   connection whose queue holds nothing but 'state' (bodies moving, its own place) is written every second tick, half of them on even
   ticks and half on odd (by connection id), its two states going out as one (Gateway.send: the newer self and tick, the newer row of
   every body that moved in either; staging 2026-12-19 showed two states in one write saved nothing, the bytes are the cost); anything
   else queued (a hit, a word, an enter or leave, a reply) is written that same tick with the states before it, and messages sent at
   once (replies, welcome, kicks) go at once as before. Seq stays one per message sent, in order; a body's last place is never lost,
   at most one tick late; the client places moves by their server tick (src/online.js owStamp), so movement drawn 120 ms behind
   stays smooth. Below busyAt every connection is written every tick, as before. 2026-12-23: the world asks first (World.pace) and
   gathers both ticks' moves at once in the second, so a state is rarely held here any more. */
export const SEND_PACE = { busyAt: 100 };
type Outcome = 'queued' | 'pending' | 'saved' | 'unsaved';
interface Link { a: Actor; b: Actor; refused?: boolean }   // refused: MP-08h-06, the database refused a house in it and the world put the trade back   // MP-06-02: the two traders of a completed trade, until it is in the database
interface ValueState { busy: boolean; waiting: Array<() => void>; failed: boolean; awaiting: { id?: string; what: string }[]; seen: Map<string, { o: Outcome; what: string; at: number }> }
const NOTICE = 'Walking, creatures, combat, items, banks and shops are server-authoritative: the server decides where everyone is, what the wildlife does, every blow, every item and every coin, and trades between players.';

export class Gateway implements PageWorld, GuideWorld {
  private conns = new Set<Conn>();
  private presence = new Map<string, Entry>();
  private nextId = 1;
  private paceHeld = 0;   // SEND_PACE: connection writes put off to the next tick
  private paceMerged = 0;   // SEND_PACE: states that took the place of the one held back
  private heartbeat: NodeJS.Timeout | null = null;
  private sessionCheck: NodeJS.Timeout | null = null;
  private saver: NodeJS.Timeout | null = null;
  private stopping = false;
  private living: Living | null = null;
  private ledger: Ledger | null = null;
  watch: SuspicionWatch | null = null;   // PL-03-06: action floods and accounts per address
  steps: Steps | null = null;            // where newcomers stop (ops/steps.ts)
  guests: Guests | null = null;
  alerts: PlayerAlerts | null = null;    // a Discord ping when somebody starts playing (ops/player-alerts.ts)
  private fenced = false;
  readonly line: WaitLine;   // who waits for a place in a full realm
  counters = { saveJoined: 0, opened: 0, closed: 0, rejectedUpgrades: 0, takeovers: 0, reconnects: 0, lingered: 0, refused: 0, fencedWrites: 0, releaseRefused: 0,
    refusedFull: 0, refusedAccount: 0, refusedIp: 0, helloTimeouts: 0, gaveWay: 0,
    valueCmds: 0, valueUndone: 0, undoFailed: 0, valueSaved: 0, valueUnsaved: 0, valueLate: 0, valueReplayed: 0, valueRefusedSaving: 0, itemWriteFailures: 0, ackMsTotal: 0, ackMsMax: 0,
    helpPages: 0, helpStuck: 0, guideCalls: 0, guideSteps: 0, resyncPaced: 0 };   // UOR-9c: calls for a guide, guides' steps to a Greenhand   // MP-08d: help pages filed, self-help journeys taken

  constructor(private cfg: Config, private sessions: Sessions, private chars: Characters, private world: World, private log: any, readonly release: Release) {
    world.charterBlocked = id => this.links.has(id);   // MP-08c: a pair write (trade, theft) cannot carry the guilds row
    world.onFlush(() => this.flush());
    this.line = new WaitLine(cfg.queue.max, cfg.queue.holdMs);
    this.saves = new SaveQueue(SAVE_LANES, j => world.metrics.saveJob(j));
    world.metrics.gauge('realtime', () => this.metricsGauge());
    world.setPace({ on: () => this.conns.size >= SEND_PACE.busyAt, holds: a => { const e = this.presence.get(a.characterId), c = e && e.conn; return !!c && !c.urgent && (c.id & 1) === (world.tick & 1); }, held: () => { this.paceHeld++; } });   // the states flush() would hold are not gathered at all
    world.setSink((a: Actor, type: string, payload: object) => { const e = this.presence.get(a.characterId); if (e && e.conn) this.send(e.conn, type, payload); });
    world.onInventory = (a: Actor, ground?: boolean) => { const p = this.saveItems(a, !!ground); if (this.cur && this.cur.id === a.characterId) this.cur.writes.push(p); };
    world.onGroundSink = g => this.log.info({ realm: g.realmId, remains: g.id, kind: g.kind, items: g.items, gold: g.gold, itemDefs: g.itemDefs }, 'ground decay: items left the world');
    world.onUndoFailed = (id: string, e: Error) => { this.undone(id, e); };   // MP-05-04: a stroke is a command run by the world tick
    world.valueTask = (id, what, run) => this.taskValue(id, what, run);   // CRAFT-19a: a crafting attempt is confirmed after commit
    world.onPair = (a: Actor, b: Actor, what: 'trade' | 'steal') => this.tradeDone(a, b, what);   // MP-05-08b: a theft between characters is written the same way   // MP-06-02: a completed trade, both characters as one write
    world.pairBlock = (a: Actor, b: Actor) => this.pairBlocked(a, b);
    world.houseAwayCheck = id => {   // MP-08h-06 (review H1): a house offered in a trade: the receiver's houses in other realms read again
      const a = world.actors.get(id), store = this.houseStore; if (!a || !store) return;
      store.elsewhere(a.accountId, a.realmId).then(n => { if (world.actors.get(id) === a) world.setHouseAway(id, n); }, e => this.log.warn({ err: (e as Error).message, character: id }, 'reading the account\'s houses failed'));
    };
    /* PL-05-02: a murder reported after the killer left the world: one count on its row, in the save queue behind its own writes
       (a hello waits for them), so the next time it comes in it carries the count */
    world.offlineCount = (id, realmId) => {
      const fence = this.fenceOf(realmId); if (fence === false) { this.log.error({ character: id, realm: realmId }, 'murder count not saved: this process does not own the realm'); return; }
      void this.queue([id], () => this.chars.addLawCount(id, realmId, fence), e => this.log.error({ err: e.message, character: id }, 'saving a reported murder count failed'), () => {});
    };
    world.charBusy = id => this.links.has(id);   // MP-08h-05 (review L1): the upkeep pass leaves an owner with an unsaved trade for the next hour
    world.onTrade = t => this.log.info({ character: t.characterId, op: t.op, keeper: t.keeper, itemDef: t.itemDef, qty: t.qty, gold: t.gold }, 'counter');
  }
  /* Realm fencing (MP-02-01). With a living world every realm this process serves was claimed at boot and every write carries
     its epoch. fenceOf: the fence for a realm's writes; null when no living world runs (nothing is claimed: the alpha lobby and
     the tests without creatures); false when this process does not own the realm (fenced, or a realm it did not boot), and
     then nothing of that realm is written. */
  attachLiving(living: Living) {
    this.living = living; living.whenFenced(why => this.onFenced(why));
    this.world.setTransitTracking(true);   // MP-02-03: what a character drops is the ground's only once the character's write commits
  }
  /* MP-02-04: the economy journal (the app attaches it with the living world) */
  attachLedger(ledger: Ledger) { this.ledger = ledger; }
  private pages: HelpPages | null = null;
  attachHelp(pages: HelpPages) { this.pages = pages; }   // MP-08d
  /* UOR-9c: Greenhand guides. The book says who is a guide (read at the hello) and keeps the steps' audit rows; the desk holds the
     live calls. A timer ends calls and ways back past their time. */
  private guides: GuideBook | null = null;
  readonly guideDesk = new GuideDesk();
  private guideTimer: NodeJS.Timeout | null = null;
  attachGuides(book: GuideBook) {
    this.guides = book;
    if (!this.guideTimer) { this.guideTimer = setInterval(() => { try { this.guideExpire(); } catch (err) { this.log.error({ err: (err as Error).message }, 'guide desk expiry failed'); } }, 5000); this.guideTimer.unref?.(); }
  }
  private fenceOf(realmId: string): Fence | null | false { return this.living ? (this.living.fenceFor(realmId) || false) : null; }
  private refusedWrite(e: Error, realmId: string) {
    if (!isFenced(e)) return false;
    this.counters.fencedWrites++;
    if (this.living) this.living.fence(realmId, 'a character write was refused'); else this.onFenced();
    return true;
  }
  /* this process was replaced: stop serving and saving at once; it never tries to take the realm back */
  private onFenced(why?: string) {
    if (this.fenced) return;
    this.fenced = true;
    if (this.saver) clearInterval(this.saver); this.saver = null; this.stopHousePass();
    if (this.retryTimer) { clearTimeout(this.retryTimer); this.retryTimer = null; }
    this.unsaved.clear(); this.failingSince.clear();
    this.log.fatal({ connections: this.conns.size, present: this.presence.size }, why || 'realm taken over by another server process: closing every connection and saving nothing more');
    for (const c of [...this.conns]) this.refuseFenced(c);
  }
  private refuseFenced(c: Conn, reqId?: string) {
    this.error(c, 'try_later', 'The server is moving. Reconnect in a moment.', reqId);
    this.close(c, P.CLOSE.TRY_LATER, 'server moving', true);
  }

  /* Saving (Server Items v1, SF-QA-018). Every write of character state — items and positions alike — is taken from the live
     actor when it is queued and runs in one queue, in the order the changes happened: an item handed from one character to
     another (a body looted by its owner, a pile picked up) is always written to its latest holder last, and an older capture of
     a character can never land after a newer one. Per character the gateway remembers its latest queued write (pending), so a
     hello for a character that is not in the world waits for that character's own writes (and only when it has some) before it
     reads the database. A write that fails is retried: on the live actor through its dirty flags, and for a character that has
     already left the world through `unsaved`, which the periodic save, the next hello and shutdown retry. */
  /* PL-04-08: the queue is ordered per key (savequeue.ts): a job waits only for the jobs queued before it on the same
     character or the same realm's rows, so unrelated characters save side by side (SAVE_LANES at once). Every rule above
     holds per key, which is where it matters: a character's writes in order, and anything that passes between characters
     (the ground, a trade, a vendor, a house) goes through the realm's key, in the order it happened. */
  private saves: SaveQueue;
  /* every save queued until now has ended (the tests' and shutdown's "settle"); never rejects */
  get itemQueue(): Promise<void> { return this.saves.idle(); }
  private pending = new Map<string, Set<Promise<void>>>();
  private unsaved = new Map<string, { a: Actor; items: boolean; pos: boolean }>();
  private removals = new Map<string, number>();
  private queue(ids: string[], job: (held: ReadonlySet<string>) => Promise<unknown>, failed: (e: Error) => void, done: () => void) {
    /* done and failed run before the job lets go of its keys, as they ran before the next job in the one-line queue */
    const p = this.saves.run(ids, job, (ok, v) => {
      try { if (ok) done(); else failed(v as Error); } catch (e) { this.log.error({ err: (e as Error).message }, 'after a save: a listener failed'); }
    }).then(() => undefined, () => undefined);
    for (const id of ids) {
      if (id.startsWith(REALM_KEY)) continue;
      let s = this.pending.get(id); if (!s) this.pending.set(id, s = new Set()); s.add(p);
      void p.then(() => { const t = this.pending.get(id); if (t) { t.delete(p); if (!t.size) this.pending.delete(id); } });
    }
    return p;
  }
  /* MP-02-02: the world's own saves (Living's opts.queue) wait in the same queue as a barrier: each waits for every save
     queued before it and every later one waits for it, so the ground and the characters' items are always written in the
     order things happened. A job that fails never stops the queue. Not refused while stopping: the last world save runs
     after the gateway's own shutdown. */
  enqueue(job: () => Promise<void>): Promise<void> {
    return this.saves.barrier(job).then(() => undefined, e => { this.log.error({ err: (e as Error).message }, 'a queued world save failed'); });
  }
  /* the keys an item write of this character needs at this instant: its own, its trade partner's while a trade is owed, and the
     realm's when it carries any of the realm's rows (decided again at its turn: Requeue when it needs more than it holds) */
  private itemKeys(a: Actor): string[] {
    const id = a.characterId, link = this.links.get(id);
    if (link) { const b = link.a.characterId === id ? link.b : link.a; return [id, b.characterId, REALM_KEY + a.realmId]; }
    const w = this.world;
    const realm = (this.groundDue.get(id) ?? 0) > 0 || this.groundRetry.has(id) || w.hasTransit(id) || w.guildDue(id) || w.bannerDue(id) || w.heraldDue(id) || w.vendorDue(id)
      || w.contractDue(id) || w.claims.due(id) || w.houseDebtDue(id) || w.houseWrites(id).length > 0 || w.houseItemsDue(id) || w.houseDeletes(id).length > 0;
    return realm ? [id, REALM_KEY + a.realmId] : [id];
  }
  /* PL-04-08: an item write queued and not yet started, per character: a later ask joins it (it snapshots at its turn anyway) */
  private itemWaiting = new Map<string, { a: Actor; p: Promise<boolean> }>();
  /* characters whose last save with the ground failed: their next save takes the ground with it again. While any is waiting,
     the realm's world save keeps the last committed ground (Living.holdGround), so the ground never runs ahead of a
     character whose items did not move with it. */
  private groundRetry = new Set<string>();
  private mutes = new Map<string, { until: number; text: string }>();   // PL-11-01: account → the mute in force (read at each join, set by gm/sanctions.ts)
  private shipOps = new Map<string, number>();   // UOR-6: one ship command per character every SHIPS.opPaceMs
  private groundOps = new Map<string, number>();
  private houseOps = new Map<string, number>();
  private contractOps = new Map<string, number>();   // SBX-4: one contract command per character every 400 ms
  private vendorOps = new Map<string, number>();   // UOR-4a: one vendor command per character every HS.OP_PACE_MS   // MP-08h-02: one house command per character every HS.OP_PACE_MS
  /* MP-08h-02: the houses table (the app attaches it with the living world) */
  private houseStore: HouseStore | null = null;
  attachHouses(store: HouseStore) { this.houseStore = store; }
  /* ---------- MP-08h-05: the houses' hourly upkeep pass and the writes of the realm's own it makes (World.housePass) ----------
     Every HOUSE_PASS.everyMs (and once HOUSE_PASS.firstMs after the houses are attached): per realm, the absent owners' bank gold is
     read (one query), the pass runs, and then, in the one save queue:
       · a house it changed (a purse payment, an unpaid week, a visit, a debt) is written on its own: its row at its revision with the
         purse's journal rows, under the realm's epoch (houseRealmWrite). A character write that carries the house first takes those
         rows instead (saveItems), so a row's gold and its journal always land together;
       · a house that fell is written once its piles are snapshotted with the ground by the fall's own writer key: the ground row,
         the delete of the house (its items go with it, on delete cascade) and the journal rows, in one transaction
         (houseFallWrite). Until it commits the piles are in transit (nobody takes from them, no other write carries them); if it
         fails it is tried again at the next pass, and a restart before it simply finds the house standing again. */
  private houseTimer: NodeJS.Timeout | null = null; private houseFirst: NodeJS.Timeout | null = null;
  private houseFalls = new Map<string, HouseFall & { queued?: boolean }>();
  private housePassing: Promise<void> | null = null;
  startHousePass(everyMs = HOUSE_PASS.everyMs, firstMs = HOUSE_PASS.firstMs) {
    this.stopHousePass();
    this.houseFirst = setTimeout(() => void this.housePassNow(), firstMs); this.houseFirst.unref?.();
    this.houseTimer = setInterval(() => void this.housePassNow(), everyMs); this.houseTimer.unref?.();
  }
  stopHousePass() { if (this.houseTimer) clearInterval(this.houseTimer); if (this.houseFirst) clearTimeout(this.houseFirst); this.houseTimer = null; this.houseFirst = null; }
  housePassNow(): Promise<void> {
    if (!this.housePassing) this.housePassing = this.housePassRun().catch(e => this.log.error({ err: (e as Error).message }, 'the house upkeep pass failed; it runs again at the next hour')).finally(() => { this.housePassing = null; });
    return this.housePassing;
  }
  private async housePassRun() {
    const store = this.houseStore; if (!store || !this.living || this.fenced || this.stopping) return;
    const jobs: Promise<unknown>[] = [];
    for (const realmId of [...this.living.realms.keys()]) {
      if (this.fenceOf(realmId) === false) continue;
      const want = this.world.houseBanksWanted(realmId); let banks = new Map<string, number>();
      if (want.length) try { banks = await store.bankGold(want); } catch (e) { this.log.warn({ err: (e as Error).message, realm: realmId, owners: want.length }, 'reading absent house owners\' banks failed; their houses wait for the next pass'); }
      let r: ReturnType<World['housePass']> = { write: [], fell: [] };
      this.world.guard('housePass', () => { r = this.world.housePass(realmId, banks); });
      for (const h of r.write) jobs.push(this.houseRealmWrite(realmId, h.id));
      for (const f of r.fell) { this.houseFalls.set(f.id, f); this.log.info({ realm: realmId, house: f.id, why: f.why, piles: f.piles.length }, 'a house fell'); }
    }
    for (const f of this.houseFalls.values()) jobs.push(this.houseFallWrite(f));
    await Promise.all(jobs);
  }
  /* one house's row (and its purse's journal rows) on its own, under the realm's epoch, as it is when this write's turn comes */
  private houseRealmWrite(realmId: string, id: string): Promise<unknown> {
    const store = this.houseStore!, key = 'house:' + id; let snap: ReturnType<World['houseRealmSnap']> = null, journal: JournalRow[] = [];
    const mine = () => snap ? [{ id, realmId, rev: snap.h.rev, up: snap.up }] : [];
    return this.queue([REALM_KEY + realmId], async () => {
      const fence = this.fenceOf(realmId); if (!fence) throw new Error('a house write needs the realm\'s epoch');
      snap = this.world.houseRealmSnap(realmId, id); if (!snap) return;   // it fell (its fall write takes the rows) or waits on its placer
      journal = this.ledger ? this.ledger.takeSys(realmId, key) : [];
      const h = snap.h; await store.realmTx(fence, journal, c => store.updateIn(c, h));
    }, e => {
      if (this.ledger) this.ledger.putBackSys(realmId, key, journal); journal = []; this.world.houseRealmWritten(mine(), false);
      if (!this.refusedWrite(e, realmId)) this.log.error({ err: e.message, realm: realmId, house: id }, 'writing a house\'s upkeep failed; it is written again at the next pass');
    }, () => { if (this.ledger) this.ledger.written(journal.length); journal = []; this.world.houseRealmWritten(mine(), true); });
  }
  /* a fallen house: the ground with its ruin piles (snapshotted by the fall's writer key), the house row deleted, the journal rows */
  private houseFallWrite(f: HouseFall & { queued?: boolean }): Promise<unknown> {
    if (f.queued) return Promise.resolve(); f.queued = true;
    const store = this.houseStore!; let g: ReturnType<Living['capture']> = null, journal: JournalRow[] = []; const ctx: SnapCtx = { writer: f.key };
    return this.queue([REALM_KEY + f.realmId], async () => {
      const fence = this.fenceOf(f.realmId); if (!fence || !this.living) throw new Error('a fallen house needs a write under the realm\'s epoch');
      g = this.living.capture(f.realmId, ['ground', 'housedebts'], ctx); if (!g) throw new Error('the ground could not be captured: the fall is written at the next pass');
      g.snap!(); journal = this.ledger ? this.ledger.takeSys(f.realmId, f.key) : [];
      const gw = g; await store.realmTx(fence, journal, async c => { await gw.write(c); await store.fallIn(c, f.id, f.realmId); });
    }, e => {
      f.queued = false; if (g) g.failed(); if (this.ledger) this.ledger.putBackSys(f.realmId, f.key, journal); journal = [];
      if (!this.refusedWrite(e, f.realmId)) this.log.error({ err: e.message, realm: f.realmId, house: f.id }, 'writing a fallen house failed; it is tried again at the next pass');
    }, () => {
      if (g) g.done(); if (this.ledger) this.ledger.written(journal.length); journal = [];
      this.world.houseFallWritten(f, ctx.mark ?? 0); this.houseFalls.delete(f.id);
    });
  }
  /* what the realm's NPCs took from bodies and dropped at their deaths (world/npchold.ts), all of it in one transaction with the
     ground as it is now. A failed write leaves the moves waiting and is tried again (retryUnsaved). When the database cannot say
     whether it committed, no other write carries the ground until it can (NPC_UNSURE): it would put back what may have moved. */
  private custody: NpcCustody | null = null;
  private npcUnsure = new Map<string, { moves: Pending[]; g: WorldRows }>();
  attachCustody(custody: NpcCustody) { this.custody = custody; this.world.npcs.on = custody.enabled; this.world.npcs.due = r => { void this.npcWrite(r); }; this.world.onNpcRefused = (msg, extra) => this.log.error(extra, msg); }
  private npcWrite(realmId: string): Promise<unknown> {
    if (!this.custody || this.fenced) return Promise.resolve();
    const custody = this.custody, H = this.world.npcs, asked = (m: readonly Pending[]) => m.map(p => p.move);
    let g: WorldRows | null = null, moves: Pending[] = [], got: Receipt[] = [];
    return this.queue([REALM_KEY + realmId], async () => {
      const fence = this.fenceOf(realmId); if (!fence || !this.living) throw new Error('an NPC\'s items need a write under the realm\'s epoch');
      const open = this.npcUnsure.get(realmId);
      if (open) {
        const r = await custody.outcome(fence, asked(open.moves));
        this.npcUnsure.delete(realmId); this.living.holdGround(realmId, NPC_UNSURE, false);
        if (r) { open.g.done(); H.answered(realmId, open.moves, r); } else open.g.failed();
      }
      moves = H.waiting(realmId).slice(); if (!moves.length) return;
      const now = this.living.capture(realmId, ['core', 'ground'], {}); if (!now) throw new Error('the ground could not be captured: the NPC\'s items wait');
      now.snap!(); g = now;
      try { got = await custody.move(fence, asked(moves), c => now.write(c)); }
      catch (e) {
        if (isFenced(e)) throw e;
        const r = await custody.outcome(fence, asked(moves)).catch(() => undefined);
        if (r) { got = r; return; }   // it had committed: only the answer was lost
        if (r === undefined) { this.npcUnsure.set(realmId, { moves, g: now }); this.living.holdGround(realmId, NPC_UNSURE, true); g = null; }
        throw e;
      }
    }, e => {
      if (g) g.failed(); if (this.refusedWrite(e, realmId)) return;
      this.itemWriteFailed(); this.log.error({ err: e.message, realm: realmId, moves: moves.length }, 'writing what an NPC took or dropped failed; it is tried again');
    }, () => { if (g) { g.done(); H.answered(realmId, moves, got); } });
  }
  private retryGround(a: Actor, on: boolean) {
    if (on) this.groundRetry.add(a.characterId); else this.groundRetry.delete(a.characterId);
    if (this.living) this.living.holdGround(a.realmId, a.characterId, on);
  }
  private gone(a: Actor) { return this.world.actors.get(a.characterId) !== a; }
  /* PL-05-06: since when each character's items, or its position, have been failing to save (gone once a write of it commits) */
  private failingSince = new Map<string, number>();
  private failing(id: string, what: 'items' | 'pos', bad: boolean) { const k = what + ' ' + id; if (!bad) this.failingSince.delete(k); else if (!this.failingSince.has(k)) this.failingSince.set(k, Date.now()); }
  private mark(a: Actor, what: 'items' | 'pos', bad: boolean) {
    let u = this.unsaved.get(a.characterId);
    if (bad) { if (!u || u.a !== a) this.unsaved.set(a.characterId, u = { a, items: false, pos: false }); u[what] = true; return; }
    if (u && u.a === a) { u[what] = false; if (!u.items && !u.pos) this.unsaved.delete(a.characterId); }
  }
  /* the progress written with the items (SF-QA-023: a lesson's gold and skill, a death's pack and ghost, in one transaction) */
  private progressOf(a: Actor) { const b = a.ch.base || a.ch; return { hp: Math.ceil(a.hp), mana: Math.round(a.mana), ghost: a.ghost, skills: a.ch.skills, str: b.str, dex: b.dex, int: b.int, ...(a.ch.quests ? { quests: a.ch.quests } : {}), ...(a.ch.wo ? { wo: a.ch.wo } : {}), ...(a.ch.deeds ? { deeds: a.ch.deeds } : {}), law: this.world.lawRow(a), pets: this.world.savedPets(a) }; }   // UOR-5a: the pet rows with the items (a stable's fee and the pet it moved are one write)   // MP-07-01: the law row too (a looter's crime with the take, a count as soon as it is reported)   // MP-05-10: the quest state with the items   // MP-05-06b: the natural stats (a boon or hex is not saved)
  /* ground (MP-02-02, rule 7): something passed between this character and the ground (a drop, a take, a death). The realm's
     ground row (and the id counter it draws on) as it is this instant is written in the same transaction as the items: both
     or neither, so nothing is duplicated or lost. */
  private saveItems(a: Actor, ground = false): Promise<boolean> {
    if (!a.ch || this.stopping || this.fenced) return Promise.resolve(false);
    if (this.fenceOf(a.realmId) === false) { this.log.error({ character: a.characterId, realm: a.realmId }, 'items not saved: this process does not own the realm'); return Promise.resolve(false); }
    const id = a.characterId;
    /* MP-02-03: a change between the character and the ground (drop, take, death) is remembered by a number until a write
       that carries the ground and was snapshotted after it commits; every write of the character until then carries it */
    if (ground) this.groundDue.set(id, ++this.groundSeq);
    /* PL-04-08: a write of this character already queued and not started yet takes this change too (everything about it is
       snapshotted at its turn), so a busy character never piles up repeats in the queue */
    const waiting = this.itemWaiting.get(id); if (waiting && waiting.a === a) { this.counters.saveJoined++; return waiting.p; }
    this.itemJobs.set(id, (this.itemJobs.get(id) || 0) + 1);
    const left = () => { const n = (this.itemJobs.get(id) || 1) - 1; if (n > 0) this.itemJobs.set(id, n); else this.itemJobs.delete(id); };
    let ok = false, g: ReturnType<Living['capture']> = null; const ctx: SnapCtx = { writer: id }; let due = 0, due2 = 0, stamp = 0, journal: JournalEntry[] = [];
    /* MP-02-03: everything about the write (whether it carries the ground, the character's items, the ground itself) is decided
       and snapshotted together when its turn in the queue comes, not when it was asked for, so it is one instant of the world
       and a write queued earlier (this character's or anyone's) has committed or failed by then */
    let link: Link | null = null, b: Actor | null = null, journalB: JournalEntry[] = [], withGuild = false, withBanner = false, withVendors = false, withContracts = false, withDebts = false, withHerald = false, withClaims = false;
    let hgone: { id: string; realmId: string; owner: string }[] = []; let houses: { h: House; insert: boolean }[] = [], hitems: HouseItemWrite[] = [], hjournal: { realm: string; key: string; rows: JournalRow[] }[] = [];   // MP-08h-04: hitems, the house items this write carries   // MP-08h-02: the houses this write carries (copies; the live ones are marked written on commit); MP-08h-03: a new one is inserted, a changed one updated
    const p = this.queue(this.itemKeys(a), held => {
      if (this.itemWaiting.get(id)?.p === p) this.itemWaiting.delete(id);
      const need = this.itemKeys(a); if (!need.every(k => held.has(k))) throw new Requeue(need);   // PL-04-08: it carries more than it was queued for
      const fence = this.fenceOf(a.realmId);
      if (fence === false) throw new Error('this process does not own the realm');
      /* MP-06-02: a completed trade not yet in the database: this write carries both traders (decided when its turn comes, like
         everything else about it), so no write of one of them can land without the other side of the trade */
      link = this.links.get(id) ?? null; b = link ? (link.a.characterId === id ? link.b : link.a) : null;
      if (link && b) return this.pairJob(a, b, link, fence, ctx, j => { journal = j.a; journalB = j.b; houses = j.houses; hjournal = j.hjournal; }, (st, d, gg, d2) => { stamp = st; due = d; g = gg; due2 = d2; });   // MP-08h-06: a house sold through the trade goes with it
      stamp = ++this.jobSeq; due = this.groundDue.get(id) ?? 0;
      const withGround = (due > 0 || this.groundRetry.has(id) || this.world.hasTransit(id)) && !!fence && !!this.living;
      withGuild = !!fence && !!this.living && this.world.guildDue(id);   // MP-08c: a founding's gold and its guild row, together
      withBanner = !!fence && !!this.living && this.world.bannerDue(id);   // BW-08: a sworn piece and the war marks it cost, together
      withHerald = !!fence && !!this.living && this.world.heraldDue(id);   // QA-018: a hired crier's advert and the fee it cost, together
      withVendors = this.world.vendorDue(id);   // UOR-4a: what passed between this character and a vendor, with the vendors row
      if (withVendors && (!fence || !this.living)) throw new Error('a vendor needs a write under the realm epoch: the items are not saved until it can be');
      withContracts = this.world.contractDue(id);   // SBX-4: what passed between this character and a board's escrow, with the contracts row
      if (withContracts && (!fence || !this.living)) throw new Error('a contract needs a write under the realm epoch: the items are not saved until it can be');
      withDebts = !!fence && !!this.living && this.world.houseDebtDue(id);   // MP-08h-05: a fallen house's debt leaves the row with the bank gold it took
      withClaims = !!fence && !!this.living && this.world.claims.due(id);   // PL-05-06: a one-time reward and the row that says it was claimed, together
      if (withClaims || withGround || withGuild || withBanner || withVendors || withContracts || withDebts || withHerald) {   // fail closed: the items never move in the database without the ground they came from or went to
        g = this.living!.capture(a.realmId, (withGround ? ['core', 'ground'] : []).concat(withGuild ? ['guilds'] : [], withBanner ? ['banner'] : [], withVendors ? ['vendors'] : [], withContracts ? ['contracts'] : [], withDebts ? ['housedebts'] : [], withHerald ? ['herald'] : [], withClaims ? ['escorts', 'fixtures', 'warband'] : []), ctx);
        if (!g) throw new Error('the ground could not be captured (the realm is not served here): the items are not saved until it can be');
      }
      const rows = rowsOf(a.ch), progress = JSON.parse(JSON.stringify(this.progressOf(a)));
      if (g) g.snap!();
      if (this.ledger) journal = this.ledger.takeCharacter(id);   // MP-02-04: the rows of everything these items already reflect
      /* MP-08h-02: a house this character placed and the database does not hold yet goes into the same transaction as the items
         (the deed gone from them): both or neither. Snapshotted with the items, at this write's turn. Fail closed: a house waits
         for a write under the realm's epoch. */
      houses = this.houseStore ? this.world.houseWrites(id).map(h => ({ insert: !!h.pending, h: Object.assign({}, h, { lists: JSON.parse(JSON.stringify(h.lists)), flags: Object.assign({}, h.flags), up: Object.assign({}, h.up), pending: null }) })) : [];
      /* MP-08h-04: the house items this character moved into or out of a house (or changed) and the database does not hold yet, with
         the items they left or joined: both or neither. Taken at this write's turn, as the backpack is. */
      hitems = this.houseStore ? this.world.houseItemWrites(id) : [];
      hgone = this.houseStore ? this.world.houseDeletes(id).slice() : [];   // MP-08h-06: a demolished house's row goes with the deed's arrival
      /* MP-08h-05: the purse's journal rows of a house this write carries go with the row that already reflects them */
      hjournal = []; if (this.ledger) for (const x of houses) if (!x.insert) { const key = 'house:' + x.h.id, rows = this.ledger.takeSys(x.h.realmId, key); if (rows.length) hjournal.push({ realm: x.h.realmId, key, rows }); }
      if ((houses.length || hitems.length || hgone.length) && !fence) throw new Error('a house needs a write under the realm epoch: the items are not saved until it can be');
      const free = g && fence && (this.world.npcs.on || this.world.npcs.any(a.realmId)) ? this.world.takenSids(id) : [];   // off the ground: no NPC may hold it (custody.ts)
      const store = this.houseStore, list = houses, il = hitems, gl = hgone, also = g || list.length || il.length || gl.length ? async (c: Tx) => { if (g) await g.write(c); if (free.length) await assertFree(c, fence!, free); for (const x of list) await (x.insert ? store!.insertIn(c, x.h) : store!.updateIn(c, x.h)); if (il.length) await store!.itemsIn(c, il); for (const x of gl) await store!.demolishIn(c, x.id, x.realmId, x.owner); } : undefined;
      return this.chars.saveInventory(id, rows, progress, fence, also, hjournal.length ? journal.concat(...hjournal.map(x => x.rows)) : journal);
    },
      e => {
        left(); if (this.ledger) { this.ledger.putBackCharacter(id, journal); if (b) this.ledger.putBackCharacter(b.characterId, journalB); for (const x of hjournal) this.ledger.putBackSys(x.realm, x.key, x.rows); } journal = []; journalB = []; hjournal = [];
        const w = link && b && ctx.writer !== id ? b : a;   // MP-06-02: the ground went with whichever trader needed it
        if (withBanner) this.world.bannerWritten(id, false);   // still held: the retry carries the row again
        if (withVendors) this.world.vendorsFailed(id);   // UOR-4a: the vendors keep what the database holds as their base
        if (withClaims) this.world.claims.written(id, false);
        if (withContracts) this.world.contractsFailed(id);   // SBX-4: the records keep what the database holds as their base
        if (g) { g.failed(); this.retryGround(w, true); if (ctx.with && b) this.retryGround(w === a ? b : a, true); } if (this.refusedWrite(e, a.realmId)) return;
        if (isHouseTaken(e)) {   // MP-08h-02: the deed goes back and the items are written again at once, without the house: not a database failure
          if (link && b) (link as Link).refused = true;   // MP-08h-06: a house sold through the trade: the world puts the whole trade back
          this.world.houseRefused(e.houseId, a); this.log.warn({ character: id, house: e.houseId }, 'a house was refused: the account already owns one');
          if (!this.gone(a)) { void this.saveItems(a); return; }
        }
        for (const x of b ? [a, b] : [a]) { this.failing(x.characterId, 'items', true); if (this.gone(x)) this.mark(x, 'items', true); else x.invDirty = true; }
        this.itemWriteFailed(); this.log.error({ err: e.message, character: id, with: b ? b.characterId : undefined }, b ? 'saving a trade failed' : 'saving items failed');
      },
      () => {
        ok = true; left(); if (this.ledger) this.ledger.written(journal.length + journalB.length + hjournal.reduce((n, x) => n + x.rows.length, 0)); journal = []; journalB = []; hjournal = [];
        if (withGuild) this.world.guildSaved(id);
        if (withHerald) this.world.heraldSaved(id);   // QA-018: the advert is in the database with its fee   // MP-08c: the guild is in the database with its gold
        if (withBanner) this.world.bannerWritten(id, true);   // BW-08: the marks it carried are in the database with the piece
        if (withDebts) this.world.houseDebtWritten(id);   // MP-08h-05
        if (withVendors) this.world.vendorsSaved(id);   // UOR-4a: the vendors this write carried are clean (or carry on from what it wrote)
        if (withClaims) this.world.claims.written(id, true);
        if (withContracts) this.world.contractsSaved(id);   // SBX-4: the records this write carried are clean (or carry on from what it wrote)
        const w = link && b && ctx.writer !== id ? b : a, wid = w.characterId;
        if (g) { g.done(); this.retryGround(w, false); if (ctx.mark !== undefined) this.world.settledUpTo(wid, ctx.mark); if (this.groundDue.get(wid) === due) this.groundDue.delete(wid); }
        if (g && ctx.with && b) { const o = w === a ? b : a, oid = o.characterId; this.retryGround(o, false); if (ctx.mark !== undefined) this.world.settledUpTo(oid, ctx.mark); if (this.groundDue.get(oid) === due2) this.groundDue.delete(oid); }   // the other trader's ground went with it
        if (houses.length) { this.world.housesWritten(houses.map(x => ({ id: x.h.id, realmId: x.h.realmId, rev: x.h.rev }))); houses = []; }
        if (hitems.length) { this.world.houseItemsWritten(hitems); hitems = []; }
        if (hgone.length) { this.world.houseDeletesWritten(id, hgone); hgone = []; }   // MP-08h-06   // MP-08h-04: those rows are the database's now   // MP-08h-02 / -03: as they were when snapshotted
        this.mark(a, 'items', false); this.itemsCommitted(id, stamp);
        if (link && b) {
          this.mark(b, 'items', false); this.itemsCommitted(b.characterId, stamp);
          if (this.links.get(id) === link) this.links.delete(id); if (this.links.get(b.characterId) === link) this.links.delete(b.characterId);
          const other = w === a ? b : a;   // a trader whose ground still waits writes it now, on its own
          if ((this.groundDue.get(other.characterId) ?? 0) > 0 || this.world.hasTransit(other.characterId)) void this.saveItems(other);
        }
      }).then(() => ok);
    this.itemWaiting.set(id, { a, p });
    return p;
  }
  /* ---------- MP-06-02: a completed trade is written as one transaction ----------
     links: both traders of a completed trade whose write has not committed yet. While a link stands, any item write of either
     trader (queued before or after the trade: it is decided when its turn comes) writes both of them, with both journals,
     through Characters.saveTrade; the link goes when one such write commits. A failed one leaves both dirty (or unsaved, if
     gone), so the retry carries both again. Ground: a trade needs both traders settled (World.tradeCommit, pairBlocked) and
     their drops and takes are refused while linked; a death or a pack animal let go meanwhile can still owe the ground. That
     trader is the ground's writer in the pair write, and when both owe it the second goes with it (SnapCtx.with): the one
     ground row holds what both have in transit, as the one transaction holds both their items. */
  private links = new Map<string, Link>();
  private pairJob(a: Actor, b: Actor, link: Link, fence: Fence | null, ctx: SnapCtx, took: (j: { a: JournalEntry[]; b: JournalEntry[]; houses: { h: House; insert: boolean }[]; hjournal: { realm: string; key: string; rows: JournalRow[] }[] }) => void, set: (stamp: number, due: number, g: ReturnType<Living['capture']>, due2: number) => void) {
    if (a.realmId !== b.realmId) throw new Error('the two traders are in different realms');
    if (this.world.houseItemWrites(a.characterId).length || this.world.houseItemWrites(b.characterId).length) throw new Error('a pair write cannot carry house items: the trader\'s own write goes first');   // MP-08h-04 (review L3): never reached (pairBlocked, the link refusal), and fail closed if it ever is
    const st = ++this.jobSeq, needs = (x: Actor) => (this.groundDue.get(x.characterId) ?? 0) > 0 || this.groundRetry.has(x.characterId) || this.world.hasTransit(x.characterId);
    const w = needs(a) ? a : needs(b) ? b : null, w2 = w === a && needs(b) ? b : null; let g: ReturnType<Living['capture']> = null; let due = 0, due2 = 0;
    ctx.with = undefined;
    if (w && fence && this.living) {
      ctx.writer = w.characterId; due = this.groundDue.get(w.characterId) ?? 0;
      if (w2) { ctx.with = w2.characterId; due2 = this.groundDue.get(w2.characterId) ?? 0; }   // both owe the ground: one snapshot for both
      g = this.living.capture(a.realmId, ['core', 'ground'], ctx);
      if (!g) throw new Error('the ground could not be captured (the realm is not served here): the items are not saved until it can be');
    }
    const sides = [a, b].map(x => ({ id: x.characterId, rows: rowsOf(x.ch), progress: JSON.parse(JSON.stringify(this.progressOf(x))) }));
    if (g) g.snap!();
    const ja = this.ledger ? this.ledger.takeCharacter(a.characterId) : [], jb = this.ledger ? this.ledger.takeCharacter(b.characterId) : [];
    /* MP-08h-06: a house sold or given through this trade (its new owner's change, houseWrites) is updated in the same transaction:
       the owner moves with the gold and items that paid for it, both or neither. Fail closed without the realm's epoch. */
    const store = this.houseStore, seen = new Set<string>(), houses: { h: House; insert: boolean }[] = [];
    if (store) for (const x of [a, b]) for (const h of this.world.houseWrites(x.characterId)) {
      if (h.pending) throw new Error('a pair write cannot place a house: the placer\'s own write goes first');
      if (seen.has(h.id)) continue; seen.add(h.id);
      houses.push({ insert: false, h: Object.assign({}, h, { lists: JSON.parse(JSON.stringify(h.lists)), flags: Object.assign({}, h.flags), up: Object.assign({}, h.up), pending: null }) as House });
    }
    if (houses.length && !fence) throw new Error('a house needs a write under the realm epoch: the trade is not saved until it can be');
    const hjournal: { realm: string; key: string; rows: JournalRow[] }[] = [];
    if (this.ledger) for (const x of houses) { const key = 'house:' + x.h.id, rows = this.ledger.takeSys(x.h.realmId, key); if (rows.length) hjournal.push({ realm: x.h.realmId, key, rows }); }
    took({ a: ja, b: jb, houses, hjournal }); set(st, due, g, due2); void link;
    const gg = g as ReturnType<Living['capture']>;
    const also = gg || houses.length ? async (c: Tx) => { if (gg) await gg.write(c); for (const x of houses) await store!.updateIn(c, x.h); } : undefined;
    return this.chars.saveTrade(sides, fence, also, ja.concat(jb, ...hjournal.map(x => x.rows)));
  }
  /* the world completed a trade: link the two and write them; both hear 'saved' once it commits (or 'unsaved', then a late
     'saved' when the retry commits, as for any value command) */
  private tradeDone(a: Actor, b: Actor, what: 'trade' | 'steal' = 'trade') {
    const link: Link = { a, b }; this.links.set(a.characterId, link); this.links.set(b.characterId, link);
    void this.saveItems(a).then(ok => {
      const told = what === 'steal' ? [a] : [a, b];   // MP-05-08b: an unnoticed theft is never announced to the one robbed (security review)
      if (link.refused) return;   // MP-08h-06 (review L1): the trade was put back and both were told so: no 'saved' or 'unsaved' for it
      if (ok) { for (const x of told) this.toChar(x.characterId, { k: 'saved', what }); return; }
      if (this.fenced || this.stopping) return;
      for (const x of [a, b]) {
        const v = this.valueOf(x.characterId); if (!this.links.has(x.characterId)) { if (told.includes(x)) this.toChar(x.characterId, { k: 'saved', what }); continue; }   // a later write of the pair already holds it
        v.failed = true; if (told.includes(x)) v.awaiting.push({ what });
        if (told.includes(x)) this.toChar(x.characterId, { k: 'unsaved', what, reason: what === 'trade' ? 'The server could not save the trade yet. It is trying again; until it is saved, items and gold wait.' : 'The server could not save that yet. It is trying again.' });
      }
    });
  }
  /* why two characters cannot complete a trade right now: a write of either still unconfirmed or owing the ground */
  private pairBlocked(a: Actor, b: Actor): string | null {
    for (const x of [a, b]) {
      const id = x.characterId, v = this.values.get(id);
      if (this.links.has(id)) return 'The last trade is still being saved. Accept again in a moment.';
      if ((v && (v.failed || v.busy)) || (this.groundDue.get(id) ?? 0) > 0 || this.groundRetry.has(id) || this.world.hasPendingHouse(id) || this.world.houseItemsDue(id) || this.world.bannerDue(id) || this.world.heraldDue(id) || this.world.vendorDue(id) || this.world.contractDue(id) || this.world.claims.due(id) || this.world.houseDebtDue(id) || this.world.houseWrites(id).length > 0 || this.world.houseDeletes(id).length > 0) return 'Something is still being saved. Accept again in a moment.';   // MP-08h-05: an upkeep debt or a house change goes with the character's own write   // MP-08h-02: a house not yet written goes with its placer's own write, never a trade's (BW-08: so do held war marks)
    }
    if (this.fenced || this.stopping) return 'The server is moving. Try again in a moment.';
    return null;
  }
  private groundDue = new Map<string, number>();
  private itemJobs = new Map<string, number>();   // item writes queued and not yet ended, per character
  private groundSeq = 0;
  /* the order in which item writes were snapshotted (one queue, so also the order they commit or fail in) */
  private jobSeq = 0;
  /* MP-02-03: a failed item write is tried again soon (1 s, doubling to 15 s while the database keeps failing), not only with
     the 30 s save; a character with items in transit or an unconfirmed command waits on it */
  private retryTimer: NodeJS.Timeout | null = null;
  private retryDelay = VALUE.retryMs;
  private itemWriteFailed() {
    this.counters.itemWriteFailures++;
    if (this.retryTimer || this.stopping || this.fenced) return;
    const wait = this.retryDelay; this.retryDelay = Math.min(VALUE.retryMaxMs, this.retryDelay * 2);
    this.retryTimer = setTimeout(() => {
      this.retryTimer = null; if (this.stopping || this.fenced) return;
      for (const a of this.world.takeInvDirty()) void this.saveItems(a);
      this.retryUnsaved();
    }, wait);
    this.retryTimer.unref();
  }
  /* ---------- value commands: acknowledged after commit (MP-02-03) ----------
     cur: the command being applied right now (synchronously, in World.item / World.counter); the item writes it asks for
     are collected here, and the command is confirmed when they have all committed. */
  private cur: { id: string; writes: Promise<boolean>[] } | null = null;
  private values = new Map<string, ValueState>();
  private valueOf(characterId: string) {
    let v = this.values.get(characterId);
    if (!v) this.values.set(characterId, v = { busy: false, waiting: [], failed: false, awaiting: [], seen: new Map() });
    return v;
  }
  /* tell the character, on whatever connection it has now (it may have reconnected since it asked) */
  private toChar(characterId: string, payload: object, reqId?: string) { const e = this.presence.get(characterId); if (e && e.conn) this.send(e.conn, 'combat', payload, reqId, true); }
  private keyOf(reqId?: string) { return reqId && reqId.length >= VALUE.retryKeyMin ? reqId : undefined; }
  private remember(v: ValueState, reqId: string | undefined, o: Outcome, what: string) {
    const k = this.keyOf(reqId); if (!k) return;
    v.seen.delete(k); v.seen.set(k, { o, what, at: Date.now() });
    while (v.seen.size > VALUE.rememberIds) v.seen.delete(v.seen.keys().next().value!);
  }
  /* MP-02-04: a character coming into the world (after a restart, or after it left) gets back the retry keys of its saved
     commands of the last minutes from the journal: a retry of one is answered 'saved', never applied again */
  private async recallRequests(characterId: string) {
    const list = await this.chars.recentRequests(characterId); if (!list.length) return;
    const v = this.valueOf(characterId);
    for (const r of list) if (!v.seen.has(r.req)) this.remember(v, r.req, 'saved', r.op.startsWith('counter.') ? 'counter' : r.op.startsWith('contract.') ? 'contract' : r.op.startsWith('ship.') ? 'ship' : 'item');
  }
  /* item and counter commands. 'open' (looking at a counter) changes nothing and is answered at once. */
  private valueCmd(c: Conn, type: 'item' | 'counter' | 'house' | 'banner' | 'ship' | 'vendor' | 'contract', p: any, reqId?: string) {
    const id = c.characterId!, what = type;
    if (type === 'counter' && p.op === 'open') { const why = this.apply(id, () => this.world.counter(id, p), false); if (why) this.send(c, 'combat', { k: 'refused', what, reason: why }, reqId, true); return; }
    const v = this.valueOf(id);
    if (this.keyOf(reqId)) {   // the same command again (a retry after a reconnect): answered as it stands, never applied twice
      const seen = v.seen.get(reqId!);
      if (seen) {
        this.counters.valueReplayed++;
        if (seen.o === 'saved') this.send(c, 'combat', { k: 'saved', what: seen.what, replay: true }, reqId, true);
        else if (seen.o === 'unsaved') this.send(c, 'combat', { k: 'unsaved', what: seen.what, reason: SAVING, replay: true }, reqId, true);
        return;   // queued or pending: its answer comes when it is in
      }
    }
    if (v.failed) { this.counters.valueRefusedSaving++; return this.send(c, 'combat', { k: 'refused', what, reason: SAVING }, reqId, true); }
    if (v.busy) {
      if (v.waiting.length >= VALUE.maxWaiting) return this.send(c, 'combat', { k: 'refused', what, reason: 'You are doing that too quickly.' }, reqId, true);
      this.remember(v, reqId, 'queued', what);
      v.waiting.push(() => { try { this.runValue(id, type, p, reqId); } catch (e) { this.log.error({ err: (e as Error).message, character: id }, 'a waiting command failed'); v.busy = false; this.nextValue(id); } });
      return;
    }
    this.runValue(id, type, p, reqId);
  }
  private runValue(id: string, type: 'item' | 'counter' | 'house' | 'banner' | 'ship' | 'vendor' | 'contract', p: any, reqId?: string) {
    const v = this.valueOf(id), what = type, t0 = Date.now(), after = this.jobSeq;   // any write snapshotted later holds this command
    if (v.failed || this.fenced || this.stopping) { if (reqId) v.seen.delete(reqId); this.toChar(id, { k: 'refused', what, reason: SAVING }, reqId); return this.nextValue(id); }
    if (this.world.houseTradeOwed(id)) { if (reqId) v.seen.delete(reqId); this.toChar(id, { k: 'refused', what, reason: 'Your house trade is still being saved. Try again in a moment.' }, reqId); return this.nextValue(id); }   // MP-08h-06: a refused house puts the whole trade back, so nothing else moves meanwhile
    this.counters.valueCmds++;
    const cur = this.cur = { id, writes: [] as Promise<boolean>[] };
    let why: string | null;
    if (this.ledger) this.ledger.context = { req: this.keyOf(reqId) };   // MP-02-04: the retry key goes on the journal row
    try { why = this.apply(id, () => type === 'item' ? this.world.item(id, p) : type === 'house' ? this.world.house(id, p) : type === 'banner' ? this.world.banner(id, p) : type === 'ship' ? this.world.shipValue(id, p) : type === 'vendor' ? this.world.vendor(id, p) : type === 'contract' ? this.world.contract(id, p) : this.world.counter(id, p)); } finally { this.cur = null; if (this.ledger) this.ledger.context = null; }
    if (why === COMMAND_UNDONE) { this.counters.valueUndone++; if (reqId) v.seen.delete(reqId); this.toChar(id, { k: 'refused', what, reason: why }, reqId); return this.nextValue(id); }   // MP-01-04: put back; a write it asked for writes the state from before it
    if (why && !cur.writes.length) { if (reqId) v.seen.delete(reqId); this.toChar(id, { k: 'refused', what, reason: why }, reqId); return this.nextValue(id); }
    if (why) this.toChar(id, { k: 'refused', what, reason: why, partial: true }, reqId);   // part of it was done (a takeall that stopped): told, then confirmed like any change
    if (!cur.writes.length) { this.remember(v, reqId, 'saved', what); this.toChar(id, { k: 'saved', what }, reqId); return this.nextValue(id); }   // nothing to write
    this.remember(v, reqId, 'pending', what); v.busy = true;
    void Promise.all(cur.writes).then(oks => {
      v.busy = false;
      if (oks.every(Boolean)) {
        const ms = Date.now() - t0; this.counters.valueSaved++; this.counters.ackMsTotal += ms; if (ms > this.counters.ackMsMax) this.counters.ackMsMax = ms;
        this.remember(v, reqId, 'saved', what); this.toChar(id, { k: 'saved', what }, reqId);
      } else {
        this.counters.valueUnsaved++;
        if (!v.failed && this.committedAfter(id, after)) { this.remember(v, reqId, 'saved', what); this.toChar(id, { k: 'saved', what }, reqId); }   // a later write of the character already holds it
        else {
          v.failed = true; v.awaiting.push({ id: reqId, what }); this.remember(v, reqId, 'unsaved', what);
          this.toChar(id, { k: 'unsaved', what, reason: 'The server could not save that yet. It is trying again; until it is saved, items and gold wait.' }, reqId);
        }
      }
      this.nextValue(id);
    });
  }
  /* CRAFT-19a: a value change the world tick makes for a character (a crafting attempt or repair: not a client request, so it has
     no request id) is held to MP-02-03 as a command is. It runs only when the character has no change in flight (undefined: the
     world tries again next tick), so an attempt never overtakes a write the character is waiting for; while its own write is in
     flight the character's item and counter commands wait (v.busy), so a piece just made cannot be traded, banked or dropped
     before the database holds it; it is confirmed (combat { k: 'saved', what }) after commit, or told 'unsaved' at once and
     confirmed late, as any command. A crash before the commit loses that attempt only: the database still has the inputs. */
  private taskValue(id: string, what: string, run: () => string | null): string | null | undefined {
    const v = this.valueOf(id);
    if (v.busy) return undefined;
    if (v.failed || this.fenced || this.stopping) return SAVING;
    const cur = this.cur = { id, writes: [] as Promise<boolean>[] }, after = this.jobSeq, t0 = Date.now();
    let why: string | null;
    try { why = run(); } finally { this.cur = null; }
    if (!cur.writes.length) return why;
    v.busy = true;
    void Promise.all(cur.writes).then(oks => {
      v.busy = false;
      if (oks.every(Boolean)) { const ms = Date.now() - t0; this.counters.valueSaved++; this.counters.ackMsTotal += ms; if (ms > this.counters.ackMsMax) this.counters.ackMsMax = ms; this.toChar(id, { k: 'saved', what }); }
      else if (!v.failed && this.committedAfter(id, after)) this.toChar(id, { k: 'saved', what });   // a later write of the character already holds it
      else { this.counters.valueUnsaved++; v.failed = true; v.awaiting.push({ id: undefined, what }); this.toChar(id, { k: 'unsaved', what, reason: 'The server could not save that yet. It is trying again; until it is saved, items and gold wait.' }); }
      this.nextValue(id);
    });
    return why;
  }
  /* MP-01-04 (R-10): the command runs in World.command, which puts everything back if it throws. If even that fails, memory
     is not trusted any more: this process stops serving and saving at once, exactly as when it loses the realm (fencing), so
     nothing half-done reaches the database; players reconnect to a restarted process that loads the last saved state. */
  onFatal: (why: string) => void = () => {};   // index.ts: exit 1 after the shutdown (which saves nothing once fenced), so the host restarts a clean process
  private apply(id: string, run: () => string | null, changes = true): string | null {
    try { return this.world.command(id, run, changes); }
    catch (e) {
      if (!(e instanceof UndoFailed)) throw e;
      return this.undone(id, e);
    }
  }
  private undone(id: string, e: Error): string {
    this.counters.undoFailed++;
    const a = this.world.actors.get(id), why = 'a command could not be undone: memory is not trusted, so this process stops serving and saving (restart it; the database holds the state from before the command)';
    this.log.fatal({ character: id, err: e.message }, why);
    if (this.living && a) this.living.fence(a.realmId, 'command undo failed', why); else this.onFenced(why);
    try { this.onFatal(why); } catch { /* */ }
    return COMMAND_UNDONE;
  }
  private nextValue(id: string) {
    const v = this.values.get(id); if (!v || v.busy) return;
    if (v.failed) {   // refused until the character's write is in
      for (const run of v.waiting.splice(0)) run();   // each answers itself with SAVING (runValue sees failed)
      return;
    }
    const run = v.waiting.shift(); if (run) run();
  }
  /* a write of this character committed: everything it holds in memory up to that write's turn is in the database */
  private lastCommit = new Map<string, number>();
  private committedAfter(id: string, seq: number) { return (this.lastCommit.get(id) ?? 0) > seq; }
  private itemsCommitted(id: string, stamp: number) {
    this.failing(id, 'items', false); this.lastCommit.set(id, Math.max(stamp, this.lastCommit.get(id) ?? 0));
    this.retryDelay = VALUE.retryMs;   // the database answers again
    const v = this.values.get(id); if (!v || !v.failed) return;
    v.failed = false;
    for (const w of v.awaiting.splice(0)) { this.counters.valueLate++; this.remember(v, w.id, 'saved', w.what); this.toChar(id, { k: 'saved', what: w.what, late: true }, w.id); }
    this.nextValue(id);
  }
  /* MP-02-03 degraded mode: characters whose item write failed and is not in yet (their item and counter commands wait) */
  degraded() {
    let waiting = 0; for (const v of this.values.values()) if (v.failed) waiting++;
    let first = Infinity; for (const t of this.failingSince.values()) if (t < first) first = t;
    const oldestMs = first === Infinity ? 0 : Math.max(0, Date.now() - first), world = this.living ? this.living.behind() : null;
    return { characters: waiting, unsavedGone: this.unsaved.size, retrying: !!this.retryTimer, inTransit: this.world.settling.size,
      oldestMs, world, behind: oldestMs > VALUE.behindMs || !!world?.behind,   // PL-05-06: behind is what the realm watch raises an alert on
      degraded: waiting > 0 || this.unsaved.size > 0 || !!world?.behind };
  }
  /* forget remembered request ids after a while (the periodic save) */
  private sweepValues() {
    const old = Date.now() - VALUE.rememberMs;
    for (const [id, v] of this.values) {
      for (const [k, s] of v.seen) if (s.at < old && s.o !== 'queued' && s.o !== 'pending') v.seen.delete(k);
      if (!v.busy && !v.failed && !v.waiting.length && !v.seen.size && !this.world.actors.has(id)) this.values.delete(id);
    }
    for (const id of [...this.lastCommit.keys()]) if (!this.world.actors.has(id) && !this.values.has(id)) this.lastCommit.delete(id);
    const life = this.world.now - ITEMS.pileLife;
    for (const [id, t] of [...this.world.dropsBy]) if (!t.length || t[t.length - 1] <= life) this.world.dropsBy.delete(id);
  }

  /* save positions (never blocks the tick; failures are logged and retried at the next save); one write per realm, under
     that realm's epoch */
  private persist(list: Actor[]): Promise<void> {
    if (!list.length || this.stopping || this.fenced) return Promise.resolve();
    for (const a of list) if (a.invDirty) { a.invDirty = false; void this.saveItems(a); }
    const realms = new Map<string, Actor[]>();
    for (const a of list) { let g = realms.get(a.realmId); if (!g) realms.set(a.realmId, g = []); g.push(a); }
    return Promise.all([...realms].map(([realmId, group]) => this.persistRealm(realmId, group))).then(() => {});
  }
  private persistRealm(realmId: string, list: Actor[]) {
    const fence = this.fenceOf(realmId);
    if (fence === false) { this.log.error({ realm: realmId, characters: list.length }, 'positions not saved: this process does not own the realm'); return Promise.resolve(); }
    /* a character whose items write failed, or is still queued, keeps its progress for that items write (SF-QA-023: never the
       skill without the gold); MP-02-03: taken when the write's turn comes, like the items, so an older capture never lands
       after a newer one */
    const itemsBehind = (a: Actor) => this.links.has(a.characterId) || (this.itemJobs.get(a.characterId) || 0) > 0 ||   /* UOR-3g: a trader whose pair write is still owed: its pet rows go only with that write */ (this.gone(a) ? !!this.unsaved.get(a.characterId)?.items && this.unsaved.get(a.characterId)!.a === a : a.invDirty);
    return this.queue(list.map(a => a.characterId), () => this.fenced ? Promise.reject(new Error('this process stopped saving')) : this.chars.savePositions(JSON.parse(JSON.stringify(list.map(a => ({ id: a.characterId, x: a.s.x, y: a.s.y, sect: a.s.sect ?? 0, ship: this.world.aboardId(a), town: a.info.town, stam: a.s.stam, hotbar: a.hotbar, locks: a.locks, bound: a.boundNew ? a.bound : undefined, kit: a.kit, ignores: a.ignores, law: a.ch ? this.world.lawRow(a) : undefined, pets: a.ch && itemsBehind(a) ? undefined : this.world.savedPets(a), greenhand: a.gh,   // UOR-5a: while an item write is pending, the pet rows go with it
      combat: a.ch && !itemsBehind(a) ? this.progressOf(a) : undefined })))), fence),
      e => { if (this.refusedWrite(e, realmId)) return; for (const a of list) { this.failing(a.characterId, 'pos', true); if (this.gone(a)) this.mark(a, 'pos', true); else a.dirty = true; } this.log.error({ err: e.message }, 'saving positions failed'); },
      () => { for (const a of list) { this.failing(a.characterId, 'pos', false); this.mark(a, 'pos', false); } });
  }
  /* retry the writes that failed for characters no longer in the world */
  private retryUnsaved(only?: string) {
    if (!only) for (const r of this.world.npcs.waitingRealms()) void this.npcWrite(r);
    for (const u of [...this.unsaved.values()]) {
      if (only && u.a.characterId !== only) continue;
      if (u.items) void this.saveItems(u.a);
      if (u.pos) void this.persist([u.a]);
    }
  }
  /* load barrier (SF-QA-018): before a character that is not in the world is read from the database, its own queued writes
     settle and its failed ones are retried; true when the database now holds its latest state */
  private async settled(characterId: string) {
    for (let i = 0; i < 3; i++) {
      if (this.unsaved.has(characterId)) this.retryUnsaved(characterId);
      const p = this.pending.get(characterId); if (!p) break;
      await Promise.all(p);
    }
    return !this.unsaved.has(characterId) && !this.pending.has(characterId);
  }

  register(app: FastifyInstance) {
    app.get('/ws', {
      websocket: true,
      preValidation: async (req: FastifyRequest, reply: FastifyReply) => {
        if (this.fenced) { this.counters.rejectedUpgrades++; return reply.code(503).send({ error: { code: 'try_later', message: 'The server is moving. Reconnect in a moment.' } }); }
        if (!originAllowed(this.cfg, requestOrigin(req))) { this.counters.rejectedUpgrades++; return reply.code(403).send({ error: { code: 'bad_origin', message: 'Origin not allowed.' } }); }
        // MP-01-03: an address at its cap is refused in open(): a page is told why only by a close code (a refused upgrade says nothing
        // to it), and only there is it known whether one of those connections is this player's own dead one. The global limit per
        // address (RATE_LIMIT_PER_MINUTE) bounds the session reads this costs.
        const s = await this.sessions.lookup(req.cookies[this.cfg.cookiePrefix + 'sf_session']);
        if (!s || s.kind !== 'full' || (await this.sessions.from(req.ip).recheck(s)) !== 'ok') { this.counters.rejectedUpgrades++; return reply.code(401).send({ error: { code: 'not_signed_in', message: 'Please sign in.' } }); }
        req.sess = s; req.sessToken = req.cookies[this.cfg.cookiePrefix + 'sf_session'];
      },
    } as any, (socket: WebSocket, req: FastifyRequest) => this.open(socket, req));
    this.heartbeat = setInterval(() => this.beat(), P.HEARTBEAT_MS);
    this.sessionCheck = setInterval(() => { this.checkSessions().catch(e => this.log.error({ err: e.message }, 'session check failed')); }, SESSION_CHECK_MS);
    if (!this.fenced) this.saver = setInterval(() => { for (const a of this.world.takeInvDirty()) void this.saveItems(a); void this.persist(this.world.takeDirty()); this.retryUnsaved(); this.sweepValues(); }, SAVE_MS);
  }

  private open(socket: WebSocket, req: FastifyRequest) {
    if (this.fenced) { try { socket.close(P.CLOSE.TRY_LATER, 'server moving'); } catch { /* closing */ } return; }
    const c: Conn = { id: this.nextId++, socket, sessionId: req.sess!.id, sessionToken: req.sessToken!, accountId: req.sess!.account_id, characterId: null, realmId: null, joining: null,
      seq: 0, alive: true, tokens: BUCKET, lastRefill: Date.now(), violations: 0, outbox: [], outboxBytes: 0, urgent: false, ps: null, closed: false, noGrace: false, log: this.log.child({ conn: 0 }), openedAt: Date.now(), bytesIn: 0, bytesOut: 0, msgsOut: 0,
      ip: req.ip, helloTimer: null, lined: false, guest: !!req.sess!.guest_until,
      country: countryOf(this.cfg.originSecret, req.headers), device: deviceOf(String(req.headers['user-agent'] || '')), ua: String(req.headers['user-agent'] || ''), actedAt: Date.now() };   // for the owner's live page, in memory only
    c.log = this.log.child({ conn: c.id, account: c.accountId });
    /* MP-01-03: counted here, where adding the connection cannot interleave with another open (the upgrade check above can) */
    const A = this.cfg.admission, refuse = this.admit(c, this.isGm(req.sess!));
    this.conns.add(c); this.counters.opened++; c.log.info('ws open');
    if (refuse) {
      c.log.warn({ ip: c.ip, why: refuse }, 'connection refused');
      if (refuse === 'full') { this.counters.refusedFull++; this.close(c, P.CLOSE.TRY_LATER, 'server full', true); }
      else { if (refuse === 'account') this.counters.refusedAccount++; else if (refuse === 'guests') this.line.dropAccount(c.accountId); else { this.counters.refusedIp++; this.noteIpRefusal(c.ip); }
        this.close(c, P.CLOSE.TOO_MANY, refuse === 'guests' ? 'too many guests' : refuse === 'account' ? 'too many connections for this account' : 'too many connections from this address', true); }
    } else this.helloDeadline(c, A.helloMs);
    socket.on('pong', () => { c.alive = true; });
    socket.on('message', (data: any, isBinary: boolean) => { this.onMessage(c, data, isBinary).catch(e => { c.log.error({ err: (e as Error).message }, 'ws message failed'); this.error(c, 'server_error', 'Something went wrong.'); }); });
    socket.on('close', (code: number, reason: Buffer) => this.onClose(c, code, String(reason || '')));
    socket.on('error', (e: Error) => c.log.warn({ err: e.message }, 'ws error'));
  }

  /* MP-01-03: a socket must have a character by then; one still loading its character (the hello is in) is looked at again a
     second later, so a hello that ends without one (try_later) still closes the socket */
  private helloDeadline(c: Conn, ms: number) {
    c.helloTimer = setTimeout(() => {
      c.helloTimer = null; if (c.characterId || c.closed) return;
      if (c.joining) return this.helloDeadline(c, 1000);
      this.counters.helloTimeouts++; c.log.info('no hello in time'); this.close(c, P.CLOSE.POLICY, 'hello timeout', true);
    }, ms);
    c.helloTimer.unref();
  }
  /* MP-01-03: sockets still open (one already closing — taken over, kicked — no longer counts) */
  private openFrom(ip: string) { const k = addrPrefix(ip); let n = 0; for (const c of this.conns) if (addrPrefix(c.ip) === k && c.socket.readyState === 1) n++; return n; }   // IPv6 by its /64 (O-04)
  /* PL-05: a refusal by WS_MAX_PER_IP is logged (once a minute per address prefix), so a shared mobile or office address turned
     away in the first days shows in the logs and the limit can be raised */
  private ipRefusalLogged = new Map<string, number>();
  private noteIpRefusal(ip: string) {
    const k = addrPrefix(ip), now = Date.now(); if ((this.ipRefusalLogged.get(k) || 0) > now - 60_000) return;
    if (this.ipRefusalLogged.size > 5000) this.ipRefusalLogged.clear();
    this.ipRefusalLogged.set(k, now); this.log.warn({ addr: k.replace(/\.\d+$/, '.x'), open: this.openFrom(ip), perIp: this.cfg.admission.perIp, refusedIp: this.counters.refusedIp }, 'connection refused: too many from one address (WS_MAX_PER_IP)');
  }
  /* PL-05-06: the last places. Everyone may take all but the reserved ones. Past that a player who dropped comes back: its character
     is still in the world and its account is not playing on another connection. Coming back never adds a place where it can help it:
     the account's own old connections are closed first (quiet, or never entered), then the oldest one of anybody that has had time
     to say hello and has not; only then does it take a reserved place, all but the Game Masters'. */
  private admit(c: Conn, gm: boolean): 'full' | 'account' | 'ip' | 'guests' | null {
    if (c.guest && (!this.guests?.on || !this.returning(c.accountId) && !this.guestRoom())) return 'guests';
    const first = this.line.size > 0 && (gm || this.returning(c.accountId));   // asked before their old connections are closed
    const why = this.room(c, gm); if (!this.line.size) return why;
    if (why) { if (why === 'full') this.line.snatched(c.accountId); return why; }
    if (first) return null;   // a Game Master, a player coming back: never behind the line
    if (!this.line.may(c.accountId, this.freePlaces(c))) return 'full';
    if (this.line.has(c.accountId)) { this.line.opened(c.accountId); c.lined = true; }
    return null;
  }
  /* guests hold at most a share of the ordinary places, so that they never keep the players out (auth/guests.ts), and never
     stand in the line of a full realm: players come first. Guest play switched off: none comes in, also not one made before */
  guestRoom() { if (this.line.size) return false; let n = 0; for (const o of this.conns) if (o.guest && o.socket.readyState === 1) n++; return n < Math.floor((this.cfg.admission.total - this.cfg.admission.reserved) * GUEST_SHARE); }
  private freePlaces(except?: Conn) { let n = 0; for (const o of this.conns) if (o !== except && o.socket.readyState === 1) n++; return this.cfg.admission.total - this.cfg.admission.reserved - n; }
  private returning(accountId: string) { return this.cameBack(accountId, [...this.conns].filter(o => o.accountId === accountId && o.socket.readyState === 1), Date.now()); }
  /* the waiting line, for its routes (line.ts). A place is asked for with a session (join), the rest with the ticket it gave.
     come: no line for this one, open a socket (a Game Master, a player coming back: places are kept for them) */
  lineJoin(s: SessionRow, ip: string): (Turn & { ticket: string }) | { state: 'come' | 'playing' | 'closed' | 'address' | 'guests' } {
    const id = s.account_id, k = addrPrefix(ip);
    if (s.guest_until && !this.returning(id)) return { state: 'guests' };
    if (this.isGm(s) || this.returning(id)) return { state: 'come' };
    for (const o of this.conns) if (o.accountId === id && o.characterId && o.socket.readyState === 1) return { state: 'playing' };
    if (!this.line.has(id) && this.openFrom(ip) + this.line.from(k, id) >= this.cfg.admission.perIp) { this.line.counters.refusedIp++; this.noteIpRefusal(ip); return { state: 'address' }; }
    const ticket = this.line.join(id, s.id, k); if (!ticket) return { state: 'closed' };
    return { ...this.lineAsk(ticket, ip)!, ticket };
  }
  lineAsk(ticket: string, ip: string): Turn | null { return this.line.ask(ticket, this.freePlaces(), () => this.openFrom(ip) < this.cfg.admission.perIp); }
  private room(c: Conn, gm: boolean): 'full' | 'account' | 'ip' | null {
    const A = this.cfg.admission, k = addrPrefix(c.ip), now = Date.now(), plain = A.total - A.reserved;
    const others = () => [...this.conns].filter(o => o !== c && o.socket.readyState === 1);
    const mine = (l: Conn[]) => l.filter(o => o.accountId === c.accountId), near = (l: Conn[]) => l.filter(o => addrPrefix(o.ip) === k);
    let l = others(), limit = gm ? A.total : plain;
    if ((l.length >= plain || mine(l).length >= A.perAccount || near(l).length >= A.perIp) && this.cameBack(c.accountId, mine(l), now)) {   // also at its account's or address's cap: a page refused for those stops trying
      for (const o of mine(l)) this.giveWay(o);
      l = others(); if (near(l).length >= A.perIp) return 'ip';
      if (l.length >= plain) { const idle = l.find(o => !o.characterId && !o.joining && now - o.openedAt >= HELLO_TIME_MS); if (idle) { this.giveWay(idle); l = others(); } }   // conns is in the order they opened
      limit = Math.max(limit, A.total - A.reservedGm);
    }
    return l.length >= limit ? 'full' : mine(l).length >= A.perAccount ? 'account' : near(l).length >= A.perIp ? 'ip' : null;
  }
  private cameBack(accountId: string, mine: Conn[], now: number) {
    if (mine.some(o => o.joining || o.characterId && now - o.lastRefill < DROPPED_MS)) return false;
    for (const a of this.world.actors.values()) if (a.accountId === accountId) return true;
    return false;
  }
  private giveWay(c: Conn) { this.counters.gaveWay++; if (c.characterId) this.close(c, P.CLOSE.TAKEN_OVER, 'back on another connection', false); else this.close(c, P.CLOSE.TRY_LATER, 'server full', true); }   // a page told it was taken over does not come back by itself
  private isGm(s: SessionRow) { return this.sessions.isGm(s) || !!this.cfg.gm.hash && !!this.cfg.gm.accounts && this.cfg.gm.accounts.has(s.account_id); }
  private take(c: Conn) { const now = Date.now(); c.tokens = Math.min(BUCKET, c.tokens + (now - c.lastRefill) / 1000 * REFILL_PER_S); c.lastRefill = now; if (c.tokens < 1) return false; c.tokens -= 1; return true; }

  /* receipt to handled, per message type (the metrics' command latency; a move is only queued here, the world applies it next tick) */
  private async onMessage(c: Conn, data: any, isBinary: boolean) {
    const t0 = performance.now(), ctx = { type: 'invalid' }; const m = this.world.metrics;
    try { await this.handle(c, data, isBinary, ctx); } finally { m.command(ctx.type, performance.now() - t0); }
  }
  private async handle(c: Conn, data: any, isBinary: boolean, ctx: { type: string }) {
    /* a bad line (2026-12-23): a socket being closed still reads what it had on the way. A phone that came back on another connection had
       two seconds of old steps and commands arrive on its old one after the takeover, and they moved the character once more (and their
       higher numbers made the new connection's steps look late). Once this side has said close, nothing more is taken from it */
    if (c.closed || c.socket.readyState > 1) return;
    const size = isBinary ? (data as Buffer).length : Buffer.byteLength(data as any); c.bytesIn += size; this.world.metrics.in(size);
    if (this.fenced) { if (!c.noGrace) this.refuseFenced(c); return; }   // told once; the socket is closing
    if (!this.take(c)) { if (this.watch && c.accountId) this.watch.note('action_flood', c.accountId, 1, { accountId: c.accountId, characterId: c.characterId || null }); this.error(c, 'rate_limited', 'Too many messages.'); if (++c.violations > 5) this.close(c, P.CLOSE.RATE_LIMIT, 'rate limit', true); return; }
    if (isBinary) { this.error(c, 'bad_frame', 'Text frames only.'); if (++c.violations > 5) this.close(c, P.CLOSE.PROTOCOL, 'protocol', true); return; }
    const r = P.parseClient(data.toString('utf8'));
    if (!r.ok) {
      this.counters.refused++; this.error(c, r.code, r.message, r.id);
      if (r.code === 'protocol_mismatch') return this.close(c, P.CLOSE.PROTOCOL, 'protocol version', true);
      if (r.code !== 'not_authoritative' && ++c.violations > 5) this.close(c, P.CLOSE.PROTOCOL, 'protocol', true);
      return;
    }
    const m = r.msg; ctx.type = m.type;
    if (m.type === 'ping') return this.send(c, 'pong', { t: m.p.t ?? null, tick: this.world.tick, serverTime: Date.now() }, m.id, true);
    if (m.type === 'hello') {
      /* MP-01-02: a client built from other rules (or one that does not say) never joins, so it can send no gameplay command */
      const why = refuseClient(this.release, m.p.release);
      if (why) {
        this.counters.releaseRefused++; c.log.info({ why, client: m.p.release }, 'client refused: release mismatch');
        this.error(c, 'release_mismatch', UPDATE_MESSAGE, m.id); return this.close(c, P.CLOSE.PROTOCOL, 'release mismatch', true);
      }
      return this.hello(c, m.p.characterId, m.id);
    }
    if (!c.characterId) return this.error(c, 'hello_first', 'Say hello with a character first.', m.id);
    c.actedAt = Date.now();   // pings never come this far
    if (this.watch && c.accountId) this.watch.acted(c.accountId, c.characterId, m.type);   // anticheat audit 2026-12-18: machine cadence, round-the-clock play (flags only)
    if (!GM_PASSIVE.has(m.type)) this.world.gmActs(c.characterId);   // SBX-8 (security review M3): a Game Master unseen who does anything but walk is seen
    if (m.type === 'say') return this.say(c, m.p.t, m.id);
    if (m.type === 'ignore') return this.ignore(c, m.p.op as 'add' | 'remove', m.p.id as string, m.id);   // MP-08a
    /* MP-08h-06 (review H1): until a house sold through the trade window is in the database, its two traders only walk, talk and read:
       nothing else they send runs, so if the database refuses the house the trade is put back exactly */
    if (c.characterId && m.type !== 'move' && m.type !== 'help' && m.type !== 'party' && this.world.houseTradeOwed(c.characterId)) return this.send(c, 'combat', { k: 'refused', what: m.type, reason: 'Your house trade is still being saved. Try again in a moment.' }, m.id, true);
    if (m.type === 'guild') {   // MP-08c: members hear the guild from the world; only a refusal is answered here
      const why = this.world.guild(c.characterId, m.p as any);
      if (why) { this.world.metrics.reject('refused:guild'); this.send(c, 'combat', { k: 'refused', what: 'guild', reason: why }, m.id, true); }
      return;
    }
    if (m.type === 'banner' && (m.p.op === 'gear' || m.p.op === 'trap')) return this.valueCmd(c, 'banner', m.p, m.id);   // BW-08: a sworn piece is a value command (marks and item written together, confirmed after commit)
    if (m.type === 'banner') {   // BW-03: the banner war; the character hears its standing from the world, only a refusal is answered here
      const why = this.world.banner(c.characterId, m.p as any);
      if (why) { this.world.metrics.reject('refused:banner'); this.send(c, 'combat', { k: 'refused', what: 'banner', reason: why }, m.id, true); }
      return;
    }
    if (m.type === 'party') {   // MP-08b: members hear the party from the world; only a refusal is answered here
      const why = this.world.party(c.characterId, m.p as { op: string; nid?: number; id?: string; on?: boolean });
      if (why) { this.world.metrics.reject('refused:party'); this.send(c, 'combat', { k: 'refused', what: 'party', reason: why }, m.id, true); }
      return;
    }
    if (m.type === 'board') {   // UOR-9b: the notice board at a bank: answered with combat { k: 'board' }; only a refusal is answered here
      const mute = m.p.op === 'post' && this.muted(c.accountId); if (mute) { this.world.metrics.reject('refused:board'); this.send(c, 'combat', { k: 'refused', what: 'board', reason: mute }, m.id, true); return; }   // PL-11-01
      const why = this.world.board(c.characterId, m.p as any);
      if (why) { this.world.metrics.reject('refused:board'); this.send(c, 'combat', { k: 'refused', what: 'board', reason: why }, m.id, true); }
      return;
    }
    if (m.type === 'deed') {   // docs/design/DEEDS.md: answered with combat { k: 'deeds' }; only a refusal is answered here
      const why = this.world.deed(c.characterId, m.p as { op: string; title?: string });
      if (why) { this.world.metrics.reject('refused:deed'); this.send(c, 'combat', { k: 'refused', what: 'deed', reason: why }, m.id, true); }
      return;
    }
    if (m.type === 'guide') return this.guide(c, m.p as { op: string; text?: string; id?: number }, m.id);   // UOR-9c
    if (m.type === 'help') return this.help(c, m.p as { op: string; cat?: string; text?: string; about?: string }, m.id);   // MP-08d
    if (m.type === 'law') { const why = this.world.report(c.characterId, m.p.id as string); if (why) { this.world.metrics.reject('refused:law'); this.send(c, 'combat', { k: 'refused', what: 'law', reason: why }, m.id, true); } return; }   // the PvP law: a ghost reports a murderer
    if (m.type === 'move') { this.world.input(c.characterId, m.p.inputs as any); return; }
    /* MP-02-02: a drop or a take writes the realm's ground in the character's own transaction, so one character cannot queue
       more than one of them every GROUND_OP_MS (the save queue is shared by everyone) */
    if (m.type === 'item' && (m.p.op === 'drop' || m.p.op === 'take' || m.p.op === 'takeall' || m.p.op === 'stow')) {   // UOR-6: stowing into a ship's hold is a drop
      /* MP-06-02: until a completed trade is in the database, its traders' writes carry both of them and no ground: nothing
         passes between them and the ground until then (a few milliseconds) */
      if (this.links.has(c.characterId)) return this.send(c, 'combat', { k: 'refused', what: m.type, reason: 'Your last trade is still being saved. Try again in a moment.' }, m.id, true);
      const now = Date.now(), last = this.groundOps.get(c.characterId) ?? 0;
      if (now - last < GROUND_OP_MS) return this.send(c, 'combat', { k: 'refused', what: m.type, reason: 'You are doing that too quickly.' }, m.id, true);
      this.groundOps.set(c.characterId, now);
    }
    /* MP-03-03: looking inside remains changes nothing: answered at once, outside the confirmed value queue */
    if (m.type === 'item' && m.p.op === 'open') {
      const why = this.world.openRemains(c.characterId, m.p.from as number);
      if (why) { this.world.metrics.reject('refused:open'); this.send(c, 'combat', { k: 'refused', what: 'item', reason: why }, m.id, true); }
      return;
    }
    if (m.type === 'item' || m.type === 'counter') return this.valueCmd(c, m.type, m.p, m.id);   // MP-02-03: confirmed after commit
    if (m.type === 'ship') {   // UOR-6 step 2 (docs/server/SHIPS.md): placing and dry-docking move items (confirmed after commit, as item); the rest is answered here
      const id = c.characterId, now = Date.now(), last = this.shipOps.get(id) ?? 0;
      if (now - last < SHIPS.opPaceMs) return this.send(c, 'combat', { k: 'refused', what: 'ship', reason: 'You are doing that too quickly.' }, m.id, true);
      this.shipOps.set(id, now);
      if (m.p.op === 'place' || m.p.op === 'dock') {
        if (this.links.has(id)) return this.send(c, 'combat', { k: 'refused', what: 'ship', reason: 'Your last trade is still being saved. Try again in a moment.' }, m.id, true);
        return this.valueCmd(c, 'ship', m.p, m.id);
      }
      let why: string | null; try { why = this.world.ship(id, m.p as { op: string; nid?: number; text?: string }); } catch (e) { this.world.metrics.reject('error:ship'); this.log.error({ err: (e as Error).message, character: id }, 'a ship command failed'); why = 'That did not work.'; }
      if (why) { this.world.metrics.reject('refused:ship'); this.send(c, 'combat', { k: 'refused', what: 'ship', reason: why }, m.id, true); }
      return;
    }
    if (m.type === 'house') {   // MP-08h-02: placing a house is a value command (the deed and the house are written together, confirmed after commit)
      const now = Date.now(), last = this.houseOps.get(c.characterId) ?? 0;
      if (now - last < HS.OP_PACE_MS) return this.send(c, 'combat', { k: 'refused', what: 'house', reason: 'You are doing that too quickly.' }, m.id, true);
      this.houseOps.set(c.characterId, now);
      if (m.p.op === 'survey') { this.world.houseSurvey(c.characterId, m.p as any); return; }   // reads only, changes nothing: answered at once
      if (m.p.op === 'sign') { this.world.houseSign(c.characterId, m.p.id); return; }   // MP-08h-03: reads only
      if (m.p.op === 'storage') { this.world.houseStorage(c.characterId, m.p.id); return; }   // MP-08h-04: reads only
      if (m.p.op === 'door') {   // MP-08h-03: live state, like the world's doors: nothing is saved
        const why = this.world.houseDoor(c.characterId, m.p.id, m.p.open === true);
        if (why) { this.world.metrics.reject('refused:house'); this.send(c, 'combat', { k: 'refused', what: 'house', reason: why }, m.id, true); }
        return;
      }
      if (this.links.has(c.characterId)) return this.send(c, 'combat', { k: 'refused', what: 'house', reason: 'Your last trade is still being saved. Try again in a moment.' }, m.id, true);
      return this.valueCmd(c, 'house', m.p, m.id);
    }
    if (m.type === 'contract') {   // SBX-4: a contract on a board; taking up or dropping a hunt is answered at once, everything else is a value command (with the 'contracts' row)
      if (this.links.has(c.characterId)) return this.send(c, 'combat', { k: 'refused', what: 'contract', reason: 'Your last trade is still being saved. Try again in a moment.' }, m.id, true);
      const now = Date.now(), last = this.contractOps.get(c.characterId!) ?? 0;
      if (now - last < 400) return this.send(c, 'combat', { k: 'refused', what: 'contract', reason: 'You are doing that too quickly.' }, m.id, true);
      this.contractOps.set(c.characterId!, now);
      if (m.p.op === 'take' || m.p.op === 'drop') { const why = this.apply(c.characterId!, () => this.world.contractLook(c.characterId!, m.p as any), false); if (why) this.send(c, 'combat', { k: 'refused', what: 'contract', reason: why }, m.id, true); return; }
      return this.valueCmd(c, 'contract', m.p, m.id);
    }
    if (m.type === 'vendor') {   // UOR-4a: a player vendor; looking is answered at once, everything else is a value command (with the 'vendors' row)
      if (this.links.has(c.characterId)) return this.send(c, 'combat', { k: 'refused', what: 'vendor', reason: 'Your last trade is still being saved. Try again in a moment.' }, m.id, true);
      const now = Date.now(), last = this.vendorOps.get(c.characterId) ?? 0;
      if (now - last < HS.OP_PACE_MS) return this.send(c, 'combat', { k: 'refused', what: 'vendor', reason: 'You are doing that too quickly.' }, m.id, true);
      this.vendorOps.set(c.characterId, now);
      if (m.p.op === 'open') { const why = this.world.vendorOpen(c.characterId, m.p as any); if (why) this.send(c, 'combat', { k: 'refused', what: 'vendor', reason: why }, m.id, true); return; }
      return this.valueCmd(c, 'vendor', m.p, m.id);
    }
    if (m.type === 'gather') {   // MP-05-04: the stroke itself is resolved in the world tick, as a command, and saved at once
      const why = this.world.gather(c.characterId, m.p as { op: string; x?: number; y?: number });   // starting changes nothing
      if (why) { this.world.metrics.reject('refused:gather'); this.send(c, 'combat', { k: 'refused', what: 'gather', reason: why }, m.id, true); }
      return;
    }
    if (m.type === 'craft') {   // MP-05-05: each attempt is resolved in the world tick, as a command, and saved at once
      const why = this.world.craft(c.characterId, m.p as CraftCmd);   // starting changes nothing
      if (why) { this.world.metrics.reject('refused:craft'); this.send(c, 'combat', { k: 'refused', what: 'craft', reason: why }, m.id, true); }
      return;
    }
    if (m.type === 'chest' || m.type === 'lever') {   // MP-05-09b: a pick runs in the world tick (its outcome is a command, saved at once); only a refusal is answered here
      const why = m.type === 'chest' ? this.world.chest(c.characterId, m.p as { op: string; x?: number; y?: number; id?: number }) : this.world.lever(c.characterId, m.p.i as number);
      if (why) { this.world.metrics.reject('refused:' + m.type); this.send(c, 'combat', { k: 'refused', what: m.type, reason: why }, m.id, true); }
      return;
    }
    if (m.type === 'trade') {   // MP-06-02: both traders hear the trade from the world; only a refusal is answered here (a completed trade is confirmed after commit)
      let why: string | null;
      try { why = this.world.trade(c.characterId, m.p as any); } catch (e) { this.log.error({ err: (e as Error).message, character: c.characterId }, 'a trade command failed'); why = 'The trade could not be completed.'; }
      if (why) { this.world.metrics.reject('refused:trade'); this.send(c, 'combat', { k: 'refused', what: 'trade', reason: why }, m.id, true); }
      return;
    }
    if (m.type === 'bard') {   // MP-05-08c: a song is resolved at once (its rolls are a command, saved at once); the bard hears it from the world, only a refusal is answered here
      const why = this.world.bard(c.characterId, m.p as { op: string; nid?: number; nid2?: number });
      if (why) { this.world.metrics.reject('refused:bard'); this.send(c, 'combat', { k: 'refused', what: 'bard', reason: why }, m.id, true); }
      return;
    }
    if (m.type === 'hide') {   // MP-05-08a: the attempt runs in the world tick (its roll is a command, saved at once); only a refusal is answered here
      const why = this.world.hide(c.characterId, m.p.op as string);
      if (why) { this.world.metrics.reject('refused:hide'); this.send(c, 'combat', { k: 'refused', what: 'hide', reason: why }, m.id, true); }
      return;
    }
    if (m.type === 'track') {   // UOR-1e: Tracking; the world answers the list and the trail, only a refusal is answered here
      const why = this.world.track(c.characterId, m.p as { op: string; kind?: string; nid?: number });
      if (why) { this.world.metrics.reject('refused:track'); this.send(c, 'combat', { k: 'refused', what: 'track', reason: why }, m.id, true); }
      return;
    }
    if (m.type === 'lock') {   // UOR-1e: lockboxes, keys and practice boxes in the backpack
      const why = this.world.lockCmd(c.characterId, m.p as { op: string; item?: string });
      if (why) { this.world.metrics.reject('refused:lock'); this.send(c, 'combat', { k: 'refused', what: 'lock', reason: why }, m.id, true); }
      return;
    }
    if (m.type === 'lore') {   // MP-05-08d: the knowledge skills and Begging; the world answers the reading, only a refusal is answered here
      const why = this.world.lore(c.characterId, m.p as { op: string; nid?: number });
      if (why) { this.world.metrics.reject('refused:lore'); this.send(c, 'combat', { k: 'refused', what: 'lore', reason: why }, m.id, true); }
      return;
    }
    if (m.type === 'thief') {   // MP-05-08b: a snoop is answered at once; a steal lands in the world tick (a theft from a character is confirmed after commit, as a trade is)
      let why: string | null;
      try { why = this.world.thief(c.characterId, m.p as { op: string; nid?: number; item?: string; standard?: string }); }
      catch (e) { if (!(e instanceof UndoFailed)) throw e; why = this.undone(c.characterId, e); }
      if (why) { this.world.metrics.reject('refused:thief'); this.send(c, 'combat', { k: 'refused', what: 'thief', reason: why }, m.id, true); }
      return;
    }
    if (m.type === 'fixture') {   // MP-05-09d: a hoard, tomb, shrine, cage or bowl beside you; the world answers what it paid
      const why = this.links.has(c.characterId) ? 'Your last trade is still being saved. Try again in a moment.' : this.world.fixture(c.characterId, m.p.i as number);   // a pair write cannot carry the fixtures row
      if (why) { this.world.metrics.reject('refused:fixture'); this.send(c, 'combat', { k: 'refused', what: 'fixture', reason: why }, m.id, true); }
      return;
    }
    if (m.type === 'voyage') {   // UOR-1e: sail with a captain or step out of a public moongate; the world tells the traveller
      const why = this.world.voyage(c.characterId, { at: m.p.at as number | undefined, to: m.p.to as string | undefined });
      if (why) { this.world.metrics.reject('refused:voyage'); this.send(c, 'combat', { k: 'refused', what: 'voyage', reason: why }, m.id, true); }
      return;
    }
    if (m.type === 'gate') {   // MP-05-06b: step through a Rune Gate; both ends see it from the world, only a refusal is answered here
      const why = this.world.gate(c.characterId, m.p.id as number);
      if (why) { this.world.metrics.reject('refused:gate'); this.send(c, 'combat', { k: 'refused', what: 'gate', reason: why }, m.id, true); }
      return;
    }
    if (m.type === 'door') {   // MP-05-01b: everyone in the realm hears the door from the world; only a refusal is answered here
      const why = this.world.door(c.characterId, m.p.i as number, m.p.open === true);
      if (why) { this.world.metrics.reject('refused:door'); this.send(c, 'combat', { k: 'refused', what: 'door', reason: why }, m.id, true); }
      return;
    }
    if (m.type === 'cast') {   // MP-05-06: the caster hears its progress from the world; only a refusal is answered here
      const why = this.world.cast(c.characterId, m.p as any);
      if (why) { this.world.metrics.reject('refused:cast'); this.send(c, 'combat', { k: 'refused', what: 'cast', reason: why }, m.id, true); }
      return;
    }
    if (m.type === 'target' || m.type === 'war' || m.type === 'resurrect') {
      const why = m.type === 'target' ? this.world.target(c.characterId, m.p.nid as number | null) : m.type === 'war' ? this.world.setWar(c.characterId, m.p.on === true) : this.world.resurrect(c.characterId, m.p.at as 'shrine' | 'bound' | 'bind');
      if (why) { this.world.metrics.reject('refused:' + m.type); this.send(c, 'combat', { k: 'refused', what: m.type, reason: why }, m.id, true); }
      return;
    }
    if (m.type === 'pet') {   // MP-05-07: taming and pet commands (a tamed pet is written with the next position save)
      let why: string | null;   // MP-05-07b: feeding, Animal Lore and Herding run as commands (World.command): an undo that fails stops this process
      try { why = this.world.pet(c.characterId, m.p as { op: string; nid?: number; at?: number; x?: number; y?: number }); }
      catch (e) { if (!(e instanceof UndoFailed)) throw e; why = this.undone(c.characterId, e); }
      if (why) { this.world.metrics.reject('refused:pet'); this.send(c, 'combat', { k: 'refused', what: 'pet', reason: why }, m.id, true); }
      return;
    }
    if (m.type === 'hotbar') {   // MP-05-03b: the hotbar is kept with the character (saved with its position)
      const why = this.world.setHotbar(c.characterId, m.p.slots as any, m.p.locks as any, m.p.skills as any);
      if (why) { this.world.metrics.reject('refused:hotbar'); this.send(c, 'combat', { k: 'refused', what: 'hotbar', reason: why }, m.id, true); }
      return;
    }
    if (m.type === 'kit') {   // gear sets and the restock list, kept with the character (saved with its position)
      const why = this.world.setKit(c.characterId, m.p);
      if (why) { this.world.metrics.reject('refused:kit'); this.send(c, 'combat', { k: 'refused', what: 'kit', reason: why }, m.id, true); }
      return;
    }
    if (m.type === 'resync') return this.paceResync(c, m.id);
  }

  /* O-05: at most one resync per RESYNC_GAP_MS a connection; the ones in between fold into a single answer at the end of the gap */
  private paceResync(c: Conn, reqId?: string) {
    const now = Date.now(), wait = (c.resyncAt || 0) + RESYNC_GAP_MS - now;
    if (wait <= 0 && !c.resyncWait) { c.resyncAt = now; return this.resync(c, reqId); }
    this.counters.resyncPaced++;
    if (c.resyncWait) return;
    c.resyncWait = setTimeout(() => {
      c.resyncWait = null; if (c.closed || !c.characterId) return;
      c.resyncAt = Date.now();
      this.resync(c, reqId).catch(e => c.log.error({ err: (e as Error).message }, 'resync failed'));
    }, Math.max(0, wait)); c.resyncWait.unref?.();
  }

  /* resync (SF-QA-022): the client saw a gap and asks for the truth again. It is answered from the live world, never from the
     last save: the snapshot carries who the character is and its live self (position, vitals, stance), then come the live
     inventory and, from the next tick, every actor in view again (the client clears its view when the snapshot arrives).
     Everything goes through the ordered queue, after whatever was already queued. Only a character with no world actor (gone
     between messages) falls back to the database. */
  private async resync(c: Conn, reqId?: string) {
    const id = c.characterId!; const e = this.presence.get(id); const a = this.world.actors.get(id);
    if (!e || !a || e.conn !== c) {
      const ch = await this.chars.snapshot(c.accountId, id); if (!ch) return this.close(c, P.CLOSE.FORBIDDEN, 'character gone', true);
      return this.send(c, 'snapshot', { tick: this.world.tick, character: ch, presence: this.others(c) }, reqId);
    }
    const i = e.info;
    this.send(c, 'snapshot', { tick: this.world.tick, live: true, character: { id, name: i.name, body: i.body, appearance: i.appearance, startingTown: i.town, title: i.title },
      presence: this.others(c), you: this.world.selfPayload(a), doors: this.world.doorsShut(a.realmId), tiles: this.world.tilesOf(a.realmId), fixtures: this.world.fixturesUsed(a.realmId), gates: this.world.gatesOpen(a.realmId), fields: this.world.fieldsStanding(a.realmId), houses: this.world.housesStanding(a.realmId) }, reqId);
    this.world.sendInventory(id);
    this.world.reannounce(id);
  }

  /* One character per connection (SF-QA-004): the connection is marked as joining before the snapshot is awaited, so a second
     hello sent before the first one finishes is refused instead of attaching a second character to the same socket. The mark is
     cleared whatever happens; nothing is attached if the socket closed or the character was deleted meanwhile. */
  private async hello(c: Conn, characterId: string, reqId?: string) {
    if (c.characterId || c.joining) return this.error(c, 'already_joined', 'This connection already plays a character.', reqId);
    c.joining = characterId;
    let ch: Awaited<ReturnType<Characters['snapshot']>> = null, fresh = false;
    let greenhand: unknown;   // the account's Greenhand standing (shared/greenhand.js), read with the character
    let guide = false, failed: Error | null = null;   // guide: UOR-9c, the account is a guide; failed: the database did not answer
    try {
      /* SF-QA-018: a character out of the world is read only after its own writes are in; if it leaves the world while it is
         being read (grace over, another character of the account), the read is repeated after that save */
      for (let i = 0; i < 3 && !fresh; i++) {
        const gen = this.removals.get(characterId) || 0;
        if (!this.world.actors.has(characterId) && !(await this.settled(characterId))) break;
        ch = await this.chars.snapshot(c.accountId, characterId, { quarantine: !this.fenced && !this.world.actors.has(characterId) });   // MP-02-05: a load into play sets bad stored items aside (never by a replaced process)
        if (ch && this.ledger && !this.world.actors.has(characterId)) await this.recallRequests(characterId);
        if (ch && !this.world.actors.has(characterId)) { greenhand = await this.chars.greenhandOf(c.accountId); if (this.guides) guide = await this.guides.isGuide(c.accountId); }
        if (ch && i === 0) this.setMute(c.accountId, await this.sessions.muteOf(c.accountId));   // PL-11-01: a mute put on from another process is read at the join   // the account's Greenhand standing, after the account's other writes (a character still in the world keeps its live one)
        fresh = (this.removals.get(characterId) || 0) === gen;
      }
    } catch (e) { failed = e as Error; } finally { c.joining = null; }
    if (c.closed || c.socket.readyState !== 1) return;   // closed (or closing: kicked, signed out, character deleted) while loading
    if (failed) { c.log.error({ err: failed.message, character: characterId }, 'character could not be read'); this.error(c, 'try_later', 'Your character could not be loaded just now. Trying again…', reqId); return this.close(c, P.CLOSE.TRY_LATER, 'character not loaded', true); }
    if (this.fenced) return this.refuseFenced(c, reqId);   // replaced while the character was being read
    if (!fresh) { c.log.warn({ character: characterId }, 'character not saved yet'); this.error(c, 'try_later', 'Your character is still being saved. Try again in a moment.', reqId); return this.close(c, P.CLOSE.TRY_LATER, 'character still saving', true); }
    if (!ch) { this.error(c, 'not_found', 'Character not found.', reqId); return this.close(c, P.CLOSE.FORBIDDEN, 'not your character', true); }
    if (this.fenceOf(ch.realmId) === false) { this.error(c, 'try_later', 'This realm is not served here right now. Try again in a moment.', reqId); return this.close(c, P.CLOSE.TRY_LATER, 'realm not served', true); }
    // one character per account per realm: another character of this account in the same realm is taken over
    for (const e of [...this.presence.values()]) if (e.accountId === c.accountId && e.realmId === ch.realmId && e.characterId !== characterId) {
      /* D-05: a character that does not rest safely cannot be swapped out of the world: it lingers (or plays) until its time is up */
      const stays = this.lingerOn && (e.conn ? !this.world.restOf(e.characterId) : !!e.lingering);
      if (stays) {
        const left = e.conn ? this.cfg.logoutLingerMs / 1000 : ((e.leaveAt || 0) - Date.now()) / 1000;
        return this.error(c, 'in_world', e.conn ? `${e.info.name} is in the world. Leave with ${e.info.name} first: inside an inn, or by your own secure camp with a bedroll, it leaves at once; anywhere else it stays for ${Math.round(this.cfg.logoutLingerMs / 60000)} minutes.` : lingerLine(e.info.name, left), reqId);
      }
      if (e.conn) { e.conn.noGrace = true; this.kick(e.conn, 'another_character'); }
      this.removeEntry(e);
    }
    let e = this.presence.get(characterId); let resumed = false;
    const info = P.presenceOf({ id: ch.id, name: ch.name, body: ch.body, appearance: ch.appearance, startingTown: ch.startingTown, title: ch.title });
    if (e) {
      if (e.graceTimer) { clearTimeout(e.graceTimer); e.graceTimer = null; e.lingering = false; e.leaveAt = undefined; resumed = true; this.counters.reconnects++; }
      if (e.ended) { const gh = this.world.actors.get(characterId)?.gh; if (gh && GH.active(gh)) void this.steps?.resumed(e.accountId, e.ended); e.ended = undefined; }
      if (e.conn && e.conn !== c) { this.counters.takeovers++; const old = e.conn; e.conn = null; this.kick(old, 'taken_over'); resumed = true; }
      e.conn = c; e.info = info;
    } else {
      e = { characterId, accountId: c.accountId, realmId: ch.realmId, conn: c, info, graceTimer: null, pos: null, chat: CHAT.limiter(), since: Date.now() };
      this.presence.set(characterId, e);
      this.broadcast(ch.realmId, 'presence.join', { character: info }, characterId);
    }
    c.characterId = characterId; c.realmId = ch.realmId; c.lined = false; this.line.entered(c.accountId);
    const rc = this.chars.rulesCharacter(ch); const ctx = MV.ctxFor(this.chars.SF, rc);
    rc.quests = cleanQuests(this.world.quests, ch.quests);
    rc.wo = cleanWorkOrders((ch as any).workOrders);   // QA-013: the hour each craft's work order was taken (saved with the order item)   // MP-05-10: the saved quest state, the build's quests only
    rc.deeds = this.chars.SF.DEEDS.clean((ch as any).deeds); rc.honour = (ch as any).honour ?? null;   // what it has done, and the title it wears for it
    const { actor, resumed: inWorld } = this.world.add({ characterId, accountId: c.accountId, realmId: ch.realmId, ctx, stam: ch.vitals.stam, greenhand, guide, guest: c.guest,
      ch: rc, hp: ch.vitals.hp, mana: ch.vitals.mana, ghost: !!ch.ghost, bound: ch.boundShrine, pets: ch.pets, law: (ch as any).law,
      position: ch.position, info: { characterId, name: ch.name, body: ch.body, appearance: ch.appearance, title: ch.title, town: ch.startingTown, equip: wornOf(ch) } });
    if (this.watch) this.watch.entered(c.accountId, c.ip, characterId);   // PL-03-06: accounts per address (hashed)
    if (!resumed) void this.guests?.saw(c.accountId, c.ip);   // auth/guests.ts: no new guests from a banned player's address
    this.world.bannerAddress(characterId, c.ip);   // BW-05: the anti-farm address rule (hashed; never kept in the clear)
    const t = this.world.terrain!;
    if (actor.hotbar) ch.hotbar = actor.hotbar;
    if (actor.kit) (ch as any).kit = actor.kit;   // the live list, when its last change is not written yet
    if (actor.locks) (ch as any).statLocks = { ...actor.locks };
    if (!actor.ignores) actor.ignores = cleanIgnores((ch as any).ignores, characterId);   // MP-08a: the saved list; back in the world: the live one
    (ch as any).ignores = actor.ignores;
    delete (ch as any).law;   // the PvP law: counts are the server's; the page hears its notoriety (you.noto), never the numbers
    if (actor.ch) ch.quests = actor.ch.quests || {};   // MP-05-10: the live quest state (back in the world before its last write: memory's)
    if (actor.ch) { (ch as any).deeds = actor.ch.deeds; ch.title = this.chars.SF.CREATION.title(actor.ch); }   // the live ones too
    if (inWorld && actor.pets) ch.pets = this.world.petRows(actor);   // MP-05-07: the live pets, not the last written rows   // MP-05-03b: back in the world before its last hotbar was written: the live one
    this.send(c, 'welcome', { protocol: P.PROTOCOL_VERSION, tick: this.world.tick, tickMs: P.TICK_MS, serverAuthoritative: false, release: { build: this.release.build, protocol: this.release.protocol, rules: this.release.rules, world: this.release.world, commit: this.release.commit }, authoritative: { movement: true, creatures: !!this.world.clockInfo(), combat: this.world.combatOn, items: this.world.combatOn, economy: this.world.economyOn, magic: this.world.magicOn, gathering: this.world.gatherOn, crafting: this.world.craftOn, chests: this.world.chestsOn, pets: this.world.petsOn, stealth: this.world.stealthOn, lore: this.world.loreOn, track: this.world.trackOn, locks: this.world.locksOn, bard: this.world.bardOn, theft: this.world.theftOn, ships: this.world.shipsOn, voyages: this.world.voyagesOn, trade: this.world.tradeOn, pvp: this.world.combatOn, party: true, guild: true, banner: true, board: this.world.boardsOn, kit: this.world.combatOn && this.world.economyOn }, clock: this.world.clockInfo(), hearthwake: { on: this.world.hearthwakeOn(), mode: this.world.hearthwakeMode }, gmdecor: this.world.gmDecorOf(actor.realmId), weather: { now: Date.now(), v: WX.VERSION },
      notice: NOTICE, givers: this.world.givers(), teachers: this.world.teachers(), resumed: resumed || inWorld, character: Array.isArray((ch as any).items) ? Object.assign({}, ch, { items: (ch as any).items.map((i: any) => Object.assign({}, i, { props: shownProps(this.chars.SF, i.itemDef, i.props, characterId) })) }) : ch, presence: this.others(c),
      world: { hash: t.hash, W: t.world.W, H: t.world.H, step: MV.STEP, viewRadius: this.world.viewRadius, wades: this.world.wades }, you: this.world.selfPayload(actor), doors: this.world.doorsShut(ch.realmId), tiles: this.world.tilesOf(ch.realmId), fixtures: this.world.fixturesUsed(ch.realmId), gates: this.world.gatesOpen(ch.realmId), fields: this.world.fieldsStanding(ch.realmId), houses: this.world.housesStanding(ch.realmId) }, reqId, true);
    this.world.sendInventory(characterId);   // after the welcome: the live items (Server Items v1)
    this.world.welcomeBack(characterId);   // what works on the character now: a page that reloaded, or one that outlived a server restart, shows the rest no longer
    this.world.sendGuild(characterId);   // MP-08c: your guild (or none)
    this.world.sendParty(characterId);   // back within the grace, or a reloaded page: the party it is still in (or none)
    this.world.sendBodies(characterId);   // where its own body lies, if one does
    this.world.sendHouseThings(characterId);   // and the furniture of the house it stands in
    this.world.welcomeBanner(characterId);   // BW-03: your standing in the banner war (and what changed while you were away)
    this.world.welcomeWarband(characterId);
    this.world.welcomeDeeds(characterId);
    this.world.welcomeStandards(characterId);   // BW-06: where the four town standards are
    if (this.houseStore && actor.houseAway === undefined) {   // MP-08h-02: the account's houses in other realms (one per account, H-2); placing waits for this
      const store = this.houseStore; store.elsewhere(c.accountId, ch.realmId).then(n => this.world.setHouseAway(characterId, n), e => this.log.warn({ err: (e as Error).message, character: characterId }, 'reading the account\'s houses failed; placing a house waits for the next join'));
    }
    c.log.info({ character: characterId, resumed }, 'joined lobby');
    /* the ping and the count of newcomers read whether the account has played before, so the character is marked as played after they have looked */
    const looked = !resumed && !inWorld ? Promise.all([this.alerts?.entered(c.accountId, ch.name), this.steps?.entered(c.accountId)]) : Promise.resolve();
    looked.then(() => this.chars.markPlayed(characterId)).catch(() => {});
  }

  /* Overhead chat (v0.59): the server cleans the text, applies the per-character limit and sends the line to the speaker and to
     everyone in the realm within CHAT.RANGE tiles. Positions come from the movement system (setPosition); until a character
     has one (the alpha lobby has no world), a line is shown to its speaker only — never broadcast realm-wide. */
  private say(c: Conn, raw: string, reqId?: string) {
    const e = c.characterId ? this.presence.get(c.characterId) : null; if (!e) return;
    const t = CHAT.clean(raw); if (!t) return this.error(c, 'bad_payload', 'Nothing to say.', reqId);
    if (GH.isRenounce(t) && this.world.actors.has(e.characterId)) { this.world.renounceGreenhand(e.characterId); const ra = this.world.actors.get(e.characterId)!; if (ra.gh && !GH.active(ra.gh)) void this.persist([ra]); return; }   /* W4 QA: a revoked status is written at once, not with the 30 s save (a crash in between brought the Greenhand back) */   // the Greenhand renouncing line: said twice, so heard before the repeat guard; the world answers the speaker alone
    const mute = this.muted(c.accountId);
    if (mute) {   // PL-11-01: a muted account is heard by nobody; an order to the tillerman of its own ship is still obeyed (at the usual pace), silently
      if (this.world.actors.has(e.characterId) && this.world.shipOrderIn(e.characterId, t) && Date.now() - (this.shipOps.get(e.characterId) ?? 0) >= SHIPS.opPaceMs) { this.shipOps.set(e.characterId, Date.now()); this.world.shipHears(e.characterId, t); return; }
      return this.error(c, 'muted', mute, reqId);
    }
    /* UOR-6: an order said aloud to the tillerman of the ship you stand on is obeyed and heard by those near, and is never held back
       as a repeat ("Forward one" said twice); the speech rate limit still holds (security review), and ship commands keep their pace */
    const order = this.world.actors.has(e.characterId) && this.world.shipOrderIn(e.characterId, t);
    const r = e.chat.take(Date.now(), t, order);
    if (r.ok && order && Date.now() - (this.shipOps.get(e.characterId) ?? 0) >= SHIPS.opPaceMs) { this.shipOps.set(e.characterId, Date.now()); this.world.shipHears(e.characterId, t); }
    if (!r.ok) { this.counters.refused++; return this.error(c, r.reason === 'repeat' ? 'repeated' : 'rate_limited', r.reason === 'repeat' ? 'You just said that.' : 'You are speaking too fast.', reqId); }
    const sa = this.world.actors.get(e.characterId), line = { characterId: e.characterId, name: sa ? shownName(sa.mg as Guise, e.info.name) : e.info.name, t, ms: Math.round(CHAT.seconds(t) * 1000) };
    this.send(c, 'say', line);
    const heard: Heard = { at: Date.now(), id: e.characterId, name: line.name, t };   // MP-08d: what each page was shown, for a help page
    hear(e.heard || (e.heard = []), heard, heard.at);
    if (/\bguards?\b/i.test(t) && this.world.actors.has(e.characterId)) this.world.cry(e.characterId);   // MP-04-03: "Guards!" brings the watch for a grey or red in sight (src/law.js lawCallOut)
    const at = (o: { characterId: string; pos: { x: number; y: number } | null }) => { const a = this.world.actors.get(o.characterId); return a ? { x: a.s.x, y: a.s.y } : o.pos; };   // the shared world's positions (v0.47), else setPosition
    /* anticheat audit 2026-12-18 (PL-05 O-07): a ghost's words reach the living only as moans, as offline (src/game.js ghostSpeech),
       unless the listener is a ghost too or has Spirit Speak open. The words never leave the server for them, so no client can
       read a dead scout's report; the speaker still sees its own line */
    const ghost = !!(sa && sa.ghost), moan = ghost ? { ...line, t: GHOST_MOANS[t.length % GHOST_MOANS.length], ms: 1500 } : line;
    const hearsDead = (id: string) => { const la = this.world.actors.get(id); return !!la && (la.ghost || (la.spiritUntil || 0) > this.world.now); };
    const moanHeard: Heard = { ...heard, t: moan.t };
    const here = at(e); for (const o of this.presence.values()) if (o !== e && o.realmId === e.realmId && o.conn && CHAT.inRange(here, at(o)) && !ignores(this.world.actors.get(o.characterId)?.ignores, e.characterId)) { const clear = !ghost || hearsDead(o.characterId); this.send(o.conn, 'say', clear ? line : moan); hear(o.heard || (o.heard = []), clear ? heard : moanHeard, heard.at); }   // MP-08a: not to those ignoring the speaker
  }
  /* MP-08a: ignore { op, id }. The other character must be in this realm now (the presence list everyone here sees) to be added;
     anyone on the list can be taken off. The list lives on the world actor and is written with the next position save. */
  private ignore(c: Conn, op: 'add' | 'remove', id: string, reqId?: string) {
    const a = c.characterId ? this.world.actors.get(c.characterId) : null;
    const refuse = (reason: string) => { this.world.metrics.reject('refused:ignore'); this.send(c, 'combat', { k: 'refused', what: 'ignore', reason }, reqId, true); };
    if (!a || !c.characterId) return refuse('Not in the world.');
    const o = this.presence.get(id), who = o && o.realmId === c.realmId ? { id, name: o.info.name } : null;
    const r = changeIgnores(a.ignores || [], op, c.characterId, who, id);
    if ('why' in r) return refuse(r.why);
    a.ignores = r.list; a.dirty = true;
    this.send(c, 'combat', { k: 'ignore', list: r.list, msg: r.msg }, reqId, true);
  }
  /* ---------- MP-08d: the help menu (world/help.ts, gm/pages.ts, docs/server/HELP.md) ----------
     help { op: 'page', cat, text, about? } files a page with a snapshot of the moment; 'cancel' withdraws it; 'status' asks for it;
     'stuck' starts the self-help journey to the nearest town (stand still HELP.stuckWaitS s), 'stop' gives it up. The player hears
     combat { k: 'help', ph, ... }; a refusal is combat { k: 'refused', what: 'help', reason }. One help request per character is
     handled at a time (the database calls are awaited); a second one meanwhile is refused as busy. */
  private helpBusy = new Set<string>();
  private stuck = new Map<string, { timer: NodeJS.Timeout; x: number; y: number; realmId: string; until: number; combat: number }>();
  private async help(c: Conn, p: { op: string; cat?: string; text?: string; about?: string }, reqId?: string) {
    const id = c.characterId!, e = this.presence.get(id);
    const refuse = (reason: string) => { this.world.metrics.reject('refused:help'); this.send(c, 'combat', { k: 'refused', what: 'help', reason }, reqId, true); };
    if (!e || e.conn !== c) return refuse('Not in the world.');
    if (p.op === 'status') this.world.helpOpened(id);   // Stage 8 starter lesson: Where to Turn (the Help page opened)
    if (!this.pages) return refuse('Game Masters cannot be paged on this server.');
    if (p.op === 'stop') { if (!this.stopStuck(id, 'You stay where you are.')) refuse('You are not waiting to be helped to a town.'); return; }
    if (this.helpBusy.has(id)) return refuse('Your last help request is still being handled.');
    this.helpBusy.add(id);
    try {
      if (p.op === 'status') return this.send(c, 'combat', { k: 'help', ph: 'page', page: pageView(await this.pages.openOf(id)) }, reqId, true);
      if (p.op === 'cancel') {
        const r = await this.pages.cancel(id); if (!r) return refuse('You have no page waiting.');
        this.log.info({ character: id, page: Number(r.id) }, 'help page cancelled');
        return this.send(c, 'combat', { k: 'help', ph: 'page', page: null, msg: 'Your page is withdrawn.' }, reqId, true);
      }
      if (p.op === 'stuck') return await this.startStuck(c, e, reqId);
      /* page: the snapshot is taken now, from the live world (where the character stands, who is near, what its page was shown) */
      const now = Date.now(), cat = String(p.cat), text = cleanText(p.text, HELP.textMax), about = p.about ? p.about.toLowerCase() : null;
      const o = about ? this.presence.get(about) : null, aboutKnown = !!o && o.realmId === e.realmId;
      const cheap = pageRefusal({ cat, text, about, self: id, aboutKnown }, false, [], now); if (cheap) return refuse(cheap);   // no database read for a page refused on its face
      const why = pageRefusal({ cat, text, about, self: id, aboutKnown }, !!(await this.pages.openOf(id)), await this.pages.recent(e.accountId), now);
      if (why) return refuse(why);
      const a = this.world.actors.get(id), at = a ? { x: a.s.x, y: a.s.y, sect: a.s.sect ?? 0 } : e.pos ? { x: e.pos.x, y: e.pos.y, sect: 0 } : null;
      const near: { id: string; name: string; d: number }[] = [];
      if (at) for (const n of this.presence.values()) { if (n === e || n.realmId !== e.realmId) continue; const b = this.world.actors.get(n.characterId), q = b ? { x: b.s.x, y: b.s.y } : n.pos; if (!q) continue; const d = Math.hypot(q.x - at.x, q.y - at.y); if (d <= 24) near.push({ id: n.characterId, name: n.info.name, d: Math.round(d * 10) / 10 }); }
      near.sort((x, y) => x.d - y.d); near.length = Math.min(near.length, 20);
      const row = await this.pages.create({ realmId: e.realmId, accountId: e.accountId, characterId: id, characterName: e.info.name, category: cat, text, aboutId: aboutKnown ? about : null, aboutName: aboutKnown ? o!.info.name : null,
        x: at ? Math.round(at.x * 100) / 100 : null, y: at ? Math.round(at.y * 100) / 100 : null, sect: at ? at.sect : null, context: Object.assign({ near, ghost: !!(a && a.ghost) }, cat === 'harass' ? { heard: heardFor(e.heard, now) } : {}) });   // the lines seen go with a report only (the page says so)
      if (!row) return refuse('You already have a page waiting. Cancel it first, or wait for a Game Master.');
      this.counters.helpPages++; this.log.info({ character: id, page: Number(row.id), cat }, 'help page filed');
      this.send(c, 'combat', { k: 'help', ph: 'page', page: pageView(row), msg: cat === 'harass' ? 'Your report is with the Game Masters. Thank you.' : 'Your page is with the Game Masters. Keep playing: you will be told when one has it.' }, reqId, true);
    } catch (err) {
      this.log.error({ err: (err as Error).message, character: id }, 'a help request failed');
      refuse('The help desk could not be reached. Try again in a moment.');
    } finally { this.helpBusy.delete(id); }
  }
  /* the self-help journey: checked now, then the character must stand still, stay out of combat and stay innocent for the wait */
  private async startStuck(c: Conn, e: Entry, reqId?: string) {
    const id = e.characterId, refuse = (reason: string) => { this.world.metrics.reject('refused:help'); this.send(c, 'combat', { k: 'refused', what: 'help', reason }, reqId, true); };
    if (this.stuck.has(id)) return refuse('You are already waiting to be helped to a town.');
    if (this.world.standardBound(id)) return refuse('You bear a town\'s standard: no one helps you to town with it.');   // BW-06 (security review M5)
    const st = this.world.helpState(id);
    const why = stuckRefusal(st ? Object.assign({ inWorld: true }, st) : { inWorld: false, ghost: false, criminal: false, sinceCombatS: 0, rooted: false }, await this.pages!.lastStuck(e.accountId), Date.now());
    if (why) return refuse(why);
    if (this.stuck.has(id) || this.presence.get(id) !== e || e.conn !== c) return;   // given up, or gone, while the database answered
    const until = Date.now() + HELP.stuckWaitS * 1000;
    const timer = setInterval(() => { void this.stuckTick(id); }, 1000); timer.unref?.();
    this.stuck.set(id, { timer, x: st!.x, y: st!.y, realmId: st!.realmId, until, combat: st!.lastCombat });
    this.send(c, 'combat', { k: 'help', ph: 'stuck', left: HELP.stuckWaitS, msg: `Stand still for ${HELP.stuckWaitS} seconds and you will be helped to the nearest town.` }, reqId, true);
  }
  private stopStuck(id: string, msg: string | null): boolean {
    const w = this.stuck.get(id); if (!w) return false;
    clearInterval(w.timer); this.stuck.delete(id);
    if (msg) this.toChar(id, { k: 'help', ph: 'stopped', msg });
    return true;
  }
  private async stuckTick(id: string) {
    try { await this.stuckStep(id); }
    catch (err) { this.log.error({ err: (err as Error).message, character: id }, 'the self-help journey failed'); this.stopStuck(id, 'The journey to town could not be made. Page a Game Master.'); }
  }
  private async stuckStep(id: string) {
    const w = this.stuck.get(id); if (!w) return;
    const st = this.world.helpState(id), e = this.presence.get(id);
    if (!st || !e || !e.conn || st.realmId !== w.realmId) return this.stopStuck(id, null);
    if (Math.hypot(st.x - w.x, st.y - w.y) > HELP.stuckMoveTiles) return this.stopStuck(id, 'You moved. The journey to town is off.');
    if (st.lastCombat !== w.combat) return this.stopStuck(id, 'You were in a fight. The journey to town is off.');
    if (st.criminal) return this.stopStuck(id, 'You are a criminal now. The journey to town is off.');
    if (Date.now() < w.until) return;
    clearInterval(w.timer); this.stuck.delete(id);
    const again = stuckRefusal(Object.assign({ inWorld: true }, st), null, Date.now()) || (this.world.standardBound(id) ? 'You bear a town\'s standard: no one helps you to town with it.' : null);   // everything but the limit again, at the moment of the move (rooted, too heavy; BW-06: a standard taken up meanwhile)
    if (again) return this.toChar(id, { k: 'help', ph: 'stopped', msg: again });
    const town = this.world.helpTownOf(id); if (!town) return this.toChar(id, { k: 'help', ph: 'stopped', msg: 'No town could be found. Page a Game Master.' });
    /* the record first: it is the 6-hour limit, so no journey is made that could not be counted */
    try { await this.pages!.selfHelp({ realmId: e.realmId, accountId: e.accountId, characterId: id, characterName: e.info.name, x: Math.round(w.x * 100) / 100, y: Math.round(w.y * 100) / 100, sect: st.sect }, town.name); }
    catch (err) { this.log.error({ err: (err as Error).message, character: id }, 'the self-help journey could not be recorded'); return this.toChar(id, { k: 'help', ph: 'stopped', msg: 'The help desk could not be reached. Try again in a moment.' }); }
    const s2 = this.world.helpState(id);
    if (!s2 || Math.hypot(s2.x - w.x, s2.y - w.y) > HELP.stuckMoveTiles || !this.world.helpMove(id, town.x, town.y)) return this.toChar(id, { k: 'help', ph: 'stopped', msg: 'The journey to town is off.' });
    this.counters.helpStuck++; this.log.info({ character: id, town: town.name }, 'help: self-help journey to a town');
    this.toChar(id, { k: 'help', ph: 'sent', msg: `You are helped to ${town.name}.` });
  }
  /* ---------- UOR-9c: Greenhand guides (world/guides.ts, gm/guides.ts, docs/server/GUIDES.md) ----------
     guide { op: 'call', text } (a Greenhand), 'cancel', 'status'; a guide: 'take' { id }, 'goto', 'return', 'done'. Everyone it
     concerns hears combat { k: 'guide', ph: 'state', ... } with their whole state; a refusal is combat { k: 'refused', what: 'guide' }. */
  private guidesIn(realmId: string) { return [...this.presence.values()].filter(n => n.realmId === realmId && n.conn && this.world.actors.get(n.characterId)?.guide); }
  /* where a Greenhand stands, for a guide: the point and the nearest town's name */
  private guideWhere(gh: string) { const f = this.world.guideFacts(gh); if (!f) return null; const t = this.world.helpTownOf(gh); return { x: f.x, y: f.y, near: t ? t.name : '' }; }
  private guideState(id: string, msg?: string, reqId?: string) {
    const e = this.presence.get(id); if (!e || !e.conn) return;
    const now = Date.now(), a = this.world.actors.get(id), me = !!(a && a.guide), D = this.guideDesk;
    const held = D.heldBy(id), back = D.backOf(id, now), w = held ? this.guideWhere(held.gh) : null;
    const out: Record<string, unknown> = { k: 'guide', ph: 'state', me, call: callView(D.callOf(id), now), guides: this.guidesIn(e.realmId).filter(n => n.accountId !== e.accountId).length };
    if (me) {
      out.calls = D.open(e.realmId).filter(c => c.ghAccount !== e.accountId).map(c => listView(c, this.guideWhere(c.gh), now));
      out.held = held ? { id: held.id, name: held.ghName, text: held.text, went: held.went, ...(w ? { at: [Math.round(w.x * 10) / 10, Math.round(w.y * 10) / 10], near: w.near } : {}) } : null;
    }
    if (back) out.back = Math.max(0, Math.ceil((back.until - now) / 1000));
    if (msg) out.msg = msg;
    this.send(e.conn, 'combat', out, reqId, true);
  }
  /* every guide in the realm sees the list change (a handful of characters: guides are appointed one by one) */
  private guidesTell(realmId: string, msg?: string, except?: string) { for (const n of this.guidesIn(realmId)) if (n.characterId !== except) this.guideState(n.characterId, msg); }
  private guide(c: Conn, p: { op: string; text?: string; id?: number }, reqId?: string) {
    const id = c.characterId!, e = this.presence.get(id), D = this.guideDesk, now = Date.now();
    const refuse = (reason: string) => { this.world.metrics.reject('refused:guide'); this.send(c, 'combat', { k: 'refused', what: 'guide', reason }, reqId, true); };
    if (!e || e.conn !== c) return refuse('Not in the world.');
    if (!this.guides) return refuse('There are no guides on this server.');
    const f = this.world.guideFacts(id);
    if (p.op === 'status') return this.guideState(id, undefined, reqId);
    if (p.op === 'call') {
      const why = callRefusal(f, !!D.callOf(id), D.recent(id, now), now); if (why) return refuse(why);
      const text = cleanText(p.text, GUIDE.textMax);
      const call = D.call({ realmId: e.realmId, gh: id, ghAccount: e.accountId, ghName: e.info.name, text }, now);
      this.counters.guideCalls++; this.log.info({ character: id, call: call.id }, 'guide: a Greenhand called');
      this.guideState(id, 'Your call is out. Keep playing; you will be told who is coming. It waits a quarter of an hour; you can also page a Game Master.', reqId);
      const where = this.guideWhere(id);
      this.guidesTell(e.realmId, `A Greenhand asks for a guide: ${e.info.name}${where && where.near ? ' near ' + where.near : ''}. Open Help to answer.`, id);
      return;
    }
    if (p.op === 'cancel') {
      const call = D.callOf(id); if (!call) return refuse(GUIDE_LINES.noCall);
      D.end(call); this.guideState(id, 'Your call is withdrawn.', reqId);
      if (call.guide) this.guideState(call.guide, `${call.ghName} no longer needs a guide.`);
      this.guidesTell(e.realmId, undefined, call.guide || undefined);
      return;
    }
    const gw = guideRefusal(f); if (gw) return refuse(gw);
    if (p.op === 'take') {
      const r = D.take(Number(p.id), { id, account: e.accountId, name: e.info.name, realmId: e.realmId });
      if ('why' in r) return refuse(r.why);
      this.log.info({ character: id, call: r.id, greenhand: r.gh }, 'guide: a call taken');
      this.guideState(r.gh, `${e.info.name}, a guide, is on the way. Their name is marked as a guide's.`);
      this.guideState(id, `You guide ${r.ghName}. Walk to them, or step to their side once.`, reqId);
      this.guidesTell(e.realmId, undefined, id);
      return;
    }
    if (p.op === 'done') {
      const held = D.heldBy(id); if (!held) return refuse(GUIDE_LINES.noHeld);
      D.end(held); this.guideState(id, `Thank you for guiding ${held.ghName}.`, reqId);
      this.guideState(held.gh, `${e.info.name} has finished guiding you. Call again whenever you need a hand.`);
      this.guidesTell(e.realmId, undefined, id);
      return;
    }
    if (p.op === 'goto') {
      const held = D.heldBy(id); if (!held) return refuse(GUIDE_LINES.noHeld);
      if (held.went) return refuse(GUIDE_LINES.wentAlready);
      if (D.stepsOf(e.accountId, now) >= GUIDE.stepsPerHour) return refuse(GUIDE_LINES.stepsHour);
      const to = this.world.guideFacts(held.gh); if (!to) return refuse(GUIDE_LINES.gone);
      const why = stepRefusal(f!, to) || this.world.guideHouseRefusal(id, to.x, to.y); if (why) return refuse(why);
      const from = { realmId: e.realmId, x: f!.x, y: f!.y, until: now + GUIDE.returnMs };
      if (!this.world.helpMove(id, to.x + 0.8, to.y + 0.8)) return refuse(GUIDE_LINES.noPlace);
      D.stepped(held, from, now); this.counters.guideSteps++;
      this.log.info({ character: id, call: held.id, greenhand: held.gh }, 'guide: stepped to a Greenhand');
      void this.guides.note(e.accountId, 'guide.goto', { characterId: id, greenhand: held.gh, call: held.id, from: [Math.round(from.x), Math.round(from.y)], to: [Math.round(to.x), Math.round(to.y)] }).catch(err => this.log.warn({ err: (err as Error).message }, 'guide step audit failed'));
      this.guideState(id, `You step to ${held.ghName}'s side. You may step back within ${Math.round(GUIDE.returnMs / 60000)} minutes.`, reqId);
      this.guideState(held.gh, `${e.info.name}, your guide, is beside you.`);
      return;
    }
    if (p.op === 'return') {
      const back = D.backOf(id, now); if (!back || back.realmId !== e.realmId) return refuse(GUIDE_LINES.noReturn);
      const why = stepRefusal(f!, null) || this.world.guideHouseRefusal(id, back.x, back.y); if (why) return refuse(why);
      if (!this.world.helpMove(id, back.x, back.y)) return refuse(GUIDE_LINES.noPlace);
      D.backs.delete(id); this.counters.guideSteps++;
      void this.guides.note(e.accountId, 'guide.return', { characterId: id, to: [Math.round(back.x), Math.round(back.y)] }).catch(err => this.log.warn({ err: (err as Error).message }, 'guide step audit failed'));
      this.guideState(id, 'You step back to where you were.', reqId);
      return;
    }
  }
  /* a character leaves the world (or its player is gone): its call ends, the call it guides waits again */
  private guideLeave(id: string) {
    const e = this.presence.get(id), realm = e ? e.realmId : null;
    const { ended, released } = this.guideDesk.leave(id);
    if (ended && ended.guide) this.guideState(ended.guide, `${ended.ghName} has left the world. The call is over.`);
    if (released) this.guideState(released.gh, 'Your guide has left the world. Your call waits for another guide.');
    if ((ended || released) && realm) this.guidesTell(realm, undefined, id);
  }
  private guideExpire() {
    const gone: GuideCall[] = this.guideDesk.expire(Date.now()); const realms = new Set<string>();
    for (const c of gone) { realms.add(c.realmId); this.guideState(c.gh, 'No guide could come in time. Your call has ended; call again or page a Game Master.'); if (c.guide) this.guideState(c.guide, `The call from ${c.ghName} has ended.`); }
    for (const r of realms) this.guidesTell(r);
  }
  /* gm/guides.ts: a Game Master changed an account's standing. A revoked guide lets go of the call it held. */
  setGuide(accountId: string, on: boolean): number {
    const n = this.world.setGuide(accountId, on);
    for (const e of this.presence.values()) if (e.accountId === accountId) {
      if (!on) { const held = this.guideDesk.heldBy(e.characterId); if (held) { this.guideDesk.release(held); this.guideState(held.gh, 'Your guide was called away. Your call waits for another guide.'); } }
      this.guideState(e.characterId);
      this.guidesTell(e.realmId, undefined, e.characterId);
    }
    return n;
  }
  /* GM side (gm/pages.ts) */
  noticeList(realm: string) { return this.world.gmNotices(realm); }   // UOR-9b: gm/notices.ts
  noticeRemove(realm: string, id: number) { return this.world.gmNoticeRemove(realm, id); }
  heraldList(realm: string) { return this.world.gmHeralds(realm); }   // SBX-7: gm/heralds.ts
  heraldRemove(realm: string, id: number) { return this.world.gmHeraldRemove(realm, id); }
  helpNotice(characterId: string, payload: Record<string, unknown>) { const e = this.presence.get(characterId); if (!e || !e.conn) return false; this.send(e.conn, 'combat', payload, undefined, true); return true; }
  /* move the GM's own character in play (an account plays one character at a time) to a point in the same realm */
  gmGoto(accountId: string, realmId: string, x: number, y: number): string | null {
    const e = [...this.presence.values()].find(n => n.accountId === accountId && n.conn);
    if (!e || !this.world.actors.has(e.characterId)) return 'Enter the world with one of your characters first.';
    if (e.realmId !== realmId) return 'Your character is in another realm.';
    return this.world.helpMove(e.characterId, x, y) ? null : 'There is no place to stand there.';
  }
  /* SBX-8: the GM's own character in play (an account plays one character at a time): where it stands, for "here" */
  gmSelf(accountId: string): { characterId: string; realmId: string; x: number; y: number } | null {
    const e = [...this.presence.values()].find(n => n.accountId === accountId && n.conn); const a = e && this.world.actors.get(e.characterId);
    return a ? { characterId: a.characterId, realmId: a.realmId, x: a.s.x, y: a.s.y } : null;
  }
  get gmEvents() { return this.world.gmEvents; }   // SBX-8: the live events (gm/eventroutes.ts)
  gmKnownSpecies(type: string) { return this.world.knownSpecies(type); }
  gmHueFits(type: string, hue: string) { return this.world.hueFits(type, hue); }   // owner 12-19: a rare coat for an event
  gmChest(...a: Parameters<World['gmChest']>) { return this.world.gmChest(...a); }
  gmHide(accountId: string, on: boolean): string | null { const me = this.gmSelf(accountId); return me ? this.world.gmHide(me.characterId, on) : 'Enter the world with one of your characters first.'; }
  helpUnstick(characterId: string): { town: string } | { why: string } {
    if (!this.world.actors.has(characterId)) return { why: 'That character is not in the world now.' };
    this.stopStuck(characterId, null);
    const to = this.world.helpTown(characterId); if (!to) return { why: 'No town could be found.' };
    this.toChar(characterId, { k: 'help', ph: 'sent', msg: `A Game Master helps you to ${to.town}.` });
    return to;
  }
  /* called by the movement system when a character moves (tiles) */
  setPosition(characterId: string, x: number, y: number) { const e = this.presence.get(characterId); if (e) e.pos = { x, y }; }

  private others(c: Conn) { return [...this.presence.values()].filter(e => e.realmId === c.realmId && e.characterId !== c.characterId).map(e => Object.assign({ connected: !!e.conn }, e.info)); }

  private onClose(c: Conn, code: number, reason = '') {
    if (c.closed && !this.conns.has(c)) return;
    c.closed = true; this.conns.delete(c); this.counters.closed++; if (c.lined) { c.lined = false; this.line.closed(c.accountId); } if (c.helloTimer) { clearTimeout(c.helloTimer); c.helloTimer = null; }
    c.log.info({ code }, 'ws closed');
    const e = c.characterId ? this.presence.get(c.characterId) : null;
    if (!e || e.conn !== c) return;                        // taken over, or never joined
    e.ended = endOf(c, code, reason, !!this.steps?.brokeNear(c.ip, c.ua)); e.conn = null; this.stopStuck(e.characterId, null);   // MP-08d: a journey waiting needs its player
    this.guideLeave(e.characterId);   // UOR-9c: a call or a guide needs its player
    if (c.noGrace) return this.removeEntry(e);
    /* D-05: resting safely, a sign-out leaves at once and a dropped connection keeps only the reconnect grace; anywhere else the
       character lingers in the world for the linger time, attackable, whether the player left, signed out or lost the line */
    const linger = this.lingerOn && !this.world.restOf(e.characterId);
    if (c.leaving && !linger) return this.removeEntry(e);
    this.world.detach(e.characterId);
    const ms = linger ? this.cfg.logoutLingerMs : P.RECONNECT_GRACE_MS;
    e.lingering = linger; e.leaveAt = Date.now() + ms; if (linger) this.counters.lingered++;
    e.graceTimer = setTimeout(() => { e.graceTimer = null; if (!e.conn) this.removeEntry(e); }, ms);
  }
  /* D-05 on: a linger longer than the reconnect grace (LOGOUT_LINGER_SECONDS 0 turns the rule off, for the test suites) */
  private get lingerOn() { return this.cfg.logoutLingerMs > P.RECONNECT_GRACE_MS; }

  private removeEntry(e: Entry) {
    if (e.graceTimer) clearTimeout(e.graceTimer);
    this.stopStuck(e.characterId, null);   // MP-08d: a journey waiting ends with the character's time in the world
    this.guideLeave(e.characterId);   // UOR-9c
    if (this.presence.get(e.characterId) !== e) return;
    this.presence.delete(e.characterId);
    this.alerts?.left(e.accountId);
    const a = this.world.remove(e.characterId); this.countEnd(e, a, e.ended || 'other');
    if (a) { this.removals.set(e.characterId, (this.removals.get(e.characterId) || 0) + 1); if (a.ch) void this.saveItems(a); void this.persist([a]); }
    this.broadcast(e.realmId, 'presence.leave', { characterId: e.characterId }, e.characterId);
  }

  /* where newcomers stop (ops/steps.ts): a Greenhand's stay in the world is over */
  private countEnd(e: Entry, a: Actor | null, how: End) {
    if (e.counted || !a || !a.gh || !GH.active(a.gh)) return; e.counted = true; const auto = new Set(this.world.quests?.D.quests.filter(q => q.auto).map(q => q.id));
    void this.steps?.ended(a.accountId, how, a.gh.s, stageOf(a.ch?.quests, !!a.ghost, auto), heldOf(a.ch?.quests, auto));
  }

  private broadcast(realmId: string, type: string, payload: object, except?: string) {
    for (const e of this.presence.values()) if (e.realmId === realmId && e.conn && e.characterId !== except) this.send(e.conn, type, payload);
  }

  /* queue a message for the next tick flush (now = true sends at once: replies, welcome, kicks). Every message is numbered
     here, so the wire must carry them in this order (SF-QA-015): a message sent now first writes whatever is still queued
     for this connection, then itself — never seq n+1 before seq n, which the client would take for a gap and resync. The
     socket's byte limit (MAX_BUFFERED) still closes a slow consumer in write(). */
  private send(c: Conn, type: string, payload: object, id?: string, now = false) {
    if (c.closed) return;
    /* SEND_PACE: a state for a connection whose queue holds only the state it was held back with last tick takes that one's place,
       one state carrying both ticks: the newer self and tick, and the newer row of every body that moved in either (owner, 2026-12-19:
       movement 10 times a second when busy). Staging showed that two states in one write saved nothing: the bytes are the cost */
    if (type === 'state' && !now && c.ps && this.conns.size >= SEND_PACE.busyAt && id === c.ps.id) {
      const q = payload as { tick: number; you: unknown; moves: unknown[] }, ps = c.ps, old = ps.p.moves, nw = q.moves || [], nt = scanTexts(q.moves);
      let moves = nw, texts = nt;
      if (old && old.length) {
        const ot = ps.texts, seen = marks(nw as number[][]);
        moves = nw.slice(); texts = nt && ot && ot.length === old.length ? nt.slice() : null;
        for (let i = 0; i < old.length; i++) if (!seen((old[i] as number[])[0])) { moves.push(old[i]); if (texts) texts.push(ot![i]); }
      }
      ps.p = { tick: q.tick, you: q.you, moves }; ps.texts = texts; this.paceMerged++; return;
    }
    const seq = ++c.seq;
    /* tick cost (2026-12-23): a state that may be held back is kept as it is and written as text once, when it leaves or when something
       is queued behind it (settle): a state whose place is taken by the next one is never written at all */
    if (type === 'state' && !now && !c.outbox.length && this.conns.size >= SEND_PACE.busyAt) { c.ps = { p: payload as any, seq, id, texts: scanTexts((payload as any).moves) }; c.outbox.push(''); return; }
    this.settle(c);
    const text = type === 'state' ? encodeState(payload as any, { id, seq }) : P.encode(type, payload, { id, seq });
    if (now) { this.flushOne(c); return this.write(c, text); }
    if (c.outboxBytes + text.length > MAX_OUTBOX_BYTES) { c.log.warn({ queued: c.outbox.length, bytes: c.outboxBytes }, 'send queue full'); this.world.metrics.slowConsumers++; return this.close(c, P.CLOSE.TRY_LATER, 'slow consumer', false); }
    c.outbox.push(text); c.outboxBytes += text.length; if (type !== 'state') c.urgent = true;
  }
  /* the state kept as it is at the head of the queue (ps) is written as text: it can no longer be merged */
  private settle(c: Conn) { const s = c.ps; if (!s) return; c.ps = null; const t = c.outbox[0] = encodeState(s.p, { id: s.id, seq: s.seq }, s.texts); c.outboxBytes += t.length; }
  private write(c: Conn, text: string) {
    if (c.closed || c.socket.readyState !== 1) return;
    if (c.socket.bufferedAmount > MAX_BUFFERED) { c.log.warn('socket buffer full'); this.world.metrics.slowConsumers++; return this.close(c, P.CLOSE.TRY_LATER, 'slow consumer', false); }
    c.socket.send(text); const b = Buffer.byteLength(text); c.bytesOut += b; c.msgsOut++; this.world.metrics.out(b);
  }
  private flush() {
    const paced = this.conns.size >= SEND_PACE.busyAt, odd = this.world.tick & 1;
    for (const c of this.conns) if (c.outbox.length) { if (paced && !c.urgent && (c.id & 1) === odd) { this.paceHeld++; continue; } this.flushOne(c); }
  }
  private error(c: Conn, code: string, message: string, id?: string) { this.world.metrics.reject(code); this.send(c, 'error', { code, message }, id, true); }
  private kick(c: Conn, reason: string) { this.send(c, 'kicked', { reason }, undefined, true); this.close(c, P.CLOSE.TAKEN_OVER, reason, false); }
  private close(c: Conn, code: number, reason: string, noGrace: boolean) {
    if (c.closed) return; if (noGrace) c.noGrace = true;
    this.flushOne(c); try { c.socket.close(code, reason.slice(0, 100)); } catch { /* already closing */ }
    setTimeout(() => { if (c.socket.readyState !== 3) c.socket.terminate(); }, 2000).unref();
  }
  /* SF-QA-021 (tick cost): a tick's messages to one client leave in one socket write. ws corks the socket for each frame only, so
     without the outer cork every message was its own system call; nested corks are counted, so the frames go out together at
     the uncork, in order. */
  private flushOne(c: Conn) {
    this.settle(c);
    const q = c.outbox; if (!q.length) { c.outboxBytes = 0; c.urgent = false; return; }
    c.outbox = []; c.outboxBytes = 0; c.urgent = false;
    if (this.writePlain(c, q)) return;
    const raw = q.length > 1 ? (c.socket as any)._socket : null; if (raw) raw.cork();
    try { for (const t of q) this.write(c, t); } finally { if (raw) raw.uncork(); }
  }

  /* tick cost (2026-12-23): the same frames as one string in one write. ws makes two buffers and a corked, gathered write of every
     message; nearly every message is plain ASCII, where a character is a byte, so the frames (frameHead and the text) are joined and
     given to the socket as latin1, which node copies straight into the system call: the same bytes for a third to a half less work. False,
     and nothing is written, when a message has other characters (a name, speech) or the connection is not a plain one (an extension,
     a fragment or a queue inside ws): ws writes those, as before. The slow consumer's limit is checked before every message. */
  private writePlain(c: Conn, q: string[]): boolean {
    const ws = c.socket as any, raw = ws._socket, sender = ws._sender;
    if (c.closed || ws.readyState !== 1 || !raw || !sender || ws.extensions !== '' || sender._bufferedBytes !== 0 || sender._firstFragment !== true) return false;
    let out = '';
    for (const t of q) if (Buffer.byteLength(t) !== t.length) return false;
    const had = ws.bufferedAmount as number;
    for (const t of q) {
      if (had + out.length > MAX_BUFFERED) { if (out) raw.write(out, 'latin1'); this.write(c, t); return true; }   // write() refuses it and closes the connection
      const n = t.length; out += frameHead(n) + t; c.bytesOut += n; c.msgsOut++; this.world.metrics.out(n);
    }
    raw.write(out, 'latin1'); return true;
  }

  /* players hear once that nothing is being saved, and once that it is again: one who only fights and walks gets no 'unsaved'
     answer, and would lose the time since the last save if the server also stopped */
  private toldBehind = false;
  private tellBehind() {
    const d = this.degraded(), bad = d.oldestMs > VALUE.tellMs || !!d.world?.behind;
    if (bad === this.toldBehind || (!bad && (d.degraded || d.oldestMs > 0))) return; this.toldBehind = bad;
    const text = bad ? 'The realm cannot save at the moment. You can play on, but what you do now could be lost if the server restarts.' : 'The realm is saving again.';
    this.realmNotice(text);
  }
  realmNotice(text: string) { let n = 0; for (const e of this.presence.values()) if (e.conn) { this.send(e.conn, 'notice', { from: 'realm', text }); n++; } return n; }
  online() { let n = 0; for (const e of this.presence.values()) if (e.conn) n++; return n; }
  private beat() { this.tellBehind();  for (const c of this.conns) { if (!c.alive) { c.log.info('heartbeat missed'); c.socket.terminate(); continue; } c.alive = false; try { c.socket.ping(); } catch { /* closing */ } } }
  /* PL-05-02: an open socket also rechecks its session with Supabase Auth (throttled to PROVIDER_RECHECK_MINUTES by recheck itself):
     a player banned, deleted or signed out everywhere at Supabase no longer plays on until the session's absolute end.
     PL-11-01: a session gone because of a ban or suspension put on elsewhere ends the socket as that sanction */
  private async checkSessions() { for (const c of [...this.conns]) { if (c.closed) continue; const s = await this.sessions.lookup(c.sessionToken);
    if (!s && c.guest && !c.asked) { c.asked = true; continue; }   // perhaps being kept just now (guestKept): ended at the next look
    if (!s) { const held = await this.sessions.blockOf(c.accountId); if (held) this.sanctionAccount(c.accountId, held); else this.endConn(c, 'session_ended'); continue; }
    try { if ((await this.sessions.recheck(s as any)) === 'revoked') this.endConn(c, 'session_ended'); } catch { /* the provider check is retried next sweep */ } } }
  /* a sign-out (session_ended) is a logout (D-05): the character leaves by the logout rule; a closed account or a deleted character
     leaves at once */
  private endConn(c: Conn, reason: string) { this.send(c, 'kicked', { reason }, undefined, true); const out = reason === 'session_ended' && this.lingerOn; if (out) c.leaving = true; this.close(c, P.CLOSE.SESSION_ENDED, reason, !out); }

  /* hooks for the HTTP side */
  closeSessions(ids: string[]) { const set = new Set(ids); this.line.dropSessions(set); for (const c of [...this.conns]) if (set.has(c.sessionId)) this.endConn(c, 'session_ended'); }
  /* a guest added an e-mail (auth/guests.ts): the game it is playing in that browser goes on under its new session; anywhere else it ends */
  guestKept(accountId: string, old: string | null, now: { id: string; token: string }) {
    this.line.dropAccount(accountId); this.world.guestKept(accountId);
    for (const c of [...this.conns]) {
      if (c.accountId !== accountId || c.closed || c.sessionId === now.id) continue;
      if (c.sessionId !== old) { this.endConn(c, 'session_ended'); continue; }
      c.sessionId = now.id; c.sessionToken = now.token; c.guest = false;
      this.send(c, 'notice', { from: 'account', text: 'Your character is yours to keep. Sign in with your email from now on.' });
    }
  }
  /* PL-11-01 (gm/sanctions.ts): a ban or suspension ends every socket of the account at once (no grace, no D-05 linger: a GM
     decision), the player told why; a character left lingering from an earlier logout leaves too */
  sanctionAccount(accountId: string, x: Sanction): number {
    for (const c of this.conns) if (c.accountId === accountId) void this.guests?.saw(accountId, c.ip);
    this.line.dropAccount(accountId); let n = 0; const reason = x.kind === 'ban' ? 'banned' : 'suspended', text = sanctionText(x);
    for (const c of [...this.conns]) if (c.accountId === accountId && !c.closed) { this.send(c, 'kicked', { reason, text }, undefined, true); this.close(c, P.CLOSE.SESSION_ENDED, reason, true); n++; }
    for (const e of [...this.presence.values()]) if (e.accountId === accountId && !e.conn) this.removeEntry(e);
    return n;
  }
  /* PL-11-01: the mute in force for an account (null lifts it); the player is told when it changes while online */
  setMute(accountId: string, x: Sanction | null, tell = false) {
    if (x && x.until && x.until.getTime() > Date.now()) this.mutes.set(accountId, { until: x.until.getTime(), text: sanctionText(x) }); else this.mutes.delete(accountId);
    if (tell) for (const e of this.presence.values()) if (e.accountId === accountId && e.conn) this.send(e.conn, 'notice', { from: 'gm', text: x ? sanctionText(x) : 'You may speak again.' });
  }
  private muted(accountId: string): string | null { const m = this.mutes.get(accountId); if (!m) return null; if (m.until <= Date.now()) { this.mutes.delete(accountId); return null; } return m.text; }
  closeAccount(accountId: string) { this.line.dropAccount(accountId); for (const c of [...this.conns]) if (c.accountId === accountId) this.endConn(c, 'account_closed'); }
  /* PL-05-02: why a character cannot be deleted now, or null. A character the gateway still holds (playing, joining, lingering
     after a logout, in its reconnect grace) or whose writes have not all committed (queued, unsaved, a trade's pair write) keeps
     its row: deleting it pulled the body out of the world at once (no linger, no corpse) and a restore brought it back whole. */
  deleteRefusal(characterId: string): string | null {
    if (this.presence.has(characterId) || this.world.actors.has(characterId) || [...this.conns].some(c => c.characterId === characterId || c.joining === characterId)) return 'in_world';
    if (this.pending.has(characterId) || this.unsaved.has(characterId) || this.links.has(characterId) || (this.itemJobs.get(characterId) || 0) > 0) return 'saving';
    return null;
  }
  closeCharacter(characterId: string) {
    for (const c of [...this.conns]) if (c.characterId === characterId || c.joining === characterId) this.endConn(c, 'character_deleted');
    const e = this.presence.get(characterId); if (e && !e.conn) this.removeEntry(e);
  }
  /* Game Master (v0.44, gm/routes.ts) */
  /* MP-09-02: a GM's compensating transaction (gm/commands.ts) on one character, saved with its journal row in one database
     transaction, whichever way it runs:
     · in play (the character is in the world): run as a command in World.command (put back if it throws), the character told
       its new inventory, then written by the character's own item write and confirmed when that commits. It waits for nothing:
       a character whose own command is still unconfirmed, or whose write is failing, is refused as busy (try again);
     · not in play: in the save queue, behind every write already queued for it, the character is read, changed and written in
       one transaction under the realm's epoch with the journal row and the audit row; a hello for it waits for that write
       (pending), and it is refused as busy while the character is joining, in its reconnect grace or has an unsaved write.
     record: the audit row, in the same transaction when not in play; in play the journal row is the durable record and the
     route writes the audit row after the commit. */
  async gmCompensate(cmd: GmCmd, gm: { accountId: string; role: string }, record: (c: Tx, tx: string) => Promise<void>):
    Promise<{ ok: true; online: boolean; saved: boolean; tx: string } | { ok: false; status: number; code: string; why: string }> {
    const id = cmd.characterId.toLowerCase(), busy = { ok: false as const, status: 409, code: 'busy', why: 'That character is saving a change right now. Try again in a moment.' };
    if (this.fenced || this.stopping) return { ok: false, status: 503, code: 'try_later', why: 'The server is not saving right now.' };
    if (!this.ledger) return { ok: false, status: 503, code: 'no_journal', why: 'The economy journal is not running on this server.' };
    const SF = this.chars.SF, ledger = this.ledger;
    const a = this.world.actors.get(id);
    if (a && a.ch) {
      const v = this.valueOf(id); if (v.busy || v.failed || this.unsaved.has(id)) return busy;
      let tx = '', refused: string | null = null;
      const cur = this.cur = { id, writes: [] as Promise<boolean>[] };
      let why: string | null;
      try {
        why = this.apply(id, () => {
          const r = applyCmd(SF, a.ch, id, cmd); if (!r.ok) { refused = r.why; return r.why; }
          tx = ledger.character(id, Object.assign({ realm: a.realmId, actor: id }, journalOf(cmd, r.applied, gm))).tx;
          this.world.inventoryChanged(a, true, r.applied.look);
          return null;
        });
      } finally { this.cur = null; }
      if (refused) return { ok: false, status: 409, code: 'refused', why: refused };
      if (why) return { ok: false, status: 500, code: 'undone', why };
      v.busy = true;   // the character's own item and counter commands wait for this write, as for one of theirs
      const oks = await Promise.all(cur.writes);
      v.busy = false; this.nextValue(id);
      return { ok: true, online: true, saved: cur.writes.length > 0 && oks.every(Boolean), tx };
    }
    if (this.presence.has(id) || [...this.conns].some(c => c.joining === id) || this.unsaved.has(id)) return busy;
    let out: { ok: true; online: boolean; saved: boolean; tx: string } | { ok: false; status: number; code: string; why: string } = { ok: false, status: 500, code: 'failed', why: 'The change was not saved.' };
    let realm = '';
    await this.queue([id], async () => {
      /* checked again at its turn: the character may have come into play, or a write queued before this one may have failed
         (its retry would rewrite the items from memory over this change) */
      if (this.world.actors.has(id) || this.presence.has(id) || this.unsaved.has(id) || [...this.conns].some(c => c.joining === id)) { out = busy; return; }
      const got = await this.chars.gmLoad(id);
      if (got) realm = got.realmId;
      if (!got) { out = { ok: false, status: 404, code: 'not_found', why: 'No such character.' }; return; }
      if (got.bad) { out = { ok: false, status: 409, code: 'refused', why: `A stored item of that character no longer fits the rules (${got.bad}); it is set aside when the character next plays. Try again after that.` }; return; }
      const fence = this.fenceOf(got.realmId);
      if (fence === false) { out = { ok: false, status: 503, code: 'try_later', why: 'That realm is not served here.' }; return; }
      const r = applyCmd(SF, got.ch, id, cmd);
      if (!r.ok) { out = { ok: false, status: 409, code: 'refused', why: r.why }; return; }
      stamp(SF, allItems(got.ch));
      const e = ledger.entry(Object.assign({ realm: got.realmId, actor: id }, journalOf(cmd, r.applied, gm)));
      await this.chars.saveInventory(id, rowsOf(got.ch), undefined, fence, undefined, [e], c => record(c, e.tx));
      ledger.written(1);
      out = { ok: true, online: false, saved: true, tx: e.tx };
    }, e => { if (realm && this.refusedWrite(e, realm)) return; this.log.error({ err: e.message, character: id }, 'a GM compensation was not saved'); }, () => {});
    return out;
  }
  /* MP-09-02: a character's items for a GM: the live ones when it is in play, else the saved ones */
  async gmItems(characterId: string) {
    const id = characterId.toLowerCase(), a = this.world.actors.get(id);
    if (a && a.ch) return { characterId: id, name: a.info.name, realm: a.realmId, online: true,
      items: rowsOf(a.ch).map(r => ({ id: r.id, container: r.container, slot: r.slot, itemDef: r.item_def, name: this.chars.SF.ITEMS[r.item_def] ? this.chars.SF.itemName({ id: r.item_def, qty: r.qty }) : r.item_def, qty: r.qty, props: r.props })) };
    const r = await this.chars.gmItems(id); return r ? Object.assign(r, { online: false }) : null;
  }
  /* everybody in the world, for the owner's live page (ops/live-page.ts) */
  inWorld(): InWorld[] {
    const out: InWorld[] = [];
    for (const e of this.presence.values()) {
      const a = this.world.actors.get(e.characterId); if (!a) continue; const c = e.conn;
      out.push({ characterId: e.characterId, accountId: e.accountId, name: e.info.name, guest: !!a.guest, since: e.since, actedAt: c ? c.actedAt : null, connected: !!c, country: c?.country ?? null, device: c?.device ?? null,
        x: a.s.x, y: a.s.y, ghost: !!a.ghost, seconds: a.gh?.s || 0, stopped: !!a.gh?.end, quests: a.ch?.quests });
    }
    return out;
  }
  gmPlayers() { return [...this.presence.values()].map(e => ({ characterId: e.characterId, name: e.info.name, title: e.info.title, town: e.info.town, realmId: e.realmId, connected: !!e.conn })); }
  /* Hearthwake (shared/hearthwake.js): a Game Master sets the realm's mode; everyone in the world hears it at once */
  hearthwake() { return { mode: this.world.hearthwakeMode, on: this.world.hearthwakeOn() }; }
  gmHearthwake(mode: unknown) { const m = this.world.setHearthwake(mode), on = this.world.hearthwakeOn(); let n = 0; for (const e of this.presence.values()) if (e.conn) { this.send(e.conn, 'combat', { k: 'hearthwake', on, mode: m }); n++; } return { mode: m, on, sent: n }; }
  gmNotice(text: string) { let n = 0; for (const e of this.presence.values()) if (e.conn) { this.send(e.conn, 'notice', { from: 'gm', text }); n++; } return n; }
  gmKick(characterId: string) {
    const e = this.presence.get(characterId); if (!e) return false;
    if (e.conn) { const c = e.conn; c.noGrace = true; this.send(c, 'kicked', { reason: 'gm_kick' }, undefined, true); this.close(c, P.CLOSE.TAKEN_OVER, 'gm_kick', true); }
    this.removeEntry(e); return true;
  }
  /* health metrics gauge (read on demand): connections, send-queue depth, queued movement intents, traffic per connection */
  private metricsGauge() {
    const now = Date.now(); let outbox = 0, outboxBytes = 0, outboxBytesMax = 0, buffered = 0, bufferedMax = 0; const rates: number[] = [];
    for (const c of this.conns) {
      outbox += c.outbox.length; outboxBytes += c.outboxBytes; if (c.outboxBytes > outboxBytesMax) outboxBytesMax = c.outboxBytes;
      const bf = c.socket.bufferedAmount || 0; buffered += bf; if (bf > bufferedMax) bufferedMax = bf;
      rates.push(c.bytesOut / Math.max(1, (now - c.openedAt) / 1000));
    }
    let intents = 0, intentsMax = 0; for (const a of this.world.actors.values()) { const n = a.inputs.length; intents += n; if (n > intentsMax) intentsMax = n; }
    rates.sort((x, y) => y - x); const sum = rates.reduce((x, y) => x + y, 0), n = rates.length;
    return { connections: this.conns.size, present: this.presence.size, inWorld: this.world.actors.size, line: this.line.stats(), saveLanes: { lanes: this.saves.lanes, running: this.saves.busy, peak: this.saves.peakRunning, requeued: this.saves.requeued }, outbox, paceHeld: this.paceHeld, paceMerged: this.paceMerged, outboxKB: Math.round(outboxBytes / 1024), outboxMaxKB: Math.round(outboxBytesMax / 1024), outboxLimitKB: MAX_OUTBOX_BYTES >> 10, socketBufferedBytes: buffered, socketBufferedMax: bufferedMax,
      intentsQueued: intents, intentsQueuedMax: intentsMax, bytesOutPerConnectionPerS: { avg: n ? Math.round(sum / n) : 0, p95: n ? Math.round(rates[Math.floor(n * .05)]) : 0, max: n ? Math.round(rates[0]) : 0 }, counters: { ...this.counters } };
  }
  stats() { return { connections: this.conns.size, present: this.presence.size, inWorld: this.world.actors.size, tick: this.world.tick, line: this.line.stats(), ...this.counters }; }
  /* stop: tell everyone, close every connection, and save where every character stands */
  async shutdown() {
    if (this.guideTimer) { clearInterval(this.guideTimer); this.guideTimer = null; }   // UOR-9c
    if (this.heartbeat) clearInterval(this.heartbeat); if (this.sessionCheck) clearInterval(this.sessionCheck); if (this.saver) clearInterval(this.saver); this.stopHousePass();
    if (this.retryTimer) { clearTimeout(this.retryTimer); this.retryTimer = null; }
    for (const id of [...this.stuck.keys()]) this.stopStuck(id, null);   // MP-08d
    for (const a of this.world.actors.values()) if (a.ch) void this.saveItems(a);
    this.retryUnsaved();   // characters that left with a failed write (SF-QA-018)
    await this.persist([...this.world.actors.values()]); await this.saves.drain(); this.stopping = true;   // everything is saved; late socket closes save nothing more
    for (const e of this.presence.values()) { if (e.graceTimer) clearTimeout(e.graceTimer); this.countEnd(e, this.world.actors.get(e.characterId) || null, e.conn ? 'restart' : e.ended || 'other'); }
    for (const c of [...this.conns]) { c.noGrace = true; this.send(c, 'kicked', { reason: 'server_restart' }, undefined, true); try { c.socket.close(P.CLOSE.GOING_AWAY, 'server restart'); } catch { /* */ } }
  }
}
