// Trailer cut of tests/solves/z1.js: rifts on wall and well floor, plunge, momentum fling.
// Trial II: plunge well #1 -> fling onto island, grab relic, plunge well #2 -> fling to north terrace.
bot.start(1); bot.wait(0.5); rec(true); cam({snap:true});
bot.fire('yellow', 0, 5.5, -0.62);
bot.walkTo(6.0, -3.0, { maxSec: 6 }); bot.settle();
bot.fire('green', 6.0, -5.29, -6.0);
say('plunge 1', bot.plunge(6.0, -6.0));
say('after fling 1', bot.coast());
if (bot.info().local[1] < 2) return 'FAIL: fling 1 did not land on island ' + JSON.stringify(bot.info());
bot.wait(0.8); rec(false);
return 'trailer cut: rifts, plunge and fling onto the island';
if (!bot.grab(-3.2, 2.98, -14.5)) return 'FAIL: grab relic';
say('rift B2', bot.fire('yellow', 0, 6.0, -12.42));
bot.walkTo(4.0, -15.0, { maxSec: 6 }); bot.settle();
say('rift A2', bot.fire('green', 7.0, -5.29, -15.0));
say('plunge 2', bot.plunge(7.0, -15.0));
say('after fling 2', bot.coast());
if (bot.info().local[2] > -27) return 'FAIL: fling 2 did not reach north terrace ' + JSON.stringify(bot.info());
if (bot.info().held !== 'relic') return 'FAIL: lost relic during fling';
say('drop', bot.dropAt(0, -33.8));
if (!bot.info().exitOpen) return 'FAIL: exit gate closed';
bot.walkTo(0, -44, { maxSec: 8 }); await bot.pause(1500);
for (let i = 0; i < 20 && bot.info().zone === 1; i++) { await bot.pause(200); bot.walkTo(0, -55, { maxSec: 1 }); }
return bot.info().zone === 2 ? 'PASS' : 'FAIL: zone 2 never activated ' + JSON.stringify(bot.info());
