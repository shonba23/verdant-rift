// The play-test bot runs its simulation in tight synchronous loops. Reading pixels back without ever
// yielding makes the software GPU hold every frame in memory, so make the bot async and yield per frame.
const ASYNC = ['tick', 'step', 'wait', 'walkTo', 'settle', 'dropAt', 'grab', 'plunge', 'coast', 'chase'];
export function asyncBotLib(lib) {
  lib = lib.replace(/performance\.now = \(\) => realNow\(\) \+ virtMs;/, '/* clock virtualised by the capture harness */')
  .replace('if ((++nTicks & 1) === 0) E.scene.updateMatrixWorld();', 'if ((++nTicks & 1) === 0) E.scene.updateMatrixWorld(); if (window.__onTick) await window.__onTick(nTicks);')
  .replace('new Promise(r => setTimeout(r, ms))', 'new Promise(r => window.__rST(r, ms))');
  if (!lib.includes('window.__onTick')) throw new Error('bot-lib hook point changed');
  for (const f of ASYNC) lib = lib.replace(new RegExp(`function ${f}\\(`), `async function ${f}(`);
  lib = lib.replace(new RegExp(`(?<![\\w.]|function )\\b(${ASYNC.join('|')})\\(`, 'g'), 'await $1(');
  return lib;
}
// Wrap every bot.<async>(...) call in a shot script as (await bot.<async>(...)).
export function awaitCalls(src) {
  const re = new RegExp(`bot\\.(${ASYNC.join('|')})\\(`, 'g');
  let out = '', last = 0, m;
  while ((m = re.exec(src))) {
    let i = m.index + m[0].length, depth = 1;
    for (; i < src.length && depth; i++) { if (src[i] === '(') depth++; else if (src[i] === ')') depth--; }
    out += src.slice(last, m.index) + '(await ' + m[0] + awaitCalls(src.slice(m.index + m[0].length, i - 1)) + '))';
    last = i; re.lastIndex = i;
  }
  return out + src.slice(last);
}
