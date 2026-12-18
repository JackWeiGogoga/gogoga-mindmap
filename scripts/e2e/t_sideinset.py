# Run with the shared mindmap VM harness; never resize its 1024 x 800 window.
import sys, time, json, os, base64
sys.path.insert(0, "/Users/jackwei/data/obsidian-projects/gogoga/e2e/mindmap")
from reg import *

P = 'app.plugins.plugins["gogoga-mindmap"]'
KEYS = ["toolbarPosition", "toolbarHidden", "toolbarAutoHide", "toolbarLayout"]
keep = json.loads(ev('JSON.stringify(Object.fromEntries(%s.map(k=>[k,%s.settings[k]??null])))' % (json.dumps(KEYS), P)))

def js(code): return json.loads(ev('JSON.stringify((()=>{%s})())' % code))
def pos(side):
    ev('(()=>{const p=%s;p.settings.toolbarPosition=%s;p.applyToolbarPosition();return 1})()' % (P, json.dumps(side)))
    time.sleep(.5)
def maps():
    return js('''const R=e=>{const r=e.getBoundingClientRect();return {l:r.left,r:r.right,t:r.top,b:r.bottom,w:r.width,h:r.height}};
      const sb=document.querySelector('.status-bar'),s=R(sb);
      return app.workspace.getLeavesOfType('mindmap').map(l=>{const c=l.view.canvas,bar=c.el.querySelector('.gg-mm-toolbar:not(.gg-mm-toolbar-handle)'),r=R(c.el),b=R(bar);
        return {root:r,bar:b,status:s,under:s.l<b.r&&s.r>b.l&&s.t<r.b&&s.b>r.t,
          overlap:s.l<b.r&&s.r>b.l&&s.t<b.b&&s.b>b.t,scroll:bar.scrollTop,full:bar.scrollHeight,client:bar.clientHeight,
          compact:bar.hasAttribute('data-compact'),gap:getComputedStyle(bar).rowGap,view:c.getViewState()}})''')
def wheel(index, dy):
    a = maps()[index]["bar"]
    cdp("Input.dispatchMouseEvent", type="mouseWheel", x=(a["l"]+a["r"])/2, y=(a["t"]+a["b"])/2, deltaX=0, deltaY=dy)
    time.sleep(.4)
def shot(name):
    r = cdp("Page.captureScreenshot", format="png")
    if isinstance(r, str): r=json.loads(r)
    os.makedirs("lanes", exist_ok=True)
    with open("lanes/sideinset-"+name+".png", "wb") as f: f.write(base64.b64decode(r["data"]))
def safe(label):
    for i, a in enumerate(maps()):
        check(label+" pane "+str(i), not a["overlap"] and a["bar"]["t"]>=a["root"]["t"]+11 and a["bar"]["b"]<=a["root"]["b"]-7, a)
def split(direction):
    ev('(async()=>{const l=app.workspace.getLeaf("split",%s);await l.setViewState({type:"mindmap",state:{file:"操作测试.md"}});return 1})()' % json.dumps(direction))
    time.sleep(1)
def single():
    ev('(()=>{app.workspace.getLeavesOfType("mindmap").slice(1).forEach(l=>l.detach());return 1})()')
    time.sleep(.5)
def remeasure():
    ev('(()=>{app.workspace.getLeavesOfType("mindmap").forEach(l=>l.view.canvas.moved());return 1})()')
    time.sleep(.4)

try:
    ev('(()=>{const p=%s;Object.assign(p.settings,{toolbarHidden:false,toolbarAutoHide:false,toolbarLayout:null});p.applyToolbarHidden();return 1})()' % P)
    reset()
    size=js('const w=require("@electron/remote").getCurrentWindow();return {vault:app.vault.getName(),outer:w.getSize(),inner:[innerWidth,innerHeight],zoom:w.webContents.getZoomFactor()}')
    print("DIAG actual window", size)
    check("VM window stays 1024 x 800", size["outer"]==[1024,800], size)
    check("VM zoom stays 100 percent", size["zoom"]==1, size)
    for side in ("right", "left"):
        pos(side); safe("single "+side); shot("single-"+side)
    # A wide status bar can reach the left toolbar too (for example with more status items).
    ev('(()=>{const s=document.createElement("style");s.id="sideinset-status";s.textContent=".status-bar{left:0!important;right:0!important;width:auto!important}";document.head.append(s);return 1})()')
    for side in ("left", "right"):
        pos(side); remeasure(); safe("wide status "+side)
        # Shrink and regrow the toolbar without resizing the canvas.
        ev('(()=>{const c=app.workspace.getLeavesOfType("mindmap")[0].view.canvas;window.__sideinsetButtons=[...c.toolbar.children].filter(e=>!e.classList.contains("is-hidden"));window.__sideinsetButtons.slice(2).forEach(e=>e.classList.add("is-hidden"));return 1})()')
        time.sleep(.5)
        a=maps()[0]
        check("short toolbar stays centered "+side, abs((a["bar"]["t"]+a["bar"]["b"]-a["root"]["t"]-a["root"]["b"])/2)<=1, a)
        ev('(()=>{window.__sideinsetButtons.forEach(e=>e.classList.remove("is-hidden"));return 1})()')
        time.sleep(.5); safe("buttons restored "+side)
    ev('(()=>{document.getElementById("sideinset-status").remove();return 1})()'); remeasure()
    # Extra optional buttons can still need scrolling after the spacing is tightened.
    pos("right")
    ev('(()=>{const p=%s;p.settings.toolbarLayout=["rel","nodebar"];app.workspace.getLeavesOfType("mindmap").forEach(l=>l.view.canvas.refreshBars());return 1})()' % P)
    time.sleep(.5); safe("extra buttons right"); a=maps()[0]
    check("extra buttons keep scrolling available", a["full"]>a["client"]+1, a)
    wheel(0,10000); b=maps()[0]
    check("extra buttons scroll without moving map", b["scroll"]>0 and b["scroll"]+b["client"]>=b["full"]-1 and b["view"]==a["view"], b)
    shot("extra-right")
    ev('(()=>{const p=%s;p.settings.toolbarLayout=[];app.workspace.getLeavesOfType("mindmap").forEach(l=>l.view.canvas.refreshBars());return 1})()' % P)
    time.sleep(.4)
    split("vertical"); pos("right"); safe("columns right")
    a=sorted(maps(), key=lambda a:a["root"]["l"])
    check("only rightmost column meets status", len(a)==2 and not a[0]["under"] and a[1]["under"], a)
    pos("left"); safe("columns left")
    single(); split("horizontal")
    for side in ("right", "left"):
        if side=="left":
            ev('(()=>{const s=document.createElement("style");s.id="sideinset-status";s.textContent=".status-bar{left:0!important;right:0!important;width:auto!important}";document.head.append(s);return 1})()')
        pos(side); safe("short panes "+side)
        a=maps(); bottom=max(range(len(a)),key=lambda i:a[i]["root"]["b"])
        start=a[bottom]
        check("short pane needs scrolling "+side, start["full"]>start["client"]+10, start)
        wheel(bottom, 10000); end=maps()[bottom]
        check("wheel reveals last buttons "+side, end["scroll"]>0 and end["scroll"]+end["client"]>=end["full"]-1 and end["view"]==start["view"], end)
        wheel(bottom, 100); edge=maps()[bottom]
        check("wheel at toolbar edge keeps map still "+side, edge["view"]==end["view"], edge)
        shot("short-"+side)
        # Real click on the scrolled-to collapse button, then reopen from its handle.
        xy=js('const c=app.workspace.getLeavesOfType("mindmap")[%d].view.canvas;const r=c.toolbar.querySelector(\'[data-tool="hideToolbar"]\').getBoundingClientRect();return [r.x+r.width/2,r.y+r.height/2]' % bottom)
        click(*xy); time.sleep(.3)
        xy=js('const c=app.workspace.getLeavesOfType("mindmap")[%d].view.canvas;const r=c.toolbarHandle.getBoundingClientRect();return [r.x+r.width/2,r.y+r.height/2]' % bottom)
        click(*xy); time.sleep(.4); safe("reopened "+side)
        wheel(bottom, -10000); top=maps()[bottom]
        check("wheel reveals first buttons "+side, top["scroll"]==0, top)
        ev('(()=>{document.getElementById("sideinset-status")?.remove();return 1})()'); remeasure()
    single()
    # Enough space above the status bar: preserve the original centered placement.
    for side in ("right", "left"):
        pos(side)
        ev('(()=>{const c=app.workspace.getLeavesOfType("mindmap")[0].view.canvas;window.__sideinsetButtons=[...c.toolbar.children].filter(e=>!e.classList.contains("is-hidden"));window.__sideinsetButtons.slice(8).forEach(e=>e.classList.add("is-hidden"));return 1})()')
        time.sleep(.5); a=maps()[0]
        check("enough room keeps center "+side, abs((a["bar"]["t"]+a["bar"]["b"]-a["root"]["t"]-a["root"]["b"])/2)<=1, a)
        check("enough room keeps original spacing "+side, not a["compact"] and a["gap"]=="2px", a)
        ev('(()=>{window.__sideinsetButtons.forEach(e=>e.classList.remove("is-hidden"));return 1})()'); time.sleep(.3)
    final_size=js('const w=require("@electron/remote").getCurrentWindow();return {vault:app.vault.getName(),outer:w.getSize(),inner:[innerWidth,innerHeight],zoom:w.webContents.getZoomFactor()}')
    print("DIAG final window", final_size)
    check("window and zoom unchanged", final_size==size, final_size)
finally:
    ev('(()=>{document.getElementById("sideinset-status")?.remove();window.__sideinsetButtons?.forEach(e=>e.classList.remove("is-hidden"));const p=%s;Object.assign(p.settings,%s);app.workspace.getLeavesOfType("mindmap").slice(1).forEach(l=>l.detach());p.applyToolbarPosition();p.applyToolbarHidden();return 1})()' % (P,json.dumps(keep)))
print("RESULT", sum(ok for _,ok in results), "/", len(results))
