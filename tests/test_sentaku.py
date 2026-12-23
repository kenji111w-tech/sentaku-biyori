#!/usr/bin/env python3
"""キュッポのせんたく日和 の確かめ（Playwright・chromium）。docs/spec.md の 完了チェックリストの 順。
使い方: python3 tests/test_sentaku.py   （サーバーは自分で立てる。キットは手元の kenji111w-tech.github.io/kit を使う）
写真: shots/*.png（360x780 と 1280x800）"""
import functools, http.server, json, os, pathlib, socketserver, subprocess, sys, threading, time
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import kyuppo_kit_pw as KIT
from playwright.sync_api import sync_playwright

REPO = pathlib.Path(__file__).resolve().parent.parent
SHOTS = REPO / 'shots'
SHOTS.mkdir(exist_ok=True)
TODAY = '2026-12-23'   # テストの 中の「今日」（時計を 固定）
PLANS = json.loads(subprocess.check_output(['node', str(REPO / 'tools' / 'plan.js'), TODAY], text=True))

fails = []
def ok(cond, msg, info=''):
    print(('  OK  ' if cond else '  NG  ') + msg + (('  … ' + str(info)) if info != '' and not cond else ''), flush=True)
    if not cond: fails.append(msg)

class Q(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
    def end_headers(self):
        self.send_header('Cache-Control', 'no-store'); super().end_headers()
srv = socketserver.ThreadingTCPServer(('127.0.0.1', 0), functools.partial(Q, directory=str(REPO)))
srv.daemon_threads = True
threading.Thread(target=srv.serve_forever, daemon=True).start()
BASE = 'http://127.0.0.1:%d/index.html' % srv.server_address[1]

SEEN = "try{ if(!sessionStorage.getItem('__seed')){ localStorage.setItem('sentaku-biyori.settings', JSON.stringify({music:false,sfx:false,tutDone:true})); sessionStorage.setItem('__seed','1'); } }catch(e){}"
# 日付だけ 固定（時計は ふつうに 進む）
FIXDATE = "(()=>{const R=Date, t0=new R('%sT10:00:00+09:00').getTime()-R.now(); class D extends R{constructor(...a){ if(a.length) super(...a); else super(R.now()+t0);} static now(){return R.now()+t0;}} window.Date=D;})()" % TODAY

def open_page(b, kit='local', query='', w=360, h=780, seen=True, mobile=True):
    ctx = b.new_context(viewport={'width': w, 'height': h}, has_touch=mobile, is_mobile=mobile, locale='ja-JP', timezone_id='Asia/Tokyo')
    if kit == 'off': ctx.route(KIT.PATTERN, lambda r: r.abort())
    else: ctx.route(KIT.PATTERN, KIT._sync_handler)
    ctx.add_init_script(FIXDATE)
    if seen: ctx.add_init_script(SEEN)
    pg = ctx.new_page()
    errs = []
    pg.on('pageerror', lambda e: errs.append(str(e)))
    def con(m):
        if m.type != 'error': return
        url = (m.location or {}).get('url', '')
        if kit == 'off' and url.startswith(KIT.PREFIX): return
        errs.append(m.text)
    pg.on('console', con)
    pg.goto(BASE + query, wait_until='load')
    pg.wait_for_timeout(500)
    return ctx, pg, errs

def screen(pg): return pg.evaluate('__sen.screen()')
def simv(pg, expr): return pg.evaluate('(()=>{const s=__sen.sim();return ' + expr + '})()')
def item(pg, i): return pg.evaluate('(i)=>{const q=__sen.sim().items[i];return {state:q.state,row:q.row,c:q.c,dry:q.dry,flipped:q.flipped,pinned:q.pinned}}', i)
def center(pg, i):
    bb = pg.locator('.item[data-id="%d"]' % i).bounding_box()
    return bb['x'] + bb['width'] / 2, bb['y'] + bb['height'] * 0.3
def drag_to(pg, i, row, c):
    """洗濯物 i を、段 row の c マス目へ ドラッグ（マウス）"""
    bb = pg.locator('.item[data-id="%d"]' % i).bounding_box()
    gx, gy = bb['x'] + bb['width'] * 0.5, bb['y'] + bb['height'] * 0.3
    tx, ty = pg.evaluate('([i,r,c])=>__sen.slotXY(i,r,c)', [i, row, c])
    w, hgt = pg.evaluate('(i)=>{const s=__sen.sim().items[i],g=__sen.geo();return [s.w*g.u, SentakuArt.SIZE[s.type][1]/40*g.u]}', i)
    pg.mouse.move(gx, gy); pg.mouse.down(); pg.mouse.move(gx + 12, gy - 12, steps=2)
    pg.mouse.move(tx + w * 0.5, ty + hgt * 0.3, steps=6); pg.mouse.up()
    pg.wait_for_timeout(60)
def drag_to_basket(pg, i):
    gx, gy = center(pg, i); bb = pg.locator('#basket').bounding_box()
    pg.mouse.move(gx, gy); pg.mouse.down(); pg.mouse.move(gx + 12, gy + 12, steps=2)
    pg.mouse.move(bb['x'] + bb['width'] / 2, bb['y'] + bb['height'] / 2, steps=6); pg.mouse.up(); pg.wait_for_timeout(60)
def tap(pg, i, wait=420):
    x, y = center(pg, i); pg.mouse.click(x, y); pg.wait_for_timeout(wait)
def apply(pg, plan, key='A', only_wet=False):
    pg.evaluate('''([p,key,only])=>{const s=__sen.sim(); p[key].forEach((a,i)=>{ if(a && !(only && s.items[i].dry>=100)) s.place(i,a.row,a.c); });
      if(key==='A'){ (p.flips||[]).forEach((f,i)=>{ if(f && !s.items[i].flipped) s.flip(i); }); (p.pins||[]).forEach(i=>s.pin(i,true)); } __sen.render(); }''', [plan, key, only_wet])
# スタートして 17時まで（落ちた 物は 1.5秒後に ひろう＝ソルバーの ボットと 同じ）
BOT = "(()=>{const s=__sen.sim(); s.start(); const at={}; while(s.phase==='run'){ s.items.forEach((q,i)=>{ if(q.state==='fallen'){ if(at[i]===undefined) at[i]=s.t; else if(s.t>=at[i]+1.5){ s.rehang(i); delete at[i]; } } }); s.step(); } __sen.render(); })()"
def shot(pg, name): pg.screenshot(path=str(SHOTS / name))

with sync_playwright() as p:
    b = p.chromium.launch()

    print('[タイトル・遊び方・日えらび]')
    ctx, pg, errs = open_page(b, seen=False)
    ok(screen(pg) == 'title' and pg.is_visible('#btn-start') and pg.is_visible('#btn-daily') and pg.is_visible('#btn-howto'), 'タイトル：はじめる／今日のせんたく／遊び方')
    ok(pg.locator('#other-games-slot .kyb-bar').count() == 1, 'タイトルの 上の 空き場所に 帯')
    ok(pg.evaluate("document.querySelector('meta[name=kyuppo-game]').content") == 'sentaku-biyori', 'ゲーム id＝sentaku-biyori')
    pg.click('#btn-start'); pg.wait_for_timeout(200)
    ok(pg.is_visible('#tut') and screen(pg) == 'title', 'はじめて：はじめる → まず 遊び方')
    n = 0
    while pg.is_visible('#tut') and n < 6: pg.click('#tut-next'); pg.wait_for_timeout(120); n += 1
    ok(n == 5 and screen(pg) == 'select', '遊び方は 5まい → 日えらびへ', n)
    cards = pg.locator('.day-card')
    ok(cards.count() == 3 and not cards.nth(0).is_disabled() and cards.nth(1).is_disabled() and cards.nth(2).is_disabled(), '日えらび：3日。さいしょは 1日目だけ あそべる')
    ok('晴れの日' in cards.nth(0).inner_text() and '8枚' in cards.nth(0).inner_text() and '風の強い日' in cards.nth(1).inner_text() and 'にわか雨の日' in cards.nth(2).inner_text(), '1.晴れの日 8枚／2.風の強い日／3.にわか雨の日', cards.nth(0).inner_text())
    cards.nth(0).click(); pg.wait_for_timeout(200)
    ok(screen(pg) == 'forecast' and '晴れの日' in pg.inner_text('#fc-name') and pg.locator('#fc-items svg').count() == 8, '天気予報：天気の 名前と 今日の 洗濯物 8枚')
    ok(pg.locator('#fc-shades .bar8').count() == 3 and pg.locator('#fc-shades .bar8').nth(0).locator('i.sh').count() == 2 and pg.locator('#fc-shades .bar8').nth(1).locator('i.sh').count() == 0, '天気予報：かげの 絵（あさ 左2マス・ひる なし）')
    shot(pg, 'forecast1.png')
    pg.click('#btn-go'); pg.wait_for_timeout(300)

    print('[朝の ベランダ]')
    ok(screen(pg) == 'play' and pg.inner_text('#clock') == '9:00', '朝の 画面：時計は 9:00')
    pg.wait_for_timeout(1500)
    ok(pg.inner_text('#clock') == '9:00' and simv(pg, 's.t') == 0 and simv(pg, 's.phase') == 'morning', '1.5秒 待っても 9:00 の まま（止まっている）')
    ok(pg.locator('#basket .item').count() == 8 and pg.locator('#items .item').count() == 0, 'かごに 8枚')
    ok(pg.is_hidden('#pintray'), '晴れの日は せんたくばさみ なし')
    # 1日目：0 バスタオル 1 ジーンズ 2,3 Tシャツ 4 パーカー 5,6 くつした 7 ハンカチ
    drag_to(pg, 5, 'in', 4)
    it = item(pg, 5); ok(it['state'] == 'hung' and it['row'] == 'in' and it['c'] == 4, 'ドラッグで くつしたを うちの さお 5マス目へ', it)
    ok(pg.locator('#items .item[data-id="5"]').count() == 1, '干した 物は 物干しの 中に 出る')
    drag_to(pg, 1, 'pin', 2)
    ok(item(pg, 1)['state'] == 'basket', 'ジーンズは ピンチハンガーに 置けない（かごに もどる）', item(pg, 1))
    drag_to(pg, 2, 'pin', 0)
    ok(item(pg, 2)['state'] == 'basket', 'Tシャツも ピンチハンガーに 置けない')
    drag_to(pg, 7, 'pin', 3)
    it = item(pg, 7); ok(it['state'] == 'hung' and it['row'] == 'pin' and it['c'] == 3, 'ハンカチは ピンチハンガーに 置ける', it)
    drag_to(pg, 1, 'out', 0)
    it = item(pg, 1); ok(it['state'] == 'hung' and it['row'] == 'out' and it['c'] == 0, 'ジーンズ（3マス）を そとの さおへ', it)
    drag_to(pg, 0, 'out', 2)
    ok(item(pg, 0)['state'] == 'basket', 'ふさがっている マスには 置けない（バスタオル → ジーンズの 上）', item(pg, 0))
    drag_to(pg, 0, 'out', 5)
    it = item(pg, 0); ok(it['state'] == 'hung' and it['c'] == 5, 'バスタオルを そとの さお 6〜8マス目へ', it)
    drag_to(pg, 2, 'out', 3)
    it = item(pg, 2); ok(it['state'] == 'hung' and it['c'] == 3, 'Tシャツ（2マス）は ちょうど 2マス 空いた 所に 入る', it)
    drag_to(pg, 3, 'out', 3)
    ok(item(pg, 3)['state'] == 'basket' and pg.evaluate("(()=>{const s=__sen.sim();return s.firstFree(3,['out'])})()") is None, 'そとの さおが うまると もう 置けない')
    ok(pg.locator('.item[data-id="2"].slow').count() == 1, 'くっついている 物に「ぴったり」の しるし')
    drag_to(pg, 2, 'in', 0)
    it = item(pg, 2); ok(it['row'] == 'in' and it['c'] == 0, '干した 物を ドラッグで 動かせる', it)
    drag_to_basket(pg, 2)
    ok(item(pg, 2)['state'] == 'basket', 'かごへ ドラッグで もどせる')
    tap(pg, 2); ok(item(pg, 2)['state'] == 'hung' and item(pg, 2)['row'] == 'in', 'かごの 物を タップ → 前の 場所に 干す', item(pg, 2))
    x, y = center(pg, 1); pg.mouse.dblclick(x, y); pg.wait_for_timeout(450)
    ok(item(pg, 1)['flipped'] and item(pg, 1)['state'] == 'hung', 'ダブルクリックで ジーンズを 裏返す（取りこまれない）', item(pg, 1))
    x, y = center(pg, 0); pg.mouse.dblclick(x, y); pg.wait_for_timeout(450)
    ok(not item(pg, 0)['flipped'], 'バスタオルは 裏返せない')
    pg.evaluate("__sen.sim().rehang(0)")
    ok(simv(pg, 's.takeIns') == 0, '朝の 出し入れは 取りこみに 数えない')
    shot(pg, 'morning.png')
    # 画面に はみ出さない
    lay = pg.evaluate('''() => { const g=__sen.geo(), sc=document.getElementById('scene').getBoundingClientRect(), out=[];
      ['out','in'].forEach(r=>{ for(let c=0;c<8;c++){ const p=__sen.slotXY(0,r,c); out.push([p[0], p[0]+g.u, p[1]]); } });
      for(let c=0;c<6;c++){ const p=__sen.slotXY(0,'pin',c); out.push([p[0], p[0]+g.u, p[1]+g.u*1.25]); }
      const btn=document.getElementById('btn-run').getBoundingClientRect(), bk=document.getElementById('basket').getBoundingClientRect();
      return {cells:out, sc:[sc.left,sc.right,sc.top,sc.bottom], w:innerWidth, h:innerHeight, sw:document.documentElement.scrollWidth, btnB:btn.bottom, bkR:bk.right, u:g.u}; }''')
    ok(all(c[0] >= lay['sc'][0] - 0.5 and c[1] <= lay['sc'][1] + 0.5 and c[0] >= 0 and c[1] <= lay['w'] for c in lay['cells']) and len(lay['cells']) == 22, '360px：さお 8マス×2＋ピンチ 6か所が ぜんぶ 画面の 中', lay['cells'][:3])
    ok(lay['sw'] <= lay['w'] and lay['btnB'] <= lay['h'] and lay['sc'][2] >= 0, '360x780：横スクロールなし・スタートボタンまで 1画面', lay)
    ok(lay['u'] >= 38, '360px でも 1マス 38px 以上（さわれる 大きさ）', lay['u'])

    print('[スタート・早送り]')
    pg.evaluate("__sen.sim().takeIn(6)")
    pg.click('#btn-run'); pg.wait_for_timeout(200)
    ok(simv(pg, 's.phase') == 'morning' and pg.is_visible('#kyu-bubble'), 'かごに 残っていると 1回目は 知らせるだけ')
    pg.evaluate("__sen.sim().rehang(6)"); 
    pg.click('#btn-run'); pg.wait_for_timeout(100)
    pg.click('#btn-run') if simv(pg, 's.phase') == 'morning' else None
    t0 = time.time(); a0 = simv(pg, 's.t')
    ok(simv(pg, 's.phase') == 'run', 'スタートで 動きだす')
    pg.wait_for_timeout(5000)
    a1 = simv(pg, 's.t'); dt = time.time() - t0
    ok(abs((a1 - a0) - dt) < 0.5, 'ふつうの 速さ：実時間 1秒＝ゲーム 1秒（60秒で 9〜17時）', (a1 - a0, dt))
    ok(pg.inner_text('#clock') != '9:00' and pg.is_disabled('#btn-run'), '時計が 進む・スタートは 押せなくなる', pg.inner_text('#clock'))
    pg.click('#btn-speed'); t0 = time.time(); a0 = simv(pg, 's.t'); pg.wait_for_timeout(4000)
    a1 = simv(pg, 's.t'); dt = time.time() - t0
    ok(abs((a1 - a0) - dt * 2) < 0.7 and pg.get_attribute('#btn-speed', 'aria-pressed') == 'true', '2倍速：実時間 1秒＝ゲーム 2秒（30秒で 1日）', (a1 - a0, dt))
    wl = pg.evaluate("parseFloat(document.getElementById('shade-l').style.width)")
    pg.evaluate("__sen.fast(41 - __sen.sim().t)"); pg.wait_for_timeout(100)
    shot(pg, 'play.png')
    pg.evaluate("__sen.fast(16)"); pg.wait_for_timeout(100)
    wr = pg.evaluate("parseFloat(document.getElementById('shade-r').style.width)"); wl2 = pg.evaluate("parseFloat(document.getElementById('shade-l').style.width)")
    ok(wl2 == 0 and wr > 20, '画面の かげ：朝の 左の かげは 消え、夕方は 右から のびる', (wl, wl2, wr))
    pg.evaluate("__sen.fast(60)"); pg.wait_for_selector('#scr-result:not([hidden])', timeout=5000)
    ok(pg.evaluate("__sen.sim().phase") == 'end' and screen(pg) == 'result', '17時で 結果画面へ')
    ctx.close()

    print('[1日の 長さ（2倍速で 30秒・スペースキー）]')
    ctx, pg, errs2 = open_page(b, w=1280, h=800, mobile=False)
    pg.evaluate("__sen.startDay(1)"); apply(pg, PLANS['1'])
    ok(pg.inner_text('#clock') == '9:00', 'PC：朝は 9:00')
    lay = pg.evaluate('''() => { const r=document.getElementById('scene').getBoundingClientRect(), b=document.getElementById('btn-run').getBoundingClientRect(), g=__sen.geo();
      return {l:r.left, r:r.right, w:innerWidth, h:innerHeight, btnB:b.bottom, sw:document.documentElement.scrollWidth, sh:document.documentElement.scrollHeight, u:g.u, mid:(r.left+r.right)/2}; }''')
    ok(lay['l'] >= 0 and lay['r'] <= lay['w'] and lay['btnB'] <= lay['h'] and lay['sw'] <= lay['w'] and abs(lay['mid'] - lay['w'] / 2) < 2 and lay['u'] >= 40, '1280x800：まん中に 1画面で おさまる（くずれない）', lay)
    shot(pg, 'morning_pc.png')
    pg.keyboard.press('Space'); pg.wait_for_timeout(50)
    t0 = time.time()
    ok(simv(pg, 's.phase') == 'run', 'スペースキーで スタート')
    pg.keyboard.press('Space'); pg.wait_for_timeout(50)
    ok(pg.evaluate('__sen.speed()') == 2, 'もう一度 スペースキーで 2倍速')
    pg.wait_for_function("__sen.sim().phase === 'end'", timeout=45000)
    dt = time.time() - t0
    ok(29 <= dt <= 31.5, '2倍速：9:00〜17:00 が 30秒（%.1f秒）' % dt)
    ok(pg.inner_text('#clock') == '17:00', 'おわりの 時計は 17:00')
    pg.wait_for_selector('#scr-result:not([hidden])', timeout=5000)
    ok('せいこう' in pg.inner_text('#res-reason') and pg.locator('#res-stars i.on').count() == 3, 'お手本の ならべ方 → 17時に ぜんぶ 100% で 成功画面・★3', pg.inner_text('#res-reason'))
    ok(pg.locator('.res-item').count() == 8 and pg.locator('.res-item.ng').count() == 0 and '100%' in pg.locator('.res-item').nth(0).inner_text(), '結果：乾きの 一覧（8枚 ぜんぶ 100%）')
    sc = int(pg.inner_text('#res-num').replace('点', '').strip())
    ok(sc == pg.evaluate('__sen.result().score') and sc > 800, '結果：スコア（乾いた枚数×100＋ボーナス）', sc)
    shot(pg, 'result_pc.png')
    ok(pg.is_visible('#btn-next'), '成功 → 「つぎの日へ」')
    rec = pg.evaluate("JSON.parse(localStorage.getItem('sentaku-biyori.save'))")
    ok(rec['stages']['1']['stars'] == 3 and rec['stages']['1']['score'] == sc, '記録：sentaku-biyori.save に ★と 点', rec)
    pg.click('#btn-next'); pg.wait_for_timeout(200)
    ok(screen(pg) == 'forecast' and '風の強い日' in pg.inner_text('#fc-name'), 'つぎの日へ → 2日目の 天気予報')
    shot(pg, 'forecast_pc.png')
    pg.click('#btn-fc-back'); pg.wait_for_timeout(200)
    ok(not pg.locator('.day-card').nth(1).is_disabled() and pg.locator('.day-card').nth(2).is_disabled() and pg.locator('.day-card').nth(0).locator('.st i.on').count() == 3, '日えらび：2日目が あそべる・1日目に ★3')
    ok(not errs2, 'PC エラー 0', errs2)
    ctx.close()

    print('[乾き方（画面の 中の シミュレーション）]')
    ctx, pg, errs3 = open_page(b)
    pg.evaluate("__sen.startDay(1)")
    drag_to(pg, 5, 'in', 4); drag_to(pg, 6, 'in', 0); drag_to(pg, 2, 'in', 6)
    pg.evaluate("(()=>{const s=__sen.sim(); s.start(); __sen.fast(1);})()")
    ok(abs(item(pg, 5)['dry'] - 4.5) < 1e-6, '日なたの くつした：1秒で 4.5%', item(pg, 5)['dry'])
    ok(abs(item(pg, 6)['dry'] - 1.5) < 1e-6, 'かげの くつした（朝の 左はし）：1秒で 1.5%（おそい）', item(pg, 6)['dry'])
    ok(pg.inner_text('.item[data-id="5"] .pct') == '4%', '乾きを % で 表示', pg.inner_text('.item[data-id="5"] .pct'))
    pg.evaluate("__sen.speed(1)")
    d0 = item(pg, 2)['dry']; tap(pg, 2, 100)
    ok(item(pg, 2)['state'] == 'basket', 'かわかし中：タップで 取りこむ')
    d1 = item(pg, 2)['dry']; pg.evaluate("__sen.fast(5)")
    ok(item(pg, 2)['dry'] == d1 and d1 >= d0, '取りこんだ 物は 乾きが 変わらない', (d0, d1, item(pg, 2)['dry']))
    tap(pg, 2, 100)
    ok(item(pg, 2)['state'] == 'hung' and item(pg, 2)['c'] == 6, 'かごを タップ → 前の 場所に 干し直す')
    pg.evaluate("__sen.fast(2)"); ok(item(pg, 2)['dry'] > d1, '干し直すと また 乾く')
    pg.evaluate("__sen.fast(60)"); pg.wait_for_selector('#scr-result:not([hidden])', timeout=5000)
    ok('生乾き' in pg.inner_text('#res-reason') and pg.locator('.res-item.ng').count() >= 1 and pg.is_hidden('#btn-next'), '1つでも 100% 未満 → 失敗画面「生乾き…」', pg.inner_text('#res-reason'))
    shot(pg, 'result_fail.png')
    pg.click('#btn-retry'); pg.wait_for_timeout(300)
    ok(screen(pg) == 'play' and pg.inner_text('#clock') == '9:00' and item(pg, 5)['state'] == 'hung' and item(pg, 5)['c'] == 4 and item(pg, 5)['dry'] == 0, 'もう一回：朝 9:00 から（前の ならべ方の まま・乾きは 0%）', item(pg, 5))
    pg.click('#btn-quit'); pg.wait_for_timeout(150)
    ok(pg.is_visible('#quit-modal'), '✕ やめる → たしかめ')
    pg.click('#quit-yes'); pg.wait_for_timeout(200)
    ok(screen(pg) == 'select', 'はい → 日えらびへ')

    print('[2日目：つよい風・せんたくばさみ]')
    pg.evaluate("__sen.startDay(2)"); pg.wait_for_timeout(200)
    ok(pg.is_visible('#pintray') and pg.inner_text('#pin-n') == '×2', '風の強い日：せんたくばさみ 2こ')
    apply(pg, PLANS['2']); pg.evaluate("(()=>{const s=__sen.sim(); s.items.forEach((q,i)=>{ if(q.pinned) s.pin(i,false); }); __sen.render();})()")
    big = PLANS['2']['pins'][0]
    pg.click('#pintray'); pg.wait_for_timeout(100)
    ok(pg.get_attribute('#pintray', 'aria-pressed') == 'true', 'せんたくばさみを タップ → とめる モード')
    tap(pg, big, 150)
    ok(item(pg, big)['pinned'] and item(pg, big)['state'] == 'hung' and pg.inner_text('#pin-n') == '×1', '大きい物を タップで とめる（のこり 1こ）', item(pg, big))
    tap(pg, 0, 150); ok(not item(pg, 0)['pinned'], '小物は とめられない')
    if pg.get_attribute('#pintray', 'aria-pressed') == 'true': pg.click('#pintray')
    big2 = PLANS['2']['pins'][1]
    bb = pg.locator('#pintray').bounding_box(); x, y = center(pg, big2)
    pg.mouse.move(bb['x'] + 30, bb['y'] + 30); pg.mouse.down(); pg.mouse.move(bb['x'] + 10, bb['y'] - 10, steps=2); pg.mouse.move(x, y, steps=6); pg.mouse.up(); pg.wait_for_timeout(100)
    ok(item(pg, big2)['pinned'] and pg.inner_text('#pin-n') == '×0', 'せんたくばさみを ドラッグして とめる（のこり 0こ）', item(pg, big2))
    ok(pg.locator('.item.pinned').count() == 2, 'とめた 物に せんたくばさみの 絵')
    shot(pg, 'morning2.png')
    pg.evaluate(BOT); pg.wait_for_selector('#scr-result:not([hidden])', timeout=5000)
    ok('せいこう' in pg.inner_text('#res-reason') and pg.locator('#res-stars i.on').count() == 3, '2日目：お手本（大きい物を とめる・落ちたら すぐ ひろう）で 成功 ★3', pg.inner_text('#res-grade'))
    # とめないと 落ちる → ひろう
    pg.evaluate("__sen.startDay(2)"); apply(pg, PLANS['2']); pg.evaluate("(()=>{const s=__sen.sim(); s.items.forEach((q,i)=>{ if(q.pinned) s.pin(i,false); }); s.start(); __sen.speed(1); let n=0; while(!s.falls && s.phase==='run' && n++<1200) s.step(); __sen.render();})()")
    f = pg.evaluate("__sen.sim().items.findIndex(q=>q.state==='fallen')")
    ok(f >= 0 and pg.locator('.item.fallen').count() >= 1 and '落ちた' in pg.inner_text('#notice'), 'とめないと つよい風で 落ちる（お知らせが 出る）', pg.inner_text('#notice'))
    shot(pg, 'fallen.png')
    if f >= 0:
        tap(pg, f, 450); ok(item(pg, f)['state'] == 'hung', '落ちた 物を タップで ひろって 干し直す', item(pg, f))
    pg.evaluate("__sen.fast(60)"); pg.wait_for_selector('#scr-result:not([hidden])', timeout=5000)

    print('[3日目：にわか雨]')
    pg.evaluate("__sen.forecast(3)"); pg.wait_for_timeout(200)
    ok(pg.locator('#fc-rows .seg').count() == 1 and '13時' in pg.inner_text('#fc-sub'), '天気予報：雨の 時刻（13時から）を 絵で')
    shot(pg, 'forecast.png')
    pg.click('#btn-go'); pg.wait_for_timeout(200)
    apply(pg, PLANS['3']); pg.evaluate("(()=>{__sen.speed(1); __sen.sim().start(); __sen.fast(20);})()"); pg.wait_for_timeout(120)
    ok('雨まで あと 10秒' in pg.inner_text('#notice').replace('\\n', ''), '「雨まで あと ○秒」（13時の 10秒前）', pg.inner_text('#notice'))
    pg.evaluate("__sen.speed(2)"); pg.wait_for_timeout(100)
    ok('あと 5秒' in pg.inner_text('#notice') or 'あと 4秒' in pg.inner_text('#notice'), '2倍速では 秒数も 半分', pg.inner_text('#notice'))
    pg.evaluate("__sen.speed(1)")
    pg.evaluate("__sen.fast(25.2 - __sen.sim().t)"); pg.wait_for_timeout(150)
    ok(pg.is_visible('#kyu-bubble') and 'にゃっ' in pg.inner_text('#kyu-bubble'), '雨の 前に キュッポが「にゃっ」と 知らせる', pg.inner_text('#kyu-bubble'))
    # ぜんぶ タップで 取りこむ（1枚だけ わざと 出しっぱなし）
    n = pg.evaluate("__sen.sim().items.length")
    hung = [i for i in range(n) if item(pg, i)['state'] == 'hung']
    left = hung[-1]; before = {i: item(pg, i)['dry'] for i in hung}
    for i in hung[:-1]:
        x, y = center(pg, i); pg.touchscreen.tap(x, y)
    pg.wait_for_timeout(450)
    ok(all(item(pg, i)['state'] == 'basket' for i in hung[:-1]), '雨の 前に タップ（指）で 取りこむ（%d枚）' % (len(hung) - 1))
    took = {i: item(pg, i)['dry'] for i in hung[:-1]}
    pg.evaluate("__sen.fast(31 - __sen.sim().t)"); pg.wait_for_timeout(150)
    ok(pg.evaluate("document.getElementById('scene').classList.contains('raining')") and '雨' in pg.inner_text('#notice'), '13時：雨が ふる（画面も 雨）', pg.inner_text('#notice'))
    shot(pg, 'rain.png')
    ok(item(pg, left)['dry'] == 0 and before[left] > 20, '雨に 当たった 物は 0 に もどる（まえは {:.0f}）'.format(before[left]), item(pg, left))
    ok(all(abs(item(pg, i)['dry'] - took[i]) < 1e-9 for i in took), '取りこんだ 物は 雨でも 乾きが 変わらない')
    pg.evaluate("__sen.sim().takeIn(%d)" % left)
    pg.evaluate("__sen.fast(36.5 - __sen.sim().t)"); pg.wait_for_timeout(150)
    ok('干し直そう' in pg.inner_text('#notice') and not pg.evaluate("document.getElementById('scene').classList.contains('raining')"), '雨が やむ（14時まえ）→「干し直そう」', pg.inner_text('#notice'))
    wet = [i for i in range(n) if item(pg, i)['dry'] < 100]
    tap(pg, wet[0], 420); ok(item(pg, wet[0])['state'] == 'hung', 'かごを タップで 干し直す')
    pg.evaluate("__sen.fast(60)"); pg.wait_for_selector('#scr-result:not([hidden])', timeout=5000)
    ok('生乾き' in pg.inner_text('#res-reason'), '出しっぱなしで ぬらすと 失敗')
    # お手本どおり（取りこむ → 干し直す）で 成功
    pg.evaluate("__sen.startDay(3)"); apply(pg, PLANS['3'])
    pg.evaluate("(()=>{const s=__sen.sim(); s.start(); __sen.fast(27); s.items.forEach((q,i)=>{ if(q.state==='hung') s.takeIn(i); }); __sen.fast(11);})()")
    apply(pg, PLANS['3'], 'B', True)
    pg.evaluate("__sen.fast(60)"); pg.wait_for_selector('#scr-result:not([hidden])', timeout=5000)
    ok('せいこう' in pg.inner_text('#res-reason') and pg.locator('#res-stars i.on').count() == 3, '3日目：取りこみ → 干し直しで 成功（雨の 取りこみは むだに 数えない＝★3）', pg.inner_text('#res-grade'))
    shot(pg, 'result.png')
    ok(pg.is_hidden('#btn-next'), 'さいごの日は「つぎの日へ」なし')

    print('[今日のせんたく]')
    pg.click('#btn-title'); pg.wait_for_timeout(200)
    shot(pg, 'title.png')
    pg.click('#btn-daily'); pg.wait_for_timeout(200)
    dd = pg.evaluate("SentakuSim.dailyDef()")
    ok(screen(pg) == 'forecast' and dd['date'] == TODAY and pg.inner_text('#fc-tag') == '今日' and pg.evaluate("SentakuSim.WEATHERS['%s'].name" % dd['weather']) in pg.inner_text('#fc-name'), '今日のせんたく：日付で 決まる 天気予報（%s・%s＋%s）' % (dd['date'], dd['weather'], dd['load']))
    ok(pg.evaluate("SentakuSim.DAILY.some(c=>c[0]==='%s'&&c[1]==='%s')" % (dd['weather'], dd['load'])), '今日のせんたくは 決まった 組み合わせの 中から（自動生成なし）')
    pg.click('#btn-go'); pg.wait_for_timeout(200)
    apply(pg, PLANS['daily'])
    rain = pg.evaluate("__sen.sim().weather.rain")
    if rain:
        pg.evaluate("(()=>{const s=__sen.sim(); s.start(); __sen.fast(27); s.items.forEach((q,i)=>{ if(q.state==='hung') s.takeIn(i); }); __sen.fast(11);})()"); apply(pg, PLANS['daily'], 'B', True)
    else:
        pg.evaluate(BOT)
    pg.evaluate("__sen.fast(60)"); pg.wait_for_selector('#scr-result:not([hidden])', timeout=5000)
    ok('せいこう' in pg.inner_text('#res-reason') and '今日のせんたく' in pg.inner_text('#res-mode'), '今日のせんたく：お手本で 成功', pg.inner_text('#res-reason'))
    rec = pg.evaluate("JSON.parse(localStorage.getItem('sentaku-biyori.save'))")
    ok(rec.get('daily', {}).get('date') == TODAY and rec['daily']['stars'] >= 2, '今日の 記録（日付つき）', rec.get('daily'))
    pg.click('#btn-title'); pg.wait_for_timeout(200)
    ok('今日の記録' in pg.inner_text('#daily-sub'), 'タイトルに 今日の 記録', pg.inner_text('#daily-sub'))
    keys = pg.evaluate("Object.keys(localStorage)")
    ok(all(k.startswith('sentaku-biyori.') or k.startswith('kyuppo') for k in keys) and 'sentaku-biyori.save' in keys, '記録の キーは sentaku-biyori. で 始まる', keys)
    ok(not errs and not errs3, 'エラー 0', errs + errs3)
    ctx.close()

    print('[いろいろな 画面の 大きさ]')
    for (w, h) in ((320, 568), (360, 780), (390, 844), (414, 896), (768, 1024), (1280, 800)):
        ctx, pg, e4 = open_page(b, w=w, h=h, mobile=w < 700)
        bad = []
        for (name, js) in (('title', ''), ('select', "document.getElementById('btn-start').click()"), ('forecast', "__sen.forecast(3)"), ('play', "__sen.startDay(2)"), ('rain', "(()=>{__sen.startDay(3); const s=__sen.sim(); for(let i=0;i<s.items.length;i++) s.rehang(i); s.start(); __sen.fast(24);})()"), ('result', "__sen.fast(60)")):
            if js: pg.evaluate(js); pg.wait_for_timeout(250)
            r = pg.evaluate('''() => { const out=[]; if (document.documentElement.scrollWidth > innerWidth + 0.5) out.push('横スクロール');
              document.querySelectorAll('.screen:not([hidden]) button, .screen:not([hidden]) h1, .screen:not([hidden]) h2, .screen:not([hidden]) .item, .screen:not([hidden]) .rod').forEach(e => { const q=e.getBoundingClientRect(); if(!q.width) return; if (q.left < -1 || q.right > innerWidth + 1) out.push((e.id||e.className)+' はみ出し'); });
              return out; }''')
            if name == 'result': pg.wait_for_selector('#scr-result:not([hidden])', timeout=5000)
            if name == 'rain' and not pg.is_visible('#btn-takeall'): r.append('ぜんぶ 取りこむ ボタンが 見えない')
            if name in ('play', 'rain'):
                r += pg.evaluate('''() => { const out=[], b=document.querySelector('.actions .btn.primary:not([hidden])').getBoundingClientRect(), s=document.getElementById('scene').getBoundingClientRect(), k=document.getElementById('basket').getBoundingClientRect();
                  if (b.bottom > innerHeight + 0.5) out.push('スタートが 画面の 下に はみ出す ' + b.bottom); if (s.top < 0) out.push('物干しが 上に はみ出す');
                  document.querySelectorAll('#basket .item').forEach(e => { const q=e.getBoundingClientRect(); if (q.right > k.right + 1 || q.bottom > k.bottom + 1) out.push('かごから はみ出す'); });
                  return out; }''')
            if r: bad.append((name, r))
            if (w, h) in ((320, 568), (768, 1024)) and name == 'play': shot(pg, 'play_%dx%d.png' % (w, h))
            if (w, h) == (1280, 800) and name == 'title': shot(pg, 'title_pc.png')
            if (w, h) == (360, 780) and name == 'select': shot(pg, 'select.png')
        ok(not bad and not e4, '%dx%d：タイトル・日えらび・天気予報・ベランダ・雨の 前・結果が はみ出さない' % (w, h), bad or e4)
        ctx.close()

    print('[キットが 読めないとき]')
    ctx, pg, e5 = open_page(b, kit='off')
    pg.click('#btn-start'); pg.wait_for_timeout(150); pg.locator('.day-card').nth(0).click(); pg.wait_for_timeout(150); pg.click('#btn-go'); pg.wait_for_timeout(200)
    drag_to(pg, 5, 'pin', 0)
    pg.evaluate("(()=>{const s=__sen.sim(); for(let i=0;i<s.items.length;i++) if(i!==5) s.rehang(i); s.start(); __sen.fast(60);})()"); pg.wait_for_selector('#scr-result:not([hidden])', timeout=5000)
    ok(screen(pg) == 'result' and not e5, 'キットなしでも さいごまで 遊べる・エラー 0', e5)
    ctx.close()
    b.close()

print('\n%s（NG %d）' % ('ぜんぶ OK' if not fails else 'NG あり', len(fails)))
sys.exit(1 if fails else 0)
