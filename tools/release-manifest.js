#!/usr/bin/env node
// Release manifest (MP-01-02), see shared/release.js.
//   node tools/release-manifest.js            writes server/data/release.json for the committed build
//   node tools/release-manifest.js --check    exits 1 when server/data/release.json no longer matches the build, rules, world and content
//   node tools/release-manifest.js --client V prints the SF_RELEASE block build.sh puts into Shardfall_vV.html
const path = require('path'), fs = require('fs');
const root = path.dirname(__dirname);
const R = require('../shared/release');
const args = process.argv.slice(2);
if (args[0] === '--client') { if (!args[1]) { console.error('usage: --client <version>'); process.exit(2); } process.stdout.write(R.clientBlock(root, args[1])); process.exit(0); }
const want = R.serialize(R.manifest(root)); const file = path.join(root, R.MANIFEST_PATH);
if (args[0] === '--check') {
  let have = ''; try { have = fs.readFileSync(file, 'utf8'); } catch (e) { /* missing */ }
  if (have === want) { console.log('ok   ' + R.MANIFEST_PATH + ' matches the build'); process.exit(0); }
  let diff = ['file is missing'];
  try { const a = JSON.parse(have), b = JSON.parse(want); diff = Object.keys(b).filter(k => JSON.stringify(a[k]) !== JSON.stringify(b[k])); } catch (e) { /* unreadable */ }
  console.error('FAIL ' + R.MANIFEST_PATH + ' is stale (' + diff.join(', ') + '): run node tools/release-manifest.js and commit it'); process.exit(1);
}
fs.writeFileSync(file, want); console.log('wrote ' + R.MANIFEST_PATH);
