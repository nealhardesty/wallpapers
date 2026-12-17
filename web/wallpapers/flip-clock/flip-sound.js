// Flip Clock's sound, every bit of it made here: no recordings, nothing to
// licence, nothing to download.
//
// FlipNoise.render(kind) bakes a sound as seamless stereo loops in plain
// Float32Arrays (no AudioContext, so the unit tests run it in Node): the
// colours of noise, rain, surf, fans, a train, crickets, a purring cat…
// Each is synthesised sample by sample: filtered noise, events (drops,
// clicks, chirps, thumps) placed at random, and slow modulations of a whole
// number of cycles per loop. A loop's tail is crossfaded into its head, and
// a storm layers loops of unrelated lengths so the thunder never lands on
// the same raindrop twice.
//
// FlipSound plays them through Web Audio: two noise layers through a tone
// control, plus chimes, timer rings and the flap's clack, scheduled on the
// audio clock (so they don't need animation frames).

const FlipNoise = (() => {
    'use strict';

    const RATE = 32000;

    function random(seed) {
        let a = seed >>> 0;
        return () => {
            a = (a + 0x6D2B79F5) >>> 0;
            let t = a;
            t = Math.imul(t ^ (t >>> 15), t | 1);
            t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
            return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
        };
    }

    // RBJ cookbook biquads; set() may be called while running, for sweeps.
    class Biquad {
        constructor(type, freq, q = 0.707) { this.type = type; this.x1 = this.x2 = this.y1 = this.y2 = 0; this.set(freq, q); }
        set(freq, q = this.q) {
            this.q = q;
            const w = 2 * Math.PI * Math.min(freq, RATE * 0.45) / RATE, c = Math.cos(w), a = Math.sin(w) / (2 * q);
            let b0, b1, b2;
            if (this.type === 'lp') { b0 = (1 - c) / 2; b1 = 1 - c; b2 = b0; }
            else if (this.type === 'hp') { b0 = (1 + c) / 2; b1 = -(1 + c); b2 = b0; }
            else { b0 = a; b1 = 0; b2 = -a; }
            const a0 = 1 + a;
            this.b0 = b0 / a0; this.b1 = b1 / a0; this.b2 = b2 / a0; this.a1 = -2 * c / a0; this.a2 = (1 - a) / a0;
        }
        run(x) {
            const y = this.b0 * x + this.b1 * this.x1 + this.b2 * this.x2 - this.a1 * this.y1 - this.a2 * this.y2;
            this.x2 = this.x1; this.x1 = x; this.y2 = this.y1; this.y1 = y;
            return y;
        }
    }

    // White, pink (Paul Kellet's filter) and brown, from one generator.
    function noise(rand) {
        let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0, br = 0;
        return {
            white: () => rand() * 2 - 1,
            pink() {
                const w = rand() * 2 - 1;
                b0 = 0.99886 * b0 + w * 0.0555179; b1 = 0.99332 * b1 + w * 0.0750759; b2 = 0.969 * b2 + w * 0.153852;
                b3 = 0.8665 * b3 + w * 0.3104856; b4 = 0.55 * b4 + w * 0.5329522; b5 = -0.7616 * b5 - w * 0.016898;
                const out = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + w * 0.5362) * 0.11;
                b6 = w * 0.115926;
                return out;
            },
            brown() { br = (br + 0.02 * (rand() * 2 - 1)) / 1.02; return br * 3.5; },
        };
    }

    // A smooth wobble in -1..1 of whole cycles over `seconds`, so it loops.
    function wobble(rand, seconds, lowest = 1, partials = 4) {
        const parts = Array.from({ length: partials }, (_, i) => ({ k: lowest + i, a: 1 / (i + 1), p: rand() * Math.PI * 2 }));
        const sum = parts.reduce((s, p) => s + p.a, 0);
        return t => parts.reduce((s, p) => s + p.a * Math.sin(2 * Math.PI * p.k * t / seconds + p.p), 0) / sum;
    }

    // ---- Events ---------------------------------------------------------------------

    // Add a sound made by fn(t seconds since onset) at `at`, for `len` seconds, panned -1..1.
    function place(L, R, at, len, pan, fn) {
        const start = Math.floor(at * RATE), n = Math.floor(len * RATE);
        const gl = Math.cos((pan + 1) * Math.PI / 4), gr = Math.sin((pan + 1) * Math.PI / 4);
        for (let i = 0; i < n; i++) {
            const j = start + i;
            if (j >= L.length) break;
            const v = fn(i / RATE);
            L[j] += v * gl; R[j] += v * gr;
        }
    }

    // Poisson arrivals: rate per second over `seconds`.
    function arrivals(rand, rate, seconds) {
        const out = [];
        for (let t = -Math.log(1 - rand()) / rate; t < seconds; t += -Math.log(1 - rand()) / rate) out.push(t);
        return out;
    }

    // Events are called once a sample, in order, so they keep their own
    // envelopes (a multiply a sample, not an exp).
    const fall = decay => Math.exp(-1 / (decay * RATE));

    // A drop: filtered noise, struck and dying away.
    function drop(rand, freq, decay, q = 2.5) {
        const f = new Biquad('bp', freq, q), k = fall(decay);
        let env = 1;
        return () => { const v = f.run(rand() * 2 - 1) * env; env *= k; return v; };
    }

    // A ping: a sine and an inharmonic partial, by rotation.
    function ping(freq, decay, partial = 2.76) {
        const k = fall(decay), osc = f => { const w = 2 * Math.PI * f / RATE, c = Math.cos(w), s = Math.sin(w); let x = 1, y = 0; return () => { const nx = x * c - y * s; y = x * s + y * c; x = nx; return y; }; };
        const a = osc(freq), b = osc(freq * partial);
        let env = 1;
        return () => { const v = (a() + 0.4 * b()) * env; env *= k; return v; };
    }

    // A pitched thump: a sine sliding from f0 to f1.
    function thump(f0, f1, decay, attack = 0.004) {
        let phase = 0, last = 0;
        return t => {
            const f = f1 + (f0 - f1) * Math.exp(-t / (decay * 0.7));
            phase += 2 * Math.PI * f * (t - last); last = t;
            return Math.sin(phase) * Math.min(1, t / attack) * Math.exp(-t / decay);
        };
    }

    // ---- The recipes ------------------------------------------------------------------
    // Each fills L and R (seconds + the crossfade) and says how to level it.

    function bed(L, R, rand, fn) {
        const nl = noise(random(rand() * 1e9)), nr = noise(random(rand() * 1e9));
        const sl = fn(nl, 0), sr = fn(nr, 1);
        for (let i = 0; i < L.length; i++) { L[i] += sl(i / RATE); R[i] += sr(i / RATE); }
    }

    const filtered = (src, ...filters) => () => filters.reduce((x, f) => f.run(x), src());

    function rain(L, R, rand, secs, { rate, bed: level, rumble = 0, size = 1 }) {
        bed(L, R, rand, n => {
            const hp = new Biquad('hp', 450), lp = new Biquad('lp', 9000), lo = new Biquad('lp', 380);
            return () => level * lp.run(hp.run(n.pink())) + rumble * lo.run(n.brown());
        });
        for (const at of arrivals(rand, rate, secs)) {
            const a = size * (0.15 + 0.85 * rand() ** 3);
            const decay = 0.004 + rand() * 0.014;
            place(L, R, at, decay * 7, rand() * 2 - 1, (d => () => a * d())(drop(rand, 1800 + rand() * 5200, decay)));
        }
        for (const at of arrivals(rand, rate / 25, secs)) place(L, R, at, 0.12, rand() * 2 - 1, (p => () => 0.06 * size * p())(ping(1400 + rand() * 1800, 0.02)));
    }

    const RECIPES = {
        white: { secs: 6, fill(L, R, rand) { bed(L, R, rand, n => () => n.white() * 0.5); } },
        pink: { secs: 6, fill(L, R, rand) { bed(L, R, rand, n => () => n.pink()); } },
        brown: { secs: 6, fill(L, R, rand) { bed(L, R, rand, n => () => n.brown()); } },
        // Grey: equal loudness to the ear, roughly: lows and highs lifted against pink.
        grey: { secs: 6, fill(L, R, rand) { bed(L, R, rand, n => { let w0 = 0; return () => { const w = n.white(); const v = 0.7 * n.brown() + 0.5 * n.pink() + 0.12 * (w - w0); w0 = w; return v; }; }); } },
        blue: { secs: 6, fill(L, R, rand) { bed(L, R, rand, n => { let p0 = 0; return () => { const p = n.pink(); const v = p - p0; p0 = p; return v; }; }); } },
        violet: { secs: 6, fill(L, R, rand) { bed(L, R, rand, n => { let w0 = 0; return () => { const w = n.white(); const v = w - w0; w0 = w; return v; }; }); } },

        rain: { secs: 10, fill(L, R, rand, s) { rain(L, R, rand, s, { rate: 80, bed: 0.35 }); } },
        downpour: { secs: 10, fill(L, R, rand, s) { rain(L, R, rand, s, { rate: 240, bed: 1, rumble: 0.25, size: 0.7 }); } },
        roof: { secs: 10, fill(L, R, rand, secs) {
            bed(L, R, rand, n => { const hp = new Biquad('hp', 1200); return () => 0.12 * hp.run(n.pink()); });
            for (const at of arrivals(rand, 32, secs)) {
                const a = 0.1 + 0.6 * rand() ** 2;
                const decay = 0.03 + rand() * 0.06;
                place(L, R, at, decay * 6, rand() * 2 - 1, (p => () => a * p())(ping(1700 + rand() * 2600, decay, 2.41 + rand() * 0.6)));
            }
            // The gutter: a drip into a puddle now and then, rising as drips do.
            for (const at of arrivals(rand, 0.8, secs)) place(L, R, at, 0.2, -0.6 + rand() * 0.3, (p => t => 0.35 * p(t))(thump(500, 1100, 0.05, 0.002)));
        } },
        tent: { secs: 10, fill(L, R, rand, secs) {
            bed(L, R, rand, n => { const lp = new Biquad('lp', 900); return () => 0.28 * lp.run(n.brown()); });
            for (const at of arrivals(rand, 55, secs)) {
                const a = 0.15 + 0.85 * rand() ** 3;
                place(L, R, at, 0.13, rand() * 1.6 - 0.8, ((d, th) => t => a * (0.8 * d() + th(t)))(drop(rand, 220 + rand() * 300, 0.02, 1.2), thump(200 + rand() * 80, 110, 0.025)));
            }
        } },
        storm: { secs: 10, fill(L, R, rand, s) { rain(L, R, rand, s, { rate: 200, bed: 0.9, rumble: 0.3, size: 0.75 }); },
            // The thunder: its own loop, 37 s, one near strike and one far away.
            layer: { secs: 37, gain: 0.9, peak: true, fill(L, R, rand) {
                for (const [at, near] of [[4 + rand() * 4, true], [21 + rand() * 6, false]]) {
                    const n = noise(rand), lp = new Biquad('lp', near ? 260 : 140), crack = new Biquad('bp', 1800, 0.8);
                    const rolls = Array.from({ length: 6 }, () => ({ at: rand() * 6, d: 0.8 + rand() * 2.2, a: 0.3 + rand() * 0.7 }));
                    place(L, R, at, 9, rand() * 1.2 - 0.6, t => {
                        let env = 0;
                        for (const r of rolls) if (t > r.at) env += r.a * Math.min(1, (t - r.at) / 0.25) * Math.exp(-(t - r.at) / r.d);
                        const body = lp.run(n.brown()) * env * (near ? 1 : 0.45);
                        return body + (near && t < 0.4 ? crack.run(rand() * 2 - 1) * 0.6 * Math.exp(-t / 0.08) : 0);
                    });
                }
            } } },
        waterfall: { secs: 8, fill(L, R, rand, secs) {
            const swell = wobble(rand, secs, 2, 3);
            bed(L, R, rand, n => { const lp = new Biquad('lp', 6500); return t => (1 + 0.1 * swell(t)) * lp.run(0.6 * n.pink() + 0.8 * n.brown() + 0.1 * n.white()); });
        } },
        creek: { secs: 10, fill(L, R, rand, secs) {
            bed(L, R, rand, n => { const bp = new Biquad('bp', 1500, 0.6); return () => 0.25 * bp.run(n.pink()); });
            for (const at of arrivals(rand, 45, secs)) {
                const f0 = 300 + rand() * 1100, a = 0.1 + 0.5 * rand() ** 2, d = 0.015 + rand() * 0.03;
                place(L, R, at, 0.12, rand() * 1.6 - 0.8, (th => t => a * th(t))(thump(f0, f0 * (1.4 + rand() * 0.8), d, 0.003)));
            }
        } },
        ocean: { secs: 22, fill(L, R, rand, secs) {
            // Two waves of different sizes, each a swell, a break and a long wash.
            const waves = [{ at: 0, size: 1 }, { at: 10.5 + rand(), size: 0.75 }];
            const env = t => waves.reduce((s, w) => {
                const x = ((t - w.at) % secs + secs) % secs;
                const e = x < 3.4 ? Math.sin(x / 3.4 * Math.PI / 2) ** 2 : 0.15 + 0.85 * Math.exp(-(x - 3.4) / 2.8);
                return s + w.size * e;
            }, 0.12);
            bed(L, R, rand, (n, ch) => {
                const lp = new Biquad('lp', 600), hp = new Biquad('hp', 2200);
                let i = 0;
                return t => {
                    const e = env(t + ch * 0.25);
                    if ((i++ & 63) === 0) lp.set(350 + 2600 * e * e);
                    return lp.run(n.brown() * 0.9 + n.pink() * 0.4) * e + 0.25 * hp.run(n.pink()) * e ** 3;
                };
            });
        } },

        wind: { secs: 24, fill(L, R, rand, secs) {
            const sweep = wobble(rand, secs, 1, 5), gust = wobble(rand, secs, 2, 4);
            bed(L, R, rand, (n, ch) => {
                const bp = new Biquad('bp', 450, 1.1), lp = new Biquad('lp', 2400);
                let i = 0;
                return t => {
                    if ((i++ & 63) === 0) bp.set(430 * 2 ** (1.3 * sweep(t + ch * 0.4)), 1.1);
                    return (0.55 + 0.45 * gust(t)) * lp.run(bp.run(0.8 * n.brown() + 0.4 * n.pink()) * 3);
                };
            });
        } },
        fan: { secs: 4, fill(L, R, rand) {
            bed(L, R, rand, n => {
                const lp = new Biquad('lp', 900), lp2 = new Biquad('lp', 3200);
                return t => (1 + 0.06 * Math.sin(2 * Math.PI * 15 * t)) * (lp.run(n.brown()) + 0.3 * lp2.run(n.pink())) +
                    0.015 * Math.sin(2 * Math.PI * 120 * t) + 0.006 * Math.sin(2 * Math.PI * 240 * t);
            });
        } },
        ceiling: { secs: 6, fill(L, R, rand) {
            bed(L, R, rand, n => { const bp = new Biquad('bp', 700, 0.8); return t => (0.55 + 0.45 * Math.sin(Math.PI * 1.5 * t) ** 2) * bp.run(n.pink()) * 1.6; });
        } },
        ac: { secs: 4, fill(L, R, rand) {
            bed(L, R, rand, n => {
                const lp = new Biquad('lp', 2500);
                return t => (1 + 0.03 * Math.sin(2 * Math.PI * 7 * t)) * (0.7 * lp.run(n.pink()) + 0.4 * n.brown()) +
                    0.03 * Math.sin(2 * Math.PI * 60 * t) + 0.02 * Math.sin(2 * Math.PI * 120 * t) + 0.01 * Math.sin(2 * Math.PI * 180 * t);
            });
        } },
        plane: { secs: 8, fill(L, R, rand) {
            bed(L, R, rand, n => {
                const lp = new Biquad('lp', 350), lp2 = new Biquad('lp', 2500);
                return t => lp.run(n.brown()) * 1.2 + 0.25 * lp2.run(n.pink()) + 0.04 * (Math.sin(2 * Math.PI * 85 * t) + Math.sin(2 * Math.PI * 85.5 * t));
            });
        } },
        train: { secs: 4.4, fill(L, R, rand, secs) {
            bed(L, R, rand, n => {
                const lp = new Biquad('lp', 260), bp = new Biquad('bp', 800, 0.5);
                return t => (1 + 0.12 * Math.sin(2 * Math.PI * 2 * t / secs)) * (lp.run(n.brown()) * 1.1 + 0.15 * bp.run(n.pink()));
            });
            // Clickety-clack: two bogies over each rail joint, four joints a loop.
            for (let car = 0; car < 4; car++) for (const off of [0, 0.13]) {
                const at = car * 1.1 + off + 0.15 + (rand() - 0.5) * 0.015, a = 0.55 + rand() * 0.2;
                place(L, R, at, 0.15, (rand() - 0.5) * 0.4, ((th, d) => t => a * (th(t) + 0.5 * d()))(thump(95, 60, 0.05), drop(rand, 1800, 0.012, 1.5)));
            }
        } },
        dryer: { secs: 4.8, fill(L, R, rand) {
            bed(L, R, rand, n => { const lp = new Biquad('lp', 420); return t => lp.run(n.brown()) + 0.025 * Math.sin(2 * Math.PI * 120 * t) + 0.02 * Math.sin(2 * Math.PI * 50 * t); });
            for (const at of [0.3, 1.1, 1.85, 2.5, 3.4, 4.1]) {
                const a = 0.4 + rand() * 0.4;
                place(L, R, at + rand() * 0.08, 0.3, (rand() - 0.5) * 0.5, ((d, th) => t => a * (d() + th(t)))(drop(rand, 160, 0.07, 0.9), thump(90, 60, 0.06)));
            }
        } },
        spaceship: { secs: 8, fill(L, R, rand) {
            bed(L, R, rand, (n, ch) => {
                const lp = new Biquad('lp', 180);
                return t => (1 + 0.15 * Math.sin(2 * Math.PI * 0.25 * t)) * (lp.run(n.brown()) * 1.3 +
                    0.08 * Math.sin(2 * Math.PI * 55 * t) + 0.08 * Math.sin(2 * Math.PI * (55.375 + ch * 0.125) * t) +
                    0.04 * Math.sin(2 * Math.PI * 110.25 * t) + 0.03 * Math.sin(2 * Math.PI * 82.5 * t)) + 0.004 * Math.sin(2 * Math.PI * 1760 * t);
            });
        } },

        crickets: { secs: 12, fill(L, R, rand, secs) {
            bed(L, R, rand, n => { const lp = new Biquad('lp', 900); return () => 0.08 * lp.run(n.pink()) + 0.05 * n.brown(); });
            for (const period of [0.6, 0.75, 0.8, 1]) {
                const f = 4200 + rand() * 800, a = 0.1 + rand() * 0.2, pan = rand() * 1.8 - 0.9, start = rand() * period;
                for (let at = start; at < secs; at += period) {
                    if (rand() < 0.08) continue;   // a pause, now and then
                    for (let p = 0; p < 3; p++) {
                        place(L, R, at + p * 0.034, 0.018, pan, t => a * Math.sin(2 * Math.PI * f * t) * Math.sin(Math.PI * t / 0.018) ** 2);
                    }
                }
            }
        } },
        campfire: { secs: 10, fill(L, R, rand, secs) {
            const roar = wobble(rand, secs, 3, 3);
            bed(L, R, rand, n => { const lp = new Biquad('lp', 420); return t => (0.6 + 0.25 * roar(t)) * lp.run(n.brown()); });
            // Crackles: a few one-sample clicks close together.
            for (const at of arrivals(rand, 14, secs)) {
                const a = 0.05 + 0.5 * rand() ** 4, pan = rand() * 1.6 - 0.8;
                for (let k = 1 + Math.floor(rand() * 4); k > 0; k--) place(L, R, at + rand() * 0.008, 2 / RATE, pan, () => a * (rand() < 0.5 ? 1 : -1));
            }
            for (const at of arrivals(rand, 0.5, secs)) {
                const a = 0.4 + rand() * 0.5;
                place(L, R, at, 0.07, rand() * 1.2 - 0.6, (d => () => a * d())(drop(rand, 700 + rand() * 600, 0.01, 1)));
            }
        } },
        clock: { secs: 2, peak: 0.8, fill(L, R, rand) {
            bed(L, R, rand, n => { const lp = new Biquad('lp', 900); return () => 0.004 * lp.run(n.pink()); });
            for (const [at, hi, pan] of [[0, 1, -0.15], [1, 0.82, 0.15]]) {
                place(L, R, at, 0.06, pan, (d => t => (Math.sin(2 * Math.PI * 3200 * hi * t) * 0.6 + Math.sin(2 * Math.PI * 5100 * hi * t) * 0.3) * Math.exp(-t / 0.012) +
                    0.5 * Math.sin(2 * Math.PI * 900 * hi * t) * Math.exp(-t / 0.006) + d())(drop(rand, 4000, 0.002, 0.7)));
            }
        } },
        heartbeat: { secs: 4, peak: 0.8, fill(L, R, rand) {
            for (let beat = 0; beat < 4; beat++) {
                place(L, R, beat + 0.05, 0.4, 0, thump(65, 42, 0.06, 0.012));
                place(L, R, beat + 0.33, 0.3, 0, (th => t => 0.7 * th(t))(thump(80, 58, 0.045, 0.01)));
            }
        } },
        purr: { secs: 8.4, fill(L, R, rand) {
            // Breathing in (softer, a little slower) and out, twice a loop.
            bed(L, R, rand, n => {
                const lp = new Biquad('lp', 320), lp2 = new Biquad('lp', 900);
                let phase = 0, last = 0;
                return t => {
                    const b = t % 4.2, out = b >= 1.9, x = out ? (b - 1.9) / 2.3 : b / 1.9;
                    const rate = out ? 26 : 23.5, level = (out ? 1 : 0.6) * Math.sin(Math.PI * x) ** 0.6;
                    phase += rate * (t - last); last = t;
                    const pulse = Math.max(0, Math.sin(2 * Math.PI * phase)) ** 6;
                    return level * pulse * (lp.run(n.brown()) * 2 + 0.25 * lp2.run(n.pink()));
                };
            });
        } },
        vinyl: { secs: 9, rms: 0.09, fill(L, R, rand, secs) {
            bed(L, R, rand, n => { const hp = new Biquad('hp', 3000), lp = new Biquad('lp', 9000), lo = new Biquad('lp', 60); return () => 0.08 * lp.run(hp.run(n.white())) + 0.1 * lo.run(n.brown()); });
            for (const at of arrivals(rand, 45, secs)) {
                const a = 0.02 + 0.12 * rand() ** 3;
                place(L, R, at, 0.002, rand() - 0.5, () => a * (rand() * 2 - 1));
            }
            for (const at of arrivals(rand, 1.6, secs)) {
                const a = 0.2 + 0.4 * rand();
                place(L, R, at, 0.004, rand() - 0.5, t => a * (t < 0.0008 ? 1 : -0.5) * Math.exp(-t / 0.001));
            }
            // A scratch on the record, once a turn at 33⅓.
            for (let at = 0.4; at < secs; at += 1.8) place(L, R, at, 0.02, 0.1, (d => () => 0.35 * d())(drop(rand, 1200, 0.003, 0.6)));
        } },
        womb: { secs: 8, fill(L, R, rand) {
            bed(L, R, rand, n => { const lp = new Biquad('lp', 450); return t => (0.5 + 0.5 * Math.sin(Math.PI * 1.25 * t) ** 2) * lp.run(n.brown()); });
            for (let beat = 0; beat < 10; beat++) {
                place(L, R, beat * 0.8 + 0.1, 0.35, 0, (th => t => 0.6 * th(t))(thump(55, 38, 0.06, 0.015)));
                place(L, R, beat * 0.8 + 0.36, 0.3, 0, (th => t => 0.4 * th(t))(thump(62, 45, 0.05, 0.012)));
            }
        } },
        static: { secs: 6, fill(L, R, rand, secs) {
            const whistle = wobble(rand, secs, 1, 3), talk = wobble(rand, secs, 20, 6);
            bed(L, R, rand, n => {
                const bp = new Biquad('bp', 2500, 0.5), voice = new Biquad('bp', 700, 2);
                let phase = 0, last = 0;
                return t => {
                    phase += (1500 + 700 * whistle(t)) * (t - last); last = t;
                    return 0.6 * bp.run(n.white()) + 0.05 * Math.sin(2 * Math.PI * phase) + 0.5 * Math.max(0, talk(t)) * voice.run(n.white());
                };
            });
            for (const at of arrivals(rand, 6, secs)) { const a = 0.3 * rand(); place(L, R, at, 0.003, rand() - 0.5, () => a * (rand() * 2 - 1)); }
        } },
    };

    // Binaural beats: a tone in each ear, `beat` Hz apart (headphones only).
    for (const [name, beat] of [['delta', 2], ['theta', 6], ['alpha', 10]]) {
        RECIPES['binaural-' + name] = { secs: 1, seamless: true, fill(L, R) {
            for (let i = 0; i < L.length; i++) {
                const t = i / RATE;
                L[i] = 0.25 * Math.sin(2 * Math.PI * 200 * t);
                R[i] = 0.25 * Math.sin(2 * Math.PI * (200 + beat) * t);
            }
        } };
    }

    // ---- Baking ------------------------------------------------------------------------

    const FADE = 0.5;   // seconds of tail crossfaded into the head

    function bake(recipe, seed) {
        const rand = random(seed);
        const n = Math.round(recipe.secs * RATE), f = recipe.seamless ? 0 : Math.round(FADE * RATE);
        const L = new Float32Array(n + f), R = new Float32Array(n + f);
        recipe.fill(L, R, rand, recipe.secs);
        const out = [new Float32Array(n), new Float32Array(n)];
        [L, R].forEach((x, c) => {
            const y = out[c];
            for (let i = 0; i < n; i++) y[i] = x[i];
            // Equal power: noise adds as power, not amplitude.
            for (let i = 0; i < f; i++) {
                const a = i / f;
                y[i] = x[i] * Math.sin(a * Math.PI / 2) + x[n + i] * Math.cos(a * Math.PI / 2);
            }
        });
        // Level: a steady sound to a common loudness; a sparse one (ticks, beats, thunder) by its peak.
        let peak = 0, sum = 0;
        for (const y of out) for (let i = 0; i < n; i++) { peak = Math.max(peak, Math.abs(y[i])); sum += y[i] * y[i]; }
        const rms = Math.sqrt(sum / (2 * n));
        const gain = recipe.peak ? (recipe.peak === true ? 0.9 : recipe.peak) / (peak || 1) : (recipe.rms || 0.2) / (rms || 1);
        // A soft knee above 0.7, so a loud drop rounds off instead of clipping.
        for (const y of out) for (let i = 0; i < n; i++) {
            const v = y[i] * gain, a = Math.abs(v);
            y[i] = a <= 0.7 ? v : Math.sign(v) * (0.7 + 0.29 * Math.tanh((a - 0.7) / 0.29));
        }
        return { secs: recipe.secs, channels: out, gain: recipe.gain ?? 1 };
    }

    // Every loop of a sound: [{ secs, channels: [L, R], gain }].
    function render(kind, seed = 7) {
        const recipe = RECIPES[kind];
        if (!recipe) return null;
        const layers = [bake(recipe, seed)];
        if (recipe.layer) layers.push(bake(recipe.layer, seed + 1));
        return layers;
    }

    // Names for toasts; the panel's own list (settings.js) is checked against these.
    const NAMES = {
        white: 'White noise', pink: 'Pink noise', brown: 'Brown noise', grey: 'Grey noise', blue: 'Blue noise', violet: 'Violet noise',
        rain: 'Rain', downpour: 'Downpour', roof: 'Rain on a tin roof', tent: 'Rain on a tent', storm: 'Thunderstorm',
        waterfall: 'Waterfall', creek: 'Babbling creek', ocean: 'Ocean surf', wind: 'Wind', fan: 'Box fan', ceiling: 'Ceiling fan',
        ac: 'Air conditioner', plane: 'Airplane cabin', train: 'Night train', dryer: 'Clothes dryer', spaceship: 'Starship engine room',
        crickets: 'Crickets', campfire: 'Campfire', clock: 'Ticking clock', heartbeat: 'Heartbeat', purr: 'Purring cat',
        vinyl: 'Vinyl crackle', womb: 'Womb', static: 'Radio static',
        'binaural-delta': 'Binaural delta (2 Hz)', 'binaural-theta': 'Binaural theta (6 Hz)', 'binaural-alpha': 'Binaural alpha (10 Hz)',
    };

    return { RATE, KINDS: Object.keys(RECIPES), NAMES, render };
})();

// ---- Playing it ------------------------------------------------------------------------

class FlipSound {
    constructor() {
        this.ctx = null;
        this.slots = [null, null];      // { kind, sources, gain }
        this.buffers = new Map();       // kind → AudioBuffers
        this.log = [];                  // what was played, for the smoke test
        this.volume = [0, 0];
        this.toneValue = 0;
    }

    // Web Audio may only start after a gesture; every pointer or key calls this.
    unlock() {
        if (!this.ctx) {
            const Ctx = window.AudioContext || window.webkitAudioContext;
            if (!Ctx) return;
            this.ctx = new Ctx();
            const c = this.ctx;
            this.master = c.createGain();
            this.master.connect(c.destination);
            this.lowpass = c.createBiquadFilter(); this.lowpass.type = 'lowpass';
            this.highpass = c.createBiquadFilter(); this.highpass.type = 'highpass';
            this.lowpass.connect(this.highpass); this.highpass.connect(this.master);
            this.chimes = c.createGain();
            this.chimes.connect(c.destination);
            c.onstatechange = () => this.onchange?.();
            this.tone(this.toneValue);
        }
        if (this.ctx.state === 'suspended' && !this.paused) this.ctx.resume().catch(() => {});
    }

    get running() { return !!this.ctx && this.ctx.state === 'running'; }

    // -1 (dark) .. 1 (bright)
    tone(t) {
        this.toneValue = t;
        if (!this.ctx) return;
        const now = this.ctx.currentTime;
        this.lowpass.frequency.setTargetAtTime(t < 0 ? 16000 * 2 ** (t * 5) : 16000, now, 0.1);
        this.highpass.frequency.setTargetAtTime(t > 0 ? 20 * 2 ** (t * 5) : 20, now, 0.1);
    }

    buffersFor(kind) {
        if (!this.buffers.has(kind)) {
            const layers = FlipNoise.render(kind);
            this.buffers.set(kind, layers && layers.map(layer => {
                const b = this.ctx.createBuffer(2, layer.channels[0].length, FlipNoise.RATE);
                b.copyToChannel(layer.channels[0], 0);
                b.copyToChannel(layer.channels[1], 1);
                return { buffer: b, gain: layer.gain };
            }));
        }
        return this.buffers.get(kind);
    }

    // Slot 0 or 1 plays `kind` (or nothing: 'off' or null) at `volume` 0..1.
    noise(slot, kind, volume) {
        if (!this.ctx) return;
        const c = this.ctx, now = c.currentTime, cur = this.slots[slot];
        const level = Math.max(0, Math.min(1, volume)) ** 2;
        if (cur && cur.kind === kind) {
            cur.gain.gain.setTargetAtTime(level, now, 0.25);
            return;
        }
        if (cur) {
            cur.gain.gain.cancelScheduledValues(now);
            cur.gain.gain.setTargetAtTime(0, now, 0.25);
            cur.sources.forEach(s => s.stop(now + 1.5));
            this.slots[slot] = null;
        }
        const layers = kind && kind !== 'off' ? this.buffersFor(kind) : null;
        if (!layers) return;
        const gain = c.createGain();
        gain.gain.setValueAtTime(0, now);
        gain.gain.setTargetAtTime(level, now, 0.6);
        gain.connect(this.lowpass);
        const sources = layers.map(({ buffer, gain: g }) => {
            const s = c.createBufferSource();
            s.buffer = buffer; s.loop = true;
            const lg = c.createGain(); lg.gain.value = g;
            s.connect(lg); lg.connect(gain);
            // A ticking clock ticks on the second.
            const offset = kind === 'clock' ? (Date.now() % 2000) / 1000 : 0;
            s.start(now, offset);
            return s;
        });
        this.slots[slot] = { kind, sources, gain };
        this.log.push(['noise', kind]);
    }

    silence() {
        this.noise(0, null, 0);
        this.noise(1, null, 0);
    }

    pause() { this.paused = true; this.ctx?.suspend().catch(() => {}); }
    resume() { this.paused = false; if (this.ctx && this.ctx.state === 'suspended') this.ctx.resume().catch(() => {}); }

    close() {
        this.ctx?.close().catch(() => {});
        this.ctx = null;
    }

    // ---- Struck and blown things -----------------------------------------------------------

    // One sine partial with a quick attack and an exponential decay.
    partial(at, freq, amp, decay, bus = this.chimes, type = 'sine') {
        const c = this.ctx, o = c.createOscillator(), g = c.createGain();
        o.type = type;
        o.frequency.value = freq;
        g.gain.setValueAtTime(0, at);
        g.gain.linearRampToValueAtTime(amp, at + 0.004);
        g.gain.setTargetAtTime(0, at + 0.004, decay / 4);
        o.connect(g); g.connect(bus);
        o.start(at); o.stop(at + decay * 1.6 + 0.1);
        return o;
    }

    bell(at, f, amp, decay) {
        for (const [r, a, d] of [[0.5, 0.35, 1.2], [1, 1, 1], [1.183, 0.5, 0.8], [1.506, 0.4, 0.6], [2, 0.45, 0.5], [2.514, 0.25, 0.4], [2.662, 0.2, 0.35], [3.011, 0.15, 0.3], [4.166, 0.08, 0.2]]) {
            this.partial(at, f * r, amp * a * 0.18, decay * d);
        }
    }

    tube(at, f, amp, decay) {
        for (const [r, a, d] of [[1, 1, 1], [2.76, 0.5, 0.6], [5.4, 0.25, 0.35], [8.93, 0.12, 0.2]]) this.partial(at, f * r, amp * a * 0.22, decay * d);
    }

    pipe(at, f, len, amp) {
        const c = this.ctx, o = c.createOscillator(), g = c.createGain(), lp = c.createBiquadFilter();
        o.type = 'triangle'; o.frequency.value = f;
        lp.type = 'lowpass'; lp.frequency.value = f * 3;
        g.gain.setValueAtTime(0, at);
        g.gain.linearRampToValueAtTime(amp * 0.35, at + 0.03);
        g.gain.setValueAtTime(amp * 0.3, at + len - 0.04);
        g.gain.linearRampToValueAtTime(0, at + len);
        o.connect(lp); lp.connect(g); g.connect(this.chimes);
        o.start(at); o.stop(at + len + 0.05);
    }

    beep(at, f, len, amp) {
        const c = this.ctx, o = c.createOscillator(), g = c.createGain();
        o.type = 'square'; o.frequency.value = f;
        g.gain.setValueAtTime(amp * 0.08, at);
        g.gain.setValueAtTime(0, at + len);
        o.connect(g); g.connect(this.chimes);
        o.start(at); o.stop(at + len + 0.01);
    }

    // A meow: a buzzy tone through two formants, rising then falling.
    meow(at, amp, pitch = 1) {
        const c = this.ctx, o = c.createOscillator(), g = c.createGain(), f1 = c.createBiquadFilter(), f2 = c.createBiquadFilter();
        o.type = 'sawtooth';
        o.frequency.setValueAtTime(420 * pitch, at);
        o.frequency.linearRampToValueAtTime(680 * pitch, at + 0.16);
        o.frequency.linearRampToValueAtTime(470 * pitch, at + 0.6);
        for (const [f, q, from, to] of [[f1, 5, 600, 950], [f2, 6, 1500, 1900]]) {
            f.type = 'bandpass'; f.Q.value = q;
            f.frequency.setValueAtTime(from, at);
            f.frequency.linearRampToValueAtTime(to, at + 0.2);
            f.frequency.linearRampToValueAtTime(from * 0.9, at + 0.6);
            o.connect(f); f.connect(g);
        }
        g.gain.setValueAtTime(0, at);
        g.gain.linearRampToValueAtTime(amp * 0.9, at + 0.05);
        g.gain.setValueAtTime(amp * 0.8, at + 0.45);
        g.gain.linearRampToValueAtTime(0, at + 0.62);
        g.connect(this.chimes);
        o.start(at); o.stop(at + 0.65);
    }

    chirp(at, amp) {
        const c = this.ctx, o = c.createOscillator(), g = c.createGain();
        o.frequency.setValueAtTime(2600, at);
        o.frequency.exponentialRampToValueAtTime(4600, at + 0.06);
        g.gain.setValueAtTime(0, at);
        g.gain.linearRampToValueAtTime(amp * 0.25, at + 0.01);
        g.gain.linearRampToValueAtTime(0, at + 0.07);
        o.connect(g); g.connect(this.chimes);
        o.start(at); o.stop(at + 0.08);
    }

    // ---- Chimes ----------------------------------------------------------------------------

    // The Westminster changes, in E (the bells: G#4 F#4 E4 B3).
    static WESTMINSTER = [[0, 1, 2, 3], [2, 0, 1, 3], [2, 1, 0, 2], [0, 2, 1, 3], [3, 1, 0, 2]];

    // info: FlipLogic.chime(); count: strike the hours.
    chime(sound, info, volume, count) {
        if (!this.running || !info) return;
        const t0 = this.ctx.currentTime + 0.05, v = Math.max(0, Math.min(1, volume)) ** 1.5;
        const strikes = count ? info.hour : 1;
        this.log.push(['chime', sound, info.at, strikes]);
        if (sound === 'westminster') {
            const NOTES = [415.3, 370, 329.6, 246.9];
            const changes = { quarter: [0], half: [1, 2], three: [3, 4, 0], hour: [1, 2, 3, 4] }[info.at];
            let t = t0;
            for (const ch of changes) {
                FlipSound.WESTMINSTER[ch].forEach((n, i) => this.tube(t + i * 0.62, NOTES[n], v, 3));
                t += 4 * 0.62 + 0.9;
            }
            if (info.at === 'hour') for (let i = 0; i < strikes; i++) this.tube(t + 0.8 + i * 2, 164.8, v * 1.2, 6);
            return;
        }
        if (sound === 'ship') {
            // Ship's bells: pairs, then the odd one, for each half hour of the watch.
            let t = t0;
            for (let i = 0; i < info.bells; i++) {
                this.bell(t, 880, v, 2.4);
                t += i % 2 === 0 && i + 1 < info.bells ? 0.36 : 1.1;
            }
            return;
        }
        const half = info.at !== 'hour';
        if (sound === 'cuckoo') {
            const calls = half ? 1 : strikes;
            for (let i = 0; i < calls; i++) { this.pipe(t0 + i * 0.75, 1174.7, 0.2, v); this.pipe(t0 + i * 0.75 + 0.27, 987.8, 0.3, v); }
        } else if (sound === 'beep') {
            this.beep(t0, 4096, 0.07, v);
            if (!half) this.beep(t0 + 0.15, 4096, 0.07, v);
        } else if (sound === 'bowl') {
            for (const [r, a, d] of [[1, 1, 9], [2.71, 0.5, 6], [5.15, 0.25, 3.5], [8.4, 0.1, 2]]) {
                this.partial(t0, 220 * r, v * a * 0.2, d);
                this.partial(t0, 220 * r + 0.7, v * a * 0.15, d);
            }
        } else if (sound === 'meow') {
            const calls = half ? 1 : Math.min(strikes, 12);
            for (let i = 0; i < calls; i++) this.meow(t0 + i * 0.85, v, 1 + (i % 3) * 0.04);
        } else {
            const calls = half ? 1 : strikes;
            for (let i = 0; i < calls; i++) this.bell(t0 + i * 1.8, half ? 660 : 523.25, v, 3.2);
        }
    }

    // One round of a finished timer's alarm; the clock calls it again while it rings.
    ring(sound, volume) {
        if (!this.running) return;
        const t0 = this.ctx.currentTime + 0.02, v = Math.max(0.05, Math.min(1, volume));
        this.log.push(['ring', sound]);
        if (sound === 'bell') this.bell(t0, 660, v, 2);
        else if (sound === 'ding') this.bell(t0, 1568, v * 0.8, 1.2);
        else if (sound === 'chirp') for (let i = 0; i < 3; i++) this.chirp(t0 + i * 0.12, v);
        else if (sound === 'meow') this.meow(t0, v);
        else for (let i = 0; i < 4; i++) this.beep(t0 + i * 0.15, 2730, 0.09, v * 1.5);
    }

    // The flap landing: a tick of plastic and a little thump.
    clack(volume, delay = 0) {
        if (!this.running || !(volume > 0)) return;
        const c = this.ctx, at = c.currentTime + delay;
        if (!this.click) {
            const n = Math.round(0.03 * c.sampleRate);
            this.click = c.createBuffer(1, n, c.sampleRate);
            const d = this.click.getChannelData(0);
            for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * Math.exp(-i / (0.004 * c.sampleRate));
        }
        const s = c.createBufferSource(), bp = c.createBiquadFilter(), g = c.createGain();
        s.buffer = this.click;
        bp.type = 'bandpass'; bp.frequency.value = 2000 + Math.random() * 600; bp.Q.value = 1.2;
        g.gain.value = volume * 0.7;
        s.connect(bp); bp.connect(g); g.connect(this.chimes);
        s.start(at);
        this.partial(at, 150, volume * 0.25, 0.03);
    }
}
