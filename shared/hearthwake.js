/* Shardfall Hearthwake (SF_HEARTHWAKE): the winter launch event (owner, 2026-12-11; docs/design/HEARTHWAKE.md).
   Hearthwake is Anniabreen's midwinter feast: on the longest night every hearth burns till dawn, so the restless dead find no
   cold house, and a carved star hangs in the window for the travellers who did not come home. While it runs the towns are
   dressed for it (snow on the ground, falling snow, a lit fir and lanterns by every shrine), Maud Ashgrove at the King's Rest
   in Abeerdoom gives a short quest line, and its last quest pays the Hearthwake star, a keepsake.
   One pure file (no DOM, no network, no clock of its own) shared by the game (build.sh puts it into the page) and the server.
     · The feast runs by the calendar, every year: from WINDOW.from to WINDOW.to inclusive (UTC dates), crossing the new year.
     · A Game Master can force it on or off (mode 'on' | 'off'; 'auto' follows the calendar): offline in the GM menu (this
       browser only, never in the save), online for the whole realm (POST /api/gm/hearthwake, or the HEARTHWAKE setting at start).
     · Online the server's answer is the one that counts: the welcome carries hearthwake { on, mode } and a change reaches
       everyone at once (combat { k: 'hearthwake', on, mode }).
     · The quests marked season 'hearthwake' can be accepted only while it runs; one already taken can still be finished and
       claimed afterwards. Each is once per character. */
(function (root, factory) {
  const H = factory();
  if (typeof module !== 'undefined' && module.exports) module.exports = H; else root.SF_HEARTHWAKE = H;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  const H = {
    ID: 'hearthwake', NAME: 'Hearthwake',
    WINDOW: { from: [12, 18], to: [1, 6] },   // [month, day], both days included: 18 December to 6 January
    MODES: ['auto', 'on', 'off'],
    QUESTS: ['HW1', 'HW2', 'HW3'],
    KEEPSAKE: 'hearthstar',
    /* the restless dead that count for Rest for the Restless (HW3): creature type ids (game.js MON, bestiary 2.0) */
    UNDEAD: ['skeleton', 'zombie', 'ghoul', 'skeletal_knight']
  };
  const md = d => [d.getUTCMonth() + 1, d.getUTCDate()];
  const le = (a, b) => a[0] < b[0] || (a[0] === b[0] && a[1] <= b[1]);
  /* is this date (a Date or epoch milliseconds) inside the window? */
  H.inWindow = when => {
    const d = when instanceof Date ? when : new Date(+when); if (!Number.isFinite(d.getTime())) return false;
    const x = md(d), f = H.WINDOW.from, t = H.WINDOW.to;
    return le(f, t) ? le(f, x) && le(x, t) : le(f, x) || le(x, t);
  };
  H.cleanMode = m => H.MODES.includes(m) ? m : 'auto';
  /* the event's state: a forced mode wins, else the calendar */
  H.on = (when, mode) => { const m = H.cleanMode(mode); return m === 'on' ? true : m === 'off' ? false : H.inWindow(when); };
  /* the next day the window opens, as a short text (for "come back" lines) */
  H.opensText = () => H.WINDOW.from[1] + ' December';
  H.isSeasonal = d => !!d && d.season === H.ID;
  return H;
});
