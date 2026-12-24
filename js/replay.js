// Replay della gara appena finita, con le camere da film, e videoclip da salvare o mandare.

import { wrapAngle } from './config.js';

const HZ = 20, F = 10, MAX = HZ * 420; // campioni al secondo, numeri per auto, sette minuti
export class Replay {
  constructor() { this.L = []; this.ev = []; this.race = null; this.on = false; }
  start(race) { this.L.length = 0; this.ev.length = 0; this.race = race; this.t = 0; this.on = false; this.n = race.racers.length; }
  drop() { this.race = null; this.L.length = 0; this.ev.length = 0; this.on = false; }
  get ok() { return this.L.length > HZ * 4; }
  trap(n, t) { this.ev.push([n, t]); }
  rec(dt) { const R = this.race; if (!R || this.on || R.time < -1.5) return; this.t += dt; if (this.t < 1 / HZ) return; this.t %= 1 / HZ; if (this.L.length > MAX) return; const a = new Float32Array(1 + this.n * F); a[0] = R.time; R.racers.forEach((r, i) => { const v = r.v, o = 1 + i * F; a[o] = v.pos.x; a[o + 1] = v.y; a[o + 2] = v.pos.z; a[o + 3] = v.yaw; a[o + 4] = v.pitch; a[o + 5] = v.roll; a[o + 6] = v.steer; a[o + 7] = v.speed; a[o + 8] = (v.brake ? 1 : 0) | (v.boosting ? 2 : 0) | (v.air > 0.05 ? 4 : 0) | (r.out ? 8 : 0) | (r.ko > 0 ? 16 : 0); a[o + 9] = v.slip; }); this.L.push(a); }
  // dopo un riavvolgimento la parte cancellata sparisce anche da qui
  trim(t) { while (this.L.length && this.L[this.L.length - 1][0] > t) this.L.pop(); this.ev = this.ev.filter(e => e[1] <= t); }
  play() { this.on = true; this.at = this.L[0][0]; this.end = this.L[this.L.length - 1][0]; this.k = 1; this.hold = false; this.i = 0; }
  seek(t) { this.at = Math.max(this.L[0][0], Math.min(this.end, t)); this.i = 0; this.jump = true; }
  step(dt) {
    if (!this.hold) this.at += dt * this.k; let loop = false; if (this.at >= this.end) { this.at = this.L[0][0]; this.i = 0; loop = true; } while (this.i < this.L.length - 2 && this.L[this.i + 1][0] <= this.at) this.i++; const a = this.L[this.i], b = this.L[Math.min(this.i + 1, this.L.length - 1)], f = Math.max(0, Math.min(1, (this.at - a[0]) / Math.max(b[0] - a[0], 1e-3))), R = this.race; R.time = this.at; R.acc = 0; R.fired = new Map(); for (const [n, t] of this.ev) if (t <= this.at) R.fired.set(n, t);
    R.racers.forEach((r, i) => { const o = 1 + i * F, v = r.v, far = Math.hypot(b[o] - a[o], b[o + 2] - a[o + 2]) > 14, q = far ? 0 : f, L = k => a[o + k] + (b[o + k] - a[o + k]) * q, s = L(7), x = v.pos.x, z = v.pos.z; v.pos.x = L(0); v.y = L(1); v.gy = v.y; v.pos.z = L(2); v.yaw = a[o + 3] + wrapAngle(b[o + 3] - a[o + 3]) * q; v.pitch = L(4); v.roll = L(5); v.steer = L(6); v.speed = s; v.slip = L(9); v.lp = v.lr = v.heave = 0; const h = a[o + 8]; v.brake = h & 1 ? 1 : 0; v.boosting = !!(h & 2); v.nb = v.boosting ? 1 : 0; v.air = h & 4 ? 0.2 : 0; r.out = h & 8 ? r.out || 1 : 0; v.wheelA += s / 0.345 * dt * (this.hold ? 0 : this.k); if (dt > 0 && !this.jump && Math.hypot(v.pos.x - x, v.pos.z - z) < 8) { v.vel.set(Math.sin(v.yaw) * s, 0, Math.cos(v.yaw) * s); } r.ghostT = 0; }); this.jump = false; return loop;
  }
}

// registra quello che si vede, con la musica se il browser lo permette
export class Clip {
  static mime() { const M = self.MediaRecorder; if (!M || !HTMLCanvasElement.prototype.captureStream) return null; return ['video/mp4;codecs=avc1.42E01E,mp4a.40.2', 'video/mp4', 'video/webm;codecs=vp9,opus', 'video/webm;codecs=vp8,opus', 'video/webm'].find(t => { try { return M.isTypeSupported(t); } catch { return false; } }) || null; }
  constructor(canvas, sound) { this.c = canvas; this.s = sound; this.r = null; }
  get on() { return !!this.r; }
  start(secs, done, tick) { const m = Clip.mime(); if (!m || this.r) return false; const st = this.c.captureStream(30); try { const a = this.s.tap?.(); if (a) for (const t of a.getAudioTracks()) st.addTrack(t); } catch { /* senza audio */ } let r; try { r = new MediaRecorder(st, { mimeType: m, videoBitsPerSecond: 9e6 }); } catch { return false; } const L = []; this.r = r; r.ondataavailable = e => { if (e.data?.size) L.push(e.data); }; r.onstop = () => { clearInterval(this.i); this.r = null; for (const t of st.getVideoTracks()) t.stop(); done(new Blob(L, { type: m.split(';')[0] }), m.includes('mp4') ? 'mp4' : 'webm'); }; r.start(400); this.t0 = performance.now(); this.i = setInterval(() => { const t = (performance.now() - this.t0) / 1000; tick(t); if (t >= secs) this.stop(); }, 200); return true; }
  stop() { if (this.r && this.r.state !== 'inactive') this.r.stop(); }
}
// manda un file: foglio di condivisione se c'è, altrimenti lo scarica
export async function give(blob, name, text) { const f = new File([blob], name, { type: blob.type }); if (matchMedia('(pointer:coarse)').matches && navigator.canShare?.({ files: [f] })) { try { await navigator.share({ files: [f], text }); return 'mandato'; } catch (e) { if (e?.name === 'AbortError') return 'annullato'; } } const a = document.createElement('a'), u = URL.createObjectURL(blob); a.href = u; a.download = name; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(u), 20000); return 'scaricato'; }
