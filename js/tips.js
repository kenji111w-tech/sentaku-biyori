/* キュッポのせんたく日和：「せんたくの ちえ」（おうちでも やってみよう）。画面なし・node でも 動く。
   家庭で よく 言われる 知恵の はんいで、言い切りすぎない 言い方（〜すると いいよ）。
   when(day)＝その日に 関係が あるか。day = { types:[しゅるい…], rain:bool, gusts:bool } */
(function (root) {
  'use strict';
  function has(d, list) { return d.types.some(function (t) { return list.indexOf(t) >= 0; }); }
  var TIPS = [
    { id: 'gap',   icon: 'gap',   title: 'こぶし 1つぶん あける', text: '洗濯物の 間を こぶし 1つぶん くらい あけると、風が 通って 乾きやすいよ。', when: function () { return true; } },
    { id: 'jeans', icon: 'jeans', title: 'ジーンズは うらがえして つつの 形', text: 'ジーンズは うらがえして、つつの 形に 広げて ほすと いいよ。ポケットや ぬいめにも 風が あたるからね。', when: function (d) { return has(d, ['jeans']); } },
    { id: 'thick', icon: 'towel', title: 'あつい 物は 外がわ', text: 'あつい 物は 風の 当たる 外がわ、うすい 物は 内がわに ほすと、ぜんぶが 乾きやすいよ。', when: function (d) { return has(d, ['towel', 'parka', 'parkaD', 'jeans']); } },
    { id: 'dark',  icon: 'dark',  title: 'こい色は うらがえす', text: 'こい色の 服は うらがえして ほすか、日かげに ほすと、色あせしにくいよ。', when: function (d) { return has(d, ['teeD', 'parkaD']); } },
    { id: 'rain',  icon: 'rain',  title: '雨の 前に 取りこむ', text: '雨が ふりそうな 日は 早めに 取りこむと いいよ。朝に 天気予報を 見て みよう。', when: function (d) { return d.rain; } },
    { id: 'wind',  icon: 'pin',   title: '風の日は しっかり とめる', text: '風の 強い日は せんたくばさみで しっかり とめると、とばされにくいよ。', when: function (d) { return d.gusts; } },
    { id: 'sock',  icon: 'sock',  title: 'くつしたは ゴムを 上に', text: 'くつしたは ゴムの ほうを 上に して はさむと、ゴムが のびにくいと いわれて いるよ。', when: function (d) { return has(d, ['sock']); } },
    { id: 'hood',  icon: 'parka', title: 'フードは 広げる', text: 'パーカーは フードの ところが 乾きにくい。フードを 広げるか、さかさまに ほすと いいよ。', when: function (d) { return has(d, ['parka', 'parkaD']); } },
    { id: 'shake', icon: 'tee',   title: 'ほす前に ぱんぱん', text: 'ほす前に ぱんぱんと ふって しわを のばすと、きれいに 乾きやすいよ。', when: function () { return true; } }
  ];
  function byId(id) { for (var i = 0; i < TIPS.length; i++) if (TIPS[i].id === id) return TIPS[i]; return null; }
  /* 結果の 画面に 出す 1つを えらぶ（同じ 入力なら 同じ 答え）。
     1) その日に 起きた ことに 合う もの（ぬれた → rain、落ちた → wind、色あせ → dark、生乾き → gap の 順）で まだ 見ていない もの
     2) その日に 関係が あって まだ 見ていない もの（その日らしい ものから：dark → rain → wind → jeans → hood → thick → sock → gap → shake）
     3) ぜんぶ 見ていたら、起きた ことに 合う もの、なければ 関係が ある ものを 遊んだ 回数で 順ぐりに */
  var ORDER = ['dark', 'rain', 'wind', 'jeans', 'hood', 'thick', 'sock', 'gap', 'shake'];
  function pick(day, res, seen, count) {
    seen = seen || []; count = count || 0; res = res || {};
    var ok = ORDER.filter(function (id) { return byId(id).when(day); });
    var hot = [];
    if (res.wet) hot.push('rain');
    if (res.falls) hot.push('wind');
    if (res.faded) hot.push('dark');
    if (res.success === false) hot.push('gap');
    hot = hot.filter(function (id) { return ok.indexOf(id) >= 0; });
    var fresh = function (id) { return seen.indexOf(id) < 0; };
    var a = hot.filter(fresh); if (a.length) return a[0];
    a = ok.filter(fresh); if (a.length) return a[0];
    if (hot.length) return hot[count % hot.length];
    return ok[count % ok.length];
  }
  var API = { TIPS: TIPS, ORDER: ORDER, byId: byId, pick: pick };
  if (typeof module !== 'undefined' && module.exports) module.exports = API;
  root.SentakuTips = API;
})(typeof window !== 'undefined' ? window : globalThis);
