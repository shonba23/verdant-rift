// Trailer cut of tests/solves/z11.js: the windstone launch, rifts and Chronos dome, then boarding the slowed shuttle.
// Chapter V-A: windstone to the east balcony, rift across for relic #1, slow Shuttle #1 with Chronos,
// leap the out-of-phase shuttles to the pier, slow Shuttle #3, then light the north terrace receiver.
bot.start(11); bot.wait(0.5); rec(true); cam({snap:true});
const loc = (p) => { const o = bot.wx(0,0,0); return [p.position.x - o.x, p.position.y - o.y, p.position.z - o.z].map(v => +v.toFixed(2)); };
const plats = bot.W.platforms.filter(p => p.zoneId === bot.W.activeZone.zoneId);
bot.walkTo(8.0, -6.0, { maxSec: 4 });
bot.walkTo(8.0, -8.5, { maxSec: 3, until: () => bot.P.position.y - bot.wx(0,0,0).y > 0.5 });
await bot.pause(150); say('launch', bot.coast(8).local);
if (bot.info().local[1] < 3.4) return 'FAIL: windstone ' + JSON.stringify(bot.info());
bot.walkTo(9.5, -16.0, { maxSec: 3 });
await bot.pause(150); say('W1', bot.fire('yellow', -11.69, 5.0, -16.0));
await bot.pause(150); say('E1', bot.fire('green', 11.69, 5.0, -16.0));
bot.walkTo(12.5, -16.0, { maxSec: 3, until: () => bot.P.position.x - bot.wx(0,0,0).x < 0 }); bot.settle();
await bot.pause(150); say('belfry', bot.info().local);
if (!bot.grab(-8.5, 4.18, -15.2)) return 'FAIL: grab relic 1 ' + JSON.stringify(bot.info());
bot.walkTo(-12.5, -16.0, { maxSec: 3, until: () => bot.P.position.x - bot.wx(0,0,0).x > 0 }); bot.settle();
await bot.pause(150); say('back east', bot.info().local, bot.info().held);
await speak('react_chronos_first');
await bot.pause(150); say('chronos1', bot.dropAt(8.6, -18.0, 3.6)); bot.wait(0.5);
if (!bot.info().buttons.includes('c5a_chronos_1:1')) return 'FAIL: chronos 1';
rec(false); say('--- cut: windstone, rifts and Chronos dome ---');
const [s1, s2, s3] = plats;
const sx = (s) => loc(s)[0];
bot.walkTo(8.0, -13.2, { maxSec: 3 }); bot.plunge(8.0, -10.5); bot.settle();
bot.walkTo(0, -10.9, { maxSec: 4, tol: 0.15 }); bot.settle();
await bot.pause(150); say('terrace edge', bot.info().local, 's1', loc(s1));
// Board Shuttle #1 (slowed) as it passes the middle.
let _w = 0; for (; _w < 3000 && !(Math.abs(sx(s1)) < 4.0); _w++) bot.step(1);
rec(true); cam({ snap: true });
for (let i = 0; i < 3000 && !(Math.abs(sx(s1)) < 1.0); i++) { if (i % 600 === 599) await bot.pause(30); bot.step(1); }
bot.chase(() => [sx(s1), -15.8], 1.5, { jump: true, tol: 0.5 });
bot.wait(2.5); rec(false);
await bot.pause(150); say('on s1?', bot.info().local, loc(s1));
return 'trailer segments recorded';
if (Math.abs(bot.info().local[2] + 15.8) > 2) return 'FAIL: board s1 ' + JSON.stringify(bot.info());
// Jump to Shuttle #2 when it passes over/near us.
// Stand still while riding: Blooms only react to your own movement, not the shuttle's.
// Leap north when Shuttle #2 will be under us on landing (~0.35 s later).
let prevX2 = sx(s2), hopped = false;
for (let i = 0; i < 8000 && !hopped; i++) {
  if (i % 600 === 599) await bot.pause(30);
  bot.step(1); if (bot.P.hp < 95) { prevX2 = sx(s2); continue; } const x2 = sx(s2), v2 = (x2 - prevX2) * 120; prevX2 = x2;
  if (Math.abs(x2 + v2 * 0.35 - bot.info().local[0]) < 0.6 && Math.abs(v2) > 1) {
    const zx = bot.info().local[0];
    bot.walkTo(zx, -23.0, { maxSec: 0.5, jump: true, tol: 0.1 }); hopped = true;
  }
}
bot.settle(1);
await bot.pause(150); say('on s2?', bot.info().local, loc(s2));
if (Math.abs(bot.info().local[2] + 21.8) > 2 || bot.info().local[1] < -0.5) return 'FAIL: board s2 ' + JSON.stringify(bot.info());
for (let i = 0; i < 6000 && !(Math.abs(bot.info().local[0]) < 1.2 && bot.P.hp > 95); i++) { if (i % 600 === 599) await bot.pause(30); bot.step(1); }
bot.walkTo(bot.info().local[0], -26.9, { maxSec: 0.8, jump: true, tol: 0.1 }); bot.settle();
await bot.pause(150); say('pier', bot.info().local, bot.info().hp);
if (bot.info().local[2] > -25.8) return 'FAIL: pier ' + JSON.stringify(bot.info());
// Long sneaks run in chunks so the page can collect garbage between them.
const aw = async (x, z, opts = {}) => { for (let n = 0; n < 60; n++) { const r = bot.walkTo(x, z, { ...opts, maxSec: 1 }); if (r.ok) return r; await bot.pause(30); } return bot.info(); };
const blooms = () => bot.W.turrets.filter(t => t.zoneId === bot.W.activeZone.zoneId);
const uproot = async (bx, bz, fx, fz) => { await aw(fx, fz, { tol: 0.25 }); bot.settle(1); bot.interact(bx, 0.9, bz); bot.wait(0.5); };
bot.state.sneak = true;
await aw(1.2, -33.4);
await uproot(-6.8, -31.8, -7.6, -32.9);
await uproot(6.8, -31.8, 7.6, -32.9);
await bot.pause(150); say('blooms', JSON.stringify(blooms().map(t => [loc(t), t.tipped])), bot.info().hp);
bot.state.sneak = false;
if (!bot.grab(-9.2, 0.58, -30.5)) return 'FAIL: grab relic 2';
bot.walkTo(0, -33.0, { maxSec: 6 }); bot.walkTo(7.0, -33.0, { maxSec: 6 });
await bot.pause(150); say('chronos2', bot.dropAt(9.2, -30.5, 0)); bot.wait(0.5);
if (!bot.info().buttons.includes('c5a_chronos_2:1')) return 'FAIL: chronos 2 ' + JSON.stringify(bot.info());
const s3y = () => loc(s3)[1];
bot.walkTo(0, -33.2, { maxSec: 6, tol: 0.2 });
for (let i = 0; i < 6000 && !(s3y() < -0.2); i++) { if (i % 600 === 599) await bot.pause(30); bot.step(1); }
bot.walkTo(0, -36.2, { maxSec: 2, tol: 0.3 });
for (let i = 0; i < 6000 && !(s3y() > 3.0); i++) { if (i % 600 === 599) await bot.pause(30); bot.step(1); }
await bot.pause(150); say('s3 top', bot.info().local, loc(s3));
bot.walkTo(0, -45.9, { maxSec: 2, tol: 0.2, jump: true }); bot.settle();
await bot.pause(150); say('north terrace', bot.info().local, bot.info().hp);
if (bot.info().local[1] < 3.4 || bot.info().local[2] > -45.3) return 'FAIL: north terrace ' + JSON.stringify(bot.info());
bot.state.sneak = true;
await aw(5.0, -45.9); await aw(11.0, -46.2); await aw(11.0, -49.5);
await uproot(6.8, -50.2, 7.7, -50.8);
await bot.pause(150); say('bloom4', JSON.stringify(blooms().map(t => [loc(t), t.tipped])), bot.info().hp);
const prism = bot.W.prisms.find(p => p.zoneId === bot.W.activeZone.zoneId);
const aim = (pr, tx, tz) => { const o = bot.wx(0, 0, 0); const dx = tx + o.x - pr.position.x, dz = tz + o.z - pr.position.z; pr.rotateBy(Math.atan2(-dx, -dz) - pr.yaw, bot.W); };
if (!bot.grab(8.2, 4.18, -47.2)) return 'FAIL: grab prism';
bot.walkTo(4.0, -47.6, { maxSec: 20 });
await bot.pause(150); say('prism', bot.dropAt(3.0, -49.2, 3.6)); bot.wait(0.3);
aim(prism, -11.55, -52.8); bot.wait(3.0);
await bot.pause(150); say('stage3', bot.info().receivers, JSON.stringify(blooms().map(t => [loc(t), t.tipped])), bot.info().hp);
if (!bot.info().receivers.includes('c5a_exit_a:1')) return 'FAIL: receiver A';
bot.state.sneak = false;
if (!bot.grab(9.6, 4.18, -51.5)) return 'FAIL: grab relic 3';
bot.walkTo(6.0, -52.8, { maxSec: 6 }); bot.walkTo(-3.0, -46.2, { maxSec: 8 });
await bot.pause(150); say('relic -> B', bot.dropAt(-6.2, -47.2, 3.6)); bot.wait(1.0);
if (!bot.info().exitOpen) return 'FAIL: exit closed ' + JSON.stringify(bot.info());
bot.walkTo(0, -52.0, { maxSec: 6 }); bot.walkTo(0, -56, { maxSec: 6 }); await bot.pause(1500);
for (let i = 0; i < 20 && bot.info().zone === 11; i++) { await bot.pause(200); bot.walkTo(0, -76, { maxSec: 1 }); }
return bot.info().zone === 12 ? 'PASS' : 'FAIL: zone 12 never activated ' + JSON.stringify(bot.info());
