// Trial III: smuggle the key relic around the Purge Veil by rift, open the glass vault, carry the seal relic to the Great Seal.
bot.start(2); bot.wait(0.5);
if (!bot.grab(-7.4, 0.6, -6.5)) return 'FAIL: grab key relic';
say('south slab', bot.fire('green', -4.2, 1.6, -0.62));
bot.walkTo(5.8, -6.3, { maxSec: 6 }); bot.settle();
say('ray NW slab', bot.ray(-10.68, 1.6, -16.5).slice(0, 2));
say('NW slab', bot.fire('yellow', -10.68, 1.6, -16.5));
bot.walkTo(-4.2, -2.5, { maxSec: 6 }); bot.settle();
bot.walkTo(-4.2, -0.2, { maxSec: 3, until: () => bot.P.position.z < -11 });
bot.settle(); say('after transit', bot.info());
if (bot.info().local[2] > -11) return 'FAIL: did not reach north courtyard ' + JSON.stringify(bot.info());
if (bot.info().held !== 'relic') return 'FAIL: key relic lost in transit';
say('drop key', bot.dropAt(-6.5, -16.5));
bot.wait(1.5);
const gate = bot.W.doors.find(d => d.requiredChannels.includes('p3_vault'));
if (!gate.isActive) return 'FAIL: vault gate closed ' + JSON.stringify(bot.info());
// Into the vault: rift on the vault back slab, other rift on the NW slab we are standing near.
bot.walkTo(7.8, -10.0, { maxSec: 6 }); bot.settle();
say('vault slab ray', bot.ray(7.8, 3.8, -24.48).slice(0, 2));
say('vault slab', bot.fire('green', 7.8, 3.8, -24.48));
bot.walkTo(-8.5, -16.5, { maxSec: 8 }); bot.settle();
bot.walkTo(-10.9, -16.5, { maxSec: 3, until: () => bot.P.position.x > 3 });
bot.settle(); say('in vault?', bot.info());
if (bot.info().local[1] < 2.5) return 'FAIL: did not reach vault ' + JSON.stringify(bot.info());
if (!bot.grab(7.8, 2.65, -21.8)) return 'FAIL: grab seal relic';
bot.walkTo(7.8, -17.0, { maxSec: 6 }); bot.settle();
say('drop seal', bot.dropAt(-1.2, -21.8));
if (!bot.info().exitOpen) { bot.wait(3); if (!bot.info().exitOpen) return 'FAIL: great seal closed ' + JSON.stringify(bot.info()); }
bot.wait(4);
bot.walkTo(0, -36, { maxSec: 8 }); await bot.pause(1500);
for (let i = 0; i < 20 && bot.info().zone === 2; i++) { await bot.pause(200); bot.walkTo(0, -50, { maxSec: 1 }); }
return bot.info().zone === 3 ? 'PASS' : 'FAIL: zone 3 never activated ' + JSON.stringify(bot.info());
