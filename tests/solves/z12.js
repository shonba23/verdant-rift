// Vault of Still Time. Jump through the paired west rifts carrying the relic,
// land on the clerestory sill above the veil, then hop onto the balcony.
bot.start(12); bot.wait(0.5);
bot.walkTo(-5, -5);
bot.fire('green', -11.7, 2, -6.5);
bot.fire('yellow', -11.7, 7.6, -10.5);
bot.grab(-8.5, 0.95, -5.2);
bot.walkTo(-10.65, -6.5);
bot.walkTo(-14, -6.5, { jump: true, until: () => bot.info().local[1] > 4, maxSec: 1 });
bot.walkTo(-9, -22, { maxSec: 2, until: () => bot.info().grounded });
bot.walkTo(-7, -19, { jump: true, maxSec: 1 });
bot.settle();

if (bot.info().held !== 'relic' || bot.info().local[1] < 3.5) return 'FAIL: west balcony';

// Light the first receiver and ride the slow shuttle to the upper pedestal.
const prism = bot.W.prisms.find(p => p.zoneId === bot.W.activeZone.zoneId);
const aim = (x, z) => {
  const t = bot.wx(x, 0, z);
  prism.rotateBy(Math.atan2(prism.position.x - t.x, prism.position.z - t.z) - prism.yaw, bot.W);
};
aim(11.55, -28.45);
bot.walkTo(5.4, -21.9, { maxSec: 4 });
bot.settle();
bot.wait(1);
const shuttle = bot.W.platforms.find(p => p.zoneId === bot.W.activeZone.zoneId);
for (let i = 0; i < 300 && shuttle.position.y - bot.wx(0, 0, 0).y > 0.45; i++) bot.wait(0.1);
bot.walkTo(5.4, -28, { jump: true, maxSec: 0.72 });
bot.settle();
for (let i = 0; i < 240 && bot.info().local[1] < 3.4; i++) bot.wait(0.1);
bot.walkTo(5.4, -35.8, { jump: true, maxSec: 1, until: () => bot.info().local[2] < -35.5 });
bot.settle();
bot.dropAt(1.8, -35.8, 3.6);
bot.wait(1);

if (!bot.info().buttons.includes('c5b_vault_a:1') || !bot.info().receivers.includes('c5b_vault_b:1')) return 'FAIL: vault locks';
await bot.pause(150);

// The gate stays open while we move the same prism around the sundial.
bot.walkTo(1.8, -25, { maxSec: 3 });
bot.settle();
if (!bot.grab(1.8, 0.5, -23)) return 'FAIL: prism';
bot.walkTo(-4, -29, { maxSec: 2 });
bot.walkTo(-4, -40, { maxSec: 3 });
bot.walkTo(3, -40, { maxSec: 2 });
bot.dropAt(3, -43.5);
aim(-11.55, -49.2);
bot.wait(3);

if (!bot.info().receivers.includes('c5b_exit_a:1')) return 'FAIL: sanctum receiver';
bot.walkTo(-7, -39.5, { maxSec: 3 });
if (!bot.grab(-8.4, 0.95, -39.5)) return 'FAIL: second relic';
bot.walkTo(-7, -49.5, { maxSec: 3 });
bot.dropAt(6.8, -49.5);
bot.wait(1);

if (!bot.info().exitOpen) return 'FAIL: sanctum exit ' + JSON.stringify(bot.info());
bot.walkTo(0, -50, { maxSec: 2 });
bot.walkTo(0, -56, { maxSec: 6 });
await bot.pause(1500);
for (let i = 0; i < 20 && bot.info().zone === 12; i++) {
  await bot.pause(200);
  bot.walkTo(0, -70, { maxSec: 1 });
}
return bot.info().zone === 13 ? 'PASS' : 'FAIL: zone transition ' + JSON.stringify(bot.info());
