/* MP-08a — ignoring another player's speech (docs/server/SOCIAL.md). Each character keeps a list of the characters whose
   overhead speech it no longer hears: ignore { op: 'add' | 'remove', id }. The list is the character's (game.characters.ignores,
   saved with its position), at most P.IGNORE_MAX entries. An entry is { id, name }: the other character's id and the name it
   had when it was ignored (its own name, as the presence list shows it to everyone in the realm; never a borrowed one), so the
   list can be read when that character is offline. Ignoring is silent: the ignored character is never told. */
import P = require('../../../shared/protocol');

export interface Ignored { id: string; name: string }

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

/* the saved list as the server keeps it: well-formed entries only, each id once, at most P.IGNORE_MAX, never the owner */
export function cleanIgnores(raw: unknown, self?: string): Ignored[] {
  const out: Ignored[] = [], seen = new Set<string>();
  if (!Array.isArray(raw)) return out;
  for (const e of raw) {
    if (out.length >= P.IGNORE_MAX) break;
    if (!e || typeof e !== 'object') continue;
    const id = (e as any).id, name = (e as any).name;
    if (typeof id !== 'string' || !UUID.test(id) || id === self || seen.has(id)) continue;
    seen.add(id); out.push({ id, name: typeof name === 'string' ? name.slice(0, 40) : '' });
  }
  return out;
}

/* is this speaker on the list? */
export const ignores = (list: Ignored[] | undefined, speaker: string) => !!list && list.some(e => e.id === speaker);

/* add or remove one entry. Returns the reason for a refusal, or null and the new list. A second add of the same character
   changes nothing (and is not refused); removing someone who is not on the list is refused. */
export function changeIgnores(list: Ignored[], op: 'add' | 'remove', self: string, who: { id: string; name: string } | null, id: string): { why: string } | { list: Ignored[]; msg: string } {
  if (op === 'remove') {
    const e = list.find(x => x.id === id); if (!e) return { why: 'That person is not on your ignore list.' };
    return { list: list.filter(x => x.id !== id), msg: `You hear ${e.name || 'them'} again.` };
  }
  if (id === self) return { why: 'You cannot ignore yourself.' };
  if (!who) return { why: 'There is nobody by that id in this realm.' };
  if (list.some(x => x.id === id)) return { list, msg: `You are already ignoring ${who.name}.` };
  if (list.length >= P.IGNORE_MAX) return { why: `Your ignore list is full (${P.IGNORE_MAX}). Take someone off it first.` };
  return { list: [...list, { id, name: who.name.slice(0, 40) }], msg: `You no longer hear ${who.name}.` };
}
