// Biome montage: stand just inside each chapter's first room and pan slowly across it.
const pan = async (sec, yaw0, yaw1, pitch = 0.08) => {
  const n = Math.round(sec * 120);
  for (let i = 0; i < n; i++) {
    const t = i / n, e = t * t * (3 - 2 * t);
    bot.P.yaw = yaw0 + (yaw1 - yaw0) * e; bot.P._targetYaw = bot.P.yaw;
    bot.P.pitch = pitch; bot.P._targetPitch = pitch;
    await bot.step(1);
  }
};
const shots = [[5, 0.3, 0.0], [7, -0.2, 0.15], [9, 0.25, -0.05], [11, -0.15, 0.2], [13, 0.2, -0.15], [15, -0.2, 0.15], [17, 0.15, -0.2]];
for (const [z, y0, y1] of shots) {
  bot.start(z); await bot.wait(0.3);
  await bot.walkTo(1.8, -4.5, { maxSec: 3 });
  bot.P.yaw = y0; bot.P._targetYaw = y0; await bot.wait(0.5);
  cam({ snap: true }); mark('zone' + z); rec(true);
  await pan(2.2, y0, y1);
  rec(false);
  await bot.pause(50);
}
return 'montage done';
