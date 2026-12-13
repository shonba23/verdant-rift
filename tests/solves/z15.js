bot.start(15); bot.wait(0.5);
const I = () => bot.info();
const cur = () => JSON.stringify(bot.W.aetherCurrents.filter(c => c.zoneId === bot.W.activeZone.zoneId).map(c => Object.keys(c).filter(k => /seg|path|route|len/i.test(k)).map(k => k + '=' + (typeof c[k] === 'number' ? c[k].toFixed(2) : Array.isArray(c[k]) ? c[k].length : typeof c[k]))));
bot.walkTo(6.0, -3.0, {maxSec:6});
say('G S0', bot.fire('green', 12.7, 1.8, -7.2));
say('Y MSE', bot.fire('yellow', 8.5, 1.8, -0.5));
bot.wait(0.5);
say('cur', cur());
// step into the routed current in front of M_SOUTH_E
bot.walkTo(8.5, -1.6, {maxSec:4, until: () => bot.P.inAether});
say('in aether', bot.P.inAether, I().local);
for (let i = 0; i < 600 && (bot.P.inAether || !bot.P.grounded); i++) bot.tick({});
bot.settle();
say('island', I().local, I().hp);
bot.settle(); bot.walkTo(10.8, -21.0, {maxSec:3}); bot.settle();
say('off stream', I().local, bot.P.inAether, I().hp);
bot.state.sneak = true;
bot.walkTo(12.3, -24.0, {maxSec:10}); bot.walkTo(12.3, -29.6, {maxSec:10});
if (!bot.grab(10.6, 0.58, -28.5)) return 'FAIL grab r1 ' + JSON.stringify(I());
say('r1', I().local, I().hp);
bot.walkTo(12.0, -24.0, {maxSec:10});
bot.state.sneak = false;
say('Y MEM', bot.fire('yellow', 12.7, 2.0, -26.5));
bot.wait(0.3);
say('segs', JSON.stringify(bot.W.aetherCurrents.filter(c => c.zoneId === bot.W.activeZone.zoneId)[0].segments.slice(0,3).map(s => [s.start.toArray().map((v,i)=>+(v-[bot.wx(0,0,0).x,bot.wx(0,0,0).y,bot.wx(0,0,0).z][i]).toFixed(2)), s.dir.toArray().map(v=>+v.toFixed(2)), +s.length.toFixed(2)])));
bot.walkTo(11.6, -26.5, {maxSec:4, until: () => bot.P.inAether});
for (let i = 0; i < 900 && (bot.P.inAether || !bot.P.grounded); i++) { bot.tick({}); if (bot.P.inAether && I().local[0] < -9.5) break; }
say('west', I().local, I().held, I().hp);
bot.settle(); bot.walkTo(-9.0, -23.0, {maxSec:4}); bot.settle();
say('bastion', I().local, I().held, bot.P.inAether);
say('drop A', bot.dropAt(-10.6, -22.5, 0));
say('cage', I().buttons);
if (!bot.grab(-10.6, 0.1, -22.5)) return 'FAIL regrab r1';
bot.walkTo(-7.5, -27.0, {maxSec:6});
say('Y FLOOR', bot.fire('yellow', -10.0, 0.01, -29.4));
bot.wait(0.3);
bot.walkTo(-10.0, -29.4, {maxSec:4, until: () => bot.P.inAether});
for (let i = 0; i < 600 && I().local[1] < 4.6; i++) bot.tick({});
say('geyser', I().local, bot.P.inAether);
bot.walkTo(-8.0, -34.0, {maxSec:2, jump:true}); bot.settle();
say('balcony', I().local, I().held, I().hp);
const cageDoor = bot.W.doors.filter(d => d.zoneId === bot.W.activeZone.zoneId).find(d => (d.requiredChannels||[]).includes('c7a_overlook_cage'));
say('cage door', cageDoor && cageDoor.isActive);
bot.walkTo(-8.3, -34.6, {maxSec:4});
say('Y HIGH', bot.fire('yellow', -6.0, 5.6, -31.8));
bot.wait(0.3);
// Send Relic #1 across on the wind by itself.
bot.face(-6.0, 5.3, -34.6); bot.step(30); bot.interact(); 
for (let i = 0; i < 600; i++) { bot.tick({}); }
const relics = () => bot.entities().cubes.map(c => c.p);
say('relic flew', JSON.stringify(relics()));
// Relic #2 from the cage, then ride.
bot.walkTo(-10.8, -34.5, {maxSec:6});
if (!bot.grab(-10.8, 4.78, -38.8)) return 'FAIL grab r2 ' + JSON.stringify(I());
bot.walkTo(-10.8, -34.5, {maxSec:6}); bot.walkTo(-6.0, -34.0, {maxSec:4, until: () => bot.P.inAether});
for (let i = 0; i < 900; i++) { bot.tick({}); if (!bot.P.inAether && I().local[2] < -48.0) break; }
bot.settle();
say('across', I().local, I().held, I().hp);
bot.wait(4); 
bot.state.sneak = true;
bot.walkTo(-8.4, -49.0, {maxSec:10}); bot.walkTo(-8.4, -52.4, {maxSec:10});
say('drop exA', bot.dropAt(-4.8, -53.2, 4.2));
say('exA', I().buttons, I().hp);
const r1 = relics().find(p => p[2] < -46 && Math.abs(p[0] + 6) < 2.5 && p[2] > -50.5);
say('r1 at', r1);
bot.walkTo(-8.4, -49.0, {maxSec:10});
if (!bot.grab(r1[0], r1[1], r1[2])) return 'FAIL grab r1 at gatehouse ' + JSON.stringify(I());
bot.walkTo(-8.4, -49.0, {maxSec:10}); bot.walkTo(-8.4, -54.6, {maxSec:10}); bot.walkTo(2.0, -54.6, {maxSec:20});
say('drop exB', bot.dropAt(4.8, -53.2, 4.2));
say('exB', I().buttons, I().hp, I().exitOpen);
bot.state.sneak = false;
bot.walkTo(0, -55.0, {maxSec:4}); bot.walkTo(0, -60, {maxSec:6}); await bot.pause(1500);
for (let i = 0; i < 20 && I().zone === 15; i++) { await bot.pause(200); bot.walkTo(0, -80, { maxSec: 1 }); }
return I().zone === 16 ? 'PASS' : 'FAIL: zone 16 never activated ' + JSON.stringify(I());
