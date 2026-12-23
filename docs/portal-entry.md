# 入口（kenji111w-tech.github.io）に 足すもの

このリポジトリからは 入口を 変えていません。公開するときに 入口リポジトリで 次の 2つを 足してください。

## 1. `catalog.json` の `games` に 1つ 足す（そのあと `python3 tools/build_catalog.py`）

```json
{
  "id": "sentaku-biyori",
  "name": "キュッポのせんたく日和",
  "genres": ["暇つぶし", "パズル"],
  "label": "暇つぶし・物干し 配置パズル",
  "desc": "朝の 天気予報を 見て、ベランダの 物干しに 洗濯物を ならべ、夕方 5時までに ぜんぶ 乾かす 配置パズル。日ざしと かげ、風、にわか雨を 読んで ほそう。3日分の ステージと、日付で 決まる 今日のせんたく。おうちの 洗濯で 役立つ「せんたくの ちえ」も 集まる。",
  "howto": "かごの 洗濯物を ドラッグで ほして スタート。雨の 前は タップで 取りこむ",
  "url": "https://kenji111w-tech.github.io/sentaku-biyori/",
  "image": "img/games/sentaku-biyori.webp"
}
```

- `image`：縦長 2:3 の webp（100KB 以下）。たたき台を `docs/portal-thumb.webp`（480×720・約40KB）に 置いてあります。入口の `img/games/sentaku-biyori.webp` として コピーするか、`tools/make_thumbs.py` で 作り直してください。
- `genres` は 入口の 決まった ジャンルの 中から（ひっぱりキュッポと 同じ「暇つぶし」「パズル」に しています）。

## 2. `kit/kyuppo-brand.js` の `KYUPPO_KEYS` に 1行 足す（記録の ひきつぎ）

```js
    { id: 'sentaku-biyori', name: 'キュッポのせんたく日和', prefix: ['sentaku-biyori.'] },
```

このゲームの `localStorage` の キーは `sentaku-biyori.save`・`sentaku-biyori.settings` の 2つです。
