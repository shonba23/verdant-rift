// Chapter I-B: relic A opens the cage for relic B; smuggle B by rift to power the Chronos lift;
// carry A up the lift over the second veil; bring B over by rift; seat both exit pedestals.
bot.start(4); bot.wait(0.5);
if (!bot.grab(-7.6, 0.58, -7.2)) return 'FAIL: grab A';
say('A on cage', bot.dropAt(-7.2, -11.4));
const cage = bot.W.doors.find(d => d.requiredChannels.includes('c1b_cage'));
bot.wait(1.5);
if (!cage.isActive) return 'FAIL: cage gate closed';
bot.walkTo(8.6, -3.0, { maxSec: 6 }); bot.walkTo(8.6, -6.6, { maxSec: 4 }); bot.settle();
if (!bot.grab(8.6, 0.58, -8.8)) return 'FAIL: grab B ' + JSON.stringify(bot.info());
bot.walkTo(8.6, -3.0, { maxSec: 4 }); bot.settle();
say('B out', bot.info().local);
say('south slab', bot.fire('green', -4.2, 1.6, -0.62));
// NW slab through the central arch (veil passes shots, glass windows do not)
bot.walkTo(2.0, -3.0, { maxSec: 6 }); bot.walkTo(2.0, -12.7, { maxSec: 6 }); bot.settle();
say('NW slab ray', bot.ray(-11.68, 1.6, -21.5).slice(0, 1));
say('NW slab', bot.fire('yellow', -11.68, 1.6, -21.5));
bot.walkTo(-4.2, -2.6, { maxSec: 6 }); bot.settle();
bot.walkTo(-4.2, -0.2, { maxSec: 3, until: () => bot.P.position.z < -14 }); bot.settle();
say('north courtyard', bot.info());
if (bot.info().local[2] > -14 || bot.info().held !== 'relic') return 'FAIL: smuggle B ' + JSON.stringify(bot.info());
say('B on chronos', bot.dropAt(-7.2, -21.5));
if (!bot.info().buttons.includes('c1b_chronos:1')) return 'FAIL: chronos off';
// Back south through the rift pair for relic A.
bot.walkTo(-11.9, -21.5, { maxSec: 3, until: () => bot.P.position.z > -6 }); bot.settle();
say('back south', bot.info().local);
if (!bot.grab(-7.2, 0.3, -11.4)) return 'FAIL: grab A from cage pedestal';
bot.walkTo(-4.2, -2.6, { maxSec: 6 }); bot.settle();
bot.walkTo(-4.2, -0.2, { maxSec: 3, until: () => bot.P.position.z < -14 }); bot.settle();
if (bot.info().local[2] > -14 || bot.info().held !== 'relic') return 'FAIL: smuggle A ' + JSON.stringify(bot.info());
// Ride the Chronos-slowed lift up to the mezzanine.
const lift = bot.W.platforms.find(p => p.zoneId === bot.W.activeZone.zoneId);
const liftY = () => lift.position.y - bot.wx(0,0,0).y;
bot.walkTo(4.5, -22.8, { maxSec: 6, slow: true, tol: 0.15 }); bot.settle();
let rode = false, prevLy = liftY();
for (let i = 0; i < 3000 && !rode; i++) {
  bot.step(1); const ly = liftY(), falling = ly < prevLy; prevLy = ly;
  if (falling && ly < 1.0) { bot.chase(() => [7.2, -23.9], 1.5, { jump: true, tol: 0.4 }); rode = true; }
}
for (let i = 0; i < 3000 && liftY() < 4.2; i++) bot.step(1);
say('on lift top?', bot.info().local, liftY().toFixed(2));
for (let i = 0; i < 3000 && liftY() < 4.25; i++) bot.step(1);
bot.walkTo(7.2, -27.5, { maxSec: 2, jump: true }); bot.settle();
say('mezzanine', bot.info());
if (bot.info().local[1] < 4.4) return 'FAIL: did not reach mezzanine ' + JSON.stringify(bot.info());
bot.state.sneak = true;
bot.walkTo(2.0, -29.8, { maxSec: 6 }); bot.walkTo(2.0, -33.5, { maxSec: 6 }); bot.walkTo(9.6, -34.0, { maxSec: 6 });
bot.state.sneak = false;
say('north catwalk', bot.info().local);
bot.walkTo(9.6, -38, { maxSec: 4 }); bot.walkTo(9.6, -44.5, { maxSec: 6 }); bot.settle();
say('down stairs', bot.info().local);
say('A on exit b', bot.dropAt(3.6, -40.5));
if (!bot.info().buttons.includes('c1b_exit_b:1')) return 'FAIL: exit b off ' + JSON.stringify(bot.info());
// Fetch B by rift: mezzanine east slab <-> NW courtyard slab.
bot.walkTo(9.6, -44.5, { maxSec: 4 }); bot.walkTo(9.6, -35.5, { maxSec: 6 }); bot.settle();
say('up again', bot.info().local);
bot.walkTo(10.4, -34.2, { maxSec: 3 }); bot.settle();
say('mezz slab', bot.fire('green', 11.69, 5.9, -34.2));
bot.walkTo(12, -34.2, { maxSec: 3, until: () => bot.P.position.x < -5 }); bot.settle();
say('courtyard again', bot.info().local);
if (!bot.grab(-7.2, 0.3, -21.5)) return 'FAIL: grab B from chronos pedestal';
bot.walkTo(-10.0, -21.5, { maxSec: 4 }); bot.settle();
bot.walkTo(-12, -21.5, { maxSec: 3, until: () => bot.P.position.x > 5 }); bot.settle();
say('back on mezz', bot.info());
if (bot.info().held !== 'relic' || bot.info().local[1] < 4.4) return 'FAIL: bring B back ' + JSON.stringify(bot.info());
bot.walkTo(9.6, -36.5, { maxSec: 4 }); bot.walkTo(9.6, -44.5, { maxSec: 6 }); bot.settle();
say('B on exit a', bot.dropAt(-5.8, -40.5));
bot.wait(1.5);
if (!bot.info().exitOpen) return 'FAIL: exit closed ' + JSON.stringify(bot.info());
bot.walkTo(0, -50, { maxSec: 8 }); await bot.pause(1500);
for (let i = 0; i < 20 && bot.info().zone === 4; i++) { await bot.pause(200); bot.walkTo(0, -60, { maxSec: 1 }); }
return bot.info().zone === 5 ? 'PASS' : 'FAIL: zone 5 never activated ' + JSON.stringify(bot.info());
