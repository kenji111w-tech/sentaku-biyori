/* キュッポのせんたく日和：絵（ぜんぶ SVG の オリジナル）。SentakuArt.item(type, n, flipped) → SVG の文字列 */
(function (root) {
  'use strict';
  var INK = '#3a2a1e';
  var COL = {
    sock: [['#F28BA0', '#fff'], ['#5BB7E8', '#fff'], ['#8BCB6B', '#fff']],
    hanky: [['#FFE08A', '#F2994A'], ['#CDE8FF', '#4A90D9'], ['#FFD3DE', '#E0607E']],
    tee: [['#FFFFFF', '#4A90D9'], ['#FFE9A6', '#F2994A'], ['#D8F3DC', '#3E9F65']],
    parka: [['#F2994A', '#FFD9B0'], ['#7C8FE0', '#D5DCFF']],
    jeans: [['#3F6FB5', '#A9C3EA'], ['#2F5590', '#9DB6DC']],
    towel: [['#FFFFFF', '#F28BA0'], ['#FFFFFF', '#5BB7E8']],
    teeD: [['#27408F', '#8FA3DC']],     // こいあお（うらは うすい あお）
    parkaD: [['#2B2B33', '#8A8A96']]    // くろ（うらは はいいろ）
  };
  /* たて・よこ（マスの 大きさを 40 とした 絵の 大きさ） */
  var SIZE = { sock: [40, 50], hanky: [40, 44], tee: [80, 66], parka: [80, 70], jeans: [120, 78], towel: [120, 72], teeD: [80, 66], parkaD: [80, 70] };
  function clip(x) { return '<rect x="' + (x - 3) + '" y="0" width="6" height="11" rx="2" fill="#F5C21B" stroke="' + INK + '" stroke-width="1.4"/>'; }
  function svg(type, n, flipped) {
    var c = COL[type][(n || 0) % COL[type].length], a = c[0], b = c[1], S = SIZE[type], g = '';
    var st = ' stroke="' + INK + '" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"';
    if (type === 'sock') {
      g = '<path d="M13 6 H27 V28 Q27 33 31 36 Q37 41 33 46 Q29 50 21 46 L14 40 Q12 38 13 34Z" fill="' + a + '"' + st + '/>' +
          '<path d="M13 13 H27" stroke="' + b + '" stroke-width="3"/><path d="M13 18 H27" stroke="' + b + '" stroke-width="2" opacity=".8"/>' + clip(20);
    } else if (type === 'hanky') {
      g = '<rect x="5" y="6" width="30" height="34" rx="2" fill="' + a + '"' + st + '/>' +
          '<path d="M5 14 H35 M5 32 H35 M13 6 V40 M27 6 V40" stroke="' + b + '" stroke-width="1.6" opacity=".75"/>' + clip(12) + clip(28);
    } else if (type === 'tee') {
      g = '<path d="M26 6 Q40 16 54 6 L76 16 L69 32 L60 28 V62 H20 V28 L11 32 L4 16Z" fill="' + a + '"' + st + '/>' +
          '<path d="M26 6 Q40 16 54 6" fill="none" stroke="' + b + '" stroke-width="3"/>' +
          '<circle cx="40" cy="38" r="8" fill="' + b + '" opacity=".85"/>' + clip(24) + clip(56);
    } else if (type === 'teeD') {
      var tb = flipped ? b : a;
      g = '<path d="M26 6 Q40 16 54 6 L76 16 L69 32 L60 28 V62 H20 V28 L11 32 L4 16Z" fill="' + tb + '"' + st + '/>' +
          (flipped ? '<path d="M26 6 Q40 16 54 6" fill="none" stroke="#fff" stroke-width="2"/><path d="M22 30 V60 M58 30 V60 M22 58 H58" stroke="' + INK + '" stroke-width="1.3" stroke-dasharray="3 3" opacity=".65"/><rect x="35" y="14" width="10" height="7" rx="1.500" fill="#fff" stroke="' + INK + '" stroke-width="1.200"/>'
                   : '<path d="M26 6 Q40 16 54 6" fill="none" stroke="#fff" stroke-width="3"/><path d="M40 30 L43 37 L50 38 L45 43 L46 50 L40 46.500 L34 50 L35 43 L30 38 L37 37Z" fill="#FFD54A"/>') +
          clip(24) + clip(56);
    } else if (type === 'parka' || type === 'parkaD') {
      var body = flipped ? b : a, deco = flipped ? a : b;
      g = '<path d="M28 8 Q40 0 52 8 L76 20 L71 50 L61 48 V66 H19 V48 L9 50 L4 20Z" fill="' + body + '"' + st + '/>' +
          '<path d="M28 8 Q40 24 52 8" fill="' + deco + '"' + st + '/>' +
          (flipped ? '<path d="M24 30 H56 M24 40 H56" stroke="' + INK + '" stroke-width="1.4" stroke-dasharray="3 3" opacity=".6"/><rect x="34" y="12" width="12" height="7" rx="1.5" fill="#fff" stroke="' + INK + '" stroke-width="1.2"/>'
                   : '<path d="M27 46 H53 V58 H27Z" fill="' + deco + '"' + st + '/><path d="M37 22 V32 M43 22 V32" stroke="' + INK + '" stroke-width="1.6"/>') +
          clip(24) + clip(56);
    } else if (type === 'jeans') {
      var jb = flipped ? b : a;
      g = '<path d="M8 6 H112 L116 74 H68 L60 34 L52 74 H4Z" fill="' + jb + '"' + st + '/>' +
          '<path d="M8 15 H112" stroke="' + INK + '" stroke-width="1.6"/>' +
          (flipped ? '<path d="M18 16 Q16 36 30 36 Q40 36 38 16Z M82 16 Q80 36 92 36 Q104 36 102 16Z" fill="#fff" stroke="' + INK + '" stroke-width="1.4"/><path d="M60 15 V34" stroke="' + INK + '" stroke-width="1.4" stroke-dasharray="3 3"/>'
                   : '<path d="M16 15 Q18 28 34 26 M104 15 Q102 28 86 26" fill="none" stroke="#F5C21B" stroke-width="1.8"/><path d="M60 15 V34" stroke="#F5C21B" stroke-width="1.6" stroke-dasharray="4 3"/><circle cx="60" cy="10.500" r="2.2" fill="#F5C21B"/>') +
          clip(22) + clip(98);
    } else {
      g = '<rect x="5" y="5" width="110" height="63" rx="3" fill="' + a + '"' + st + '/>' +
          '<path d="M5 20 H115 M5 53 H115" stroke="' + b + '" stroke-width="7" opacity=".85"/><path d="M5 36.500 H115" stroke="' + b + '" stroke-width="2.500" opacity=".6"/>' +
          clip(20) + clip(60) + clip(100);
    }
    return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ' + S[0] + ' ' + S[1] + '" aria-hidden="true">' + g + '</svg>';
  }
  var PIN = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 26" aria-hidden="true"><path d="M3 2 L8 14 L13 2" fill="none" stroke="' + INK + '" stroke-width="2"/><rect x="2" y="9" width="12" height="15" rx="3" fill="#E0607E" stroke="' + INK + '" stroke-width="1.8"/><path d="M5 14 H11" stroke="#fff" stroke-width="1.6"/></svg>';
  function icon(kind) {
    var o = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 40 40" aria-hidden="true">';
    if (kind === 'sun') o += '<g stroke="#F2994A" stroke-width="3" stroke-linecap="round"><path d="M20 3 V8 M20 32 V37 M3 20 H8 M32 20 H37 M8 8 L11.500 11.500 M28.500 28.500 L32 32 M32 8 L28.500 11.500 M8 32 L11.500 28.500"/></g><circle cx="20" cy="20" r="9" fill="#FFD54A" stroke="#F2994A" stroke-width="2.500"/>';
    else if (kind === 'rain') o += '<path d="M11 24 Q4 24 5 17 Q6 11 13 12 Q16 5 24 7 Q31 9 30 15 Q37 15 36 21 Q35 24 30 24Z" fill="#B9C4D6" stroke="#4A5672" stroke-width="2.200"/><path d="M13 28 L11 34 M21 28 L19 34 M29 28 L27 34" stroke="#4A90D9" stroke-width="3" stroke-linecap="round"/>';
    else if (kind === 'wind') o += '<g fill="none" stroke="#4A90D9" stroke-width="3" stroke-linecap="round"><path d="M4 14 H24 Q30 14 30 9.500 Q30 6 26 6"/><path d="M4 22 H31 Q36 22 36 26.500 Q36 30 32 30"/><path d="M4 30 H18"/></g>';
    else if (kind === 'wind2') o += '<g fill="none" stroke="#2F6FC0" stroke-width="3.600" stroke-linecap="round"><path d="M3 12 H24 Q31 12 31 7.500 Q31 4 27 4"/><path d="M3 20 H31 Q37 20 37 25 Q37 28.500 33 28.500"/><path d="M3 28 H20 Q25 28 25 32 Q25 35 22 35"/></g>';
    else if (kind === 'shade') o += '<rect x="5" y="8" width="14" height="28" fill="#4A5672"/><path d="M19 36 L36 36 L19 14Z" fill="#4A5672" opacity=".45"/><path d="M8 13 H11 M13 13 H16 M8 19 H11 M13 19 H16 M8 25 H11 M13 25 H16" stroke="#FFE08A" stroke-width="2"/>';
    return o + '</svg>';
  }
  root.SentakuArt = { item: svg, SIZE: SIZE, PIN: PIN, icon: icon };
})(typeof window !== 'undefined' ? window : globalThis);
