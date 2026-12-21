// One escape field per map. Julia sets start at the pixel with fixed c.
// The parameter planes start at c, skipping the initial step from zero.
var FractalMath = (() => {
    const maps = {
        mandelbrot: [0, -0.3580698218203015, 0.6430082011132129],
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
    return { maps, escape };
})();
