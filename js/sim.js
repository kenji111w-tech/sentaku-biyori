/* キュッポのせんたく日和：シミュレーション（画面なし・node でも動く）
   - 1日＝9:00〜17:00＝ゲームの 60秒。1/20 秒きざみ（DT）で 1200 こま。同じ たね・同じ 操作なら 同じ結果。
   - 数字の意味は docs/spec.md（仮決め）。ここが 正。 */
(function (root) {
  'use strict';
  var DT = 0.05, DAY = 60, TICKS = Math.round(DAY / DT), COLS = 8, PINS = 6, PIN_X0 = 1;
  var RATE = { sun: 3, shade: 1, adj: 1, flip: 1.2, fallLoss: 30, fade: 4 };   // fade＝こい色の 服が 日なたで おもての まま 1秒に たまる 色あせ（100 で 色あせ）

  /* 洗濯物の しゅるい：w＝使うマス、k＝重さの倍率、small＝ピンチハンガーに置ける、flip＝裏返せる */
  var TYPES = {
    sock:  { name: 'くつした',   w: 1, k: 1.5, small: true },
    hanky: { name: 'ハンカチ',   w: 1, k: 1.5, small: true },
    tee:   { name: 'Tシャツ',    w: 2, k: 1 },
    parka: { name: 'パーカー',   w: 2, k: 1, flip: true },
    jeans: { name: 'ジーンズ',   w: 3, k: 0.7, flip: true },
    towel: { name: 'バスタオル', w: 3, k: 0.7 },
    /* こい色の 服（dark）：日なたに おもての まま 長く 当てると 色あせ。裏返せば 色あせしない */
    teeD:   { name: 'こいあおの Tシャツ', w: 2, k: 1, flip: true, flipK: 1, dark: true },   // 裏返しても 速さは 同じ（色あせを ふせぐだけ）
    parkaD: { name: 'くろい パーカー',   w: 2, k: 1, flip: true, dark: true }
  };
  var ROWS = ['out', 'in', 'pin'];   // そとの さお（風が当たる）・うちの さお・ピンチハンガー

  /* 天気（3日分）。wind＝そとの さおの 風の たし算。gusts＝つよい風の 時刻（ゲームの秒）。
     shadow：あさ 左から L0 マス（tL 秒で 0）、ゆうがた tR 秒から 右に のびて 17時に R1 マス */
  var WEATHERS = {
    hare: { id: 'hare', name: '晴れの日', sub: 'ずっと 晴れ・風は よわい', wind: 1, gusts: [], pFall: 0, pins: 0, rain: null,
            shadow: { L0: 2, tL: 12, tR: 50, R1: 1.6 } },
    kaze: { id: 'kaze', name: '風の強い日', sub: '晴れ・つよい風が ふく', wind: 2, gusts: [9, 21, 33, 45], pFall: 0.6, pins: 2, rain: null,
            shadow: { L0: 2.6, tL: 16, tR: 44, R1: 2.6 } },
    ame:  { id: 'ame', name: 'にわか雨の日', sub: '13時から 雨（14時まえに やむ）', wind: 1, gusts: [], pFall: 0, pins: 0, rain: [30, 36],
            shadow: { L0: 2, tL: 12, tR: 50, R1: 1.6 } }
  };
  /* 洗濯物の くみあわせ（3日分） */
  var LOADS = {
    a: ['towel', 'jeans', 'tee', 'tee', 'parka', 'sock', 'sock', 'hanky'],   // 1日目は 大きい物から（かごの 順に 左から つめても 間に合う）
    b: ['sock', 'sock', 'hanky', 'hanky', 'tee', 'teeD', 'parka', 'parka', 'jeans', 'towel'],
    c: ['sock', 'sock', 'sock', 'hanky', 'tee', 'tee', 'teeD', 'parkaD', 'jeans', 'towel']
  };
  var STAGES = [
    { id: 1, weather: 'hare', load: 'a', seed: 11, tip: 'まずは れんしゅう。間を あけて ほそう' },
    { id: 2, weather: 'kaze', load: 'b', seed: 22, tip: 'つよい風！ 大きい物は せんたくばさみで とめよう' },
    { id: 3, weather: 'ame',  load: 'c', seed: 33, tip: '13時から 雨。ふる前に 取りこもう' }
  ];
  /* 今日のせんたく：ステージと ちがう くみあわせ 5通りを 日付で 回す（自動生成は しない） */
  var DAILY = [['hare', 'b'], ['kaze', 'c'], ['ame', 'a'], ['hare', 'c'], ['kaze', 'a']];
  function dayNumber(d) { d = d || new Date(); return Math.floor(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 864e5); }
  function dateKey(d) { d = d || new Date(); function p(n) { return (n < 10 ? '0' : '') + n; } return d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate()); }
  function dailyDef(d) {
    var n = dayNumber(d), k = ((n % DAILY.length) + DAILY.length) % DAILY.length, c = DAILY[k];
    return { id: 'daily', weather: c[0], load: c[1], seed: 1000 + k, date: dateKey(d), combo: k };
  }

  function hash01(a, b, c) {   // たねつき乱数（たね・風の番号・洗濯物の番号 → 0〜1）
    var h = (a | 0) * 374761393 + (b | 0) * 668265263 + (c | 0) * 2147483647;
    h = (h ^ (h >>> 13)) * 1274126177; h = h ^ (h >>> 16);
    return ((h >>> 0) % 100000) / 100000;
  }
  function clockOf(t) { var m = Math.floor(9 * 60 + t * 8 + 1e-6); return Math.floor(m / 60) + ':' + (m % 60 < 10 ? '0' : '') + (m % 60); }

  function Sim(o) {
    o = o || {};
    var st = o.stage || o;
    this.def = st;
    this.weather = typeof st.weather === 'string' ? WEATHERS[st.weather] : st.weather;
    var load = typeof st.load === 'string' ? LOADS[st.load] : st.load;
    this.seed = st.seed || 1;
    this.tick = 0; this.t = 0; this.phase = 'morning';
    this.takeIns = 0; this.wasted = 0; this.falls = 0; this.pinsLeft = this.weather.pins || 0;
    this.listener = o.on || null;
    this.items = load.map(function (ty, i) {
      var T = TYPES[ty];
      return { id: i, type: ty, w: T.w, k: T.k, small: !!T.small, canFlip: !!T.flip, flipK: T.flip ? (T.flipK || RATE.flip) : 1, dark: !!T.dark, fade: 0, faded: false, state: 'basket', row: null, c: 0, last: null, dry: 0, flipped: false, pinned: false, doneAt: null, rate: 0 };
    });
  }
  var P = Sim.prototype;
  P.emit = function (name, a) { if (this.listener) this.listener(name, a); };
  P.clock = function () { return clockOf(this.t); };
  P.shadow = function (t) {
    var s = this.weather.shadow; if (t === undefined) t = this.t;
    return { L: t < s.tL ? s.L0 * (1 - t / s.tL) : 0, R: t > s.tR ? s.R1 * (t - s.tR) / (DAY - s.tR) : 0 };
  };
  P.raining = function (t) { var r = this.weather.rain; if (t === undefined) t = this.t; return !!r && t >= r[0] - 1e-9 && t < r[1] - 1e-9; };
  P.rainIn = function () { var r = this.weather.rain; return r && this.t < r[0] ? r[0] - this.t : null; };
  function cellX(row, c) { return row === 'pin' ? PIN_X0 + c + 0.5 : c + 0.5; }
  P.shadeAt = function (row, c, t) { var s = this.shadow(t), x = cellX(row, c); return x < s.L || x > COLS - s.R; };
  P.occupant = function (row, c, except) {
    for (var i = 0; i < this.items.length; i++) {
      var it = this.items[i];
      if (it.state === 'hung' && it.row === row && i !== except && c >= it.c && c < it.c + it.w) return it;
    }
    return null;
  };
  P.canPlace = function (id, row, c) {
    var it = this.items[id]; if (!it || this.phase === 'end') return false;
    if (ROWS.indexOf(row) < 0 || c !== Math.floor(c) || c < 0) return false;
    if (row === 'pin') { if (!it.small || c >= PINS) return false; }
    else if (c + it.w > COLS) return false;
    for (var k = 0; k < it.w; k++) if (this.occupant(row, c + k, id)) return false;
    return true;
  };
  P.place = function (id, row, c) {
    if (!this.canPlace(id, row, c)) return false;
    var it = this.items[id];
    it.state = 'hung'; it.row = row; it.c = c; it.last = { row: row, c: c };
    if (row === 'pin' && it.pinned) this.pin(id, false);
    if (this.raining()) this.wet(it);
    return true;
  };
  P.unpinIfAny = function (it) { if (it.pinned) { it.pinned = false; this.pinsLeft++; } };
  /* 取りこむ（かごへ）。乾きは そのまま 止まる */
  P.takeIn = function (id) {
    var it = this.items[id]; if (!it || it.state === 'basket' || this.phase === 'end') return false;
    it.state = 'basket'; it.row = null; this.unpinIfAny(it);
    if (this.phase === 'run') {
      this.takeIns++;
      var r = this.weather.rain;
      if (!(r && this.t <= r[1] + 1e-9)) this.wasted++;   // 雨の日は 雨が やむまでの 取りこみは 数えない
    }
    return true;
  };
  /* 干し直す：前の 場所が 空いていれば そこ、なければ 空いている 最初の 場所 */
  P.rehang = function (id) {
    var it = this.items[id]; if (!it || it.state === 'hung') return false;
    if (it.last && this.place(id, it.last.row, it.last.c)) return true;
    var s = this.firstFree(id); return s ? this.place(id, s.row, s.c) : false;
  };
  P.firstFree = function (id, rows) {
    rows = rows || ROWS;
    for (var r = 0; r < rows.length; r++) for (var c = 0; c < COLS; c++) if (this.canPlace(id, rows[r], c)) return { row: rows[r], c: c };
    return null;
  };
  P.flip = function (id) { var it = this.items[id]; if (!it || !it.canFlip || this.phase === 'end') return false; it.flipped = !it.flipped; return true; };
  /* せんたくばさみ：さおに 干した 2マス以上の 物だけ */
  P.pin = function (id, on) {
    var it = this.items[id]; if (!it || this.phase === 'end') return false;
    if (on === undefined) on = !it.pinned;
    if (on === it.pinned) return false;
    if (on) { if (it.state !== 'hung' || it.row === 'pin' || it.w < 2 || this.pinsLeft <= 0) return false; it.pinned = true; this.pinsLeft--; }
    else { it.pinned = false; this.pinsLeft++; }
    return true;
  };
  P.wet = function (it) { if (it.dry > 0 || it.doneAt !== null) { it.dry = 0; it.doneAt = null; this.emit('wet', it); } };
  P.adjacent = function (it) {
    if (it.row === 'pin') return !!(this.occupant('pin', it.c - 1, it.id) || this.occupant('pin', it.c + 1, it.id));
    return !!(this.occupant(it.row, it.c - 1, it.id) || this.occupant(it.row, it.c + it.w, it.id));
  };
  /* いまの 乾く速さ（1秒あたりの %）。干していない物は 0 */
  P.rateOf = function (it) {
    if (typeof it === 'number') it = this.items[it];
    if (it.state !== 'hung' || this.raining()) return 0;
    var b = 0;
    for (var k = 0; k < it.w; k++) b += this.shadeAt(it.row, it.c + k) ? RATE.shade : RATE.sun;
    b /= it.w;
    if (it.row === 'out') b += this.weather.wind;
    if (this.adjacent(it)) b -= RATE.adj;
    if (b < 0) b = 0;
    return b * it.k * (it.flipped ? it.flipK : 1);
  };
  /* いまの 色あせの 速さ（1秒あたり）。こい色・干してある・おもて・雨でない ときだけ、日なたの マスの わりあい × RATE.fade */
  P.fadeRateOf = function (it) {
    if (typeof it === 'number') it = this.items[it];
    if (!it.dark || it.faded || it.state !== 'hung' || it.flipped || this.raining()) return 0;
    return RATE.fade * this.sunFrac(it);
  };
  P.sunFrac = function (it) { var n = 0; for (var k = 0; k < it.w; k++) if (!this.shadeAt(it.row, it.c + k)) n++; return n / it.w; };
  P.start = function () { if (this.phase !== 'morning') return false; this.phase = 'run'; this.emit('start'); return true; };
  P.step = function () {
    if (this.phase !== 'run') return false;
    var W = this.weather, self = this, i, it, t0 = this.t;
    // つよい風（この こまで 時刻を またいだら）
    for (var g = 0; g < W.gusts.length; g++) {
      if (Math.round(W.gusts[g] / DT) === this.tick) {
        this.emit('gust', g);
        for (i = 0; i < this.items.length; i++) {
          it = this.items[i];
          if (it.state === 'hung' && it.row === 'out' && it.w >= 2 && !it.pinned && hash01(this.seed, g, it.id) < W.pFall) {
            it.state = 'fallen'; it.fallCol = it.c; it.row = null; it.dry = Math.max(0, it.dry - RATE.fallLoss); it.doneAt = null; this.falls++;
            this.emit('fall', it);
          }
        }
      }
    }
    if (W.rain) {
      if (Math.round(W.rain[0] / DT) === this.tick) this.emit('rainStart');
      if (Math.round(W.rain[1] / DT) === this.tick) this.emit('rainEnd');
      if (Math.round((W.rain[0] - 5) / DT) === this.tick) this.emit('rainSoon');
    }
    var rain = this.raining();
    for (i = 0; i < this.items.length; i++) {
      it = this.items[i];
      if (it.state !== 'hung') { it.rate = 0; continue; }
      if (rain) { it.rate = 0; this.wet(it); continue; }
      if (it.dark && !it.faded) {
        var fr = this.fadeRateOf(it);
        if (fr > 0) { var f0 = it.fade; it.fade += fr * DT; if (f0 < 50 && it.fade >= 50) this.emit('fadeSoon', it); if (it.fade >= 100 - 1e-9) { it.fade = 100; it.faded = true; this.emit('faded', it); } }
      }
      it.rate = this.rateOf(it);
      if (it.dry < 100) {
        it.dry += it.rate * DT;
        if (it.dry >= 100 - 1e-9) { it.dry = 100; it.doneAt = t0 + DT; this.emit('dry', it); }
      }
    }
    this.tick++; this.t = this.tick * DT;
    if (this.tick >= TICKS) { this.t = DAY; this.phase = 'end'; this.emit('end', this.result()); }
    return true;
  };
  P.run = function (sec) { var n = Math.round(sec / DT); while (n-- > 0 && this.phase === 'run') this.step(); };
  P.result = function () {
    var n = this.items.length, dry = 0, near = 0, bonus = 0;
    this.items.forEach(function (it) {
      if (it.dry >= 100) { dry++; bonus += Math.max(0, Math.floor(DAY - (it.doneAt === null ? DAY : it.doneAt))) * 5; }
      if (it.dry >= 90) near++;
    });
    var success = dry === n, faded = this.items.filter(function (it) { return it.faded; }).length;
    var stars = success ? (this.wasted === 0 ? 3 : 2) : (near * 2 >= n ? 1 : 0);
    if (faded && stars > 0) stars--;   // 色あせした 物が あると ★が 1つ へる（成功・失敗は 変わらない）
    return { success: success, stars: stars, faded: faded, score: dry * 100 + bonus, bonus: bonus, dry: dry, near: near, total: n,
             takeIns: this.takeIns, wasted: this.wasted, falls: this.falls,
             items: this.items.map(function (it) { return { id: it.id, type: it.type, dry: Math.floor(it.dry + 1e-9), doneAt: it.doneAt, faded: it.faded }; }) };
  };

  var API = { Sim: Sim, DT: DT, DAY: DAY, TICKS: TICKS, COLS: COLS, PINS: PINS, PIN_X0: PIN_X0, RATE: RATE, TYPES: TYPES, ROWS: ROWS,
              WEATHERS: WEATHERS, LOADS: LOADS, STAGES: STAGES, DAILY: DAILY, dailyDef: dailyDef, dateKey: dateKey, dayNumber: dayNumber, clockOf: clockOf, hash01: hash01, cellX: cellX };
  if (typeof module !== 'undefined' && module.exports) module.exports = API;
  root.SentakuSim = API;
})(typeof window !== 'undefined' ? window : globalThis);
