import json, os, sys
from playwright.sync_api import sync_playwright
HERE=os.path.dirname(os.path.abspath(__file__))
with sync_playwright() as p:
    br=p.chromium.launch(channel='chrome',headless=True); ctx=br.new_context(viewport={'width':1920,'height':1080})
    ctx.add_init_script(path=os.path.join(HERE,'vclock.js')); pg=ctx.new_page()
    pg.goto('http://127.0.0.1:8794/',wait_until='networkidle')
    pg.add_style_tag(path=os.path.join(HERE,'director.css')); pg.add_script_tag(path=os.path.join(HERE,'director.js'))
    ids=pg.evaluate('Lab.manifest.map(m=>m.id)'); out={}
    for cid in ids:
        pg.evaluate(f'__V.go("{cid}")')
        for _ in range(60):
            pg.evaluate('__tick(50,3)')
            if pg.evaluate(f'__V.ready("{cid}")'): break
        pg.evaluate('__tick(1000,30)')
        n=pg.evaluate('document.querySelectorAll(".step").length'); out[cid]=[]
        for i in range(n):
            pg.evaluate(f'__V.step({i})'); pg.evaluate('__tick(300,10)')
            out[cid].append({'b':pg.evaluate('__V.buttons()'),'s':pg.evaluate('__V.sliderInfo()')})
        print(cid, flush=True, file=sys.stderr)
    json.dump(out,open(sys.argv[1],'w'),ensure_ascii=False,indent=0)
    br.close()
