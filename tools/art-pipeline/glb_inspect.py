#!/usr/bin/env python3
"""Inspect a GLB (glTF 2.0 binary) with the standard library only: skeleton, skin, animations, textures, bounds.

    python3 tools/art-pipeline/glb_inspect.py MODEL.glb                 # human-readable report
    python3 tools/art-pipeline/glb_inspect.py MODEL.glb --json          # the same as JSON
    python3 tools/art-pipeline/glb_inspect.py MODEL.glb --extract DIR   # write the embedded textures to DIR
    python3 tools/art-pipeline/glb_inspect.py MODEL.glb --require-base  # exit 1 unless it can be a Shardfall base body

--require-base checks what the art pipeline needs from a human base model: one skinned mesh, a humanoid skeleton the
bone map knows (bone_map.json), finger bones (Ludo's grip and the weapon sockets need them) and a base-colour texture.
Works on Windows, macOS and Linux; no Blender, no pip packages."""
import argparse, json, os, struct, sys

HERE = os.path.dirname(os.path.abspath(__file__))
TEX_ROLES = ('baseColor', 'normal', 'metallicRoughness', 'occlusion', 'emissive')


def read_glb(path):
    b = open(path, 'rb').read()
    magic, ver, length = struct.unpack('<4sII', b[:12])
    if magic != b'glTF' or ver != 2: raise SystemExit('%s: not a glTF 2.0 binary' % path)
    off, gltf, binc = 12, None, b''
    while off < len(b):
        clen, ctype = struct.unpack('<I4s', b[off:off + 8]); data = b[off + 8:off + 8 + clen]
        if ctype == b'JSON': gltf = json.loads(data)
        elif ctype == b'BIN\x00': binc = data
        off += 8 + clen
    return gltf, binc


def texture_roles(g):
    roles = {}
    for mi, m in enumerate(g.get('materials', [])):
        pbr = m.get('pbrMetallicRoughness', {})
        for role, ref in (('baseColor', pbr.get('baseColorTexture')), ('metallicRoughness', pbr.get('metallicRoughnessTexture')),
                          ('normal', m.get('normalTexture')), ('occlusion', m.get('occlusionTexture')), ('emissive', m.get('emissiveTexture'))):
            if ref is not None: roles.setdefault(ref['index'], []).append((mi, role))
    return roles


def report(path):
    g, binc = read_glb(path)
    nodes, acc = g.get('nodes', []), g.get('accessors', [])
    out = {'file': os.path.basename(path), 'bytes': os.path.getsize(path), 'generator': g.get('asset', {}).get('generator'),
           'extras': g.get('extras'), 'meshes': [], 'skins': [], 'animations': [], 'textures': [], 'materials': len(g.get('materials', []))}
    for me in g.get('meshes', []):
        for p in me['primitives']:
            pos = acc[p['attributes']['POSITION']]
            out['meshes'].append({'name': me.get('name'), 'vertices': pos['count'], 'triangles': acc[p['indices']]['count'] // 3 if 'indices' in p else None,
                                  'attributes': sorted(p['attributes']), 'min': pos.get('min'), 'max': pos.get('max')})
    for s in g.get('skins', []):
        out['skins'].append({'name': s.get('name'), 'joints': [nodes[i].get('name', 'node_%d' % i) for i in s['joints']]})
    for a in g.get('animations', []):
        t = [acc[sm['input']] for sm in a['samplers']]
        out['animations'].append({'name': a.get('name'), 'channels': len(a['channels']),
                                  'duration_s': max((x.get('max') or [0])[0] for x in t), 'keys': max(x['count'] for x in t)})
    roles = texture_roles(g)
    for ti, t in enumerate(g.get('textures', [])):
        im = g['images'][t['source']]; bv = g['bufferViews'][im['bufferView']] if 'bufferView' in im else None
        out['textures'].append({'index': ti, 'roles': [r for _, r in roles.get(ti, [])], 'mime': im.get('mimeType'),
                                'bytes': bv['byteLength'] if bv else None, 'uri': im.get('uri')})
    if out['meshes']:
        mn = [min(m['min'][i] for m in out['meshes']) for i in range(3)]; mx = [max(m['max'][i] for m in out['meshes']) for i in range(3)]
        out['bounds'] = {'min': mn, 'max': mx, 'height_y': mx[1] - mn[1]}
    return out, g, binc


def extract(g, binc, out_dir, stem):
    os.makedirs(out_dir, exist_ok=True); roles = texture_roles(g); written = []
    for ti, t in enumerate(g.get('textures', [])):
        im = g['images'][t['source']]
        if 'bufferView' not in im: continue
        bv = g['bufferViews'][im['bufferView']]; o = bv.get('byteOffset', 0)
        ext = {'image/jpeg': '.jpg', 'image/png': '.png', 'image/webp': '.webp'}.get(im.get('mimeType'), '.bin')
        role = '_'.join(sorted({r for _, r in roles.get(ti, [])})) or 'texture%d' % ti
        p = os.path.join(out_dir, '%s_%s%s' % (stem, role, ext)); open(p, 'wb').write(binc[o:o + bv['byteLength']]); written.append(p)
    return written


def check_base(r):
    bm = json.load(open(os.path.join(HERE, 'bone_map.json')))
    problems = []
    if len(r['meshes']) < 1: problems.append('no mesh')
    if not r['skins']: problems.append('not rigged (no skin)')
    else:
        joints = set(r['skins'][0]['joints'])
        naming = next((n for n, req in bm['required'].items() if set(req) <= joints), None)
        if not naming: problems.append('skeleton matches no known naming in bone_map.json (%s)' % ', '.join(bm['required']))
        else:
            r['naming'] = naming
            fingers = bm['finger_joint_count'].get(naming)
            if fingers and len(joints) - len(bm['required'][naming]) < fingers: problems.append('no finger bones (grip and weapon sockets need them)')
    if not any('baseColor' in t['roles'] for t in r['textures']): problems.append('no base-colour texture')
    return problems


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument('glb'); ap.add_argument('--json', action='store_true'); ap.add_argument('--extract', metavar='DIR')
    ap.add_argument('--require-base', action='store_true')
    a = ap.parse_args()
    r, g, binc = report(a.glb)
    problems = check_base(r) if a.require_base else []
    if a.require_base: r['base_problems'] = problems
    if a.extract: r['extracted'] = extract(g, binc, a.extract, os.path.splitext(os.path.basename(a.glb))[0])
    if a.json: print(json.dumps(r, indent=1))
    else:
        print('%s  %d bytes  generator=%s  extras=%s' % (r['file'], r['bytes'], r['generator'], json.dumps(r['extras'])))
        for m in r['meshes']: print('  mesh %s: %d verts, %s tris, %s' % (m['name'], m['vertices'], m['triangles'], ','.join(m['attributes'])))
        if 'bounds' in r: print('  height (Y): %.4f units' % r['bounds']['height_y'])
        for s in r['skins']: print('  skin %s: %d joints: %s' % (s['name'], len(s['joints']), ' '.join(s['joints'])))
        for an in r['animations']: print('  animation %s: %.3f s, %d keys, %d channels' % (an['name'], an['duration_s'], an['keys'], an['channels']))
        for t in r['textures']: print('  texture %d %s %s %s bytes' % (t['index'], '/'.join(t['roles']), t['mime'], t['bytes']))
        for p in r.get('extracted', []): print('  wrote', p)
        if a.require_base: print('  base body check:', 'OK (%s naming)' % r.get('naming') if not problems else 'FAIL: ' + '; '.join(problems))
    sys.exit(1 if problems else 0)


if __name__ == '__main__':
    main()
