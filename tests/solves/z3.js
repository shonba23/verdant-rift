// Chapter I-A: windstone launch to the west terrace, rift to the east belfry for relic #1,
// power the Chronos Dome, ride the shuttle, grab relic #2, sneak past the Blooms to the exit pedestal.
bot.start(3); bot.wait(0.5);
bot.walkTo(-7.5, -9.2, { maxSec: 6, until: () => bot.P.position.y > 0.5 });
say('launch', bot.coast(8));
if (bot.info().local[1] < 3) return 'FAIL: windstone did not reach west terrace ' + JSON.stringify(bot.info());
// Belfry extraction: west terrace slab <-> east belfry slab.
bot.walkTo(-9.5, -23.5, { maxSec: 6 }); bot.settle();
say('west slab', bot.fire('green', -11.69, 4.4, -23.5));
say('east slab ray', bot.ray(11.69, 7.8, -22.5).slice(0, 2));
say('east slab', bot.fire('yellow', 11.69, 7.8, -22.5));
bot.walkTo(-12, -23.5, { maxSec: 3, until: () => bot.P.position.x > 5 });
bot.settle(); say('belfry', bot.info());
{ const r = bot.W.primaryRift, P = bot.P; const c = P.position.clone(); c.y += 0.9; const d = c.sub(r.position); say('dn', d.dot(r.normal), 'u', d.dot(r.right), 'v', d.dot(r.up), 'open', r.openAnim, 'should', r.shouldTransit(P));
  const bb = P.getBoundingBox().clone(); bb.min.x -= 0.15; say('blockers', bot.W.physics._allColliders().filter(c => c.solid && c.box.intersectsBox(bb)).map(c => [c.box.min.toArray().map(v=>+v.toFixed(2)), c.box.max.toArray().map(v=>+v.toFixed(2)), !!c.mesh])); }
if (bot.info().local[1] < 6) return 'FAIL: did not reach belfry ' + JSON.stringify(bot.info());
if (!bot.grab(8.6, 6.78, -20.5)) return 'FAIL: grab belfry relic';
bot.walkTo(10.5, -22.5, { maxSec: 4 }); bot.settle();
bot.walkTo(12, -22.5, { maxSec: 3, until: () => bot.P.position.x < -5 });
bot.settle(); say('back west', bot.info());
if (bot.info().held !== 'relic') return 'FAIL: relic lost';
say('drop chronos', bot.dropAt(-8.8, -21.5, 3.2));
if (!bot.info().buttons.includes('c1a_chronos:1')) return 'FAIL: chronos pedestal off ' + JSON.stringify(bot.info());
// Shuttle: board from the catwalk, hop off onto the relic pillar.
const sh = bot.W.platforms.find(p => p.zoneId === bot.W.activeZone.zoneId);
const shZ = () => sh.position.z - bot.wx(0,0,0).z;
bot.walkTo(-3.2, -16.6, { maxSec: 6 }); bot.settle();
say('on catwalk', bot.info().local, 'shuttle z', shZ().toFixed(2));
let prev = shZ(), boarded = false;
for (let i = 0; i < 1200 && !boarded; i++) {
  bot.step(1); const z = shZ(); const dir = z - prev; prev = z;
  if (z > -17.4 && dir > 0) { // coming back to the catwalk end
    bot.walkTo(0, sh.position.z - bot.wx(0,0,0).z, { maxSec: 0.6, tol: 0.4 }); boarded = true;
  }
}
for (let i = 0; i < 30; i++) bot.step(1);
say('boarded?', bot.info().local, 'shuttle z', shZ().toFixed(2), 'grounded', bot.P.grounded);
let onPillar = false;
for (let i = 0; i < 2400 && !onPillar; i++) {
  bot.step(1);
  if (Math.abs(shZ() + 24.4) < 0.5 && bot.P.position.y > 2.8) {
    bot.walkTo(4.2, -24.4, { maxSec: 1.2, tol: 0.3, jump: true }); onPillar = true;
  }
  if (bot.P.position.y < 0) break;
}
bot.settle(); say('pillar?', bot.info());
if (bot.info().local[0] < 2.9 || bot.info().local[1] < 2.9) return 'FAIL: did not reach relic pillar ' + JSON.stringify(bot.info());
if (!bot.grab(5.1, 3.58, -24.4)) return 'FAIL: grab pillar relic';
bot.settle(); say('holding on pillar', bot.info().local);
if (bot.info().local[1] < 2.9) return 'FAIL: fell off pillar while grabbing';
// Back onto the shuttle when it passes, ride north, hop to the north terrace.
bot.walkTo(3.4, -24.4, { maxSec: 3, tol: 0.15, slow: true }); bot.settle(); say('pillar edge', bot.info().local);
let reboarded = false; prev = shZ();
for (let i = 0; i < 2400 && !reboarded; i++) {
  bot.step(1);
  const dz = shZ() - prev; prev = shZ(); if (Math.abs(shZ() + 24.4) < 1.2) { say('start chase', bot.info().local, shZ().toFixed(2), dz.toFixed(3)); for (let k = 0; k < 12; k++) { bot.chase(() => [0, shZ()], 0.1, { jump: k === 0 }); say('  chase', bot.info().local, 'sh', shZ().toFixed(2), 'g', bot.P.grounded); } reboarded = true; }
}
for (let i = 0; i < 40; i++) bot.step(1);
say('reboarded?', bot.info().local, shZ().toFixed(2));
let off = false;
for (let i = 0; i < 2400 && !off; i++) {
  bot.step(1);
  if (shZ() < -31.6 && bot.P.position.y > 2.8) { bot.walkTo(0, -36.5, { maxSec: 1.5, tol: 0.3, jump: true }); off = true; }
  if (bot.P.position.y < 0) break;
}
bot.settle(); say('north terrace?', bot.info());
if (bot.info().local[2] > -35.5) return 'FAIL: did not reach north terrace ' + JSON.stringify(bot.info());
bot.state.sneak = true;
const hp0 = bot.P.hp;
let minHp = 100; const _t = setInterval(()=>{}, 1000); clearInterval(_t);
bot.walkTo(-2.2, -36.6, { maxSec: 4 }); bot.walkTo(-2.2, -41.5, { maxSec: 6 }); say('past cover', bot.info().local, 'hp', bot.P.hp);
say('drop exit', bot.dropAt(0, -44.2, 3.0));
say('min hp seen?', bot.P.hp);
bot.state.sneak = false;
if (!bot.info().exitOpen) return 'FAIL: exit closed ' + JSON.stringify(bot.info());
bot.state.sneak = true; bot.walkTo(0, -50, { maxSec: 8 }); bot.state.sneak = false;
bot.walkTo(0, -55, { maxSec: 4 }); await bot.pause(1500);
for (let i = 0; i < 20 && bot.info().zone === 3; i++) { await bot.pause(200); bot.walkTo(0, -62, { maxSec: 1 }); }
return bot.info().zone === 4 ? 'PASS' : 'FAIL: zone 4 never activated ' + JSON.stringify(bot.info());
