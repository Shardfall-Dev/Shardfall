// Prints MYNOC_PLAN (src/mynoc.js) as JSON: node tools/mynoc/plan_json.js > plan.json
const fs = require('fs'), path = require('path');
const src = fs.readFileSync(path.join(__dirname, '../../src/mynoc.js'), 'utf8');
process.stdout.write(JSON.stringify(new Function(src + '; return MYNOC_PLAN;')(), null, 1));
