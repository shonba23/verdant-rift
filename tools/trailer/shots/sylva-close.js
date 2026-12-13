// Closing line over the Sunbeam Aqueducts: "The rift is healed, Weaver. Step softly into the golden dawn."
bot.start(7); await bot.wait(0.3);
await bot.walkTo(1.8, -4.5, { maxSec: 3 });
const y0 = -0.25, y1 = 0.2, n = Math.round(6.6 * 120);
bot.P.yaw = y0; bot.P._targetYaw = y0; await bot.wait(0.5);
cam({ snap: true }); mark('close'); rec(true);
await speak('outro_03');
for (let i = 0; i < n; i++) {
  const t = i / n, e = t * t * (3 - 2 * t);
  bot.P.yaw = y0 + (y1 - y0) * e; bot.P._targetYaw = bot.P.yaw; bot.P.pitch = 0.14 - 0.06 * e; bot.P._targetPitch = bot.P.pitch;
  await bot.step(1);
}
rec(false);
return 'close done';
