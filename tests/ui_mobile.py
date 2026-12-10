# Mobile/tablet touch test. Usage: python3 tests/ui_mobile.py <url-or-file-url>
import sys
from playwright.sync_api import sync_playwright
URL = sys.argv[1]
errors, fails = [], []
def check(name, cond):
    print(('PASS ' if cond else 'FAIL ') + name)
    if not cond: fails.append(name)
def btn(w, t): return w.get_by_role('button', name=t, exact=True)
def win(pg, t): return pg.locator('.window').filter(has=pg.locator('.title', has_text=t)).last
def pin(pg, loc): return pg.locator('.window[data-wid="%s"]' % loc.get_attribute('data-wid'))
def inside(box, vw, vh): return box['x'] >= -1 and box['y'] >= -1 and box['x'] + box['width'] <= vw + 1 and box['y'] + box['height'] <= vh + 1
def names(w): return [t.split('\n')[-1].strip() for t in w.locator('.row td.nm').all_inner_texts()]
def touch_drag(pg, x0, y0, x1, y1, steps=8):
    c = pg.context.new_cdp_session(pg)
    c.send('Input.dispatchTouchEvent', {'type': 'touchStart', 'touchPoints': [{'x': x0, 'y': y0}]})
    for i in range(1, steps + 1):
        c.send('Input.dispatchTouchEvent', {'type': 'touchMove', 'touchPoints': [{'x': x0 + (x1 - x0) * i / steps, 'y': y0 + (y1 - y0) * i / steps}]})
    c.send('Input.dispatchTouchEvent', {'type': 'touchEnd', 'touchPoints': []})
def boot(pg):
    pg.goto(URL); pg.tap('body'); pg.wait_for_selector('#login:not([hidden])'); pg.tap('#login-btn'); pg.wait_for_selector('.icon')

with sync_playwright() as p:
    b = p.chromium.launch()
    for label, vw, vh in [('phone 390x844', 390, 844), ('phone landscape 844x390', 844, 390), ('tablet 820x1180', 820, 1180)]:
        print('\n==', label)
        ctx = b.new_context(viewport={'width': vw, 'height': vh}, has_touch=True, is_mobile=True, reduced_motion='reduce')
        pg = ctx.new_page()
        pg.on('pageerror', lambda e: errors.append('pageerror: ' + str(e)))
        pg.on('console', lambda m: errors.append('console: ' + m.text) if m.type in ('error', 'warning') else None)
        boot(pg)
        narrow = vw < 700
        pg.wait_for_timeout(300)

        # ---- wallpaper: responsive crop + high-res, never pixelated
        want = 'portrait' if vh > vw * 1.05 else 'landscape'
        check(f'{want} wallpaper asset chosen for this screen', pg.evaluate("document.getElementById('wallpaper').dataset.kind") == want)
        check('wallpaper is high resolution and crops with cover', pg.locator('#wallpaper img.on').evaluate('i => Math.max(i.naturalWidth, i.naturalHeight) >= 2560 && getComputedStyle(i).objectFit === "cover" && getComputedStyle(i).imageRendering === "auto"'))

        # ---- shell layout
        items = pg.locator('#dock .dock-item, #launcher-btn'); boxes = [items.nth(i).bounding_box() for i in range(items.count())]
        check('every dock item is on screen', all(inside(bx, vw, vh) for bx in boxes))
        check('tray is on screen', inside(pg.locator('#tray').bounding_box(), vw, vh))
        check('dock and tray do not overlap', pg.locator('#dock').bounding_box()['x'] + pg.locator('#dock').bounding_box()['width'] <= pg.locator('#tray').bounding_box()['x'] + 2)
        icons = [pg.locator('.icon').nth(i).bounding_box() for i in range(pg.locator('.icon').count())]
        check('desktop icons fit above the dock', all(inside(i, vw, vh) for i in icons) and all(i['y'] + i['height'] <= pg.locator('#dock').bounding_box()['y'] + 2 for i in icons))
        pg.wait_for_selector('.toast'); tb = pg.locator('.toast').bounding_box(); check('notification fits the screen', inside(tb, vw, vh))
        pg.locator('.toast-close').tap()

        # ---- launcher
        pg.tap('#launcher-btn'); lp = pg.locator('#launcher').bounding_box()
        check('launcher fits the screen', inside(lp, vw, vh))
        if narrow: check('launcher is a full-height sheet on phones', lp['height'] > vh * 0.7)
        check('pinned apps visible', pg.locator('.lp-tile').count() == 5 and inside(pg.locator('.lp-tile').last.bounding_box(), vw, vh))
        pg.locator('.lp-search-input').tap(); pg.locator('.lp-search-input').fill('moon'); check('launcher search by touch', pg.locator('.lp-row', has_text='MOON Browser').count() == 1)
        pg.locator('.lp-search-input').fill('')
        pg.get_by_role('button', name='Power options').tap(); check('power menu fits', inside(pg.locator('.lp-power').bounding_box(), vw, vh)); pg.get_by_role('button', name='Power options').tap()
        pg.locator('.lp-tile', has_text='My Files').tap()

        # ---- My Files by touch
        ex = pin(pg, win(pg, 'My Files')); eb = ex.bounding_box(); area = pg.locator('#windows').bounding_box()
        check('window fits the desktop area', inside(eb, vw, area['y'] + area['height']))
        if narrow: check('phone window is full-screen', abs(eb['width'] - area['width']) < 2 and abs(eb['height'] - area['height']) < 2)
        else: check('tablet window floats', eb['width'] < area['width'] - 20)
        if narrow:
            check('sidebar hidden on phones until opened', not ex.locator('.xp-side').is_visible() or ex.locator('.xp-side').bounding_box()['x'] + ex.locator('.xp-side').bounding_box()['width'] <= 5)
            btn(ex, 'Folders').tap(); pg.wait_for_timeout(300); check('folder tree opens', ex.locator('.xp-side').bounding_box()['x'] >= -1)
        ex.locator('.tr', has_text='Documents').tap(); pg.wait_for_timeout(300)
        check('tree navigation by tap', 'Documents' in ex.locator('.title').inner_text())
        ex.locator('.row', has_text='Journal').tap(); check('first tap only selects', 'Journal — My Files' not in ex.locator('.title').inner_text() and ex.locator('.row.selected').count() == 1)
        ex.locator('.row', has_text='Journal').tap(); check('second tap opens the folder', 'Journal — My Files' in ex.locator('.title').inner_text())
        btn(ex, 'New folder').tap(); d = win(pg, 'New folder'); check('dialog fits screen', inside(d.bounding_box(), vw, vh))
        d.locator('input').fill('Tap folder'); btn(d, 'Create').tap(); check('new folder via touch', 'Tap folder' in names(ex))
        btn(ex, 'Properties').tap(); pr = win(pg, 'Properties'); check('properties fit screen', inside(pr.bounding_box(), vw, vh)); pr.locator('.dialog-buttons').get_by_role('button', name='Close').tap()
        btn(ex, 'Delete').tap(); check('delete via touch moves it to the bin', 'Tap folder' not in names(ex) and pg.locator('.toast-action', has_text='Undo').count() == 1)
        pg.locator('.toast-action', has_text='Undo').tap(); check('Undo via touch', 'Tap folder' in names(ex))
        ex.locator('.row', has_text='Placeholder').tap(); ex.locator('.row', has_text='Placeholder').tap()
        ed = pin(pg, win(pg, 'Text Editor')); check('file opens by tapping twice', ed.locator('.reader .tx').first.inner_text() == 'Placeholder file.')
        check('reader text is comfortably sized', ed.locator('.reader').evaluate('t => parseFloat(getComputedStyle(t).fontSize)') >= 16)

        # ---- dock / tray / other apps
        pg.tap('#launcher-btn'); pg.locator('.lp-tile', has_text='Image Viewer').tap(); iv = pin(pg, win(pg, 'Image Viewer'))
        btn(iv, 'Open image').tap(); pk = win(pg, 'Open image'); pk.locator('.picker-row', has_text='placeholder.svg').tap()
        for _ in range(40):
            if iv.locator('.iv-stage img').evaluate('i => i.complete && i.naturalWidth === 400'): break
            pg.wait_for_timeout(100)
        z0 = iv.locator('.zoom-label').inner_text(); btn(iv, 'Zoom in').tap(); btn(iv, 'Zoom in').tap(); check('image zoom by touch', iv.locator('.zoom-label').inner_text() != z0)
        check('viewer controls fit', inside(iv.locator('.iv-bar').bounding_box(), vw, vh))
        pg.wait_for_timeout(3200); check('viewer controls fade when idle', iv.locator('.iv.idle').count() == 1)
        iv.locator('.iv-stage').tap(position={'x': 30, 'y': 90}); pg.wait_for_timeout(100); check('tapping wakes the controls', iv.locator('.iv.idle').count() == 0)
        pg.tap('#launcher-btn'); pg.locator('.lp-tile', has_text='MOON Browser').tap(); br = pin(pg, win(pg, 'MOON Browser'))
        br.locator('.moon-tile', has_text='Help').tap(); check('browser tile tap', br.locator('h1').inner_text() == 'Help')
        btn(br, 'Home').tap(); check('browser start page fits width', br.locator('.br-view').evaluate('e => e.scrollWidth <= e.clientWidth + 1'))
        pg.tap('#launcher-btn'); pg.locator('.lp-tile', has_text='Settings').tap(); st = pin(pg, win(pg, 'Settings'))
        st.get_by_role('switch', name='dnd').tap(); check('settings switch by touch', st.get_by_role('switch', name='dnd').get_attribute('aria-checked') == 'true'); st.get_by_role('switch', name='dnd').tap()
        st.get_by_role('radio', name='Dawn wallpaper').tap(); check('wallpaper switch by touch', st.get_by_role('radio', name='Dawn wallpaper').get_attribute('aria-checked') == 'true')
        pg.tap('#tray'); q = pg.locator('#quick').bounding_box(); check('system panel fits the screen', inside(q, vw, vh)); pg.tap('#tray')
        check('dock shows 5 running apps', pg.locator('.dock-item.running').count() == 5)
        pg.locator('.dock-item[data-app="settings"]').tap(); pg.wait_for_timeout(100); check('dock tap minimizes the focused app', not st.is_visible())
        pg.locator('.dock-item[data-app="settings"]').tap(); check('dock tap restores it', st.is_visible())

        # ---- touch dragging and resizing (long simulated drags go last)
        w = ed
        pg.locator('.dock-item[data-app="texteditor"]').tap()
        if narrow and w.get_by_role('button', name='Restore').count():
            try: w.get_by_role('button', name='Restore').tap(timeout=4000)
            except Exception:
                bx = w.get_by_role('button', name='Restore').bounding_box()
                print('DEBUG box', bx, 'z', [x.evaluate('e => e.dataset.app + ":" + e.style.zIndex + ":" + e.className') for x in pg.locator('.window').all()])
                print('DEBUG hit', pg.evaluate("([x,y]) => { const e = document.elementFromPoint(x, y); return e.tagName + '.' + e.className + ' in ' + ((e.closest('.window') || {dataset: {}}).dataset.app || e.closest('[id]')?.id) }", [bx['x'] + 18, bx['y'] + 18]))
                raise
        t0 = w.locator('.titlebar').bounding_box(); b0 = w.bounding_box()
        touch_drag(pg, t0['x'] + 60, t0['y'] + 15, t0['x'] + 60 - 20, t0['y'] + 15 + 30)
        b1 = w.bounding_box(); check('touch drag moves window', abs((b1['y'] - b0['y']) - 30) < 4 or abs((b1['x'] - b0['x']) + 20) < 4)
        h = w.locator('.h-se').bounding_box(); wb0 = w.bounding_box()
        touch_drag(pg, h['x'] + h['width'] / 2, h['y'] + h['height'] / 2, h['x'] - 30, h['y'] - 30)
        check('touch resize works', w.bounding_box()['width'] < wb0['width'] - 5 or w.bounding_box()['height'] < wb0['height'] - 5)
        t0 = w.locator('.titlebar').bounding_box(); touch_drag(pg, t0['x'] + 60, t0['y'] + 15, vw - 2, vh - 2)
        check('touch drag clamped inside the desktop area', inside(w.bounding_box(), vw, area['y'] + area['height'] + 1))

        # ---- no page scroll / zoom
        pg.mouse.wheel(0, 800); pg.evaluate('window.scrollTo(0, 500)')
        sc = pg.evaluate('({y: window.scrollY, x: window.scrollX, sw: document.documentElement.scrollWidth, iw: window.innerWidth, vv: window.visualViewport.scale})')
        check('page does not scroll or zoom', sc['y'] == 0 and sc['x'] == 0 and sc['sw'] <= sc['iw'] and sc['vv'] == 1)

        # ---- persistence
        pg.wait_for_timeout(500); n = pg.locator('.window').count(); pg.reload(); pg.tap('body'); pg.wait_for_selector('#login:not([hidden])'); pg.keyboard.press('Enter'); pg.wait_for_selector('.window')
        check('windows restored after reload', pg.locator('.window').count() == n)
        check('wallpaper setting persisted', 'dawn' in pg.evaluate("localStorage.getItem('noelles-pc:v1:settings')"))
        ctx.close()
    b.close()
real = [e for e in errors if 'favicon' not in e]
print('\nFAILED:', fails or 'none'); print('CONSOLE ERRORS/WARNINGS:', real or 'none')
sys.exit(1 if fails or real else 0)
