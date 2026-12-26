#!/usr/bin/env python3
"""Banco di prova di Yakō: apre il gioco in Chrome senza finestra e lo misura.

Preparazione, una volta sola, dentro tools/ (node_modules non va nel repo):
  npm i three@0.180.0 peerjs@1.5.4 peer ; pip install playwright
Uso, dalla radice del repo:
  python3 tools/prova.py avvio       parte, memoria di picco, errori
  python3 tools/prova.py modi        tutte le modalità e i lavori in città, errori e una foto ciascuno
  python3 tools/prova.py difficolta  come si piazza lo stesso pilota medio ai quattro livelli (4 semi, 16 piste, 15-20 minuti)
  (SEMI=2 davanti al comando dimezza le gare di difficolta)
  python3 tools/prova.py stile       il carattere di ogni rivale, misurato in gara
  python3 tools/prova.py auto        giro migliore di ogni mezzo su 10 piste, classi, effetto dell'officina
  python3 tools/prova.py fuori       chi butta fuori chi, rallentamenti non dovuti, ingorghi (36 gare)
  (per gli ingorghi 36 gare non bastano: SEMI=12 davanti al comando ne corre 216, in 10 minuti)
  python3 tools/prova.py memoria     24 gare di fila: le geometrie non devono crescere
  python3 tools/prova.py terreno     il terreno non deve coprire la strada
  python3 tools/prova.py menu        la camera del menu non deve finire sotto terra
  python3 tools/prova.py pad         gamepad e frecce nei menu, Start apre e chiude la pausa
  python3 tools/prova.py telefono    sovrapposizioni fra tasti e scritte su tre schermi
  python3 tools/prova.py online      tre giocatori in una stanza vera, su un server PeerJS locale
  python3 tools/prova.py rientro     chi cade o ricarica rientra in gara; l'host se ne va e la stanza si riapre
  python3 tools/prova.py musica      nodi audio vivi dopo 5 minuti di Cronometro in montagna, scelta dei brani (MINUTI=1 accorcia)
  python3 tools/prova.py prima       la prima corsa guidata, su computer e telefono
  python3 tools/prova.py tasti       cambiare i tasti, usarli in gara, rimetterli; il turbo tenuto al traguardo non salta la classifica
  python3 tools/prova.py salvataggi  esporta, importa, file rovinati
Con __YAKO_TEST il ciclo di disegno è fermo: si avanza con YAKO.step(dt) e si disegna con YAKO.draw(dt).
All'inizio di una scena la camera fa una carrellata: prima di una foto servono snap = true e tr = null.
Il giocatore non è racers[0] (parte in fondo): si cerca con r.v === YAKO.player.
"""
import functools, http.server, json, os, shutil, statistics as st, subprocess, sys, threading, time
from playwright.sync_api import sync_playwright

QUI = os.path.dirname(os.path.abspath(__file__)); RADICE = os.path.dirname(QUI); NM = os.path.join(QUI, 'node_modules'); FOTO = os.path.join(QUI, 'foto')
CHROME = os.environ.get('CHROME') or shutil.which('google-chrome') or shutil.which('chromium')
ARGS = ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required', '--js-flags=--expose-gc', '--enable-precise-memory-info',
        '--allow-loopback-in-peer-connection', '--disable-features=WebRtcHideLocalIpsWithMdns']

class Muto(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass

def servi():
    s = http.server.ThreadingHTTPServer(('127.0.0.1', 0), functools.partial(Muto, directory=RADICE))
    threading.Thread(target=s.serve_forever, daemon=True).start(); return f'http://127.0.0.1:{s.server_port}/'

def pagina(b, url, w=640, h=360, prova=True, script='', nuovo=False, **kw):  # nuovo: chi apre il gioco per la prima volta
    c = b.new_context(viewport={'width': w, 'height': h}, service_workers='block', **kw)
    def rete(r):
        u = r.request.url; js = {'content-type': 'text/javascript', 'access-control-allow-origin': '*'}
        if 'three@' in u: return r.fulfill(path=f"{NM}/three/build/{u.split('/build/')[1]}", headers=js)
        if 'peerjs@' in u: return r.fulfill(path=f'{NM}/peerjs/dist/peerjs.min.js', headers=js)
        return r.abort()
    c.route(lambda u: not u.startswith('http://127.0.0.1'), rete); c.add_init_script(('self.__YAKO_TEST=1;' if prova else '') + ('' if nuovo else "if(!localStorage.getItem('yako.v1'))localStorage.setItem('yako.v1','{\"intro\":1}');") + script)
    g = c.new_page(); g.errori = []
    g.on('pageerror', lambda e: g.errori.append(str(e))); g.on('console', lambda m: g.errori.append(m.text) if m.type == 'error' and 'ERR_' not in m.text else None)
    g.goto(url)
    if prova: g.wait_for_function('self.YAKO&&YAKO.G.state==="menu"', timeout=240000); g.evaluate('()=>{YAKO.sound.init=()=>{}}')
    else: g.wait_for_selector('#modes:not([hidden])', timeout=240000)
    return g

PISTE = "()=>YAKO.api.CUPS.find(c=>c.id==='notte').tracks"
# una gara intera col giocatore guidato dal computer a bravura fissa ('media'): cambia solo il livello dei rivali
GARA = '''async([t,diff,seed,num,veh,traps])=>{const Y=YAKO;Y.save.car=veh;if(!Y.save.own.includes(veh))Y.save.own.push(veh);Y.startRace({mode:'gara',track:t,rev:false,laps:0,diff,num,split:false,seed,traps});await new Promise(r=>setTimeout(r,40));
const R=Y.G.race,me=R.racers.find(r=>r.v===Y.player),d=R.o.diff;if(num>1)R.o.diff='prova';me.ai=R.brain(me,me.k);R.o.diff=d;me.kind='ai';let cadute=0,mie=0,altrui=0,soli=0,finti=0,ingorgo=0,n=0,att=[];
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

def difficolta(b, u, semi=int(os.environ.get('SEMI', 4)), piste=None):
    g = pagina(b, u); L3 = ('facile', 'media', 'dura', 'difficile'); W = []
    for t in piste or g.evaluate(PISTE):
        L = [g.evaluate(GARA, [t, d, s, 6, 'kuroi', True]) for d in L3 for s in range(1, semi + 1)]; W += L
        print(f'{t:10s} cadute per gara', [round(st.mean(r['cadute'] for r in L if r['diff'] == d), 1) for d in L3], flush=True)
    for d in L3: L = [r for r in W if r['diff'] == d]; print(f"{d:10s} gare {len(L)}  vittorie {sum(r['pos'] == 1 for r in L)}  posto medio {st.mean(r['pos'] for r in L):.2f}  cadute per gara {st.mean(r['cadute'] for r in L):.1f}")

def stile(b, u):
    """Un numero per ogni tratto di carattere, misurato in gara: chi guida in modo riconoscibile deve staccarsi dalla media."""
    J = '''async([t,seed])=>{const Y=YAKO;Y.save.car='kuroi';Y.startRace({mode:'gara',track:t,rev:false,laps:0,diff:'dura',num:8,split:false,seed,traps:true});await new Promise(r=>setTimeout(r,40));
const R=Y.G.race,T=R.track,M=T.main,me=R.racers.find(r=>r.v===Y.player),d=R.o.diff;R.o.diff='prova';me.ai=R.brain(me,me.k);R.o.diff=d;me.kind='ai';const S={};let n=0;
const g=r=>S[r.name]??={n:0,curva:[0,0],dritto:[0,0],stretto:[0,0],ponte:[0,0],spinte:0,trappole:0,sorpassi:0,porta:[0,0],deriva:0,scia:[0,0],turbo:0,giriTurbo:0,sbanda:[0,0],pos:0};
const sp=R.spring.bind(R);R.spring=r=>{g(r).trappole++;return sp(r)};let ord=null;const bu=R.cb.bump;R.cb.bump=(a,c,k)=>{if(R.time>20){const w=(M.closedDelta(a.s,c.s)<0?a:c);if(n-(w.lb||-99)>30)g(w).spinte++;w.lb=n}bu(a,c,k)};
while(!Y.G.over&&n<30000){Y.step(1/60);n++;if(n%6||R.time<20)continue;const L=R.racers.filter(r=>!r.out&&!r.finish&&r.v.W);
for(const r of L){const s=g(r),W=r.v.W,i=W.i,k=T.kap[i],v=r.v.speed;s.n++;if(r.ko>0||W.cut)continue;if(k>.016){s.curva[0]+=v;s.curva[1]++}if(k<.003){s.dritto[0]+=v;s.dritto[1]++}if(M.w[i]<4.6){s.stretto[0]+=v;s.stretto[1]++}if(M.br[i]){s.ponte[0]+=v;s.ponte[1]++}
const a=Math.abs(Math.atan2(r.v.vel.x*Math.cos(r.v.yaw)-r.v.vel.z*Math.sin(r.v.yaw),Math.max(4,v)));if(a>.22&&v>9)s.deriva++;const off=W.d-T.off[i];if(k<.01){s.sbanda[0]+=Math.abs(off-(r.pd??off));s.sbanda[1]++}r.pd=off;
if(r.v.boosting){s.turbo++;if(!r.pb)s.giriTurbo++}r.pb=r.v.boosting;
for(const o of L){if(o===r)continue;const e=M.closedDelta(o.s,r.s),l=o.v.W.d-W.d;if(e>6&&e<34){s.scia[1]++;if(Math.abs(l)<1.3)s.scia[0]++}if(e<-5&&e>-26&&k<.012){s.porta[1]++;if(Math.abs(l)<1.2)s.porta[0]++}}}
const now=L.slice().sort((a,b)=>b.prog-a.prog).map(r=>r.name);if(ord)for(const r of L){const a=ord.indexOf(r.name),b=now.indexOf(r.name);if(a>=0&&b>=0&&b<a)g(r).sorpassi+=a-b}ord=now}
for(const r of R.racers)g(r).pos=r.pos;return S}'''
    g = pagina(b, u, 320, 180); A = {}
    # da soli in pista, tutti con la stessa auto: qui si vede solo la mano di chi guida
    SOLO = '''async([t,name])=>{const Y=YAKO;Y.save.car='kuroi';Y.startRace({mode:'gara',track:t,rev:false,laps:0,diff:'dura',num:1,split:false,seed:5,traps:false});await new Promise(r=>setTimeout(r,40));const R=Y.G.race,T=R.track,M=T.main,me=R.racers[0];me.name=name;me.ai=R.brain(me,0);me.name='Tu';me.kind='ai';
const s={curva:[0,0],dritto:[0,0],stretto:[0,0],ponte:[0,0],deriva:[0,0],frena:[0,0],turbo:[0,0]};let n=0,pb=0;const q=(k,v)=>{s[k][0]+=v;s[k][1]++};while(!Y.G.over&&n<30000){Y.step(1/60);n++;const W=me.v.W;if(n%6||R.time<6||!W)continue;const i=W.i,k=T.kap[i],v=me.v.speed;if(k>.016)q('curva',v);if(k<.003)q('dritto',v);if(M.w[i]<5)q('stretto',v);if(M.br[i])q('ponte',v);
const a=Math.abs(Math.atan2(me.v.vel.x*Math.cos(me.v.yaw)-me.v.vel.z*Math.sin(me.v.yaw),Math.max(4,v)));q('deriva',a>.22&&v>9?100:0);if(me.v.boosting){s.turbo[0]+=.1;if(!pb)s.turbo[1]++}pb=me.v.boosting}return {s,giro:me.best}}'''
    N = ['Tu', 'Goro', 'Akane', 'Mika', 'Ryo', 'Signora Kato', 'Ispettore Oba', 'Nadia', 'Sora', 'Tetsuo K.', 'Hana', 'Jiro']; B = {n: {} for n in N}
    for t in ('denki', 'lanterne', 'tengu', 'ryu', 'yuki'):
        L = {n: g.evaluate(SOLO, [t, n]) for n in N}
        for n in N:
            for k, (x, y) in L[n]['s'].items():
                if y > 3: B[n].setdefault(k, []).append(100 * (x / y / st.mean(L[z]['s'][k][0] / max(1, L[z]['s'][k][1]) for z in N) - 1) if k in ('curva', 'dritto', 'stretto', 'ponte') else x / y)
            B[n].setdefault('giro', []).append(100 * (L[n]['giro'] / st.mean(L[z]['giro'] for z in N) - 1))
    H = ['curva', 'dritto', 'stretto', 'ponte', 'deriva', 'turbo', 'giro']; print('da soli, % sulla media di tutti; deriva % del tempo, turbo secondi di fila'); print(' ' * 14 + ''.join(f'{k:>9s}' for k in H))
    for n in N: print(f'{n:14s}' + ''.join(f"{st.mean(B[n].get(k, [0])):9.1f}" for k in H))
    for t in ('denki', 'torii', 'edo', 'lanterne', 'tengu', 'yuki', 'ryu', 'anello'):
        for s in (1, 2, 3):
            S = g.evaluate(J, [t, s]); m = lambda k: st.mean([q[k][0] / q[k][1] for q in S.values() if q[k][1] > 5] or [1])
            for n, q in S.items():
                a = A.setdefault(n, {}); add = lambda k, x: a.setdefault(k, []).append(x)
                for k in ('curva', 'dritto', 'stretto', 'ponte', 'sbanda'):
                    if q[k][1] > 5: add(k, 100 * (q[k][0] / q[k][1] / m(k) - 1))
                for k in ('porta', 'scia'):
                    if q[k][1] > 20: add(k, 100 * q[k][0] / q[k][1])
                add('spinte', 600 * q['spinte'] / max(1, q['n'])); add('deriva', 100 * q['deriva'] / max(1, q['n']))
                add('trappole', q['trappole']); add('sorpassi', q['sorpassi']); add('turbo s', q['turbo'] / 10 / max(1, q['giriTurbo'])); add('posto', q['pos'])
    K = ['curva', 'dritto', 'stretto', 'ponte', 'sbanda', 'spinte', 'porta', 'deriva', 'scia', 'trappole', 'sorpassi', 'turbo s', 'posto']
    print('primi cinque: % sulla media della gara; spinte al minuto; porta: % del tempo davanti a chi lo segue; deriva: % del tempo; scia: % del tempo dietro a chi ha davanti'); print(' ' * 14 + ''.join(f'{k:>9s}' for k in K))
    for n in sorted(A): print(f'{n:14s}' + ''.join(f"{st.mean(A[n].get(k, [0])):9.1f}" for k in K), len(A[n]['posto']))

def auto(b, u):
    """Giro migliore dello stesso pilota: prima ogni mezzo di serie, poi tutti preparati per la classe A, poi la Kuroi con l'officina."""
    J = '''async([t,veh,cls,up])=>{const Y=YAKO,C=await import('./js/classes.js'),prep=up?C.rate(veh,up).prep:cls?C.fit(veh,cls,.5,true):null;const g=[{name:'Tu',veh,sig:'0000000',paint:0xffffff,neon:0xffffff,skin:null,id:'me',kind:'human',prep}];
Y.startRace({mode:'gara',track:t,rev:false,laps:0,diff:'difficile',num:1,split:false,seed:7,traps:false,grid:g});await new Promise(r=>setTimeout(r,40));const R=Y.G.race,me=R.racers[0];me.ai=R.brain(me,0);me.kind='ai';let n=0;while(!Y.G.over&&n<54000){Y.step(1/60);n++}return me.best}'''
    g = pagina(b, u, 320, 180); V = ['kuroi', 'mame', 'taxi', 'tofu', 'kaze', 'kappa', 'yatai', 'oni', 'raijin', 'bus', 'kage', 'zero']; T = ('denki', 'torii', 'tengu', 'shio', 'anello', 'lanterne', 'edo', 'ryu', 'kasumi', 'yuki')
    base = {t: g.evaluate(J, [t, 'zero', None, None]) for t in T}
    def giro(v, cls=None, up=None):  # media e mediana insieme: una pista storta non deve decidere la classe
        L = [100 * (g.evaluate(J, [t, v, cls, up]) / base[t] - 1) for t in T]; return (st.mean(L) + st.median(L)) / 2
    D = {v: giro(v) for v in V}; K = {v: g.evaluate("async v=>{const C=await import('./js/classes.js');return [C.rate(v).cls,C.LAP[v]]}", v) for v in V}
    for v in sorted(V, key=D.get): print(f'{v:8s} classe {K[v][0]}  distacco dal riferimento {D[v]:5.1f}%  scritto in classes.js {K[v][1]}')
    for c in 'SABC':
        L = [D[v] for v in V if K[v][0] == c]; print(f'classe {c}: {len(L)} mezzi, differenza fra il migliore e il peggiore {max(L) - min(L):.1f}%')
    L = {v: giro(v, 'A') for v in V}; print(f"preparati per la classe A: differenza {max(L.values()) - min(L.values()):.1f}%  " + ' '.join(f'{v} {x:.1f}' for v, x in sorted(L.items(), key=lambda q: q[1])))
    for e, t, c in ((1, 0, 0), (1, 1, 1), (2, 2, 2), (3, 3, 3)):
        up = {'engine': e, 'tyres': t, 'cell': c}; print('Kuroi con motore, gomme, cella', e, t, c, 'classe', g.evaluate("async u=>(await import('./js/classes.js')).rate('kuroi',u).cls", up), f"distacco {giro('kuroi', None, up):.1f}%")

def fuori(b, u, semi=int(os.environ.get('SEMI', 2))):
    g = pagina(b, u); W = [g.evaluate(GARA, [t, 'media', s, n, 'kuroi', True]) for t in ('denki', 'torii', 'kasumi', 'molo', 'luna', 'lanterne', 'fabbrica', 'tengu', 'jigoku') for n in (6, 8) for s in range(1, semi + 1)]
    print(f"gare {len(W)}  fuori per gara: per mano del giocatore {st.mean(r['mie'] for r in W):.1f}, fra rivali {st.mean(r['altrui'] for r in W):.1f}, da soli nella propria trappola {st.mean(r['soli'] for r in W):.1f}  rallentamenti senza il giocatore {sum(r['finti'] for r in W)}  gare con ingorgo {sum(r['ingorgo'] > 0 for r in W)}, secondi in tutto {sum(r['ingorgo'] for r in W):.0f}")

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

# ---- partite online: un server PeerJS qui dentro e più pagine che corrono davvero insieme
PEER = "self.__YAKO_PEER={host:'127.0.0.1',port:9100,path:'/',secure:false};{const q=performance.now.bind(performance);performance.now=()=>q()*%g}"
CORRI = '''()=>{if(self.__giro)return;const Y=YAKO;let t=performance.now();self.__giro=setInterval(()=>{const q=performance.now();let d=Math.min(0.5,(q-t)/1000);t=q;
const R=Y.G.race,me=R&&R.racers.find(r=>r.v===Y.player);if(me&&!me.ai&&!Y.G.over){me.ai=R.brain(me,me.k);me.kind='ai'}for(;d>1e-4;d-=1/60)Y.step(Math.min(d,1/60))},12)}'''
VISTA = '''()=>{const R=YAKO.G.race;return {stato:YAKO.G.state,fine:!!YAKO.G.over,t:R?+R.time.toFixed(1):null,ruolo:YAKO.net.role,io:YAKO.net.me,
auto:R?R.racers.map(r=>[r.id,r.name,r.v.kind,+(r.v.S.v).toFixed(2),+(r.v.S.g).toFixed(2),r.lap,+(r.finish||0).toFixed(1),r.isAI?'pc':'']):[]}}'''
class Stanza:
    def __init__(self, b, u, nomi, k=1):
        self.p = subprocess.Popen(['node', os.path.join(QUI, 'peer.mjs'), '9100'], stdout=subprocess.PIPE); self.p.stdout.readline(); self.b, self.u, self.k = b, u, k
        self.g = [self.entra(n) for n in nomi]; h = self.g[0]; h.evaluate('()=>YAKO.menus.host()'); h.wait_for_function('YAKO.net.role==="host"'); self.codice = h.evaluate('YAKO.net.code')
        for g in self.g[1:]: self.siedi(g)
    def entra(self, nome):
        n, v = nome; g = pagina(self.b, self.u, 320, 180, script=PEER % self.k)
        g.evaluate('([n,v])=>{YAKO.save.name=n;YAKO.save.car=v;if(!YAKO.save.own.includes(v))YAKO.save.own.push(v)}', [n, v]); return g
    def siedi(self, g): g.evaluate('c=>YAKO.menus.join(c)', self.codice); g.wait_for_function('YAKO.net.role==="guest"')
    def via(self, **s):
        h = self.g[0]; h.evaluate('s=>{Object.assign(YAKO.menus.lset,s);YAKO.menus.push();}', s); time.sleep(1.2); [g.evaluate(CORRI) for g in self.g]; h.evaluate('()=>document.getElementById("lGo").click()')
        for g in self.g: g.wait_for_function('YAKO.G.race')
    def chiudi(self): self.p.terminate()
def online(b, u):
    s = Stanza(b, u, [('Aiko', 'kuroi'), ('Beni', 'bus'), ('Chiyo', 'zero')], 4)
    try:
        for c in ('libere', 'classe', 'uguali'):
            s.via(track='denki', laps=1, mode='gara', diff='media', ai=5, cars=c, rev=False); time.sleep(1.5); V = [g.evaluate(VISTA) for g in s.g]
            print('\n' + c)
            for g, w in zip(s.g, V): me = next(a for a in w['auto'] if a[0] == w['io']); print('  ', me[1], me[2], 'velocità', me[3], 'tenuta', me[4], [a[2] for a in w['auto']])
            for g in s.g: g.wait_for_function('YAKO.G.over', timeout=300000)
            print('   arrivi', [g.evaluate('()=>[...document.querySelectorAll("#rows tr, #rTable tr")].map(e=>e.textContent.trim().slice(0,40))') for g in s.g][:1]); print('  ', [[(a[1], a[6]) for a in g.evaluate(VISTA)['auto']] for g in s.g][0])
            s.g[0].evaluate('()=>document.getElementById("eNext").click()'); [g.wait_for_function('YAKO.G.state==="menu"') for g in s.g]; time.sleep(1)
        print('errori', [e for g in s.g for e in g.errori][:5])
    finally: s.chiudi()

# chi cade rientra, chi crea la stanza se ne va: dieci situazioni, una dopo l'altra, con la stessa stanza finché c'è
MIA = "()=>{const Y=YAKO,R=Y.G.race,r=R&&R.racers.find(r=>r.v===Y.player);return r?{t:+R.time.toFixed(1),giro:r.lap,metri:Math.round(r.prog),turbo:+r.v.boost.toFixed(2),posto:r.pos,seduto:Y.G.seated}:null}"
SUA = "i=>{const R=YAKO.G.race,r=R&&R.racers.find(r=>r.id===i);return r?{t:+R.time.toFixed(1),giro:r.lap,metri:Math.round(r.prog),pc:r.isAI,lontano:r.v.remote}:null}"
def rientro(b, u):
    s = Stanza(b, u, [('Aiko', 'kuroi'), ('Beni', 'bus'), ('Chiyo', 'zero')], 2); a, be, c = s.g; vai = dict(track='denki', laps=4, mode='gara', diff='media', ai=5, cars='classe', rev=False)
    try:
        s.via(**vai); io = be.evaluate('YAKO.net.me'); be.wait_for_function('YAKO.G.race.time>22', timeout=120000); print('1. prima di ricaricare  ', be.evaluate(MIA)); be.reload(); time.sleep(1.5); print('   intanto, dall’host   ', a.evaluate(SUA, io))
        be.wait_for_function('self.YAKO&&YAKO.G.race&&YAKO.G.seated&&YAKO.net.me', timeout=120000); be.evaluate(CORRI); print('   rientrato            ', be.evaluate(MIA), 'stesso posto', be.evaluate('YAKO.net.me') == io, 'classe', be.evaluate('YAKO.player.S.v.toFixed(2)')); time.sleep(3)
        print('   3 s dopo: lui', be.evaluate(MIA), '\n     host lo vede', a.evaluate(SUA, io), '\n     Chiyo lo vede', c.evaluate(SUA, io))
        be.evaluate('()=>{YAKO.net.c.close()}'); time.sleep(.4); print('2. collegamento caduto: riquadro', be.is_visible('#again'), be.inner_text('#againS'), a.evaluate(SUA, io)); be.wait_for_function('YAKO.net.on&&YAKO.G.race&&YAKO.G.seated&&!YAKO.G.paused&&document.getElementById("again").hidden', timeout=60000); time.sleep(2); print('   rientrato            ', be.evaluate(MIA), a.evaluate(SUA, io))
        c3 = c.evaluate('YAKO.net.me'); c.evaluate("()=>{clearInterval(self.__giro);self.__giro=null;const n=YAKO.net;n.__s=n.c.send;n.c.send=()=>{}}"); time.sleep(4); print('3. pagina congelata: guida il computer', a.evaluate(SUA, c3)); c.evaluate("()=>{YAKO.net.c.send=YAKO.net.__s}"); c.evaluate(CORRI); time.sleep(2); print('   si risveglia         ', c.evaluate(MIA), a.evaluate(SUA, c3))
        if be.evaluate('YAKO.G.over'): print('gara finita troppo presto')
        a.close(); s.g = [be, c]; be.wait_for_selector('#results:not([hidden])', timeout=60000); c.wait_for_selector('#results:not([hidden])', timeout=60000)
        for g in s.g: print('4. l’host se ne va:', g.inner_text('#eTitle'), '|', g.inner_text('#eSub'), '|', g.inner_text('#eNext'), '|', g.evaluate('()=>[...document.querySelectorAll("#rTable tr")].map(e=>e.textContent.slice(0,22))'))
        be.click('#eNext'); c.click('#eNext'); [g.wait_for_function('YAKO.net.on&&YAKO.menus.cur==="lobby"', timeout=60000) for g in s.g]; time.sleep(1.5); print('5. riaperta:', [g.evaluate('()=>[YAKO.net.role,YAKO.net.code,YAKO.net.players.map(p=>p.name),YAKO.net.set.track,YAKO.net.set.laps,YAKO.net.set.cars]') for g in s.g])
        h = next(g for g in s.g if g.evaluate('YAKO.net.role') == 'host'); o = next(g for g in s.g if g is not h); s.g = [h, o]; s.via(**{**vai, 'laps': 1}); h.wait_for_function('YAKO.G.over', timeout=120000); o.wait_for_function('YAKO.G.over', timeout=120000); print('6. nella stanza nuova si corre: arrivati', o.inner_text('#eTitle'))
        h.close(); time.sleep(1.5); print('7. host via a classifica aperta:', o.inner_text('#eNext'), '|', o.inner_text('#eSub')[-60:]); o.click('#eMenu'); time.sleep(1.5); print('   esce:', o.evaluate('[YAKO.G.state,YAKO.menus.cur,YAKO.net.on,localStorage.getItem("yako.seat")]')); s.g = [o]
        o.evaluate('()=>YAKO.menus.host()'); o.wait_for_function('YAKO.net.role==="host"&&YAKO.net.code'); s.codice = o.evaluate('YAKO.net.code'); n = s.entra(('Dai', 'mame')); s.siedi(n); s.g.append(n); time.sleep(1); n.reload(); n.wait_for_function('self.YAKO&&YAKO.net&&YAKO.net.on&&YAKO.menus.cur==="lobby"', timeout=60000); time.sleep(.5); print('8. ricaricato in stanza:', n.evaluate('YAKO.net.players.map(p=>p.name)'))
        n.evaluate('()=>YAKO.menus.back()'); time.sleep(.6); print('9. esce da solo: posti tenuti', o.evaluate('YAKO.net.seats.size'), 'giocatori', o.evaluate('YAKO.net.players.length'), 'da riprendere', n.evaluate('localStorage.getItem("yako.seat")'))
        o.reload(); o.wait_for_function('self.YAKO&&YAKO.G.state==="menu"', timeout=60000); time.sleep(1); print('10. l’host ricarica:', o.inner_text('#eTitle'), '|', o.inner_text('#eSub')); print('errori', [e for g in (o, n) for e in g.errori][:6])
    finally: s.chiudi()

# ---- musica: nodi audio vivi (creati e non ancora staccati), scelta dei brani, reazioni alla gara
CONTA = """{const P=BaseAudioContext.prototype;self.__vivi=0;for(const k of Object.getOwnPropertyNames(P))if(/^create(Gain|Osc|Biquad|BufferSource|Stereo|Delay|Conv|Wave|Dyn|Const)/.test(k)){
const f=P[k];P[k]=function(...a){const n=f.apply(this,a);n.__v=1;self.__vivi++;return n}}const d=AudioNode.prototype.disconnect;AudioNode.prototype.disconnect=function(...a){if(!a.length&&this.__v){this.__v=0;self.__vivi--}return d.apply(this,a)}}"""
def musica(b, u, minuti=float(os.environ.get('MINUTI', 5))):
    g = pagina(b, u, 320, 180, script=CONTA); g.evaluate('()=>{delete YAKO.sound.init;YAKO.api.audio()}'); g.evaluate(CORRI)
    corsa = "([t,m])=>{YAKO.G.champ=null;YAKO.startRace({mode:m,track:t,rev:false,laps:m==='gara'?3:0,diff:'media',num:6,split:false,seed:0})}"
    print('scelta dei brani'); visti = []
    for t in ('denki', 'torii', 'tengu', 'yuki', 'tengu', 'jigoku', 'ryu', 'jigoku', 'denki', 'anello'):
        g.evaluate(corsa, [t, 'gara']); time.sleep(1.2); s = g.evaluate('()=>[YAKO.sound.stationName()[1],YAKO.sound.music.sec]'); print('  ', t, s); visti.append(s[0])
    print('ripetuti di fila', sum(a == b_ for a, b_ in zip(visti, visti[1:])))
    g.evaluate(corsa, ['tengu', 'cronometro']); time.sleep(2); t0 = time.time(); a0 = g.evaluate('YAKO.sound.ctx.currentTime'); top = 0
    while time.time() - t0 < minuti * 60:
        time.sleep(5); n, st, now, nome, live = g.evaluate('()=>[self.__vivi,YAKO.sound.ctx.state,YAKO.sound.ctx.currentTime,YAKO.sound.stationName()[1],YAKO.sound.lite]'); top = max(top, n); q = int((time.time() - t0) / 5)
        if q % 6 == 0: print(f'   {time.time() - t0:4.0f} s  nodi vivi {n}  massimo {top}  audio {st} {100 * (now - a0) / (time.time() - t0):.0f}% del tempo vero  {nome}  alleggerita {live}  gara {g.evaluate("YAKO.G.state")} {g.evaluate("YAKO.G.over")}')
        if g.evaluate('YAKO.G.over'): g.evaluate(corsa, ['tengu', 'cronometro'])
    print('nodi vivi al massimo', top, '(devono restare sotto 450)  errori', g.errori)

# ---- 9.7: prima corsa, tasti a scelta, salvataggi in un file
def prima(b, u):
    for nome, kw in (('computer', {}), ('telefono', dict(has_touch=True, is_mobile=True))):
        g = pagina(b, u, 844, 390, nuovo=True, **kw); g.evaluate("()=>{if(YAKO.G.touch)YAKO.save.set.steer='leva';document.getElementById('eNext').click()}"); g.wait_for_function('YAKO.G.race'); time.sleep(.3)
        print(nome, g.evaluate("""()=>{const Y=YAKO,R=Y.G.race,me=R.racers.find(r=>r.v===Y.player);me.ai=R.brain(me,me.k);me.kind='ai';const L=[];let say='',n=0;while(!Y.G.over&&n<9000){Y.step(1/60);n++;
const D=[...document.getElementById('fDots').children].findIndex(e=>e.className==='on'),t=document.getElementById('fSay').textContent;if(t!==say){say=t;L.push(Math.round(R.time)+' s: '+t)}if(D===2)Y.player.boosting=true;if(D===3&&R.aim(me))L.push('trappola '+R.spring(me))}return [L,'fine a '+Math.round(R.time)+' s',document.getElementById('eTitle').textContent]}"""), 'errori', g.errori); g.close()
    g = pagina(b, u, 844, 390); print('chi ha un salvataggio non la vede:', g.evaluate("()=>document.getElementById('results').hidden"))
def tasti(b, u):
    g = pagina(b, u, 1280, 720); g.evaluate("()=>YAKO.menus.show('keys')"); time.sleep(.5)
    def cambia(a, i, key): g.click(f'#yList [data-dev="k"][data-a="{a}"][data-i="{i}"]'); g.keyboard.press(key); print('  ', key, '->', g.inner_text('#yMsg')); time.sleep(.3)
    cambia('hand', 0, 'KeyV'); cambia('boost', 0, 'Space'); cambia('shift', 0, 'F5'); g.keyboard.press('Escape'); g.evaluate("()=>YAKO.startRace({mode:'gara',track:'denki',rev:false,laps:0,diff:'media',num:4,split:false,seed:5})"); g.wait_for_function('YAKO.G.race'); time.sleep(.3)
    g.keyboard.down('KeyV'); print('V freno a mano', g.evaluate('YAKO.input.read(0).hand')); g.keyboard.up('KeyV'); g.keyboard.down('Space'); print('Spazio turbo', g.evaluate('YAKO.input.read(0).boost')); g.keyboard.up('Space')
    g.reload(); g.wait_for_function('self.YAKO&&YAKO.G.state==="menu"'); print('dopo il ricarico', g.evaluate('YAKO.save.set.keys')); g.evaluate("()=>YAKO.menus.show('keys')"); time.sleep(.3); g.click('#yBase'); print('ripristinati', g.evaluate('YAKO.save.set.keys'), 'errori', g.errori)
    for k in ('Enter', 'Space'):
        h = pagina(b, u, 640, 360); h.evaluate("()=>YAKO.startRace({mode:'gara',track:'denki',rev:false,laps:1,diff:'facile',num:3,split:false,seed:3})"); h.wait_for_function('YAKO.G.state==="race"', timeout=60000)
        h.evaluate('()=>{for(let i=0;i<300;i++)YAKO.step(1/60)}'); h.keyboard.down(k)
        h.evaluate("()=>{const R=YAKO.G.race,r=R.racers.find(q=>q.v===YAKO.player);r.lap=R.laps;r.prog=R.track.len*R.laps;r.finish=R.time;for(let i=0;i<900&&document.getElementById('results').hidden;i++)YAKO.step(1/60)}"); time.sleep(1.5)
        for _ in range(4): h.keyboard.down(k); time.sleep(.05)
        h.keyboard.up(k); time.sleep(.5); print(k, 'tenuto al traguardo: classifica ancora aperta', h.evaluate("!document.getElementById('results').hidden"), 'errori', h.errori); h.close()
def salvataggi(b, u):
    g = pagina(b, u, 1100, 720); os.makedirs(FOTO, exist_ok=True); g.evaluate("()=>{const S=YAKO.save;S.yen=123456;S.fame=24000;S.own.push('zero');S.car='zero';S.laps={'tengu~':{t:120.5,veh:'kuroi'}};S.career={n:3,v:[true,null,2]};S.set.keys={hand:['KeyV']};localStorage.setItem('yako.ghost.denki',JSON.stringify({t:40,veh:'zero',d:Array(400).fill(1.5)}));YAKO.api.store()}")
    print('uguale dopo un giro completo', g.evaluate("async()=>{const B=await import('./js/backup.js'),a=JSON.parse(B.pack()),r=B.unpack(JSON.stringify(a));return JSON.stringify(Object.entries(a.save).sort())===JSON.stringify(Object.entries(r.save).sort())&&!!r.ghosts.denki}"))
    print('file rovinati a caso, casi letti senza rompersi:', g.evaluate("""async()=>{const B=await import('./js/backup.js'),V=[null,1e99,-5,'<b>',[],{},[[[]]],true,{a:1},Array(500).fill('q'),{t:'x'}],a=JSON.parse(B.pack());let s=7,ok=0;const R=()=>(s=(s*16807)%2147483647)/2147483647,W=o=>{for(const k in o)if(R()<.25)o[k]=V[Math.floor(R()*V.length)];else if(o[k]&&typeof o[k]==='object')W(o[k])};
for(let i=0;i<500;i++){const c=JSON.parse(JSON.stringify(a));W(c.save);const r=B.unpack(JSON.stringify(c));if(r.save.own.includes(r.save.car)&&Number.isFinite(r.save.yen)&&!JSON.stringify(r.save).includes('<'))ok++}return ok+' su 500'}"""))
    g.evaluate("()=>YAKO.menus.show('opts')"); time.sleep(.4)
    with g.expect_download() as d: g.click('#bkOut')
    f = FOTO + '/salvataggio.json'; d.value.save_as(f); g.evaluate('()=>{YAKO.save.yen=5;YAKO.api.store()}'); g.set_input_files('#bkFile', f); time.sleep(.4); print(g.inner_text('#eSub'))
    with g.expect_navigation(): g.click('#eNext')
    g.wait_for_function('self.YAKO&&YAKO.G.state==="menu"'); print('dopo l’importazione', g.evaluate('[YAKO.save.yen,YAKO.save.car,YAKO.save.career.n]'), 'errori', g.errori)

def telefono(b, u):
    os.makedirs(FOTO, exist_ok=True); g = pagina(b, u, 844, 390, has_touch=True, is_mobile=True, device_scale_factor=2); g.evaluate("()=>{YAKO.save.set.steer='leva';YAKO.save.tips.pads=9}")
    for w, h in ((844, 390), (667, 375), (390, 844)):
        g.set_viewport_size({'width': w, 'height': h})
        for scena in ("YAKO.startCity('consegne')", "YAKO.startRace({mode:'gara',track:'denki',rev:false,laps:0,diff:'media',num:6,split:false,seed:5})"):
            g.evaluate('()=>{' + scena + '}'); time.sleep(.5); g.evaluate('()=>{for(let i=0;i<360;i++){YAKO.step(1/60);if(i%60==0)YAKO.draw(1/60)}}'); time.sleep(1.6); g.evaluate('YAKO.draw(1/60)'); k = 'citta' if 'City' in scena else 'gara'; g.screenshot(path=f'{FOTO}/tel_{w}_{k}.png')
            print(w, h, k, g.evaluate('''()=>{const R=[...document.querySelectorAll('#touch button,#touch .leva,#hud .box,#hud>*')].filter(e=>e.offsetParent!==null&&getComputedStyle(e).opacity>0.05&&(e.textContent.trim()||e.tagName==='CANVAS')&&e.getBoundingClientRect().width>4).map(e=>[e.id||e.className||e.dataset.press,e.getBoundingClientRect(),e]),o=[];for(let i=0;i<R.length;i++)for(let j=i+1;j<R.length;j++){if(R[i][2].contains(R[j][2])||R[j][2].contains(R[i][2]))continue;const a=R[i][1],c=R[j][1],w=Math.min(a.right,c.right)-Math.max(a.left,c.left),h=Math.min(a.bottom,c.bottom)-Math.max(a.top,c.top);if(w>6&&h>6)o.push([R[i][0],R[j][0],Math.round(w),Math.round(h)])}return o}'''))

if __name__ == '__main__':
    P = {f.__name__: f for f in (avvio, modi, difficolta, stile, auto, fuori, memoria, terreno, menu, pad, telefono, online, rientro, musica, prima, tasti, salvataggi)}
    if len(sys.argv) < 2 or sys.argv[1] not in P: sys.exit(__doc__)
    with sync_playwright() as p: b = p.chromium.launch(executable_path=CHROME, args=ARGS); P[sys.argv[1]](b, servi()); b.close()