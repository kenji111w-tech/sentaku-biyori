/* キュッポのせんたく日和：画面なしの ボット・ソルバー（node tools/solver.js [回数]）
   - runPlan：並べ方（朝の A、雨のあとの B）どおりに 1日を 回す。人の手の おくれを 入れる
     （雨の TAKE_LEAD 秒前に 取りこみ始め、やんで REHANG_LAG 秒後に 干し直す、落ちた物は PICK_LAG 秒後に 拾う）。
   - search：でたらめな 並べ方から 少しずつ 良くする（たねつき・同じ たねなら 同じ結果）。
   - naive：何も考えず 左から つめる（そとの さお → うちの さお → ピンチ）。裏返さない・とめない。 */
'use strict';
var path = require('path');
var S = require(path.join(__dirname, '..', 'js', 'sim.js'));
var TAKE_LEAD = 3, REHANG_LAG = 2, PICK_LAG = 1.5;

function rng(seed) { var a = seed >>> 0; return function () { a |= 0; a = a + 0x6D2B79F5 | 0; var t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }

/* plan = { A:[{row,c}|null …], B:[…], flips:[bool…], pins:[id…] } */
function runPlan(stage, plan, opt) {
  opt = opt || {};
  var s = new S.Sim({ stage: stage }), i, W = s.weather;
  for (i = 0; i < s.items.length; i++) { var a = plan.A[i]; if (a && !s.place(i, a.row, a.c)) return { invalid: true, success: false, score: 0, sim: s }; }
  for (i = 0; i < s.items.length; i++) if (plan.flips && plan.flips[i]) s.flip(i);
  (plan.pins || []).forEach(function (id) { s.pin(id, true); });
  s.start();
  var fallAt = {}, took = false, rehung = false;
  while (s.phase === 'run') {
    if (W.rain && !opt.noTakeIn) {
      if (!took && s.t >= W.rain[0] - TAKE_LEAD - 1e-9) { took = true; for (i = 0; i < s.items.length; i++) if (s.items[i].state === 'hung') s.takeIn(i); }
      if (!rehung && s.t >= W.rain[1] + REHANG_LAG - 1e-9) {
        rehung = true;
        var B = plan.B || plan.A;
        for (i = 0; i < s.items.length; i++) if (s.items[i].dry < 100 && B[i]) s.place(i, B[i].row, B[i].c);
        for (i = 0; i < s.items.length; i++) if (s.items[i].dry < 100 && s.items[i].state !== 'hung') s.rehang(i);
      }
    }
    for (i = 0; i < s.items.length; i++) {
      var it = s.items[i];
      if (it.state === 'fallen') { if (fallAt[i] === undefined) fallAt[i] = s.t; else if (s.t >= fallAt[i] + PICK_LAG) { s.rehang(i); delete fallAt[i]; } }
    }
    s.step();
  }
  var r = s.result(); r.sim = s;
  r.finish = r.success ? Math.max.apply(null, s.items.map(function (it) { return it.doneAt; })) : null;
  return r;
}
function fitness(r) {
  if (r.invalid) return -1;
  if (r.success) return 2000 + (60 - r.finish) + (r.stars === 3 ? 100 : 0);
  var sum = 0; r.sim.items.forEach(function (it) { sum += Math.min(100, it.dry); });
  return sum / r.total;
}
function randomLayout(stage, R, only) {
  var s = new S.Sim({ stage: stage }), n = s.items.length, order = [], i, L = new Array(n).fill(null);
  for (i = 0; i < n; i++) if (!only || only[i]) order.push(i);
  order.sort(function () { return R() - 0.5; });
  order.sort(function (a, b) { return s.items[b].w - s.items[a].w + (R() - 0.5) * 2; });
  for (i = 0; i < order.length; i++) {
    var id = order[i], cand = [];
    S.ROWS.forEach(function (row) { for (var c = 0; c < S.COLS; c++) if (s.canPlace(id, row, c)) cand.push({ row: row, c: c }); });
    if (!cand.length) return null;
    var p = cand[Math.floor(R() * cand.length)]; s.place(id, p.row, p.c); L[id] = p;
  }
  return L;
}
function randomPlan(stage, R) {
  var A = null, B = null, k = 0;
  while (!A && k++ < 50) A = randomLayout(stage, R);
  if (!A) return null;
  var s = new S.Sim({ stage: stage }), W = s.weather, flips = s.items.map(function (it) { return it.canFlip; });
  if (W.rain) { k = 0; while (!B && k++ < 50) B = randomLayout(stage, R); }
  var big = []; s.items.forEach(function (it, i) { if (it.w >= 2 && A[i].row !== 'pin') big.push(i); });
  big.sort(function () { return R() - 0.5; });
  return { A: A, B: B, flips: flips, pins: big.slice(0, W.pins || 0) };
}
function mutate(stage, plan, R) {
  var p = { A: plan.A.slice(), B: plan.B ? plan.B.slice() : null, flips: plan.flips, pins: plan.pins.slice() };
  var s = new S.Sim({ stage: stage }), n = s.items.length, key = p.B && R() < 0.5 ? 'B' : 'A', L = p[key], i;
  var kind = R();
  if (kind < 0.15 && s.weather.pins) {
    var big = []; s.items.forEach(function (it, j) { if (it.w >= 2) big.push(j); });
    p.pins[Math.floor(R() * p.pins.length)] = big[Math.floor(R() * big.length)];
    p.pins = p.pins.filter(function (v, j, a) { return a.indexOf(v) === j; });
    return p;
  }
  // 1〜2こ 外して、でたらめな 空きに 入れ直す
  var m = kind < 0.6 ? 1 : 2, out = [];
  while (out.length < m) { i = Math.floor(R() * n); if (out.indexOf(i) < 0) out.push(i); }
  for (i = 0; i < n; i++) if (out.indexOf(i) < 0 && L[i]) s.place(i, L[i].row, L[i].c);
  for (var q = 0; q < out.length; q++) {
    var id = out[q], cand = [];
    S.ROWS.forEach(function (row) { for (var c = 0; c < S.COLS; c++) if (s.canPlace(id, row, c)) cand.push({ row: row, c: c }); });
    if (!cand.length) return null;
    var pos = cand[Math.floor(R() * cand.length)]; s.place(id, pos.row, pos.c); L[id] = pos;
  }
  return p;
}
function search(stage, opt) {
  opt = opt || {};
  var R = rng(opt.seed || 7), best = null, bf = -1, restarts = opt.restarts || 30, iters = opt.iters || 400;
  for (var r = 0; r < restarts; r++) {
    var cur = randomPlan(stage, R); if (!cur) continue;
    var cf = fitness(runPlan(stage, cur));
    for (var k = 0; k < iters; k++) {
      var nx = mutate(stage, cur, R); if (!nx) continue;
      var nf = fitness(runPlan(stage, nx));
      if (nf >= cf) { cur = nx; cf = nf; }
    }
    if (cf > bf) { bf = cf; best = cur; }
    if (opt.quick && bf >= 2000) break;
  }
  return { plan: best, result: best ? runPlan(stage, best) : null, fitness: bf };
}
/* 何も考えず 左から つめる */
function naivePlan(stage) {
  var s = new S.Sim({ stage: stage }), A = [];
  for (var i = 0; i < s.items.length; i++) { var p = s.firstFree(i); if (p) s.place(i, p.row, p.c); A.push(p); }
  return { A: A, B: null, flips: [], pins: [] };
}
/* でたらめな 並べ方の うち 成功する わりあい（むずかしさの めやす） */
function randomRate(stage, n, seed) {
  var R = rng(seed || 99), ok = 0, tot = 0;
  for (var i = 0; i < n; i++) { var p = randomPlan(stage, R); if (!p) continue; tot++; if (runPlan(stage, p).success) ok++; }
  return ok / Math.max(1, tot);
}
function allDays() {
  var days = S.STAGES.map(function (st) { return { label: 'ステージ' + st.id, stage: st }; });
  S.DAILY.forEach(function (c, i) { days.push({ label: '今日 ' + c[0] + '+' + c[1], stage: { id: 'daily', weather: c[0], load: c[1], seed: 1000 + i } }); });
  return days;
}
function describe(stage, plan) {
  var s = new S.Sim({ stage: stage });
  function lay(L) { return L.map(function (p, i) { return p ? S.TYPES[s.items[i].type].name + '→' + p.row + p.c : ''; }).filter(Boolean).join(' '); }
  return 'A: ' + lay(plan.A) + (plan.B ? '\n   B: ' + lay(plan.B) : '') + (plan.pins.length ? '\n   とめる: ' + plan.pins.join(',') : '');
}
module.exports = { S: S, runPlan: runPlan, search: search, naivePlan: naivePlan, randomRate: randomRate, randomPlan: randomPlan, allDays: allDays, describe: describe, rng: rng, fitness: fitness };

if (require.main === module) {
  var N = +(process.argv[2] || 30);
  allDays().forEach(function (d) {
    var r = search(d.stage, { restarts: N, iters: 400 }), nv = runPlan(d.stage, naivePlan(d.stage)), nv2 = runPlan(d.stage, naivePlan(d.stage), { noTakeIn: true });
    console.log(d.label + '：ソルバー ' + (r.result.success ? '成功 ★' + r.result.stars + '（さいごの1枚 ' + r.result.finish.toFixed(1) + '秒・' + r.result.score + '点）' : '失敗 ' + r.fitness.toFixed(1)) +
      ' ／ 左づめ ' + (nv.success ? '成功' : '失敗 ' + nv.dry + '/' + nv.total) + (d.stage.weather === 'ame' ? '（取りこまない: ' + (nv2.success ? '成功' : '失敗') + '）' : '') +
      ' ／ でたらめ成功 ' + (randomRate(d.stage, 400) * 100).toFixed(1) + '%');
    if (process.env.V) console.log('   ' + describe(d.stage, r.plan));
  });
}
