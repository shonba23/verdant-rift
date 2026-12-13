// Trailer cut of tests/solves/z0.js: portal leapfrog up to the west balcony.
// Trial I: portal leapfrog to the west balcony, carry the relic to the pedestal, exit.
bot.start(0); bot.wait(0.5); rec(true); cam({snap:true});
bot.fire('green', -9.7, 1.4, -6.5); bot.fire('yellow', 9.7, 4.8, -16.5);
bot.walkTo(-9.6, -6.5, { maxSec: 5, until: () => bot.P.position.x > 5 }); bot.wait(0.6);
if (bot.info().local[1] < 3) return 'FAIL: did not reach east balcony ' + JSON.stringify(bot.info());
bot.fire('green', -9.7, 4.8, -22.5);
bot.walkTo(9.8, -16.5, { maxSec: 5, until: () => bot.P.position.x < -5 }); bot.wait(0.6);
if (bot.info().local[1] < 3 || bot.info().local[0] > -3) return 'FAIL: did not reach west balcony ' + JSON.stringify(bot.info());
bot.wait(0.5); rec(false);
return 'trailer cut: portal leapfrog to both balconies';
bot.grab(-7.2, 3.98, -22.5);
if (bot.info().held !== 'relic') return 'FAIL: could not grab relic';
say('before drop', bot.W.cubes.map(c => c.position.toArray().map(v=>+v.toFixed(2))), bot.info()); say('drop', bot.dropAt(0, -24.5));
if (!bot.info().exitOpen) return 'FAIL: exit gate closed ' + JSON.stringify(bot.info());
bot.walkTo(0, -36, { maxSec: 8 });
await bot.pause(1500);
bot.walkTo(0, -44, { maxSec: 8 });
for (let i = 0; i < 20 && bot.info().zone === 0; i++) { await bot.pause(200); bot.walkTo(0, -47, { maxSec: 1 }); }
return bot.info().zone === 1 ? 'PASS' : 'FAIL: zone 1 never activated ' + JSON.stringify(bot.info());
