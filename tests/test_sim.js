/* キュッポのせんたく日和：シミュレーションの 確かめ（画面なし）。使い方: node tests/test_sim.js */
'use strict';
var path = require('path');
var B = require(path.join(__dirname, '..', 'tools', 'solver.js')), S = B.S;
var fails = 0;
function ok(c, msg, info) { console.log((c ? '  OK  ' : '  NG  ') + msg + (!c && info !== undefined ? '  … ' + JSON.stringify(info) : '')); if (!c) fails++; }
function near(a, b, e) { return Math.abs(a - b) <= (e || 1e-6); }
function mk(weather, load, seed) { return new S.Sim({ stage: { id: 't', weather: weather, load: load, seed: seed || 1 } }); }
var NOSHADE = { L0: 0, tL: 1, tR: 59, R1: 0 };
function W(o) { return Object.assign({ id: 'w', name: 'w', wind: 1, gusts: [], pFall: 0, pins: 0, rain: null, shadow: NOSHADE }, o); }

console.log('[朝・時計]');
var s = mk('hare', 'a');
ok(s.phase === 'morning' && s.clock() === '9:00', '朝は 9:00');
ok(s.step() === false && s.t === 0 && s.clock() === '9:00', 'スタートまで 時計は 進まない（step しても 9:00）');
s.place(0, 'in', 4); s.start(); s.run(60);
ok(s.phase === 'end' && s.clock() === '17:00' && s.tick === 1200, '60秒（1200こま）で 17:00・おわり', [s.clock(), s.tick]);
ok(S.clockOf(30) === '13:00' && S.clockOf(7.5) === '10:00', '時計：30秒＝13:00、7.5秒＝10:00');

console.log('[置ける 場所]');
s = new S.Sim({ stage: { weather: 'hare', load: ['sock', 'sock', 'hanky', 'tee', 'tee', 'parka', 'jeans', 'towel'], seed: 1 } });
ok(s.canPlace(6, 'out', 5) && !s.canPlace(6, 'out', 6), 'ジーンズ（3マス）は 5マス目まで（はみ出す所は 置けない）');
ok(s.place(6, 'out', 0) && !s.canPlace(7, 'out', 2) && s.canPlace(7, 'out', 3), '使う マス数ぶん 空いている 所だけ（重なる所は 置けない）');
ok(!s.canPlace(3, 'pin', 0) && !s.canPlace(5, 'pin', 2) && !s.canPlace(6, 'pin', 0) && !s.canPlace(7, 'pin', 0), '小物 いがいは ピンチハンガーに 置けない');
ok(s.canPlace(0, 'pin', 0) && s.canPlace(2, 'pin', 5) && !s.canPlace(0, 'pin', 6), '小物は ピンチハンガーの 6か所に 置ける');
s.place(0, 'pin', 2); ok(!s.canPlace(1, 'pin', 2) && s.canPlace(1, 'pin', 3), 'ピンチハンガーも 1か所に 1つ');
s.place(3, 'out', 3); s.place(4, 'out', 5); ok(!s.canPlace(5, 'out', 6) && s.firstFree(5, ['out']) === null && s.canPlace(1, 'out', 7), 'さおが うまると 2マスの 物は 置けない（1マスなら 置ける）');

console.log('[乾き方]');
s = new S.Sim({ stage: { weather: W({}), load: ['sock', 'tee', 'jeans', 'towel', 'hanky', 'parka'], seed: 1 } });
s.place(0, 'in', 0); s.place(1, 'in', 2); s.place(2, 'out', 0); s.place(3, 'in', 5); s.place(5, 'out', 4); s.flip(5);
s.start(); s.run(1);
ok(near(s.items[0].dry, 4.5), '日なたの くつした：1秒で 4.5%', s.items[0].dry);
ok(near(s.items[1].dry, 3), '日なたの Tシャツ：1秒で 3%', s.items[1].dry);
ok(near(s.items[2].dry, 4 * S.TYPES.jeans.k), '風の当たる ジーンズ：(3+1)×' + S.TYPES.jeans.k, s.items[2].dry);
ok(near(s.items[3].dry, 3 * S.TYPES.towel.k), 'うちの さおの バスタオル：3×' + S.TYPES.towel.k, s.items[3].dry);
ok(near(s.items[5].dry, 4 * 1.2), '裏返した パーカー（そと）：(3+1)×1.2', s.items[5].dry);
ok(s.items[4].dry === 0, 'かごの 中は 乾かない');
s = new S.Sim({ stage: { weather: W({}), load: ['sock', 'sock', 'tee', 'tee'], seed: 1 } });
s.place(0, 'pin', 0); s.place(1, 'pin', 1); s.place(2, 'in', 0); s.place(3, 'in', 3); s.start(); s.run(1);
ok(near(s.items[0].dry, 3) && near(s.items[1].dry, 3), 'となりと くっつくと −1（くつした (3−1)×1.5＝3%）', s.items[0].dry);
ok(near(s.items[2].dry, 3) && near(s.items[3].dry, 3), '1マス あければ おそくならない');
s = new S.Sim({ stage: { weather: W({ wind: 2 }), load: ['tee'], seed: 1 } }); s.place(0, 'out', 0); s.start(); s.run(1);
ok(near(s.items[0].dry, 5), '風の強い日の そとの さお：3+2');

console.log('[かげ]');
s = new S.Sim({ stage: { weather: W({ shadow: { L0: 2, tL: 20, tR: 40, R1: 2 } }), load: ['sock', 'sock', 'sock', 'tee'], seed: 1 } });
ok(s.shadeAt('in', 0, 0) && s.shadeAt('in', 1, 0) && !s.shadeAt('in', 2, 0), '朝 9時：左の 2マスが かげ');
ok(!s.shadeAt('in', 0, 20) && !s.shadeAt('in', 7, 30), 'ひる：かげなし');
ok(s.shadeAt('in', 7, 60) && s.shadeAt('in', 6, 60) && !s.shadeAt('in', 5, 60), '夕方 17時：右の 2マスが かげ');
ok(s.shadow(5).L < s.shadow(0).L && s.shadow(50).R < s.shadow(60).R && s.shadow(45).R > 0, 'かげは 時刻とともに 動く');
s.place(0, 'in', 0); s.place(1, 'in', 4); s.place(3, 'in', 6); s.start(); s.run(1);
ok(near(s.items[0].dry, 1.5) && near(s.items[1].dry, 4.5), 'かげの くつしたは 1.5%／秒、日なたは 4.5%／秒', [s.items[0].dry, s.items[1].dry]);
s.run(19); var d20 = s.items[0].dry;
ok(d20 < 4.5 * 20 - 10 && d20 > 1.5 * 20, 'かげが 引くと 早くなる（20秒で かげ 30%より 多く、日なた 90%より 少ない）', d20);
s = new S.Sim({ stage: { weather: W({ shadow: { L0: 2, tL: 20, tR: 40, R1: 2 } }), load: ['towel'], seed: 1 } });
s.place(0, 'in', 5); s.start(); s.run(30); var rNoon = s.rateOf(0); s.run(25); var rEve = s.rateOf(0);
ok(near(rNoon, 3 * S.TYPES.towel.k) && rEve < rNoon - 0.3 && rEve > 0, '夕方の かげに 入った バスタオルは おそくなる（ひる ' + rNoon.toFixed(2) + ' → 夕方 ' + rEve.toFixed(2) + '%／秒）');

console.log('[取りこみ・雨]');
s = new S.Sim({ stage: { weather: W({ rain: [10, 14] }), load: ['sock', 'sock', 'tee', 'tee'], seed: 1 } });
s.place(0, 'in', 0); s.place(1, 'in', 2); s.place(2, 'in', 4); s.start(); s.run(8);
var d0 = s.items[0].dry; s.takeIn(0); s.run(1.9); var dBefore = s.items[1].dry; s.run(2.1);
ok(dBefore > 30 && s.items[1].dry === 0 && s.items[2].dry === 0, '雨に 当たった 物は 0% に もどる（' + dBefore.toFixed(0) + '% → 0%）', [s.items[1].dry, s.items[2].dry]);
s.run(6);
ok(near(s.items[0].dry, d0) && s.items[0].state === 'basket', '取りこんだ 物は 乾きが 変わらない（雨でも）', [d0, s.items[0].dry]);
ok(near(s.items[1].dry, 4.5 * 4, 0.3), '雨が やむと 0% から また 乾く', s.items[1].dry);
ok(s.rehang(0) && s.items[0].state === 'hung' && s.items[0].row === 'in' && s.items[0].c === 0, '干し直すと 前の 場所へ');
s.run(1); ok(s.items[0].dry > d0, '干し直すと また 乾く');
ok(s.takeIns === 1 && s.wasted === 0, '雨が やむまでの 取りこみは「むだ」に 数えない');
s.takeIn(1); ok(s.wasted === 1, '雨が やんだ あとの 取りこみは「むだ」に 数える');
s = new S.Sim({ stage: { weather: W({ rain: [10, 14] }), load: ['sock'], seed: 1 } });
s.place(0, 'in', 0); s.start(); s.run(9); s.takeIn(0); s.run(2); s.rehang(0);
ok(s.items[0].dry === 0, '雨の 中で 干すと ぬれる');

console.log('[つよい風]');
var wk = W({ wind: 2, gusts: [5, 15, 25, 35, 45], pFall: 0.6, pins: 2 });
function gustRun(pin) { var q = new S.Sim({ stage: { weather: wk, load: ['tee', 'jeans', 'towel', 'sock', 'tee'], seed: 5 } }); q.place(0, 'out', 0); q.place(1, 'out', 2); q.place(2, 'in', 0); q.place(3, 'out', 7); q.place(4, 'in', 4); if (pin) { q.pin(0, true); q.pin(1, true); } q.start(); q.run(60); return q; }
var g1 = gustRun(false), g2 = gustRun(false), g3 = gustRun(true);
ok(g1.falls > 0, 'とめていない 大きい物は つよい風で 落ちる（' + g1.falls + '回）');
ok(JSON.stringify(g1.result().items) === JSON.stringify(g2.result().items) && g1.falls === g2.falls, '同じ たね・同じ ならべ方なら 同じ結果');
ok(g3.falls === 0, 'せんたくばさみで とめた 物は 落ちない');
ok(g1.items[2].state === 'hung' && g1.items[4].state === 'hung' && g1.items[3].state === 'hung', 'うちの さおの 物・小物は 落ちない');
var q = new S.Sim({ stage: { weather: W({ wind: 2, gusts: [10], pFall: 1, pins: 1 }), load: ['tee', 'tee', 'sock'], seed: 1 } });
q.place(0, 'out', 0); q.place(2, 'pin', 0); q.start(); q.run(10); var before = q.items[0].dry; q.run(0.05);
ok(q.items[0].state === 'fallen' && near(q.items[0].dry, before - 30), '落ちると 乾き −30%', [before, q.items[0].dry]);
var f = q.items[0].dry; q.run(2); ok(near(q.items[0].dry, f), '落ちている 間は 乾かない');
ok(q.rehang(0) && q.items[0].state === 'hung', 'ひろって 干し直せる');
ok(!q.pin(2, true) && q.pin(0, true) && !q.pin(1, true) && q.pinsLeft === 0, 'せんたくばさみは さおの 大きい物だけ・数に かぎり');
q.takeIn(0); ok(q.pinsLeft === 1 && !q.items[0].pinned, 'かごに もどすと せんたくばさみが もどる');

console.log('[成功・失敗・★・点]');
s = new S.Sim({ stage: { weather: W({}), load: ['sock', 'hanky'], seed: 1 } }); s.place(0, 'in', 0); s.place(1, 'in', 3); s.start(); s.run(60);
var r = s.result();
ok(r.success && r.stars === 3 && r.dry === 2, '17時に ぜんぶ 100% → 成功 ★3');
ok(r.score === 200 + 2 * Math.floor(60 - s.items[0].doneAt) * 5, '点＝乾いた枚数×100＋早く乾いた ボーナス（のこり秒×5）', r.score);
s = new S.Sim({ stage: { weather: W({}), load: ['sock', 'towel'], seed: 1 } }); s.place(0, 'in', 0); s.place(1, 'in', 1); s.start(); s.run(60);
r = s.result(); ok(!r.success && r.dry === 1 && r.stars === 1, '1つでも 100% 未満 → 失敗（90%以上が 半分以上なら ★1）', r);
s = new S.Sim({ stage: { weather: W({}), load: ['sock', 'hanky'], seed: 1 } }); s.place(0, 'in', 0); s.place(1, 'in', 3); s.start(); s.run(40); s.takeIn(0); s.run(20);
ok(s.result().success && s.result().stars === 2, '成功でも むだな 取りこみが あると ★2');
s = new S.Sim({ stage: { weather: W({}), load: ['towel', 'jeans', 'sock'], seed: 1 } }); s.place(2, 'in', 0); s.start(); s.run(60);
ok(s.result().stars === 0 && !s.result().success, '90%以上が 半分 未満 → ★0');

console.log('[こい色の 服・色あせ]');
function fadeSim(shadow, rain) { return new S.Sim({ stage: { weather: W({ shadow: shadow || NOSHADE, rain: rain || null }), load: ['teeD', 'teeD', 'teeD', 'parkaD', 'tee', 'parka'], seed: 1 } }); }
s = fadeSim(); s.place(0, 'in', 0); s.place(1, 'in', 3); s.flip(1); s.place(3, 'out', 0); s.place(4, 'in', 6); s.start(); s.run(1);
ok(near(s.items[0].fade, S.RATE.fade) && S.RATE.fade === 4, 'こい色の 服を 日なたに おもての まま：色あせ 1秒に 4', s.items[0].fade);
ok(s.items[1].fade === 0, '裏返していれば 色あせしない');
ok(s.items[2].fade === 0, 'かごの 中は 色あせしない');
ok(near(s.items[3].fade, 4), 'くろい パーカーも 同じ');
ok(s.items[4].fade === 0 && !s.items[4].dark, 'ふつうの 色の 服は 色あせしない');
ok(near(s.items[0].dry, 3) && near(s.items[1].dry, 3), 'こいあおの Tシャツは 裏返しても 乾く 速さは 同じ（色あせを ふせぐだけ）', [s.items[0].dry, s.items[1].dry]);
s.run(23.9); ok(!s.items[0].faded && s.items[0].fade < 100, '24.9秒では まだ（' + s.items[0].fade.toFixed(1) + '）');
var ev = []; s.listener = function (n, a) { if (n === 'faded' || n === 'fadeSoon') ev.push(n + a.id); };
s.run(0.2); ok(s.items[0].faded && s.items[0].fade === 100 && ev.indexOf('faded0') >= 0, '日なた 25秒で 色あせ（知らせが 出る）', ev);
s.flip(0); s.run(5); ok(s.items[0].faded, '色あせは もどらない（あとから 裏返しても）');
s = fadeSim(); s.place(3, 'in', 0); s.place(5, 'in', 3); s.flip(3); s.flip(5); s.start(); s.run(1);
ok(near(s.items[3].dry, 3.6) && near(s.items[5].dry, 3.6) && s.items[3].fade === 0, 'くろい パーカーは 裏返すと 20% 早く 乾き、色あせも しない');
s = fadeSim({ L0: 3, tL: 1e9, tR: 59, R1: 0 });   // 左の 3マスが ずっと かげ
s.place(0, 'in', 0); s.place(1, 'in', 2); s.place(2, 'in', 5); s.start(); s.run(2);
ok(s.items[0].fade === 0, '日かげでは 色あせしない');
ok(near(s.items[1].fade, 4) && near(s.items[2].fade, 8), '半分だけ 日なたなら 半分の 速さ', [s.items[1].fade, s.items[2].fade]);
s = fadeSim(null, [0, 10]); s.place(0, 'in', 0); s.start(); s.run(5); ok(s.items[0].fade === 0, '雨の 間は 色あせしない');
s = fadeSim(); s.place(0, 'in', 0); s.start(); s.run(12.2); ev = []; s.listener = function (n) { ev.push(n); }; s.run(0.5);
ok(ev.indexOf('fadeSoon') >= 0, '半分（50）を こえると「あせそう」の 知らせ');
function starRun(load, f) { var q = new S.Sim({ stage: { weather: W({}), load: load, seed: 1 } }); f(q); q.run(60); return q.result(); }
r = starRun(['teeD', 'sock'], function (q) { q.place(0, 'in', 0); q.place(1, 'in', 4); q.start(); });
ok(r.success && r.faded === 1 && r.stars === 2 && r.items[0].faded, '成功 ＋ 色あせ → ★3 が ★2 に（成功は 成功の まま）', r.stars);
r = starRun(['teeD', 'sock'], function (q) { q.place(0, 'in', 0); q.flip(0); q.place(1, 'in', 4); q.start(); });
ok(r.success && r.faded === 0 && r.stars === 3, '裏返して おけば ★3');
r = starRun(['teeD', 'sock'], function (q) { q.place(0, 'in', 0); q.place(1, 'in', 4); q.start(); q.run(50); q.takeIn(1); });
ok(r.success && r.stars === 1, '成功 ＋ むだな 取りこみ ＋ 色あせ → ★1', r.stars);
r = starRun(['teeD', 'towel'], function (q) { q.place(0, 'in', 0); q.place(1, 'in', 2); q.start(); });
ok(!r.success && r.faded === 1 && r.stars === 0, '失敗（★1）＋ 色あせ → ★0（失敗は 失敗の まま）', r);
r = starRun(['teeD', 'teeD', 'sock'], function (q) { q.place(0, 'in', 0); q.place(1, 'in', 3); q.place(2, 'pin', 5); q.start(); });
ok(r.faded === 2 && r.stars === 2, '色あせが 2枚でも へるのは ★1つ', r.stars);
ok(S.LOADS.a.every(function (t) { return !S.TYPES[t].dark; }) && S.LOADS.b.filter(function (t) { return S.TYPES[t].dark; }).length === 1 && S.LOADS.c.filter(function (t) { return S.TYPES[t].dark; }).length === 2, 'こい色の 服：1日目 なし・2日目 1枚・3日目 2枚');

console.log('[せんたくの ちえ]');
var TP = require(path.join(__dirname, '..', 'js', 'tips.js'));
ok(TP.TIPS.length === 9 && TP.TIPS.every(function (t) { return t.id && t.title && t.text && /いいよ|にくいよ|やすいよ|いるよ|みよう/.test(t.text); }), 'ちえは 9つ。言い切りすぎない 言い方（〜すると いいよ など）', TP.TIPS.filter(function (t) { return !/いいよ|にくいよ|やすいよ|いるよ|みよう/.test(t.text); }).map(function (t) { return t.id; }));
ok(TP.ORDER.slice().sort().join() === TP.TIPS.map(function (t) { return t.id; }).sort().join(), 'えらぶ 順に ぜんぶ 入っている');
function dayOf(st) { var w = S.WEATHERS[st.weather]; return { types: S.LOADS[st.load], rain: !!w.rain, gusts: w.gusts.length > 0 }; }
var D1 = dayOf(S.STAGES[0]), D2 = dayOf(S.STAGES[1]), D3 = dayOf(S.STAGES[2]);
ok(TP.pick(D1, { success: true }, [], 0) === 'jeans', '1日目（晴れ・ジーンズあり）：さいしょは ジーンズの ちえ', TP.pick(D1, { success: true }, [], 0));
ok(TP.pick(D2, { success: true }, [], 0) === 'dark' && TP.pick(D2, { success: true }, ['dark'], 1) === 'wind', '2日目（こい色・つよい風）：こい色 → 風の ちえ');
ok(TP.pick(D3, { success: true }, ['dark'], 0) === 'rain', '3日目（雨）：雨の ちえ');
ok(['dark', 'rain', 'wind'].every(function (id) { return TP.pick(D1, { success: true }, [], 0) !== id; }) && !TP.byId('dark').when(D1) && !TP.byId('rain').when(D1) && !TP.byId('wind').when(D1), 'その日に 関係が ない ちえ（こい色・雨・風）は 1日目には 出ない');
ok(TP.pick(D2, { success: true, falls: 1 }, ['dark'], 0) === 'wind' && TP.pick(D3, { success: false, wet: 2 }, [], 0) === 'rain' && TP.pick(D2, { success: true, faded: 1 }, ['dark', 'wind'], 3) !== 'dark', '起きた ことに 合う ちえを 先に（落ちた → 風、ぬれた → 雨。見た ものより まだの ものを 先に）');
ok(TP.pick(D1, { success: false }, [], 0) === 'gap', '生乾き → 間を あける ちえ');
var allIds = TP.TIPS.map(function (t) { return t.id; });
ok(TP.pick(D2, { success: true, faded: 1 }, allIds, 0) === 'dark' && TP.pick(D3, { success: true }, allIds, 0) !== TP.pick(D3, { success: true }, allIds, 1), 'ぜんぶ 見た あとは、起きた ことに 合う もの／順ぐりに');
var seenAll = [], cnt = 0; [D1, D2, D3, D1, D2, D3, D1, D2, D3, D1, D2, D3].forEach(function (d) { var id = TP.pick(d, { success: true }, seenAll, cnt++); if (seenAll.indexOf(id) < 0) seenAll.push(id); });
ok(seenAll.length === 9, '3日を くり返し 遊ぶと 9つ ぜんぶ 集まる（' + seenAll.length + '）', seenAll);

console.log('[ステージ・今日のせんたく：成功できる ならべ方が ある／左づめは 失敗]');
B.allDays().forEach(function (d) {
  var r = B.search(d.stage, { restarts: 40, iters: 400, seed: 7 });
  ok(r.result.stars === 3 && r.result.faded === 0, d.label + '：★3 が とれる（色あせ なし・むだな 取りこみ なし）');
  ok(r.result.success, d.label + '：成功できる ならべ方が ある（さいごの 1枚 ' + (r.result.finish || 0).toFixed(1) + '秒・★' + r.result.stars + '・' + r.result.score + '点）');
  var again = B.runPlan(d.stage, r.plan);
  ok(again.success === r.result.success && again.score === r.result.score, d.label + '：同じ ならべ方は 同じ結果');
  if (d.stage.id === 1) { var n1 = B.runPlan(d.stage, B.naivePlan(d.stage)); ok(n1.success, d.label + '：練習の日。かごの 順に 左から つめるだけでも 成功できる（' + n1.dry + '/' + n1.total + '枚）'); }
  if (d.stage.id === 2 || d.stage.id === 3) {
    var nv = B.runPlan(d.stage, B.naivePlan(d.stage));
    ok(!nv.success, d.label + '：何も考えず 左から つめると 失敗（' + nv.dry + '/' + nv.total + '枚）');
    if (d.stage.id === 3) ok(!B.runPlan(d.stage, B.naivePlan(d.stage), { noTakeIn: true }).success && !B.runPlan(d.stage, r.plan, { noTakeIn: true }).success, d.label + '：取りこまないと 失敗（お手本の ならべ方でも）');
    var rate = B.randomRate(d.stage, 300);
    ok(rate < 0.2, d.label + '：でたらめな ならべ方の 成功は 2わり 未満（' + (rate * 100).toFixed(1) + '%）');
  }
});
ok(S.DAILY.every(function (c) { return S.WEATHERS[c[0]] && S.LOADS[c[1]] && !S.STAGES.some(function (st) { return st.weather === c[0] && st.load === c[1]; }); }), '今日のせんたくは 3日分の 要素の 組み合わせ（ステージと 同じ 組は なし）');
var d1 = S.dailyDef(new Date(2026, 11, 23)), d2 = S.dailyDef(new Date(2026, 11, 23)), d3 = S.dailyDef(new Date(2026, 11, 24));
ok(d1.weather === d2.weather && d1.load === d2.load && d1.seed === d2.seed && d1.date === '2026-12-23', '今日のせんたくは 日付で 決まる（同じ日は 同じ）');
ok(d1.combo !== d3.combo, 'つぎの日は ちがう 組み合わせ');
Object.keys(S.LOADS).forEach(function (k) { var c = 0; S.LOADS[k].forEach(function (t) { if (!S.TYPES[t].small) c += S.TYPES[t].w; }); ok(c <= 16, '洗濯物 ' + k + '：大きい物は さお 16マスに おさまる（' + c + 'マス）'); });

console.log('\n' + (fails ? 'NG あり（NG ' + fails + '）' : 'ぜんぶ OK（NG 0）'));
process.exit(fails ? 1 : 0);
