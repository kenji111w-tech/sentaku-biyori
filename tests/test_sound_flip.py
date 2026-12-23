#!/usr/bin/env python3
"""キュッポのせんたく日和：音（音楽・効果音・設定）、「ぜんぶ 取りこむ」、裏返しの 説明と 目じるし の確かめ。
使い方: python3 tests/test_sound_flip.py"""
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

def open_page(b, settings=None, w=360, h=780, mobile=True, query=''):
    ctx = b.new_context(viewport={'width': w, 'height': h}, has_touch=mobile, is_mobile=mobile, locale='ja-JP', timezone_id='Asia/Tokyo')
    ctx.route(KIT.PATTERN, KIT._sync_handler)
    if settings is not None:
        ctx.add_init_script("try{ if(!sessionStorage.getItem('__seed')){ localStorage.setItem('sentaku-biyori.settings', JSON.stringify(%s)); sessionStorage.setItem('__seed','1'); } }catch(e){}" % json.dumps(settings))
    pg = ctx.new_page(); errs = []
    pg.on('pageerror', lambda e: errs.append(str(e)))
    pg.on('console', lambda m: errs.append(m.text) if m.type == 'error' else None)
    pg.goto(BASE + query, wait_until='load'); pg.wait_for_timeout(400)
    return ctx, pg, errs
def snd(pg): return pg.evaluate('SentakuSound.state()')
def saved(pg): return pg.evaluate("JSON.parse(localStorage.getItem('sentaku-biyori.settings')||'null')")
def item(pg, i): return pg.evaluate('(i)=>{const q=__sen.sim().items[i];return {state:q.state,row:q.row,c:q.c,dry:q.dry,flipped:q.flipped}}', i)
def center(pg, i):
    bb = pg.locator('.item[data-id="%d"]' % i).bounding_box(); return bb['x'] + bb['width'] / 2, bb['y'] + bb['height'] * 0.55
def drag_to(pg, i, row, c):
    bb = pg.locator('.item[data-id="%d"]' % i).bounding_box(); gx, gy = bb['x'] + bb['width'] * 0.5, bb['y'] + bb['height'] * 0.3
    tx, ty = pg.evaluate('([i,r,c])=>__sen.slotXY(i,r,c)', [i, row, c])
    w, hgt = pg.evaluate('(i)=>{const s=__sen.sim().items[i],g=__sen.geo();return [s.w*g.u, SentakuArt.SIZE[s.type][1]/40*g.u]}', i)
    pg.mouse.move(gx, gy); pg.mouse.down(); pg.mouse.move(gx + 12, gy - 12, steps=2); pg.mouse.move(tx + w * 0.5, ty + hgt * 0.3, steps=6); pg.mouse.up(); pg.wait_for_timeout(80)
def apply(pg, plan, key='A', only_wet=False):
    pg.evaluate('''([p,key,only])=>{const s=__sen.sim(); p[key].forEach((a,i)=>{ if(a && !(only && s.items[i].dry>=100)) s.place(i,a.row,a.c); });
      if(key==='A'){ (p.flips||[]).forEach((f,i)=>{ if(f && !s.items[i].flipped) s.flip(i); }); (p.pins||[]).forEach(i=>s.pin(i,true)); } __sen.render(); }''', [plan, key, only_wet])
def frames(pg, ms=250): pg.wait_for_timeout(ms)
def sfx_since(pg, n): return pg.evaluate('(n)=>SentakuSound.state().sfx.slice(n)', n)
def sfx_n(pg): return pg.evaluate('SentakuSound.state().sfx.length')

with sync_playwright() as p:
    b = p.chromium.launch(args=['--autoplay-policy=document-user-activation-required'])

    print('[音：最初の タップまで 鳴らさない・設定]')
    ctx, pg, errs = open_page(b)
    st = snd(pg)
    ok(st['ctx'] in ('none', 'suspended') and not st['unlocked'] and not st['notes'], '開いただけでは 鳴らない（最初の タップ・クリックまで）', st)
    ok(st['musicOn'] and st['sfxOn'] and st['want'] == 'morning', 'はじめは 音楽 オン・効果音 オン、タイトルの 曲は「朝」', st)
    ok(pg.inner_text('#btn-music') == '音楽 オン' and pg.inner_text('#btn-sfx') == '効果音 オン', 'タイトルに「音楽 オン／オフ」「効果音 オン／オフ」が 別々に ある')
    pg.touchscreen.tap(180, 330); pg.wait_for_timeout(900)
    st = snd(pg)
    ok(st['ctx'] == 'running' and st['unlocked'], '最初の タップで 音が 出せる ようになる（指で タップ）', st['ctx'])
    ok(st['playing'] == ['morning'] and st['notes'].get('morning', 0) > 3, 'タイトル：朝の 曲が 鳴りだす', st)
    ok(st['musicVolMax'] < st['sfxVol'] and st['musicVolMax'] <= 0.12, '音楽は ひかえめ（効果音より 小さい）', (st['musicVolMax'], st['sfxVol']))
    songs = pg.evaluate('SentakuSound.songs()')
    ok(sorted(songs) == ['dry', 'morning', 'rain'] and all(55 <= v['seconds'] <= 65 for v in songs.values()), '曲は 3つ、どれも 約1分で くり返す', songs)
    ok(songs['dry']['bpm'] > songs['morning']['bpm'] and songs['rain']['bpm'] > songs['dry']['bpm'], 'テンポ：朝 < かわかし中 < 雨')
    pg.click('#btn-music'); pg.wait_for_timeout(1300)
    st = snd(pg); n0 = sum(st['notes'].values()); pg.wait_for_timeout(800); n1 = sum(snd(pg)['notes'].values())
    ok(not st['musicOn'] and st['playing'] == [] and n1 == n0 and pg.inner_text('#btn-music') == '音楽 オフ', '音楽 オフ：曲が 止まる', (st['playing'], n0, n1))
    ok(saved(pg)['music'] is False and saved(pg)['sfx'] is True, '音楽 オフを sentaku-biyori.settings に 保存（効果音は オンの まま）', saved(pg))
    ok(pg.evaluate("SentakuSound.sfx('click')") is True, '音楽 オフでも 効果音は 鳴る')
    pg.click('#btn-sfx'); pg.wait_for_timeout(100)
    ok(saved(pg)['sfx'] is False and pg.inner_text('#btn-sfx') == '効果音 オフ' and pg.evaluate("SentakuSound.sfx('click')") is False, '効果音 オフ：鳴らない・保存')
    pg.reload(); pg.wait_for_timeout(400)
    ok(pg.inner_text('#btn-music') == '音楽 オフ' and pg.inner_text('#btn-sfx') == '効果音 オフ' and not snd(pg)['musicOn'] and not snd(pg)['sfxOn'], '開き直しても 設定が のこる')
    pg.click('#btn-music'); pg.wait_for_timeout(900)
    ok(snd(pg)['playing'] == ['morning'] and saved(pg)['music'] is True, '音楽 オンに もどすと 曲が 鳴る', snd(pg)['playing'])
    ok(not errs, 'エラー 0', errs); ctx.close()
    for (old, want) in (({'mute': True, 'tutDone': True}, (False, False)), ({'mute': False, 'tutDone': True}, (True, True))):
        ctx, pg, errs = open_page(b, settings=old)
        st = snd(pg); ok((st['musicOn'], st['sfxOn']) == want and pg.evaluate('__sen.settings().tutDone') is True, '前の 版の 設定（音 %s）を 引きつぐ' % ('オフ' if old['mute'] else 'オン'), st)
        ctx.close()

    print('[音：場面ごとの 曲]')
    ctx, pg, errs = open_page(b, settings={'tutDone': True, 'flipTipDone': True}, w=1280, h=800, mobile=False)
    pg.click('#btn-start'); frames(pg, 500)
    ok(snd(pg)['playing'] == ['morning'] and pg.evaluate('__sen.screen()') == 'select', '日えらび：朝の 曲')
    pg.locator('.day-card').nth(0).click(); frames(pg); ok(snd(pg)['want'] == 'morning', '天気予報：朝の 曲')
    pg.evaluate("__sen.startDay(3)"); frames(pg); ok(snd(pg)['want'] == 'morning', '朝の ベランダ：朝の 曲の まま')
    apply(pg, PLANS['3'])
    n = sfx_n(pg); pg.keyboard.press('Space'); frames(pg, 1200)
    st = snd(pg); ok(st['playing'] == ['dry'] and st['notes'].get('dry', 0) > 3, 'スタート → かわかし中の 曲へ（クロスフェード）', st['playing'])
    ok('start' in sfx_since(pg, n), 'スタートの 効果音')
    n = sfx_n(pg); pg.click('#btn-speed'); frames(pg, 150)
    ok(snd(pg)['rate'] > 1 and 'speedUp' in sfx_since(pg, n) and 'click' not in sfx_since(pg, n), '2倍速：曲が 少し 速く・2倍速の 効果音（ぽち とは 重ねない）', sfx_since(pg, n))
    pg.click('#btn-speed'); frames(pg, 150); ok(snd(pg)['rate'] == 1 and sfx_since(pg, n)[-1] == 'speedDown', '2倍速を もどす')
    pg.evaluate("__sen.fast(19 - __sen.sim().t)"); frames(pg, 200)
    ok(snd(pg)['want'] == 'dry' and pg.is_hidden('#btn-takeall'), '雨の 11秒前：まだ かわかし中の 曲・「ぜんぶ 取りこむ」は 出ない')
    pg.evaluate("__sen.fast(20.2 - __sen.sim().t)"); frames(pg, 1300)
    st = snd(pg); ok(st['playing'] == ['rain'], '雨が 近い（10秒前）→ あせる 曲に 切りかえ', st['playing'])
    ok(pg.is_visible('#btn-takeall') and pg.is_hidden('#btn-run'), '雨の 知らせの 間だけ「ぜんぶ 取りこむ」ボタン')
    pg.screenshot(path=str(SHOTS / 'takeall_pc.png'))
    n = sfx_n(pg); pg.evaluate("__sen.fast(25.1 - __sen.sim().t)"); frames(pg, 150)
    ok('rainSoon' in sfx_since(pg, n), '雨が 来る 知らせの 効果音')
    pg.evaluate("__sen.fast(27 - __sen.sim().t)"); frames(pg, 150)
    hung = pg.evaluate("__sen.sim().items.filter(q=>q.state==='hung').length")
    n = sfx_n(pg); pg.click('#btn-takeall'); frames(pg, 150)
    ok(hung >= 8 and pg.evaluate("__sen.sim().items.every(q=>q.state==='basket')") and 'takeAll' in sfx_since(pg, n), '「ぜんぶ 取りこむ」：干してある %d枚を 1回で 取りこむ・効果音' % hung)
    ok(pg.evaluate("__sen.sim().wasted") == 0 and pg.evaluate("__sen.sim().takeIns") == hung, '雨が やむまでの 取りこみは「むだ」に 数えない（★3の 決まりの まま）')
    ok(pg.is_hidden('#btn-takeall'), '干してある 物が なくなると ボタンは 消える')
    n = sfx_n(pg); pg.evaluate("__sen.fast(31 - __sen.sim().t)"); frames(pg, 300)
    ok(snd(pg)['want'] == 'rain' and 'rainStart' in sfx_since(pg, n), '雨の 間：あせる 曲の まま・雨の 始まりの 効果音')
    n = sfx_n(pg)
    pg.evaluate("__sen.fast(37 - __sen.sim().t)"); frames(pg, 1300)
    ok(snd(pg)['playing'] == ['dry'] and pg.is_hidden('#btn-takeall') and 'rainEnd' in sfx_since(pg, n), '雨が やむ → かわかし中の 曲に もどる・ボタンは 消える', snd(pg)['playing'])
    pg.evaluate("__sen.fast(38 - __sen.sim().t)"); apply(pg, PLANS['3'], 'B', True)
    n = sfx_n(pg); pg.evaluate("__sen.fast(60)"); pg.wait_for_selector('#scr-result:not([hidden])', timeout=5000); frames(pg, 300)
    st = snd(pg)
    ok('せいこう' in pg.inner_text('#res-reason') and pg.locator('#res-stars i.on').count() == 3, '「ぜんぶ 取りこむ」を 使っても 成功 ★3', pg.inner_text('#res-grade'))
    ok(st['jingles'][-1] == 'win' and st['want'] == 'morning' and 'dry' in sfx_since(pg, n), '成功：ファンファーレ → 朝の 曲。乾いた「ぴかっ」', st['jingles'])
    sw = [x for x in st['switches'] if x]
    ok(sw == ['morning', 'dry', 'rain', 'dry', 'morning'], '曲の 切りかえの 順：朝 → かわかし中 → 雨 → かわかし中 → 朝', st['switches'])
    pg.evaluate("(()=>{__sen.startDay(1); const s=__sen.sim(); s.rehang(5); s.start(); __sen.fast(60);})()"); pg.wait_for_selector('#scr-result:not([hidden])', timeout=5000)
    ok(snd(pg)['jingles'][-1] == 'lose', '失敗：「あらら」の ジングル')
    pg.evaluate("(()=>{__sen.startDay(3); const s=__sen.sim(); s.rehang(0); s.start(); __sen.fast(32); s.takeIn(0); __sen.render();})()"); frames(pg, 150)
    ok(pg.is_hidden('#btn-takeall'), '雨の 間でも 干してある 物が なければ ボタンは 出ない')
    pg.evaluate("__sen.sim().rehang(0)"); frames(pg, 150); ok(pg.is_visible('#btn-takeall'), '雨の 間に 干すと また ボタンが 出る')
    pg.evaluate("__sen.fast(60)"); pg.wait_for_selector('#scr-result:not([hidden])', timeout=5000); frames(pg, 300)
    # タブが 見えなくなったら 止める
    pg.evaluate("(()=>{Object.defineProperty(document,'hidden',{get:()=>true,configurable:true}); document.dispatchEvent(new Event('visibilitychange'));})()"); pg.wait_for_timeout(400)
    st = snd(pg); n0 = sum(st['notes'].values()); pg.wait_for_timeout(700)
    ok(st['ctx'] == 'suspended' and sum(snd(pg)['notes'].values()) == n0, 'タブが 見えなくなったら 音を 止める', st['ctx'])
    pg.evaluate("(()=>{Object.defineProperty(document,'hidden',{get:()=>false,configurable:true}); document.dispatchEvent(new Event('visibilitychange'));})()"); pg.wait_for_timeout(500)
    try: pg.wait_for_function("Object.values(SentakuSound.state().notes).reduce((a,b)=>a+b,0) > %d" % n0, timeout=9000)
    except Exception: pass
    ok(snd(pg)['ctx'] == 'running' and sum(snd(pg)['notes'].values()) > n0, 'もどったら つづきから 鳴る（ジングルの あとに 朝の 曲）', snd(pg))

    print('[音：効果音]')
    names = pg.evaluate('SentakuSound.sfxNames()')
    need = ['click', 'pick', 'hang', 'bad', 'flip', 'pin', 'take', 'rehang', 'takeAll', 'fall', 'dry', 'rainSoon', 'rainStart', 'start', 'speedUp']
    ok(all(k in names for k in need), '効果音が そろっている（%d こ）' % len(names), [k for k in need if k not in names])
    pg.evaluate("__sen.startDay(2)"); frames(pg, 200)
    n = sfx_n(pg); drag_to(pg, 9, 'out', 0); ok(sfx_since(pg, n) == ['pick', 'hang'], '持ち上げる → 置く', sfx_since(pg, n))
    n = sfx_n(pg); drag_to(pg, 8, 'pin', 0); ok(sfx_since(pg, n) == ['pick', 'bad'], '置けない（ブッ）', sfx_since(pg, n))
    n = sfx_n(pg); x, y = center(pg, 9); pg.mouse.click(x, y); frames(pg, 100); ok(sfx_since(pg, n) == ['take'], 'タップで かごへ', sfx_since(pg, n))
    x, y = center(pg, 9); pg.mouse.click(x, y); frames(pg, 100)
    n = sfx_n(pg); pg.click('#pintray'); x, y = center(pg, 9); pg.mouse.click(x, y); frames(pg, 100); ok('pin' in sfx_since(pg, n), 'せんたくばさみ', sfx_since(pg, n))
    n = sfx_n(pg); pg.click('#btn-snd'); frames(pg, 100)
    ok(pg.is_visible('#snd-modal') and 'click' in sfx_since(pg, n) and pg.inner_text('#snd-music') == '音楽 オン', 'ゲーム中の ♪ ボタン → 音の 設定（ボタンの「ぽち」）')
    pg.click('#snd-music'); ok(pg.inner_text('#snd-music') == '音楽 オフ' and saved(pg)['music'] is False, 'ゲーム中でも 音楽を 切れる')
    pg.click('#snd-music'); pg.click('#snd-close'); ok(pg.is_hidden('#snd-modal') and saved(pg)['music'] is True, 'とじる')
    apply(pg, PLANS['2']); pg.evaluate("(()=>{const s=__sen.sim(); s.items.forEach((q,i)=>{ if(q.pinned) s.pin(i,false); }); s.start(); })()")
    n = sfx_n(pg); pg.evaluate("(()=>{const s=__sen.sim(); let k=0; while(!s.falls && s.phase==='run' && k++<1200) s.step(); __sen.render();})()")
    ok('fall' in sfx_since(pg, n) and 'gust' in sfx_since(pg, n), 'つよい風・落ちる', sfx_since(pg, n))
    f = pg.evaluate("__sen.sim().items.findIndex(q=>q.state==='fallen')")
    n = sfx_n(pg); x, y = center(pg, f); pg.mouse.click(x, y); frames(pg, 450); ok('rehang' in sfx_since(pg, n), 'ひろって 干し直す', (sfx_since(pg, n), f, pg.evaluate("(([x,y])=>{const e=document.elementFromPoint(x,y);return e&&(e.id||e.className)})", [x, y])))
    live = pg.evaluate("(()=>{let k=0; for(let i=0;i<40;i++) if(SentakuSound.sfx(['hang','take','pick','click','bad','pin'][i%6])) k++; return [k, SentakuSound.state().live, SentakuSound.state().maxSfx];})()")
    ok(live[1] <= live[2] and live[0] <= live[2], '一度に 鳴る 効果音は %d こまで（40回 よんで %d こ）' % (live[2], live[0]), live)
    r = pg.evaluate("SentakuSound.render('sfx','*',2).then(r=>({peak:r.peak,rms:r.rms}))")
    ok(0.05 < r['peak'] < 1.0, '効果音が ぜんぶ 同時でも 割れない（いちばん 大きい所 %.2f）' % r['peak'])
    for k in ('morning', 'dry', 'rain'):
        L = songs[k]['seconds']
        r = pg.evaluate('''([k,L])=>SentakuSound.render('music',k,L+6).then(r=>{ const sr=r.sampleRate,d=r.data; const rms=(a,b)=>{let s=0;for(let i=Math.floor(a*sr);i<Math.floor(b*sr);i++)s+=d[i]*d[i];return Math.sqrt(s/((b-a)*sr));};
          let ds=0,n=0; for(let i=Math.floor(2*sr);i<Math.floor(5*sr);i++){ const j=i+Math.round(L*sr); ds+=(d[i]-d[j])*(d[i]-d[j]); n++; }
          return {peak:r.peak, all:rms(0.5,L), seam:rms(L-0.3,L+0.3), a:rms(2,5), b:rms(L+2,L+5), diff:Math.sqrt(ds/n)}; })''', [k, L])
        ok(r['peak'] < 0.6 and r['all'] > 0.01, '曲「%s」：音が 出ていて 割れない（peak %.2f）' % (k, r['peak']), r)
        ok(r['seam'] > r['all'] * 0.4 and abs(r['a'] - r['b']) < r['a'] * 0.25, '曲「%s」：%.1f秒で つなぎ目なく さいしょに もどる' % (k, L), r)
    for k in ('win', 'lose'):
        r = pg.evaluate("(k)=>SentakuSound.render('jingle',k,7).then(r=>{const sr=r.sampleRate,d=r.data;let s=0;for(let i=Math.floor(6.5*sr);i<d.length;i++)s+=d[i]*d[i];return {peak:r.peak,tail:Math.sqrt(s/(0.5*sr))}})", k)
        ok(0.03 < r['peak'] < 0.6 and r['tail'] < 0.01, 'ジングル「%s」：数秒で おわる（ループしない）' % k, r)
    ok(not errs, 'エラー 0', errs); ctx.close()

    print('[裏返し：説明・目じるし・はじめての 一言・効果]')
    ctx, pg, errs = open_page(b, settings={'tutDone': True})
    pg.click('#btn-howto'); pg.wait_for_timeout(150); pg.click('#tut-next'); pg.click('#tut-next'); pg.wait_for_timeout(150)
    tx = pg.inner_text('#tut-text')
    ok(pg.inner_text('#tut-title') == '裏返す' and all(k in tx for k in ('ジーンズ', 'パーカー', 'ダブルタップ', 'ダブルクリック', '20%')), '遊び方 3まい目「裏返す」：どれが・やり方（スマホ／PC）・効果（20% 早く）', tx)
    ok(pg.locator('#tut-dots i').count() == 5 and 'おもて' in pg.inner_text('#tut-pic') and 'うら' in pg.inner_text('#tut-pic') and pg.locator('#tut-pic svg svg').count() >= 4, '絵つき（おもて → うら）')
    pg.screenshot(path=str(SHOTS / 'howto_flip.png'))
    pg.click('#tut-skip'); pg.evaluate("__sen.startDay(1)"); pg.wait_for_timeout(200)
    # 1日目：0 バスタオル 1 ジーンズ 2,3 Tシャツ 4 パーカー 5,6 くつした 7 ハンカチ
    tags = pg.evaluate("[...document.querySelectorAll('.item')].map(e=>[+e.dataset.id, e.querySelector('.fliptag') ? e.querySelector('.fliptag').textContent : null])")
    ok([t[0] for t in tags if t[1]] == [1, 4] and all(t[1] == '↻うら' for t in tags if t[1]), '裏返せる 物（ジーンズ・パーカー）だけに「↻うら」の 目じるし（かごの 中でも）', tags)
    ok(pg.locator('.item[data-id="1"] .fliptag').is_visible(), '目じるしが 見える')
    pg.evaluate("document.getElementById('kyu-bubble').hidden = true")
    drag_to(pg, 0, 'out', 5); ok(pg.is_hidden('#kyu-bubble'), 'バスタオルを 干しても 裏返しの 一言は 出ない')
    drag_to(pg, 1, 'in', 3)
    ok(pg.is_visible('#kyu-bubble') and '裏返すと 早く 乾く' in pg.inner_text('#kyu-bubble') and 'ダブル' in pg.inner_text('#kyu-bubble'), 'はじめて ジーンズを 干すと キュッポが 教える', pg.inner_text('#kyu-bubble'))
    ok(saved(pg).get('flipTipDone') is True, '教えたことを 設定に 保存')
    pg.screenshot(path=str(SHOTS / 'flip_tip.png'))
    pg.evaluate("document.getElementById('kyu-bubble').hidden = true")
    drag_to(pg, 4, 'in', 0); ok(pg.is_hidden('#kyu-bubble'), '2回目からは 出ない（パーカーを 干しても）')
    d = item(pg, 1)
    n = sfx_n(pg); x, y = center(pg, 1); pg.touchscreen.tap(x, y); pg.wait_for_timeout(90); pg.touchscreen.tap(x, y); pg.wait_for_timeout(250)
    it = item(pg, 1)
    ok(it['flipped'] and it['state'] == 'hung', 'ダブルタップ（指）で 裏返る（取りこまれない）', it)
    ok('flip' in sfx_since(pg, n), '裏返しの 効果音', sfx_since(pg, n))
    ok(pg.locator('.item[data-id="1"] .fx').count() == 1 and 'はやく かわく' in pg.inner_text('.item[data-id="1"] .fx'), '「はやく かわく ↑」が 一瞬 出る')
    ok(pg.inner_text('.item[data-id="1"] .fliptag') == 'うら' and pg.locator('.item[data-id="1"].flipped').count() == 1 and '（うら）' in pg.get_attribute('.item[data-id="1"]', 'aria-label'), '裏返した 物に「うら」札')
    front, back = pg.evaluate("[SentakuArt.item('jeans',1,false), SentakuArt.item('jeans',1,true)]")
    ok(front != back and pg.evaluate("SentakuArt.item('parka',1,false) !== SentakuArt.item('parka',1,true)"), '裏返すと 絵も かわる（色・ポケットの 裏地・ぬい目）')
    pg.screenshot(path=str(SHOTS / 'flipped.png'))
    pg.wait_for_timeout(1600); ok(pg.locator('.item .fx').count() == 0, '表示は すぐ 消える')
    x, y = center(pg, 1); pg.touchscreen.tap(x, y); pg.wait_for_timeout(90); pg.touchscreen.tap(x, y); pg.wait_for_timeout(250)
    ok(not item(pg, 1)['flipped'] and pg.inner_text('.item[data-id="1"] .fliptag') == '↻うら' and 'もとの はやさ' in pg.inner_text('.item[data-id="1"] .fx'), 'もう1回で おもてに もどる（「もとの はやさ」）')
    x, y = center(pg, 0); pg.touchscreen.tap(x, y); pg.wait_for_timeout(90); pg.touchscreen.tap(x, y); pg.wait_for_timeout(250)
    ok(pg.locator('.item[data-id="0"] .fliptag').count() == 0 and not item(pg, 0)['flipped'], 'バスタオルには 目じるしが なく、裏返らない')
    pg.reload(); pg.wait_for_timeout(300); pg.evaluate("__sen.startDay(1)"); pg.evaluate("document.getElementById('kyu-bubble').hidden = true")
    drag_to(pg, 1, 'in', 3); ok(pg.is_hidden('#kyu-bubble') or '裏返す' not in pg.inner_text('#kyu-bubble'), '開き直しても 一言は もう 出ない')
    # 効果：20% 早く
    pg.evaluate("__sen.startDay(2)")   # 2日目：パーカーが 2枚（6・7）
    pg.evaluate("(()=>{const s=__sen.sim(); s.place(6,'in',3); s.place(7,'in',6); __sen.render();})()")
    x, y = center(pg, 6); pg.mouse.dblclick(x, y); pg.wait_for_timeout(300)
    r = pg.evaluate("(()=>{const s=__sen.sim(); s.start(); __sen.fast(1); return [s.items[6].dry, s.items[7].dry, s.items[6].flipped, s.items[7].flipped];})()")
    ok(r[2] and not r[3] and abs(r[0] / r[1] - 1.2) < 1e-9 and abs(r[1] - 3) < 1e-9, '裏返すと 乾きが 20 パーセント 速い（1秒で {:.2f} と {:.2f}）'.format(r[0], r[1]), r)
    ok(not errs, 'エラー 0', errs); ctx.close()
    # PC では「ダブルクリック」と 教える
    ctx, pg, errs = open_page(b, settings={'tutDone': True}, w=1280, h=800, mobile=False)
    pg.evaluate("__sen.startDay(1)"); pg.wait_for_timeout(200); drag_to(pg, 4, 'in', 3)
    ok('ダブルクリックで 裏返すと 早く 乾くよ' in pg.inner_text('#kyu-bubble'), 'PC（マウス）では「ダブルクリックで…」', pg.inner_text('#kyu-bubble'))
    ctx.close()
    b.close()

print('\n%s（NG %d）' % ('ぜんぶ OK' if not fails else 'NG あり', len(fails)))
sys.exit(1 if fails else 0)
