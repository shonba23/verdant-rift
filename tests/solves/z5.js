// Chapter II-A: stealth conservatory. Three relic-to-pedestal stages past six Stalker Blooms.
bot.start(5); bot.wait(0.5);
bot.state.sneak = true;
bot.walkTo(2.5, -6.0, { maxSec: 6 }); bot.walkTo(8.6, -11.8, { maxSec: 6 }); bot.settle();
if (!bot.grab(8.6, 0.58, -14.2)) return 'FAIL: grab relic 1 ' + JSON.stringify(bot.info());
say('after grab 1', bot.info().local); bot.walkTo(10.6, -13.0, { maxSec: 6 }); bot.walkTo(10.6, -15.8, { maxSec: 6 }); bot.walkTo(1.5, -15.8, { maxSec: 8 }); say('to pedestal 1', bot.info().local);
say('stage1 drop', bot.dropAt(-2.6, -14.6));
bot.wait(1.0);
const g1 = bot.W.doors.find(d => d.requiredChannels.includes('c2a_stage1'));
if (!g1.isActive) return 'FAIL: stage-1 gate closed ' + JSON.stringify(bot.info());
bot.walkTo(-7.0, -15.5, { maxSec: 6 }); bot.walkTo(-7.0, -19.0, { maxSec: 6 }); bot.settle();
say('stage 2 entry', bot.info().local);
// Rift up to the west catwalk: ground slab (-11.85, -19.4) <-> catwalk slab (-11.85, 6.4, -23.2).
bot.walkTo(-9.0, -19.4, { maxSec: 4 }); bot.settle();
say('ground slab', bot.fire('green', -11.69, 1.5, -19.4));
say('catwalk slab', bot.fire('yellow', -11.69, 5.8, -23.2));
bot.walkTo(-12, -19.4, { maxSec: 6, until: () => bot.P.position.y > 3.5 }); bot.settle();
say('catwalk', bot.info().local);
if (bot.info().local[1] < 4) return 'FAIL: did not reach catwalk ' + JSON.stringify(bot.info());
if (!bot.grab(-9.8, 4.98, -23.6)) return 'FAIL: grab relic 2';
bot.walkTo(-4.5, -24.5, { maxSec: 6 }); bot.walkTo(-2.5, -25.0, { maxSec: 3 }); bot.settle();
say('dropped down', bot.info().local);
bot.walkTo(3.0, -29.2, { maxSec: 8 });
say('stage2 drop', bot.dropAt(6.8, -29.2));
bot.wait(1.0);
const g2 = bot.W.doors.find(d => d.requiredChannels.includes('c2a_stage2'));
if (!g2.isActive) return 'FAIL: stage-2 gate closed ' + JSON.stringify(bot.info());
bot.walkTo(0, -32.0, { maxSec: 6 }); bot.walkTo(0, -34.4, { maxSec: 6 }); bot.settle();
if (!bot.grab(0, 0.58, -35.8)) return 'FAIL: grab relic 3';
bot.walkTo(-2.4, -36.0, { maxSec: 6 }); bot.walkTo(-2.4, -41.0, { maxSec: 6 });
say('exit drop', bot.dropAt(0, -44.2));
bot.wait(1.0);
if (!bot.info().exitOpen) return 'FAIL: exit closed ' + JSON.stringify(bot.info());
bot.walkTo(0, -50, { maxSec: 8 }); bot.state.sneak = false; await bot.pause(1500);
for (let i = 0; i < 20 && bot.info().zone === 5; i++) { await bot.pause(200); bot.walkTo(0, -60, { maxSec: 1 }); }
return bot.info().zone === 6 ? 'PASS' : 'FAIL: zone 6 never activated ' + JSON.stringify(bot.info());
