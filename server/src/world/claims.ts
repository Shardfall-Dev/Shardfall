/* PL-05-06 (O-09): rewards the world pays once (an escort's fee, a dungeon fixture's hoard) and the world row that says they were
   claimed. The reward goes into the claimer's own item write; the mark goes in the same write, as an advert goes with its fee
   (herald.ts): until that write commits, every other write of the row still says "not claimed", so after a crash the database has
   both or neither.
   A claim: whose it is, the row's key ('escorts', 'fixtures') and what the row's own system needs to write it as unclaimed. */
export interface Claim { realmId: string; by: string; key: string; what: any; sent: boolean }
export class Claims {
  private list: Claim[] = [];
  /* returns how to take it back (the command that claimed was undone) */
  add(realmId: string, by: string, key: string, what: unknown): () => void { const c: Claim = { realmId, by, key, what, sent: false }; this.list.push(c); return () => { this.list = this.list.filter(x => x !== c); }; }
  /* does this character's next write carry a claim? */
  due(by: string) { return this.list.some(c => c.by === by); }
  /* a snapshot of the row for this writer: its own claims go with it (sent); what it must still show as unclaimed is returned */
  held(realmId: string, key: string, writer?: string): any[] {
    const out: any[] = [];
    for (const c of this.list) { if (c.realmId !== realmId || c.key !== key) continue; if (c.by === writer) c.sent = true; else out.push(c.what); }
    return out;
  }
  /* the claimer's write ended: committed, or not (a claim made since it was snapshotted waits for the next one) */
  written(by: string, ok: boolean) { if (ok) this.list = this.list.filter(c => c.by !== by || !c.sent); else for (const c of this.list) if (c.by === by) c.sent = false; }
}
