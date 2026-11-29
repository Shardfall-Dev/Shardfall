"""Find the legs, spine, head and tail of a four-legged Ludo "General" rig (bones named bone_0..bone_N) from the GLB alone,
and print the "quadruped" block that blender/quadruped_keys.py reads. No Blender needed.

    python3 tools/art-pipeline/quadruped_rig_map.py assets/art/ludo/wolf/v1.0.0/model/wolf_rigged.glb [--merge configs/wolf.json]

How: the joints' rest positions come from the skin's inverse bind matrices (glTF, Y up). The ground is the lowest joint.
A leg is a child of the body whose sub-tree reaches the ground; the head is the highest point of a sub-tree that does
not (ears, antlers, crest); the tail is the body's other ground-free branch, pointing away from the head. Facing is the
horizontal direction from the root to the head, so facing_offset_deg turns the creature to face S whatever way the
GLB was built. Front/hind come from where each leg sits along that direction, left/right from the side.
With --merge, the block (and facing_offset_deg) is written into that config."""
import json, math, struct, sys
import numpy as np


def load(path):
    b = open(path, 'rb').read(); n = struct.unpack('<I', b[12:16])[0]; j = json.loads(b[20:20 + n]); binc = b[20 + n + 8:]
    sk = j['skins'][0]; a = j['accessors'][sk['inverseBindMatrices']]; bv = j['bufferViews'][a['bufferView']]
    o = bv.get('byteOffset', 0) + a.get('byteOffset', 0)
    M = np.frombuffer(binc[o:o + 64 * a['count']], dtype='<f4').reshape(-1, 4, 4)
    names = {ji: j['nodes'][ji].get('name', 'node%d' % ji) for ji in sk['joints']}
    pos = {names[ji]: np.linalg.inv(m.T)[:3, 3] for ji, m in zip(sk['joints'], M)}
    par = {}
    for i, nd in enumerate(j['nodes']):
        for c in nd.get('children', []):
            if c in names and i in names: par[names[c]] = names[i]
    return pos, par


def rig_map(path):
    pos, par = load(path)
    kids = {n: [] for n in pos}
    for c, p in par.items(): kids[p].append(c)
    root = next(n for n in pos if n not in par)
    ys = np.array([p[1] for p in pos.values()]); ground = ys.min(); h = ys.max() - ground
    sub = {}
    def subtree(n):
        if n not in sub: sub[n] = [n] + [x for c in kids[n] for x in subtree(c)]
        return sub[n]
    reach = lambda n: min(pos[x][1] for x in subtree(n)) < ground + 0.12 * h
    low = lambda n: pos[n][1] < ground + 0.12 * h
    paws = lambda n: sum(1 for x in subtree(n) if low(x) and not (x in par and low(par[x])))   # foot clusters below n
    # the body: from the root, a branch holding two feet or more is still body; a branch holding one foot is a leg
    legs_roots = []; body = [root]; frontier = [root]
    while frontier:
        n = frontier.pop()
        for c in kids[n]:
            k = paws(c)
            if k == 1: legs_roots.append(c)
            else: body.append(c); frontier.append(c)
    free = [n for n in body if n != root and not reach(n)]
    top = max(free, key=lambda n: pos[n][1]) if free else max(pos, key=lambda n: pos[n][1])
    fwd = pos[top] - pos[root]; fwd[1] = 0; fwd /= (np.linalg.norm(fwd) or 1)
    lat = np.cross(np.array([0, 1.0, 0]), fwd)            # glTF: left of a creature facing +z is +x
    # head = the joint on the top branch nearest the root that is still ahead of the shoulders: take the top's ancestors
    chain = []; n = top
    while n in par: chain.append(n); n = par[n]
    chain.append(root); chain.reverse()
    legs = {}
    centre = np.mean([pos[r][[0, 2]] for r in legs_roots], axis=0) if legs_roots else pos[root][[0, 2]]
    for r in legs_roots:
        c = [r]
        while kids[c[-1]]:
            nxt = min(kids[c[-1]], key=lambda k: min(pos[x][1] for x in subtree(k)))
            c.append(nxt)
            if pos[nxt][1] < ground + 0.12 * h: break
        paw = c[-1]; ik = c[:-1][-3:]
        f = np.dot(np.array([pos[r][0], 0, pos[r][2]]) - np.array([centre[0], 0, centre[1]]), fwd)
        s = np.dot(pos[r], lat) - np.dot(np.array([centre[0], 0, centre[1]]), lat)
        key = ('L' if s > 0 else 'R') + ('F' if f > 0 else 'H')
        legs[key + ('' if key not in legs else '2')] = {'chain': ik, 'paw': paw}
    phases = {'LH': 0.0, 'LF': 0.25, 'RH': 0.5, 'RF': 0.75}
    for k, L in legs.items(): L['phase'] = phases.get(k[:2], 0.0)
    legset = set(x for r in legs_roots for x in subtree(r))
    forks = [n for n in chain[1:-1] if len([k for k in kids[n] if k not in legset]) >= 2]
    head = forks[-1] if forks else par.get(top, top)       # where the top branch splits (ears, antlers, jaw)
    spine = [n for n in chain[1:] if n != head and chain.index(n) < chain.index(head)]
    tail_roots = [n for n in kids[root] + [k for s in spine for k in kids[s]] if n not in chain and not reach(n) and np.dot(pos[n] - pos[root], fwd) < 0]
    tail = []
    if tail_roots:
        n = min(tail_roots, key=lambda n: np.dot(pos[n] - pos[root], fwd))
        while True:
            tail.append(n)
            if not kids[n]: break
            n = min(kids[n], key=lambda k: np.dot(pos[k] - pos[root], fwd))
    hv = pos[head] - pos[root]; yaw = math.degrees(math.atan2(hv[0], hv[2]))             # 0 when the creature faces +z (glTF front = Blender S)
    return {'root': root, 'head': head, 'spine': spine, 'tail': tail, 'legs': legs,
            'detected': {'facing_yaw_deg': round(yaw, 1), 'height_units': round(float(h), 3), 'legs_found': len(legs),
                         'top_joint': top}}


def main():
    a = sys.argv[1:]
    if not a: raise SystemExit(__doc__)
    q = rig_map(a[0]); merge = a[a.index('--merge') + 1] if '--merge' in a else None
    print(json.dumps(q, indent=1))
    if len(q['legs']) != 4: print('quadruped_rig_map: WARNING found %d legs, not 4: check the block by hand' % len(q['legs']), file=sys.stderr)
    if merge:
        c = json.load(open(merge)); old = c.get('quadruped', {})
        q2 = dict(old, **{k: v for k, v in q.items() if k != 'detected'}); q2['detected'] = q['detected']
        c['quadruped'] = q2; c['facing_offset_deg'] = round(-q['detected']['facing_yaw_deg'], 1)
        json.dump(c, open(merge, 'w'), indent=1); print('quadruped_rig_map: merged into %s' % merge)


if __name__ == '__main__':
    main()
