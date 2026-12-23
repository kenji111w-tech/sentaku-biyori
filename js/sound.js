/* キュッポのせんたく日和：音（WebAudio で その場で 作る。音の ファイルなし・曲は ぜんぶ オリジナル）
   - 曲（ループ）：morning＝のんびり 朝（ハ長調・96）／dry＝かわかし中（ト長調・132）／rain＝雨が 近い・雨（イ短調・150）。どれも 約1分で つなぎ目なく くり返す。
   - ジングル（ループしない）：win＝成功の ファンファーレ／lose＝「あらら」。
   - 効果音：SentakuSound.sfx('名前')。同時に 鳴る 数と 音量を しぼって、割れないように する。
   - 最初の タップ・クリックまで 鳴らさない。タブが 見えなくなったら 止め、もどったら つづきから。 */
(function (root) {
  'use strict';
  var ctx = null, master = null, musicBus = null, sfxBus = null, delay = null, noiseBuf = null;
  var musicOn = true, sfxOn = true, unlocked = false, hidden = false;
  var want = null, rate = 1, timer = 0, tracks = {}, jingleUntil = 0;
  var stat = { notes: {}, sfx: [], jingles: [], switches: [] };
  var MAX_SFX = 8, sfxLive = 0, lastSfx = {};
  var MUSIC_VOL = 0.1, SFX_VOL = 0.62, FADE = 0.8, AHEAD = 0.35;

  /* ---------- 曲の データ（1小節＝8分音符 8こ。"-"＝のばす、"."＝休み） ---------- */
  var SONGS = {
    morning: { bpm: 96, lead: 'triangle', leadVol: 0.5, perc: 0, bassStyle: 'half',
      chords: 'C Am F G C Am F C  F G Em Am F G C G  C Am F G Em Am Dm C',
      bars: [
        'E5 - G5 - E5 - C5 -', 'A4 - C5 - E5 - - -', 'F5 - E5 D5 C5 - A4 -', 'B4 - D5 - G4 - - .',
        'E5 - G5 - C6 - G5 -', 'A5 - G5 E5 C5 - - -', 'A4 C5 F5 - D5 - B4 -', 'C5 - - - . . G4 -',
        'A4 - C5 - F5 - E5 D5', 'D5 - B4 - G4 - - .', 'G5 - E5 - B4 - E5 -', 'C5 - - A4 - - . .',
        'A4 - C5 - F5 - A5 -', 'G5 - F5 D5 B4 - D5 -', 'E5 - C5 - G4 - C5 -', 'D5 - - - G4 A4 B4 D5',
        'E5 - G5 - E5 - C5 -', 'A4 - C5 - E5 - A5 -', 'F5 - E5 D5 C5 - A4 -', 'B4 - D5 - G5 - - .',
        'G5 - E5 - B4 - G4 -', 'A4 - C5 - E5 - - -', 'F5 - D5 - B4 - G4 B4', 'C5 - - - - - . .'
      ] },
    dry: { bpm: 132, lead: 'square', leadVol: 0.3, perc: 1, bassStyle: 'bounce',
      chords: 'G G C D G Em C G  Em C G D Em C Am D  G G C D G Em C G  C D Bm Em C D G G',
      bars: (function () {
        var A = ['D5 . G5 . B5 . G5 A5', 'B5 - G5 - D5 - . .', 'E5 . G5 . C6 . G5 E5', 'F#5 - A5 - D5 - . D5',
                 'D5 . G5 . B5 . D6 B5', 'G5 - E5 - B4 - E5 G5', 'E5 G5 C6 - A5 F#5 D5 -', 'G5 - - - . . D5 .'];
        var B = ['E5 - G5 B5 - G5 E5 -', 'C5 - E5 G5 - E5 C5 -', 'D5 - G5 B5 - A5 G5 -', 'A5 - F#5 - D5 - . .',
                 'E5 - G5 B5 - G5 E5 -', 'C5 - E5 G5 - C6 B5 -', 'A5 - E5 - C5 - E5 -', 'F#5 - A5 - D6 - . .'];
        var C = ['C6 - G5 E5 C5 - E5 G5', 'A5 - F#5 D5 A4 - D5 F#5', 'B5 - F#5 D5 B4 - D5 F#5', 'G5 - E5 - B4 - E5 -',
                 'E5 G5 C6 - G5 E5 C5 -', 'D5 F#5 A5 - F#5 D5 A4 -', 'G5 - B5 - D6 - B5 -', 'G5 - - - . . . .'];
        return A.concat(B, A, C);
      })() },
    rain: { bpm: 150, lead: 'square', leadVol: 0.26, perc: 2, bassStyle: 'drive',
      chords: 'Am Am F E Am Am Dm E F G Am E  Am Am F E Am Am Dm E F G Am E  Am Am F E Am Am Dm E F G Am E',
      bars: (function () {
        var X1 = ['A4 . A4 . C5 . E5 .', 'A5 - E5 - C5 - A4 -', 'F4 . A4 . C5 . F5 .', 'E5 - G#4 - B4 - E5 -',
                  'A4 . C5 . E5 . A5 .', 'C6 - A5 - E5 - C5 -', 'D5 . F5 . A5 . F5 .', 'E5 - B4 - G#4 - . .',
                  'F5 - A5 - C6 - A5 -', 'G5 - B5 - D6 - B5 -', 'A5 - E5 - C5 - A4 -', 'B4 - G#4 - E4 - . .'];
        var X2 = ['E5 . E5 . A5 . E5 .', 'C5 - E5 - A5 - C6 -', 'A5 . F5 . C5 . F5 .', 'G#5 - E5 - B4 - E5 -',
                  'E5 . A5 . C6 . A5 .', 'E5 - C5 - A4 - C5 -', 'F5 . D5 . A4 . D5 .', 'E5 - G#5 - B5 - . .',
                  'C6 - A5 - F5 - A5 -', 'D6 - B5 - G5 - B5 -', 'C6 - A5 - E5 - A5 -', 'G#5 - E5 - B4 - . .'];
        return X1.concat(X2, X1);
      })() }
  };
  var JINGLES = {
    win: { bpm: 152, lead: 'square', notes: 'G4 C5 E5 G5 . E5 G5 - C6 - - - - - . .', chord: ['C4', 'E4', 'G4', 'C5'], chordAt: 8 },
    lose: { bpm: 108, lead: 'triangle', notes: 'E5 - D#5 - D5 - . A4 - - G#4 - - - . .', chord: ['E3', 'B3'], chordAt: 8 }
  };
  var SEMI = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
  function freq(n) { var m = /^([A-G])(#?)(\d)$/.exec(n); return 440 * Math.pow(2, (SEMI[m[1]] + (m[2] ? 1 : 0) + (+m[3] + 1) * 12 - 69) / 12); }
  function chordNotes(c) {   // 和音の 3つの 音（ベースは 2、伴奏は 3〜4 の たかさ）
    var m = /^([A-G]#?)(m?)$/.exec(c), r = SEMI[m[1][0]] + (m[1][1] ? 1 : 0), third = m[2] ? 3 : 4;
    var f = function (semi, oct) { return 440 * Math.pow(2, (semi + (oct + 1) * 12 - 69) / 12); };
    return { bass: f(r, r >= 7 ? 2 : 3), fifth: f(r + 7, r >= 7 ? 1 : 2), tri: [f(r, 3), f(r + third, 3), f(r + 7, 3)] };
  }
  /* 文字の 楽譜 → こまごとの 音（steps[i] = {lead:{f,len}|null}） */
  function compile(song) {
    var chords = song.chords.split(/\s+/).filter(Boolean), steps = [], bars = song.bars;
    for (var b = 0; b < bars.length; b++) {
      var tk = bars[b].split(/\s+/);
      for (var i = 0; i < 8; i++) {
        var st = { lead: null, chord: chordNotes(chords[b]), pos: i, bar: b };
        if (tk[i] !== '-' && tk[i] !== '.') {
          var len = 1; while (i + len < 8 && tk[i + len] === '-') len++;
          st.lead = { f: freq(tk[i]), len: len };
        }
        steps.push(st);
      }
    }
    song.steps = steps; song.stepDur = 60 / song.bpm / 2; song.length = steps.length * song.stepDur;
    return song;
  }
  Object.keys(SONGS).forEach(function (k) { compile(SONGS[k]); });

  /* ---------- 土台 ---------- */
  function ensure() {
    if (ctx) return ctx;
    var AC = root.AudioContext || root.webkitAudioContext; if (!AC) return null;
    try { build(new AC()); } catch (e) { ctx = null; }
    return ctx;
  }
  function build(c) {
    {
      ctx = c;
      master = ctx.createDynamicsCompressor();   // たくさん 重なっても 割れないように
      master.threshold.value = -14; master.knee.value = 12; master.ratio.value = 8; master.attack.value = 0.004; master.release.value = 0.18;
      var out = ctx.createGain(); out.gain.value = 0.9; master.connect(out); out.connect(ctx.destination);
      musicBus = ctx.createGain(); musicBus.gain.value = musicOn ? MUSIC_VOL : 0; musicBus.connect(master);
      sfxBus = ctx.createGain(); sfxBus.gain.value = SFX_VOL; sfxBus.connect(master);
      delay = ctx.createDelay(1); delay.delayTime.value = 0.29;   // リバーブふうの やまびこ（曲だけ）
      var fb = ctx.createGain(); fb.gain.value = 0.28; var wet = ctx.createGain(); wet.gain.value = 0.22;
      var lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 2400;
      delay.connect(lp); lp.connect(fb); fb.connect(delay); lp.connect(wet); wet.connect(musicBus);
      var n = ctx.sampleRate, d; noiseBuf = ctx.createBuffer(1, n, n); d = noiseBuf.getChannelData(0);
      for (var i = 0; i < n; i++) d[i] = Math.random() * 2 - 1;
    }
  }
  /* 確かめ用：曲・ジングル・効果音を 画面の 外で 音の データに する（OfflineAudioContext）。{peak, rms, seconds, data} を 返す */
  function renderOffline(kind, name, seconds) {
    var OC = root.OfflineAudioContext || root.webkitOfflineAudioContext, sr = 22050;
    var keep = [ctx, master, musicBus, sfxBus, delay, noiseBuf, tracks, jingleUntil, musicOn, sfxOn, stat, lastSfx, sfxLive];
    var oc = new OC(1, Math.ceil(seconds * sr), sr);
    build(oc); tracks = {}; jingleUntil = 0; musicOn = true; sfxOn = true; stat = { notes: {}, sfx: [], jingles: [], switches: [] }; lastSfx = {}; sfxLive = 0;
    musicBus.gain.value = MUSIC_VOL;
    try {
      if (kind === 'music') {
        var tr = trackOf(name), t = 0.02; tr.gain.gain.value = 1;
        while (t < seconds) { t += scheduleStep(tr, tr.song.steps[tr.step], t); tr.step = (tr.step + 1) % tr.song.steps.length; }
      } else if (kind === 'jingle') {
        var j = JINGLES[name], d = 60 / j.bpm / 2, tk = j.notes.split(' ');
        for (var i = 0; i < tk.length; i++) { if (tk[i] === '-' || tk[i] === '.') continue; var len = 1; while (tk[i + len] === '-') len++;
          voice(musicBus, j.lead, freq(tk[i]), 0.05 + i * d, len * d * 0.95, 0.5 * (j.lead === 'square' ? 0.6 : 1), { vib: len >= 3, send: delay, to: name === 'lose' && len >= 3 ? freq(tk[i]) * 0.94 : 0 }); }
        j.chord.forEach(function (n, q) { voice(musicBus, 'triangle', freq(n), 0.05 + j.chordAt * d + q * 0.02, d * 6, 0.225, { release: 0.3 }); });
      } else if (name === '*') {   // 効果音を ぜんぶ 同時に（割れないかの 確かめ）
        Object.keys(SFX).forEach(function (k) { SFX[k](0.02); }); for (var q = 0; q < 10; q++) SFX.dry(0.02 + q * 0.01);
      } else SFX[name](0.02);
    } finally {
      ctx = keep[0]; master = keep[1]; musicBus = keep[2]; sfxBus = keep[3]; delay = keep[4]; noiseBuf = keep[5]; tracks = keep[6]; jingleUntil = keep[7]; musicOn = keep[8]; sfxOn = keep[9]; stat = keep[10]; lastSfx = keep[11]; sfxLive = keep[12];
    }
    return oc.startRendering().then(function (buf) {
      var d = buf.getChannelData(0), peak = 0, sum = 0;
      for (var i = 0; i < d.length; i++) { var v = Math.abs(d[i]); if (v > peak) peak = v; sum += v * v; }
      return { peak: peak, rms: Math.sqrt(sum / d.length), seconds: d.length / sr, sampleRate: sr, data: d };
    });
  }
  function running() { return !!ctx && ctx.state === 'running' && !hidden; }
  /* 最初の タップ・クリックで 鳴らせるように する（iPhone の Safari は 指を はなした ときに 始まる） */
  function unlock() {
    var c = ensure(); if (!c) return;
    if (c.state !== 'running' && !hidden) { try { var p = c.resume(); if (p && p.then) p.then(kick, function () {}); } catch (e) {} }
    if (!unlocked) {
      unlocked = true;
      try { var s = c.createBufferSource(); s.buffer = c.createBuffer(1, 1, 22050); s.connect(c.destination); s.start(0); } catch (e) {}
    }
    kick();
  }
  ['pointerdown', 'pointerup', 'touchend', 'keydown', 'click'].forEach(function (ev) { root.addEventListener && root.addEventListener(ev, unlock, { capture: true, passive: true }); });
  if (root.document) root.document.addEventListener('visibilitychange', function () {
    hidden = root.document.hidden;
    if (!ctx) return;
    try { if (hidden) ctx.suspend(); else if (unlocked) { var p = ctx.resume(); if (p && p.then) p.then(kick, function () {}); } } catch (e) {}
  });

  /* ---------- 音を 1つ 鳴らす ---------- */
  function voice(dest, type, f, t0, dur, vol, o) {
    o = o || {};
    var osc = ctx.createOscillator(), g = ctx.createGain(), a = o.attack || 0.012, rel = o.release || Math.min(0.12, dur * 0.5);
    osc.type = type; osc.frequency.setValueAtTime(f, t0);
    if (o.to) osc.frequency.exponentialRampToValueAtTime(o.to, t0 + dur);
    if (o.vib) { var l = ctx.createOscillator(), lg = ctx.createGain(); l.frequency.value = 5.5; lg.gain.value = f * 0.006; l.connect(lg); lg.connect(osc.frequency); l.start(t0); l.stop(t0 + dur + rel + 0.05); }
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.linearRampToValueAtTime(vol, t0 + a);
    g.gain.setValueAtTime(vol * (o.sustain === undefined ? 0.75 : o.sustain), t0 + Math.max(a + 0.01, dur - rel));
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur + rel);
    var node = g;
    if (type === 'square' || type === 'sawtooth') { var lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = o.cut || 2600; g.connect(lp); node = lp; }   // かどを 丸く
    osc.connect(g); node.connect(dest);
    if (o.send) node.connect(o.send);
    osc.start(t0); osc.stop(t0 + dur + rel + 0.05);
    return osc;
  }
  function noise(dest, t0, dur, vol, o) {
    o = o || {};
    var s = ctx.createBufferSource(), g = ctx.createGain(), f = ctx.createBiquadFilter();
    s.buffer = noiseBuf; s.loop = true;
    f.type = o.type || 'highpass'; f.frequency.setValueAtTime(o.f || 6000, t0); if (o.fTo) f.frequency.exponentialRampToValueAtTime(o.fTo, t0 + dur);
    if (o.q) f.Q.value = o.q;
    g.gain.setValueAtTime(0.0001, t0); g.gain.linearRampToValueAtTime(vol, t0 + (o.attack || 0.004)); g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    s.connect(f); f.connect(g); g.connect(dest); s.start(t0, Math.random() * 0.5); s.stop(t0 + dur + 0.03);
    return s;
  }

  /* ---------- 曲（先読みで 少しずつ 予約する） ---------- */
  function trackOf(name) {
    var tr = tracks[name];
    if (!tr) {
      tr = tracks[name] = { name: name, song: SONGS[name], gain: ctx.createGain(), step: 0, next: 0, on: false, stopAt: 0 };
      tr.gain.gain.value = 0; tr.gain.connect(musicBus);
      tr.send = ctx.createGain(); tr.send.gain.value = 0.5; tr.gain.connect(tr.send); tr.send.connect(delay);
    }
    return tr;
  }
  function scheduleStep(tr, st, t) {
    var s = tr.song, d = s.stepDur / (tr.name === 'dry' ? rate : 1), g = tr.gain, ch = st.chord;
    if (st.lead) voice(g, s.lead, st.lead.f, t, st.lead.len * d * 0.92, s.leadVol, { vib: st.lead.len >= 4, cut: 2200, release: 0.09 });
    // ベース
    if (s.bassStyle === 'half') { if (st.pos === 0) voice(g, 'triangle', ch.bass, t, d * 3.6, 0.5); else if (st.pos === 4) voice(g, 'triangle', ch.fifth, t, d * 3.2, 0.36); }
    else if (s.bassStyle === 'bounce') { if (st.pos % 4 === 0) voice(g, 'triangle', ch.bass, t, d * 1.5, 0.55); else if (st.pos % 4 === 2) voice(g, 'triangle', ch.fifth, t, d * 1.1, 0.4); }
    else if (st.pos % 2 === 0) voice(g, 'triangle', st.pos === 6 ? ch.fifth : ch.bass, t, d * 0.8, 0.55);
    // 伴奏（和音を 1つずつ ぽろん）
    var k = st.pos, tri = ch.tri;
    if (s.bassStyle === 'half') { if (k % 2 === 1) voice(g, 'triangle', tri[(k >> 1) % 3] * 2, t, d * 1.6, 0.16); }
    else if (s.bassStyle === 'bounce') { if (k % 2 === 1) voice(g, 'triangle', tri[(k >> 1) % 3] * 2, t, d * 0.7, 0.17); if (k === 2 || k === 6) voice(g, 'triangle', tri[1], t, d * 0.6, 0.12); }
    else voice(g, 'square', tri[k % 3] * (k % 2 ? 2 : 1), t, d * 0.45, 0.07, { cut: 1600 });
    // きざみ
    if (s.perc === 1) { if (k % 2 === 1) noise(g, t, 0.04, 0.1, { f: 7000 }); if (k === 4) noise(g, t, 0.07, 0.12, { f: 3000, type: 'bandpass', q: 0.8 }); }
    else if (s.perc === 2) { noise(g, t, 0.03, k % 2 ? 0.07 : 0.12, { f: 8000 }); if (k === 2 || k === 6) noise(g, t, 0.08, 0.14, { f: 2400, type: 'bandpass', q: 0.8 }); }
    stat.notes[tr.name] = (stat.notes[tr.name] || 0) + 1;
    return d;
  }
  function tick() {
    if (!running()) return;
    var now = ctx.currentTime;
    for (var k in tracks) {
      var tr = tracks[k];
      if (!tr.on) continue;
      if (tr.stopAt && now >= tr.stopAt) { tr.on = false; continue; }
      if (tr.next < now) tr.next = now + 0.05;   // 止まっていた あとは いまから
      while (tr.next < now + AHEAD) {
        if (tr.stopAt && tr.next >= tr.stopAt) break;
        var st = tr.song.steps[tr.step];
        tr.next += scheduleStep(tr, st, tr.next);
        tr.step = (tr.step + 1) % tr.song.steps.length;   // さいごの こまの つぎは さいしょ（すき間なし）
      }
    }
  }
  /* いま 鳴らしたい 曲に そろえる（クロスフェード 0.8秒） */
  function kick() {
    if (!ctx) return;
    if (!timer) timer = setInterval(tick, 90);
    if (!running()) return;
    var now = ctx.currentTime, name = musicOn ? want : null;
    for (var k in tracks) {
      var tr = tracks[k];
      if (k !== name && tr.on && !tr.stopAt) {
        tr.gain.gain.cancelScheduledValues(now); tr.gain.gain.setValueAtTime(tr.gain.gain.value, now); tr.gain.gain.linearRampToValueAtTime(0, now + FADE);
        tr.stopAt = now + FADE;
      }
    }
    if (name && SONGS[name]) {
      var t = trackOf(name), start = Math.max(now + 0.06, jingleUntil);
      if (!t.on || t.stopAt) {
        if (!t.on) { t.step = 0; t.next = start; }
        t.on = true; t.stopAt = 0;
        t.gain.gain.cancelScheduledValues(now); t.gain.gain.setValueAtTime(t.on ? t.gain.gain.value : 0, now);
        t.gain.gain.setValueAtTime(t.gain.gain.value, Math.max(now, start - 0.05)); t.gain.gain.linearRampToValueAtTime(1, Math.max(now, start - 0.05) + FADE);
      }
    }
    tick();
  }
  function music(name) {
    if (want !== name) { want = name; stat.switches.push(name); if (stat.switches.length > 60) stat.switches.shift(); }
    kick();
  }
  /* ジングル（成功・失敗）。曲は 止めて、ジングルの あとに つぎの 曲 */
  function jingle(name) {
    stat.jingles.push(name);
    var j = JINGLES[name]; if (!j || !running() || !(musicOn || sfxOn)) return;
    var dest = musicOn ? musicBus : sfxBus, now = ctx.currentTime + 0.05, d = 60 / j.bpm / 2, tk = j.notes.split(' '), vol = musicOn ? 0.5 : 0.22;
    for (var i = 0; i < tk.length; i++) {
      if (tk[i] === '-' || tk[i] === '.') continue;
      var len = 1; while (tk[i + len] === '-') len++;
      voice(dest, j.lead, freq(tk[i]), now + i * d, len * d * 0.95, vol * (j.lead === 'square' ? 0.6 : 1), { vib: len >= 3, send: musicOn ? delay : null, to: name === 'lose' && len >= 3 ? freq(tk[i]) * 0.94 : 0 });
    }
    j.chord.forEach(function (n, q) { voice(dest, 'triangle', freq(n), now + j.chordAt * d + q * 0.02, d * 6, vol * 0.45, { release: 0.3 }); });
    jingleUntil = now + tk.length * d + 0.5;
  }

  /* ---------- 効果音 ---------- */
  var SFX = {
    click: function (t) { voice(sfxBus, 'triangle', 660, t, 0.04, 0.3, { to: 880 }); },
    pick: function (t) { voice(sfxBus, 'triangle', 420, t, 0.06, 0.32, { to: 640 }); },
    hang: function (t) { voice(sfxBus, 'triangle', 620, t, 0.05, 0.4, { to: 500 }); noise(sfxBus, t, 0.05, 0.12, { f: 2500, type: 'bandpass', q: 1 }); voice(sfxBus, 'sine', 990, t + 0.05, 0.06, 0.2); },
    bad: function (t) { voice(sfxBus, 'square', 150, t, 0.16, 0.3, { to: 110, cut: 700 }); voice(sfxBus, 'square', 158, t, 0.16, 0.22, { to: 116, cut: 700 }); },
    flip: function (t) { noise(sfxBus, t, 0.16, 0.2, { f: 900, fTo: 5200, type: 'bandpass', q: 1.2, attack: 0.03 }); voice(sfxBus, 'triangle', 520, t + 0.1, 0.07, 0.3, { to: 780 }); voice(sfxBus, 'sine', 1175, t + 0.18, 0.08, 0.2); },
    flipBack: function (t) { noise(sfxBus, t, 0.14, 0.18, { f: 5200, fTo: 900, type: 'bandpass', q: 1.2, attack: 0.03 }); voice(sfxBus, 'triangle', 700, t + 0.09, 0.07, 0.28, { to: 480 }); },
    pin: function (t) { noise(sfxBus, t, 0.03, 0.5, { f: 3800, type: 'bandpass', q: 3 }); voice(sfxBus, 'square', 1400, t, 0.03, 0.16, { cut: 4000 }); voice(sfxBus, 'square', 1050, t + 0.045, 0.03, 0.12, { cut: 4000 }); },
    take: function (t) { voice(sfxBus, 'triangle', 700, t, 0.08, 0.36, { to: 420 }); noise(sfxBus, t, 0.07, 0.1, { f: 1800, type: 'bandpass', q: 0.9 }); },
    rehang: function (t) { voice(sfxBus, 'triangle', 440, t, 0.07, 0.34, { to: 700 }); voice(sfxBus, 'sine', 880, t + 0.06, 0.06, 0.22); },
    takeAll: function (t) { for (var i = 0; i < 4; i++) voice(sfxBus, 'triangle', 880 - i * 120, t + i * 0.05, 0.06, 0.3, { to: 600 - i * 90 }); noise(sfxBus, t, 0.25, 0.12, { f: 1500, type: 'bandpass', q: 0.8, attack: 0.05 }); },
    fall: function (t) { voice(sfxBus, 'triangle', 620, t, 0.26, 0.4, { to: 130 }); noise(sfxBus, t + 0.26, 0.09, 0.28, { f: 500, type: 'lowpass' }); },
    dry: function (t) { voice(sfxBus, 'sine', 1319, t, 0.07, 0.28); voice(sfxBus, 'sine', 1976, t + 0.06, 0.14, 0.24, { release: 0.16 }); voice(sfxBus, 'triangle', 2637, t + 0.06, 0.1, 0.08, { release: 0.16 }); },
    rainSoon: function (t) { for (var i = 0; i < 3; i++) { voice(sfxBus, 'square', 988, t + i * 0.2, 0.08, 0.2, { cut: 3000 }); voice(sfxBus, 'square', 784, t + i * 0.2 + 0.09, 0.07, 0.16, { cut: 3000 }); } },
    rainStart: function (t) { noise(sfxBus, t, 1.3, 0.22, { f: 5200, fTo: 3000, type: 'bandpass', q: 0.5, attack: 0.5 }); for (var i = 0; i < 5; i++) voice(sfxBus, 'sine', 1500 + ((i * 677) % 900), t + 0.15 + i * 0.16, 0.03, 0.12, { to: 900 }); },
    rainEnd: function (t) { [784, 988, 1319].forEach(function (f, i) { voice(sfxBus, 'sine', f, t + i * 0.09, 0.12, 0.22, { release: 0.2 }); }); },
    gust: function (t) { noise(sfxBus, t, 0.9, 0.42, { f: 500, fTo: 2400, type: 'bandpass', q: 1.5, attack: 0.35 }); },
    wet: function (t) { voice(sfxBus, 'sine', 900, t, 0.07, 0.24, { to: 300 }); voice(sfxBus, 'sine', 700, t + 0.08, 0.07, 0.18, { to: 240 }); },
    fadeSoon: function (t) { voice(sfxBus, 'triangle', 740, t, 0.09, 0.3); voice(sfxBus, 'triangle', 622, t + 0.11, 0.12, 0.3); },
    faded: function (t) { voice(sfxBus, 'triangle', 523, t, 0.1, 0.3, { to: 440 }); voice(sfxBus, 'triangle', 392, t + 0.12, 0.2, 0.3, { to: 330 }); },
    start: function (t) { [523, 659, 784, 1047].forEach(function (f, i) { voice(sfxBus, 'triangle', f, t + i * 0.06, 0.09, 0.34); }); },
    speedUp: function (t) { voice(sfxBus, 'triangle', 660, t, 0.05, 0.3); voice(sfxBus, 'triangle', 990, t + 0.06, 0.07, 0.3); },
    speedDown: function (t) { voice(sfxBus, 'triangle', 990, t, 0.05, 0.3); voice(sfxBus, 'triangle', 660, t + 0.06, 0.07, 0.3); },
    end: function (t) { [1047, 784, 1047].forEach(function (f, i) { voice(sfxBus, 'sine', f, t + i * 0.16, 0.14, 0.26, { release: 0.2 }); }); }
  };
  var SFX_LEN = { rainStart: 1.4, gust: 1, fall: 0.4, rainSoon: 0.7, takeAll: 0.35, start: 0.35 };
  function sfx(name) {
    stat.sfx.push(name); if (stat.sfx.length > 200) stat.sfx.shift();
    if (!sfxOn || !SFX[name] || !running()) return false;
    var now = ctx.currentTime, gap = name === 'dry' ? 0.09 : 0.05, t = now + 0.005;
    // 同じ 音が 重なったら 少し ずらす（乾いた「ぴかっ」が 何枚も 同時の とき）。ずらしきれない 分と、多すぎる 分は 鳴らさない
    if (lastSfx[name] && lastSfx[name] + gap > t) { t = lastSfx[name] + gap; if (t > now + 0.5) return false; }
    if (sfxLive >= MAX_SFX) return false;
    lastSfx[name] = t; sfxLive++;
    setTimeout(function () { sfxLive--; }, ((t - now) + (SFX_LEN[name] || 0.2)) * 1000);
    try { SFX[name](t); } catch (e) {}
    return true;
  }

  function setMusic(on) {
    musicOn = !!on;
    if (ctx) { var now = ctx.currentTime; musicBus.gain.cancelScheduledValues(now); musicBus.gain.setValueAtTime(musicBus.gain.value, now); musicBus.gain.linearRampToValueAtTime(musicOn ? MUSIC_VOL : 0, now + 0.3); }
    kick();
  }
  function setSfx(on) { sfxOn = !!on; }
  function setRate(r) { rate = r; }

  root.SentakuSound = {
    music: music, jingle: jingle, sfx: sfx, setMusic: setMusic, setSfx: setSfx, setRate: setRate, unlock: unlock,
    render: renderOffline,
    songs: function () { var o = {}; Object.keys(SONGS).forEach(function (k) { o[k] = { bpm: SONGS[k].bpm, bars: SONGS[k].bars.length, seconds: SONGS[k].length }; }); return o; },
    sfxNames: function () { return Object.keys(SFX); },
    state: function () {
      var playing = []; for (var k in tracks) if (tracks[k].on && !tracks[k].stopAt) playing.push(k);
      return { ctx: ctx ? ctx.state : 'none', unlocked: unlocked, want: want, playing: playing, musicOn: musicOn, sfxOn: sfxOn, rate: rate, hidden: hidden,
               musicVol: ctx ? musicBus.gain.value : 0, sfxVol: SFX_VOL, musicVolMax: MUSIC_VOL, live: sfxLive, maxSfx: MAX_SFX,
               notes: Object.assign({}, stat.notes), sfx: stat.sfx.slice(), jingles: stat.jingles.slice(), switches: stat.switches.slice() };
    }
  };
})(typeof window !== 'undefined' ? window : globalThis);
