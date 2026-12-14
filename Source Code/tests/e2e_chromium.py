# Real Chromium run of the www build with a simulated Android bridge (window.HayclorNative).
import json, sys
from playwright.sync_api import sync_playwright
import os
URL = "file://" + os.path.abspath(os.path.join(os.path.dirname(__file__), "..", "www", "index.html"))
S = os.path.join(os.path.dirname(__file__), "shots") + "/"; os.makedirs(S, exist_ok=True)
demo = open(os.path.join(os.path.dirname(__file__), "demo_state.js"), encoding='utf-8').read()
FAKE = """window.__calls = []; window.HayclorNative = {
  haptic:function(k){__calls.push(['haptic',k])}, setBars:function(c){__calls.push(['setBars',c])},
  saveFile:function(n,t){__calls.push(['saveFile',n,t.length])}, openFile:function(){__calls.push(['openFile'])},
  share:function(t,n){__calls.push(['share',n])}, schedule:function(i,a,t,b){__calls.push(['schedule',i,a,t,b])},
  cancel:function(i){__calls.push(['cancel',i])}, notifPermission:function(){return 'granted'},
  requestNotifPermission:function(){__calls.push(['req'])}, version:function(){return 'e2e'} };"""
res = {}; errs = []
with sync_playwright() as p:
    b = p.chromium.launch()
    ctx = b.new_context(viewport={'width': 360, 'height': 780}, device_scale_factor=2, locale='ar', has_touch=True, is_mobile=True)
    ctx.add_init_script("try{localStorage.setItem('life-os-onboarding-done-v1','1')}catch(e){}")
    ctx.add_init_script(FAKE)
    pg = ctx.new_page()
    pg.on('pageerror', lambda e: errs.append('pageerror: ' + str(e)))
    pg.on('console', lambda m: errs.append('console.' + m.type + ': ' + m.text) if m.type in ('error', 'warning') else None)
    pg.goto(URL); pg.wait_for_timeout(300); pg.evaluate(demo); pg.reload(); pg.wait_for_timeout(2200)
    res['about'] = pg.inner_text('#about-ver')
    res['reminders_visible'] = pg.evaluate("!document.getElementById('reminder-settings').hidden")
    # real taps on a touch screen
    for _ in range(2): pg.locator('#active-grid .log-btn').first.tap()
    pg.wait_for_timeout(250)
    res['haptic_on_log'] = pg.evaluate("__calls.filter(c=>c[0]==='haptic').map(c=>c[1])")
    res['snackbar'] = pg.inner_text('#toast .sb-msg')
    pg.locator('#toast .sb-action').tap(); pg.wait_for_timeout(250)
    res['undo_via_snackbar'] = pg.evaluate("JSON.parse(localStorage.getItem('life-os-state-v1')) && document.querySelectorAll('#active-grid .fcard.done').length")
    for _ in range(2): pg.locator('#daily-grid .orb').nth(1).tap()
    pg.wait_for_timeout(120)
    pg.locator('#daily-grid').screenshot(path=S + 'e2e_daily_tap.png')
    # back button semantics through the hook the Android shell calls
    pg.locator('#view-btn-log').tap(); pg.wait_for_timeout(300)
    res['back_from_measure_tab'] = pg.evaluate("window.__nativeBack()")
    res['view_after_back'] = pg.evaluate("document.getElementById('cycles-view').hidden === false")
    res['back_on_home'] = pg.evaluate("window.__nativeBack()")
    # reminders: switch on, see the schedule call
    pg.evaluate("document.getElementById('reminder-settings').open = true; document.getElementById('reminder-settings').scrollIntoView({block:'center'})"); pg.wait_for_timeout(300)
    pg.locator('#rem-cycle').tap(); pg.wait_for_timeout(200)
    res['schedule_calls'] = pg.evaluate("__calls.filter(c=>c[0]==='schedule').map(c=>[c[1], new Date(+c[2]).toISOString(), c[4]])")
    # backup through the bridge
    pg.locator('#view-btn-log').tap(); pg.wait_for_timeout(400)
    pg.evaluate("document.getElementById('backup-panel').open = true; document.getElementById('backup-panel').scrollIntoView({block:'center'})"); pg.wait_for_timeout(300)
    pg.locator('#export-btn').tap(); pg.wait_for_timeout(200)
    res['saveFile'] = pg.evaluate("__calls.filter(c=>c[0]==='saveFile')")
    # full tour in a real layout engine: every step resolves and the caption stays on screen
    pg.evaluate("window.scrollTo(0,0)"); pg.locator('#help-btn').tap(); pg.wait_for_timeout(500)
    total = int(pg.inner_text('#tour-progress').split('/')[1])
    off = []
    for i in range(total):
        pg.wait_for_timeout(480)
        box = pg.evaluate("(() => { const c = document.getElementById('tour-caption').getBoundingClientRect(); return [c.top, c.bottom, innerHeight, c.left, c.right, innerWidth]; })()")
        if box[0] < 0 or box[1] > box[2] + 1 or box[3] < 0 or box[4] > box[5] + 1: off.append(i + 1)
        if i + 1 in (2, 9, 13, 18, 25): pg.screenshot(path=S + 'e2e_tour_%02d.png' % (i + 1))
        pg.locator('#tour-next').tap()
    pg.wait_for_timeout(500)
    res['tour_steps'] = total; res['caption_offscreen_steps'] = off
    res['tour_ended_on_cycle'] = pg.evaluate("document.getElementById('cycles-view').hidden === false && !document.getElementById('tabbar').classList.contains('tour-locked')")
    # theme gallery for the report
    for t in ['gilded', 'synthwave', 'phosphor']:
        pg.evaluate("t => { const c=[...document.querySelectorAll('#theme-grid .theme-card')]; }", t)
        pg.evaluate("t => { var s=JSON.parse(localStorage.getItem('life-os-state-v1')); s.displaySettings.theme=t; localStorage.setItem('life-os-state-v1', JSON.stringify(s)); }", t)
        pg.reload(); pg.wait_for_timeout(2100); pg.evaluate("document.getElementById('toast').className=''")
        pg.screenshot(path=S + 'theme_%s.png' % t)
    res['setBars_calls'] = pg.evaluate("__calls.filter(c=>c[0]==='setBars').map(c=>c[1])")[-1:]
    res['min_touch_target'] = pg.evaluate("Math.min(...[...document.querySelectorAll('.orb,.log-btn,.tab-btn,.icon-btn,.note-btn')].map(e=>{const r=e.getBoundingClientRect(); return Math.min(r.width,r.height)}).filter(v=>v>0))")
    res['overflow_x'] = pg.evaluate("document.documentElement.scrollWidth - innerWidth")
    # reduced motion: boot overlay gone immediately, no animations
    rm = b.new_context(viewport={'width': 360, 'height': 780}, reduced_motion='reduce'); rm.add_init_script("try{localStorage.setItem('life-os-onboarding-done-v1','1')}catch(e){}")
    rp = rm.new_page(); rp.goto(URL); rp.wait_for_timeout(300)
    res['reduced_motion_boot_removed'] = rp.evaluate("!document.getElementById('boot')")
    res['errors'] = errs
    b.close()
print(json.dumps(res, ensure_ascii=False, indent=1))
