# キュッポのせんたく日和

朝の 天気予報を 見て、ベランダの 物干しに 洗濯物を ならべ、夕方 5時までに ぜんぶ 乾かす 配置パズル（キュッポ工房）。
ビルド不要の 静的サイト（HTML/CSS/JS・外部ライブラリなし）。`index.html` を 開くだけで 動きます。

- 仕様：`docs/spec.md`（数字は `js/sim.js` が 正）／入口に 足すもの：`docs/portal-entry.md`
- 中身：`js/sim.js`（画面なしの シミュレーション・node でも 動く）・`js/art.js`（SVG の 絵）・`js/tips.js`（せんたくの ちえ）・`js/sound.js`（音楽と 効果音・WebAudio で 合成）・`js/game.js`（画面・操作・記録）
- 確かめ：`node tests/test_sim.js`・`python3 tests/test_sentaku.py`・`python3 tests/test_sound_flip.py`・`python3 tests/test_chie.py`・`python3 tests/test_kyuppo_kit.py`
- 調整：`node tools/solver.js`（ソルバー・左づめ・でたらめの 成功率）／写真：`python3 tools/shots.py` → `docs/shots/`／音を 聞く：`python3 tools/audio.py` → `docs/audio/`
