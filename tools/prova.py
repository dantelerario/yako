#!/usr/bin/env python3
"""Banco di prova di Yakō: apre il gioco in Chrome senza finestra e lo misura.

Preparazione, una volta sola, dentro tools/ (node_modules non va nel repo):
  npm i three@0.180.0 peerjs@1.5.4 ; pip install playwright
Uso, dalla radice del repo:
  python3 tools/prova.py avvio       parte, memoria di picco, errori
  python3 tools/prova.py modi        tutte le modalità e i lavori in città, errori e una foto ciascuno
  python3 tools/prova.py difficolta  come si piazza lo stesso pilota medio ai tre livelli (4 semi, 16 piste, 10-15 minuti)
  python3 tools/prova.py auto        giro migliore di ogni mezzo su 6 piste
  python3 tools/prova.py fuori       chi butta fuori chi, rallentamenti non dovuti, ingorghi
  python3 tools/prova.py memoria     24 gare di fila: le geometrie non devono crescere
  python3 tools/prova.py terreno     il terreno non deve coprire la strada
  python3 tools/prova.py menu        la camera del menu non deve finire sotto terra
  python3 tools/prova.py pad         gamepad e frecce nei menu, Start apre e chiude la pausa
  python3 tools/prova.py telefono    sovrapposizioni fra tasti e scritte su tre schermi
Con __YAKO_TEST il ciclo di disegno è fermo: si avanza con YAKO.step(dt) e si disegna con YAKO.draw(dt).
All'inizio di una scena la camera fa una carrellata: prima di una foto servono snap = true e tr = null.
Il giocatore non è racers[0] (parte in fondo): si cerca con r.v === YAKO.player.
"""
import functools, http.server, json, os, shutil, statistics as st, sys, threading, time
from playwright.sync_api import sync_playwright

QUI = os.path.dirname(os.path.abspath(__file__)); RADICE = os.path.dirname(QUI); NM = os.path.join(QUI, 'node_modules'); FOTO = os.path.join(QUI, 'foto')
CHROME = os.environ.get('CHROME') or shutil.which('google-chrome') or shutil.which('chromium')
ARGS = ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required', '--js-flags=--expose-gc', '--enable-precise-memory-info']

class Muto(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass

def servi():
    s = http.server.ThreadingHTTPServer(('127.0.0.1', 0), functools.partial(Muto, directory=RADICE))
    threading.Thread(target=s.serve_forever, daemon=True).start(); return f'http://127.0.0.1:{s.server_port}/'

def pagina(b, url, w=640, h=360, prova=True, script='', **kw):
    c = b.new_context(viewport={'width': w, 'height': h}, service_workers='block', **kw)
    def rete(r):
        u = r.request.url; js = {'content-type': 'text/javascript', 'access-control-allow-origin': '*'}
        if 'three@' in u: return r.fulfill(path=f"{NM}/three/build/{u.split('/build/')[1]}", headers=js)
        if 'peerjs@' in u: return r.fulfill(path=f'{NM}/peerjs/dist/peerjs.min.js', headers=js)
        return r.abort()
    c.route(lambda u: not u.startswith('http://127.0.0.1'), rete); c.add_init_script(('self.__YAKO_TEST=1;' if prova else '') + script)
    g = c.new_page(); g.errori = []
    g.on('pageerror', lambda e: g.errori.append(str(e))); g.on('console', lambda m: g.errori.append(m.text) if m.type == 'error' and 'ERR_' not in m.text else None)
    g.goto(url)
    if prova: g.wait_for_function('self.YAKO&&YAKO.G.state==="menu"', timeout=240000); g.evaluate('()=>{YAKO.sound.init=()=>{}}')
    else: g.wait_for_selector('#modes:not([hidden])', timeout=240000)
    return g

PISTE = "()=>YAKO.api.CUPS.find(c=>c.id==='notte').tracks"
# una gara intera col giocatore guidato dal computer a bravura fissa ('media'): cambia solo il livello dei rivali
GARA = '''async([t,diff,seed,num,veh,traps])=>{const Y=YAKO;Y.save.car=veh;if(!Y.save.own.includes(veh))Y.save.own.push(veh);Y.startRace({mode:'gara',track:t,rev:false,laps:0,diff,num,split:false,seed,traps});await new Promise(r=>setTimeout(r,40));
const R=Y.G.race,me=R.racers.find(r=>r.v===Y.player),d=R.o.diff;if(num>1)R.o.diff='media';me.ai=R.brain(me,me.k);R.o.diff=d;me.kind='ai';let cadute=0,mie=0,altrui=0,soli=0,finti=0,ingorgo=0,n=0,att=[];
const f=R.cb.fall;R.cb.fall=r=>{cadute++;f(r)};const o=Y.ram.cb.out;Y.ram.cb.out=(r,by,h)=>{if(by===me)mie++;else{if(by)altrui++;else soli++;att.push([n,Y.reflex.cut,Y.reflex.on])}o(r,by,h);if(by!==me&&!Y.reflex.on&&Y.reflex.cut>att[att.length-1][1])finti++};
while(!Y.G.over&&n<54000){Y.step(1/60);n++;if(R.time>6&&n%6===0){const S=R.racers.filter(r=>!r.out&&Math.abs(r.v.speed)<5);if(S.some(a=>S.filter(b=>Math.hypot(a.v.pos.x-b.v.pos.x,a.v.pos.z-b.v.pos.z)<18).length>=4))ingorgo+=0.1}}
Y.ram.cb.out=o;return {t,diff,pos:me.pos,giro:me.best,cadute,mie,altrui,soli,finti,ingorgo:+ingorgo.toFixed(1)}}'''

def avvio(b, u):
    for nome, kw in (('computer', {}), ('telefono', dict(has_touch=True, is_mobile=True, device_scale_factor=2))):
        g = pagina(b, u, 844, 390, script='self.__mx=0;setInterval(()=>{self.__mx=Math.max(self.__mx,performance.memory.usedJSHeapSize)},5);', **kw)
        m = g.evaluate('Math.round(Math.max(__mx,performance.memory.usedJSHeapSize)/1e6)'); g.evaluate('gc()'); print(nome, 'picco', m, 'MB, dopo pulizia', g.evaluate('Math.round(performance.memory.usedJSHeapSize/1e6)'), 'MB, errori', g.errori); g.context.close()

def modi(b, u):
    os.makedirs(FOTO, exist_ok=True); g = pagina(b, u, 1280, 720)
    fermo = '()=>{const w=YAKO.views()[0];w.snap=true;w.tr=null;delete w.intro;for(let i=0;i<8;i++){YAKO.step(1/60);YAKO.draw(1/60)}}'
    for m, t in (('gara', 'edo'), ('campionato', 'denki'), ('inseguimento', 'lanterne'), ('derapata', 'xgiostra'), ('accelerazione', 'dviale'), ('streetx', 'xporto'), ('duello', 'tengu'), ('furia', 'fabbrica'), ('cronometro', 'ryu')):
        g.evaluate("([m,t])=>YAKO.startRace({mode:m,track:t,rev:false,laps:0,diff:'media',num:6,split:false,seed:5})", [m, t]); time.sleep(.3)
        g.evaluate("()=>{YAKO.G.race.racers.find(r=>r.v===YAKO.player).kind='ai';for(let i=0;i<960;i++)YAKO.step(1/60)}"); g.evaluate(fermo); time.sleep(.6); g.screenshot(path=f'{FOTO}/{m}.png'); print(m, g.evaluate('YAKO.G.state'), g.errori)
    for j in ('consegne', 'taxi', 'pattuglia', 'libera'):
        g.evaluate('j=>YAKO.startCity(j)', j); time.sleep(.3); g.evaluate('()=>{for(let i=0;i<600;i++)YAKO.step(1/60)}'); g.evaluate(fermo); time.sleep(.6); g.screenshot(path=f'{FOTO}/{j}.png'); print(j, g.evaluate('YAKO.G.state'), g.errori)

def difficolta(b, u, semi=4, piste=None):
    g = pagina(b, u); L3 = ('facile', 'media', 'difficile'); W = []
    for t in piste or g.evaluate(PISTE):
        L = [g.evaluate(GARA, [t, d, s, 6, 'kuroi', True]) for d in L3 for s in range(1, semi + 1)]; W += L
        print(f'{t:10s} cadute per gara', [round(st.mean(r['cadute'] for r in L if r['diff'] == d), 1) for d in L3], flush=True)
    for d in L3: L = [r for r in W if r['diff'] == d]; print(f"{d:10s} gare {len(L)}  vittorie {sum(r['pos'] == 1 for r in L)}  posto medio {st.mean(r['pos'] for r in L):.2f}  cadute per gara {st.mean(r['cadute'] for r in L):.1f}")

def auto(b, u):
    g = pagina(b, u); V = ['kuroi', 'mame', 'taxi', 'tofu', 'kaze', 'kappa', 'yatai', 'oni', 'raijin', 'bus', 'kage', 'zero']; S = {v: [] for v in V}
    for t in ('denki', 'torii', 'tengu', 'shio', 'anello', 'lanterne'):
        L = {v: g.evaluate(GARA, [t, 'difficile', 7, 1, v, False])['giro'] for v in V}; m = min(L.values())
        for v in V: S[v].append(L[v] / m)
    for v, l in sorted(S.items(), key=lambda q: st.mean(q[1])): print(f'{v:8s} distacco medio dal più veloce {100 * (st.mean(l) - 1):.1f}%')

def fuori(b, u, semi=2):
    g = pagina(b, u); W = [g.evaluate(GARA, [t, 'media', s, n, 'kuroi', True]) for t in ('denki', 'torii', 'kasumi', 'molo', 'luna', 'lanterne', 'fabbrica', 'tengu', 'jigoku') for n in (6, 8) for s in range(1, semi + 1)]
    print(f"gare {len(W)}  fuori per gara: per mano del giocatore {st.mean(r['mie'] for r in W):.1f}, fra rivali {st.mean(r['altrui'] for r in W):.1f}, da soli nella propria trappola {st.mean(r['soli'] for r in W):.1f}  rallentamenti senza il giocatore {sum(r['finti'] for r in W)}  gare con ingorgo {sum(r['ingorgo'] > 0 for r in W)}")

def memoria(b, u):
    g = pagina(b, u, 320, 180)
    for k in range(4):
        for t in ('denki', 'tengu', 'luna', 'yuki', 'shio', 'jigoku'): g.evaluate("t=>YAKO.startRace({mode:'gara',track:t,rev:false,laps:0,diff:'media',num:6,split:false,seed:5})", t); time.sleep(.15); g.evaluate('()=>{for(let i=0;i<30;i++){YAKO.step(1/60);if(i%10==0)YAKO.draw(1/60)}}')
        g.evaluate('gc()'); print('giro', k + 1, 'geometrie', g.evaluate('YAKO.renderer.info.memory.geometries'), 'MB', g.evaluate('Math.round(performance.memory.usedJSHeapSize/1e6)'))

def terreno(b, u):
    g = pagina(b, u, 320, 180); print('[punti, coperti, metri]', g.evaluate('''()=>{const Y=YAKO,H=Y.THREE,out={},ray=new H.Raycaster(),L=Y.land();ray.layers.enableAll();for(const id of ['tengu','yuki','shio','tanada','jigoku','ryu','anello']){const T=Y.getTrack(id,false),M=T.main;let n=0,bad=0,w=0;for(let s=0;s<T.len;s+=12){const c=M.sample(s);if(s%120===0)L.update(c.x,c.z,300,99);const near=[];for(const t of L.tiles.values())if(Math.hypot(t.x-c.x,t.z-c.z)<170)for(const o of t.list)if(o.material===L.tm)near.push(o);const i=M.at(Math.round(s/M.ds));for(const f of [-.9,-.5,0,.5,.9]){const p=M.sample(s,f*M.w[i]);ray.set(new H.Vector3(p.x,p.y+40,p.z),new H.Vector3(0,-1,0));ray.far=39.95;const h=ray.intersectObjects(near,false)[0];n++;if(h){bad++;w=Math.max(w,40-h.distance)}}}out[id]=[n,bad,+w.toFixed(2)]}return out}'''))

def menu(b, u):
    g = pagina(b, u, 320, 180); print('altezza minima della camera sul terreno, metri:', g.evaluate('()=>{const Y=YAKO,v=Y.views()[0];let m=1e9,at=null;for(let i=0;i<60*112;i++){Y.step(1/60);if(i%6===0){Y.draw(0.1);const c=v.cam.position,h=c.y-Y.terrain(c.x,c.z);if(h<m){m=h;at=[c.x,c.y,c.z].map(Math.round)}}}return [+m.toFixed(2),at]}'))

def pad(b, u):
    g = pagina(b, u, 400, 240, prova=False, script="(()=>{const B=Array.from({length:17},()=>({pressed:false,value:0})),p={connected:true,axes:[0,0,0,0],buttons:B,index:0,id:'finto'};navigator.getGamepads=()=>[p];self.__t=(i,v)=>{B[i].pressed=v;B[i].value=v?1:0}})();")
    qui = lambda: g.evaluate("(document.activeElement?.textContent||'').trim().slice(0,20)"); pausa = lambda: g.evaluate("!document.getElementById('pause').hidden")
    def tocca(i): g.evaluate('i=>__t(i,true)', i); time.sleep(1.2); g.evaluate('i=>__t(i,false)', i); time.sleep(1)
    time.sleep(1); print('fuoco', qui()); g.keyboard.press('ArrowDown'); print('dopo freccia giù', qui()); tocca(13); print('dopo croce giù', qui())
    g.evaluate("document.querySelector('[data-to=race]').click()"); time.sleep(1); g.evaluate("document.getElementById('rGo').click()"); time.sleep(9); tocca(9); print('Start: pausa', pausa()); tocca(9); print('Start di nuovo: pausa', pausa(), '(deve essere False)')
    # ogni schermata: la croce deve muovere la selezione, B deve tornare indietro
    su = lambda: g.evaluate("[...document.querySelectorAll('.over,.scr')].filter(e=>!e.hidden).map(e=>e.id).pop()")
    def colpo(i): g.evaluate('i=>__t(i,true)', i); time.sleep(.18); g.evaluate('i=>__t(i,false)', i); time.sleep(.25)
    colpo(9); time.sleep(.8)
    for b in ('bOpts', 'bCars', 'bDiary', 'bHelp'):
        g.evaluate("b=>document.getElementById(b).click()", b); time.sleep(.3); s0 = su(); L = []
        for i in (13, 13, 15, 13, 12, 14): colpo(i); L.append(qui())
        colpo(1); print(s0, 'posizioni diverse', len(set(L)), 'poi B:', su(), '(deve essere pause)')
    g.evaluate("document.getElementById('bQuit').click()"); time.sleep(1.5)
    for k in ('race', 'carriera', 'online', 'city', 'cars', 'opts'):
        g.evaluate("k=>document.querySelector('[data-to='+k+']').click()", k); time.sleep(.4); s0 = su(); L = []
        for i in (13, 15, 13, 13, 14, 12): colpo(i); L.append(qui())
        colpo(1); print(s0, 'posizioni diverse', len(set(L)), 'poi B:', su(), '(deve essere home)')
    print('errori', g.errori)

def telefono(b, u):
    os.makedirs(FOTO, exist_ok=True); g = pagina(b, u, 844, 390, has_touch=True, is_mobile=True, device_scale_factor=2); g.evaluate("()=>{YAKO.save.set.steer='leva';YAKO.save.tips.pads=9}")
    for w, h in ((844, 390), (667, 375), (390, 844)):
        g.set_viewport_size({'width': w, 'height': h})
        for scena in ("YAKO.startCity('consegne')", "YAKO.startRace({mode:'gara',track:'denki',rev:false,laps:0,diff:'media',num:6,split:false,seed:5})"):
            g.evaluate('()=>{' + scena + '}'); time.sleep(.5); g.evaluate('()=>{for(let i=0;i<360;i++){YAKO.step(1/60);if(i%60==0)YAKO.draw(1/60)}}'); time.sleep(1.6); g.evaluate('YAKO.draw(1/60)'); k = 'citta' if 'City' in scena else 'gara'; g.screenshot(path=f'{FOTO}/tel_{w}_{k}.png')
            print(w, h, k, g.evaluate('''()=>{const R=[...document.querySelectorAll('#touch button,#touch .leva,#hud .box,#hud>*')].filter(e=>e.offsetParent!==null&&getComputedStyle(e).opacity>0.05&&(e.textContent.trim()||e.tagName==='CANVAS')&&e.getBoundingClientRect().width>4).map(e=>[e.id||e.className||e.dataset.press,e.getBoundingClientRect(),e]),o=[];for(let i=0;i<R.length;i++)for(let j=i+1;j<R.length;j++){if(R[i][2].contains(R[j][2])||R[j][2].contains(R[i][2]))continue;const a=R[i][1],c=R[j][1],w=Math.min(a.right,c.right)-Math.max(a.left,c.left),h=Math.min(a.bottom,c.bottom)-Math.max(a.top,c.top);if(w>6&&h>6)o.push([R[i][0],R[j][0],Math.round(w),Math.round(h)])}return o}'''))

if __name__ == '__main__':
    P = {f.__name__: f for f in (avvio, modi, difficolta, auto, fuori, memoria, terreno, menu, pad, telefono)}
    if len(sys.argv) < 2 or sys.argv[1] not in P: sys.exit(__doc__)
    with sync_playwright() as p: b = p.chromium.launch(executable_path=CHROME, args=ARGS); P[sys.argv[1]](b, servi()); b.close()