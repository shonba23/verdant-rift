// Run every registered zone by default. Arguments are zero-based zone indices.
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { WORLD_MAP } from '../js/core/Constants.js';

const root = fileURLToPath(new URL('..', import.meta.url));
const only = process.argv.slice(2);
const indices = WORLD_MAP.map(zone => zone.index);
for (const arg of only) {
  if (!indices.some(index => String(index) === arg)) {
    console.error('Unknown zone index', arg);
    process.exit(1);
  }
}
const selected = indices.filter(index => !only.length || only.includes(String(index)));
const files = selected.map(index => 'z' + index + '.js');
const missing = files.filter(file => !fs.existsSync(root + 'tests/solves/' + file));
if (!files.length || missing.length) {
  console.error('Incomplete level suite. Missing solves', missing.join(', '));
  process.exit(1);
}

let failed = 0;
for (const f of files) {
  const label = 'level ' + (parseInt(f.slice(1)) + 1) + ' (' + f + ')';
  let out;
  try {
    out = execFileSync(process.execPath, [root + 'tests/bot.mjs', root + 'tests/solves/' + f], {
      encoding: 'utf8', timeout: 900000,
    });
  } catch (e) {
    failed++;
    console.error('FAIL', label, e.message, e.stdout || '');
    continue;
  }
  const res = out.match(/^RESULT: (.*)$/m)?.[1];
  const errors = out.match(/page errors\/warnings \((\d+)\)/)?.[1];
  if (res === '"PASS"' && errors === '0') {
    console.log('PASS', label);
  } else {
    failed++;
    console.error('FAIL', label, out);
  }
}
console.log((files.length - failed) + '/' + files.length + ' levels solved');
process.exitCode = failed ? 1 : 0;
