// Il telefono come console: schermo intero, verso orizzontale, schermo sempre acceso, tasto indietro, installazione sulla Home.

import { BUILD, VER } from './config.js';

const $ = id => document.getElementById(id), root = document.documentElement, mm = q => { try { return matchMedia(q).matches; } catch { return false; } };
const ua = navigator.userAgent, apple = /iP(hone|ad|od)/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1);
export const installed = () => navigator.standalone === true || mm('(display-mode:standalone)') || (mm('(display-mode:fullscreen)') && !document.fullscreenElement);
const site = () => /(^|\.)github\.io$|^localhost$|^127\./.test(location.hostname);

export class Shell {
  // o: { touch(), set, playing(), back(): true se ha gestito, lost() }
  constructor(o) {
    this.o = o; this.ask = null; this.wait = null; this.guard = false;
    addEventListener('beforeinstallprompt', e => { e.preventDefault(); this.ask = e; this.offer(); }); addEventListener('appinstalled', () => { this.ask = null; this.offer(); });
    document.addEventListener('fullscreenchange', () => { if (!document.fullscreenElement && this.o.touch() && this.o.playing()) this.o.lost(); }); document.addEventListener('visibilitychange', () => { if (!document.hidden && this.want) this.awake(true); });
    // il tasto indietro di Android chiude la schermata o mette in pausa, invece di uscire dalla pagina
    addEventListener('click', () => { if (this.guard || !this.o.touch()) return; this.guard = true; try { history.pushState({ yako: 1 }, ''); } catch { /* cornice senza cronologia */ } }, { capture: true });
    addEventListener('popstate', () => { if (!this.guard) return; this.guard = false; if (this.o.back()) { this.guard = true; try { history.pushState({ yako: 1 }, ''); } catch { /* idem */ } } });
    const turned = () => { if (this.wait && !this.tall) this.done(); }; addEventListener('resize', turned); screen.orientation?.addEventListener?.('change', () => setTimeout(turned, 120));
    $('turnGo').onclick = () => { o.set.tall = true; this.done(); }; $('iClose').onclick = () => { $('install').hidden = true; }; for (const b of document.querySelectorAll('[data-install]')) b.onclick = () => this.install(); this.offer();
    if (site() && 'serviceWorker' in navigator && !self.__YAKO_TEST) { const reg = () => navigator.serviceWorker.register('sw.js').catch(() => {}); if (document.readyState === 'complete') reg(); else addEventListener('load', reg); }
    $('hVer').textContent = `Versione ${VER}`; for (const b of document.querySelectorAll('[data-new]')) b.onclick = () => location.reload(); this.news(); setInterval(() => this.news(), 6e5); document.addEventListener('visibilitychange', () => { if (!document.hidden) this.news(); });
  }
  // una scheda lasciata aperta continua con il gioco di quando è stata caricata: se sul sito ce n'è uno più nuovo lo si dice
  async news() { const t = performance.now(); if (!site() || (this.asked && t - this.asked < 6e4)) return; this.asked = t; try { const n = +/yako-(\d+)/.exec(await (await fetch('sw.js', { cache: 'no-store' })).text())?.[1]; if (n > BUILD) for (const b of document.querySelectorAll('[data-new]')) b.hidden = false; } catch { /* senza rete */ } }
  get tall() { return innerHeight > innerWidth * 1.05; }
  get can() { return !!(root.requestFullscreen || root.webkitRequestFullscreen); }
  get full() { return !!(document.fullscreenElement || document.webkitFullscreenElement); }

  // da chiamare dentro il tocco: chiede schermo intero e verso orizzontale, dove il telefono lo permette
  async enter() {
    if (!this.o.touch()) return; if (this.can && !this.full && !installed() && this.o.set.full !== false) { try { await (root.requestFullscreen ? root.requestFullscreen({ navigationUI: 'hide' }) : root.webkitRequestFullscreen()); } catch { /* il browser ha detto no: si gioca lo stesso */ } } try { await screen.orientation.lock('landscape'); } catch { /* iPhone e computer */ }
  }
  // esegue fn quando il telefono è pronto; se è ancora in verticale chiede di girarlo
  go(fn) { if (!this.o.touch()) return fn(); this.enter().then(() => { if (!this.tall || this.o.set.tall) return fn(); let n = 0; const look = () => { if (!this.tall) return fn(); if (++n < 5) return setTimeout(look, 90); this.wait = fn; $('turn').hidden = false; $('turnGo').focus({ preventScroll: true }); }; look(); }); }
  done() { const f = this.wait; this.wait = null; $('turn').hidden = true; f?.(); }
  async awake(on) { this.want = on; try { if (on && this.o.touch() && !this.lock && navigator.wakeLock) { const l = await navigator.wakeLock.request('screen'); this.lock = l; l.addEventListener('release', () => { if (this.lock === l) this.lock = null; }); if (!this.want) l.release(); } else if (!on && this.lock) { await this.lock.release(); this.lock = null; } } catch { /* batteria scarica o non supportato */ } }

  offer() { const v = this.o.touch() && site() && !installed() && (!!this.ask || apple || /Android/.test(ua)); for (const b of document.querySelectorAll('[data-install]')) b.hidden = !v; }
  install() { if (this.ask) { const a = this.ask; this.ask = null; a.prompt(); a.userChoice?.finally(() => this.offer()); return; } $('iHow').textContent = apple ? 'In Safari tocca Condividi (nelle versioni recenti sta dentro il pulsante con i tre puntini), poi «Aggiungi alla schermata Home». Aprendolo da lì il gioco occupa tutto lo schermo.' : 'Apri il menu del browser, i tre puntini in alto, e scegli «Installa app» o «Aggiungi a schermata Home».'; $('install').hidden = false; $('iClose').focus({ preventScroll: true }); }
}
