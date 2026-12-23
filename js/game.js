/* キュッポのせんたく日和：画面・操作・記録（ルールと 数字は js/sim.js） */
(function () {
  'use strict';
  var S = window.SentakuSim, A = window.SentakuArt, T = window.SentakuTips;
  var $ = function (id) { return document.getElementById(id); };
  var K = window.KyuppoBrand = window.KyuppoBrand || {};
  function kyuSay(t, o) { try { var k = window.KyuppoBrand; if (k && k.say) k.say(t, o); } catch (e) {} }

  /* ---------- 記録（sentaku-biyori. で始まるキーだけ） ---------- */
  var store = {
    get: function (k, d) { try { var v = localStorage.getItem('sentaku-biyori.' + k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } },
    set: function (k, v) { try { localStorage.setItem('sentaku-biyori.' + k, JSON.stringify(v)); } catch (e) {} }
  };
  /* 設定：music＝音楽、sfx＝効果音（別々に オン／オフ）。前の 版の mute（音 オフ）は 両方 オフとして 引きつぐ */
  var settings = (function () {
    var raw = store.get('settings', {}), o = Object.assign({ tutDone: false }, raw && typeof raw === 'object' ? raw : {});
    if (typeof o.sfx !== 'boolean') o.sfx = !o.mute;
    if (typeof o.music !== 'boolean') o.music = !o.mute;
    o.mute = !o.sfx;
    return o;
  })();
  function saveSettings() { store.set('settings', settings); }
  function save() { var s = store.get('save', null); s = s && typeof s === 'object' ? s : {}; s.v = 1; s.stages = s.stages || {}; return s; }
  function stageRec(n) { var r = save().stages[n]; return r || { stars: 0, score: 0 }; }
  function totalStars() { var t = 0; S.STAGES.forEach(function (st) { t += stageRec(st.id).stars; }); return t; }
  function unlocked(n) { return n === 1 || stageRec(n - 1).stars >= 2 || stageRec(n).stars > 0; }
  function tipsSeen() { var t = save().tips; return Array.isArray(t) ? t : []; }
  function dailyRec() { var d = save().daily; return d && d.date === S.dateKey() ? d : null; }

  /* ---------- 音（js/sound.js。読めなくても 動く） ---------- */
  var SO = window.SentakuSound || { music: function () {}, jingle: function () {}, sfx: function () {}, setMusic: function () {}, setSfx: function () {}, setRate: function () {} };
  function sfx(n) { try { SO.sfx(n); } catch (e) {} }
  function applySound() {
    SO.setMusic(settings.music); SO.setSfx(settings.sfx);
    [['btn-music', 'music', '音楽'], ['btn-sfx', 'sfx', '効果音'], ['snd-music', 'music', '音楽'], ['snd-sfx', 'sfx', '効果音']].forEach(function (b) {
      var e = $(b[0]); if (!e) return;
      e.textContent = b[2] + (settings[b[1]] ? ' オン' : ' オフ'); e.setAttribute('aria-pressed', String(settings[b[1]])); e.classList.toggle('off', !settings[b[1]]);
    });
  }
  function toggleSound(key) { settings[key] = !settings[key]; settings.mute = !settings.sfx; saveSettings(); applySound(); if (key === 'sfx' && settings.sfx) sfx('click'); }
  /* 場面ごとの 曲：タイトル・日えらび・天気予報・朝＝morning／かわかし中＝dry／雨が 近い〜雨の 間＝rain／結果＝ジングルの あと morning */
  var RAIN_LEAD = 10;   // 雨の 何秒前（ゲームの 秒）から「雨の 知らせ」に するか
  function rainAlert() { if (!sim || sim.phase !== 'run') return false; var r = sim.rainIn(); return sim.raining() || (r !== null && r <= RAIN_LEAD); }
  function updateMusic() {
    var m = 'morning';
    if (cur === 'play' && sim && sim.phase !== 'morning') m = sim.phase === 'end' ? null : rainAlert() ? 'rain' : 'dry';
    if (cur === 'result' && !resultMusic) m = null;
    try { SO.setRate(speed === 2 ? 1.12 : 1); if (m) SO.music(m); } catch (e) {}
  }
  var resultMusic = true;

  /* ---------- 画面 ---------- */
  var scr = { title: $('scr-title'), select: $('scr-select'), forecast: $('scr-forecast'), play: $('scr-play'), result: $('scr-result') };
  var cur = 'title', quitOpen = false;
  function show(name) {
    for (var k in scr) scr[k].hidden = k !== name;
    cur = name;
    if (quitOpen) closeQuit();
    try { if (K.setPlaying) K.setPlaying(name === 'play'); } catch (e) {}
    if (name === 'play') { fit(); render(true); }
    if (name === 'title') refreshTitle();
    updateMusic();
    if (name === 'select') renderSelect();
    window.scrollTo(0, 0);
  }
  function stars(n, max) { var h = ''; for (var i = 1; i <= (max || 3); i++) h += '<i' + (i <= n ? ' class="on"' : '') + '>★</i>'; return h; }
  function nest(svg, x, y, w, h) { return svg.replace('<svg ', '<svg x="' + x + '" y="' + y + '" width="' + w + '" height="' + h + '" '); }
  function weatherIcon(W) { return A.icon(W.rain ? 'rain' : W.wind >= 2 ? 'wind2' : 'sun'); }

  function refreshTitle() {
    $('start-sub').textContent = '★ ' + totalStars() + ' / ' + S.STAGES.length * 3;
    var d = dailyRec(), def = S.dailyDef();
    $('daily-sub').textContent = d ? '今日の記録 ' + '★'.repeat(d.stars) + (d.stars ? ' ' : '') + d.score + '点' : S.WEATHERS[def.weather].name + '・みんな 同じ 1日';
    $('btn-tips').innerHTML = 'せんたくの ちえ<small>' + tipsSeen().length + ' / ' + T.TIPS.length + '</small>';
    applySound();
  }
  function drawHero() {
    var h = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 240" preserveAspectRatio="xMidYMid slice">' +
      '<rect width="400" height="240" fill="#BFE4FF"/><circle cx="252" cy="40" r="24" fill="#FFD54A" stroke="#F2994A" stroke-width="3"/>' +
      '<g fill="#fff" opacity=".9"><ellipse cx="80" cy="46" rx="38" ry="13"/><ellipse cx="108" cy="36" rx="26" ry="12"/><ellipse cx="340" cy="34" rx="30" ry="10"/></g>' +
      '<rect x="0" y="196" width="400" height="44" fill="#E7CFA3" stroke="#18213A" stroke-width="2"/>' +
      '<rect x="28" y="70" width="8" height="130" fill="#D9DEE8" stroke="#18213A" stroke-width="2"/><rect x="364" y="70" width="8" height="130" fill="#D9DEE8" stroke="#18213A" stroke-width="2"/>' +
      '<rect x="20" y="78" width="360" height="8" rx="4" fill="#D9DEE8" stroke="#18213A" stroke-width="2"/>' +
      nest(A.item('tee', 0), 52, 74, 84, 69) + nest(A.item('towel', 0), 150, 74, 126, 76) + nest(A.item('sock', 0), 290, 74, 36, 45) + nest(A.item('sock', 1), 326, 74, 36, 45) +
      '<image href="img/kyuppo.svg" x="270" y="140" width="76" height="76"/>' +
      '</svg>';
    $('hero').innerHTML = h;
  }

  /* ---------- 日えらび ---------- */
  function renderSelect() {
    var box = $('day-list'); box.innerHTML = '';
    S.STAGES.forEach(function (st) {
      var W = S.WEATHERS[st.weather], n = S.LOADS[st.load].length, r = stageRec(st.id), ok = unlocked(st.id);
      var b = document.createElement('button'); b.className = 'day-card'; b.type = 'button'; b.disabled = !ok; b.dataset.stage = st.id;
      b.innerHTML = '<span class="ic">' + weatherIcon(W) + '</span><span><span class="no">' + st.id + '日目</span><b>' + W.name + '</b><span class="sub">' + (ok ? '洗濯物 ' + n + '枚・' + W.sub : 'まえの日を 成功すると あそべる') + '</span></span><span class="st" aria-label="★' + r.stars + '">' + stars(r.stars) + '</span>';
      b.addEventListener('click', function () { openForecast(st); });
      box.appendChild(b);
    });
    $('sel-stars').textContent = '★ ' + totalStars();
  }

  /* ---------- 天気予報 ---------- */
  var day = null, mode = 'stage';
  function hourOf(t) { return 9 + t * 8 / 60; }
  function hourText(t) { var c = S.clockOf(t).split(':'); return c[0] + '時' + (c[1] === '00' ? '' : (+c[1]) + '分'); }
  function openForecast(def) {
    day = def; mode = def.id === 'daily' ? 'daily' : 'stage';
    var W = S.WEATHERS[def.weather], load = S.LOADS[def.load], sim0 = new S.Sim({ stage: def });
    $('fc-tag').textContent = mode === 'daily' ? '今日' : def.id + '日目';
    $('fc-icon').innerHTML = weatherIcon(W); $('fc-name').textContent = W.name; $('fc-sub').textContent = W.sub;
    var pct = function (t) { return (t / S.DAY * 100).toFixed(2) + '%'; };
    var sunBar = '<div class="fc-bar">';
    if (W.rain) sunBar += '<span class="ico" style="left:' + pct(W.rain[0] / 2) + '">' + A.icon('sun') + '</span><span class="seg" style="left:' + pct(W.rain[0]) + ';width:' + pct(W.rain[1] - W.rain[0]) + '">' + A.icon('rain') + '</span><span class="ico" style="left:' + pct((W.rain[1] + S.DAY) / 2) + '">' + A.icon('sun') + '</span>';
    else sunBar += '<span class="ico" style="left:14%">' + A.icon('sun') + '</span><span class="ico" style="left:50%">' + A.icon('sun') + '</span><span class="ico" style="left:86%">' + A.icon('sun') + '</span>';
    sunBar += '</div>';
    var windBar = '<div class="fc-bar wind">';
    if (W.gusts.length) W.gusts.forEach(function (g) { windBar += '<span class="ico" style="left:' + pct(g) + '">' + A.icon('wind2') + '</span>'; });
    else windBar += '<span class="txt">よわい風（そとの さおは 少し 早い）</span>';
    windBar += '</div>';
    $('fc-rows').innerHTML = '<div class="fc-row"><span>空</span>' + sunBar + '</div><div class="fc-row"><span>' + (W.gusts.length ? 'つよい風' : '風') + '</span>' + windBar + '</div><div class="fc-hours"><span>9</span><span>11</span><span>13</span><span>15</span><span>17時</span></div>';
    var sh = '';
    [[0, 'あさ 9時'], [30, 'ひる 13時'], [60, '夕方 17時']].forEach(function (p) {
      var bar = ''; for (var c = 0; c < S.COLS; c++) bar += '<i' + (sim0.shadeAt('in', c, p[0]) ? ' class="sh"' : '') + '></i>';
      sh += '<div class="fc-shade"><div class="bar8">' + bar + '</div>' + p[1] + '</div>';
    });
    $('fc-shades').innerHTML = sh;
    var tip = def.tip || (W.rain ? hourText(W.rain[0]) + 'から 雨。ふる前に 取りこもう' : W.gusts.length ? 'つよい風の 日。大きい物は とめよう' : 'いい天気。間を あけて ほそう');
    if (W.rain) tip += '（' + hourText(W.rain[1]) + 'ごろ やむよ）';
    if (W.gusts.length) tip += '（せんたくばさみ ' + W.pins + 'こ）';
    $('fc-tip').textContent = tip;
    $('fc-count').textContent = load.length + '枚';
    var cnt = {}, items = '';
    load.forEach(function (ty) { items += A.item(ty, cnt[ty] = (cnt[ty] || 0) + 1); });
    $('fc-items').innerHTML = items;
    show('forecast');
  }

  /* ---------- ベランダ ---------- */
  var sim = null, speed = 1, acc = 0, els = [], geo = { u: 40, pad: 14 }, lastLayout = null, pinMode = false, endTimer = 0, startWarned = false, lastResult = null, bubbleTimer = 0, gustTimer = 0, afterRain = false;
  var wetCount = 0, lastTip = null;
  var ROWY = { out: 0.95, in: 3.25, pin: 5.62 };
  function startDay(def, keepLayout) {
    day = def; mode = def.id === 'daily' ? 'daily' : 'stage';
    clearTimeout(endTimer);
    sim = new S.Sim({ stage: def, on: onSim });
    wetCount = 0; acc = 0; pinMode = false; startWarned = false; afterRain = false; drag = null; clearTimeout(tapTimer); tapWait = -1;
    $('items').innerHTML = ''; Array.prototype.slice.call($('basket').querySelectorAll('.item')).forEach(function (e) { e.remove(); });
    var cnt = {};
    els = sim.items.map(function (it) {
      var e = document.createElement('div'); e.className = 'item'; e.dataset.id = it.id; e.dataset.type = it.type;
      e.setAttribute('role', 'button'); e.setAttribute('aria-label', S.TYPES[it.type].name);
      it.variant = cnt[it.type] = (cnt[it.type] || 0) + 1;
      e.innerHTML = A.item(it.type, it.variant, false) + '<span class="tack t1">' + A.PIN + '</span><span class="tack t2">' + A.PIN + '</span><span class="gauge"><i></i></span><span class="pct">0%</span>' + (it.canFlip ? '<span class="fliptag">↻うら</span>' : '') + (it.dark ? '<span class="darktag">こい色</span>' : '');
      e._flip = false;
      return e;
    });
    if (keepLayout && lastLayout && lastLayout.key === def.weather + def.load) {
      lastLayout.items.forEach(function (p, i) { if (p) { sim.place(i, p.row, p.c); if (p.flipped) sim.flip(i); } });
      lastLayout.items.forEach(function (p, i) { if (p && p.pinned) sim.pin(i, true); });
    }
    var W = sim.weather;
    $('hud-day').innerHTML = (mode === 'daily' ? '今日のせんたく' : def.id + '日目') + '<br>' + W.name;
    $('clock-ic').innerHTML = weatherIcon(W);
    var marks = '';
    if (W.rain) marks += '<i class="rain" style="left:' + (W.rain[0] / S.DAY * 100) + '%;width:' + ((W.rain[1] - W.rain[0]) / S.DAY * 100) + '%"></i>';
    W.gusts.forEach(function (g) { marks += '<i class="gust" style="left:' + (g / S.DAY * 100) + '%"></i>'; });
    $('tl-marks').innerHTML = marks;
    $('pintray').hidden = !W.pins; $('pin-ic').innerHTML = A.PIN;
    $('lab-wind').textContent = W.wind >= 2 ? '風が つよい' : '風が 当たる';
    $('scene').classList.toggle('windy', W.wind >= 2);
    $('kyu-bubble').hidden = true;
    kyuSay('');   // 結果画面の 一言が のこっていたら 消す
    show('play');
    say(def.tip || (W.rain ? '雨の 前に タップで 取りこもう' : W.pins ? '大きい物は とめよう' : '間を あけて ほそう'), 4200);
  }
  function fit() {
    var W = Math.min(window.innerWidth, 560), H = window.innerHeight, pad = 14;
    var u = Math.min((W - pad * 2) / 8, (H - 222) / 10.8);
    u = Math.max(26, Math.floor(u * 2) / 2);
    applyGeo(u, pad);
    // かごが 3段に なる 日など、下の ボタンが 画面から 出るなら 1マスを 少しずつ 小さく
    var n = 0;
    while (sim && cur === 'play' && u > 26 && n++ < 40) {
      render(true);
      if ($('btn-run').getBoundingClientRect().bottom <= H - 6) break;
      u -= 1; applyGeo(u, pad);
    }
  }
  function applyGeo(u, pad) {
    geo.u = u; geo.pad = pad;
    var play = scr.play;
    play.style.setProperty('--u', u + 'px'); play.style.setProperty('--pad', pad + 'px'); play.style.setProperty('--scenew', (u * 8 + pad * 2) + 'px'); play.style.setProperty('--playw', Math.max(u * 8 + pad * 2, Math.min(window.innerWidth, 400)) + 'px');
    $('rod-out').style.top = (ROWY.out * u - 4) + 'px'; $('rod-in').style.top = (ROWY.in * u - 4) + 'px';
    var hg = $('hanger'); hg.style.left = (pad + S.PIN_X0 * u - 5) + 'px'; hg.style.width = (S.PINS * u + 10) + 'px'; hg.style.top = ((ROWY.pin - 0.34) * u) + 'px';
    $('lab-out').style.top = Math.max(18, ROWY.out * u - 22) + 'px'; $('lab-in').style.top = (ROWY.in * u - 22) + 'px';
    var lp = $('lab-pin'); lp.style.top = ((ROWY.pin - 0.34) * u - 18) + 'px'; lp.style.left = (pad + (S.PIN_X0 + 3.5) * u) + 'px';
    ['lab-out', 'lab-in'].forEach(function (id) { $(id).style.left = (pad + 2.2 * u) + 'px'; });
    var cells = '';
    ['out', 'in'].forEach(function (r) { for (var c = 0; c <= S.COLS; c++) cells += '<i style="left:' + (pad + c * u) + 'px;top:' + (ROWY[r] * u - 5) + 'px"></i>'; });
    for (var c = 0; c < S.PINS; c++) cells += '<i class="slot" style="left:' + (pad + (S.PIN_X0 + c + 0.5) * u) + 'px;top:' + ((ROWY.pin - 0.13) * u - 4) + 'px"></i>';
    $('cells').innerHTML = cells;
    if (sim) {
      var s = sim.weather.shadow;
      $('zone-l').style.width = (pad + s.L0 * u) + 'px'; $('zone-r').style.width = (pad + s.R1 * u) + 'px';
    }
  }
  function sizeOf(it) { var z = A.SIZE[it.type]; return [it.w * geo.u, z[1] / 40 * geo.u]; }
  function slotXY(it, row, c) { return [geo.pad + (row === 'pin' ? S.PIN_X0 + c : c) * geo.u, (ROWY[row] - 0.1) * geo.u]; }
  function say(t, ms) {
    var b = $('kyu-bubble'); b.textContent = t; b.hidden = false;
    clearTimeout(bubbleTimer); bubbleTimer = setTimeout(function () { b.hidden = true; }, ms || 2600);
  }

  function render(force) {
    if (!sim) return;
    var u = geo.u, sc = $('scene'), items = $('items'), basket = $('basket'), i, it, e;
    for (i = 0; i < sim.items.length; i++) {
      it = sim.items[i]; e = els[i];
      if (drag && drag.id === i && drag.moving) continue;
      var sz = sizeOf(it), st = it.state, key = st + ':' + it.row + ':' + it.c + ':' + u;
      if (e._flip !== it.flipped) {
        e._flip = it.flipped; e.querySelector('svg').outerHTML = A.item(it.type, it.variant, it.flipped);
        e.classList.toggle('flipped', it.flipped); e.querySelector('.fliptag').textContent = it.flipped ? 'うら' : '↻うら';
        e.setAttribute('aria-label', S.TYPES[it.type].name + (it.flipped ? '（うら）' : ''));
      }
      if (e._key !== key || force) {
        e._key = key;
        e.classList.remove('dragging', 'in-basket', 'fallen', 'row-out', 'row-in', 'row-pin');
        if (st === 'hung') {
          var p = slotXY(it, it.row, it.c);
          e.style.cssText = 'left:' + p[0] + 'px;top:' + p[1] + 'px;width:' + sz[0] + 'px;height:' + sz[1] + 'px';
          e.classList.add('row-' + it.row);
          if (e.parentNode !== items) items.appendChild(e);
        } else if (st === 'fallen') {
          var fx = geo.pad + Math.min(it.fallCol || 0, 4.6) * u;
          e.style.cssText = 'left:' + fx + 'px;top:' + (7.25 * u) + 'px;width:' + (sz[0] * 0.55) + 'px;height:' + (sz[1] * 0.55) + 'px';
          e.classList.add('fallen');
          if (e.parentNode !== items) items.appendChild(e);
        } else {
          e.style.cssText = 'width:' + (sz[0] * 0.62) + 'px;height:' + (sz[1] * 0.62) + 'px';
          e.classList.add('in-basket');
          if (e.parentNode !== basket) basket.appendChild(e);
        }
      }
      var d = Math.min(1, it.dry / 100), pctv = Math.floor(it.dry + 1e-9);
      if (e._pct !== pctv) { e._pct = pctv; e.style.setProperty('--d', d.toFixed(3)); e.querySelector('.pct').textContent = pctv >= 100 ? 'からっ！' : pctv + '%'; e.classList.toggle('done', pctv >= 100); }
      else e.style.setProperty('--d', d.toFixed(3));
      if (it.dark) {
        var fr = sim.phase === 'run' ? sim.fadeRateOf(it) : 0, fcls = it.faded ? 'faded' : fr > 0 && it.fade >= 50 ? 'fadesoon' : fr > 0 ? 'fading' : '';
        if (e._fade !== fcls) { e._fade = fcls; e.classList.remove('faded', 'fadesoon', 'fading'); if (fcls) e.classList.add(fcls); e.querySelector('.darktag').textContent = it.faded ? 'いろあせ…' : fcls === 'fadesoon' ? 'いろが あせそう…' : 'こい色'; }
        e.style.setProperty('--f', (it.fade / 100).toFixed(3));
      }
      e.classList.toggle('pinned', it.pinned);
      e.classList.toggle('slow', st === 'hung' && it.dry < 100 && sim.adjacent(it));
      e.classList.toggle('pin-target', pinMode && st === 'hung' && it.w >= 2 && it.row !== 'pin');
    }
    // 時計・空・かげ
    var t = sim.t, W = sim.weather, sh = sim.shadow();
    $('clock').textContent = sim.clock();
    $('tl-fill').style.width = (t / S.DAY * 100) + '%';
    var wl = sh.L > 0 ? geo.pad + sh.L * u : 0, wr = sh.R > 0 ? geo.pad + sh.R * u : 0;
    $('shade-l').style.width = wl + 'px'; $('shade-r').style.width = wr + 'px';
    $('shade-l').dataset.w = wl ? '1' : '0'; $('shade-r').dataset.w = wr ? '1' : '0';
    var f = t / S.DAY, W8 = u * 8 + geo.pad * 2;
    $('sun').style.left = (W8 * (0.12 + 0.76 * f)) + 'px'; $('sun').style.top = (u * (0.75 - 0.42 * Math.sin(Math.PI * f))) + 'px';
    $('sky').style.setProperty('--eve', Math.max(0, (f - 0.72) / 0.28 * 0.75).toFixed(3));
    var rain = sim.raining(), rin = sim.rainIn();
    sc.classList.toggle('raining', rain);
    sc.classList.toggle('rainsoon', !rain && rin !== null && rin <= 6 && sim.phase === 'run');
    sc.classList.toggle('morning', sim.phase === 'morning');
    // お知らせ
    var n = $('notice'), left = sim.items.filter(function (q) { return q.dry < 100; }).length, hung = sim.items.filter(function (q) { return q.state === 'hung'; }).length, html, cls = '';
    var fallen = sim.items.filter(function (q) { return q.state === 'fallen'; }).length;
    if (sim.phase === 'morning') html = pinMode ? 'とめたい 大きい物を タップ' : hung < sim.items.length ? 'かごの 洗濯物を ドラッグして ほそう' : W.rain ? hourText(W.rain[0]) + 'から 雨。じゅんびが できたら スタート' : 'じゅんびが できたら スタート';
    else if (fallen) { html = '落ちた！ タップで ひろって 干し直そう'; cls = 'alert'; }
    else if (rin !== null) { html = '雨まで あと <b>' + Math.ceil(rin / speed) + '</b>秒' + (rin <= 8 ? '　タップで 取りこもう' : ''); cls = rin <= 8 ? 'alert' : 'rain'; }
    else if (rain) { html = '雨… やむまで あと <b>' + Math.ceil((W.rain[1] - t) / speed) + '</b>秒'; cls = 'rain'; }
    else if (W.rain && left && sim.items.some(function (q) { return q.state === 'basket' && q.dry < 100; })) { html = '雨が やんだ！ かごを タップで 干し直そう'; cls = 'alert'; }
    else html = sim.phase === 'end' ? '17時。おつかれさま' : left ? 'かわかし中… のこり <b>' + left + '</b>枚' : 'ぜんぶ からっと 乾いた！';
    if (n._h !== html) { n._h = html; n.innerHTML = html; }
    n.className = 'notice ' + cls;
    $('basket-cap').textContent = 'かご' + (sim.items.length - hung - fallen ? '（' + (sim.items.length - hung - fallen) + '枚）' : '');
    $('pin-n').textContent = '×' + sim.pinsLeft;
    $('pintray').setAttribute('aria-pressed', String(pinMode));
    var ta = $('btn-takeall'), showTa = rainAlert() && sim.items.some(function (q) { return q.state === 'hung'; });
    if (ta.hidden === showTa) ta.hidden = !showTa;
    $('btn-run').hidden = showTa;
    var br = $('btn-run');
    br.disabled = sim.phase !== 'morning';
    br.textContent = sim.phase === 'morning' ? 'スタート' : sim.phase === 'run' ? 'かわかし中…' : '17時！';
    $('btn-speed').setAttribute('aria-pressed', String(speed === 2));
  }

  function onSim(name, a) {
    if (name === 'start') pinMode = false;
    if (name === 'start') lastLayout = { key: day.weather + day.load, items: sim.items.map(function (q) { return q.state === 'hung' ? { row: q.row, c: q.c, flipped: q.flipped, pinned: q.pinned } : null; }) };   // もう一回の ときに 同じ ならべ方から
    else if (name === 'fadeSoon') { sfx('fadeSoon'); say(S.TYPES[a.type].name + 'の 色が あせそう！ うらがえそう', 3200); }
    else if (name === 'faded') { sfx('faded'); say('あらら、色が あせちゃった…', 2600); }
    else if (name === 'dry') { sfx('dry'); if (!a || !els[a.id]) return; var e = els[a.id]; e.classList.remove('pop'); void e.offsetWidth; e.classList.add('pop'); }
    else if (name === 'fall') { sfx('fall'); $('kyu-bubble').hidden = true; }
    else if (name === 'gust') { sfx('gust'); var sc = $('scene'); sc.classList.add('gust'); clearTimeout(gustTimer); gustTimer = setTimeout(function () { sc.classList.remove('gust'); }, 1100 / speed); }
    else if (name === 'rainSoon') { sfx('rainSoon'); say('にゃっ！ もうすぐ 雨だよ。取りこんで！', 3200); }
    else if (name === 'rainStart') { sfx('rainStart'); }
    else if (name === 'rainEnd') { sfx('rainEnd'); say('雨が やんだよ。干し直そう！', 3000); }
    else if (name === 'wet') { wetCount++; sfx('wet'); say(S.TYPES[a.type].name + 'が ぬれちゃった…', 2200); }
    else if (name === 'end') { sfx('end'); endTimer = setTimeout(function () { showResult(a); }, 1100); }
  }

  /* ---------- 操作（ドラッグ・タップ・ダブルタップ） ---------- */
  var drag = null, lastTap = { id: -1, at: 0 }, tapTimer = 0, tapWait = -1;
  function flushTap() { if (tapWait >= 0) { var id = tapWait; tapWait = -1; clearTimeout(tapTimer); tap(id); } }
  function targetAt(it, x, y) {
    // x,y＝洗濯物の 左上（画面の 座標）。いちばん 近い 段と マス
    var r = $('scene').getBoundingClientRect(), u = geo.u, sy = (y - r.top) / u, sx = (x - r.left - geo.pad) / u;
    if (sy > 7.0 || sy < -1.2) return null;
    var row = sy < (ROWY.out + ROWY.in) / 2 - 0.2 ? 'out' : sy < (ROWY.in + ROWY.pin) / 2 - 0.2 ? 'in' : 'pin';
    var c = Math.round(row === 'pin' ? sx - S.PIN_X0 : sx);
    c = Math.max(0, Math.min(row === 'pin' ? S.PINS - 1 : S.COLS - it.w, c));
    var ok = sim.canPlace(it.id, row, c);
    if (!ok && row !== 'pin') { if (sim.canPlace(it.id, row, c - 1) && sx < c) { c--; ok = true; } else if (sim.canPlace(it.id, row, c + 1) && sx > c) { c++; ok = true; } }
    return { row: row, c: c, ok: ok };
  }
  function overBasket(y) { return y > $('scene').getBoundingClientRect().bottom - geo.u * 0.2; }
  function onDown(ev) {
    if (cur !== 'play' || !sim || sim.phase === 'end' || quitOpen || drag) return;
    var e = ev.target.closest && ev.target.closest('.item'); if (!e) return;
    if (ev.button !== undefined && ev.button > 0) return;
    var id = +e.dataset.id, r = e.getBoundingClientRect();
    lastPointer = ev.pointerType || 'mouse';
    drag = { id: id, el: e, pid: ev.pointerId, x0: ev.clientX, y0: ev.clientY, rx: (ev.clientX - r.left) / r.width, ry: (ev.clientY - r.top) / r.height, moving: false, tgt: null };
    ev.preventDefault();
  }
  function onMove(ev) {
    if (!drag || ev.pointerId !== drag.pid) return;
    var it = sim.items[drag.id], e = drag.el;
    if (!drag.moving) {
      if (Math.hypot(ev.clientX - drag.x0, ev.clientY - drag.y0) < 8) return;
      drag.moving = true; flushTap(); sfx('pick');
      var sz = sizeOf(it);
      e.classList.remove('in-basket', 'fallen'); e.classList.add('dragging');
      e.style.width = sz[0] + 'px'; e.style.height = sz[1] + 'px';
      document.body.appendChild(e); e._key = null;
      drag.w = sz[0]; drag.h = sz[1];
    }
    var x = ev.clientX - drag.rx * drag.w, y = ev.clientY - Math.min(drag.ry, 0.35) * drag.h;
    e.style.left = x + 'px'; e.style.top = y + 'px';
    var hint = $('drop-hint'), tg = targetAt(it, x, y); drag.tgt = tg;
    $('basket').classList.toggle('over', !tg && overBasket(ev.clientY));
    if (tg) {
      var p = slotXY(it, tg.row, tg.c);
      hint.hidden = false; hint.className = 'drop-hint' + (tg.ok ? '' : ' bad');
      hint.style.cssText = 'left:' + p[0] + 'px;top:' + p[1] + 'px;width:' + drag.w + 'px;height:' + drag.h + 'px';
    } else hint.hidden = true;
  }
  function onUp(ev) {
    if (!drag || ev.pointerId !== drag.pid) return;
    var d = drag, it = sim.items[d.id]; drag = null;
    $('drop-hint').hidden = true; $('basket').classList.remove('over');
    if (d.moving) {
      d.el.classList.remove('dragging');
      if (ev.type === 'pointercancel') { render(true); return; }
      if (d.tgt && d.tgt.ok) { sim.place(d.id, d.tgt.row, d.tgt.c); sfx('hang'); render(true); flipTip(d.id); }
      else if (d.tgt) { sfx('bad'); say(d.tgt.row === 'pin' && !it.small ? 'ピンチハンガーは 小物だけだよ' : 'そこは 空いていないよ', 2000); }
      else if (overBasket(ev.clientY) && it.state !== 'basket') { sim.takeIn(d.id); sfx('take'); }
      render(true);
      return;
    }
    if (ev.type === 'pointercancel') return;
    // タップ
    var now = performance.now();
    if (lastTap.id === d.id && now - lastTap.at < 340) {   // ダブルタップ：裏返す
      clearTimeout(tapTimer); tapWait = -1; lastTap.id = -1;
      if (it.canFlip) { doFlip(d.id); }
      else tap(d.id);
      return;
    }
    lastTap = { id: d.id, at: now };
    flushTap();   // ほかの 物の 待ち中の タップを 先に すませる
    if (it.canFlip && !pinMode) { tapWait = d.id; tapTimer = setTimeout(flushTap, 300); }   // 裏返せる 物だけ、ダブルタップか どうか 少し 待つ
    else tap(d.id);
  }
  /* 裏返す：音・くるっと 回る・「はやく かわく ↑」の 小さな 表示 */
  function doFlip(id) {
    var it = sim.items[id]; if (!sim.flip(id)) return false;
    sfx(it.flipped ? 'flip' : 'flipBack');
    render(true);
    var e = els[id], old = e.querySelector('.fx'); if (old) old.remove();
    var fx = document.createElement('span'); fx.className = 'fx' + (it.flipped ? '' : ' back'); fx.textContent = it.flipped ? (it.flipK > 1 ? 'はやく かわく ↑' : 'いろあせ ふせぐ') : (it.flipK > 1 ? 'もとの はやさ' : 'おもて');
    e.appendChild(fx); setTimeout(function () { if (fx.parentNode) fx.remove(); }, 1500);
    e.classList.remove('flipping'); void e.offsetWidth; e.classList.add('flipping');
    say(it.flipped ? (it.flipK > 1 ? '裏返した！ 20% 早く 乾くよ' : '裏返した！') + (it.dark ? ' 色あせも ふせげる' : '') : 'おもてに もどした', 2200);
    if (!settings.flipTipDone && it.flipK > 1) { settings.flipTipDone = true; saveSettings(); }
    if (!settings.darkTipDone && it.dark) { settings.darkTipDone = true; saveSettings(); }
    return true;
  }
  /* はじめて 裏返せる 物を 干したとき、1回だけ 教える（設定に 保存） */
  var lastPointer = 'touch';
  function flipTip(id) {
    var it = sim.items[id];
    if (!it || !it.canFlip || it.state !== 'hung' || it.flipped) return;
    var how = lastPointer === 'mouse' ? 'ダブルクリック' : 'ダブルタップ';
    if (!settings.flipTipDone && it.flipK > 1) { settings.flipTipDone = true; saveSettings(); say(how + 'で 裏返すと 早く 乾くよ。ポケットや ぬいめに 風と 日が あたるからね', 7000); }
    else if (!settings.darkTipDone && it.dark) { settings.darkTipDone = true; saveSettings(); say('こい色の 服は 日なたで 色あせしやすい。' + how + 'で 裏返すと ふせげるよ', 7000); }
    else return;
    var e = els[id]; e.classList.remove('hint'); void e.offsetWidth; e.classList.add('hint'); setTimeout(function () { e.classList.remove('hint'); }, 7000);
  }
  function tap(id) {
    if (!sim || sim.phase === 'end') return;
    var it = sim.items[id];
    if (pinMode && it.state === 'hung') {   // とめる モード（落ちた物・かごの 物は ふつうに ひろう／干す）
      if (it.row !== 'pin' && it.w >= 2) { if (sim.pin(id)) sfx('pin'); else { sfx('bad'); say('せんたくばさみが もう ないよ', 2000); } if (!sim.pinsLeft) pinMode = false; }
      else say('とめられるのは さおの 大きい物だけ', 2000);
      render(true); return;
    }
    if (it.state === 'hung') { sim.takeIn(id); sfx('take'); }
    else if (sim.rehang(id)) { sfx(sim.phase === 'run' ? 'rehang' : 'hang'); render(true); flipTip(id); }
    else { sfx('bad'); say('空いている 場所が ないよ', 2000); }
    render(true);
  }
  document.addEventListener('pointerdown', onDown);
  window.addEventListener('pointermove', onMove);
  window.addEventListener('pointerup', onUp);
  window.addEventListener('pointercancel', onUp);
  scr.play.addEventListener('contextmenu', function (e) { e.preventDefault(); });
  scr.play.addEventListener('dblclick', function (e) { e.preventDefault(); });

  /* せんたくばさみ：トレイから ドラッグ、または トレイを タップ → とめたい物を タップ */
  var pdrag = null;
  $('pintray').addEventListener('pointerdown', function (ev) {
    if (!sim || sim.phase === 'end') return;
    pdrag = { pid: ev.pointerId, x0: ev.clientX, y0: ev.clientY, ghost: null };
    try { this.setPointerCapture(ev.pointerId); } catch (e) {}
  });
  $('pintray').addEventListener('pointermove', function (ev) {
    if (!pdrag || ev.pointerId !== pdrag.pid) return;
    if (!pdrag.ghost) {
      if (Math.hypot(ev.clientX - pdrag.x0, ev.clientY - pdrag.y0) < 8 || !sim.pinsLeft) return;
      pdrag.ghost = document.createElement('div'); pdrag.ghost.className = 'pin-ghost'; pdrag.ghost.innerHTML = A.PIN; document.body.appendChild(pdrag.ghost);
    }
    pdrag.ghost.style.left = ev.clientX + 'px'; pdrag.ghost.style.top = ev.clientY + 'px';
  });
  function pinUp(ev) {
    if (!pdrag || ev.pointerId !== pdrag.pid) return;
    var d = pdrag; pdrag = null;
    if (d.ghost) {
      d.ghost.remove();
      var hit = document.elementFromPoint(ev.clientX, ev.clientY), e = hit && hit.closest ? hit.closest('.item') : null;
      if (e && sim.pin(+e.dataset.id, true)) sfx('pin'); else { sfx('bad'); say('とめられるのは さおの 大きい物だけ', 2000); }
    } else if (ev.type === 'pointerup') { sfx('click'); pinMode = !pinMode && sim.pinsLeft > 0; if (!sim.pinsLeft && !pinMode) say('とめた物を かごに もどすと はずせるよ', 2400); }
    render(true);
  }
  $('pintray').addEventListener('pointerup', pinUp);
  $('pintray').addEventListener('pointercancel', pinUp);

  function pressRun() {
    if (!sim || sim.phase !== 'morning') return;
    var rest = sim.items.filter(function (q) { return q.state !== 'hung'; }).length;
    if (rest === sim.items.length) { sfx('bad'); say('まず 洗濯物を ほそう', 2200); return; }
    if (rest && !startWarned) { startWarned = true; sfx('bad'); say('かごに まだ ' + rest + '枚 あるよ。もう1回 おすと スタート', 3200); return; }
    pinMode = false;
    sim.start(); sfx('start');
    render(true);
  }
  function toggleSpeed() { speed = speed === 2 ? 1 : 2; sfx(speed === 2 ? 'speedUp' : 'speedDown'); updateMusic(); render(); }
  /* 雨の 知らせが 出ている 間だけ：干してある 物を ぜんぶ 取りこむ（雨が やむまでの 取りこみは「むだ」に 数えない） */
  function takeAll() {
    if (!sim || !rainAlert()) return;
    var n = 0; sim.items.forEach(function (q) { if (q.state === 'hung' && sim.takeIn(q.id)) n++; });
    if (n) { sfx('takeAll'); say(n + '枚 取りこんだよ！', 2000); }
    render(true);
  }
  $('btn-takeall').addEventListener('click', takeAll);
  $('btn-run').addEventListener('click', pressRun);
  $('btn-speed').addEventListener('click', toggleSpeed);

  /* ---------- 早送り（1/20 秒きざみ） ---------- */
  var lastTs = 0;
  function frame(ts) {
    var dt = Math.min(0.25, (ts - lastTs) / 1000 || 0); lastTs = ts;
    if (cur === 'play' && sim) {
      if (sim.phase === 'run' && !quitOpen && $('snd-modal').hidden) {
        acc += dt * speed;
        while (acc >= S.DT && sim.phase === 'run') { sim.step(); acc -= S.DT; }
      }
      render();
      updateMusic();
    }
    requestAnimationFrame(frame);
  }

  /* ---------- 結果 ---------- */
  function showResult(r) {
    lastResult = r;
    var W = sim.weather, rec, nb = false, s = save();
    if (mode === 'daily') {
      rec = dailyRec() || { date: S.dateKey(), stars: 0, score: 0 };
      nb = r.score > rec.score; s.daily = { date: S.dateKey(), stars: Math.max(rec.stars, r.stars), score: Math.max(rec.score, r.score) };
    } else {
      rec = stageRec(day.id);
      nb = r.score > rec.score && rec.score > 0; s.stages[day.id] = { stars: Math.max(rec.stars, r.stars), score: Math.max(rec.score, r.score) };
    }
    // おうちでも やってみよう：その日に 合う「せんたくの ちえ」を 1つ
    var seen = Array.isArray(s.tips) ? s.tips : [], plays = +s.plays || 0;
    var tipId = T.pick({ types: sim.items.map(function (q) { return q.type; }), rain: !!W.rain, gusts: W.gusts.length > 0 }, { success: r.success, faded: r.faded, falls: r.falls, wet: wetCount }, seen, plays);
    var tip = T.byId(tipId), isNew = seen.indexOf(tipId) < 0;
    if (isNew) seen = seen.concat([tipId]);
    s.tips = seen; s.plays = plays + 1; lastTip = { id: tipId, isNew: isNew };
    $('res-tip-pic').innerHTML = tipIcon(tip.icon); $('res-tip-title').textContent = tip.title; $('res-tip-text').textContent = tip.text; $('res-tip-new').hidden = !isNew;
    store.set('save', s);
    $('res-mode').textContent = (mode === 'daily' ? '今日のせんたく ' + S.dateKey().slice(5).replace('-', '/') : day.id + '日目') + '・' + W.name;
    $('res-reason').textContent = r.success ? 'せいこう！ ぜんぶ からっと' : '生乾き…';
    $('res-reason').className = 'res-reason' + (r.success ? '' : ' bad');
    $('res-stars').innerHTML = stars(r.stars); $('res-stars').setAttribute('aria-label', '★' + r.stars);
    $('res-num').innerHTML = r.score + '<small>点</small>';
    $('res-grade').textContent = '乾いた ' + r.dry + ' / ' + r.total + '枚・早く乾いた ボーナス ' + r.bonus + '点' + (r.wasted ? '・むだな 取りこみ ' + r.wasted + '回' : '') + (r.falls ? '・落とした ' + r.falls + '回' : '') + (r.faded ? '・色あせ ' + r.faded + '枚（★が 1つ へる）' : '');
    $('res-newbest').hidden = !nb;
    var h = '';
    r.items.forEach(function (q) {
      var it = sim.items[q.id];
      h += '<div class="res-item' + (q.dry >= 100 ? '' : ' ng') + (q.faded ? ' faded' : '') + '"><span class="pic">' + A.item(q.type, it.variant, it.flipped) + '</span><span>' + S.TYPES[q.type].name + ' <b>' + q.dry + '%</b><span class="when">' + (q.dry >= 100 ? S.clockOf(q.doneAt) + ' に 乾いた' : 'あと ' + (100 - q.dry) + '%') + (q.faded ? '・<em>色あせ…</em>' : '') + '</span></span></div>';
    });
    $('res-list').innerHTML = h;
    $('btn-retry').textContent = r.success ? 'もう一回' : 'もう一回 ならべ直す';
    var nx = mode === 'stage' && r.success && day.id < S.STAGES.length;
    $('btn-next').hidden = !nx;
    resultMusic = false; show('result');
    try { SO.music(null); SO.jingle(r.success ? 'win' : 'lose'); } catch (e) {}   // 曲を 止めて ジングル
    resultMusic = true; updateMusic();   // ジングルの あとに 朝の 曲へ
    if (r.success) { kyuSay(r.stars === 3 ? 'ぜんぶ からっと！ せんたく名人〜' : r.faded ? 'ぜんぶ 乾いた！ こい色の 服は 裏返すと ★が ふえるよ' : 'ぜんぶ 乾いた！ つぎは 取りこみなしで ★3つ'); }
    else { kyuSay(r.near * 2 >= r.total ? 'おしい！ ならべ方を 少し かえてみよう' : '生乾き… 間を あけて、日なたに ほそう'); }
  }
  $('btn-retry').addEventListener('click', function () { startDay(day, true); });
  $('btn-next').addEventListener('click', function () { openForecast(S.STAGES[day.id]); });
  $('btn-select').addEventListener('click', function () { show('select'); });
  $('btn-title').addEventListener('click', function () { show('title'); });

  /* ---------- せんたくの ちえ（カード帳） ---------- */
  function tipIcon(k) {
    if (k === 'rain') return A.icon('rain');
    if (k === 'pin') return A.PIN;
    if (k === 'dark') return A.item('teeD', 1, true);
    if (k === 'gap') return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 60" aria-hidden="true">' + nest(A.item('sock', 0), 8, 4, 40, 50) + nest(A.item('sock', 1), 72, 4, 40, 50) + '<path d="M46 30 H74 M52 24 L46 30 L52 36 M68 24 L74 30 L68 36" fill="none" stroke="#1F7A45" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/></svg>';
    return A.item(k, k === 'jeans' ? 0 : 1, k === 'jeans');
  }
  function openTips() {
    var seen = tipsSeen(), h = '';
    T.TIPS.forEach(function (t, i) {
      var got = seen.indexOf(t.id) >= 0;
      h += '<div class="tipcard' + (got ? '' : ' locked') + '" data-tip="' + t.id + '"><span class="pic">' + (got ? tipIcon(t.icon) : '？') + '</span><span><b>' + (i + 1) + '. ' + (got ? t.title : '？？？') + '</b><span class="tx">' + (got ? t.text : 'まだ 見つけて いない ちえ。遊ぶと 結果の 画面で 見つかるよ') + '</span></span></div>';
    });
    $('tips-list').innerHTML = h; $('tips-count').textContent = seen.length + ' / ' + T.TIPS.length;
    $('tips-modal').hidden = false; $('tips-list').scrollTop = 0;
  }
  $('btn-tips').addEventListener('click', openTips);
  $('res-tip-all').addEventListener('click', openTips);
  $('tips-close').addEventListener('click', function () { $('tips-modal').hidden = true; });

  /* ---------- やめる ---------- */
  function openQuit() { quitOpen = true; $('quit-modal').hidden = false; }
  function closeQuit() { quitOpen = false; $('quit-modal').hidden = true; }
  $('btn-quit').addEventListener('click', openQuit);
  $('quit-no').addEventListener('click', closeQuit);
  $('quit-yes').addEventListener('click', function () { clearTimeout(endTimer); closeQuit(); sim = null; show(mode === 'daily' ? 'title' : 'select'); });

  /* ---------- 遊び方 ---------- */
  var TUT = [
    { pic: 'place', t: 'ならべる', x: 'かごの 洗濯物を ドラッグして、さおや ピンチハンガーに ほそう。ピンチハンガーは 小物（くつした・ハンカチ）だけ。タップでも 出し入れ できるよ。' },
    { pic: 'sun', t: '日なたと 風', x: '日なたは よく 乾く。かげは おそい。そとの さおは 風で 少し 早い。となりと ぴったり くっつくと おそくなるから、1マス あけよう。' },
    { pic: 'flip', t: '裏返す', x: 'ジーンズと パーカーは 裏返せる（「↻うら」が 目じるし）。ポケットや ぬいめの 重なりは 乾きにくい。うらがえすと 風と 日が あたって、乾くのが 20% 早くなるよ。スマホは ダブルタップ、PC は ダブルクリック。' },
    { pic: 'dark', t: 'こい色の 服', x: 'こいあおや くろの 服（「こい色」の しるし）は、強い 日なたに おもての まま 長く 当てると 色が あせる（★が 1つ へる）。うらがえすか、日かげに ほすと 色あせしにくいよ。' },
    { pic: 'start', t: 'スタート！', x: 'スタートで 9時〜17時が 早送り（60秒。2倍速も できる）。5時までに ぜんぶ 100% に なれば 成功！' },
    { pic: 'rain', t: '雨と つよい風', x: '雨に ぬれると 0% に もどる。ふる前に タップか「ぜんぶ 取りこむ」で 取りこんで、やんだら 干し直そう。風の 強い日は そとの さおの 大きい物を せんたくばさみで とめよう。' }
  ];
  var tutI = 0, tutAfter = null;
  function tutPic(idx) {
    var i = ['place', 'sun', 'start', 'rain', 'flip', 'dark'].indexOf(TUT[idx].pic);
    var o = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 320 150" preserveAspectRatio="xMidYMid slice"><rect width="320" height="150" fill="#CFEBFF"/>';
    var rod = function (y) { return '<rect x="14" y="' + y + '" width="292" height="7" rx="3.500" fill="#D9DEE8" stroke="#18213A" stroke-width="2"/>'; };
    if (i === 0) o += rod(24) + nest(A.item('tee', 0), 30, 22, 72, 60) + '<rect x="130" y="96" width="150" height="46" rx="10" fill="#FFF8E6" stroke="#18213A" stroke-width="2"/>' + nest(A.item('sock', 0), 146, 100, 30, 38) + nest(A.item('hanky', 0), 180, 102, 30, 34) +
      nest(A.item('towel', 0), 176, 40, 96, 58) + '<path d="M214 108 Q200 80 210 54" fill="none" stroke="#18213A" stroke-width="3" stroke-dasharray="6 5"/><path d="M203 60 L210 50 L217 62" fill="none" stroke="#18213A" stroke-width="3"/>';
    else if (i === 1) o += '<circle cx="276" cy="30" r="16" fill="#FFD54A" stroke="#F2994A" stroke-width="2.500"/>' + rod(40) + nest(A.item('tee', 1), 24, 38, 66, 55) + nest(A.item('tee', 0), 90, 38, 66, 55) + nest(A.item('parka', 0), 214, 38, 66, 58) +
      '<rect x="0" y="0" width="60" height="150" fill="rgba(30,40,90,.36)"/><text x="6" y="120" font-size="13" font-weight="800" fill="#fff">かげ</text><text x="62" y="112" font-size="13" font-weight="800" fill="#C0392B">ぴったり ×</text><text x="208" y="116" font-size="13" font-weight="800" fill="#1F7A45">1マス あける ○</text>';
    else if (i === 2) o += rod(24) + nest(A.item('jeans', 0, true), 30, 22, 110, 72) + nest(A.item('parka', 0, true), 180, 22, 74, 65) + '<rect x="96" y="106" width="128" height="34" rx="12" fill="#F5C21B" stroke="#18213A" stroke-width="2"/><text x="160" y="129" font-size="17" font-weight="900" text-anchor="middle" fill="#18213A">9:00 → 17:00</text>';
    else if (i === 4) o += rod(24) + nest(A.item('jeans', 0, false), 14, 22, 104, 68) + nest(A.item('jeans', 0, true), 202, 22, 104, 68) +
      '<path d="M128 56 H186" stroke="#18213A" stroke-width="4" stroke-linecap="round"/><path d="M176 46 L190 56 L176 66" fill="none" stroke="#18213A" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"/>' +
      '<text x="158" y="40" font-size="12" font-weight="900" text-anchor="middle" fill="#18213A">ダブルタップ</text>' +
      '<rect x="20" y="98" width="58" height="20" rx="6" fill="#fff" stroke="#18213A" stroke-width="1.500"/><text x="49" y="113" font-size="12" font-weight="900" text-anchor="middle" fill="#18213A">おもて</text>' +
      '<rect x="216" y="98" width="40" height="20" rx="6" fill="#7B4BD6"/><text x="236" y="113" font-size="12" font-weight="900" text-anchor="middle" fill="#fff">うら</text>' +
      '<text x="282" y="114" font-size="14" font-weight="900" text-anchor="middle" fill="#1F7A45">+20%</text>' +
      nest(A.item('parka', 0, false), 96, 84, 62, 54) + nest(A.item('parka', 0, true), 150, 84, 62, 54) + '<text x="160" y="146" font-size="11" font-weight="800" text-anchor="middle" fill="#34425E">パーカーも 同じ</text>';
    else if (i === 5) o += '<circle cx="160" cy="26" r="17" fill="#FFD54A" stroke="#F2994A" stroke-width="2.500"/><g stroke="#F2994A" stroke-width="3" stroke-linecap="round"><path d="M132 44 L112 62 M150 50 L144 70 M188 44 L208 62 M170 50 L176 70"/></g>' + rod(52) +
      '<g opacity=".55">' + nest(A.item('teeD', 1, false), 30, 50, 84, 70) + '</g>' + nest(A.item('teeD', 1, true), 206, 50, 84, 70) +
      '<rect x="26" y="124" width="92" height="20" rx="6" fill="#B23A00"/><text x="72" y="139" font-size="12" font-weight="900" text-anchor="middle" fill="#fff">おもて：色あせ…</text>' +
      '<rect x="196" y="124" width="104" height="20" rx="6" fill="#1F7A45"/><text x="248" y="139" font-size="12" font-weight="900" text-anchor="middle" fill="#fff">うら：だいじょうぶ</text>' +
      '<path d="M130 92 H186" stroke="#18213A" stroke-width="4" stroke-linecap="round"/><path d="M176 82 L190 92 L176 102" fill="none" stroke="#18213A" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"/>';
    else o += '<rect width="320" height="150" fill="#9FB4D6"/>' + rod(24) + nest(A.icon('rain'), 20, 34, 70, 70) + nest(A.item('towel', 1), 120, 22, 100, 60) + nest(A.PIN, 132, 10, 14, 23) + nest(A.PIN, 196, 10, 14, 23) + nest(A.icon('wind2'), 236, 40, 64, 64) + '<image href="img/kyuppo.svg" x="20" y="92" width="52" height="52"/><text x="80" y="128" font-size="15" font-weight="900" fill="#18213A">にゃっ！ 雨だよ</text>';
    return o + '</svg>';
  }
  function renderTut() {
    var p = TUT[tutI], d = '';
    for (var i = 0; i < TUT.length; i++) d += '<i' + (i === tutI ? ' class="on"' : '') + '>' + (i + 1) + '</i>';
    $('tut-dots').innerHTML = d; $('tut-pic').innerHTML = tutPic(tutI);
    $('tut-title').textContent = p.t; $('tut-text').textContent = p.x;
    $('tut-next').textContent = tutI === TUT.length - 1 ? (tutAfter ? 'はじめる' : 'わかった') : 'つぎへ';
  }
  function openTutorial(after) { tutI = 0; tutAfter = after || null; $('tut').hidden = false; renderTut(); }
  function closeTutorial(run) {
    $('tut').hidden = true; settings.tutDone = true; saveSettings();
    var f = tutAfter; tutAfter = null; if (run && f) f();
  }
  $('tut-next').addEventListener('click', function () { if (tutI < TUT.length - 1) { tutI++; renderTut(); } else closeTutorial(true); });
  $('tut-skip').addEventListener('click', function () { closeTutorial(true); });
  function withTutorial(f) { if (!settings.tutDone) openTutorial(f); else f(); }

  /* ---------- タイトルの ボタン・キー ---------- */
  $('btn-start').addEventListener('click', function () { withTutorial(function () { show('select'); }); });
  $('btn-daily').addEventListener('click', function () { withTutorial(function () { openForecast(S.dailyDef()); }); });
  $('btn-howto').addEventListener('click', function () { openTutorial(null); });
  ['btn-music', 'snd-music'].forEach(function (id) { $(id).addEventListener('click', function () { toggleSound('music'); }); });
  ['btn-sfx', 'snd-sfx'].forEach(function (id) { $(id).addEventListener('click', function () { toggleSound('sfx'); }); });
  $('btn-snd').addEventListener('click', function () { $('snd-modal').hidden = false; });
  $('snd-close').addEventListener('click', function () { $('snd-modal').hidden = true; });
  /* ボタン全般の「ぽち」（自分の 音が ある ボタンは data-sfx="none"） */
  document.addEventListener('click', function (e) { var b = e.target.closest && e.target.closest('button'); if (b && !b.disabled && b.dataset.sfx !== 'none') sfx('click'); });
  $('btn-sel-back').addEventListener('click', function () { show('title'); });
  $('btn-fc-back').addEventListener('click', function () { show(mode === 'daily' ? 'title' : 'select'); });
  $('btn-go').addEventListener('click', function () { startDay(day, false); });
  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape') { if (!$('tips-modal').hidden) $('tips-modal').hidden = true; else if (!$('snd-modal').hidden) $('snd-modal').hidden = true; else if (!$('tut').hidden) closeTutorial(false); else if (quitOpen) closeQuit(); else if (cur === 'play') openQuit(); return; }
    if ((e.key === ' ' || e.code === 'Space') && cur === 'play' && !quitOpen && $('tut').hidden && $('snd-modal').hidden && sim) {
      e.preventDefault();
      if (sim.phase === 'morning') pressRun(); else toggleSpeed();
    }
  });
  function refit() { if (cur === 'play') { fit(); render(true); } }
  window.addEventListener('resize', refit);
  window.addEventListener('orientationchange', function () { setTimeout(refit, 250); });
  if (window.visualViewport) window.visualViewport.addEventListener('resize', refit);
  /* iPhone の Safari：ピンチ・ダブルタップで 画面が 拡大しないように（ゲーム中だけ） */
  ['gesturestart', 'gesturechange'].forEach(function (ev) { document.addEventListener(ev, function (e) { if (cur === 'play') e.preventDefault(); }, { passive: false }); });

  /* ---------- キット（?tutorial=1） ---------- */
  function tutorialFromKit() {
    if (cur !== 'title' && cur !== 'play') show('title');
    openTutorial(null);
    kyuSay('まずは 遊び方だよ。6つだけ！', { pos: 'top' });
  }
  K.onTutorial = tutorialFromKit;
  if (/[?&]tutorial=1(&|$)/.test(location.search)) {
    addEventListener('load', function () { setTimeout(function () { if (!K.ready && $('tut').hidden) tutorialFromKit(); }, 0); });
  }

  /* ---------- テスト用の入口 ---------- */
  window.__sen = {
    sim: function () { return sim; }, screen: function () { return cur; }, geo: function () { return geo; }, result: function () { return lastResult; },
    startDay: function (n, keep) { startDay(n === 'daily' ? S.dailyDef() : typeof n === 'number' ? S.STAGES[n - 1] : n, keep); },
    forecast: function (n) { openForecast(n === 'daily' ? S.dailyDef() : S.STAGES[n - 1]); },
    speed: function (v) { if (v) speed = v; return speed; },
    lastTip: function () { return lastTip; }, tipsSeen: tipsSeen, openTips: openTips,
    rainAlert: rainAlert, takeAll: takeAll, settings: function () { return settings; },
    fast: function (sec) { sim.run(sec); render(true); },   // 画面を 待たずに ゲームの 時間を 進める
    render: function () { render(true); }, unlocked: unlocked, save: save, slotXY: function (id, row, c) { var p = slotXY(sim.items[id], row, c), r = $('scene').getBoundingClientRect(); return [r.left + p[0], r.top + p[1]]; }
  };

  drawHero();
  show('title');
  requestAnimationFrame(frame);
})();
