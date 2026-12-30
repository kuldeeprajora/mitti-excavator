// Sounds made here, from how the thing itself works: pump pistons, ringing steel, falling mass, wind, rain, birds and crickets.
const R = Math.random, cl = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
export class Foley {
  // x: audio context, grit: noise buffer, cab: what the cab muffles, out: open air
  constructor(x, grit, cab, out) {
    Object.assign(this, { x, grit, cab, out }); this.gust = 0; this.next = 3; this.sing = 2; this.chirr = 1;
    // Axial piston pump: nine pistons per turn give the whine, and its upper harmonics carry the bite.
    this.pump = this.tones([[1, 1], [2, .42], [3, .2], [4.02, .07]], cab, 'triangle'); this.oil = this.noise('bandpass', 2700, 1.1, cab); this.relief = this.noise('bandpass', 5200, 9, cab);
    // Slew and winch motors of the crane, and the drum gear of the mixer.
    this.motor = this.tones([[1, .8], [1.5, .3], [2, .35], [5, .08]], cab, 'sawtooth', 900); this.drum = this.noise('lowpass', 190, .8, cab); this.slosh = this.noise('bandpass', 620, .9, cab);
    this.wind = this.noise('lowpass', 260, .4, out); this.leaves = this.noise('bandpass', 3400, .5, out); this.rain = this.noise('highpass', 1900, .2, out); this.drops = this.noise('bandpass', 520, .4, out);
  }
  noise(type, f, q, to) { const x = this.x, s = x.createBufferSource(), l = x.createBiquadFilter(), g = x.createGain(); s.buffer = this.grit; s.loop = true; s.playbackRate.value = .9 + R() * .2; l.type = type; l.frequency.value = f; l.Q.value = q; g.gain.value = 0; s.connect(l).connect(g).connect(to); s.start(0, R() * 2.5); return { a: g.gain, f: l.frequency }; }
  tones(parts, to, type, cut = 3800) { const x = this.x, l = x.createBiquadFilter(), g = x.createGain(); l.type = 'lowpass'; l.frequency.value = cut; g.gain.value = 0; l.connect(g).connect(to); const o = parts.map(([k, v]) => { const n = x.createOscillator(), q = x.createGain(); n.type = type; q.gain.value = v; n.detune.value = (R() - .5) * 9; n.connect(q).connect(l); n.start(); return [k, n.frequency]; }); return { a: g.gain, o }; }
  // One mode of a struck body: pitch, loudness, decay time.
  ring(t, f, v, d, to, drop = 1, type = 'sine') { const x = this.x, o = x.createOscillator(), g = x.createGain(); o.type = type; o.frequency.setValueAtTime(f, t); if (drop !== 1) o.frequency.exponentialRampToValueAtTime(f * drop, t + d); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v, t + .0015); g.gain.exponentialRampToValueAtTime(.0004, t + d); o.connect(g).connect(to); o.start(t); o.stop(t + d + .02); }
  puff(t, type, f, q, v, d, to, end = f, rise = .003) { const x = this.x, s = x.createBufferSource(), l = x.createBiquadFilter(), g = x.createGain(); s.buffer = this.grit; s.loop = true; l.type = type; l.Q.value = q; l.frequency.setValueAtTime(f, t); l.frequency.exponentialRampToValueAtTime(end, t + d); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v, t + rise); g.gain.exponentialRampToValueAtTime(.0004, t + d); s.connect(l).connect(g).connect(to); s.start(t, R() * 2.4 % 2, d + .05); }
  // Breaker blow: the piston hits the chisel (steel rings at uneven modes), the arm takes the kick, the stone cracks.
  blow() { const t = this.x.currentTime + .004, k = .97 + R() * .06, v = .85 + R() * .3; this.ring(t, 96 * k, .34 * v, .10, this.cab, .5); for (const [f, a, d] of [[1240, .05, .06], [2110, .035, .045], [3390, .022, .03], [4870, .012, .02]]) this.ring(t, f * k, a * v, d, this.cab); this.puff(t, 'bandpass', 2300, .8, .16 * v, .035, this.cab, 900); }
  // Falling masonry. v is 0..1 by impact speed: heavier hits are lower, longer and roll on.
  fall(v) { const t = this.x.currentTime + .002, h = cl(v); this.ring(t, 74 - h * 26, .2 + h * .42, .22 + h * .4, this.cab, .45); this.puff(t, 'lowpass', 900 + h * 900, .6, .3 * h + .05, .14 + h * .2, this.cab, 160); if (h > .25) { this.puff(t + .03, 'lowpass', 170, .7, .6 * h, .7 + h * 1.3, this.cab, 60, .06); this.puff(t + .12, 'bandpass', 1500, .5, .05 * h, .8 + h, this.cab, 500, .2); } for (let i = 0; i < 2 + h * 5; i++) { const q = t + .06 + R() * R() * (.4 + h * .9); this.ring(q, 420 + R() * 900, .02 + R() * .03 * h, .03 + R() * .03, this.cab, .7, 'triangle'); } }
  // steel on steel: hooks, couplings, a door
  clank(v = .3) { const t = this.x.currentTime + .002, b = 310 + R() * 60; for (const [k, a, d] of [[1, .3, .3], [2.76, .2, .24], [5.4, .11, .15], [8.9, .05, .09]]) this.ring(t, b * k, a * v, d, this.cab); this.puff(t, 'highpass', 3000, .5, .14 * v, .02, this.cab); }
  // Two village birds: a bulbul's bubbling phrase and a dove's low call.
  bird(v) { const t = this.x.currentTime + .02, x = this.x, dove = R() < .3, p = x.createStereoPanner?.(); if (p) { p.pan.value = R() * 1.6 - .8; p.connect(this.out); } const to = p || this.out;
    if (dove) { const f = 455 + R() * 50; for (const [q, d, k] of [[0, .22, .94], [.32, .5, 1.06], [.98, .3, .96], [1.42, .3, .95]]) this.note(t + q, f * k * .95, f * k, d, v * .8, to, .004); return; }
    const f = 2050 + R() * 700, n = 3 + (R() * 4 | 0); for (let i = 0, q = 0; i < n; i++) { const k = .85 + R() * .45, d = .07 + R() * .09; this.note(t + q, f * k, f * k * (R() < .5 ? 1.32 : .78), d, v * (.6 + R() * .4), to, .02); q += d + .025 + R() * .06; } }
  note(t, f, e, d, v, to, wob) { const x = this.x, o = x.createOscillator(), h = x.createOscillator(), g = x.createGain(), b = x.createGain(); b.gain.value = .13; for (const [n, k] of [[o, 1], [h, 2]]) { n.frequency.setValueAtTime(f * k, t); n.frequency.linearRampToValueAtTime(e * k * (1 + wob), t + d * .55); n.frequency.linearRampToValueAtTime(e * k, t + d); } g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v, t + d * .25); g.gain.linearRampToValueAtTime(v * .8, t + d * .7); g.gain.linearRampToValueAtTime(0, t + d); o.connect(g); h.connect(b).connect(g); g.connect(to); for (const n of [o, h]) { n.start(t); n.stop(t + d + .02); } }
  // Field cricket: short trains of three pulses near 4.6 kHz.
  cricket(v) { const t = this.x.currentTime + .02, x = this.x, o = x.createOscillator(), g = x.createGain(), p = x.createStereoPanner?.(), f = 4350 + R() * 500; o.frequency.value = f; g.gain.setValueAtTime(0, t); let q = t; for (let c = 0; c < 4; c++, q += .19) for (let i = 0; i < 3; i++) { const a = q + i * .034; g.gain.setValueAtTime(0, a); g.gain.linearRampToValueAtTime(v, a + .007); g.gain.linearRampToValueAtTime(0, a + .024); } o.connect(g); if (p) { p.pan.value = R() * 1.8 - .9; g.connect(p).connect(this.out); } else g.connect(this.out); o.start(t); o.stop(q + .1); }
  // m: the machine, w: { kind, dark, rain, inside, drum }
  update(dt, m, s, w) {
    const on = m.off ? 0 : 1, hyd = on * cl(m.hyd || 0), work = cl(m.strain || 0), turn = (m.rpm || 800) / 60;
    for (const [k, f] of this.pump.o) s(f, turn * 9 * k * (1 - .05 * work), .07); s(this.pump.a, on * (.004 + hyd * .05), .06); s(this.oil.a, hyd * .07, .05); s(this.oil.f, 2100 + hyd * 1500, .1); s(this.relief.a, hyd * cl((work - .72) * 3.5) * .10, .04);
    const crane = w.kind === 6, mixer = w.kind === 7; for (const [k, f] of this.motor.o) s(f, (crane ? 46 + hyd * 88 : 38) * k, crane ? .22 : .5); s(this.motor.a, crane ? hyd * .12 : mixer ? on * .022 : 0, .12);
    this.roll = (this.roll || 0) + dt * 1.5; const tumble = .55 + .45 * Math.sin(this.roll) * Math.sin(this.roll * 2.7); s(this.drum.a, mixer ? on * .22 : 0, .3); s(this.slosh.a, mixer ? on * w.drum * tumble * .13 : 0, .12);
    if ((this.next -= dt) < 0) { this.next = 2 + R() * 6; this.gust = R() ** 1.7; } const air = w.inside ? .3 : 1, blow = .3 + .7 * this.gust + (w.rain || 0) * .6; s(this.wind.a, .15 * blow * air, 1.6); s(this.wind.f, 170 + 260 * blow, 1.6); s(this.leaves.a, .016 * blow * blow * air, 1.3);
    s(this.rain.a, (w.rain || 0) * .06 * air, .6); s(this.drops.a, (w.rain || 0) * (w.inside ? .2 : .06), .6); const quiet = (w.rain || 0) < .15;
    if ((this.sing -= dt) < 0) { this.sing = 1.6 + R() * 6; if (quiet && w.dark < .35) this.bird((w.inside ? .01 : .036) * (.4 + R() * .8)); }
    if ((this.chirr -= dt) < 0) { this.chirr = .5 + R() * 1.1; if (quiet && w.dark > .5) this.cricket((w.inside ? .006 : .02) * (.4 + R() * .8)); }
  }
}
