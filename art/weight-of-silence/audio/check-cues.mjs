import assert from "node:assert/strict";
import { expeditionGains } from "../../../review/WS-11/modules/src/widgets/ocean-experience/audio/expedition.js";
for (let time = 0; time <= 230; time += .125) {
 const gains = expeditionGains(time);
 assert(gains.every(value => Number.isFinite(value) && value >= 0 && value <= 1));
 assert.deepEqual(expeditionGains(time), gains);
 if (time >= 167 && time <= 176) assert(gains.every(value => value === 0));
}
assert.equal(expeditionGains(60)[1],1);
assert.equal(expeditionGains(145)[2],1);
assert.equal(expeditionGains(195)[3],1);
assert.equal(expeditionGains(230)[4],1);
console.log('PASS: 1841 положений cue, центральная тишина, диапазоны и обратное чтение.');
