// Cold open: SYLVA speaks while the camera glides through two late-game spaces.
const glide = async (sec, yaw0, yaw1, pitch = 0.06, f = 0.35) => {
  const n = Math.round(sec * 120);
  for (let i = 0; i < n; i++) {
    const t = i / n, e = t * t * (3 - 2 * t);
    bot.P.yaw = yaw0 + (yaw1 - yaw0) * e; bot.P._targetYaw = bot.P.yaw;
    bot.P.pitch = pitch; bot.P._targetPitch = pitch;
    await bot.step(1, { f });
  }
};
// Opening: "They tore the sky to conquer time... and the forest answered."
bot.start(18); await bot.wait(0.3);
await bot.walkTo(1.8, -4.5, { maxSec: 3 });
bot.P.yaw = 0.35; cam({ snap: true }); mark('open'); rec(true);
await speak('intro_01'); await glide(4.3, 0.35, 0.05, 0.1);
await speak('intro_02'); await glide(3.6, 0.05, -0.25, 0.1);
rec(false);
// "Awaken, Echo. Mend what was broken."
bot.start(3); await bot.wait(0.3);
bot.P.yaw = -0.45; cam({ snap: true }); mark('awaken'); rec(true);
await speak('intro_03'); await glide(4.8, -0.45, -0.2, 0.04, 0.15);
rec(false);
// The closing line is shot separately in sylva-close.js.
return 'sylva done';
