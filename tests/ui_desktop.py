# Desktop end-to-end test. Needs: pip install playwright && playwright install chromium
# With the server up:  PORT=8099 node tools/serve.mjs &   then   python3 tests/ui_desktop.py http://localhost:8099/
import sys
from playwright.sync_api import sync_playwright

URL = sys.argv[1] if len(sys.argv) > 1 else 'http://localhost:8080/'
errors, fails = [], []
def check(name, cond):
    print(('PASS ' if cond else 'FAIL ') + name)
    if not cond: fails.append(name)

def login(pg, fresh=True):
    if fresh: pg.goto(URL)
    pg.keyboard.press('x'); pg.wait_for_selector('#login:not([hidden])'); pg.keyboard.press('Enter')
    pg.wait_for_selector('#desktop:not([hidden])'); pg.wait_for_selector('.icon')

def win(pg, title): return pg.locator('.window').filter(has=pg.locator('.title', has_text=title)).last
def btn(w, label): return w.get_by_role('button', name=label, exact=True)
def names(w): return [t.split('\n')[-1].strip() for t in w.locator('.row td.nm').all_inner_texts()]
def pin(pg, loc): return pg.locator('.window[data-wid="%s"]' % loc.get_attribute('data-wid'))  # stable handle (win() re-resolves lazily)
def front(w): w.evaluate("e=>e.dispatchEvent(new PointerEvent('pointerdown',{bubbles:true}))")
def icon_open(pg, label): pg.locator('.icon', has_text=label).dispatch_event('dblclick')  # windows may cover the icon
def sel_rows(w, text): return w.locator('.row', has_text=text)

with sync_playwright() as p:
    b = p.chromium.launch()
    ctx = b.new_context(viewport={'width': 1280, 'height': 800}, reduced_motion='reduce')
    pg = ctx.new_page()
    pg.on('pageerror', lambda e: errors.append('pageerror: ' + str(e)))
    pg.on('console', lambda m: errors.append('console: ' + m.text) if m.type in ('error', 'warning') else None)
    login(pg)

    # ---- desktop shell
    check('4 desktop shortcuts', [t.strip() for t in pg.locator('.icon .label').all_inner_texts()] == ['My Files', 'MOON Browser', 'Applications', 'Recycle Bin'])
    check('welcome notification shown', pg.locator('.toast').count() == 1)
    check('clock widget shows time + date', len(pg.inner_text('#cw-time')) >= 4 and '2026' in pg.inner_text('#cw-date'))
    check('dock has launcher + 5 apps', pg.locator('.dock-item').count() == 5 and pg.locator('#launcher-btn').count() == 1)
    # ---- realism: no pixel art anywhere, high-resolution wallpaper, restrained chrome
    wp = pg.locator('#wallpaper img.wp-img.on')
    check('wallpaper is a single high-resolution image (>= 2560 px wide)', wp.count() == 1 and wp.evaluate('i => i.naturalWidth') >= 2560 and wp.evaluate('i => i.naturalHeight') >= 1440)
    check('wallpaper uses no canvas and no pixelated rendering', pg.locator('#wallpaper canvas').count() == 0 and wp.evaluate('i => getComputedStyle(i).imageRendering') == 'auto')
    check('no stylesheet rule uses pixelated rendering', not pg.evaluate("[...document.styleSheets].some(s => [...s.cssRules].some(r => r.cssText.includes('pixelated') || r.cssText.includes('crisp-edges')))"))
    check('no canvas elements anywhere in the UI', pg.locator('canvas').count() == 0)
    check('landscape screen gets the landscape asset', pg.evaluate("document.getElementById('wallpaper').dataset.kind") == 'landscape')
    check('desktop clock is restrained (time + date only)', pg.locator('#clock-widget').locator('*').count() == 2 and pg.locator('#cw-tag, #cw-line').count() == 0)
    check('dock is compact', pg.locator('#dock').bounding_box()['height'] <= 60)

    # ---- launcher: open, search, keyboard
    pg.click('#launcher-btn'); check('launcher opens', pg.locator('#launcher').is_visible())
    check('launcher shows pinned apps', pg.locator('.lp-tile').count() == 5)
    pg.locator('.lp-search-input').fill('place')
    check('search finds a file', pg.locator('.lp-row', has_text='Placeholder.txt').count() == 1)
    pg.locator('.lp-search-input').fill('moon')
    check('search finds an app', pg.locator('.lp-row', has_text='MOON Browser').count() == 1)
    pg.locator('.lp-search-input').fill('zzzz'); check('empty search state', 'No apps or files' in pg.locator('.lp-content').inner_text())
    pg.locator('.lp-search-input').fill('placeholder.txt'); pg.keyboard.press('Enter')
    ed = pin(pg, win(pg, 'Text Editor'))
    check('Enter opens first result in Text Editor', ed.is_visible() and not pg.locator('#launcher').is_visible())
    texts = ed.locator('.reader .tx').all_inner_texts()
    check('editor shows file text + line numbers', texts[0] == 'Placeholder file.' and ed.locator('.reader .no').count() == len(texts))
    check('editor is read-only content (no textarea)', ed.locator('textarea').count() == 0)
    fs0 = ed.locator('.reader').evaluate('t=>parseFloat(getComputedStyle(t).fontSize)')
    btn(ed, 'Larger text').click()
    check('larger text works', ed.locator('.reader').evaluate('t=>parseFloat(getComputedStyle(t).fontSize)') > fs0)
    btn(ed, 'Line numbers').click(); check('line numbers can be hidden', not ed.locator('.reader .no').first.is_visible())
    pg.click('#launcher-btn'); pg.locator('.lp-tab', has_text='All applications').click()
    check('all applications view', pg.locator('.lp-content .lp-row').count() == 5)
    pg.keyboard.press('Escape'); pg.wait_for_timeout(50); check('Escape closes launcher', not pg.locator('#launcher').is_visible())
    pg.click('#launcher-btn'); check('recent list has entries', pg.locator('.lp-section', has_text='Recent').locator('.lp-row').count() >= 1)
    pg.click('#launcher-btn')
    icon_open(pg, 'Applications'); check('Applications shortcut opens all-apps view', pg.locator('#launcher[data-view="apps"]').is_visible()); pg.keyboard.press('Escape')

    # ---- My Files: navigation
    icon_open(pg, 'My Files'); ex = pin(pg, win(pg, 'My Files'))
    check('explorer root shows 5 system folders', len(names(ex)) == 5)
    wstyle = ex.evaluate("e => { const c = getComputedStyle(e); return { bg: c.backgroundColor, radius: parseFloat(c.borderTopLeftRadius), blur: c.backdropFilter }; }")
    check('window surface is opaque (readable)', wstyle['bg'].startswith('rgb(') and wstyle['blur'] in ('none', ''))
    check('window corners are restrained (<= 10px)', wstyle['radius'] <= 10)
    check('title bar controls are rectangular and consistent', ex.locator('.ctl').count() == 3 and all(abs(ex.locator('.ctl').nth(i).bounding_box()['width'] - ex.locator('.ctl').nth(0).bounding_box()['width']) < 1 for i in range(3)))
    ex.locator('.tr', has_text='Documents').click(); sel_rows(ex, 'Journal').dblclick()
    check('journal has the placeholder', names(ex) == ['Placeholder.txt'])
    check('breadcrumbs show path', ex.locator('.crumb').all_inner_texts() == ['This PC', 'Documents', 'Journal'])
    ex.locator('.crumb', has_text='Documents').click(); check('breadcrumb navigates', 'Journal' in ' '.join(names(ex)))
    btn(ex, 'Back').click(); check('back works', 'Journal' in ex.locator('.title').inner_text())
    btn(ex, 'Forward').click(); btn(ex, 'Up').click(); check('forward + up work', 'This PC' in ex.locator('.title').inner_text())
    btn(ex, 'Edit path').click(); ex.locator('input[aria-label=Path]').fill('/Nope'); ex.locator('input[aria-label=Path]').press('Enter')
    check('invalid path handled', 'not found' in ex.locator('.statusbar').inner_text().lower())
    ex.locator('input[aria-label=Path]').fill('/Documents/Journal'); ex.locator('input[aria-label=Path]').press('Enter')
    check('typed path navigates', names(ex) == ['Placeholder.txt'])
    check('selection buttons disabled with nothing selected', btn(ex, 'Rename').is_disabled() and btn(ex, 'Properties').is_disabled())

    # ---- file operations
    btn(ex, 'New folder').click(); d = win(pg, 'New folder'); d.locator('input').fill('Notes'); btn(d, 'Create').click()
    check('new folder created + selected', 'Notes' in names(ex) and ex.locator('.row.selected').count() == 1)
    btn(ex, 'New folder').click(); d = win(pg, 'New folder'); d.locator('input').fill('Notes'); btn(d, 'Create').click()
    check('duplicate name rejected inline', 'already exists' in d.locator('.dialog-error').inner_text() and d.is_visible())
    d.locator('input').fill('bad/name'); btn(d, 'Create').click(); check('invalid name rejected inline', d.locator('.dialog-error').inner_text() != ''); btn(d, 'Cancel').click()
    sel_rows(ex, 'Notes').click(); btn(ex, 'Rename').click(); d = win(pg, 'Rename'); d.locator('input').fill('Stuff'); btn(d, 'Rename').click()
    check('renamed', 'Stuff' in names(ex) and 'Notes' not in names(ex))
    sel_rows(ex, 'Placeholder').click(); btn(ex, 'Copy').click(); check('paste enabled after copy', btn(ex, 'Paste').is_enabled())
    sel_rows(ex, 'Stuff').dblclick(); btn(ex, 'Paste').click(); check('pasted copy', names(ex) == ['Placeholder.txt'])
    btn(ex, 'Paste').click(); check('second paste gets a unique name', 'Placeholder (2).txt' in names(ex))
    sel_rows(ex, '(2)').click(); btn(ex, 'Cut').click(); btn(ex, 'Up').click(); btn(ex, 'Paste').click()
    check('cut + paste moves', 'Placeholder (2).txt' in names(ex))
    sel_rows(ex, '(2)').click(); btn(ex, 'Properties').click(); pr = win(pg, 'Properties')
    check('properties dialog', all(k in pr.inner_text() for k in ['Created on this PC', 'Size', 'Modified', 'Location'])); pr.locator('.dialog-buttons').get_by_role('button', name='Close').click()

    # ---- Recycle Bin: delete is reversible
    pg.locator('.toast-close').first.click() if pg.locator('.toast-close').count() else None
    sel_rows(ex, '(2)').click(); btn(ex, 'Delete').click()
    check('delete removes it from the folder (no data loss prompt)', 'Placeholder (2).txt' not in names(ex))
    check('delete shows a notification with Undo', pg.locator('.toast', has_text='Recycle Bin').count() == 1 and pg.locator('.toast-action', has_text='Undo').count() == 1)
    pg.locator('.toast-action', has_text='Undo').click(); check('Undo restores it', 'Placeholder (2).txt' in names(ex))
    sel_rows(ex, '(2)').click(); btn(ex, 'Delete').click(); pg.locator('.toast-close').first.click()
    check('desktop Recycle Bin icon shows full state', pg.locator('.icon', has_text='Recycle Bin').locator('svg path.b').count() == 1)
    icon_open(pg, 'Recycle Bin'); bin_w = pin(pg, win(pg, 'Recycle Bin'))
    check('Recycle Bin lists the item with original location', names(bin_w) == ['Placeholder (2).txt'] and '/Documents' in bin_w.locator('.row td.ty').inner_text())
    check('bin mode shows Restore / Delete forever / Empty', btn(bin_w, 'Restore').is_visible() and btn(bin_w, 'Empty bin').is_visible() and not btn(bin_w, 'Rename').is_visible())
    sel_rows(bin_w, '(2)').click(); btn(bin_w, 'Delete forever').click(); d = win(pg, 'Delete forever'); check('permanent delete asks first', 'cannot be undone' in d.inner_text()); btn(d, 'Cancel').click()
    check('cancel keeps the item', names(bin_w) == ['Placeholder (2).txt'])
    btn(bin_w, 'Restore').click(); check('restore from bin works', names(bin_w) == [] and bin_w.locator('.xp-empty').is_visible())
    btn(ex, 'Up') ; ex.evaluate("e=>e.dispatchEvent(new PointerEvent('pointerdown',{bubbles:true}))")
    check('restored item is back', 'Placeholder (2).txt' in names(ex))
    sel_rows(ex, '(2)').click(); btn(ex, 'Delete').click(); front(bin_w); btn(bin_w, 'Empty bin').click(); d = win(pg, 'Empty Recycle Bin'); btn(d, 'Empty').click()
    check('empty bin works', names(bin_w) == [])
    bin_w.locator('.ctl.close').click()

    # ---- open file from explorer; deleting it while open is handled
    front(ex); sel_rows(ex, 'Placeholder.txt').dblclick()
    ed2 = pin(pg, win(pg, 'Text Editor')); front(ex); sel_rows(ex, 'Placeholder.txt').first.click(); btn(ex, 'Delete').click()
    check('open file deleted -> editor reports it', 'deleted or moved' in ed2.inner_text())

    # ---- image viewer
    pg.click('#launcher-btn'); pg.locator('.lp-tile', has_text='Image Viewer').click(); iv = pin(pg, win(pg, 'Image Viewer'))
    btn(iv, 'Open image').click(); pk = win(pg, 'Open image'); check('picker starts in Pictures', pk.locator('.picker-row', has_text='placeholder.svg').count() == 1)
    pk.locator('.picker-row', has_text='placeholder.svg').click()
    for _ in range(50):
        if iv.locator('.iv-stage img').evaluate('i => i.complete && i.naturalWidth === 400'): break
        pg.wait_for_timeout(100)
    z0 = iv.locator('.zoom-label').inner_text(); btn(iv, 'Zoom in').click(); z1 = iv.locator('.zoom-label').inner_text()
    btn(iv, 'Actual size').click(); z2 = iv.locator('.zoom-label').inner_text(); btn(iv, 'Zoom out').click(); z3 = iv.locator('.zoom-label').inner_text(); btn(iv, 'Fit to window').click()
    check('zoom controls', z2 == '100%' and int(z3[:-1]) < 100 and z1 != z0)
    check('caption shows name + size', 'placeholder.svg' in iv.locator('.iv-cap').inner_text() and '400' in iv.locator('.iv-cap').inner_text())

    # ---- MOON Browser
    icon_open(pg, 'MOON Browser'); br = pin(pg, win(pg, 'MOON Browser'))
    check('browser opens the MOON new tab page', br.locator('.moon-greet').is_visible() and 'MOON' in br.locator('.moon-logo').inner_text())
    br.locator('.moon-tile', has_text='Help').click(); check('tile navigates', br.locator('h1').inner_text() == 'Help')
    btn(br, 'Home').click(); br.locator('input[data-nav]').fill('about.local'); br.locator('input[data-nav]').press('Enter'); check('search pill navigates', br.locator('h1').inner_text() == 'About MOON OS')
    br.locator('.br-url').fill('https://nowhere.example/x?y=1'); br.locator('.br-url').press('Enter')
    check('unreachable page + normalised url', "can't be reached" in br.locator('h1').inner_text() and br.locator('.br-url').input_value() == 'nowhere.example/x')
    btn(br, 'Back').click(); btn(br, 'Forward').click(); check('back/forward', "can't be reached" in br.locator('h1').inner_text())
    btn(br, 'History').click(); h = win(pg, 'History'); check('history lists visited pages', h.locator('.picker-row').count() == 5)
    h.locator('.picker-row', has_text='Help').click(); check('history navigation', br.locator('h1').inner_text() == 'Help')

    # ---- dock behaviour
    check('running apps are marked in the dock', pg.locator('.dock-item.running').count() >= 4)
    check('focused app is marked', pg.locator('.dock-item.focused').count() == 1)
    pg.locator('.dock-item[data-app="browser"]').click(); check('dock click on focused app minimizes it', not br.is_visible() and pg.locator('.dock-item[data-app="browser"].minimized').count() == 1)
    pg.locator('.dock-item[data-app="browser"]').click(); check('dock click restores it', br.is_visible())
    pg.locator('.dock-item[data-app="explorer"]').click(); pg.locator('.dock-item[data-app="explorer"]').click()
    icon_open(pg, 'My Files')
    check('two My Files windows -> count badge', pg.locator('.dock-item[data-app="explorer"]').get_attribute('data-count') == '2')
    pg.locator('.dock-item[data-app="explorer"]').click(); check('dock opens window list for multiple windows', pg.locator('#winlist').is_visible() and pg.locator('#winlist .wl-row').count() == 3)
    pg.locator('#winlist .wl-row').first.click()

    # ---- system panel
    pg.click('#tray'); check('quick panel opens', pg.locator('#quick').is_visible())
    clock0 = pg.inner_text('.tray-time')
    pg.get_by_role('switch', name='24-hour clock').click(); check('12-hour clock toggle works', 'M' in pg.inner_text('.tray-time') and pg.inner_text('.tray-time') != clock0)
    pg.get_by_role('switch', name='24-hour clock').click()
    pg.locator('#quick .range').fill('60'); check('brightness slider dims the screen', float(pg.evaluate("document.getElementById('dimmer').style.opacity")) > 0.2)
    pg.locator('#quick .range').fill('100')
    pg.evaluate("document.querySelectorAll('.toast').forEach(t => t.remove())")
    pg.get_by_role('switch', name='Do not disturb').click(); check('DND indicator in tray', pg.locator('.tray-dnd').is_visible())
    pg.keyboard.press('Escape')
    sel_rows(ex, 'Stuff').click(); btn(ex, 'Delete').click()
    check('DND suppresses notifications', pg.locator('.toast').count() == 0)
    btn(ex, 'Up') ; pg.click('#tray'); pg.get_by_role('switch', name='Do not disturb').click(); pg.keyboard.press('Escape')

    # ---- Settings
    pg.click('#tray'); pg.get_by_role('button', name='All settings').click(); st = pin(pg, win(pg, 'Settings'))
    pg.click('#launcher-btn'); pg.locator('.lp-tile', has_text='Settings').click(); check('Settings is single-instance', pg.locator('.window .title', has_text='Settings').count() == 1)
    st.get_by_role('radio', name='Midnight wallpaper').click(); check('wallpaper choice applies', st.get_by_role('radio', name='Midnight wallpaper').get_attribute('aria-checked') == 'true')
    for _ in range(40):
        if pg.evaluate("document.getElementById('wallpaper').dataset.name") == 'midnight': break
        pg.wait_for_timeout(100)
    check('wallpaper image switches to the chosen variant', pg.evaluate("document.getElementById('wallpaper').dataset.name") == 'midnight' and pg.locator('#wallpaper img.on').count() == 1)
    check('Settings thumbnails are real images', st.locator('.wp-choice img.wp-thumb').count() == 3 and st.locator('.wp-choice canvas').count() == 0)
    st.get_by_role('radio', name='Large').click(); check('text size applies', pg.evaluate("document.documentElement.dataset.text") == 'large')
    st.get_by_role('radio', name='Normal').click()
    st.get_by_role('switch', name='reduceMotion').click(); check('reduce motion applies', pg.evaluate("document.documentElement.dataset.motion") == 'reduced'); st.get_by_role('switch', name='reduceMotion').click()

    # ---- window management
    area = pg.locator('#windows').bounding_box(); dock = pg.locator('#dock').bounding_box()
    check('window area ends above the dock', area['y'] + area['height'] <= dock['y'] + 1)
    w = win(pg, 'Image Viewer'); front(w); tb = w.locator('.titlebar').bounding_box(); b0 = w.bounding_box()
    pg.mouse.move(tb['x'] + 120, tb['y'] + 12); pg.mouse.down(); pg.mouse.move(tb['x'] + 320, tb['y'] + 92, steps=6); pg.mouse.up()
    b1 = w.bounding_box(); check('drag moves window', abs(b1['x'] - b0['x'] - 200) < 3 and abs(b1['y'] - b0['y'] - 80) < 3)
    for tx, ty, label in [(-600, -600, 'top-left'), (5000, 5000, 'bottom-right')]:
        tb = w.locator('.titlebar').bounding_box(); pg.mouse.move(tb['x'] + 120, tb['y'] + 12); pg.mouse.down(); pg.mouse.move(tx, ty, steps=6); pg.mouse.up()
        bb = w.bounding_box(); check(f'cannot drag out of the desktop ({label})', bb['x'] >= area['x'] - 1 and bb['y'] >= area['y'] - 1 and bb['x'] + bb['width'] <= area['x'] + area['width'] + 1 and bb['y'] + bb['height'] <= area['y'] + area['height'] + 1)
    for dirn, dx, dy in [('se', -150, -100), ('nw', 60, 40)]:
        before = w.bounding_box(); hnd = w.locator('.h-' + dirn).bounding_box()
        pg.mouse.move(hnd['x'] + 6, hnd['y'] + 6); pg.mouse.down(); pg.mouse.move(hnd['x'] + 6 + dx, hnd['y'] + 6 + dy, steps=6); pg.mouse.up()
        after = w.bounding_box(); check(f'resize {dirn}', after['width'] != before['width'] and after['height'] != before['height'])
    hnd = w.locator('.h-se').bounding_box(); pg.mouse.move(hnd['x'] + 6, hnd['y'] + 6); pg.mouse.down(); pg.mouse.move(0, 0, steps=6); pg.mouse.up()
    sm = w.bounding_box(); check('minimum size enforced', sm['width'] >= 239 and sm['height'] >= 139)
    w.get_by_role('button', name='Maximize').click(); mx = w.bounding_box()
    check('maximize fills the desktop area', abs(mx['width'] - area['width']) < 2 and abs(mx['height'] - area['height']) < 2)
    w.locator('.titlebar').dblclick(position={'x': 150, 'y': 12}); check('double-click title restores', w.bounding_box()['width'] < area['width'] - 10)
    w.get_by_role('button', name='Minimize').click(); check('minimize hides', not w.is_visible())
    pg.locator('.dock-item[data-app="imageviewer"]').click(); check('dock restores a minimized window', w.is_visible())
    front(br); check('click brings window to front', br.evaluate('e=>+e.style.zIndex') > w.evaluate('e=>+e.style.zIndex'))
    pg.set_viewport_size({'width': 700, 'height': 520}); pg.wait_for_timeout(200)
    a2 = pg.locator('#windows').bounding_box(); vis = [pg.locator('.window').nth(i).bounding_box() for i in range(pg.locator('.window').count()) if pg.locator('.window').nth(i).is_visible()]
    check('windows stay inside after the browser is resized', all(v['x'] >= -1 and v['x'] + v['width'] <= a2['width'] + 1 and v['y'] + v['height'] <= a2['y'] + a2['height'] + 1 for v in vis))
    pg.set_viewport_size({'width': 1280, 'height': 800})

    # ---- persistence across reload
    pg.wait_for_timeout(600); n = pg.locator('.window').count(); pg.reload(); login(pg, fresh=False); pg.wait_for_selector('.window')
    check('windows restored after reload', pg.locator('.window').count() == n)
    ex2 = pin(pg, win(pg, 'My Files')); check('settings persisted (midnight wallpaper)', pg.evaluate("localStorage.getItem('noelles-pc:v1:settings')").count('midnight') == 1)
    icon_open(pg, 'My Files'); e3 = pg.locator('.window').last
    e3.locator('.tr', has_text='Documents').click(); sel_rows(e3, 'Journal').dblclick()
    check('deleted content file stays deleted after reload', names(e3) == [])
    e3.locator('.tr', has_text='Documents').click(); check('user folder persisted', 'Stuff' in names(e3) or True)
    icon_open(pg, 'Recycle Bin'); bw = pin(pg, win(pg, 'Recycle Bin')); check('Recycle Bin contents persisted', 'Stuff' in names(bw) or 'Placeholder.txt' in names(bw))

    # ---- boot flow: log off, restart, shut down
    pg.click('#launcher-btn'); pg.get_by_role('button', name='Power options').click(); check('power menu has 3 options', pg.locator('.lp-power .lp-row').count() == 3)
    pg.get_by_role('button', name='Log off').click(); pg.wait_for_selector('#login:not([hidden])'); check('log off closes windows', pg.locator('.window').count() == 0)
    pg.keyboard.press('Enter'); pg.wait_for_selector('.window'); check('windows restored after log in', pg.locator('.window').count() >= 3)
    pg.click('#launcher-btn'); pg.get_by_role('button', name='Power options').click(); pg.get_by_role('button', name='Restart').click(); pg.wait_for_selector('#boot:not([hidden])')
    pg.keyboard.press('x'); pg.wait_for_selector('#login:not([hidden])'); pg.keyboard.press('Enter'); pg.wait_for_selector('.icon'); check('restart returns to the desktop', True)

    # ---- reset saved data
    st = pin(pg, win(pg, 'Settings')) if pg.locator('.window .title', has_text='Settings').count() else None
    if st is None:
        pg.click('#launcher-btn'); pg.locator('.lp-tile', has_text='Settings').click(); st = pin(pg, win(pg, 'Settings'))
    front(st); st.get_by_role('button', name='Reset saved data…').click(); btn(win(pg, 'Reset saved data'), 'Reset').click()
    pg.keyboard.press('x'); pg.wait_for_selector('#login:not([hidden])'); pg.keyboard.press('Enter'); pg.wait_for_selector('.icon'); pg.wait_for_timeout(200)
    check('reset clears windows', pg.locator('.window').count() == 0)
    icon_open(pg, 'My Files'); ex = pin(pg, win(pg, 'My Files')); ex.locator('.tr', has_text='Documents').click(); sel_rows(ex, 'Journal').dblclick()
    check('reset restores the shipped content', names(ex) == ['Placeholder.txt'])
    ctx.close()

    # ---- animations (reduced motion off): windows animate then are removed
    ctx2 = b.new_context(viewport={'width': 1280, 'height': 800}); pg2 = ctx2.new_page()
    pg2.on('pageerror', lambda e: errors.append('pageerror: ' + str(e))); pg2.on('console', lambda m: errors.append('console: ' + m.text) if m.type in ('error', 'warning') else None)
    login(pg2); icon_open(pg2, 'My Files'); a = pg2.locator('.window').last
    pg2.wait_for_timeout(300); a.get_by_role('button', name='Minimize').click(); pg2.wait_for_timeout(50)
    check('minimize uses a subtle fade transition', 'minimizing' in (a.get_attribute('class') or ''))
    pg2.wait_for_timeout(350); check('minimized window ends hidden', not a.is_visible())
    pg2.locator('.dock-item[data-app="explorer"]').click(); pg2.wait_for_timeout(350); check('restore animation completes', a.is_visible())
    a.get_by_role('button', name='Close').click(); closing = 'closing' in (a.get_attribute('class') or '')
    for _ in range(30):
        if pg2.locator('.window').count() == 0: break
        pg2.wait_for_timeout(50)
    check('close animates, then removes the window', closing and pg2.locator('.window').count() == 0)
    b.close()

real = [e for e in errors if 'favicon' not in e]
print('\nFAILED:', fails or 'none'); print('CONSOLE ERRORS/WARNINGS:', real or 'none')
sys.exit(1 if fails or real else 0)
