"""Renders the wallpaper images (dev tool; needs: pip install playwright pillow, playwright install chromium).
   python3 tools/make_wallpapers.py   ->  assets/wallpapers/{dusk,midnight,dawn}-{landscape,portrait,thumb}.jpg"""
import base64, io, os, sys
from playwright.sync_api import sync_playwright
from PIL import Image

root = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..')
out = os.path.join(root, 'assets', 'wallpapers'); os.makedirs(out, exist_ok=True)
page_url = 'file://' + os.path.join(root, 'tools', 'wallpaper-scene.html')
only = sys.argv[1:] or ['dusk', 'midnight', 'dawn']

with sync_playwright() as p:
    b = p.chromium.launch()
    for v in only:
        for kind, (w, h) in {'landscape': (2560, 1440), 'portrait': (1440, 2560)}.items():
            pg = b.new_page(viewport={'width': 800, 'height': 600}); pg.set_default_timeout(600000)
            pg.on('pageerror', lambda e: print('PAGE ERROR', e)); pg.on('console', lambda m: print('console', m.text) if m.type == 'error' else None)
            pg.goto(f'{page_url}?w={w}&h={h}&v={v}', wait_until='commit'); pg.wait_for_function('window.__done === true', timeout=600000, polling=1000)
            data = pg.evaluate("document.getElementById('c').toDataURL('image/jpeg', 0.95)")
            img = Image.open(io.BytesIO(base64.b64decode(data.split(',')[1]))).convert('RGB')
            path = os.path.join(out, f'{v}-{kind}.jpg'); img.save(path, 'JPEG', quality=82, optimize=True, progressive=True, subsampling='4:2:0')
            print(v, kind, img.size, os.path.getsize(path) // 1024, 'KB')
            if kind == 'landscape':
                t = img.resize((480, 270), Image.LANCZOS); t.save(os.path.join(out, f'{v}-thumb.jpg'), 'JPEG', quality=84, optimize=True)
            pg.close()
    b.close()
