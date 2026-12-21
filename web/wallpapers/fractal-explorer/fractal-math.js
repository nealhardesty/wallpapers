// One escape field per map. Julia sets start at the pixel with fixed c.
// The parameter planes start at c, skipping the initial step from zero.
var FractalMath = (() => {
    const maps = {
        mandelbrot: [0, -0.7432882927084447, 0.13133878689353387],
        ship: [1, 0.7150518886825158, -1.2218091947820469],
        tricorn: [2, 0.3347523098397654, 0.4509358860661736],
        celtic: [3, -0.8156271248486413, -0.5882338391392696],
        buffalo: [4, -1.5335751014199293, -0.05877659298966082],
        cubic: [5, 0.4077525936023024, 0.6326060765771717],
        quartic: [6, 0.5542882763719449, -0.5740849493299751],
        rabbit: [0, -0.3545982071088244, 0.578065411620272, -0.123, 0.745],
        dragon: [0, -0.4642185807537698, 0.12326245261329144, -0.8, 0.156],
        dendrite: [0, -0.23872200394873383, 0.5613985358919378, 0, 1],
    };

    function escape(map, x, y) {
        const kind = map[0], a = map[3] ?? x, b = map[4] ?? y;
        for (let i = 0; i < 220; i++) {
            const xx = x * x, yy = y * y;
            if (xx + yy > 256) {
                const degree = kind === 5 ? 3 : kind === 6 ? 4 : 2;
                return i + 1 - Math.log(Math.log(xx + yy) / Math.log(256)) / Math.log(degree);
            }
            const u = xx - yy, v = 2 * x * y;
            switch (kind) {
                case 1: x = u + a; y = Math.abs(v) + b; break;
                case 2: x = u + a; y = b - v; break;
                case 3: x = Math.abs(u) + a; y = v + b; break;
                case 4: x = Math.abs(u) + a; y = Math.abs(v) + b; break;
                case 5: x = x * (xx - 3 * yy) + a; y = y * (3 * xx - yy) + b; break;
                case 6: x = u * u - v * v + a; y = 2 * u * v + b; break;
                default: x = u + a; y = v + b;
            }
        }
        return 0;
    }
    function span(id) {
        return id === 'mandelbrot' ? 0.0072 : 0.85;
    }

    // Keep the camera level unbounded. Each power-of-two tile samples
    // the same nested field as its neighbours. A smaller spiral is already
    // present at the centre long before it fills the screen. Rotate each
    // generation by the golden angle so the path never repeats exactly.
    function *render({ id, level, size, depth, palette, bands }) {
        const map = maps[id], local = level % depth;
        const pixels = new Uint32Array(size * size);
        const colors = new Uint32Array(palette.buffer);
        const frequency = 1024 * 12.96 / bands;
        const half = (size - 1) / 2;
        for (let offset = 0; ; offset++) {
            const scale = 2 ** (local - offset * depth);
            const radius = size * scale;
            if (radius < 0.5) break;
            const angle = (Math.floor(level / depth) + offset) * 2.399963229728653;
            const dx = Math.cos(angle) * span(id) / radius;
            const dy = Math.sin(angle) * span(id) / radius;
            const sample = (x, y) => escape(map, map[1] + x * dx - y * dy, map[2] + x * dy + y * dx);
            const start = Math.max(0, Math.ceil(half - radius));
            for (let y = start; y < size - start; y++) {
                const v = y - half;
                const edge = offset ? Math.sqrt(radius * radius - v * v) : size;
                const left = Math.max(0, Math.floor((half - edge) / 8) * 8);
                let a = sample(left - half, v);
                for (let x = left; x < size - left; x += 8) {
                    const b = sample(x + 8 - half, v), m = sample(x + 4 - half, v);
                    // Interpolate smooth stretches. Trace filaments pixel by pixel.
                    const smooth = Math.abs(a - b) < 0.5 && Math.abs(a + b - 2 * m) < 0.006;
                    for (let i = 0; i < 8 && x + i < size - left; i++) {
                        const u = x + i - half;
                        const n = smooth ? a + (b - a) * i / 8 : i === 0 ? a : i === 4 ? m : sample(u, v);
                        const color = colors[(Math.sqrt(n) * frequency) & 1023];
                        const index = y * size + x + i;
                        const r = offset ? (u * u + v * v) / (radius * radius) : 0;
                        if (r >= 1) continue;
                        if (r <= 0.5) pixels[index] = color;
                        else {
                            // Feather only the annulus outside the next tile's corners.
                            const t = 2 * (1 - r);
                            pixels[index] = blend(pixels[index], color, t * t * (3 - 2 * t));
                        }
                    }
                    a = b;
                }
                yield;
            }
        }
        return new ImageData(new Uint8ClampedArray(pixels.buffer), size);
    }

    function blend(a, b, t) {
        const mask = 0xff00ff, k = Math.round(t * 256);
        const rb = (((a & mask) * (256 - k) + (b & mask) * k) >>> 8) & mask;
        const g = (((a & 0xff00) * (256 - k) + (b & 0xff00) * k) >>> 8) & 0xff00;
        return 0xff000000 | rb | g;
    }

    return { maps, escape, span, render };
})();
