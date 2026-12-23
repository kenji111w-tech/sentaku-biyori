#!/usr/bin/env python3
"""キュッポのせんたく日和：こい色の 服と 色あせ、「おうちでも やってみよう」と「せんたくの ちえ」の 確かめ。
使い方: python3 tests/test_chie.py"""
import functools, http.server, json, os, pathlib, socketserver, subprocess, sys, threading
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import kyuppo_kit_pw as KIT
from playwright.sync_api import sync_playwright

REPO = pathlib.Path(__file__).resolve().parent.parent
SHOTS = REPO / 'shots'; SHOTS.mkdir(exist_ok=True)
PLANS = json.loads(subprocess.check_output(['node', str(REPO / 'tools' / 'plan.js'), '2026-12-23'], text=True))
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

def open_page(b, settings=None, save=None, w=360, h=780, mobile=True):
    ctx = b.new_context(viewport={'width': w, 'height': h}, has_touch=mobile, is_mobile=mobile, locale='ja-JP', timezone_id='Asia/Tokyo')
    ctx.route(KIT.PATTERN, KIT._sync_handler)
    js = "try{ if(!sessionStorage.getItem('__seed')){ localStorage.setItem('sentaku-biyori.settings', JSON.stringify(%s)); %s sessionStorage.setItem('__seed','1'); } }catch(e){}" % (
        json.dumps(settings if settings is not None else {'music': False, 'sfx': False, 'tutDone': True}),
        ("localStorage.setItem('sentaku-biyori.save', JSON.stringify(%s));" % json.dumps(save)) if save else '')
    ctx.add_init_script(js)
    pg = ctx.new_page(); errs = []
    pg.on('pageerror', lambda e: errs.append(str(e)))
    pg.on('console', lambda m: errs.append(m.text) if m.type == 'error' else None)
    pg.goto(BASE, wait_until='load'); pg.wait_for_timeout(400)
    return ctx, pg, errs
def saved(pg, key='save'): return pg.evaluate("(k)=>JSON.parse(localStorage.getItem('sentaku-biyori.'+k)||'null')", key)
def item(pg, i): return pg.evaluate('(i)=>{const q=__sen.sim().items[i];return {state:q.state,dry:q.dry,flipped:q.flipped,fade:q.fade,faded:q.faded,dark:q.dark}}', i)
def center(pg, i):
    bb = pg.locator('.item[data-id="%d"]' % i).bounding_box(); return bb['x'] + bb['width'] / 2, bb['y'] + bb['height'] * 0.55
def drag_to(pg, i, row, c):
    bb = pg.locator('.item[data-id="%d"]' % i).bounding_box(); gx, gy = bb['x'] + bb['width'] * 0.5, bb['y'] + bb['height'] * 0.3
    tx, ty = pg.evaluate('([i,r,c])=>__sen.slotXY(i,r,c)', [i, row, c])
    w, hgt = pg.evaluate('(i)=>{const s=__sen.sim().items[i],g=__sen.geo();return [s.w*g.u, SentakuArt.SIZE[s.type][1]/40*g.u]}', i)
    pg.mouse.move(gx, gy); pg.mouse.down(); pg.mouse.move(gx + 12, gy - 12, steps=2); pg.mouse.move(tx + w * 0.5, ty + hgt * 0.3, steps=6); pg.mouse.up(); pg.wait_for_timeout(80)
def apply(pg, plan, flips=True):
    pg.evaluate('''([p,fl])=>{const s=__sen.sim(); p.A.forEach((a,i)=>{ if(a) s.place(i,a.row,a.c); });
      if(fl) (p.flips||[]).forEach((f,i)=>{ if(f && !s.items[i].flipped) s.flip(i); }); (p.pins||[]).forEach(i=>s.pin(i,true)); __sen.render(); }''', [plan, flips])
BOT = "(()=>{const s=__sen.sim(); if(s.phase==='morning') s.start(); const at={}; while(s.phase==='run'){ s.items.forEach((q,i)=>{ if(q.state==='fallen'){ if(at[i]===undefined) at[i]=s.t; else if(s.t>=at[i]+1.5){ s.rehang(i); delete at[i]; } } }); s.step(); } __sen.render(); })()"
def result(pg): pg.wait_for_selector('#scr-result:not([hidden])', timeout=5000); pg.wait_for_timeout(250)

with sync_playwright() as p:
    b = p.chromium.launch()

    print('[遊び方：裏返しの 理由・こい色の 服]')
    ctx, pg, errs = open_page(b)
    pg.click('#btn-howto'); pg.wait_for_timeout(120); pg.click('#tut-next'); pg.click('#tut-next'); pg.wait_for_timeout(120)
    tx = pg.inner_text('#tut-text')
    ok(pg.inner_text('#tut-title') == '裏返す' and all(k in tx for k in ('ポケット', 'ぬいめ', '乾きにくい', '風と 日が あたって')), '裏返しの ページに 理由（ポケットや ぬいめは 乾きにくい → 風と 日が あたる）', tx)
    pg.click('#tut-next'); pg.wait_for_timeout(120)
    tx = pg.inner_text('#tut-text')
    ok(pg.inner_text('#tut-title') == 'こい色の 服' and all(k in tx for k in ('日なた', 'おもての まま', '色が あせる', '★が 1つ へる', 'うらがえす', '日かげ')), '「こい色の 服」の ページ（日なたに おもての まま → 色あせ・★−1、裏返すか 日かげ）', tx)
    ok(pg.locator('#tut-pic svg svg').count() >= 2 and '色あせ' in pg.inner_text('#tut-pic'), '絵つき（おもて：色あせ／うら：だいじょうぶ）')
    pg.screenshot(path=str(SHOTS / 'howto_dark.png'))
    pg.click('#tut-skip')

    print('[こい色の 服：目じるし・色あせ・裏返しで ふせぐ]')
    pg.evaluate("__sen.startDay(1)"); pg.wait_for_timeout(150)
    ok(pg.locator('.item .darktag').count() == 0, '1日目には こい色の 服は ない')
    pg.evaluate("__sen.startDay(2)"); pg.wait_for_timeout(150)
    # 2日目：4 Tシャツ 5 こいあおの Tシャツ 6,7 パーカー 8 ジーンズ
    ok(pg.locator('.item .darktag').count() == 1 and pg.inner_text('.item[data-id="5"] .darktag') == 'こい色' and pg.inner_text('.item[data-id="5"] .fliptag') == '↻うら', '2日目：こいあおの Tシャツに「こい色」と「↻うら」の 目じるし')
    ok('こいあお' in pg.get_attribute('.item[data-id="5"]', 'aria-label'), '名前は「こいあおの Tシャツ」')
    pg.evaluate("document.getElementById('kyu-bubble').hidden = true")
    drag_to(pg, 6, 'in', 0)
    ok('裏返すと 早く 乾く' in pg.inner_text('#kyu-bubble') and 'ポケットや ぬいめ' in pg.inner_text('#kyu-bubble'), 'はじめての 一言に 理由（ポケットや ぬいめに 風と 日が あたる）', pg.inner_text('#kyu-bubble'))
    pg.evaluate("document.getElementById('kyu-bubble').hidden = true")
    drag_to(pg, 5, 'in', 3)
    tx = pg.inner_text('#kyu-bubble')
    ok('こい色' in tx and '色あせ' in tx and '裏返す' in tx and saved(pg, 'settings').get('darkTipDone') is True, 'はじめて こい色の 服を 干すと キュッポが 教える（1回だけ・設定に 保存）', tx)
    pg.screenshot(path=str(SHOTS / 'dark_tip.png'))
    pg.evaluate("(()=>{document.getElementById('kyu-bubble').hidden = true; __sen.sim().takeIn(5); __sen.render();})()")
    drag_to(pg, 5, 'in', 3); ok(pg.is_hidden('#kyu-bubble'), '2回目は 出ない')
    f1 = pg.evaluate("(()=>{const s=__sen.sim(); s.place(4,'in',6); s.start(); __sen.fast(1); return s.items[5].fade;})()"); pg.wait_for_timeout(120)
    it = item(pg, 5)
    ok(abs(f1 - 4) < 1e-6 and pg.locator('.item[data-id="5"].fading').count() == 1, '日なたに おもての まま：色あせ 1秒に 4（目じるしが のびる）', it)
    pg.evaluate("__sen.fast(12)"); pg.wait_for_timeout(120)
    ok(pg.locator('.item[data-id="5"].fadesoon').count() == 1 and pg.inner_text('.item[data-id="5"] .darktag') == 'いろが あせそう…', '半分を こえると「いろが あせそう…」の 目じるし', pg.inner_text('.item[data-id="5"] .darktag'))
    ok('あせそう' in pg.inner_text('#kyu-bubble'), 'キュッポも 知らせる', pg.inner_text('#kyu-bubble'))
    pg.screenshot(path=str(SHOTS / 'fadesoon.png'))
    x, y = center(pg, 5); pg.touchscreen.tap(x, y); pg.wait_for_timeout(90); pg.touchscreen.tap(x, y); pg.wait_for_timeout(250)
    f0 = item(pg, 5)['fade']
    ok(item(pg, 5)['flipped'] and 'いろあせ ふせぐ' in pg.inner_text('.item[data-id="5"] .fx'), 'ダブルタップで 裏返す →「いろあせ ふせぐ」')
    pg.evaluate("__sen.fast(10)"); pg.wait_for_timeout(120)
    ok(item(pg, 5)['fade'] == f0 and not item(pg, 5)['faded'] and pg.inner_text('.item[data-id="5"] .darktag') == 'こい色', '裏返すと 色あせが 止まる（目じるしも もどる）', (f0, item(pg, 5)))
    x, y = center(pg, 5); pg.touchscreen.tap(x, y); pg.wait_for_timeout(90); pg.touchscreen.tap(x, y); pg.wait_for_timeout(250)
    pg.evaluate("__sen.fast(14)"); pg.wait_for_timeout(120)
    ok(item(pg, 5)['faded'] and pg.locator('.item[data-id="5"].faded').count() == 1 and pg.inner_text('.item[data-id="5"] .darktag') == 'いろあせ…', 'おもてに もどして 当てつづけると 色あせ（「いろあせ…」・色が うすくなる）', item(pg, 5))
    pg.screenshot(path=str(SHOTS / 'faded.png'))
    pg.evaluate("__sen.fast(60)"); result(pg)
    ok('色あせ 1枚' in pg.inner_text('#res-grade') and pg.locator('.res-item.faded').count() == 1 and '色あせ' in pg.inner_text('.res-item.faded'), '結果：色あせを 知らせる（一覧にも しるし）', pg.inner_text('#res-grade'))
    # 日かげでは ふえない
    pg.evaluate("(()=>{__sen.startDay(2); const s=__sen.sim(); s.place(5,'in',0); s.start(); __sen.fast(3);})()")
    ok(item(pg, 5)['fade'] == 0 and item(pg, 5)['dry'] > 0, '日かげ（朝の 左はし）では 色あせしない', item(pg, 5))
    pg.evaluate("__sen.fast(60)"); result(pg)

    print('[★の へり方]')
    pg.evaluate("__sen.startDay(2)"); apply(pg, PLANS['2']); pg.evaluate(BOT); result(pg)
    ok('せいこう' in pg.inner_text('#res-reason') and pg.locator('#res-stars i.on').count() == 3 and pg.evaluate('__sen.result().faded') == 0, '2日目：お手本（こい色は 裏返す）で 成功 ★3', pg.inner_text('#res-grade'))
    s3 = pg.evaluate('__sen.result().score')
    pg.evaluate("__sen.startDay(2)"); apply(pg, PLANS['2']); pg.evaluate("(()=>{const s=__sen.sim(); s.flip(5); __sen.render();})()"); pg.evaluate(BOT); result(pg)
    r = pg.evaluate('__sen.result()')
    ok(r['success'] and r['faded'] == 1 and r['stars'] == 2 and pg.locator('#res-stars i.on').count() == 2 and 'せいこう' in pg.inner_text('#res-reason'), '同じ ならべ方で こい色だけ おもての まま → 成功の まま ★が 1つ へる（★2）', r['stars'])
    ok(r['score'] == s3, '点は 変わらない', (r['score'], s3))
    pg.screenshot(path=str(SHOTS / 'result_faded.png'), full_page=True)
    ok(pg.evaluate("__sen.lastTip().id") == 'dark' or 'dark' in saved(pg)['tips'], '色あせした日は「こい色は うらがえす」の ちえ（まだなら）')
    ok(not errs, 'エラー 0', errs); ctx.close()

    print('[おうちでも やってみよう・せんたくの ちえ]')
    ctx, pg, errs = open_page(b)
    ok('0 / 9' in pg.inner_text('#btn-tips') and 'せんたくの ちえ' in pg.inner_text('#btn-tips'), 'タイトルに「せんたくの ちえ 0 / 9」')
    pg.click('#btn-tips'); pg.wait_for_timeout(150)
    ok(pg.is_visible('#tips-modal') and pg.locator('.tipcard').count() == 9 and pg.locator('.tipcard.locked').count() == 9 and '？？？' in pg.locator('.tipcard').nth(0).inner_text(), 'はじめは 9まい ぜんぶ「？？？」')
    pg.click('#tips-close'); ok(pg.is_hidden('#tips-modal'), 'とじる')
    pg.evaluate("__sen.startDay(1)"); apply(pg, PLANS['1']); pg.evaluate(BOT); result(pg)
    want = pg.evaluate("SentakuTips.pick({types: SentakuSim.LOADS.a, rain:false, gusts:false}, {success:true, faded:0, falls:0, wet:0}, [], 0)")
    tip = pg.evaluate("SentakuTips.byId('%s')" % want)
    ok(want == 'jeans' and pg.evaluate('__sen.lastTip()') == {'id': 'jeans', 'isNew': True}, '1日目の 結果：その日に 合う ちえ（ジーンズ）を えらぶ', pg.evaluate('__sen.lastTip()'))
    ok(pg.is_visible('#res-tip') and 'おうちでも やってみよう' in pg.inner_text('#res-tip') and pg.inner_text('#res-tip-title') == tip['title'] and pg.inner_text('#res-tip-text') == tip['text'] and pg.is_visible('#res-tip-new'), '結果の 画面に「おうちでも やってみよう」の カード（あたらしい！の しるし）', pg.inner_text('#res-tip'))
    ok('うらがえして' in tip['text'] and 'いいよ' in tip['text'], '言い方は「〜すると いいよ」', tip['text'])
    ok(saved(pg)['tips'] == ['jeans'] and saved(pg)['plays'] == 1, '見つけた ちえを 記録（sentaku-biyori.save の tips）', saved(pg))
    pg.screenshot(path=str(SHOTS / 'result_tip.png'), full_page=True)
    pg.click('#res-tip-all'); pg.wait_for_timeout(150)
    ok(pg.is_visible('#tips-modal') and pg.locator('.tipcard:not(.locked)').count() == 1 and tip['title'] in pg.inner_text('.tipcard[data-tip="jeans"]') and tip['text'] in pg.inner_text('.tipcard[data-tip="jeans"]') and '1 / 9' in pg.inner_text('#tips-count'), '結果からも 一覧を 開ける。見つけた 1まいが 読める')
    pg.click('#tips-close')
    pg.evaluate("__sen.startDay(1)"); apply(pg, PLANS['1']); pg.evaluate(BOT); result(pg)
    t2 = pg.evaluate('__sen.lastTip()')
    ok(t2['id'] != 'jeans' and t2['isNew'] and t2['id'] not in ('dark', 'rain', 'wind'), 'もう一回 → まだ 見ていない べつの ちえ（1日目に 関係が ある もの）', t2)
    # 雨の 日・ぬらした → 雨の ちえ
    pg.evaluate("(()=>{__sen.startDay(3); const s=__sen.sim(); for(let i=0;i<s.items.length;i++) s.rehang(i); s.start(); __sen.fast(60);})()"); result(pg)
    ok(pg.evaluate('__sen.lastTip().id') == 'rain' and '早めに 取りこむ' in pg.inner_text('#res-tip-text'), '3日目で ぬらした → 雨の ちえ', pg.inner_text('#res-tip-text'))
    # 風の 日・落とした → 風の ちえ
    pg.evaluate("__sen.startDay(2)"); apply(pg, PLANS['2']); pg.evaluate("(()=>{const s=__sen.sim(); s.items.forEach((q,i)=>{ if(q.pinned) s.pin(i,false); }); })()"); pg.evaluate(BOT); result(pg)
    ok(pg.evaluate('__sen.result().falls') > 0 and pg.evaluate('__sen.lastTip().id') == 'wind', '2日目で 落とした → 風の ちえ', pg.evaluate('__sen.lastTip()'))
    pg.click('#btn-title'); pg.wait_for_timeout(200)
    n = len(saved(pg)['tips'])
    ok(n == 4 and ('%d / 9' % n) in pg.inner_text('#btn-tips'), 'タイトルの 数が ふえる（%d / 9）' % n, pg.inner_text('#btn-tips'))
    pg.reload(); pg.wait_for_timeout(300); pg.click('#btn-tips'); pg.wait_for_timeout(150)
    ok(pg.locator('.tipcard:not(.locked)').count() == n and pg.locator('.tipcard').count() == 9, '開き直しても 見返せる（カード帳）')
    pg.screenshot(path=str(SHOTS / 'tips.png'))
    ok(not errs, 'エラー 0', errs); ctx.close()
    # ぜんぶ 見つけた あと
    allids = ['gap', 'jeans', 'thick', 'dark', 'rain', 'wind', 'sock', 'hood', 'shake']
    ctx, pg, errs = open_page(b, save={'v': 1, 'stages': {}, 'tips': allids, 'plays': 20})
    ok('9 / 9' in pg.inner_text('#btn-tips'), 'ぜんぶ 見つけると 9 / 9')
    pg.evaluate("__sen.startDay(1)"); apply(pg, PLANS['1']); pg.evaluate(BOT); result(pg)
    ok(pg.is_hidden('#res-tip-new') and pg.inner_text('#res-tip-title') != '' and len(saved(pg)['tips']) == 9, 'ぜんぶ 見た あとも 1つ 出る（「あたらしい」は つかない）')
    ctx.close()

    print('[いろいろな 画面の 大きさ]')
    for (w, h) in ((320, 568), (360, 780), (390, 844), (414, 896), (768, 1024), (1280, 800)):
        ctx, pg, errs = open_page(b, w=w, h=h, mobile=w < 700, save={'v': 1, 'stages': {}, 'tips': allids[:5], 'plays': 5})
        bad = []
        chk = '''(sel) => { const out=[]; if (document.documentElement.scrollWidth > innerWidth + 0.5) out.push('横スクロール');
          document.querySelectorAll(sel).forEach(e => { const q=e.getBoundingClientRect(); if(!q.width) return; if (q.left < -1 || q.right > innerWidth + 1) out.push((e.id||e.className)+' 横に はみ出し'); if (e.scrollWidth > e.clientWidth + 1 && getComputedStyle(e).overflowX === 'visible' && e.tagName === 'BUTTON') out.push((e.id||e.className)+' 文字が はみ出し'); });
          return out; }'''
        bad += pg.evaluate(chk, '#scr-title button')
        pg.click('#btn-tips'); pg.wait_for_timeout(150)
        bad += pg.evaluate(chk, '#tips-modal .sheet, #tips-modal .tipcard, #tips-close')
        bb = pg.locator('#tips-close').bounding_box(); sh = pg.locator('#tips-modal .sheet').bounding_box()
        if bb['y'] + bb['height'] > h + 0.5 or sh['y'] < -0.5: bad.append('ちえの 一覧が たてに はみ出す')
        if (w, h) == (320, 568): pg.screenshot(path=str(SHOTS / 'tips_320.png'))
        pg.click('#tips-close')
        pg.evaluate("__sen.startDay(2)"); apply(pg, PLANS['2'], False); pg.evaluate("__sen.sim().start(); __sen.fast(14)"); pg.wait_for_timeout(150)
        bad += pg.evaluate('''() => { const out=[], sc=document.getElementById('scene').getBoundingClientRect(); document.querySelectorAll('.item .darktag, .item .fliptag').forEach(e => { const q=e.getBoundingClientRect(); if (q.left < -1 || q.right > innerWidth + 1) out.push(e.textContent + ' はみ出し'); });
          const b=document.querySelector('.actions .btn.primary:not([hidden])').getBoundingClientRect(); if (b.bottom > innerHeight + 0.5) out.push('ボタンが 下に はみ出す'); return out; }''')
        if (w, h) == (1280, 800): pg.screenshot(path=str(SHOTS / 'fadesoon_pc.png'))
        pg.evaluate("__sen.fast(60)"); result(pg)
        bad += pg.evaluate(chk, '#scr-result button, #res-tip, .res-item')
        ok(not bad and not errs, '%dx%d：タイトル・ちえの 一覧・こい色の 目じるし・結果の カードが はみ出さない' % (w, h), bad or errs)
        ctx.close()
    b.close()

print('\n%s（NG %d）' % ('ぜんぶ OK' if not fails else 'NG あり', len(fails)))
sys.exit(1 if fails else 0)
