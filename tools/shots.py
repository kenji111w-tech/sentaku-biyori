#!/usr/bin/env python3
"""docs/shots/ に 画面の 写真を とる（360x780 と 1280x800）。使い方: python3 tools/shots.py"""
import functools, http.server, os, pathlib, socketserver, sys, threading
REPO = pathlib.Path(__file__).resolve().parent.parent
sys.path.insert(0, str(REPO / 'tests'))
import kyuppo_kit_pw as KIT
from playwright.sync_api import sync_playwright
OUT = REPO / 'docs' / 'shots'; OUT.mkdir(parents=True, exist_ok=True)
class Q(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
srv = socketserver.ThreadingTCPServer(('127.0.0.1', 0), functools.partial(Q, directory=str(REPO)))
srv.daemon_threads = True
threading.Thread(target=srv.serve_forever, daemon=True).start()
BASE = 'http://127.0.0.1:%d/index.html' % srv.server_address[1]
SEEN = "try{localStorage.setItem('sentaku-biyori.settings', JSON.stringify({music:false,sfx:false,tutDone:true}));localStorage.setItem('sentaku-biyori.save', JSON.stringify({v:1,stages:{1:{stars:3,score:1900},2:{stars:2,score:1700}}}))}catch(e){}"
import json, subprocess
PLAN2 = json.dumps(json.loads(subprocess.check_output(['node', str(REPO / 'tools' / 'plan.js')], text=True))['2'])   # 2日目の お手本（ソルバーの 答え）
# 落ちた 物は 1.5秒後に ひろいながら t 秒まで 進める
RUN = "(T)=>{const s=__sen.sim(); if(s.phase==='morning') s.start(); const at=window.__at=window.__at||{}; while(s.phase==='run' && s.t<T){ s.items.forEach((q,i)=>{ if(q.state==='fallen'){ if(at[i]===undefined) at[i]=s.t; else if(s.t>=at[i]+1.5){ s.rehang(i); delete at[i]; } } }); s.step(); } __sen.render(); }"
with sync_playwright() as p:
    b = p.chromium.launch()
    for (w, h, tag) in ((360, 780, ''), (1280, 800, '_pc')):
        ctx = b.new_context(viewport={'width': w, 'height': h}, device_scale_factor=2 if w < 500 else 1, has_touch=w < 500, is_mobile=w < 500, locale='ja-JP', timezone_id='Asia/Tokyo')
        ctx.route(KIT.PATTERN, KIT._sync_handler); ctx.add_init_script(SEEN)
        pg = ctx.new_page(); errs = []
        pg.on('pageerror', lambda e: errs.append(str(e)))
        pg.goto(BASE, wait_until='load'); pg.wait_for_timeout(800)
        pg.screenshot(path=str(OUT / ('title%s.png' % tag)))
        pg.click('#btn-start'); pg.wait_for_timeout(400); pg.screenshot(path=str(OUT / ('select%s.png' % tag)))
        pg.evaluate("__sen.forecast(3)"); pg.wait_for_timeout(400); pg.screenshot(path=str(OUT / ('forecast%s.png' % tag)))
        pg.evaluate("__sen.startDay(2)"); pg.wait_for_timeout(300)
        pg.evaluate("(()=>{const s=__sen.sim(), p=%s; p.A.slice(4).forEach((a,i)=>{ if(a) s.place(i+4,a.row,a.c); }); s.pin(p.pins[0],true); __sen.render();})()" % PLAN2)
        pg.wait_for_timeout(4500); pg.screenshot(path=str(OUT / ('morning%s.png' % tag)))
        pg.evaluate("(()=>{const s=__sen.sim(), p=%s; p.A.forEach((a,i)=>{ if(a) s.place(i,a.row,a.c); }); p.flips.forEach((f,i)=>{ if(f) s.flip(i); }); p.pins.forEach(i=>s.pin(i,true)); window.__at={}; })()" % PLAN2)
        pg.evaluate(RUN, 26.4)
        pg.wait_for_timeout(500); pg.screenshot(path=str(OUT / ('play%s.png' % tag)))
        pg.evaluate(RUN, 61); pg.wait_for_selector('#scr-result:not([hidden])'); pg.wait_for_timeout(700)
        pg.screenshot(path=str(OUT / ('result%s.png' % tag)))
        pg.evaluate("__sen.startDay(3)"); pg.evaluate("(()=>{const s=__sen.sim(); for(let i=0;i<s.items.length;i++) s.rehang(i); s.start(); __sen.fast(27); for(let i=0;i<6;i++) s.takeIn(i); __sen.fast(4.5);})()")
        pg.wait_for_timeout(500); pg.screenshot(path=str(OUT / ('rain%s.png' % tag)))
        pg.evaluate("__sen.fast(60)"); pg.wait_for_selector('#scr-result:not([hidden])'); pg.wait_for_timeout(700)
        pg.screenshot(path=str(OUT / ('result_fail%s.png' % tag)))
        pg.click('#btn-title'); pg.click('#btn-howto'); pg.wait_for_timeout(300); pg.screenshot(path=str(OUT / ('howto%s.png' % tag)))
        print(w, h, 'errors:', errs)
        ctx.close()
    b.close()
