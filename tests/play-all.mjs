// Runs every level solve (tests/solves/z<N>.js) against the built game and prints PASS/FAIL per level.
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
const root = fileURLToPath(new URL('..', import.meta.url));
const only = process.argv.slice(2).map(Number);
const files = fs.readdirSync(root + 'tests/solves').filter(f => /^z\d+\.js$/.test(f))
  .sort((a, b) => parseInt(a.slice(1)) - parseInt(b.slice(1)))
  .filter(f => only.length === 0 || only.includes(parseInt(f.slice(1))));
let failed = 0;
for (const f of files) {
  let out;
  try { out = execFileSync('node', [root + 'tests/bot.mjs', root + 'tests/solves/' + f], { encoding: 'utf8', timeout: 900000 }); }
  catch (e) { out = (e.stdout || '') + '\nRUNNER ERROR ' + e.message; }
  const res = (out.match(/^RESULT: (.*)$/m) || [])[1] || 'NO RESULT';
  const errs = (out.match(/page errors\/warnings \((\d+)\)/) || [])[1];
  const pass = res === '"PASS"' && errs === '0';
  if (!pass) failed++;
  console.log(`${pass ? 'PASS' : 'FAIL'}  level ${parseInt(f.slice(1)) + 1} (${f})  ${pass ? '' : res + (errs !== '0' ? `  [${errs} page errors]\n` + out.split('--- page errors')[1] : '')}`);
}
console.log(`\n${files.length - failed}/${files.length} levels solved`);
process.exit(failed ? 1 : 0);
