#!/usr/bin/env python3
"""曲・ジングル・効果音を 音の ファイルに して docs/audio/ に 置く（聞いて 確かめる用。ゲームは この ファイルを 使わない）。
使い方: python3 tools/audio.py   → docs/audio/music_morning.mp3 など（ffmpeg が なければ .wav）"""
import base64, functools, http.server, pathlib, shutil, socketserver, struct, subprocess, threading
from playwright.sync_api import sync_playwright
REPO = pathlib.Path(__file__).resolve().parent.parent
OUT = REPO / 'docs' / 'audio'; OUT.mkdir(parents=True, exist_ok=True)
class Q(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
srv = socketserver.ThreadingTCPServer(('127.0.0.1', 0), functools.partial(Q, directory=str(REPO)))
srv.daemon_threads = True
threading.Thread(target=srv.serve_forever, daemon=True).start()
JS = '''async ([kind, name, sec]) => { const r = await SentakuSound.render(kind, name, sec);
  const i16 = new Int16Array(r.data.length); for (let i = 0; i < i16.length; i++) i16[i] = Math.max(-1, Math.min(1, r.data[i])) * 32767;
  const u8 = new Uint8Array(i16.buffer); let s = ''; for (let i = 0; i < u8.length; i += 8192) s += String.fromCharCode.apply(null, u8.subarray(i, i + 8192));
  return {peak: r.peak, rms: r.rms, sr: r.sampleRate, b64: btoa(s)}; }'''
def save(name, r):
    pcm = base64.b64decode(r['b64']); wav = OUT / (name + '.wav')
    hdr = b'RIFF' + struct.pack('<I', 36 + len(pcm)) + b'WAVEfmt ' + struct.pack('<IHHIIHH', 16, 1, 1, r['sr'], r['sr'] * 2, 2, 16) + b'data' + struct.pack('<I', len(pcm))
    wav.write_bytes(hdr + pcm)
    if shutil.which('ffmpeg'):
        subprocess.run(['ffmpeg', '-y', '-loglevel', 'error', '-i', str(wav), '-b:a', '64k', str(OUT / (name + '.mp3'))], check=True); wav.unlink()
    print('%-22s peak %.2f  rms %.3f' % (name, r['peak'], r['rms']))
with sync_playwright() as p:
    b = p.chromium.launch(); pg = b.new_page(); pg.goto('http://127.0.0.1:%d/index.html' % srv.server_address[1]); pg.wait_for_timeout(300)
    songs = pg.evaluate('SentakuSound.songs()')
    for k, v in songs.items(): save('music_' + k, pg.evaluate(JS, ['music', k, v['seconds'] * 1.25]))   # 1回と 少し（つなぎ目も 聞ける）
    for k in ('win', 'lose'): save('jingle_' + k, pg.evaluate(JS, ['jingle', k, 3.2]))
    for k in pg.evaluate('SentakuSound.sfxNames()'): save('sfx_' + k, pg.evaluate(JS, ['sfx', k, 1.8]))
    save('sfx_all_at_once', pg.evaluate(JS, ['sfx', '*', 2]))
    b.close()
