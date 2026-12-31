// ============================================================================
// Gravity Sucks — high-detail procedural pixel-art sprite baker, deep-space
// Bayer-dithered nebula, smooth 32-frame spinning planets, Cosmic Postcard,
// VFX, and adaptive HUD renderer (SPEC §10.56).
//
// Zero external image assets. Every planet (96×96 × 32 frames), ringed giant
// (224×224 split rings), plasma star (144×144 × 24), neutron pulsar
// (160×160 × 24), asteroid, galaxy, and glow is baked lazily onto offscreen
// canvases using fast equirectangular textures + precomputed sphere LUTs —
// never per-frame getImageData, shadowBlur, or per-particle radial gradients.
// ============================================================================

const GravityArt = (() => {
    'use strict';

    const TAU = Math.PI * 2;
    const PLANET_SZ = 96;
    const PLANET_RAD = 44;
    const PLANET_FRAMES = 32;
    const STAR_SZ = 144;
    const STAR_RAD = 48;
    const STAR_FRAMES = 24;
    const NEUTRON_SZ = 160;
    const NEUTRON_RAD = 44;
    const NEUTRON_FRAMES = 24;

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
        { name: 'ice',    tilt: -0.32, inner: 1.24, outer: 2.02, cols: ['#243f6b', '#417ab5', '#6bc8f5', '#c8f6ff', '#ffffff'] },
        { name: 'ochre',  tilt: -0.46, inner: 1.26, outer: 2.08, cols: ['#3d231a', '#704028', '#a86740', '#dfab72', '#f7dfb2'] },
        { name: 'gold',   tilt: -0.25, inner: 1.24, outer: 1.98, cols: ['#541e26', '#9a3a2c', '#df7d38', '#ffd26b', '#fff5bd'] },
        { name: 'violet', tilt:  0.40, inner: 1.28, outer: 2.16, cols: ['#2b1952', '#59369c', '#9568e8', '#d4b3ff', '#f7ecff'] },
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
            x *= 2.03; y *= 2.03; z *= 2.03;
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

    // Build a reusable spherical projection lookup table for fast 24–32 frame baking.
    // Every pixel inside the sphere stores (px, py, u0 [0..texW-1], v [0..texH-1], light, ndotl, nz, rim).
    function buildSphereLut(sz, rad, texW, texH) {
        const half = sz / 2;
        const lx = -0.52, ly = -0.42, lz = 0.74;
        const pixels = [];
        for (let py = 0; py < sz; py++) {
            const ny = (py + 0.5 - half) / rad;
            const ny2 = ny * ny;
            for (let px = 0; px < sz; px++) {
                const nx = (px + 0.5 - half) / rad;
                const r2 = nx * nx + ny2;
                if (r2 > 1.0) continue;
                const nz = Math.sqrt(Math.max(0, 1 - r2));
                const lon = Math.atan2(nx, nz); // [-PI/2, PI/2]
                const lat = Math.asin(Math.max(-1, Math.min(1, ny))); // [-PI/2, PI/2]
                const u0 = ((Math.floor(((lon / TAU) + 1) * texW) % texW) + texW) % texW;
                const v = Math.min(texH - 1, Math.max(0, Math.floor((lat / Math.PI + 0.5) * texH)));
                const ndotl = nx * lx + ny * ly + nz * lz;
                const dith = (BAYER4[(px & 3) + 4 * (py & 3)] / 16 - 0.5) * 0.14;
                const light = Math.max(0, Math.min(1, 0.50 + 0.64 * ndotl + dith));
                pixels.push({ px, py, u0, v, light, ndotl, nz, r2, dith });
            }
        }
        return pixels;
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

            this.texW = 256;
            this.texH = 128;
            this.planetLut = buildSphereLut(PLANET_SZ, PLANET_RAD, this.texW, this.texH);
            this.starLut = buildSphereLut(STAR_SZ, STAR_RAD, 192, 96);
            this.neutronLut = buildSphereLut(NEUTRON_SZ, NEUTRON_RAD, 192, 96);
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

        // ---- High-Detail 32-frame 96×96 Smooth Spinning Planet Strip --------
        // Bakes a rich 256×128 seamless equirectangular surface texture once per
        // (surface, palette), then stamps all 32 smooth rotation frames via LUT.
        getPlanetStrip(surface, palette) {
            const key = `${surface}:${palette}`;
            let strip = this.planets.get(key);
            if (strip) return strip;

            const tw = this.texW, th = this.texH;
            const ramp = PALETTE_RGB[palette] || PALETTE_RGB[0];
            const seed = 4129 + surface * 733 + palette * 191;

            // Surface codes per equirectangular texel:
            //   mat[i]: 0 = primary water/crust/gas, 1 = land (ocean), 2 = cloud/ice, 3 = self-lit magma
            //   val[i]: detail offset / elevation [0..1]
            const mat = new Uint8Array(tw * th);
            const val = new Float32Array(tw * th);
            const clouds = surface === 0 ? new Uint8Array(tw * th) : null;

            // Multi-scale craters for Cratered worlds
            const craters = [];
            if (surface === 3) {
                const crng = lcg(9101 + palette * 97);
                for (let i = 0; i < 18; i++) {
                    const lon = crng() * TAU;
                    const lat = (crng() - 0.5) * 2.5;
                    craters.push({
                        x: Math.cos(lat) * Math.cos(lon),
                        y: Math.sin(lat),
                        z: Math.cos(lat) * Math.sin(lon),
                        r: i < 4 ? 0.22 + crng() * 0.14 : i < 10 ? 0.12 + crng() * 0.10 : 0.06 + crng() * 0.06,
                    });
                }
            }

            // Two storm eyes for Gas giants
            const storm1 = { x: 0.74, y: 0.28, z: 0.61, rx: 0.34, ry: 0.17 };
            const storm2 = { x: -0.68, y: -0.34, z: -0.65, rx: 0.24, ry: 0.13 };

            for (let ty = 0; ty < th; ty++) {
                const lat = ((ty + 0.5) / th - 0.5) * Math.PI;
                const clat = Math.cos(lat), slat = Math.sin(lat);
                const row = ty * tw;
                for (let tx = 0; tx < tw; tx++) {
                    const lon = (tx / tw) * TAU;
                    const rx = clat * Math.sin(lon);
                    const ry = slat;
                    const rz = clat * Math.cos(lon);
                    const idx = row + tx;

                    if (surface === 0) {
                        // Ocean: crisp continents, highlands, coastal shelves, polar caps & clouds
                        const cont = fbm3(rx * 2.5 + 4, ry * 2.5 + 4, rz * 2.5 + 4, seed, 5);
                        const detail = fbm3(rx * 6.2 + 9, ry * 6.2 + 3, rz * 6.2 + 7, seed + 19, 3);
                        const cloud = fbm3(rx * 3.4 + 13, ry * 4.8 + 2, rz * 3.4 + 8, seed + 55, 4);
                        const polar = Math.abs(ry) + (cont - 0.5) * 0.22 > 0.85;
                        clouds[idx] = cloud > 0.64 ? 1 : 0;

                        if (polar) {
                            mat[idx] = 2;
                            val[idx] = 0.85;
                        } else if (cont > 0.515) {
                            mat[idx] = 1;
                            val[idx] = Math.min(1, (cont - 0.515) * 3.2 + (detail - 0.5) * 0.45);
                        } else {
                            mat[idx] = 0;
                            // Shallow turquoise shelf right along coastlines
                            val[idx] = cont > 0.46 ? 0.72 + (cont - 0.46) * 4.2 : 0.25 + detail * 0.35;
                        }
                    } else if (surface === 1) {
                        // Gas giant: rich marbled Jupiter/Neptune zonal jets + turbulent curls + oval storms
                        const curl1 = fbm3(rx * 2.8 + 2, ry * 2.8 + 2, rz * 2.8 + 2, seed, 4) - 0.5;
                        const curl2 = fbm3(rx * 6.5 + curl1 * 2.4, ry * 8.5 + curl1 * 1.8, rz * 6.5 + 4, seed + 41, 3) - 0.5;
                        const yWarp = ry + curl1 * 0.24 + curl2 * 0.09;
                        const jets = Math.sin(yWarp * 15.5) * 0.32
                                   + Math.cos(yWarp * 27.0 + curl1 * 4.0) * 0.16
                                   + Math.sin(yWarp * 7.2) * 0.22;
                        let shade = 0.50 + jets + curl2 * 0.30;

                        // Swirled oval storm eyes with inner ring contrast
                        for (const st of [storm1, storm2]) {
                            const d = Math.hypot((rx - st.x) / st.rx, (ry - st.y) / st.ry, (rz - st.z) / st.rx);
                            if (d < 1.0) {
                                const ring = d > 0.65 ? -0.18 : 0.34 * (1 - d * 0.7);
                                shade += ring;
                            }
                        }
                        mat[idx] = 0;
                        val[idx] = Math.max(0, Math.min(1, shade));
                    } else if (surface === 2) {
                        // Lava: volcanic basalt crust + multi-scale glowing magma rivers & calderas
                        const n1 = fbm3(rx * 3.1 + 5, ry * 3.1 + 5, rz * 3.1 + 5, seed, 4);
                        const n2 = fbm3(rx * 7.4 + 1, ry * 7.4 + 8, rz * 7.4 + 2, seed + 73, 3);
                        const vein1 = 1 - Math.abs(n1 - 0.5) * 2;
                        const vein2 = 1 - Math.abs(n2 - 0.5) * 2;
                        const magma = Math.max(vein1, vein2 * 0.88);
                        if (magma > 0.78) {
                            mat[idx] = 3;
                            val[idx] = (magma - 0.78) / 0.22;
                        } else {
                            mat[idx] = 0;
                            val[idx] = Math.max(0, Math.min(1, n2 * 0.55 + (magma > 0.68 ? 0.35 : 0)));
                        }
                    } else {
                        // Cratered: lunar maria + highlands + 18 multi-scale 3D craters with bright rims
                        const maria = fbm3(rx * 2.2 + 3, ry * 2.2 + 3, rz * 2.2 + 3, seed, 4);
                        const grit = (fbm3(rx * 9.0, ry * 9.0, rz * 9.0, seed + 29, 3) - 0.5) * 0.22;
                        let elev = (maria > 0.54 ? 0.62 : 0.42) + grit;
                        for (let ci = 0; ci < craters.length; ci++) {
                            const cr = craters[ci];
                            const d = Math.hypot(rx - cr.x, ry - cr.y, rz - cr.z);
                            if (d < cr.r * 1.18) {
                                const e = d / cr.r;
                                if (e > 0.82 && e <= 1.18) elev += 0.22 * (1 - Math.abs(e - 0.96) / 0.22);
                                else if (e <= 0.82) elev -= 0.32 * (1 - e * 0.35);
                                break;
                            }
                        }
                        mat[idx] = 0;
                        val[idx] = Math.max(0, Math.min(1, elev));
                    }
                }
            }

            // Stamp 32 silky-smooth rotation frames into horizontal strip
            const stripW = PLANET_SZ * PLANET_FRAMES;
            strip = makeCanvas(stripW, PLANET_SZ);
            const ctx = strip.getContext('2d');
            const img = ctx.createImageData(stripW, PLANET_SZ);
            const out = img.data;
            const lut = this.planetLut;
            const uStep = tw / PLANET_FRAMES;

            for (let f = 0; f < PLANET_FRAMES; f++) {
                const xOff = f * PLANET_SZ;
                const shift = Math.round(f * uStep);
                const cloudShift = Math.round(f * uStep * 1.25);

                for (let k = 0; k < lut.length; k++) {
                    const pt = lut[k];
                    const u = (pt.u0 + shift) & 255;
                    const idx = pt.v * tw + u;
                    const m = mat[idx];
                    const v = val[idx];
                    const l = pt.light;
                    let col;

                    if (surface === 0) {
                        const cu = (pt.u0 + cloudShift) & 255;
                        if (clouds[pt.v * tw + cu] && l > 0.20) {
                            col = ramp[Math.min(7, Math.max(4, Math.floor(4 + l * 3.8)))];
                        } else if (m === 2) {
                            col = l > 0.42 ? ramp[7] : ramp[5];
                        } else if (m === 1) {
                            const li = Math.min(11, Math.max(8, 8 + Math.floor((l * 0.78 + v * 0.28) * 3.9)));
                            col = ramp[li];
                        } else {
                            const wi = Math.min(6, Math.max(0, Math.floor((l * 0.76 + v * 0.34) * 5.8)));
                            col = ramp[wi];
                        }
                    } else if (surface === 1) {
                        const gi = Math.min(7, Math.max(0, Math.floor((l * 0.58 + v * 0.56) * 7.1)));
                        col = ramp[gi];
                    } else if (surface === 2) {
                        if (m === 3) {
                            col = v > 0.58 ? ramp[7] : v > 0.26 ? ramp[6] : ramp[5];
                        } else {
                            const ci = Math.min(3, Math.max(0, Math.floor((l * 0.7 + v * 0.45) * 3.5)));
                            col = ramp[ci];
                        }
                    } else {
                        const ci = Math.min(7, Math.max(0, Math.floor((l * 0.62 + v * 0.52) * 6.9)));
                        col = ramp[ci];
                    }

                    // Crisp atmospheric rim highlight on the sunlit crescent limb
                    if (pt.r2 > 0.89 && pt.ndotl > 0.32 && surface !== 2) {
                        col = ramp[Math.min(7, surface === 0 ? 6 : 7)];
                    }

                    const off = (pt.py * stripW + xOff + pt.px) * 4;
                    out[off] = col[0];
                    out[off + 1] = col[1];
                    out[off + 2] = col[2];
                    out[off + 3] = 255;
                }
            }

            ctx.putImageData(img, 0, 0);
            this.planets.set(key, strip);
            return strip;
        }

        // ---- High-Detail 224×224 Tilted Split Rings for Giant Planets -------
        getGiantRing(surface) {
            let entry = this.giantRings.get(surface);
            if (entry) return entry;

            const style = GIANT_RINGS[surface] || GIANT_RINGS[0];
            const sz = 224;
            const mid = sz / 2;
            const baseR = PLANET_RAD;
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
                    const rx = dx * ct - dy * st;
                    const ry = (dx * st + dy * ct) / 0.33;
                    const rr = Math.hypot(rx, ry);
                    if (rr < style.inner || rr > style.outer) continue;

                    const t = (rr - style.inner) / (style.outer - style.inner);
                    // Cassini & Encke division gaps
                    if ((t > 0.37 && t < 0.43) || (t > 0.74 && t < 0.775) || (t > 0.14 && t < 0.158)) continue;

                    const ang = Math.atan2(ry, rx);
                    const grit = (hash3(Math.floor(rr * 24), Math.floor((ang + Math.PI) * 14), surface, 77) - 0.5) * 0.24;
                    const ringlets = Math.sin(t * 42) * 0.22 + Math.cos(t * 17) * 0.18 + Math.sin(t * 88) * 0.08;
                    const dith = (BAYER4[(x & 3) + 4 * (y & 3)] / 16 - 0.5) * 0.16;

                    // Realistic shadow cast by the planet onto the back-right quadrant of the ring
                    const inShadow = ry < 0 && rx > 0.12 && rx < 1.25 && Math.abs(ry) < 1.1;
                    let shade = 0.54 + ringlets + grit + dith - (inShadow ? 0.46 : 0);
                    const ci = Math.min(cols.length - 1, Math.max(0, Math.floor(shade * cols.length)));
                    const col = cols[ci];
                    const target = ry < 0 ? bImg.data : fImg.data;
                    const off = (y * sz + x) * 4;
                    target[off] = col[0];
                    target[off + 1] = col[1];
                    target[off + 2] = col[2];
                    target[off + 3] = t < 0.05 || t > 0.96 ? 165 : 242;
                }
            }
            bCtx.putImageData(bImg, 0, 0);
            fCtx.putImageData(fImg, 0, 0);
            entry = { back, front, size: sz, baseR };
            this.giantRings.set(surface, entry);
            return entry;
        }

        // ---- High-Detail 24-frame 144×144 Boiling Plasma Star (stage 4) -----
        getStarStrip(palette) {
            let strip = this.stars.get(palette);
            if (strip) return strip;

            const tw = 192, th = 96;
            const ramp = PALETTE_RGB[palette] || PALETTE_RGB[4];
            const seed = 7701 + palette * 211;
            const plasma = new Float32Array(tw * th);

            // Bake rich cellular solar granulation & dark sunspot convection lanes
            for (let ty = 0; ty < th; ty++) {
                const lat = ((ty + 0.5) / th - 0.5) * Math.PI;
                const clat = Math.cos(lat), slat = Math.sin(lat);
                const row = ty * tw;
                for (let tx = 0; tx < tw; tx++) {
                    const lon = (tx / tw) * TAU;
                    const rx = clat * Math.sin(lon), ry = slat, rz = clat * Math.cos(lon);
                    const macro = fbm3(rx * 3.8 + 2, ry * 3.8 + 2, rz * 3.8 + 2, seed, 4);
                    const fine = fbm3(rx * 10.5 + 7, ry * 10.5 + 4, rz * 10.5 + 9, seed + 53, 3);
                    const cell = 1 - Math.abs(fine - 0.5) * 2.0; // bright convective ridges
                    const spot = macro < 0.28 ? -0.35 : 0;
                    plasma[row + tx] = Math.max(0, Math.min(1, 0.28 + macro * 0.45 + cell * 0.42 + spot));
                }
            }

            const stripW = STAR_SZ * STAR_FRAMES;
            strip = makeCanvas(stripW, STAR_SZ);
            const ctx = strip.getContext('2d');
            const img = ctx.createImageData(stripW, STAR_SZ);
            const out = img.data;
            const lut = this.starLut;
            const uStep = tw / STAR_FRAMES;
            const half = STAR_SZ / 2;

            for (let f = 0; f < STAR_FRAMES; f++) {
                const xOff = f * STAR_SZ;
                const shift = Math.round(f * uStep);
                const ph = (TAU * f) / STAR_FRAMES;

                // 1. Corona & arched solar prominence loops around the limb
                for (let py = 0; py < STAR_SZ; py++) {
                    const dy = (py + 0.5 - half) / STAR_RAD;
                    for (let px = 0; px < STAR_SZ; px++) {
                        const dx = (px + 0.5 - half) / STAR_RAD;
                        const r = Math.hypot(dx, dy);
                        if (r <= 0.99 || r > 1.44) continue;
                        const ang = Math.atan2(dy, dx);
                        // Delicate solar flare tongues + 3 magnetic prominence arches
                        const flare = Math.sin(ang * 9 + ph) * 0.45 + Math.cos(ang * 15 - ph * 2) * 0.35;
                        const reach = 1.07 + Math.max(0, flare) * 0.22;
                        let hit = r < reach;
                        let hot = r < 1.13;
                        if (!hit) {
                            for (let p = 0; p < 3; p++) {
                                const pa = p * 2.1 + ph * 0.5;
                                const da = Math.abs(Math.atan2(Math.sin(ang - pa), Math.cos(ang - pa)));
                                if (da < 0.32) {
                                    const archR = 1.02 + Math.cos((da / 0.32) * Math.PI * 0.5) * 0.34;
                                    if (Math.abs(r - archR) < 0.055) { hit = true; hot = true; break; }
                                }
                            }
                        }
                        if (hit) {
                            const col = ramp[hot ? 6 : 4];
                            const off = (py * stripW + xOff + px) * 4;
                            out[off] = col[0]; out[off + 1] = col[1]; out[off + 2] = col[2]; out[off + 3] = hot ? 235 : 185;
                        }
                    }
                }

                // 2. Boiling granulated photosphere with crisp limb brightening
                for (let k = 0; k < lut.length; k++) {
                    const pt = lut[k];
                    const u = (pt.u0 + shift) % tw;
                    const pVal = plasma[pt.v * tw + u];
                    const limb = Math.pow(pt.nz, 0.32);
                    const shade = Math.min(1, Math.max(0, pVal * (0.68 + 0.42 * limb) + pt.dith));
                    const ci = Math.min(7, Math.max(2, Math.floor(2 + shade * 5.9)));
                    const col = ramp[ci];
                    const off = (pt.py * stripW + xOff + pt.px) * 4;
                    out[off] = col[0]; out[off + 1] = col[1]; out[off + 2] = col[2]; out[off + 3] = 255;
                }
            }

            ctx.putImageData(img, 0, 0);
            this.stars.set(palette, strip);
            return strip;
        }

        // ---- High-Detail 24-frame 160×160 Neutron Star / Pulsar (stage 5) ---
        // Intricate turbulent magnetic plasma vortex + twin tilted energy rings
        // (zero flat horizontal banding!).
        getNeutronStrip(palette) {
            let strip = this.neutrons.get(palette);
            if (strip) return strip;

            const tw = 192, th = 96;
            const ramp = PALETTE_RGB[palette] || PALETTE_RGB[0];
            const seed = 9341 + palette * 257;
            const storm = new Float32Array(tw * th);

            // Domain-warped swirling magnetic storm filaments
            for (let ty = 0; ty < th; ty++) {
                const lat = ((ty + 0.5) / th - 0.5) * Math.PI;
                const clat = Math.cos(lat), slat = Math.sin(lat);
                const row = ty * tw;
                for (let tx = 0; tx < tw; tx++) {
                    const lon = (tx / tw) * TAU;
                    const rx = clat * Math.sin(lon), ry = slat, rz = clat * Math.cos(lon);
                    const w1 = fbm3(rx * 3.6 + 1, ry * 3.6 + 5, rz * 3.6 + 3, seed, 3) - 0.5;
                    const w2 = fbm3(rx * 3.6 + 8, ry * 3.6 + 2, rz * 3.6 + 6, seed + 29, 3) - 0.5;
                    const swirl = fbm3((rx + w1 * 1.05) * 5.6, (ry + w2 * 1.05) * 5.6, (rz - w1 * 0.85) * 5.6, seed + 71, 4);
                    const crackle = Math.pow(1 - Math.abs(swirl - 0.5) * 2.1, 1.5);
                    // High-contrast electric storm filaments over deep dark magnetic basins
                    const polarGlow = Math.pow(Math.abs(ry), 3.6) * 0.35;
                    const contrast = Math.max(0, Math.min(1, (swirl - 0.22) * 0.95 + crackle * 0.62 + polarGlow));
                    storm[row + tx] = contrast;
                }
            }

            const stripW = NEUTRON_SZ * NEUTRON_FRAMES;
            strip = makeCanvas(stripW, NEUTRON_SZ);
            const ctx = strip.getContext('2d');
            const img = ctx.createImageData(stripW, NEUTRON_SZ);
            const out = img.data;
            const lut = this.neutronLut;
            const uStep = tw / NEUTRON_FRAMES;
            const half = NEUTRON_SZ / 2;

            for (let f = 0; f < NEUTRON_FRAMES; f++) {
                const xOff = f * NEUTRON_SZ;
                const shift = Math.round(f * uStep);
                const ph = (TAU * f) / NEUTRON_FRAMES;

                // 1. Twin tilted glowing energy/magnetic flux rings + faint polar jets (back & outer)
                for (let py = 0; py < NEUTRON_SZ; py++) {
                    const dy = (py + 0.5 - half) / NEUTRON_RAD;
                    for (let px = 0; px < NEUTRON_SZ; px++) {
                        const dx = (px + 0.5 - half) / NEUTRON_RAD;
                        const r = Math.hypot(dx, dy);
                        if (r <= 0.98 || r > 1.78) continue;

                        let ringCol = null;
                        let alpha = 0;
                        // Twin crossed magnetic rings with traveling bright energy arcs
                        for (const [tilt, radius, dir] of [[-0.52, 1.40, 1], [0.52, 1.50, -1]]) {
                            const ct = Math.cos(tilt), st = Math.sin(tilt);
                            const rx = dx * ct - dy * st;
                            const ry = (dx * st + dy * ct) / 0.30;
                            const er = Math.hypot(rx, ry);
                            const dist = Math.abs(er - radius);
                            if (dist < 0.11) {
                                const arc = Math.sin(Math.atan2(ry, rx) * 2 + ph * dir);
                                if (arc > -0.35) {
                                    ringCol = dist < 0.045 || arc > 0.65 ? ramp[7] : ramp[5];
                                    alpha = Math.max(alpha, dist < 0.05 ? 245 : 195);
                                }
                            }
                        }
                        // Crisp thin crackling electric rim right outside core
                        if (!ringCol && r < 1.12) {
                            const a = Math.atan2(dy, dx);
                            if (Math.sin(a * 12 + ph * 2) > 0.35) {
                                ringCol = ramp[6];
                                alpha = 190;
                            }
                        }
                        if (ringCol) {
                            const off = (py * stripW + xOff + px) * 4;
                            out[off] = ringCol[0]; out[off + 1] = ringCol[1]; out[off + 2] = ringCol[2]; out[off + 3] = alpha;
                        }
                    }
                }

                // 2. Intricate high-contrast swirling magnetic storm core
                for (let k = 0; k < lut.length; k++) {
                    const pt = lut[k];
                    const u = (pt.u0 + shift) % tw;
                    const sVal = storm[pt.v * tw + u];
                    const limbGlow = pt.r2 > 0.87 ? 0.28 : 0;
                    const val = Math.min(1, Math.max(0, sVal * 0.95 + limbGlow + pt.dith));
                    const ci = Math.min(7, Math.max(0, Math.floor(val * 7.8)));
                    const col = ramp[ci];
                    const off = (pt.py * stripW + xOff + pt.px) * 4;
                    out[off] = col[0]; out[off + 1] = col[1]; out[off + 2] = col[2]; out[off + 3] = 255;
                }
            }

            ctx.putImageData(img, 0, 0);
            this.neutrons.set(palette, strip);
            return strip;
        }

        // ---- 12-frame 16×16 Faceted Pixel Asteroids (stone, ember, ice) -----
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

        // ---- Spinning Galaxy / Anomaly / Comet Event Sprites ----------------
        getEventSprite(kind) {
            let strip = this.events.get(kind);
            if (strip) return strip;

            if (kind === 'galaxy' || kind === 'anomaly') {
                const frames = 16, sz = 72, half = sz / 2;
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
                        const dy = (py + 0.5 - half) / 32;
                        for (let px = 0; px < sz; px++) {
                            const dx = (px + 0.5 - half) / 32;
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
            this.nebX = 0;
            this.nebY = 0;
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
            // 960 layered stars: indices 0..559 are near/mid stars (always visible),
            // indices 560..959 are deep galactic background stars that shimmer into view
            // as your planet grows and the camera zooms out to interstellar/galactic scale!
            const list = new Array(960);
            for (let i = 0; i < list.length; i++) {
                const deep = i >= 560;
                list[i] = {
                    x: rnd(),
                    y: rnd(),
                    r: deep ? 0.14 + Math.pow(rnd(), 5) * 0.65 : 0.28 + Math.pow(rnd(), 8) * 1.65,
                    a: deep ? 0.22 + rnd() * 0.62 : 0.26 + rnd() * 0.72,
                    sparkle: !deep && i % 37 === 0,
                    deep,
                    tint: i % 4,
                    alt: (i % 3) === 0 ? 1 : 0,
                };
            }
            return list;
        }

        _makeExplosionSeeds() {
            const rnd = lcg(21871);
            const colors = ['#ffe687', '#ff9149', '#ff6349'];
            return Array.from({ length: 64 }, (_, i) => ({
                angle: i * 2.39996 + rnd() * 0.3,
                reach: 1.2 + rnd() * 2.8,
                life: 0.48 + rnd() * 0.52,
                size: 0.8 + rnd() * 1.95,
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
            const { width: W, height: H, dt, time, config, quality, insets, reducedMotion, scrollX, manualIdleLeft, showTouchHint, touchPoint } = opts;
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

            if (!reducedMotion && this.prevCamX != null) {
                const dcx = GravityLogic.delta(world.camX - this.prevCamX, world.size);
                const dcy = GravityLogic.delta(world.camY - this.prevCamY, world.size);
                if (Math.hypot(dcx, dcy) < world.size * 0.2) {
                    this.skyX += dcx * this.zoom;
                    this.skyY += dcy * this.zoom;
                    this.nebX += dcx * this.zoom * 0.015;
                    this.nebY += dcy * this.zoom * 0.015;
                }
            }
            this.prevCamX = world.camX;
            this.prevCamY = world.camY;

            // Compute normalized cosmic scale [0 = intimate Dwarf scale → 1 = galactic Star/Black Hole scale]
            const refZoom = Math.min(W / 1340, H / 860, 1.25);
            const zoomNorm = GravityLogic.clamp(this.zoom / Math.max(0.15, refZoom), 0.06, 1.25);
            const cosmicScale = GravityLogic.clamp(Math.log(1 / zoomNorm) / Math.log(7.5), 0, 1);

            // Camera impact shake on player elimination
            let shakeX = 0, shakeY = 0;
            if (!reducedMotion && world.shake > 0.01) {
                const amp = 13 * world.shake * world.shake;
                shakeX = Math.sin(time * 58) * amp;
                shakeY = Math.cos(time * 49) * amp;
            }

            const z = this.zoom;
            const size = world.size;
            const toSX = wx => W * 0.5 + shakeX + GravityLogic.delta(wx - world.camX, size) * z;
            const toSY = wy => H * 0.5 + shakeY + GravityLogic.delta(wy - world.camY, size) * z;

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

            // 1. Deep-space background, scale-responsive Bayer-dithered nebula & multi-depth starfield
            this._drawSpace(ctx, W, H, time, th, quality.density, reducedMotion, zoomNorm, cosmicScale);

            // 2. Gather visible planets sorted smallest → largest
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

            // 3. Soft ambient planet halos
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

            // 7. Transient VFX (eat explosions, player elimination hoopla, shatter bursts, warp iris, collapse)
            this._drawVfx(ctx, world.vfx, focus, toSX, toSY, z, W, H, reducedMotion);

            // 8. Planet names, mass & threat chevrons
            if (config.hud !== 'off') {
                this._drawLabels(ctx, visible, focus, W, H, config, insets);
            }

            // 9. Adaptive HUD, touch steering reticle & Cosmic Postcards
            if (touchPoint && world.manual) {
                this._drawTouchReticle(ctx, W, H, touchPoint, th);
            }
            this._drawHud(ctx, world, focus, toSX, toSY, z, W, H, th, config, insets, manualIdleLeft, showTouchHint);

            // 10. Optional CRT scanlines for Retro CRT theme
            if (th.crt) {
                ctx.save();
                ctx.fillStyle = this.bank.getCrtPattern();
                ctx.fillRect(0, 0, W, H);
                ctx.restore();
            }
        }

        _drawSpace(ctx, W, H, time, th, density, reducedMotion, zoomNorm = 1, cosmicScale = 0) {
            ctx.fillStyle = th.bg;
            ctx.fillRect(0, 0, W, H);

            const sx = this.skyX + this.scrollPan;
            const sy = this.skyY;
            const t = reducedMotion ? 0 : time;
            const themeKey = Object.keys(THEMES).find(k => THEMES[k] === th) || 'classic';

            // Universe appearance scales smoothly with planet size / camera zoom:
            // Dwarf planet = intimate close-up nebula clouds; Giant/Star/Black Hole = zoomed-out
            // sweeping multi-band galactic nebula & rich deep-field star tapestry.
            const bgZoom = 0.50 + 0.78 * Math.pow(GravityLogic.clamp(zoomNorm, 0.08, 1.2), 0.38);

            if (this.nebulaAlpha > 0.01) {
                const neb = this.bank.getNebula(themeKey);
                const baseScale = Math.max(W / this.bank.nebW, H / this.bank.nebH) * bgZoom;
                // Zoom radially around screen center so growing/shrinking never jumps sideways
                const drawLayer = (pat, sc, tx, ty, a) => {
                    ctx.save();
                    ctx.globalAlpha = a * this.nebulaAlpha;
                    ctx.imageSmoothingEnabled = false;
                    ctx.translate(W * 0.5, H * 0.5);
                    ctx.scale(sc, sc);
                    ctx.translate(-tx, -ty);
                    ctx.fillStyle = pat;
                    ctx.fillRect(tx - (W * 0.5) / sc, ty - (H * 0.5) / sc, W / sc, H / sc);
                    ctx.restore();
                };
                const panTex = this.scrollPan * 0.04;
                drawLayer(neb.gas,  baseScale * 1.16, this.nebX * 1.0 + panTex + t * 0.6,  this.nebY * 1.0 - t * 0.3, 0.58 + 0.14 * cosmicScale);
                drawLayer(neb.dust, baseScale * 0.94, this.nebX * 2.5 + panTex * 2.2 + t * 1.3 + 48, this.nebY * 2.5 + 4 * Math.sin(t * 0.1) - 24, 0.44 + 0.14 * cosmicScale);
            }

            // Multi-depth starfield: foreground stars tighten subtly as you zoom out,
            // while deep galactic stars fade in from the void at Star / Neutron / Black Hole scale.
            const nearCount = Math.max(160, Math.round(560 * (0.35 + 0.65 * density)));
            const deepCount = cosmicScale > 0.05 ? Math.round(400 * cosmicScale * density) : 0;
            const pad = 16;
            const spanW = W + 2 * pad, spanH = H + 2 * pad;
            const sparkles = this.bank.getSparkles(themeKey);

            ctx.save();
            const drawStar = (st, i, alphaMul) => {
                const par = st.r * 0.25 * (0.55 + 0.45 * bgZoom);
                // Radially contract star field subtly around center as universe zooms out
                const rawX = GravityLogic.wrap(st.x * spanW - (sx + t * 14) * par, spanW) - pad;
                const rawY = GravityLogic.wrap(st.y * spanH - (sy - t * 7) * par, spanH) - pad;
                const px = Math.round(rawX);
                const py = Math.round(rawY);
                ctx.globalAlpha = st.a * alphaMul;
                if (st.sparkle) {
                    const pulse = 0.72 + 0.28 * Math.sin(t * 1.4 + i);
                    const ds = Math.round(24 * pulse * (0.68 + 0.36 * bgZoom));
                    ctx.drawImage(sparkles[st.tint], px - ds / 2, py - ds / 2, ds, ds);
                } else {
                    const s = (!st.deep && st.r > (1.0 + 0.45 * cosmicScale)) ? 2 : 1;
                    ctx.fillStyle = th.stars[st.alt];
                    ctx.fillRect(px, py, s, s);
                }
            };

            for (let i = 0; i < nearCount; i++) drawStar(this.stars[i], i, 0.64);
            if (deepCount > 0) {
                const deepAlpha = 0.56 * smoothstep(cosmicScale);
                for (let i = 0; i < deepCount; i++) {
                    const idx = 560 + i;
                    drawStar(this.stars[idx], idx, deepAlpha);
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
                    ctx.fillStyle = '#87ffcf';
                    this._pixelLine(ctx, sx, sy, -a.vx * 0.045 * z, -a.vy * 0.045 * z, 2);
                    this._glow(ctx, sx, sy, vr * 2.2, '#5affbd', 0.55);
                } else if (a.kind === 1) {
                    this._glow(ctx, sx, sy, vr * 2.3, '#ff7b32', 0.55);
                } else if (a.mass >= 120) {
                    this._glow(ctx, sx, sy, vr * 2.4, '#70e5ff', 0.58);
                }

                const strip = a.kind === 2 ? stripIce : a.kind === 1 ? stripEmber : stripStone;
                const spinRate = ((a.id % 5) - 2) * 0.38;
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
            // Constant, calm, silky-smooth rotation from p.spin (never stutters as mass changes)
            const spinFrac = reducedMotion ? 0 : GravityLogic.wrap(p.spin, TAU) / TAU;
            const frameIdx = Math.floor(spinFrac * PLANET_FRAMES) % PLANET_FRAMES;

            ctx.save();
            ctx.globalAlpha = prot;
            ctx.imageSmoothingEnabled = false;

            if (p.stage === 3) {
                const ring = this.bank.getGiantRing(p.surface);
                const ringDraw = (sr / ring.baseR) * ring.size;
                ctx.drawImage(ring.back, sx - ringDraw / 2, sy - ringDraw / 2, ringDraw, ringDraw);
                const strip = this.bank.getPlanetStrip(p.surface, p.palette);
                const ps = sr * (PLANET_SZ / PLANET_RAD);
                ctx.drawImage(strip, frameIdx * PLANET_SZ, 0, PLANET_SZ, PLANET_SZ, sx - ps / 2, sy - ps / 2, ps, ps);
                ctx.drawImage(ring.front, sx - ringDraw / 2, sy - ringDraw / 2, ringDraw, ringDraw);
            } else if (p.stage === 4 || (p.stage === 5 && p.pulsarMix < 1)) {
                const starStrip = this.bank.getStarStrip(p.palette);
                const sf = Math.floor(spinFrac * STAR_FRAMES) % STAR_FRAMES;
                const ss = sr * (STAR_SZ / STAR_RAD);
                ctx.drawImage(starStrip, sf * STAR_SZ, 0, STAR_SZ, STAR_SZ, sx - ss / 2, sy - ss / 2, ss, ss);
                if (p.pulsarMix > 0) {
                    const mix = p.pulsarMix;
                    const waveR = sr * 2.1 * smoothstep(Math.max(0, (mix - 0.05) / 0.95));
                    ctx.save();
                    ctx.beginPath();
                    ctx.arc(sx, sy, waveR, 0, TAU);
                    ctx.clip();
                    const nStrip = this.bank.getNeutronStrip(p.palette);
                    const nf = Math.floor(spinFrac * NEUTRON_FRAMES) % NEUTRON_FRAMES;
                    const ns = sr * (NEUTRON_SZ / NEUTRON_RAD);
                    ctx.drawImage(nStrip, nf * NEUTRON_SZ, 0, NEUTRON_SZ, NEUTRON_SZ, sx - ns / 2, sy - ns / 2, ns, ns);
                    ctx.restore();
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
                const nf = Math.floor(spinFrac * NEUTRON_FRAMES) % NEUTRON_FRAMES;
                const ns = sr * (NEUTRON_SZ / NEUTRON_RAD);
                ctx.drawImage(nStrip, nf * NEUTRON_SZ, 0, NEUTRON_SZ, NEUTRON_SZ, sx - ns / 2, sy - ns / 2, ns, ns);
            } else {
                const strip = this.bank.getPlanetStrip(p.surface, p.palette);
                const ps = sr * (PLANET_SZ / PLANET_RAD);
                ctx.drawImage(strip, frameIdx * PLANET_SZ, 0, PLANET_SZ, PLANET_SZ, sx - ps / 2, sy - ps / 2, ps, ps);
                if (p.stage === 1 || p.stage === 2) {
                    for (let m = 0; m < p.stage; m++) {
                        const orbitA = (p.moonAngle || 0) * (m ? 1.35 : 1.0) + m * 2.7;
                        const mx = sx + Math.cos(orbitA) * sr * 1.24;
                        const my = sy + Math.sin(orbitA) * sr * 1.24;
                        const mr = Math.max(4, sr * (m ? 0.14 : 0.20));
                        const moonStrip = this.bank.getPlanetStrip(3, m ? p.palette : 5);
                        const ms = mr * (PLANET_SZ / PLANET_RAD);
                        ctx.drawImage(moonStrip, 0, 0, PLANET_SZ, PLANET_SZ, mx - ms / 2, my - ms / 2, ms, ms);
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
                const f = Math.floor(time * 10) % 16;
                for (const g of [ev, ev.other]) {
                    const gx = toSX(g.x), gy = toSY(g.y);
                    this._glow(ctx, gx, gy, sr * 1.9, '#668dff', 0.72);
                    ctx.drawImage(strip, f * 72, 0, 72, 72, gx - sr, gy - sr, sr * 2, sr * 2);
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
                    const sf = Math.floor(time * 12) % STAR_FRAMES;
                    ctx.drawImage(star, sf * STAR_SZ, 0, STAR_SZ, STAR_SZ, sx - coreR * 1.5, sy - coreR * 1.5, coreR * 3.0, coreR * 3.0);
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
                const f = Math.floor(time * 8) % 16;
                ctx.globalAlpha = 0.65;
                ctx.drawImage(strip, f * 72, 0, 72, 72, sx - sr * 0.55, sy - sr * 0.55, sr * 1.1, sr * 1.1);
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

                if (e.kind === 'eat' || e.kind === 'player-eat') {
                    const isPlayerBoom = e.kind === 'player-eat';
                    const sx = toSX(e.x), sy = toSY(e.y);
                    const c = Math.max(isPlayerBoom ? 48 : 24, Math.min(isPlayerBoom ? 135 : 92, e.radius * z * (isPlayerBoom ? 1.35 : 1)));
                    if (reducedMotion) {
                        this._glow(ctx, sx, sy, c * 1.9, '#ffb065', Math.pow(1 - t, 3));
                        continue;
                    }
                    const h = Math.pow(1 - t, 2);
                    const d = 1 - Math.pow(1 - t, 3);
                    const u = Math.max(2, Math.round(c / 12));
                    const rad = Math.round(c * (0.32 + (isPlayerBoom ? 3.2 : 2.45) * d));
                    this._glow(ctx, sx, sy, c * (1.6 + d), isPlayerBoom ? '#ff7738' : '#ff5330', h * 0.96);
                    ctx.save();
                    ctx.translate(Math.round(sx), Math.round(sy));
                    ctx.globalAlpha = h;
                    ctx.strokeStyle = '#ffb346';
                    ctx.lineWidth = u;
                    ctx.beginPath();
                    ctx.arc(0, 0, rad, 0, TAU);
                    ctx.stroke();

                    // Extra dramatic secondary shockwave ring & palette tint on player elimination
                    if (isPlayerBoom) {
                        ctx.globalAlpha = h * 0.85;
                        ctx.strokeStyle = PALETTE_ACCENTS[e.palette || 0];
                        ctx.lineWidth = Math.max(2, u * 0.7);
                        ctx.beginPath();
                        ctx.arc(0, 0, Math.round(rad * 0.68), 0, TAU);
                        ctx.stroke();
                    }

                    const flash = Math.max(0, 1 - 2.6 * t);
                    if (flash > 0.02) {
                        const cols = ['#ff6238', '#ffb433', '#fff8c0'];
                        for (let k = 0; k < 3; k++) {
                            ctx.globalAlpha = flash;
                            ctx.fillStyle = cols[k];
                            ctx.beginPath();
                            ctx.arc(0, 0, Math.max(2, (13 - k * 3) * u * 0.75 * flash), 0, TAU);
                            ctx.fill();
                        }
                    }

                    const count = isPlayerBoom ? this.explosionSeeds.length : 38;
                    const victimTint = PALETTE_ACCENTS[e.palette || 0];
                    for (let k = 0; k < count; k++) {
                        const m = this.explosionSeeds[k];
                        const b = t / m.life;
                        if (b >= 1) continue;
                        const a = m.angle + (e.seed || 1) * 2.4;
                        const cs = Math.cos(a), sn = Math.sin(a);
                        const dist = c * (0.15 + m.reach * (isPlayerBoom ? 1.25 : 1) * (1 - Math.pow(1 - b, 2)));
                        const len = c * (0.1 + m.size * 0.15) * (1 - b);
                        const px = Math.max(2, Math.round(u * m.size * (1 - 0.65 * b)));
                        ctx.globalAlpha = 1 - b * b;
                        ctx.fillStyle = isPlayerBoom && (k % 3 === 0) ? victimTint : m.color;
                        this._pixelLine(ctx, cs * dist, sn * dist, -len * cs, -len * sn, px);
                        if (isPlayerBoom && m.size > 1.9) {
                            ctx.drawImage(dust, cs * dist - px, sn * dist - px, px * 2.2, px * 2.2);
                        }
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

            // 1. Cosmic Event directional pill
            if (world.cosmic && !world.roundOver) {
                this._drawEventPill(ctx, world.cosmic, toSX, toSY, z, W, H, topPad, th, full);
            }

            // 2. Full HUD
            if (full && focus) {
                const lb = world.leaderboard(5);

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

                const barX = evoX + 12, barY = evoY + 33, barW = evoW - 24, barH = 8;
                ctx.fillStyle = 'rgba(255,255,255,0.12)';
                ctx.beginPath();
                ctx.roundRect(barX, barY, barW, barH, 4);
                ctx.fill();
                ctx.fillStyle = PALETTE_ACCENTS[focus.palette];
                ctx.beginPath();
                ctx.roundRect(barX, barY, Math.max(6, barW * pct), barH, 4);
                ctx.fill();

                if (W >= 540) {
                    const lbW = 208;
                    const rows = lb.top.length;
                    const lbH = 30 + rows * 20 + (lb.rank > rows ? 22 : 0) + 10;
                    const lbX = W - lbW - 14;
                    const lbY = topPad + 44;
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

                ctx.font = '500 12px ui-monospace, SFMono-Regular, Menlo, monospace';
                ctx.textAlign = 'left';
                ctx.textBaseline = 'bottom';
                ctx.fillStyle = th.hudMuted;
                const coord = `X ${String(Math.round(focus.x)).padStart(5, ' ')}   Y ${String(Math.round(focus.y)).padStart(5, ' ')}`;
                ctx.fillText(coord, 14, H - botPad);

                if (!showTouchHint && W >= 560 && !world.playerRespawn) {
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

            // 4. Space Pulls–style "COSMIC MAIL" Postcard on elimination or universe collapse!
            if (world.roundOver) {
                this._drawPostcard(ctx, W, H, {
                    header: `UNIVERSE #${world.roundOver.round} COLLAPSED`,
                    title: world.roundOver.winnerName,
                    rank: 1,
                    total: world.targetPlanetCount(),
                    surface: world.roundOver.winnerSurface ?? 0,
                    palette: world.roundOver.winnerPalette ?? 0,
                    stats: [
                        ['FINAL MASS', GravityLogic.formatMass(world.roundOver.winnerMass)],
                        ['SWALLOWED', String(world.roundOver.winnerEaten)],
                        ['STATUS', 'SINGULARITY'],
                    ],
                    footer: `Seeding Universe #${world.roundOver.round + 1} in ${Math.max(1, Math.ceil(world.roundOver.left))}s…`,
                    progress: 1 - (world.roundOver.left / (world.roundOver.duration || 4.5)),
                    duration: world.roundOver.duration || 4.5,
                });
            } else if (world.deathCard) {
                const dc = world.deathCard;
                const skipHint = dc.manual ? ' · Space or click to respawn' : '';
                this._drawPostcard(ctx, W, H, {
                    header: `SWALLOWED BY ${dc.eatenBy.toUpperCase()} (${dc.killerStage.toUpperCase()})`,
                    title: dc.victimName || 'Voyager',
                    rank: dc.rank || 1,
                    total: dc.total || world.planets.length,
                    surface: dc.victimSurface ?? 0,
                    palette: dc.victimPalette ?? 0,
                    stats: [
                        ['PEAK MASS', GravityLogic.formatMass(dc.peakMass)],
                        ['EATEN', String(dc.eaten)],
                        ['TIME ALIVE', GravityLogic.formatDuration(dc.timeAlive)],
                    ],
                    footer: `Respawning in ${Math.max(1, Math.ceil(dc.left))}s${skipHint}`,
                    progress: 1 - (dc.left / (dc.duration || 3.8)),
                    duration: dc.duration || 3.8,
                });
            }

            ctx.restore();
        }

        // ---- Vintage "COSMIC MAIL" Postcard (inspired by spacepulls.io) -----
        _drawPostcard(ctx, W, H, card) {
            const cw = Math.min(430, W - 28);
            const ch = 176;
            const cx = Math.round((W - cw) / 2);
            const cy = Math.round(Math.max(66, Math.min(H * 0.19, H - ch - 96)));
            const elapsed = GravityLogic.clamp(card.progress, 0, 1);
            const dur = card.duration || 3.8;
            // Crisp 0.22 s pop-in and gentle 0.28 s fade-out
            const fadeIn = Math.min(1, (elapsed * dur) / 0.22);
            const fadeOut = Math.min(1, ((1 - elapsed) * dur) / 0.28);
            const alpha = Math.min(fadeIn, fadeOut) * 0.97;
            if (alpha <= 0.02) return;

            ctx.save();
            ctx.globalAlpha = alpha;
            const lift = (1 - smoothstep(fadeIn)) * 12;
            ctx.translate(cx, cy + lift);

            // Soft outer shadow + vintage cream postcard paper
            ctx.fillStyle = 'rgba(4, 6, 22, 0.56)';
            ctx.beginPath();
            ctx.roundRect(4, 8, cw, ch, 14);
            ctx.fill();

            ctx.fillStyle = '#fff5e3';
            ctx.beginPath();
            ctx.roundRect(0, 0, cw, ch, 12);
            ctx.fill();
            ctx.strokeStyle = '#d9cbb4';
            ctx.lineWidth = 1.5;
            ctx.stroke();

            // Top dark-space ribbon banner
            ctx.fillStyle = '#181930';
            ctx.beginPath();
            ctx.roundRect(10, 10, cw - 20, 26, 6);
            ctx.fill();
            ctx.font = '700 10px ui-monospace, SFMono-Regular, Menlo, monospace';
            ctx.fillStyle = '#ffa86d';
            ctx.textAlign = 'left';
            ctx.textBaseline = 'middle';
            ctx.fillText(card.header, 20, 23, cw - 115);

            // Perforated postage stamp in top-right showing your planet + wavy postmark!
            const sx = cw - 68, sy = 14, sw = 54, sh = 64;
            ctx.save();
            ctx.translate(sx + sw / 2, sy + sh / 2);
            ctx.rotate(0.08);
            ctx.fillStyle = '#fff9ee';
            ctx.fillRect(-sw / 2, -sh / 2, sw, sh);
            ctx.strokeStyle = '#cfc1ab';
            ctx.lineWidth = 1;
            ctx.setLineDash([3, 3]);
            ctx.strokeRect(-sw / 2, -sh / 2, sw, sh);
            ctx.setLineDash([]);
            ctx.fillStyle = '#24294d';
            ctx.fillRect(-sw / 2 + 5, -sh / 2 + 5, sw - 10, sh - 20);
            ctx.imageSmoothingEnabled = false;
            const strip = this.bank.getPlanetStrip(card.surface, card.palette);
            ctx.drawImage(strip, 0, 0, PLANET_SZ, PLANET_SZ, -18, -24, 36, 36);
            ctx.font = '700 7px ui-monospace, SFMono-Regular, Menlo, monospace';
            ctx.fillStyle = '#181930';
            ctx.textAlign = 'center';
            ctx.fillText('COSMIC MAIL', 0, sh / 2 - 7);
            // Wavy orange postmark lines crossing left edge of stamp
            ctx.strokeStyle = 'rgba(255, 136, 72, 0.72)';
            ctx.lineWidth = 1.6;
            for (let k = -1; k <= 1; k++) {
                const wy = k * 5 - 4;
                ctx.beginPath();
                ctx.moveTo(-sw / 2 - 22, wy);
                ctx.bezierCurveTo(-sw / 2 - 12, wy - 6, -sw / 2 - 4, wy + 6, -sw / 2 + 6, wy);
                ctx.stroke();
            }
            ctx.restore();

            // Planet Name + Big Crimson Rank (#Rank / Total)
            ctx.textAlign = 'left';
            ctx.textBaseline = 'top';
            ctx.font = '800 22px system-ui, -apple-system, sans-serif';
            ctx.fillStyle = '#181930';
            ctx.fillText(card.title, 18, 46, cw - 170);

            const rankStr = `#${card.rank}`;
            const totStr = ` / ${card.total}`;
            ctx.textAlign = 'right';
            ctx.font = '600 13px ui-monospace, SFMono-Regular, Menlo, monospace';
            ctx.fillStyle = '#6c667a';
            ctx.fillText(totStr, cw - 82, 53);
            const totW = ctx.measureText(totStr).width;
            ctx.font = '800 22px system-ui, -apple-system, sans-serif';
            ctx.fillStyle = '#bf461f';
            ctx.fillText(rankStr, cw - 82 - totW, 46);

            // Hairline divider
            ctx.fillStyle = '#d4c6b0';
            ctx.fillRect(18, 82, cw - 36, 1.5);

            // 3 Stats columns
            const colW = (cw - 36) / card.stats.length;
            ctx.textAlign = 'left';
            for (let i = 0; i < card.stats.length; i++) {
                const [lbl, val] = card.stats[i];
                const colX = 18 + i * colW;
                ctx.font = '700 10px ui-monospace, SFMono-Regular, Menlo, monospace';
                ctx.fillStyle = '#736c80';
                ctx.fillText(lbl, colX, 93, colW - 8);
                ctx.font = '800 18px system-ui, -apple-system, sans-serif';
                ctx.fillStyle = '#181930';
                ctx.fillText(val, colX, 108, colW - 8);
            }

            // Respawn countdown text + subtle bottom progress strip
            ctx.font = '600 11px system-ui, -apple-system, sans-serif';
            ctx.fillStyle = '#6b6478';
            ctx.textAlign = 'center';
            ctx.fillText(card.footer, cw / 2, 142, cw - 28);

            ctx.fillStyle = 'rgba(24, 25, 48, 0.12)';
            ctx.beginPath();
            ctx.roundRect(18, ch - 12, cw - 36, 4, 2);
            ctx.fill();
            ctx.fillStyle = '#e06636';
            ctx.beginPath();
            ctx.roundRect(18, ch - 12, Math.max(4, (cw - 36) * (1 - elapsed)), 4, 2);
            ctx.fill();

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

        _drawTouchReticle(ctx, W, H, pt, th) {
            const cx = W * 0.5, cy = H * 0.5;
            const dx = pt.x - cx, dy = pt.y - cy;
            const dist = Math.hypot(dx, dy);
            ctx.save();
            if (dist > 28) {
                const ux = dx / dist, uy = dy / dist;
                ctx.strokeStyle = th.hudAccent;
                ctx.globalAlpha = 0.24;
                ctx.lineWidth = 2;
                ctx.setLineDash([4, 6]);
                ctx.beginPath();
                ctx.moveTo(cx + ux * 26, cy + uy * 26);
                ctx.lineTo(pt.x - ux * 18, pt.y - uy * 18);
                ctx.stroke();
                ctx.setLineDash([]);
            }
            ctx.globalAlpha = 0.36;
            ctx.strokeStyle = th.hudText;
            ctx.lineWidth = 2;
            ctx.beginPath();
            ctx.arc(pt.x, pt.y, 18, 0, TAU);
            ctx.stroke();
            ctx.globalAlpha = 0.65;
            ctx.fillStyle = th.hudAccent;
            ctx.beginPath();
            ctx.arc(pt.x, pt.y, 4, 0, TAU);
            ctx.fill();
            ctx.restore();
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
