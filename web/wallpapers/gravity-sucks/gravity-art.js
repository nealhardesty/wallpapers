// ============================================================================
// Gravity Sucks — procedural pixel-art sprite baker, deep-space Bayer-dithered
// nebula, VFX, and adaptive HUD renderer (SPEC §10.56).
//
// Zero external image assets. Every planet, ringed giant, star, pulsar,
// galaxy, comet, asteroid, and glow is baked lazily onto offscreen canvases
// once per look/theme — never per-frame getImageData, shadowBlur, or
// per-particle radial gradients.
// ============================================================================

const GravityArt = (() => {
    'use strict';

    const TAU = Math.PI * 2;
    const BAYER4 = [
        0, 8, 2, 10,
        12, 4, 14, 6,
        3, 11, 1, 9,
        15, 7, 13, 5,
    ];

    // 6 planet color palettes (8-stop shading ramp + 4 secondary accent stops for Ocean continents)
    const PALETTE_ACCENTS = ['#45caff', '#52e2b4', '#b999ff', '#ff96bc', '#ffbc58', '#c6d9fc'];
    const PALETTE_HEX = [
        // 0: Azure
        ['111538', '202563', '29429f', '2967d1', '249df4', '4cdbfc', '97f9ff', 'f0ffff', '18466c', '1a928a', '52cf7b', 'b8ee75'],
        // 1: Jade
        ['0e1c39', '163454', '185966', '178277', '1dc698', '5af3ba', 'b8ffbc', 'f2ffe2', '235473', '468751', '9ed651', 'f0f78a'],
        // 2: Violet
        ['1a123c', '31205d', '503398', '7550c8', '9e70f6', 'c496ff', 'efceff', 'fff3ff', '522e85', 'ac539a', 'f692d0', 'ffc6e5'],
        // 3: Rose
        ['241338', '491b53', '7c285e', 'b33b75', 'ee6099', 'ff93b4', 'ffcabb', 'fff4de', '672958', 'b95572', 'ff9679', 'ffda93'],
        // 4: Amber
        ['241437', '4e204b', '8b3042', 'c44f32', 'f78b32', 'ffc451', 'ffee94', 'fffbd9', '7d3439', 'c76d30', 'eac347', 'fff6a8'],
        // 5: Frost
        ['131736', '253058', '3d5483', '5d7ca6', '8aadd6', 'b6dbf4', 'e0f9ff', 'ffffff', '33497c', '526ba5', '85b4e8', 'd1f8fa'],
    ];
    const PALETTE_RGB = PALETTE_HEX.map(list => list.map(hex => {
        const n = parseInt(hex, 16);
        return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
    }));

    // 4 universe visual themes
    const THEMES = {
        classic: {
            name: 'Classic Indigo',
            bg: '#05091c',
            gasBase: [5, 8, 26], gasA: [58, 92, 264], gasB: [172, -35, -50],
            dustBase: [5, 7, 22], dustA: [82, 106, 255], dustB: [94, -39, 0],
            stars: ['#b3c7ff', '#c4abff'],
            sparkles: ['#9cbeff', '#72e6ff', '#ffc675', '#cca2ff'],
            hudBg: 'rgba(14, 19, 46, 0.84)',
            hudBorder: 'rgba(181, 202, 255, 0.22)',
            hudText: '#f4f8ff',
            hudMuted: '#9db1df',
            hudAccent: '#7aa8ff',
            crt: false,
        },
        ember: {
            name: 'Ember Nebula',
            bg: '#13070e',
            gasBase: [20, 7, 14], gasA: [220, 76, 86], gasB: [35, 110, -40],
            dustBase: [16, 6, 12], dustA: [235, 124, 58], dustB: [-50, -35, 65],
            stars: ['#ffd5b3', '#ffae9e'],
            sparkles: ['#ffd27a', '#ff8e66', '#ffc5dc', '#ffe9a8'],
            hudBg: 'rgba(34, 14, 22, 0.85)',
            hudBorder: 'rgba(255, 185, 140, 0.24)',
            hudText: '#fff5ee',
            hudMuted: '#dfad9a',
            hudAccent: '#ff9d5c',
            crt: false,
        },
        emerald: {
            name: 'Emerald Void',
            bg: '#041212',
            gasBase: [4, 18, 18], gasA: [36, 188, 168], gasB: [74, 48, 80],
            dustBase: [3, 14, 16], dustA: [52, 212, 160], dustB: [40, -40, 92],
            stars: ['#a8f5e0', '#96d8ff'],
            sparkles: ['#72f5c8', '#78dcff', '#c8ff8c', '#a8b8ff'],
            hudBg: 'rgba(7, 29, 30, 0.85)',
            hudBorder: 'rgba(130, 238, 212, 0.22)',
            hudText: '#edfff9',
            hudMuted: '#89c9bc',
            hudAccent: '#52e2b4',
            crt: false,
        },
        crt: {
            name: 'Retro CRT',
            bg: '#050c08',
            gasBase: [5, 12, 8], gasA: [34, 152, 82], gasB: [28, 72, 22],
            dustBase: [4, 10, 7], dustA: [54, 188, 104], dustB: [18, 44, 10],
            stars: ['#88f5a8', '#5fd688'],
            sparkles: ['#aaffbe', '#72f09c', '#d8ff96', '#66e0b4'],
            hudBg: 'rgba(7, 20, 12, 0.88)',
            hudBorder: 'rgba(122, 245, 158, 0.28)',
            hudText: '#d6ffe0',
            hudMuted: '#78c48d',
            hudAccent: '#6eff9c',
            crt: true,
        },
    };
    const THEME_ORDER = Object.keys(THEMES);

    // Ring style per surface type for Giant planets (stage 3)
    const GIANT_RINGS = [
        { name: 'ice',    tilt: -0.32, inner: 1.24, outer: 1.98, cols: ['#36588c', '#589ad6', '#8de0ff', '#dffbff'] },
        { name: 'ochre',  tilt: -0.48, inner: 1.26, outer: 2.05, cols: ['#543326', '#8d5538', '#c68352', '#f3c78d'] },
        { name: 'gold',   tilt: -0.26, inner: 1.24, outer: 1.96, cols: ['#6b272c', '#b34634', '#f29a44', '#ffe999'] },
        { name: 'violet', tilt:  0.42, inner: 1.28, outer: 2.15, cols: ['#3b2468', '#6e45b8', '#b086ff', '#f0d8ff'] },
    ];

    // ---- Fast Deterministic Noise Helpers -----------------------------------
    function lcg(seed) {
        let s = (seed >>> 0) || 1;
        return () => {
            s = (s * 16807) % 2147483647;
            return s / 2147483647;
        };
    }

    function smoothstep(t) {
        return t * t * (3 - 2 * t);
    }

    function hash3(ix, iy, iz, seed) {
        let h = Math.imul(ix, 374761393) ^ Math.imul(iy, 668265263) ^ Math.imul(iz, 2147483647) ^ Math.imul(seed, 1274126177);
        h = Math.imul(h ^ (h >>> 13), 1274126177);
        return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
    }

    function noise3(x, y, z, seed) {
        const ix = Math.floor(x), iy = Math.floor(y), iz = Math.floor(z);
        const fx = smoothstep(x - ix), fy = smoothstep(y - iy), fz = smoothstep(z - iz);
        const c000 = hash3(ix, iy, iz, seed),     c100 = hash3(ix + 1, iy, iz, seed);
        const c010 = hash3(ix, iy + 1, iz, seed), c110 = hash3(ix + 1, iy + 1, iz, seed);
        const c001 = hash3(ix, iy, iz + 1, seed), c101 = hash3(ix + 1, iy, iz + 1, seed);
        const c011 = hash3(ix, iy + 1, iz + 1, seed), c111 = hash3(ix + 1, iy + 1, iz + 1, seed);
        const x00 = c000 + (c100 - c000) * fx, x10 = c010 + (c110 - c010) * fx;
        const x01 = c001 + (c101 - c001) * fx, x11 = c011 + (c111 - c011) * fx;
        const y0 = x00 + (x10 - x00) * fy, y1 = x01 + (x11 - x01) * fy;
        return y0 + (y1 - y0) * fz;
    }

    function fbm3(x, y, z, seed, octaves = 4) {
        let sum = 0, amp = 0.5, norm = 0;
        for (let i = 0; i < octaves; i++) {
            sum += amp * noise3(x, y, z, seed + i * 31);
            norm += amp;
            x *= 2.02; y *= 2.02; z *= 2.02;
            amp *= 0.5;
        }
        return sum / norm;
    }

    function makeCanvas(w, h) {
        const c = document.createElement('canvas');
        c.width = w;
        c.height = h;
        return c;
    }

    function parseHex(hex) {
        const s = hex.startsWith('#') ? hex.slice(1) : hex;
        const n = parseInt(s, 16);
        return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
    }

    // ---- Procedural Pixel-Art Sprite Bank -----------------------------------
    class SpriteBank {
        constructor() {
            this.planets = new Map();
            this.stars = new Map();
            this.neutrons = new Map();
            this.giantRings = new Map();
            this.glows = new Map();
            this.nebulas = new Map();
            this.sparkles = new Map();
            this.asteroids = new Map();
            this.events = new Map();
            this.dustSprite = null;
            this.crtPattern = null;
            this._buildBaseNoise();
        }

        _buildBaseNoise() {
            const rnd = lcg(73915);
            this.nebW = 256;
            this.nebH = 128;
            this.nebField = new Float32Array(this.nebW * this.nebH);
            for (let i = 0; i < this.nebField.length; i++) this.nebField[i] = rnd();
        }

        _tileNoise(u, v, freq) {
            const fx = u * 2 * freq, fy = v * freq;
            const ix = Math.floor(fx), iy = Math.floor(fy);
            const sx = smoothstep(fx - ix), sy = smoothstep(fy - iy);
            const x0 = ix & (2 * freq - 1), x1 = (ix + 1) & (2 * freq - 1);
            const y0 = (iy & (freq - 1)) * this.nebW, y1 = ((iy + 1) & (freq - 1)) * this.nebW;
            const f = this.nebField;
            return ((1 - sx) * f[y0 + x0] + sx * f[y0 + x1]) * (1 - sy)
                 + ((1 - sx) * f[y1 + x0] + sx * f[y1 + x1]) * sy;
        }

        getNebula(themeKey) {
            let entry = this.nebulas.get(themeKey);
            if (entry) return entry;
            const th = THEMES[themeKey] || THEMES.classic;
            const w = this.nebW, h = this.nebH;
            const cGas = makeCanvas(w, h), ctxG = cGas.getContext('2d');
            const cDust = makeCanvas(w, h), ctxD = cDust.getContext('2d');
            const imgG = ctxG.createImageData(w, h);
            const imgD = ctxD.createImageData(w, h);
            const dG = imgG.data, dD = imgD.data;

            for (let y = 0; y < h; y++) {
                const v = y / h;
                for (let x = 0; x < w; x++) {
                    const u = x / w;
                    const wx = u + 0.06 * (this._tileNoise(u, v, 4) - 0.5) + 0.022 * (this._tileNoise(u, v, 8) - 0.5);
                    const wy = v + 0.11 * (this._tileNoise(u + 0.4, v + 0.2, 4) - 0.5) + 0.04 * (this._tileNoise(u + 0.4, v + 0.2, 8) - 0.5);
                    let amp = 0.49, p = 0;
                    for (let f = 4; f <= h; f *= 2) {
                        p += amp * (this._tileNoise(wx + 0.17, wy + 0.61, f) - 0.5);
                        amp *= 0.7;
                    }
                    const band = Math.sin(Math.PI * (wx + wy + p * 0.32 - 0.75));
                    const m = Math.exp(-3.4 * band * band);
                    const b = Math.max(0, 0.54 + p);
                    const dith = (BAYER4[(x & 3) + 4 * (y & 3)] + 0.5) / 16;
                    const qG = Math.floor(((0.08 + 1.3 * m) * b * b * b) * 16 + dith) / 16;
                    const hueMix = smoothstep(this._tileNoise(wx, wy, 4));
                    const idx = (y * w + x) * 4;
                    dG[idx]     = Math.min(255, Math.max(0, th.gasBase[0] + qG * (th.gasA[0] + th.gasB[0] * hueMix)));
                    dG[idx + 1] = Math.min(255, Math.max(0, th.gasBase[1] + qG * (th.gasA[1] + th.gasB[1] * hueMix)));
                    dG[idx + 2] = Math.min(255, Math.max(0, th.gasBase[2] + qG * (th.gasA[2] + th.gasB[2] * hueMix)));
                    dG[idx + 3] = 255;

                    const qD = Math.floor((Math.max(0, 0.09 - p) * (0.3 + m)) * 16 + dith) / 16;
                    dD[idx]     = Math.min(255, Math.max(0, th.dustBase[0] + qD * (th.dustA[0] + th.dustB[0] * hueMix)));
                    dD[idx + 1] = Math.min(255, Math.max(0, th.dustBase[1] + qD * (th.dustA[1] + th.dustB[1] * hueMix)));
                    dD[idx + 2] = Math.min(255, Math.max(0, th.dustBase[2] + qD * (th.dustA[2] + th.dustB[2] * hueMix)));
                    dD[idx + 3] = Math.min(255, 14 + Math.abs(p) * 430);
                }
            }
            ctxG.putImageData(imgG, 0, 0);
            ctxD.putImageData(imgD, 0, 0);
            entry = { gas: ctxG.createPattern(cGas, 'repeat'), dust: ctxD.createPattern(cDust, 'repeat') };
            this.nebulas.set(themeKey, entry);
            return entry;
        }

        getGlow(hex) {
            let spr = this.glows.get(hex);
            if (spr) return spr;
            const s = 64;
            spr = makeCanvas(s, s);
            const g = spr.getContext('2d');
            const grad = g.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s / 2);
            grad.addColorStop(0, hex);
            grad.addColorStop(0.45, hex + '88');
            grad.addColorStop(1, hex + '00');
            g.fillStyle = grad;
            g.fillRect(0, 0, s, s);
            this.glows.set(hex, spr);
            return spr;
        }

        getSparkles(themeKey) {
            let list = this.sparkles.get(themeKey);
            if (list) return list;
            const th = THEMES[themeKey] || THEMES.classic;
            list = th.sparkles.map(color => {
                const s = 32;
                const c = makeCanvas(s, s);
                const g = c.getContext('2d');
                g.globalAlpha = 0.44;
                g.drawImage(this.getGlow(color), 0, 0, s, s);
                g.globalAlpha = 1;
                g.fillStyle = color;
                const mid = s / 2;
                g.fillRect(mid - 5, mid - 1, 10, 2);
                g.fillRect(mid - 1, mid - 6, 2, 12);
                g.fillStyle = '#fffbe9';
                g.fillRect(mid - 2, mid - 2, 4, 4);
                return c;
            });
            this.sparkles.set(themeKey, list);
            return list;
        }

        getCrtPattern() {
            if (this.crtPattern) return this.crtPattern;
            const c = makeCanvas(4, 4);
            const g = c.getContext('2d');
            g.fillStyle = 'rgba(0, 0, 0, 0.24)';
            g.fillRect(0, 0, 4, 2);
            this.crtPattern = g.createPattern(c, 'repeat');
            return this.crtPattern;
        }

        getDust() {
            if (this.dustSprite) return this.dustSprite;
            const c = makeCanvas(8, 8);
            const g = c.getContext('2d');
            g.fillStyle = '#d8f4ff';
            g.fillRect(3, 1, 2, 6);
            g.fillRect(1, 3, 6, 2);
            g.fillStyle = '#ffffff';
            g.fillRect(3, 3, 2, 2);
            this.dustSprite = c;
            return c;
        }

        // ---- 12-frame 48x48 spinning pixel planet strip ---------------------
        getPlanetStrip(surface, palette) {
            const key = `${surface}:${palette}`;
            let strip = this.planets.get(key);
            if (strip) return strip;

            const frames = 12;
            const sz = 48;
            const half = sz / 2;
            const rad = 21.5;
            const ramp = PALETTE_RGB[palette] || PALETTE_RGB[0];
            strip = makeCanvas(sz * frames, sz);
            const ctx = strip.getContext('2d');
            const img = ctx.createImageData(sz * frames, sz);
            const data = img.data;

            // Precompute deterministic 3D crater centers for Cratered planets
            const craters = [];
            if (surface === 3) {
                const crng = lcg(9101 + palette * 97);
                for (let i = 0; i < 11; i++) {
                    const lon = crng() * TAU;
                    const lat = (crng() - 0.5) * 2.2;
                    craters.push({
                        x: Math.cos(lat) * Math.cos(lon),
                        y: Math.sin(lat),
                        z: Math.cos(lat) * Math.sin(lon),
                        r: 0.16 + crng() * 0.20,
                    });
                }
            }

            const seed = 4129 + surface * 733 + palette * 191;
            const lx = -0.52, ly = -0.44, lz = 0.73;

            for (let f = 0; f < frames; f++) {
                const spin = (TAU * f) / frames;
                const cs = Math.cos(spin), sn = Math.sin(spin);
                const xOff = f * sz;

                for (let py = 0; py < sz; py++) {
                    const ny = (py + 0.5 - half) / rad;
                    const ny2 = ny * ny;
                    for (let px = 0; px < sz; px++) {
                        const nx = (px + 0.5 - half) / rad;
                        const r2 = nx * nx + ny2;
                        if (r2 > 1.0) continue;
                        const nz = Math.sqrt(Math.max(0, 1 - r2));

                        // Rotate point into planet-local coordinates for smooth spin
                        const rx = nx * cs + nz * sn;
                        const ry = ny;
                        const rz = -nx * sn + nz * cs;

                        const ndotl = nx * lx + ny * ly + nz * lz;
                        const dith = (BAYER4[(px & 3) + 4 * (py & 3)] / 16 - 0.5) * 0.16;
                        const light = Math.max(0, Math.min(1, 0.52 + 0.62 * ndotl + dith));

                        let col;
                        if (surface === 0) {
                            // Ocean: continents + deep ocean + drifting clouds + polar ice
                            const cont = fbm3(rx * 2.3 + 4, ry * 2.3 + 4, rz * 2.3 + 4, seed, 4);
                            const cloudAngle = spin * 1.25;
                            const cx = nx * Math.cos(cloudAngle) + nz * Math.sin(cloudAngle);
                            const cz = -nx * Math.sin(cloudAngle) + nz * Math.cos(cloudAngle);
                            const cloud = fbm3(cx * 3.1 + 11, ry * 4.2 + 2, cz * 3.1 + 7, seed + 55, 3);
                            const polar = Math.abs(ry) + (cont - 0.5) * 0.25 > 0.84;

                            if (cloud > 0.66 && light > 0.22) {
                                const ci = Math.min(7, Math.max(4, Math.floor(4 + light * 3.8)));
                                col = ramp[ci];
                            } else if (polar) {
                                col = light > 0.45 ? ramp[7] : ramp[5];
                            } else if (cont > 0.53) {
                                // Land uses secondary accent stops (indices 8..11)
                                const li = Math.min(11, Math.max(8, 8 + Math.floor(light * 3.8)));
                                col = ramp[li];
                            } else {
                                // Ocean water uses primary stops (0..6)
                                const depth = cont > 0.47 ? 1 : 0;
                                const wi = Math.min(6, Math.max(0, Math.floor(light * 5.2) + depth));
                                col = ramp[wi];
                            }
                        } else if (surface === 1) {
                            // Gas giant: warped horizontal bands + oval storm eye
                            const warp = (fbm3(rx * 2.6 + 2, ry * 2.6 + 2, rz * 2.6 + 2, seed, 3) - 0.5) * 0.45;
                            const band = Math.sin((ry * 8.5 + warp * 5.2) * Math.PI * 0.5) * 0.5 + 0.5;
                            const stormD = Math.hypot((rx - 0.42) * 1.4, (ry - 0.22) * 2.4, (rz - 0.86) * 1.4);
                            let shade = light * 0.72 + band * 0.34;
                            if (stormD < 0.34) shade += 0.28 * (1 - stormD / 0.34);
                            const idx = Math.min(7, Math.max(0, Math.floor(shade * 7.2)));
                            col = ramp[idx];
                        } else if (surface === 2) {
                            // Lava: dark obsidian crust with glowing bright magma fissures
                            const n1 = fbm3(rx * 3.4 + 5, ry * 3.4 + 5, rz * 3.4 + 5, seed, 4);
                            const ridge = 1 - Math.abs(n1 - 0.5) * 2;
                            if (ridge > 0.76) {
                                // Glowing magma crack (ignores shadow so it pops even on the dark side!)
                                const hot = (ridge - 0.76) / 0.24;
                                col = hot > 0.55 ? ramp[7] : hot > 0.25 ? ramp[6] : ramp[5];
                            } else {
                                const crust = Math.min(3, Math.max(0, Math.floor(light * 3.2 + (ridge > 0.66 ? 1 : 0))));
                                col = ramp[crust];
                            }
                        } else {
                            // Cratered: shaded regolith with circular impact craters
                            const grain = (fbm3(rx * 4.5, ry * 4.5, rz * 4.5, seed, 3) - 0.5) * 0.16;
                            let shade = light + grain;
                            for (let ci = 0; ci < craters.length; ci++) {
                                const cr = craters[ci];
                                const d = Math.hypot(rx - cr.x, ry - cr.y, rz - cr.z);
                                if (d < cr.r) {
                                    // Inside crater: darkened floor, bright far rim
                                    const edge = d / cr.r;
                                    shade = edge > 0.78 ? shade + 0.18 : shade - 0.28;
                                    break;
                                }
                            }
                            const idx = Math.min(7, Math.max(0, Math.floor(shade * 6.8)));
                            col = ramp[idx];
                        }

                        // Subtle 1-px bright rim on lit limb
                        if (r2 > 0.86 && ndotl > 0.35 && surface !== 2) {
                            col = ramp[Math.min(7, surface === 0 ? 6 : 7)];
                        }

                        const off = (py * (sz * frames) + xOff + px) * 4;
                        data[off] = col[0];
                        data[off + 1] = col[1];
                        data[off + 2] = col[2];
                        data[off + 3] = 255;
                    }
                }
            }
            ctx.putImageData(img, 0, 0);
            this.planets.set(key, strip);
            return strip;
        }

        // ---- Tilted 3D Ring halves for Giant planets (stage 3) --------------
        getGiantRing(surface) {
            let entry = this.giantRings.get(surface);
            if (entry) return entry;

            const style = GIANT_RINGS[surface] || GIANT_RINGS[0];
            const sz = 112;
            const mid = sz / 2;
            const baseR = 24;
            const back = makeCanvas(sz, sz), bCtx = back.getContext('2d');
            const front = makeCanvas(sz, sz), fCtx = front.getContext('2d');
            const bImg = bCtx.createImageData(sz, sz);
            const fImg = fCtx.createImageData(sz, sz);
            const cols = style.cols.map(parseHex);
            const ct = Math.cos(style.tilt), st = Math.sin(style.tilt);

            for (let y = 0; y < sz; y++) {
                for (let x = 0; x < sz; x++) {
                    const dx = (x + 0.5 - mid) / baseR;
                    const dy = (y + 0.5 - mid) / baseR;
                    // Rotate into ring plane, then un-squash Y (perspective tilt ~ 0.34)
                    const rx = dx * ct - dy * st;
                    const ry = (dx * st + dy * ct) / 0.34;
                    const rr = Math.hypot(rx, ry);
                    if (rr < style.inner || rr > style.outer) continue;

                    const t = (rr - style.inner) / (style.outer - style.inner);
                    // Cassini-style pixel gaps
                    if ((t > 0.38 && t < 0.44) || (t > 0.74 && t < 0.78)) continue;

                    const dith = (BAYER4[(x & 3) + 4 * (y & 3)] / 16 - 0.5) * 0.2;
                    const band = Math.sin(t * 20) * 0.3 + 0.55 - (rx > 0.2 && ry < 0 ? 0.35 : 0) + dith;
                    const ci = Math.min(cols.length - 1, Math.max(0, Math.floor(band * cols.length)));
                    const col = cols[ci];
                    const target = ry < 0 ? bImg.data : fImg.data;
                    const off = (y * sz + x) * 4;
                    target[off] = col[0];
                    target[off + 1] = col[1];
                    target[off + 2] = col[2];
                    target[off + 3] = 240;
                }
            }
            bCtx.putImageData(bImg, 0, 0);
            fCtx.putImageData(fImg, 0, 0);
            entry = { back, front, size: sz, baseR };
            this.giantRings.set(surface, entry);
            return entry;
        }

        // ---- 12-frame 64x64 Animated Plasma Star (stage 4) ------------------
        getStarStrip(palette) {
            let strip = this.stars.get(palette);
            if (strip) return strip;

            const frames = 12, sz = 64, half = sz / 2, rad = 22;
            const ramp = PALETTE_RGB[palette] || PALETTE_RGB[4];
            strip = makeCanvas(sz * frames, sz);
            const ctx = strip.getContext('2d');
            const img = ctx.createImageData(sz * frames, sz);
            const data = img.data;
            const seed = 7701 + palette * 211;

            for (let f = 0; f < frames; f++) {
                const ph = (TAU * f) / frames;
                const xOff = f * sz;
                for (let py = 0; py < sz; py++) {
                    const dy = (py + 0.5 - half) / rad;
                    for (let px = 0; px < sz; px++) {
                        const dx = (px + 0.5 - half) / rad;
                        const r = Math.hypot(dx, dy);
                        const ang = Math.atan2(dy, dx);
                        const off = (py * (sz * frames) + xOff + px) * 4;

                        if (r <= 1.0) {
                            const nz = Math.sqrt(Math.max(0, 1 - r * r));
                            const boil = fbm3(dx * 3.8 + Math.cos(ph) * 0.7, dy * 3.8 + Math.sin(ph) * 0.7, nz * 3.8, seed, 3);
                            const limb = Math.pow(nz, 0.35);
                            const dith = (BAYER4[(px & 3) + 4 * (py & 3)] / 16 - 0.5) * 0.14;
                            const val = Math.min(1, Math.max(0, 0.32 + boil * 0.65 * limb + (1 - r) * 0.25 + dith));
                            const ci = Math.min(7, Math.max(2, Math.floor(2 + val * 5.8)));
                            const col = ramp[ci];
                            data[off] = col[0]; data[off + 1] = col[1]; data[off + 2] = col[2]; data[off + 3] = 255;
                        } else if (r < 1.38) {
                            // Flaring solar prominences & corona tongues
                            const wave = Math.sin(ang * 7 + ph) * 0.5 + Math.cos(ang * 11 - ph * 2) * 0.5;
                            const reach = 1.06 + Math.max(0, wave) * 0.28;
                            if (r < reach) {
                                const ci = r < 1.14 ? 6 : 4;
                                const col = ramp[ci];
                                data[off] = col[0]; data[off + 1] = col[1]; data[off + 2] = col[2]; data[off + 3] = 215;
                            }
                        }
                    }
                }
            }
            ctx.putImageData(img, 0, 0);
            this.stars.set(palette, strip);
            return strip;
        }

        // ---- 12-frame 64x64 Spinning Neutron Star / Pulsar (stage 5) --------
        getNeutronStrip(palette) {
            let strip = this.neutrons.get(palette);
            if (strip) return strip;

            const frames = 12, sz = 64, half = sz / 2, rad = 18;
            const ramp = PALETTE_RGB[palette] || PALETTE_RGB[0];
            strip = makeCanvas(sz * frames, sz);
            const ctx = strip.getContext('2d');
            const img = ctx.createImageData(sz * frames, sz);
            const data = img.data;

            for (let f = 0; f < frames; f++) {
                const ph = (TAU * f) / frames;
                const xOff = f * sz;
                for (let py = 0; py < sz; py++) {
                    const dy = (py + 0.5 - half) / rad;
                    for (let px = 0; px < sz; px++) {
                        const dx = (px + 0.5 - half) / rad;
                        const r = Math.hypot(dx, dy);
                        const off = (py * (sz * frames) + xOff + px) * 4;

                        if (r <= 1.0) {
                            const swirl = Math.sin(dy * 9 + Math.atan2(dy, dx) * 2 + ph * 2) * 0.5 + 0.5;
                            const core = 1 - r;
                            const ci = core > 0.45 ? 7 : swirl > 0.52 ? 6 : 4;
                            const col = ramp[ci];
                            data[off] = col[0]; data[off + 1] = col[1]; data[off + 2] = col[2]; data[off + 3] = 255;
                        } else if (r < 1.72) {
                            // Twin tilted glowing pulsar energy rings
                            let hit = false;
                            for (const tilt of [-0.55, 0.55]) {
                                const ct = Math.cos(tilt), st = Math.sin(tilt);
                                const rx = dx * ct - dy * st;
                                const ry = (dx * st + dy * ct) / 0.30;
                                const er = Math.hypot(rx, ry);
                                if (Math.abs(er - 1.38) < 0.14) {
                                    const arc = Math.sin(Math.atan2(ry, rx) * 2 + ph * (tilt > 0 ? 1 : -1));
                                    if (arc > -0.25) { hit = true; break; }
                                }
                            }
                            if (hit) {
                                const col = r < 1.32 ? ramp[7] : ramp[5];
                                data[off] = col[0]; data[off + 1] = col[1]; data[off + 2] = col[2]; data[off + 3] = 235;
                            }
                        }
                    }
                }
            }
            ctx.putImageData(img, 0, 0);
            this.neutrons.set(palette, strip);
            return strip;
        }

        // ---- 12-frame 16x16 Faceted Pixel Asteroids (stone, ember, ice) -----
        getAsteroidStrip(kind) {
            let strip = this.asteroids.get(kind);
            if (strip) return strip;

            const palettes = {
                stone: ['#4c4a6b', '#7b78a1', '#b1add4', '#e2e0f5'],
                ember: ['#6b261b', '#c44d21', '#ffa842', '#fff0a8'],
                ice:   ['#184a78', '#2c9ad6', '#5de6ff', '#e4ffff'],
            };
            const cols = (palettes[kind] || palettes.stone).map(parseHex);
            const frames = 12, sz = 16, half = sz / 2;
            strip = makeCanvas(sz * frames, sz);
            const ctx = strip.getContext('2d');
            const img = ctx.createImageData(sz * frames, sz);
            const data = img.data;

            for (let f = 0; f < frames; f++) {
                const ang0 = (TAU * f) / frames;
                const xOff = f * sz;
                for (let py = 0; py < sz; py++) {
                    const dy = (py + 0.5 - half) / 6.2;
                    for (let px = 0; px < sz; px++) {
                        const dx = (px + 0.5 - half) / 6.2;
                        const r = Math.hypot(dx, dy);
                        const a = Math.atan2(dy, dx) - ang0;
                        // Lumpy asteroid outline
                        const edge = 0.86 + 0.14 * Math.cos(a * 3) + 0.08 * Math.sin(a * 5 + 1.1);
                        if (r > edge) continue;
                        const shade = 0.55 + (-dx * 0.55 - dy * 0.55) * 0.65 - (r > edge - 0.14 ? 0.25 : 0);
                        const ci = Math.min(3, Math.max(0, Math.floor(shade * 3.8)));
                        const col = cols[ci];
                        const off = (py * (sz * frames) + xOff + px) * 4;
                        data[off] = col[0]; data[off + 1] = col[1]; data[off + 2] = col[2]; data[off + 3] = 255;
                    }
                }
            }
            ctx.putImageData(img, 0, 0);
            this.asteroids.set(kind, strip);
            return strip;
        }

        // ---- Spinning Galaxy / Anomaly / Nova / Comet Event Sprites ---------
        getEventSprite(kind) {
            let strip = this.events.get(kind);
            if (strip) return strip;

            if (kind === 'galaxy' || kind === 'anomaly') {
                const frames = 12, sz = 64, half = sz / 2;
                const cols = kind === 'galaxy'
                    ? ['#2c4ba8', '#5c9eff', '#8cf5ff', '#f2ffff'].map(parseHex)
                    : ['#46247d', '#8b4fe0', '#d2a3ff', '#fff0ff'].map(parseHex);
                strip = makeCanvas(sz * frames, sz);
                const ctx = strip.getContext('2d');
                const img = ctx.createImageData(sz * frames, sz);
                const data = img.data;
                for (let f = 0; f < frames; f++) {
                    const ph = (TAU * f) / frames * (kind === 'galaxy' ? 1 : -1);
                    const xOff = f * sz;
                    for (let py = 0; py < sz; py++) {
                        const dy = (py + 0.5 - half) / 28;
                        for (let px = 0; px < sz; px++) {
                            const dx = (px + 0.5 - half) / 28;
                            const r = Math.hypot(dx, dy);
                            if (r > 1.0) continue;
                            const a = Math.atan2(dy, dx);
                            const arm = Math.cos(a * 2 + r * 7.5 - ph) * 0.5 + 0.5;
                            const v = Math.pow(arm, 2.2) * (1 - r * 0.72) + Math.exp(-r * r * 14) * 0.9;
                            if (v < 0.24) continue;
                            const ci = Math.min(3, Math.floor((v - 0.24) * 5.2));
                            const col = cols[ci];
                            const off = (py * (sz * frames) + xOff + px) * 4;
                            data[off] = col[0]; data[off + 1] = col[1]; data[off + 2] = col[2]; data[off + 3] = Math.min(255, Math.floor(v * 340));
                        }
                    }
                }
                ctx.putImageData(img, 0, 0);
            } else if (kind === 'comet') {
                const sz = 24, half = sz / 2;
                strip = makeCanvas(sz, sz);
                const ctx = strip.getContext('2d');
                ctx.drawImage(this.getGlow('#ffdc68'), 0, 0, sz, sz);
                ctx.fillStyle = '#ffe580';
                ctx.fillRect(half - 4, half - 4, 8, 8);
                ctx.fillStyle = '#ffffff';
                ctx.fillRect(half - 2, half - 2, 4, 4);
            }
            this.events.set(kind, strip);
            return strip;
        }
    }

    // ---- Main Canvas Renderer -----------------------------------------------
    class Renderer {
        constructor() {
            this.bank = new SpriteBank();
            this.stars = this._makeStars();
            this.explosionSeeds = this._makeExplosionSeeds();
            this.zoom = 1;
            this.skyX = 0;
            this.skyY = 0;
            this.prevCamX = null;
            this.prevCamY = null;
            this.warpSnap = null;
            this.warpSnapAt = -10;
            this.nebulaAlpha = 1;
            this.glowAlpha = 1;
            this.scrollPan = 0;
        }

        _makeStars() {
            const rnd = lcg(88317);
            const list = new Array(680);
            for (let i = 0; i < list.length; i++) {
                list[i] = {
                    x: rnd(),
                    y: rnd(),
                    r: 0.25 + Math.pow(rnd(), 8) * 1.6,
                    a: 0.25 + rnd() * 0.72,
                    sparkle: i % 37 === 0,
                    tint: i % 4,
                    alt: (i % 3) === 0 ? 1 : 0,
                };
            }
            return list;
        }

        _makeExplosionSeeds() {
            const rnd = lcg(21871);
            const colors = ['#ffe687', '#ff9149', '#ff6349'];
            return Array.from({ length: 40 }, (_, i) => ({
                angle: i * 2.39996 + rnd() * 0.3,
                reach: 1.2 + rnd() * 2.5,
                life: 0.52 + rnd() * 0.48,
                size: 0.8 + rnd() * 1.85,
                color: colors[i % 3],
            }));
        }

        _pixelLine(ctx, x, y, dx, dy, px) {
            const steps = Math.max(1, Math.ceil(Math.max(Math.abs(dx), Math.abs(dy)) / px));
            for (let i = 0; i < steps; i++) {
                ctx.fillRect(Math.round(x + (dx * i) / steps), Math.round(y + (dy * i) / steps), px, px);
            }
        }

        _glow(ctx, x, y, r, hex, alpha) {
            const a = alpha * this.glowAlpha;
            if (a <= 0.015 || r < 2) return;
            const prev = ctx.globalAlpha;
            ctx.globalAlpha = prev * a;
            ctx.drawImage(this.bank.getGlow(hex), x - r, y - r, r * 2, r * 2);
            ctx.globalAlpha = prev;
        }

        _captureWarpSnap(canvas) {
            const scale = Math.min(1, 640 / Math.max(1, canvas.width, canvas.height));
            const w = Math.max(1, Math.round(canvas.width * scale));
            const h = Math.max(1, Math.round(canvas.height * scale));
            const snap = makeCanvas(w, h);
            snap.getContext('2d').drawImage(canvas, 0, 0, w, h);
            return snap;
        }

        draw(ctx, canvas, world, opts) {
            const { width: W, height: H, dt, time, config, quality, insets, reducedMotion, scrollX, manualIdleLeft, showTouchHint } = opts;
            if (!W || !H) return;

            const themeKey = THEMES[config.theme] ? config.theme : 'classic';
            const th = THEMES[themeKey];
            const wantsNebula = quality.effects.includes('nebula');
            const wantsGlows = quality.effects.includes('glows');
            const fadeStep = dt / 1.5;
            this.nebulaAlpha = GravityLogic.clamp(this.nebulaAlpha + (wantsNebula ? fadeStep : -fadeStep), 0, 1);
            this.glowAlpha = GravityLogic.clamp(this.glowAlpha + (wantsGlows ? fadeStep : -fadeStep), 0, 1);
            this.scrollPan += ((scrollX - 0.5) * 260 - this.scrollPan) * (1 - Math.exp(-dt * 8));

            const focus = world.getCameraTarget();
            const focusRadius = focus ? focus.radius : GravityLogic.BASE_RADIUS;
            const pullback = world.collapse ? 1 + (world.collapse.elapsed / world.collapse.duration) * 3.8 : null;
            this.zoom = GravityLogic.targetZoom(W, H, focusRadius, world.size, this.prevCamX == null ? null : this.zoom, dt, pullback);

            // Accumulate parallax sky travel smoothly across toroidal wraps
            if (!reducedMotion && this.prevCamX != null) {
                const dcx = GravityLogic.delta(world.camX - this.prevCamX, world.size);
                const dcy = GravityLogic.delta(world.camY - this.prevCamY, world.size);
                if (Math.hypot(dcx, dcy) < world.size * 0.2) {
                    this.skyX += dcx * this.zoom;
                    this.skyY += dcy * this.zoom;
                }
            }
            this.prevCamX = world.camX;
            this.prevCamY = world.camY;

            const z = this.zoom;
            const size = world.size;
            const toSX = wx => W * 0.5 + GravityLogic.delta(wx - world.camX, size) * z;
            const toSY = wy => H * 0.5 + GravityLogic.delta(wy - world.camY, size) * z;

            // Trigger iris-warp snapshot on fresh warp of focused planet
            if (focus && !reducedMotion) {
                for (let i = 0; i < world.vfx.length; i++) {
                    const e = world.vfx[i];
                    if (e.kind === 'warp' && e.planetId === focus.id && e.age < 0.05 && time - this.warpSnapAt > 0.5) {
                        this.warpSnap = this._captureWarpSnap(canvas);
                        this.warpSnapAt = time;
                        break;
                    }
                }
            }

            // 1. Deep-space background, parallax Bayer-dithered nebula & starfield
            this._drawSpace(ctx, W, H, time, th, quality.density, reducedMotion);

            // 2. Gather visible planets sorted smallest → largest so giants loom on top
            const visible = [];
            for (let i = 0; i < world.planets.length; i++) {
                const p = world.planets[i];
                const sx = toSX(p.x), sy = toSY(p.y);
                const sr = p.radius * z;
                const ext = Math.max(sr * 2.6, p.ring ? (p.ring.orbit + p.ring.rockRadius * 2.4) * z : 0);
                if (sx < -ext || sx > W + ext || sy < -ext || sy > H + ext) continue;
                visible.push({ p, sx, sy, sr });
            }
            visible.sort((a, b) => a.sr - b.sr);

            // 3. Soft ambient planet halos (drawn behind cosmic events & planets)
            for (let i = 0; i < visible.length; i++) {
                const { p, sx, sy, sr } = visible[i];
                if (p.stage === 6) continue;
                const prot = this._protectAlpha(p.protect, time, reducedMotion);
                const accent = PALETTE_ACCENTS[p.palette];
                this._glow(ctx, sx, sy, sr * 1.65, accent, 0.34 * prot);
                if (p.stage >= 4) this._glow(ctx, sx, sy, sr * 1.9, accent, 0.65 * prot);
            }

            // 4. Active Cosmic Event (world-space)
            if (world.cosmic) {
                this._drawCosmicEvent(ctx, world.cosmic, toSX, toSY, z, reducedMotion ? 0 : time);
            }

            // 5. Asteroids
            this._drawAsteroids(ctx, world, toSX, toSY, z, W, H, reducedMotion ? 0 : time);

            // 6. Planets, gravity wells, slingshots, boost plumes, rings, moons, black holes
            const animT = reducedMotion ? 0 : time;
            for (let i = 0; i < visible.length; i++) {
                const { p, sx, sy, sr } = visible[i];
                if (p.stage === 6) {
                    this._drawBlackHole(ctx, p, sx, sy, sr, animT, quality.density);
                    continue;
                }
                if (config.gravityWells && sr > 10) {
                    this._drawGravityWell(ctx, p, sx, sy, sr, p.pullRadius * z, animT, quality.density);
                }
                if (p.slingshot) {
                    this._drawSlingshot(ctx, p.slingshot, sx, sy, sr, animT, reducedMotion);
                }
                if (p.boostAngle != null) {
                    this._drawBoostPlume(ctx, sx, sy, sr, p.boostAngle, animT);
                }
                this._drawPlanetBody(ctx, p, sx, sy, sr, animT, reducedMotion);
                if (p.ring) {
                    this._drawRing(ctx, p.ring, sx, sy, z, reducedMotion);
                }
            }

            // 7. Transient VFX (eat explosions, shatter bursts, evolutions, warp iris, collapse boom)
            this._drawVfx(ctx, world.vfx, focus, toSX, toSY, z, W, H, reducedMotion);

            // 8. Planet names, mass & threat chevrons
            if (config.hud !== 'off') {
                this._drawLabels(ctx, visible, focus, W, H, config, insets);
            }

            // 9. Adaptive HUD overlay
            this._drawHud(ctx, world, focus, toSX, toSY, z, W, H, th, config, insets, manualIdleLeft, showTouchHint);

            // 10. Optional CRT scanlines for Retro CRT theme
            if (th.crt) {
                ctx.save();
                ctx.fillStyle = this.bank.getCrtPattern();
                ctx.fillRect(0, 0, W, H);
                ctx.restore();
            }
        }

        _drawSpace(ctx, W, H, time, th, density, reducedMotion) {
            ctx.fillStyle = th.bg;
            ctx.fillRect(0, 0, W, H);

            const sx = this.skyX + this.scrollPan;
            const sy = this.skyY;
            const t = reducedMotion ? 0 : time;

            if (this.nebulaAlpha > 0.01) {
                const neb = this.bank.getNebula(Object.keys(THEMES).find(k => THEMES[k] === th) || 'classic');
                const scale = Math.max(W / this.bank.nebW, H / this.bank.nebH);
                const drawLayer = (pat, sc, ox, oy, a) => {
                    ctx.save();
                    ctx.globalAlpha = a * this.nebulaAlpha;
                    ctx.imageSmoothingEnabled = false;
                    ctx.translate(-ox, -oy);
                    ctx.scale(sc, sc);
                    ctx.fillStyle = pat;
                    ctx.fillRect(ox / sc, oy / sc, W / sc, H / sc);
                    ctx.restore();
                };
                drawLayer(neb.gas, scale * 1.12, sx * 0.045 + t * 3 - W * 0.07, sy * 0.045 - t * 1.5 + H * 0.05, 0.62);
                drawLayer(neb.dust, scale, sx * 0.12 + t * 7 + W * 0.32, sy * 0.12 + 20 * Math.sin(t * 0.1) - H * 0.37, 0.50);
            }

            // Parallax starfield (scaled by density)
            const starLimit = Math.max(180, Math.round(this.stars.length * (0.35 + 0.65 * density)));
            const pad = 16;
            const spanW = W + 2 * pad, spanH = H + 2 * pad;
            const themeKey = Object.keys(THEMES).find(k => THEMES[k] === th) || 'classic';
            const sparkles = this.bank.getSparkles(themeKey);

            ctx.save();
            for (let i = 0; i < starLimit; i++) {
                const st = this.stars[i];
                const par = st.r * 0.25;
                const px = Math.round(GravityLogic.wrap(st.x * spanW - (sx + t * 14) * par, spanW) - pad);
                const py = Math.round(GravityLogic.wrap(st.y * spanH - (sy - t * 7) * par, spanH) - pad);
                ctx.globalAlpha = st.a * 0.64;
                if (st.sparkle) {
                    const pulse = 0.72 + 0.28 * Math.sin(t * 1.4 + i);
                    const ds = Math.round(24 * pulse);
                    ctx.drawImage(sparkles[st.tint], px - ds / 2, py - ds / 2, ds, ds);
                } else {
                    const s = st.r > 1 ? 2 : 1;
                    ctx.fillStyle = th.stars[st.alt];
                    ctx.fillRect(px, py, s, s);
                }
            }
            ctx.restore();
        }

        _protectAlpha(protect, time, reducedMotion) {
            if (protect <= 0) return 1;
            if (reducedMotion) return 0.62;
            return 0.66 + 0.34 * Math.cos(TAU * 1.6 * time);
        }

        _drawAsteroids(ctx, world, toSX, toSY, z, W, H, time) {
            const stripStone = this.bank.getAsteroidStrip('stone');
            const stripEmber = this.bank.getAsteroidStrip('ember');
            const stripIce = this.bank.getAsteroidStrip('ice');
            const oldSmooth = ctx.imageSmoothingEnabled;
            ctx.imageSmoothingEnabled = false;

            for (let i = 0; i < world.asteroids.length; i++) {
                const a = world.asteroids[i];
                const sx = toSX(a.x), sy = toSY(a.y);
                const vr = Math.max(4, 1.55 * z * a.radius);
                const ext = vr * 2.6;
                if (sx < -ext || sy < -ext || sx > W + ext || sy > H + ext) continue;

                if (a.kind === 2) {
                    // Meteor shower mint streak + glow
                    ctx.fillStyle = '#87ffcf';
                    this._pixelLine(ctx, sx, sy, -a.vx * 0.045 * z, -a.vy * 0.045 * z, 2);
                    this._glow(ctx, sx, sy, vr * 2.2, '#5affbd', 0.55);
                } else if (a.kind === 1) {
                    this._glow(ctx, sx, sy, vr * 2.3, '#ff7b32', 0.55);
                } else if (a.mass >= 120) {
                    this._glow(ctx, sx, sy, vr * 2.4, '#70e5ff', 0.58);
                }

                const strip = a.kind === 2 ? stripIce : a.kind === 1 ? stripEmber : stripStone;
                const spinRate = ((a.id % 5) - 2) * 0.55;
                const frame = ((Math.floor(a.id + time * spinRate * 3) % 12) + 12) % 12;
                const d = Math.round(vr * 2);
                ctx.drawImage(strip, frame * 16, 0, 16, 16, Math.round(sx - d / 2), Math.round(sy - d / 2), d, d);
            }
            ctx.imageSmoothingEnabled = oldSmooth;
        }

        _drawGravityWell(ctx, p, sx, sy, sr, pullR, time, density) {
            if (pullR <= sr + 6) return;
            const count = Math.min(64, Math.max(8, Math.floor((12 + sr * 0.34) * (0.4 + 0.6 * density))));
            const dust = this.bank.getDust();
            ctx.save();
            for (let i = 0; i < count; i++) {
                const ang = p.id + i * 2.39996;
                const phase = (i * 0.618 + time * (0.21 + 0.014 * (i % 9))) % 1;
                const dist = sr + (pullR - sr) * (1 - Math.pow(phase, 1.5));
                const cs = Math.cos(ang), sn = Math.sin(ang);
                const px = sx + cs * dist, py = sy + sn * dist;
                const len = 2 + phase * phase * Math.min(11, pullR * 0.032);
                ctx.globalAlpha = (0.15 + 0.16 * (i % 3)) * Math.sin(phase * Math.PI);
                ctx.fillStyle = (i % 4) ? '#bddbff' : '#b39bff';
                this._pixelLine(ctx, px, py, cs * len, sn * len, (i % 3) ? 1 : 2);
                if (i % 9 === 0) ctx.drawImage(dust, px - 2.5, py - 2.5, 5, 5);
            }
            ctx.restore();
        }

        _drawSlingshot(ctx, sl, sx, sy, sr, time, reducedMotion) {
            const intensity = 0.6 * sl.charge + sl.release;
            this._glow(ctx, sx, sy, sr * 2.15, '#5efaff', 0.8 * intensity);
            if (reducedMotion || intensity < 0.05) return;

            const wake = Math.min(64, sr * 1.35) * sl.charge + 145 * sl.release;
            const cs = Math.cos(sl.angle), sn = Math.sin(sl.angle);
            const dust = this.bank.getDust();
            ctx.save();
            for (let i = 0; i < 24; i++) {
                const s = (i * 0.618 + time * (2.1 + (i % 5) * 0.19)) % 1;
                const side = (i & 1) ? 1 : -1;
                const rOff = sr * (0.9 + (i % 7) * 0.055);
                const lat = side * (rOff + s * (12 * sl.charge - 0.55 * rOff * sl.release));
                const fwd = (0.4 - s) * sr - s * wake;
                const px = sx + fwd * cs - lat * sn;
                const py = sy + fwd * sn + lat * cs;
                const len = 2 + (3 * sl.charge + 17 * sl.release) * (1 - s);
                ctx.globalAlpha = Math.min(1, intensity * Math.sin(s * Math.PI));
                ctx.fillStyle = (i % 4) ? '#51caff' : '#cfffff';
                this._pixelLine(ctx, px, py, cs * len, sn * len, 2);
                if (i % 5 === 0) {
                    const ds = 4 + 4 * sl.release;
                    ctx.drawImage(dust, px - ds / 2, py - ds / 2, ds, ds);
                }
            }
            ctx.restore();
        }

        _drawBoostPlume(ctx, sx, sy, sr, angle, time) {
            const cs = Math.cos(angle), sn = Math.sin(angle);
            const len = Math.min(50, sr * 1.15);
            const ox = sx - sr * cs, oy = sy - sr * sn;
            this._glow(ctx, ox, oy, len * 1.25, '#ff681d', 0.72);
            ctx.save();
            for (let i = 0; i < 16; i++) {
                const y = (i * 0.618 + time * 3.2) % 1;
                const lat = Math.sin(i * 5) * len * (0.16 - 0.11 * y);
                const px = ox - y * len * cs - lat * sn;
                const py = oy - y * len * sn + lat * cs;
                const sz = Math.max(2, Math.round(len * (0.21 - 0.14 * y)));
                ctx.globalAlpha = 1 - y * y;
                ctx.fillStyle = y < 0.24 ? '#fff6b8' : y < 0.48 ? '#ffc13a' : y < 0.73 ? '#ff7335' : '#e74660';
                ctx.fillRect(Math.round(px - sz / 2), Math.round(py - sz / 2), sz, sz);
            }
            ctx.restore();
        }

        _drawPlanetBody(ctx, p, sx, sy, sr, time, reducedMotion) {
            const prot = this._protectAlpha(p.protect, time, reducedMotion);
            const spinSpeed = Math.sqrt(GravityLogic.BASE_RADIUS / Math.max(GravityLogic.BASE_RADIUS, p.radius));
            const frameIdx = Math.floor((time * 6 * spinSpeed + p.id * 3.7)) % 12;

            ctx.save();
            ctx.globalAlpha = prot;
            ctx.imageSmoothingEnabled = false;

            if (p.stage === 3) {
                // Giant planet with 3D back-ring → planet → front-ring
                const ring = this.bank.getGiantRing(p.surface);
                const ringDraw = (sr / ring.baseR) * ring.size;
                ctx.drawImage(ring.back, sx - ringDraw / 2, sy - ringDraw / 2, ringDraw, ringDraw);
                const strip = this.bank.getPlanetStrip(p.surface, p.palette);
                const ps = sr * (48 / 21.5);
                ctx.drawImage(strip, frameIdx * 48, 0, 48, 48, sx - ps / 2, sy - ps / 2, ps, ps);
                ctx.drawImage(ring.front, sx - ringDraw / 2, sy - ringDraw / 2, ringDraw, ringDraw);
            } else if (p.stage === 4 || (p.stage === 5 && p.pulsarMix < 1)) {
                // Star or Star → Neutron pulsar transition
                const starStrip = this.bank.getStarStrip(p.palette);
                const sf = Math.floor((time * 9 + p.id * 5)) % 12;
                const ss = sr * (64 / 22);
                ctx.drawImage(starStrip, sf * 64, 0, 64, 64, sx - ss / 2, sy - ss / 2, ss, ss);
                if (p.pulsarMix > 0) {
                    const mix = p.pulsarMix;
                    const waveR = sr * 2.1 * smoothstep(Math.max(0, (mix - 0.05) / 0.95));
                    ctx.save();
                    ctx.beginPath();
                    ctx.arc(sx, sy, waveR, 0, TAU);
                    ctx.clip();
                    const nStrip = this.bank.getNeutronStrip(p.palette);
                    const nf = Math.floor((time * 14 + p.id * 7)) % 12;
                    const ns = sr * (64 / 18);
                    ctx.drawImage(nStrip, nf * 64, 0, 64, 64, sx - ns / 2, sy - ns / 2, ns, ns);
                    ctx.restore();
                    // Expanding pulsar shockwave sparkles
                    const pulseA = Math.sin(mix * Math.PI);
                    this._glow(ctx, sx, sy, sr * 1.9, PALETTE_ACCENTS[p.palette], 0.65 * pulseA);
                    const dot = Math.max(2, Math.round(sr / 36));
                    for (let k = 0; k < 72; k++) {
                        const a = k * 2.4 + mix * 0.5;
                        const rr = waveR * (0.92 + (k % 7) * 0.024);
                        ctx.globalAlpha = pulseA * (0.45 + 0.1 * (k % 5));
                        ctx.fillStyle = (k % 3) ? PALETTE_ACCENTS[p.palette] : '#ffffff';
                        ctx.fillRect(Math.round(sx + Math.cos(a) * rr), Math.round(sy + Math.sin(a) * rr), dot, dot);
                    }
                }
            } else if (p.stage === 5) {
                const nStrip = this.bank.getNeutronStrip(p.palette);
                const nf = Math.floor((time * 14 + p.id * 7)) % 12;
                const ns = sr * (64 / 18);
                ctx.drawImage(nStrip, nf * 64, 0, 64, 64, sx - ns / 2, sy - ns / 2, ns, ns);
            } else {
                // Dwarf (0), Rocky (1 + 1 moon), Terrestrial (2 + 2 moons)
                const strip = this.bank.getPlanetStrip(p.surface, p.palette);
                const ps = sr * (48 / 21.5);
                ctx.drawImage(strip, frameIdx * 48, 0, 48, 48, sx - ps / 2, sy - ps / 2, ps, ps);
                if (p.stage === 1 || p.stage === 2) {
                    for (let m = 0; m < p.stage; m++) {
                        const orbitA = (time + (p.id % 41)) * (m ? 0.92 : 0.65) + m * 2.7;
                        const mx = sx + Math.cos(orbitA) * sr * 1.24;
                        const my = sy + Math.sin(orbitA) * sr * 1.24;
                        const mr = Math.max(4, sr * (m ? 0.14 : 0.20));
                        const moonStrip = this.bank.getPlanetStrip(3, m ? p.palette : 5);
                        const ms = mr * (48 / 21.5);
                        ctx.drawImage(moonStrip, 0, 0, 48, 48, mx - ms / 2, my - ms / 2, ms, ms);
                    }
                }
            }
            ctx.restore();
        }

        _drawBlackHole(ctx, p, sx, sy, sr, time, density) {
            const accent = PALETTE_ACCENTS[p.palette];
            this._glow(ctx, sx, sy, sr * 2.5, accent, 0.48);
            this._glow(ctx, sx, sy, sr * 1.42, accent, 0.85);

            const streaks = Math.round(72 * (0.45 + 0.55 * density));
            ctx.save();
            ctx.translate(sx, sy);
            for (let i = 0; i < streaks; i++) {
                const l = (i * 0.618 + (0.34 + (i % 5) * 0.04) * time) % 1;
                const ang = i * 2.4 + l * l * 4.5;
                const r0 = sr * (1 + (1 - l) * 1.35);
                const r1 = r0 + sr * 0.025;
                const dAng = 0.01 + 0.12 * l * l;
                ctx.globalAlpha = 0.65 * Math.sin(l * Math.PI);
                ctx.strokeStyle = (i % 3) ? accent : '#f3efff';
                ctx.lineWidth = 0.9 + (i % 4) * 0.45;
                ctx.beginPath();
                ctx.moveTo(r0 * Math.cos(ang), r0 * Math.sin(ang));
                ctx.lineTo(r1 * Math.cos(ang - dAng), r1 * Math.sin(ang - dAng));
                ctx.stroke();
            }
            ctx.restore();

            ctx.fillStyle = '#000000';
            ctx.beginPath();
            ctx.arc(sx, sy, sr, 0, TAU);
            ctx.fill();

            // Crisp bright photon ring outlining the event horizon
            ctx.save();
            ctx.strokeStyle = accent;
            ctx.globalAlpha = 0.82;
            ctx.lineWidth = Math.max(2, sr * 0.032);
            ctx.beginPath();
            ctx.arc(sx, sy, sr + ctx.lineWidth * 0.35, 0, TAU);
            ctx.stroke();
            ctx.strokeStyle = '#f2f7ff';
            ctx.globalAlpha = 0.65;
            ctx.lineWidth = Math.max(1, sr * 0.012);
            ctx.beginPath();
            ctx.arc(sx, sy, sr + 1, 0, TAU);
            ctx.stroke();
            ctx.restore();
        }

        _drawRing(ctx, ring, sx, sy, z, reducedMotion) {
            const orb = ring.orbit * z;
            const rr = ring.rockRadius * z;
            const stripIce = this.bank.getAsteroidStrip('ice');
            ctx.save();
            ctx.imageSmoothingEnabled = false;
            for (let k = 0; k < ring.count; k++) {
                if (!(ring.mask & (1 << k))) continue;
                const ang = ring.angle + (TAU * k) / ring.count;
                const rx = sx + Math.cos(ang) * orb;
                const ry = sy + Math.sin(ang) * orb;
                if (!reducedMotion) {
                    ctx.fillStyle = '#70ddff';
                    for (let t = 1; t <= 5; t++) {
                        const sz = Math.max(2, Math.round(rr * (0.6 - t * 0.09)));
                        const ta = ang - 0.08 - t * 0.05;
                        ctx.globalAlpha = 0.8 - t * 0.13;
                        ctx.fillRect(Math.round(sx + Math.cos(ta) * orb - sz / 2), Math.round(sy + Math.sin(ta) * orb - sz / 2), sz, sz);
                    }
                }
                ctx.globalAlpha = 1;
                this._glow(ctx, rx, ry, rr * 2.1, '#58bcff', 0.55);
                const d = Math.max(6, Math.round(rr * 2));
                const f = ((Math.floor(k * 2 + ring.angle * 3) % 12) + 12) % 12;
                ctx.drawImage(stripIce, f * 16, 0, 16, 16, Math.round(rx - d / 2), Math.round(ry - d / 2), d, d);
            }
            ctx.restore();
        }

        _drawCosmicEvent(ctx, ev, toSX, toSY, z, time) {
            const sx = toSX(ev.x), sy = toSY(ev.y);
            const sr = ev.radius * z;
            const meta = GravityLogic.EVENT_META[ev.kind];
            ctx.save();
            ctx.imageSmoothingEnabled = false;

            if (ev.kind === 'gates') {
                const strip = this.bank.getEventSprite('galaxy');
                const f = Math.floor(time * 12) % 12;
                for (const g of [ev, ev.other]) {
                    const gx = toSX(g.x), gy = toSY(g.y);
                    this._glow(ctx, gx, gy, sr * 1.9, '#668dff', 0.72);
                    ctx.drawImage(strip, f * 64, 0, 64, 64, gx - sr, gy - sr, sr * 2, sr * 2);
                }
            } else if (ev.kind === 'comet' && !ev.winner) {
                const dx = ev.vx / 440, dy = ev.vy / 440;
                for (let i = 0; i < 28; i++) {
                    const f = (i / 28 + time * 0.9) % 1;
                    const lat = Math.sin(i * 2.4) * sr * (0.55 + f);
                    const back = sr * (1 + f * 6.5);
                    ctx.fillStyle = (i % 3) ? '#ff8b38' : meta.color;
                    ctx.globalAlpha = 1 - f;
                    this._pixelLine(ctx, sx - back * dx - lat * dy, sy - back * dy + lat * dx, -dx * sr, -dy * sr, Math.max(2, Math.round(5 - 3.5 * f)));
                }
                ctx.globalAlpha = 1;
                this._glow(ctx, sx, sy, sr * 3.4, meta.color, 0.85);
                const cs = this.bank.getEventSprite('comet');
                ctx.drawImage(cs, sx - sr * 1.4, sy - sr * 1.4, sr * 2.8, sr * 2.8);
            } else if (ev.kind === 'nova') {
                const charging = ev.charge > 0;
                const coreR = charging ? (26 + (5 - ev.charge) * 7) * z : Math.max(0, 56 - sr * 0.25);
                if (coreR > 1) {
                    this._glow(ctx, sx, sy, coreR * 2.6, '#ff5b2e', 0.9);
                    const star = this.bank.getStarStrip(4);
                    const sf = Math.floor(time * 14) % 12;
                    ctx.drawImage(star, sf * 64, 0, 64, 64, sx - coreR * 1.4, sy - coreR * 1.4, coreR * 2.8, coreR * 2.8);
                }
                const ringR = charging ? coreR + 12 : sr;
                const dots = Math.min(220, Math.max(40, Math.round(ringR * 0.35)));
                ctx.fillStyle = meta.color;
                for (let i = 0; i < dots; i++) {
                    const a = time * 0.25 + (TAU * i) / dots;
                    ctx.fillRect(Math.round(sx + Math.cos(a) * ringR - 2), Math.round(sy + Math.sin(a) * ringR - 2), 4, 4);
                }
            } else if (ev.kind === 'anomaly') {
                this._glow(ctx, sx, sy, sr, meta.color, 0.25);
                const strip = this.bank.getEventSprite('anomaly');
                const f = Math.floor(time * 9) % 12;
                ctx.globalAlpha = 0.65;
                ctx.drawImage(strip, f * 64, 0, 64, 64, sx - sr * 0.55, sy - sr * 0.55, sr * 1.1, sr * 1.1);
                ctx.globalAlpha = 0.85;
                ctx.fillStyle = meta.color;
                const dots = Math.min(140, Math.max(48, Math.round(sr * 0.22)));
                for (let i = 0; i < dots; i++) {
                    const a = time * 0.12 + (TAU * i) / dots;
                    ctx.fillRect(Math.round(sx + Math.cos(a) * sr - 2), Math.round(sy + Math.sin(a) * sr - 2), 3, 3);
                }
                for (let i = 0; i < 64; i++) {
                    const u = i * 2.4;
                    const p = (time * 0.22 + i * 0.731) % 1;
                    const cs = Math.cos(u), sn = Math.sin(u);
                    ctx.globalAlpha = Math.sin(p * Math.PI) * 0.75;
                    this._pixelLine(ctx, sx + cs * sr * p, sy + sn * sr * p, cs * 12, sn * 12, 2);
                }
            } else if (ev.kind === 'shower') {
                this._glow(ctx, sx, sy, sr * 0.85, meta.color, 0.14);
            }
            ctx.restore();
        }

        _drawVfx(ctx, vfx, focus, toSX, toSY, z, W, H, reducedMotion) {
            const dust = this.bank.getDust();
            const stripIce = this.bank.getAsteroidStrip('ice');
            for (let i = 0; i < vfx.length; i++) {
                const e = vfx[i];
                const t = GravityLogic.clamp(e.age / e.dur, 0, 1);

                if (e.kind === 'eat') {
                    const sx = toSX(e.x), sy = toSY(e.y);
                    const c = Math.max(24, Math.min(92, e.radius * z));
                    if (reducedMotion) {
                        this._glow(ctx, sx, sy, c * 1.8, '#ffb065', Math.pow(1 - t, 3));
                        continue;
                    }
                    const h = Math.pow(1 - t, 2);
                    const d = 1 - Math.pow(1 - t, 3);
                    const u = Math.max(2, Math.round(c / 12));
                    const rad = Math.round(c * (0.32 + 2.45 * d));
                    this._glow(ctx, sx, sy, c * (1.4 + d), '#ff5330', h * 0.92);
                    ctx.save();
                    ctx.translate(Math.round(sx), Math.round(sy));
                    ctx.globalAlpha = h;
                    ctx.strokeStyle = '#ffb346';
                    ctx.lineWidth = u;
                    ctx.beginPath();
                    ctx.arc(0, 0, rad, 0, TAU);
                    ctx.stroke();

                    const flash = Math.max(0, 1 - 2.8 * t);
                    if (flash > 0.02) {
                        const cols = ['#ff6238', '#ffb433', '#fff8c0'];
                        for (let k = 0; k < 3; k++) {
                            ctx.globalAlpha = flash;
                            ctx.fillStyle = cols[k];
                            ctx.beginPath();
                            ctx.arc(0, 0, Math.max(2, (12 - k * 3) * u * 0.7 * flash), 0, TAU);
                            ctx.fill();
                        }
                    }
                    for (let k = 0; k < this.explosionSeeds.length; k++) {
                        const m = this.explosionSeeds[k];
                        const b = t / m.life;
                        if (b >= 1) continue;
                        const a = m.angle + (e.seed || 1) * 2.4;
                        const cs = Math.cos(a), sn = Math.sin(a);
                        const dist = c * (0.15 + m.reach * (1 - Math.pow(1 - b, 2)));
                        const len = c * (0.1 + m.size * 0.14) * (1 - b);
                        const px = Math.max(2, Math.round(u * m.size * (1 - 0.7 * b)));
                        ctx.globalAlpha = 1 - b * b;
                        ctx.fillStyle = m.color;
                        this._pixelLine(ctx, cs * dist, sn * dist, -len * cs, -len * sn, px);
                    }
                    ctx.restore();
                } else if (e.kind === 'shatter' || e.kind === 'evolve') {
                    const isShatter = e.kind === 'shatter';
                    const sx = toSX(e.x), sy = toSY(e.y);
                    const rad = (isShatter ? e.radius : Math.max(30, e.radius)) * z;
                    ctx.save();
                    ctx.globalAlpha = Math.pow(1 - t, 2);
                    const tint = isShatter ? '#96ebff' : PALETTE_ACCENTS[e.palette || 0];
                    this._glow(ctx, sx, sy, rad * (1 + t) * 1.9, tint, 0.7);
                    for (let k = 0; k < 10; k++) {
                        const a = k * 2.4;
                        const d = rad * (isShatter ? t * 2.2 : 0.6 + t * 1.5) * (0.8 + (k % 3) * 0.35);
                        const px = sx + Math.cos(a) * d, py = sy + Math.sin(a) * d;
                        if (isShatter) {
                            const sz = Math.max(4, Math.round(rad * 0.55));
                            ctx.drawImage(stripIce, (k % 12) * 16, 0, 16, 16, px - sz / 2, py - sz / 2, sz, sz);
                        } else {
                            ctx.drawImage(dust, px - 3, py - 3, 6, 6);
                        }
                    }
                    ctx.restore();
                } else if (e.kind === 'warp') {
                    // Iris-collapse screen warp for focused planet + arrival cyan ring burst
                    if (focus && e.planetId === focus.id && this.warpSnap && !reducedMotion && e.age < 0.20) {
                        const r = e.age / 0.20;
                        const irisR = Math.hypot(W, H) * 0.5 * Math.pow(1 - r, 2);
                        ctx.save();
                        ctx.translate(W * 0.5, H * 0.5);
                        ctx.beginPath();
                        ctx.arc(0, 0, irisR, 0, TAU);
                        ctx.save();
                        ctx.clip();
                        const sc = Math.min(1, (2 * irisR) / Math.min(W, H));
                        if (sc < 1) ctx.rotate(-0.35 * (1 - sc));
                        ctx.scale(sc, sc);
                        ctx.drawImage(this.warpSnap, -W * 0.5, -H * 0.5, W, H);
                        ctx.restore();
                        ctx.globalAlpha = r;
                        ctx.strokeStyle = '#7374ff';
                        ctx.lineWidth = 14;
                        ctx.stroke();
                        ctx.strokeStyle = '#dcffff';
                        ctx.lineWidth = 3;
                        ctx.stroke();
                        ctx.restore();
                    }
                    const ax = toSX(e.toX), ay = toSY(e.toY);
                    const ringR = Math.max(42, e.radius * z) * (0.25 + (1 - Math.pow(1 - t, 3)) * 1.8);
                    this._glow(ctx, ax, ay, ringR * 1.3, '#63eaff', (1 - t) * 0.7);
                    ctx.save();
                    ctx.globalAlpha = 1 - t * t;
                    ctx.strokeStyle = '#b8f5ff';
                    ctx.lineWidth = Math.max(1, 3.5 * (1 - t));
                    ctx.beginPath();
                    ctx.arc(ax, ay, ringR, 0, TAU);
                    ctx.stroke();
                    ctx.restore();
                } else if (e.kind === 'collapse-boom') {
                    const sx = toSX(e.x), sy = toSY(e.y);
                    const rad = Math.hypot(W, H) * 0.75 * (1 - Math.pow(1 - t, 3));
                    this._glow(ctx, sx, sy, rad, '#b895ff', (1 - t) * 0.9);
                    ctx.save();
                    ctx.globalAlpha = (1 - t) * 0.85;
                    ctx.strokeStyle = '#e5ffff';
                    ctx.lineWidth = Math.max(2, 12 * (1 - t));
                    ctx.beginPath();
                    ctx.arc(sx, sy, rad, 0, TAU);
                    ctx.stroke();
                    ctx.restore();
                }
            }
        }

        _drawThreatChevron(ctx, x, y, rival, focus) {
            const diff = rival.mass - focus.mass;
            if (diff < 0 && (focus.protect > 0 || rival.protect > 0)) return;
            for (const outline of [2, 0]) {
                ctx.fillStyle = outline ? '#060b20' : diff === 0 ? '#f5faff' : diff > 0 ? '#ff8480' : '#7ef6b9';
                if (diff === 0) {
                    ctx.fillRect(x - 5 - outline, y - 4 - outline, 10 + outline * 2, 3 + outline * 2);
                    ctx.fillRect(x - 5 - outline, y + 1 - outline, 10 + outline * 2, 3 + outline * 2);
                    continue;
                }
                const sign = Math.sign(diff);
                for (let row = 0; row < 5; row++) {
                    const hw = 2 + row + outline;
                    const py = y - 1 + (row - 2) * 2 * sign;
                    ctx.fillRect(x - hw, py - outline, hw * 2, 2 + outline * 2);
                }
            }
        }

        _drawLabels(ctx, visible, focus, W, H, config, insets) {
            if (!config.names && !config.chevrons) return;
            const bottomPad = (insets.bottom || 0) + 46;
            const boxes = [];

            ctx.save();
            ctx.font = '600 13px system-ui, -apple-system, sans-serif';
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.lineJoin = 'round';
            ctx.lineWidth = 3.5;
            ctx.strokeStyle = '#060b20';

            const drawName = (p, x, y, isFocus) => {
                const label = p.name;
                const w = Math.min(150, ctx.measureText(label).width);
                let left = GravityLogic.clamp(x - w / 2, 6, W - w - 6);
                let topY = y;
                if (!isFocus) {
                    for (let tries = 0; tries < 4; tries++) {
                        const hit = boxes.find(b => left < b.r && left + w > b.l && topY - 8 < b.b && topY + 8 > b.t);
                        if (!hit) break;
                        topY = hit.b + 9;
                    }
                    if (topY > H - bottomPad) return;
                }
                boxes.push({ l: left - 4, r: left + w + 4, t: topY - 9, b: topY + 9 });
                ctx.fillStyle = isFocus ? '#ffb37c' : '#eef4ff';
                const cx = left + w / 2;
                ctx.strokeText(label, cx, topY, 150);
                ctx.fillText(label, cx, topY, 150);
            };

            if (focus) {
                const fItem = visible.find(v => v.p === focus);
                if (fItem) {
                    const clearance = focus.stage === 3 ? 1.15 : focus.stage >= 4 ? 1.2 : 1.0;
                    const massY = Math.min(H - bottomPad - 10, fItem.sy + fItem.sr * clearance + 28);
                    if (config.names) drawName(focus, fItem.sx, massY - 16, true);
                    ctx.font = '600 13px ui-monospace, SFMono-Regular, Menlo, monospace';
                    const massTxt = GravityLogic.formatMass(focus.mass);
                    ctx.fillStyle = '#f5faff';
                    ctx.strokeText(massTxt, fItem.sx, massY);
                    ctx.fillText(massTxt, fItem.sx, massY);
                    boxes.push({ l: fItem.sx - 34, r: fItem.sx + 34, t: massY - 9, b: massY + 9 });
                    ctx.font = '600 13px system-ui, -apple-system, sans-serif';
                }
            }

            for (let i = 0; i < visible.length; i++) {
                const { p, sx, sy, sr } = visible[i];
                if (p === focus || sr < 8) continue;
                const onScreen = sx >= -sr * 0.35 && sx <= W + sr * 0.35 && sy >= -sr * 0.35 && sy <= H + sr * 0.35;
                if (!onScreen) continue;
                const cl = p.stage === 3 ? 1.15 : p.stage >= 4 ? 1.2 : 1.0;
                if (config.chevrons && focus && focus.stage < 6) {
                    const cx = Math.round(GravityLogic.clamp(sx, 12, W - 12));
                    const cy = Math.round(GravityLogic.clamp(sy - sr * cl - 14, 14, H - bottomPad));
                    this._drawThreatChevron(ctx, cx, cy, p, focus);
                }
                if (config.names && sr >= 14) {
                    drawName(p, sx, sy + sr * cl + 14, false);
                }
            }
            ctx.restore();
        }

        _drawHud(ctx, world, focus, toSX, toSY, z, W, H, th, config, insets, manualIdleLeft, showTouchHint) {
            const mode = config.hud || 'adaptive';
            if (mode === 'off') return;
            const full = mode === 'full' || (mode === 'adaptive' && world.manual);
            const topPad = (insets.top || 0) + 14;
            const botPad = (insets.bottom || 0) + 14;

            ctx.save();

            // 1. Cosmic Event directional pill (shown in Minimal and Full when an event is active)
            if (world.cosmic && !world.roundOver) {
                this._drawEventPill(ctx, world.cosmic, toSX, toSY, z, W, H, topPad, th, full);
            }

            // 2. Full Space Pulls HUD (Evolution card, Top-5 Leaderboard, Coordinates, Controls bar)
            if (full && focus) {
                const lb = world.leaderboard(5);

                // Top-left: Evolution progress bar + rank
                const evoW = Math.min(230, W * 0.42);
                const evoH = 54;
                const evoX = 14, evoY = topPad;
                this._glassRect(ctx, evoX, evoY, evoW, evoH, 12, th);

                const st = GravityLogic.STAGES[focus.stage];
                const nextM = GravityLogic.nextThreshold(focus.stage);
                const pct = GravityLogic.stageProgress(focus.mass, focus.stage);

                ctx.font = '700 13px system-ui, -apple-system, sans-serif';
                ctx.textBaseline = 'top';
                ctx.textAlign = 'left';
                ctx.fillStyle = th.hudText;
                ctx.fillText(st.name, evoX + 12, evoY + 10);

                ctx.textAlign = 'right';
                ctx.font = '600 12px ui-monospace, SFMono-Regular, Menlo, monospace';
                ctx.fillStyle = th.hudAccent;
                const rightTxt = world.collapse
                    ? `Collapse ${Math.max(0, Math.ceil(world.collapse.duration - world.collapse.elapsed))}s`
                    : nextM ? `→ ${GravityLogic.formatMass(nextM)}` : 'MAX';
                ctx.fillText(rightTxt, evoX + evoW - 12, evoY + 11);

                // Progress bar track
                const barX = evoX + 12, barY = evoY + 33, barW = evoW - 24, barH = 8;
                ctx.fillStyle = 'rgba(255,255,255,0.12)';
                ctx.beginPath();
                ctx.roundRect(barX, barY, barW, barH, 4);
                ctx.fill();
                ctx.fillStyle = PALETTE_ACCENTS[focus.palette];
                ctx.beginPath();
                ctx.roundRect(barX, barY, Math.max(6, barW * pct), barH, 4);
                ctx.fill();

                // Top-right: Compact Top-5 Leaderboard (keep clear of top-right corner gear by 48px)
                if (W >= 540) {
                    const lbW = 208;
                    const rows = lb.top.length;
                    const lbH = 30 + rows * 20 + (lb.rank > rows ? 22 : 0) + 10;
                    const lbX = W - lbW - 14;
                    const lbY = topPad + 44; // clear of player's corner gear button
                    this._glassRect(ctx, lbX, lbY, lbW, lbH, 12, th);

                    ctx.textAlign = 'left';
                    ctx.font = '700 11px system-ui, -apple-system, sans-serif';
                    ctx.fillStyle = th.hudMuted;
                    ctx.fillText(`UNIVERSE · ${lb.total} PLANETS`, lbX + 12, lbY + 10);

                    let ry = lbY + 30;
                    for (let i = 0; i < rows; i++) {
                        const row = lb.top[i];
                        this._drawLeaderboardRow(ctx, lbX, ry, lbW, row.rank, row.name, row.mass, row.isFocus, th);
                        ry += 20;
                    }
                    if (lb.rank > rows) {
                        ctx.fillStyle = th.hudBorder;
                        ctx.fillRect(lbX + 12, ry - 3, lbW - 24, 1);
                        this._drawLeaderboardRow(ctx, lbX, ry + 3, lbW, lb.rank, focus.name, focus.mass, true, th);
                    }
                }

                // Bottom-left: Coordinates
                ctx.font = '500 12px ui-monospace, SFMono-Regular, Menlo, monospace';
                ctx.textAlign = 'left';
                ctx.textBaseline = 'bottom';
                ctx.fillStyle = th.hudMuted;
                const coord = `X ${String(Math.round(focus.x)).padStart(4, ' ')}   Y ${String(Math.round(focus.y)).padStart(4, ' ')}`;
                ctx.fillText(coord, 14, H - botPad);

                // Bottom-center: Ability & Manual status pill (only on wider desktop where touch cluster isn't occupying bottom)
                if (!showTouchHint && W >= 560) {
                    const boostReady = focus.stage < 6 && focus.mass >= 115;
                    const ringReady = focus.stage < 6 && focus.ringCooldown <= 0 && focus.mass >= 130;
                    const ringLabel = focus.ring ? 'Shield ACTIVE'
                        : focus.ringCooldown > 0 ? `Shield ${Math.ceil(focus.ringCooldown)}s`
                        : ringReady ? '1/Space Shield −10%' : 'Shield: low mass';
                    const boostLabel = focus.boosting ? 'BOOSTING'
                        : boostReady ? 'Shift/Click Boost −5%/s' : 'Boost: low mass';
                    const modeTag = world.manual
                        ? (manualIdleLeft != null && manualIdleLeft < 3.5 ? `Auto in ${Math.ceil(manualIdleLeft)}s` : 'Esc: Auto')
                        : 'Autopilot';
                    const txt = `WASD/Mouse steer  ·  ${boostLabel}  ·  ${ringLabel}  ·  ${modeTag}`;
                    ctx.font = '600 12px system-ui, -apple-system, sans-serif';
                    const tw = Math.min(W - 40, Math.ceil(ctx.measureText(txt).width) + 28);
                    const px = Math.round((W - tw) / 2), py = H - botPad - 30;
                    this._glassRect(ctx, px, py, tw, 30, 15, th);
                    ctx.textAlign = 'center';
                    ctx.textBaseline = 'middle';
                    ctx.fillStyle = th.hudText;
                    ctx.fillText(txt, W / 2, py + 15, tw - 16);
                }
            } else if (!full && !showTouchHint && !world.roundOver) {
                // Minimal autopilot subtle corner pill (bottom-left, quiet & unobtrusive)
                const camLabel = config.camera === 'leader' ? 'Leader Cam'
                    : config.camera === 'director' ? 'Director Cam' : 'Autopilot';
                const hint = `${camLabel} · Click or WASD to play`;
                ctx.font = '500 11px system-ui, -apple-system, sans-serif';
                ctx.textAlign = 'left';
                ctx.textBaseline = 'bottom';
                ctx.globalAlpha = 0.52;
                ctx.fillStyle = th.hudMuted;
                ctx.fillText(hint, 14, H - botPad);
                ctx.globalAlpha = 1;
            }

            // 3. Live Universe Collapse caption
            if (world.collapse && !world.roundOver) {
                const eta = Math.max(0, Math.ceil(world.collapse.duration - world.collapse.elapsed));
                const txt = eta > 0 ? `UNIVERSE COLLAPSING · ${eta}s` : 'SINGULARITY REACHED';
                ctx.font = '700 14px ui-monospace, SFMono-Regular, Menlo, monospace';
                const tw = Math.ceil(ctx.measureText(txt).width) + 34;
                const px = Math.round((W - tw) / 2), py = topPad + 4;
                this._glassRect(ctx, px, py, tw, 34, 17, th);
                ctx.textAlign = 'center';
                ctx.textBaseline = 'middle';
                ctx.fillStyle = '#ff9d5c';
                ctx.fillText(txt, W / 2, py + 17);
            }

            // 4. Non-blocking Death or Round-Over celebration card
            if (world.roundOver) {
                this._drawBannerCard(
                    ctx, W, H, th,
                    `UNIVERSE #${world.roundOver.round} COLLAPSED`,
                    `${world.roundOver.winnerName} consumed everything`,
                    `Final mass ${GravityLogic.formatMass(world.roundOver.winnerMass)} · ${world.roundOver.winnerEaten} swallowed · Next universe in ${Math.max(1, Math.ceil(world.roundOver.left))}s`
                );
            } else if (world.deathCard) {
                this._drawBannerCard(
                    ctx, W, H, th,
                    `SWALLOWED BY ${world.deathCard.eatenBy.toUpperCase()}`,
                    `Peak mass ${GravityLogic.formatMass(world.deathCard.peakMass)} · ${world.deathCard.eaten} eaten`,
                    `Survived ${GravityLogic.formatDuration(world.deathCard.timeAlive)} · Respawned with shield protection`
                );
            }

            ctx.restore();
        }

        _drawLeaderboardRow(ctx, x, y, w, rank, name, mass, highlight, th) {
            ctx.textBaseline = 'top';
            ctx.font = highlight ? '700 12px system-ui, -apple-system, sans-serif' : '500 12px system-ui, -apple-system, sans-serif';
            ctx.fillStyle = highlight ? '#ffb37c' : th.hudText;
            ctx.textAlign = 'left';
            ctx.fillText(`#${rank}`, x + 12, y);
            ctx.fillText(name, x + 44, y, w - 110);
            ctx.textAlign = 'right';
            ctx.font = '500 11px ui-monospace, SFMono-Regular, Menlo, monospace';
            ctx.fillStyle = highlight ? '#ffd4a8' : th.hudMuted;
            ctx.fillText(GravityLogic.formatMass(mass), x + w - 12, y + 1);
        }

        _drawEventPill(ctx, ev, toSX, toSY, z, W, H, topPad, th, full) {
            const meta = GravityLogic.EVENT_META[ev.kind];
            const pts = ev.kind === 'gates' ? [ev, ev.other] : [ev];
            let best = null, bestD = Infinity;
            for (const pt of pts) {
                const dx = toSX(pt.x) - W * 0.5;
                const dy = toSY(pt.y) - H * 0.5;
                const d = Math.hypot(dx, dy);
                if (d < bestD) { bestD = d; best = { dx, dy, d }; }
            }
            const distUnits = Math.round(best.d / Math.max(0.05, z));
            const timer = ev.kind === 'nova' && ev.charge > 0
                ? `Blast in ${Math.ceil(ev.charge)}s`
                : `${Math.max(1, Math.ceil(ev.left))}s`;
            const where = distUnits < ev.radius && ev.kind !== 'nova' ? 'Inside' : `${GravityLogic.formatMass(distUnits)} u`;
            const text = ev.kind === 'comet' && ev.winner
                ? `${ev.winner} caught comet! +2,500`
                : `${meta.name} · ${timer} · ${where}`;

            ctx.font = '600 13px system-ui, -apple-system, sans-serif';
            const pw = Math.min(W - 32, Math.ceil(ctx.measureText(text).width) + 50);
            const px = Math.round((W - pw) / 2);
            const py = full && W < 680 ? topPad + 62 : topPad + 4;
            this._glassRect(ctx, px, py, pw, 34, 17, th);

            // Directional arrow pointing toward event
            ctx.save();
            ctx.translate(px + 20, py + 17);
            if (ev.kind === 'comet' && ev.winner) {
                ctx.fillStyle = meta.color;
                ctx.beginPath();
                ctx.arc(0, 0, 4, 0, TAU);
                ctx.fill();
            } else {
                ctx.rotate(Math.atan2(best.dy, best.dx));
                ctx.strokeStyle = meta.color;
                ctx.lineWidth = 2;
                ctx.lineCap = ctx.lineJoin = 'round';
                ctx.beginPath();
                ctx.moveTo(-6, 0); ctx.lineTo(6, 0);
                ctx.moveTo(1, -5); ctx.lineTo(6, 0); ctx.lineTo(1, 5);
                ctx.stroke();
            }
            ctx.restore();

            ctx.textAlign = 'left';
            ctx.textBaseline = 'middle';
            ctx.fillStyle = th.hudText;
            ctx.fillText(text, px + 36, py + 17, pw - 46);
        }

        _drawBannerCard(ctx, W, H, th, kicker, title, sub) {
            const cw = Math.min(420, W - 32);
            const ch = 96;
            const cx = Math.round((W - cw) / 2);
            const cy = Math.round(H * 0.22);
            this._glassRect(ctx, cx, cy, cw, ch, 16, th);

            ctx.textAlign = 'center';
            ctx.textBaseline = 'top';
            ctx.font = '700 11px ui-monospace, SFMono-Regular, Menlo, monospace';
            ctx.fillStyle = th.hudAccent;
            ctx.fillText(kicker, W / 2, cy + 14, cw - 24);

            ctx.font = '700 18px system-ui, -apple-system, sans-serif';
            ctx.fillStyle = th.hudText;
            ctx.fillText(title, W / 2, cy + 34, cw - 24);

            ctx.font = '500 12px system-ui, -apple-system, sans-serif';
            ctx.fillStyle = th.hudMuted;
            ctx.fillText(sub, W / 2, cy + 64, cw - 24);
        }

        _glassRect(ctx, x, y, w, h, r, th) {
            ctx.beginPath();
            ctx.roundRect(x, y, w, h, r);
            ctx.fillStyle = th.hudBg;
            ctx.fill();
            ctx.strokeStyle = th.hudBorder;
            ctx.lineWidth = 1;
            ctx.stroke();
        }
    }

    return {
        PALETTE_ACCENTS, PALETTE_HEX, THEMES, THEME_ORDER,
        SpriteBank, Renderer,
    };
})();
