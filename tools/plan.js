/* お手本の ならべ方を JSON で 出す（テスト用）：node tools/plan.js → {"1":{A,B,flips,pins},"2":…,"3":…,"daily":…} */
'use strict';
var B = require('./solver.js'), S = B.S, out = {};
S.STAGES.forEach(function (st) { out[st.id] = B.search(st, { restarts: 40, iters: 400, seed: 7 }).plan; });
out.daily = B.search(S.dailyDef(process.argv[2] ? new Date(process.argv[2] + 'T12:00:00') : new Date()), { restarts: 40, iters: 400, seed: 7 }).plan;
console.log(JSON.stringify(out));
