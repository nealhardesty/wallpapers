// ============================================================================
// Im-paw-sible Tower: the art (SPEC §10.49)
//
// The heroes, their hats and their friends are Pixel Quest's own
// (QuestArt, loaded first). Everything new is drawn here the same way:
// little character maps, one letter a pixel, traced with Quest's outline,
// or painted straight onto a canvas with whole-pixel rectangles. Rooms are
// painted once per stage into a canvas the size of the game; the frame
// only adds what moves.
//
// Palettes (Game Boy, CGA, ...) are Quest's set: each baked canvas is
// recoloured once, and the frame's few fills go through the same map.
// ============================================================================

const TowerArt = (() => {
    'use strict';
    const QA = QuestArt;
    const { PixelGrid, half, shade, mix, hexToRgb } = QA;
    const OUT = QA.OUTLINE;

    // ---- Palettes: Quest's filters ---------------------------------------------------
    const FILTERS = {
        none: { name: 'NES (as drawn)' },
        gameboy: { name: 'Game Boy', ramp: ['#0f380f', '#306230', '#8bac0f', '#9bbc0f'] },
        pocket: { name: 'Game Boy Pocket', ramp: ['#181818', '#4c4c4c', '#9c9c9c', '#e8e8e8'] },
        virtualboy: { name: 'Virtual Boy', ramp: ['#000000', '#550000', '#aa0000', '#ff2020'] },
        cga: { name: 'CGA', nearest: ['#000000', '#55ffff', '#ff55ff', '#ffffff'] },
        pastel: { name: 'Pastel Dream' },
        sepia: { name: 'Old Photograph' },
        noir: { name: 'Film Noir' },
        sunset: { name: 'Golden Hour' },
        nightvision: { name: 'Night Vision', ramp: ['#001400', '#004c10', '#18a838', '#a8fca8'] },
    };
    function mapper(key) {
        const f = FILTERS[key];
        if (!f || key === 'none') return null;
        const ramp = f.ramp && f.ramp.map(hexToRgb), near = f.nearest && f.nearest.map(hexToRgb);
        const lut = new Map();
        return (r, g, b) => {
            const k = (r << 16) | (g << 8) | b;
            let v = lut.get(k);
            if (v) return v;
            const lum = 0.299 * r + 0.587 * g + 0.114 * b;
            if (ramp) v = ramp[Math.min(3, Math.floor(lum / 256 * 4.2))];
            else if (near) { let bd = Infinity; for (const c of near) { const d = (c[0] - r) ** 2 + (c[1] - g) ** 2 + (c[2] - b) ** 2; if (d < bd) { bd = d; v = c; } } }
            else if (key === 'pastel') v = [r + (255 - r) * 0.38, g + (255 - g) * 0.38, b + (255 - b) * 0.42];
            else if (key === 'sepia') v = [lum * 1.07 + 20, lum * 0.95 + 8, lum * 0.72];
            else if (key === 'noir') { const n = (lum - 128) * 1.35 + 128; v = [n, n, n]; }
            else if (key === 'sunset') v = [r * 1.05 + 30, g * 0.88 + 12, b * 0.7 + 18];
            else v = [r, g, b];
            v = v.map(c => Math.max(0, Math.min(255, Math.round(c))));
            lut.set(k, v);
            return v;
        };
    }
    function recolorCanvas(cv, map) {
        if (!map || !cv.width) return cv;
        const g = cv.getContext('2d', { willReadFrequently: true });
        const img = g.getImageData(0, 0, cv.width, cv.height), d = img.data;
        for (let i = 0; i < d.length; i += 4) {
            if (!d[i + 3]) continue;
            const v = map(d[i], d[i + 1], d[i + 2]);
            d[i] = v[0]; d[i + 1] = v[1]; d[i + 2] = v[2];
        }
        g.putImageData(img, 0, 0);
        return cv;
    }
    function recolorCss(css, map) {
        if (!map) return css;
        const m = /^#([0-9a-f]{6})$/i.exec(css);
        if (!m) return css;
        const v = map(...hexToRgb(css));
        return `rgb(${v[0]},${v[1]},${v[2]})`;
    }

    function canvas(w, h) {
        const c = document.createElement('canvas');
        c.width = Math.max(1, w); c.height = Math.max(1, h);
        return c;
    }
    const grid = (rows, pal, w, h, ox = 0, oy = 0) => new PixelGrid(w || rows[0].length + 2, h || rows.length + 2).stamp(rows, pal, ox || 1, oy || 1);

    // ---- Heroes: Quest's figures, composed as Quest composes them ---------------------
    function composeFigure(def, pal, hatKey, view, frame) {
        const g = new PixelGrid(16, 20);
        let anchor;
        if (def.kind === 'humanoid') {
            const body = QA.BODIES[def.body], head = QA.HEADS[def.head];
            g.stamp(view === 'side' ? body.side[frame] : body.down, pal, 0, body.y);
            g.stamp(head[view], pal, 0, head.y);
            const species = ['bunnyears', 'foxears', 'roundears', 'pointyears', 'tinyears', 'antlers', 'antenna'].includes(def.gear);
            const gear = def.gear && (species || hatKey === 'none' || !hatKey) ? QA.GEARS[def.gear] : null;
            if (gear) g.stamp(gear[view] || gear.down, pal, 0, gear.y);
            const dy = def.head === 'frog' ? 0 : def.head === 'pumpkin' ? 1 : 2;
            anchor = [view === 'side' ? 7 : 8, head.y + dy];
        } else {
            const t = QA.TEMPLATES[def.kind];
            g.stamp(view === 'side' ? t.side[frame] : t[view], { o: pal.f, ...pal }, 0, 0);
            anchor = t.hat[view];
        }
        if (hatKey && hatKey !== 'none' && QA.HATS[hatKey] && QA.HATS[hatKey].rows) {
            const hat = QA.HATS[hatKey];
            g.stamp(hat.rows, hat.pal, anchor[0] - 5, anchor[1] - hat.rows.length + 1 - (hat.float ? 2 : 0));
        }
        g.outline(OUT);
        return g.toCanvas();
    }

    // ---- New sprites: villains -------------------------------------------------------
    // 16×20, feet on the bottom row but one; each has idle and throw.
    const VILLAIN_ART = {
        trashpanda() {
            const pal = { G: '#4c4854', g: '#8c8898', w: '#e8e4f0', k: '#24202c', e: '#fcfcfc', n: '#140c1c', h: '#3c3844', r: '#3c3844', t: '#b8b4c4' };
            const body = half([
                '........', '..GG....', '.GwGgggg', '.Ggggggg', '.gwwgggg', '.kkkkwgg', 'gkekkwgg', 'gkkkwwww',
                '.gwwwwwn', '..gwwwww', '...ggggg', '..gggwww', '.hgggwww', '.h.ggwww', '...gggg.', '..GGGG..']);
            const tail = ['....t', '...rr', '...tt', '..rr.', '..tt.', '.rr..', 'tt...'];
            const make = up => {
                const g = new PixelGrid(18, 20);
                g.stamp(tail, pal, 12, 11);
                g.stamp(body, pal, 1, 4);
                // A tiny pair of shades pushed up on its head: it is very suspicious
                g.stamp(['kkk.kkk'], { k: '#140c1c' }, 5, 5);
                if (up) g.stamp(['.cc.', 'cCcc', 'cccc', '.h..', '.h..', '.g..'], { c: '#c8c8d8', C: '#e83030', h: '#3c3844', g: '#8c8898' }, 0, 6);
                return g.outline(OUT).toCanvas();
            };
            return { idle: make(false), throw: make(true) };
        },
        vacuumort() {
            const make = up => {
                const g = new PixelGrid(20, 20);
                g.ellipse(10, 15, 9, 3.6, '#2c2c3c');
                g.ellipse(10, 14, 8.2, 2.8, '#5c5c78');
                g.ellipse(10, 13.6, 5, 1.6, '#7c7c9c');
                for (let x = 2; x <= 18; x++) g.set(x, 16, '#a8a8c0');
                g.set(12, 13, '#f83838'); g.set(13, 13, '#f83838'); g.set(13, 14, '#a81818');
                g.line(11, 12, 14, 11, '#140c1c');
                // A lordly crown and a little cape
                g.stamp(['y.y.y', 'yyyyy', 'yryby'], { y: '#fcc800', r: '#e83030', b: '#3c78f8' }, 8, 8);
                g.stamp(['ccc', 'cCc'], { c: '#6c2c98', C: '#48186c' }, 3, 12);
                g.set(4, 18, '#140c1c'); g.set(16, 18, '#140c1c');
                if (up) { g.line(16, 12, 19, 8, '#a8a8c0'); g.set(19, 7, '#fcfcfc'); }
                return g.outline(OUT).toCanvas();
            };
            return { idle: make(false), throw: make(true) };
        },
        crumbsworth() {
            const pal = { G: '#686878', g: '#a8a8b8', q: '#d8b8a0', e: '#140c1c', n: '#140c1c', w: '#e8e8f0', c: '#6c2c98', C: '#48186c', y: '#fcc800' };
            const body = half([
                '.GGG....', 'GqqqG...', 'GqqqGgg.', '.GGGgggg', '...ggggg', '..gegggg', '..gggggn', '...gwwww',
                '....gggg', '..ccgggg', '.cccwwww', '.cccwwww', '.Cccwwww', '.CC.gggg', '....gg..', '...GGG..']);
            const make = up => {
                const g = new PixelGrid(18, 20);
                g.line(14, 17, 16, 15, '#a8a8b8'); g.set(17, 14, '#a8a8b8');
                g.stamp(body, pal, 1, 4);
                // The monocle, with its chain
                g.stamp(['.y.', 'y.y', '.y.'], pal, 9, 8); g.set(10, 9, '#140c1c');
                g.line(11, 10, 11, 13, '#c8a000');
                const hat = QA.HATS.tophat;
                g.stamp(hat.rows, hat.pal, 4, 0);
                if (up) g.stamp(['..y', '.yy', 'yyY'], { y: '#fcd848', Y: '#d8a020' }, 0, 9);
                return g.outline(OUT).toCanvas();
            };
            return { idle: make(false), throw: make(true) };
        },
        sockgoblin() {
            const pal = { w: '#fcfcfc', W: '#d8d8e4', g: '#38a838', l: '#a8e070', h: '#187818', Y: '#fce800', k: '#140c1c', t: '#fcfcfc', a: '#187818' };
            const rows = [
                '....wWwWwWwW....', '....WwWwWwWw....', '....gggggggg....', '....gYYggYYg....', '....gYkggYkg....', '....llllllll....',
                '....lktktktl....', '....gkkkkkkg....', '..a.gggggggg.a..', '...alllllllla...', '....llllllll....', '....gggggggg....',
                '....gggggggggg..', '....lllllllllll.', '....hhllllllllll', '.....hhgggggggg.'];
            const make = up => {
                const g = new PixelGrid(18, 20);
                g.stamp(rows, pal, 1, 3);
                if (up) g.stamp(['.ss', 'sss', 'ss.'], { s: '#e8e8f0' }, 0, 7);
                return g.outline(OUT).toCanvas();
            };
            return { idle: make(false), throw: make(true) };
        },
        squirrel() {
            const pal = { o: '#c86c28', O: '#7c4010', t: '#d88848', T: '#a85c20', c: '#fce0b0', e: '#140c1c', n: '#140c1c', a: '#a85c20', r: '#e83030', y: '#a86c38' };
            const rows = [
                '..........ttt...', '.........ttTtt..', '..o.....ttTTtt..', '.oo....ttTttTt..', 'ooooo..tTttttt..', 'oeooo..tttTtt...',
                'ooooon.ttTtt....', '.oor...tTtt.....', '..ooo.tTtt......', '.aooccoTtt......', '.aaocccott......', '..ooccoot.......',
                '..ooccoo........', '..oooooo........', '..oo..oo........', '.OOO.OOO........'];
            const make = up => {
                const g = new PixelGrid(18, 20);
                g.stamp(rows, pal, 1, 3);
                if (up) g.stamp(['.yy.', 'yYYy', '.yy.'], { y: '#a86c38', Y: '#7c4c20' }, 0, 9);
                return g.outline(OUT).toCanvas();
            };
            return { idle: make(false), throw: make(true) };
        },
        magpie() {
            const pal = { k: '#1c1c2c', K: '#3c3c4c', w: '#fcfcfc', b: '#3c78c8', B: '#1c9898', e: '#fcfcfc', y: '#585858' };
            const rows = [
                '....kkk.........', '...kkkkk........', '..kkekkk........', 'KKkkkkkk........', '...kkkkk........', '...kwwkkkbb.....',
                '...wwwkkbBbb....', '...wwwwkbbBbbk..', '....wwwwkbbbkkk.', '.....wwwkkkkkkkk', '......ww...kkBBk', '......yy......kk',
                '.....y.y........'];
            const make = up => {
                const g = new PixelGrid(18, 20);
                g.stamp(rows, pal, 1, 6);
                if (up) g.stamp(['.y.', 'yYy', '.y.'], { y: '#fcd800', Y: '#fcfcfc' }, 0, 8);
                return g.outline(OUT).toCanvas();
            };
            return { idle: make(false), throw: make(true) };
        },
        bunnyking() {
            const make = up => {
                const g = new PixelGrid(20, 20);
                const r = QA.mulberry32(7);
                for (let a = 0; a < 140; a++) {
                    const t = r() * Math.PI * 2, d = Math.sqrt(r()) * 7.5;
                    g.set(10 + Math.cos(t) * d, 13 + Math.sin(t) * d * 0.85, r() < 0.3 ? '#787888' : '#a8a8b8');
                }
                g.ellipse(10, 13, 6.5, 5.5, '#a8a8b8');
                for (let a = 0; a < 40; a++) { const t = r() * Math.PI * 2; g.set(10 + Math.cos(t) * 8, 13 + Math.sin(t) * 6.6, '#c8c8d4'); }
                for (let a = 0; a < 25; a++) g.set(5 + r() * 10, 9 + r() * 9, '#888898');
                g.stamp(['ww.ww', 'wk.wk'], { w: '#fcfcfc', k: '#140c1c' }, 7, 11);
                g.stamp(['k.k', '.k.'], { k: '#140c1c' }, 9, 15);
                const crown = QA.HATS.crown;
                g.stamp(crown.rows, crown.pal, 5, 3);
                g.line(17, 8, 17, 17, '#a86c38'); g.ellipse(17, 7, 1.6, 1.6, '#c8c8d4');
                if (up) { g.line(17, 8, 19, 3, '#a86c38'); }
                return g.outline(OUT).toCanvas();
            };
            return { idle: make(false), throw: make(true) };
        },
        // A rubber duck in a pirate's hat, an eyepatch, afloat on bathwater
        quackers() {
            const pal = { y: '#fcd800', Y: '#d8a000', o: '#f88818', O: '#c05808', k: '#140c1c', h: '#2c2838', w: '#fcfcfc', e: '#140c1c', c: '#a8e4fc', C: '#58a8d8', g: '#fcc800' };
            const rows = [
                '....hhhhh.......', '...hhwhhhh......', '.ghhhhhhhhhg....', '...yyyyyyy......', '..ykkyyyyyy.....', 'ookkkyyyyyy.....',
                'oOOyyyeyyyy.....', '...yyyyyyy....Y.', '....yyyyyyyyyYY.', '..yyyyyyyyyyyyY.', '.yyyywyyyyyyyyY.', '.yyyyyYYyyyyyyY.',
                '.Yyyyyyyyyyyyyy.', '..YYyyyyyyyyyYY.', '...YYYYYYYYYYY..', 'c.cc.cCcc.cc.cC.'];
            const make = up => {
                const g = new PixelGrid(18, 20);
                g.stamp(rows, pal, 1, 3);
                g.set(7, 9, '#fcfcfc');
                if (up) g.stamp(['.cc.', 'cwcc', 'cccC', '.CC.'], pal, 0, 7);
                return g.outline(OUT).toCanvas();
            };
            return { idle: make(false), throw: make(true) };
        },
        // A chrome toaster with a tiny crown and a terrible temper
        toaster() {
            const pal = { c: '#c8c8d8', C: '#888898', w: '#fcfcfc', k: '#140c1c', t: '#e8c078', T: '#a86c30', y: '#fcc800', r: '#e83030', R: '#a81818' };
            const make = up => {
                const g = new PixelGrid(18, 20);
                const lift = up ? 3 : 0;
                g.stamp(['tTt', 'ttt', 'ttt'], pal, 3, 5 - lift);
                g.stamp(['tTt', 'ttt', 'ttt'], pal, 11, 5);
                g.stamp(['y.y.y', 'yyyyy'], pal, 6, 2);
                g.stamp([
                    '.ccCcccccccCccc.', 'cwwccccccccccccC', 'cwkkcccccckkcccC', 'cccwkcccckwcccrC', 'cccwkcccckwcccRC', 'ccccccccccccccrC',
                    'cccckkkkkkccccCC', 'ccckccccccckcccC', 'cccccccccccccccC', 'CCCCCCCCCCCCCCCC', '.kk..........kk.'], pal, 1, 8);
                if (up) { g.set(2, 1, '#fcfcfc'); g.set(5, 0, '#fcfcfc'); }
                return g.outline(OUT).toCanvas();
            };
            return { idle: make(false), throw: make(true) };
        },
        // A red jelly in a spiked helmet, with a curled moustache, on a plate
        wobble() {
            const pal = { r: '#d83020', R: '#901410', l: '#f88850', k: '#140c1c', K: '#3c3c4c', y: '#fcc800', w: '#fcfcfc', m: '#5c3418', p: '#e8e8f0', P: '#a8a8b8' };
            const make = up => {
                const g = new PixelGrid(18, 20);
                g.stamp([
                    '.......y........', '.......K........', '.....KKKKK......', '....KKyKKKK.....', '....rrrrrrr.....', '...rlrrrrrrr....',
                    '...rlwkrrwkr....', '..rrlrrrrrrrr...', '..mmmmrrmmmmr...', '.mrrrmmmmrrrmr..', '.rlrrrrrrrrrrR..', 'rrlrrrrrrrrrrRR.',
                    'rrrrrrrrrrrrRRR.', 'pppppppppppppppp', '.PPPPPPPPPPPPPP.'], pal, 1, 4);
                if (up) g.stamp(['.ll.', 'lrrR', 'rrRR', '.RR.'], pal, 0, 5);
                return g.outline(OUT).toCanvas();
            };
            return { idle: make(false), throw: make(true) };
        },
        // A garden gnome in a general's coat, medals and a trowel for a sword
        gnome() {
            const pal = { r: '#e83030', R: '#a81818', s: '#f8c8a0', k: '#140c1c', n: '#e87848', w: '#fcfcfc', W: '#c8c8d4', b: '#3c58c8', B: '#1c2c88', y: '#fcc800', g: '#a8a8b8', h: '#7c4c20', K: '#3c2c1c' };
            const make = up => {
                const g = new PixelGrid(18, 20);
                g.stamp([
                    '.......r........', '......rr........', '......rRr.......', '.....rrrr.......', '....rrrrRr......', '...rrrrrrrr.....',
                    '...ssssss.......', '...skssks.......', '..nnssssss......', '..nwwwwwww......', '..wwwwwwwww.....', '.bwwwwwWwwbb....',
                    '.bbwwwwwbbyb....', '.bbbwWwbbbbb....', '..bbbbbbbBB.....', '..KK....KK......'], pal, 2, 3);
                if (up) g.stamp(['gg', 'gg', '.h', '.h'], pal, 0, 9);
                else g.stamp(['h', 'h', 'g', 'g'], pal, 14, 13);
                return g.outline(OUT).toCanvas();
            };
            return { idle: make(false), throw: make(true) };
        },
        // A grumpy china teapot, blue pattern, steaming at the spout
        grumbleton() {
            const pal = { w: '#fcfcfc', W: '#c8c8d8', b: '#3c58c8', B: '#1c2c88', k: '#140c1c', y: '#fcc800', m: '#787888' };
            const make = up => {
                const g = new PixelGrid(18, 20);
                g.stamp([
                    '.......bb.......', '.....wwwwww.....', '....bbbbbbbb....', '...wwwwwwwwww...', '..wkkwwwwwkkww..', 'W.wwkwwwwkwwwwbb',
                    'wWwwwkwwkwwwwwwb', '.wWwwmmmmmwwwwwb', '.wwwwwwwwwwwwwwb', '..wbwbwbwbwbwwbb', '..wwwwwwwwwwwW..', '...WWWWWWWWWW...',
                    '....bbbbbbbb....'], pal, 1, 6);
                if (up) g.stamp(['.W.W', 'W.W.', '.W.W'], pal, 0, 3);
                else g.stamp(['.W', 'W.'], pal, 0, 4);
                return g.outline(OUT).toCanvas();
            };
            return { idle: make(false), throw: make(true) };
        },
        // A grand moth in pearls, feathery antennae, wings spread
        mothington() {
            const pal = { a: '#5c5040', m: '#d8ccb0', M: '#a89c80', f: '#f0e8d0', k: '#140c1c', p: '#fcfcfc', o: '#c88848' };
            const body = half([
                '.a......', '..a.....', '...a.ff.', '....ffff', 'mm..fkff', 'mmm.ffff', 'mMmmffff', 'mMoMpfpf',
                'mmMmmfff', '.mmmmfff', '..mmmfff', '...mm.ff', '.....f.f']);
            const make = up => {
                const g = new PixelGrid(18, 20);
                g.stamp(body, pal, 1, 6);
                if (up) { g.stamp(['m.m', '.k.'], pal, 0, 3); }
                return g.outline(OUT).toCanvas();
            };
            return { idle: make(false), throw: make(true) };
        },
        // A nutcracker soldier in a tall black hat; his jaw drops to clack
        nutcracker() {
            const pal = { k: '#140c1c', y: '#fcc800', s: '#f8c8a0', n: '#e83030', w: '#fcfcfc', J: '#e8e8f0', r: '#c81818', R: '#881010', b: '#3c58c8', g: '#a8a8b8' };
            const make = up => {
                const g = new PixelGrid(18, 20);
                g.stamp([
                    '....kkkkkk......', '....kkkkkk......', '....kkykkk......', '....yyyyyy......', '....ssssss......', '....skssks......',
                    '...wssnnssw.....', '...wwssssww.....', up ? '...wwkkkkww.....' : '...wwJJJJww.....', up ? '...wwJJJJww.....' : '....wJJJJw......', '...rrrrrrrr.....', '..rrryyyrrrr....',
                    '..srryyyrrs.....', '...rrrrrrr......', '...bb..bb.......', '...kk..kk.......'], pal, 2, 3);
                g.line(14, 9, 14, 17, '#a8a8b8'); g.set(14, 18, '#fcc800');
                return g.outline(OUT).toCanvas();
            };
            return { idle: make(false), throw: make(true) };
        },
        // A snowman in a top hat and scarf, carrot nose, twig arms
        slush() {
            const pal = { k: '#2c2838', r: '#e83030', w: '#fcfcfc', W: '#a8c8e8', o: '#f88818', b: '#7c4c20' };
            const make = up => {
                const g = new PixelGrid(18, 20);
                g.stamp([
                    '.....kkkk.......', '.....kkkk.......', '.....rrrr.......', '....kkkkkk......', '.....wwww.......', '....wkwwkw......',
                    '.oooowwwww......', '....wkwkwW......', '.....wwwW.......', '....rrrrrr......', up ? '...wwwwrrww..b..' : 'b..wwwwrrww..b..', up ? '.bwwwwwrwwwwb...' : '.bwwwwwrwwwwb...',
                    '..wwwkwwwwwww...', '..wwwwwwwwwwW...', '..wwwkwwwwwWW...', '...wwwwwwwWW....'], pal, 2, 3);
                if (up) g.stamp(['.ww.', 'wwwW', '.WW.'], pal, 0, 9);
                return g.outline(OUT).toCanvas();
            };
            return { idle: make(false), throw: make(true) };
        },
        // A jack-o'-lantern in a jester's cap, bells on, diamonds below
        jester() {
            const pal = { o: '#f88818', O: '#c05808', k: '#140c1c', y: '#fce040', g: '#38a838', G: '#187818', p: '#7838a8', P: '#48186c', b: '#fcd800' };
            const make = up => {
                const g = new PixelGrid(18, 20);
                g.stamp([
                    'b.............b.', '.pp..........gg.', '..ppP......Ggg..', '...pppPgGggg....', '....oooGoooo....', '...oooooooooo...',
                    '..ooykoooykooo..', '..oooooOooooOo..', '..okykykykykoO..', '...oooooooooo...', '....pgpgpgpg....', '...gpgpgpgpgp...',
                    '...pgpgpgpgpg...', '....gpgpgpgp....', '....kk...kk.....', '...kkk...kkk....'], pal, 1, 3);
                if (up) g.stamp(['.w.', 'yyy', 'ooo'], { w: '#fcfcfc', y: '#fcd800', o: '#f88818' }, 0, 9);
                return g.outline(OUT).toCanvas();
            };
            return { idle: make(false), throw: make(true) };
        },
    };

    // ---- Hazards, treats, power-ups ---------------------------------------------------
    // Each a list of frames (rows, palette); outlined when baked.
    const SPRITES = {
        can: [{ pal: { c: '#c8c8d8', C: '#888898', r: '#e83030', y: '#fcd800' }, rows: ['.cccc.', 'cCcccc', 'rrrrrr', 'ryryrr', 'rrrrrr', 'cccccC', '.cccc.'] },
            { pal: { c: '#c8c8d8', C: '#888898', r: '#e83030', y: '#fcd800' }, rows: ['.crrc.', 'ccrrcc', 'cCyrcc', 'ccrrcc', 'ccrrcc', 'ccrrCc', '.crrc.'] }],
        dust: [{ pal: { g: '#a8a8b8', G: '#787888', w: '#fcfcfc', k: '#140c1c' }, rows: ['.g.gg.', 'gggggg', 'gwkgwk', 'gggggG', 'Gggggg', '.G.gG.'] },
            { pal: { g: '#a8a8b8', G: '#787888', w: '#fcfcfc', k: '#140c1c' }, rows: ['..g.g.', 'gggggG', 'gwkgwk', 'Gggggg', 'ggggGg', 'g.G.g.'] }],
        bigdust: [{ pal: { g: '#a8a8b8', G: '#787888', w: '#fcfcfc', k: '#140c1c', y: '#fcc800' }, rows: ['..y.y.y.', '.gyyyyyg', 'gggggggg', 'ggwkggwk', 'gggggggG', 'GggkkggG', 'gggggggg', '.G.gG.g.'] },
            { pal: { g: '#a8a8b8', G: '#787888', w: '#fcfcfc', k: '#140c1c', y: '#fcc800' }, rows: ['..y.y.y.', 'GgyyyyyG', 'gggggggg', 'ggwkggwk', 'Gggggggg', 'gggkkggg', 'gggggggG', 'g.G.g.G.'] }],
        cheese: [{ pal: { y: '#fcd848', Y: '#d8a020', h: '#c88818' }, rows: ['..yyyyy..', '.yyyyhyy.', 'yyhyyyyyy', 'yyyyy.yYY', 'yyyy...YY', 'yyhyy.yyY', 'yyyyyyyhY', '.yyhyyyY.', '..YYYYY..'] },
            { pal: { y: '#fcd848', Y: '#d8a020', h: '#c88818' }, rows: ['..yyyyy..', '.yyyyyyy.', 'yyyyy.yhy', 'yhyy...yy', 'yyyy.yyyY', 'yyyyyyhyY', 'yyhyyyyyY', '.yyyyyhY.', '..YYYYY..'] }],
        crumbs: [{ pal: { c: '#d8a868', C: '#a87038' }, rows: ['c.C', '.c.', 'C.c'] }],
        sockball: [{ pal: { r: '#e83030', w: '#fcfcfc', R: '#a81818' }, rows: ['.rrrr.', 'wwwwww', 'rrrrrr', 'wwwwww', 'rrrrRR', '.RRRR.'] },
            { pal: { r: '#e83030', w: '#fcfcfc', R: '#a81818' }, rows: ['.rwrw.', 'rwrwrw', 'rwrwrw', 'rwrwrw', 'rwrwRw', '.RwRw.'] }],
        stinksock: [{ pal: { s: '#c8c8b0', S: '#989880', g: '#78c838' }, rows: ['g.g.....', '.g.g....', 'ssss....', 'ssss....', 'SSSS....', 'sssssss.', 'sssssssS', '.SSSSSS.'] }],
        acorn: [{ pal: { b: '#7c4c20', c: '#c88848', C: '#a86c30' }, rows: ['..b..', 'bbbbb', 'ccccc', 'cCccC', '.cCc.', '..c..'] }],
        shells: [{ pal: { c: '#a86c38', C: '#7c4c20' }, rows: ['c..C.c', '.Cc..C', 'c.C.c.'] }],
        peel: [{ pal: { y: '#fce048', Y: '#d8b018', b: '#5c3c10' }, rows: ['...b...', '..yyy..', '.yYyYy.', 'yY.y.Yy', 'Y..Y..Y'] }],
        lid: [{ pal: { c: '#a8a8b8', C: '#686878', h: '#484858' }, rows: ['...hhh...', '.ccccccc.', 'cccccccCC', '.CCCCCCC.'] },
            { pal: { c: '#a8a8b8', C: '#686878', h: '#484858' }, rows: ['....h....', '..cccc...', '.ccccccC.', '..CCCC...'] }],
        bauble: [{ pal: { y: '#fcc800', r: '#e83030', R: '#a81818', w: '#fcfcfc' }, rows: ['..yy..', '.rrrr.', 'rwrrrr', 'rwrrrR', 'rrrrRR', '.RRRR.'] }],
        cap: [{ pal: { y: '#fcd800', Y: '#c8a000' }, rows: ['.yyy.', 'yYyYy', 'yyyyy', '.YYY.'] }],
        pea: [{ pal: { g: '#58d838', G: '#289818' }, rows: ['gg', 'gG'] }],
        book: [{ pal: { b: '#3c78d8', B: '#1c3c88', w: '#fcfcfc', y: '#fcc800' }, rows: ['bbbbbbbbw', 'byyyyyybw', 'bbbbbbbbw', 'BBBBBBBBw', 'BBBBBBBB.'] }],
        sock: [{ pal: { b: '#3c78f8', w: '#fcfcfc', B: '#1c3ca8' }, rows: ['wwww..', 'bbbb..', 'wwww..', 'bbbbbb', 'wwwwwB', '.BBBB.'] }],
        bubble: [{ pal: { w: '#e8f8fc', c: '#a8e4fc' }, rows: ['.ccc.', 'cw..c', 'c...c', 'c...c', '.ccc.'] }],
        windup: [{ pal: { g: '#a8a8b8', G: '#686878', k: '#140c1c', y: '#fcc800' }, rows: ['y.......', 'yy..gg..', '.gggggg.', 'ggggggkg', 'GGGGGGgg', '.k...k..'] }],
        train: [{ pal: { r: '#e83030', R: '#a81818', k: '#2c2838', y: '#fcc800', w: '#a8e4fc' }, rows: ['.kk.........', '.kk..rrrrr..', 'rrrrrrwwwrr.', 'rrrrrrwwwrr.', 'RRRRRRRRRRRy', '.kk.kk..kk..'] }],
        bee: [{ pal: { y: '#fcd800', k: '#140c1c', w: '#e8f8fc' }, rows: ['.ww..', 'ykyky', 'ykyky', '.....'] }, { pal: { y: '#fcd800', k: '#140c1c', w: '#e8f8fc' }, rows: ['.....', 'ykyky', 'ykyky', '.ww..'] }],
        moth: [{ pal: { m: '#d8ccb0', M: '#a89c80', k: '#3c3830' }, rows: ['mm.mm', 'MmkmM', '.mkm.'] }, { pal: { m: '#d8ccb0', M: '#a89c80', k: '#3c3830' }, rows: ['.....', 'mmkmm', 'MMkMM'] }],
        ornament: [{ pal: { y: '#d8d8e8', b: '#3c78f8', B: '#1c3ca8', w: '#fcfcfc' }, rows: ['..yy..', '.bbbb.', 'bwbbbb', 'bwbbbB', 'bbbbBB', '.BBBB.'] }],
        tennis: [{ pal: { y: '#d8f040', w: '#fcfcfc', Y: '#a8c020' }, rows: ['.yyy.', 'ywyyy', 'yywyY', '.yYY.'] }],
        yarn: [{ pal: { r: '#e83030', R: '#a81818', w: '#f87858' }, rows: ['.rrr.', 'rwRrr', 'rRwRr', 'rrRwR', '.RRR.'] }, { pal: { r: '#e83030', R: '#a81818', w: '#f87858' }, rows: ['.rrr.', 'rrRwr', 'rRwRr', 'RwRrr', '.RRR.'] }],
        henchvac: [{ pal: { r: '#e83030', R: '#a81818', g: '#a8a8b8', k: '#2c2838', y: '#fcc800' }, rows: ['....kk....', '...rrrr...', 'gggrrrrRRy', 'gkkkkkkkk.', '.k....k...'] }],
        swoop: [{ pal: { k: '#1c1c2c', w: '#fcfcfc', b: '#3c78c8', y: '#585858' }, rows: ['bb.........bb', '.bbk.....kbb.', '..bkkkkkkkb..', '...kwwwkkkk..', 'yykkk..kkkkkk', '...........kk'] },
            { pal: { k: '#1c1c2c', w: '#fcfcfc', b: '#3c78c8', y: '#585858' }, rows: ['.............', '...kkkkkkk...', 'yykkwwwkkkkkk', '.bbkkkk..bbkk', 'bb.........bb'] }],
        // The newer villains' hazards
        cannonbubble: [{ pal: { c: '#a8e4fc', C: '#58a8d8', w: '#fcfcfc' }, rows: ['.cccc.', 'cwwccc', 'cwcccc', 'ccccCC', 'cccCCC', '.CCCC.'] },
            { pal: { c: '#a8e4fc', C: '#58a8d8', w: '#fcfcfc' }, rows: ['.cccc.', 'cccwwc', 'ccccwc', 'CCcccc', 'CCCccc', '.CCCC.'] }],
        soap: [{ pal: { s: '#a8f0c8', S: '#58c898', w: '#e8fcf0' }, rows: ['.wsss.', 'wssSss', 'sssssS', '.SSSS.'] }],
        toast: [{ pal: { t: '#a86c30', b: '#e8c078', T: '#7c4c20' }, rows: ['.tttt.', 'tbbbbt', 'tbbbbt', 'tbbbbT', '.TTTT.'] },
            { pal: { t: '#a86c30', b: '#e8c078', T: '#7c4c20' }, rows: ['.ttttt', 'tbbbbT', 'tbbbbT', '.TTTTT'] }],
        jam: [{ pal: { r: '#c81830', R: '#f86848', k: '#7c0c18' }, rows: ['..rr...', '.rRrrr.', 'rrrrrkr', '.rrkrr.'] }],
        jelly: [{ pal: { g: '#58d858', l: '#b8fcb8', G: '#289828' }, rows: ['.gggg.', 'glgggg', 'glgggG', 'ggggGG', '.GGGG.'] },
            { pal: { g: '#58d858', l: '#b8fcb8', G: '#289828' }, rows: ['.gggg..', 'glggggg', 'ggggGGG', '.GGGGG.'] }],
        pot: [{ pal: { o: '#d86838', O: '#a84818', g: '#38b838', G: '#187818' }, rows: ['.g.gg.', '..gG..', 'oooooo', '.oooO.', '.ooOO.', '..OO..'] },
            { pal: { o: '#d86838', O: '#a84818', g: '#38b838', G: '#187818' }, rows: ['.o....', 'ooo..g', 'oooOGg', 'ooOO.g', '.OO...'] }],
        droplet: [{ pal: { c: '#58b8fc', w: '#e8f8fc' }, rows: ['.c.', 'ccc', 'cwc', '.c.'] }],
        steam: [{ pal: { w: '#e8e8f0', W: '#b8b8c8' }, rows: ['.ww.w', 'wwwww', 'wWwwW', '.WW..'] }, { pal: { w: '#e8e8f0', W: '#b8b8c8' }, rows: ['w.ww.', 'wwwww', 'WwwWw', '..WW.'] }],
        sugar: [{ pal: { w: '#fcfcfc', W: '#c8c8d8' }, rows: ['www', 'wwW', 'wWW'] }],
        loopmoth: [{ pal: { m: '#d8ccb0', M: '#a89c80', k: '#3c3830', a: '#5c5040' }, rows: ['a.....a', '.a...a.', 'mm.k.mm', 'mMmkmMm', '.mmkmm.', '..m.m..'] },
            { pal: { m: '#d8ccb0', M: '#a89c80', k: '#3c3830', a: '#5c5040' }, rows: ['.a...a.', '..a.a..', '...k...', 'mmmkmmm', 'MMmkmMM', '..m.m..'] }],
        dustcloud: [{ pal: { g: '#c8c8d4', G: '#888898' }, rows: ['.gg.g.', 'gggggg', 'gGggGg', '.GGgG.'] }],
        walnut: [{ pal: { b: '#c89858', B: '#8c6430' }, rows: ['.bbbb.', 'bBbBbb', 'bbBbBb', 'bBbbBb', '.bbbb.'] },
            { pal: { b: '#c89858', B: '#8c6430' }, rows: ['.bbbb.', 'bbBbBb', 'bBbBbb', 'bbBbbB', '.bbbb.'] }],
        snowball: [{ pal: { w: '#fcfcfc', W: '#a8c8e8' }, rows: ['.www.', 'wwwwW', 'wwwWW', '.WWW.'] }, { pal: { w: '#fcfcfc', W: '#a8c8e8' }, rows: ['.wwW.', 'wwwWW', 'wwwwW', '.wWW.'] }],
        candycorn: [{ pal: { w: '#fcfcfc', o: '#f88818', y: '#fcd800' }, rows: ['..w..', '.www.', '.ooo.', 'ooooo', 'yyyyy'] }],
        // Treats (the villain's haul)
        fishcracker: [{ pal: { o: '#f89838', O: '#c86818', k: '#140c1c' }, rows: ['..ooo..o', '.ooooooo', 'okooooo.', '.ooooOOo', '..OOO..O'] }],
        tuna: [{ pal: { c: '#c8c8d8', C: '#888898', b: '#3c78d8', y: '#fcd800' }, rows: ['.cccccc.', 'Cccccccc', 'bbbbbbbb', 'bbyyybbb', 'bybbbybb', 'CCCCCCCC'] }],
        tube: [{ pal: { w: '#fcfcfc', W: '#c8c8d8', r: '#e83030', y: '#fcd800' }, rows: ['.rr.....', 'rrrwwww.', 'rrrwyyww', 'rrrwwwwW', '.rr.WWW.'] }],
        salmon: [{ pal: { s: '#f88858', S: '#c85828', w: '#fce0c8' }, rows: ['.ss.ss..', 'swsSsws.', 'sSsssSs.', '.SS.SS..'] }],
        catnipmouse: [{ pal: { g: '#a8a8b8', G: '#686878', l: '#58d838', k: '#140c1c' }, rows: ['l.l.....', '.l..gg.g', '..ggggGg', '.gkgggG.', 'gggggG..', '..G...GG'] }],
        carrot: [{ pal: { o: '#f88818', O: '#c05808', g: '#38b838' }, rows: ['....gg', '...gg.', '..ooo.', '.ooO..', 'ooO...', 'O.....'] }],
        lettuce: [{ pal: { g: '#58d838', G: '#289818', l: '#a8f070' }, rows: ['.glg..', 'gllgg.', 'glgGlg', 'gGlgGg', '.GGGG.'] }],
        battery: [{ pal: { c: '#fcd800', C: '#c8a000', k: '#2c2838', r: '#e83030' }, rows: ['..k..', '.kkk.', '.ccc.', '.cCc.', '.kkk.', '.rkr.', '.kkk.'] }],
        nut: [{ pal: { c: '#c8c8d8', C: '#888898', k: '#2c2838' }, rows: ['.cccc.', 'cckkcc', 'ck..kC', 'cckkCC', '.CCCC.'] }],
        hay: [{ pal: { y: '#e8c048', Y: '#b88c20', r: '#a85c28' }, rows: ['yYyYyY', 'yyyyyy', 'rrrrrr', 'yYyyYy', 'YYYYYY'] }],
        clover: [{ pal: { g: '#38b838', G: '#187818', l: '#78e858' }, rows: ['.gg.gg', 'glggl.', '.ggGg.', 'gglggg', '..G...', '..G...'] }],
        biscuit: [{ pal: { b: '#d8a058', B: '#a87038' }, rows: ['bb..bb', 'bbbbbb', '.bBBb.', 'bbbbbb', 'BB..BB'] }],
        sausage: [{ pal: { s: '#c85838', S: '#8c3418', w: '#f8a888' }, rows: ['.ssss.', 'swwsss', 'ssssSS', '.SSSS.'] }],
        peas: [{ pal: { g: '#58d838', G: '#289818', p: '#a8e070' }, rows: ['.pppp..', 'pgpgpg.', 'pGpGpGp', '.ppppp.'] }],
        fly: [{ pal: { k: '#2c2838', w: '#e8f8fc' }, rows: ['w.w', '.k.', 'kkk'] }],
        honey: [{ pal: { y: '#fcc800', Y: '#c88800', b: '#a86c38', w: '#fce8a8' }, rows: ['.bbbb.', '.yyyy.', 'ywwyyy', 'yyyyyY', 'yyyyYY', '.YYYY.'] }],
        berries: [{ pal: { b: '#3c3cb8', B: '#1c1c78', g: '#38b838', w: '#a8a8fc' }, rows: ['..g...', '.bb.bb', 'bwbbwb', 'bbBbbB', '.BB.BB'] }],
        cookie: [{ pal: { c: '#d8a058', C: '#a87038', k: '#5c3418' }, rows: ['.cccc.', 'ckccck', 'cccckc', 'ckcccC', '.CCCC.'] }],
        cupcake: [{ pal: { w: '#fcfcfc', r: '#e83030', y: '#e8b878', Y: '#a87038' }, rows: ['..r...', '.www..', 'wwwww.', 'yyyyy.', '.YyY..'] }],
        laser: [{ pal: { k: '#3c3c4c', g: '#a8a8b8', r: '#f83838', R: '#fcb8a8' }, rows: ['.....rR', '....kr.', '...kk..', '..gk...', '.kk....', 'kg.....'] }],
        catnip: [{ pal: { g: '#38b838', G: '#187818', l: '#78e858', b: '#c89858', B: '#8c6430' }, rows: ['.l.lg.', '..glG.', '.bbbb.', 'bbBbbb', 'bbbbbB', '.BBBB.'] }],
        sack: [{ pal: { b: '#c89858', B: '#8c6430', r: '#a85c28', o: '#f89838' }, rows: ['....rr....', '...bbbb...', '..bbbbbb..', '.bbbbbbbb.', 'bbbboobbbb', 'bbbooooboB', 'bbbboobbBB', 'bbbbbbbbBB', '.bbbbbbBB.', '..BBBBBB..'] }],
    };

    // ---- The bank: everything baked once per palette ---------------------------------
    class Bank {
        constructor(palette) {
            this.map = mapper(palette);
            this.cache = new Map();
            this.palette = palette;
        }
        get(key, make) {
            let v = this.cache.get(key);
            if (!v) { v = make(); this.cache.set(key, v); }
            return v;
        }
        fix(cv) { return recolorCanvas(cv, this.map); }
        css(c) { return recolorCss(c, this.map); }

        hero(key, variant, hat) {
            return this.get(`hero:${key}:${variant}:${hat}`, () => {
                const def = QA.HEROES[key];
                const v = def.variants[Math.max(0, Math.min(def.variants.length - 1, variant))];
                const f = (view, frame) => this.fix(composeFigure(def, v.pal, hat, view, frame));
                const r0 = f('side', 0), r1 = f('side', 1), up = f('up', 0), down = f('down', 0);
                const set = { right: [r0, r1], left: [QA.flipCanvas(r0), QA.flipCanvas(r1)], up: [up, QA.flipCanvas(up)], down: [down, QA.flipCanvas(down)] };
                set.flash = QA.silhouette(down, '#fcfcfc');
                return set;
            });
        }
        friend(key) {
            return this.get('friend:' + key, () => {
                const d = QA.COMPANIONS[key] || QA.COMPANIONS.kittenOrange;
                const frames = d.frames.map(fr => this.fix(new PixelGrid(10, 10).stamp(fr, d.pal, 1, 1).outline(OUT).toCanvas()));
                return { frames, flipped: frames.map(QA.flipCanvas), fly: !!d.fly };
            });
        }
        villain(key) {
            return this.get('villain:' + key, () => {
                const v = VILLAIN_ART[key]();
                const out = { idle: this.fix(v.idle), throw: this.fix(v.throw) };
                out.idleL = QA.flipCanvas(out.idle); out.throwL = QA.flipCanvas(out.throw);
                return out;
            });
        }
        sprite(name, frame = 0) {
            return this.get(`sprite:${name}:${frame}`, () => {
                if (name.startsWith('icon:')) {
                    const d = QA.ICONS[name.slice(5)] || QA.ICONS.heart;
                    return this.fix(new PixelGrid(10, 10).stamp(d.rows, d.pal, 1, 1).outline(OUT).toCanvas());
                }
                const list = SPRITES[name] || SPRITES.can;
                const d = list[frame % list.length];
                return this.fix(grid(d.rows, d.pal).outline(OUT).toCanvas());
            });
        }
        frames(name) { return (SPRITES[name] || [0]).length; }
        // Quest's 3×5 bitmap font, one atlas per colour
        font(color) {
            return this.get('font:' + color, () => {
                const chars = Object.keys(QA.FONT);
                const cv = canvas(chars.length * 4, 5);
                const g = cv.getContext('2d');
                g.fillStyle = this.css(color);
                const index = {};
                chars.forEach((ch, i) => {
                    index[ch] = i;
                    const bits = QA.FONT[ch];
                    for (let p = 0; p < 15; p++) if (bits[p] === '#') g.fillRect(i * 4 + (p % 3), (p / 3) | 0, 1, 1);
                });
                cv.index = index;
                return cv;
            });
        }
    }
    function text(bank, ctx, str, x, y, color = '#fcfcfc', opts = {}) {
        str = String(str).toUpperCase();
        const w = str.length * 4 - 1;
        if (opts.align === 'center') x = Math.round(x - w / 2);
        else if (opts.align === 'right') x = Math.round(x - w);
        x = Math.round(x); y = Math.round(y);
        const draw = (c, dx, dy) => {
            const atlas = bank.font(c);
            for (let i = 0; i < str.length; i++) {
                const gi = atlas.index[str[i]];
                if (gi !== undefined) ctx.drawImage(atlas, gi * 4, 0, 3, 5, x + dx + i * 4, y + dy, 3, 5);
            }
        };
        if (opts.shadow !== false) draw(OUT, 1, 1);
        draw(color, 0, 0);
        return w;
    }

    // ---- Rooms -----------------------------------------------------------------------
    // Each room: a wall, things standing in front of it, how its shelves
    // and climbables look. Painted with whole-pixel rectangles.
    const ROOM_LOOK = {
        kitchen: { wall: '#f8e0a0', wall2: '#f0d088', tile: '#fcf4e0', grout: '#d8c8a8', floor: ['#fcfcfc', '#2c2838'], plat: ['#c87838', '#8c4c18', '#e8a868'], light: '#fce8b8' },
        pantry: { wall: '#9c6c3c', wall2: '#8c5c30', floor: ['#7c4c20', '#5c3418'], plat: ['#d8a868', '#a87038', '#f0c890'], light: '#c89058' },
        laundry: { wall: '#a8d8f0', wall2: '#90c4e0', tile: '#c8e8fc', grout: '#80b0d0', floor: ['#e8e8f0', '#a8a8c0'], plat: ['#fcfcfc', '#88a8c8', '#fcfcfc'], light: '#d8f0fc' },
        bathroom: { wall: '#58c0b8', wall2: '#48a8a0', tile: '#78d8d0', grout: '#d8f8f4', floor: ['#fcfcfc', '#58c0b8'], plat: ['#e8f8fc', '#88b8c0', '#fcfcfc'], light: '#a8e8e4' },
        library: { wall: '#6c3c1c', wall2: '#5c3014', floor: ['#8c2c2c', '#6c1c1c'], plat: ['#c87838', '#7c4010', '#e8a058'], light: '#a86030' },
        livingroom: { wall: '#6c9c58', wall2: '#5c8c48', floor: ['#a86c38', '#7c4c20'], plat: ['#7c4c20', '#4c2c10', '#a87040'], light: '#88b870' },
        toybox: { wall: '#3c78d8', wall2: '#3468c0', floor: ['#fcd800', '#e8a000'], plat: ['#e83030', '#a81818', '#f87858'], light: '#68a0f0' },
        trainset: { wall: '#88c8f8', wall2: '#58a838', floor: ['#58a838', '#388818'], plat: ['#a87040', '#6c4418', '#c89058'], light: '#b8e0fc' },
        greenhouse: { wall: '#c8ecf8', wall2: '#a8dcf0', floor: ['#a87048', '#7c4c28'], plat: ['#a87048', '#6c4428', '#c89068'], light: '#e8f8fc' },
        attic: { wall: '#5c4430', wall2: '#4c3624', floor: ['#7c5c3c', '#5c4028'], plat: ['#a87c50', '#6c4c2c', '#c89c6c'], light: '#7c6040' },
        tree: { wall: '#28304c', wall2: '#202840', floor: ['#7c4c20', '#5c3418'], plat: ['#fcc800', '#c88800', '#fce878'], light: '#38406c' },
    };
    const BOOK_COLOURS = ['#e83030', '#3c78d8', '#38a838', '#fcc800', '#a858d8', '#f88818', '#2c7c7c', '#c8c8d8', '#8c4c18'];

    // Paint a stage: returns { bg, deco } where deco lists things the frame
    // animates (window snow, twinkling lights, fire, tap drips).
    function paintStage(bank, L, season, viewH) {
        const W = L.W, H = viewH || L.H;
        const cv = canvas(W, H), g = cv.getContext('2d');
        const look = ROOM_LOOK[L.room] || ROOM_LOOK.kitchen;
        const r = QA.mulberry32(L.seed ^ 0xabcdef);
        const fill = (c, x, y, w, h) => { g.fillStyle = c; g.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h)); };
        const deco = { windows: [], lights: [], fires: [], drips: [], twinkles: [], season };
        wall(g, fill, L, look, r, W, H);
        // A window or two, showing the season
        const nWin = W > 300 ? 2 : 1;
        for (let i = 0; i < nWin; i++) {
            // In the gap between two floors
            const f = Math.max(1, L.F - 2 - i);
            const wh = Math.max(16, Math.round(L.S - 14)), ww = L.room === 'attic' ? wh : Math.round(wh * 0.85);
            let wx = Math.round(W * (nWin === 1 ? 0.5 : i ? 0.75 : 0.25) - ww / 2 + (r() - 0.5) * 30);
            if (L.room === 'tree') wx = Math.round(i ? W - ww - 14 : 12);
            const wy = Math.round(L.ys[f] + 6);
            if (L.room === 'tree' && Math.abs(wx + ww / 2 - W / 2) < (L.treeCone ? L.treeCone.half : 80)) continue;
            windowAt(g, fill, wx, wy, ww, wh, season, L.room, r, deco);
        }
        backProps(g, fill, L, look, r, season, deco);
        // The floor below the ground line, all the way to the bottom of the screen
        floor(g, fill, L, look, W, H);
        for (const c of L.climbs) climbable(g, fill, L, c, r);
        for (const s of L.segs) if (!s.ground) platform(g, fill, L, s, look, r);
        if (L.room !== 'tree') for (const T of L.towers) towerFrame(fill, L, T, look);
        for (const p of L.puddles) {
            const s = L.segs[p.seg], y = TowerLogic.segY(s, p.x);
            fill('#a8e4fc', p.x - p.w / 2, y - 1, p.w, 1); fill('#fcfcfc', p.x - p.w / 2 + 2, y - 1, 2, 1);
        }
        for (const p of L.props) prop(g, fill, p, deco);
        dressing(g, fill, L, season, r, deco);
        bank.fix(cv);
        return { bg: cv, deco };
    }

    function wall(g, fill, L, look, r, W, H) {
        fill(look.wall, 0, 0, W, H);
        switch (L.room) {
            case 'kitchen': case 'laundry': case 'bathroom': {
                // Tiles to halfway, painted wall above
                const top = L.room === 'bathroom' ? 0 : Math.round(H * 0.45);
                fill(look.tile, 0, top, W, H - top);
                for (let y = top; y < H; y += 8) fill(look.grout, 0, y, W, 1);
                for (let y = top; y < H; y += 8) for (let x = ((y - top) / 8) % 2 ? 4 : 0; x < W; x += 8) fill(look.grout, x, y, 1, 8);
                if (top) { fill(look.wall2, 0, top - 3, W, 3); fill('#fcfcfc', 0, top - 3, W, 1); }
                if (L.room === 'kitchen') for (let y = 6; y < top - 8; y += 14) for (let x = (y / 14 % 2) * 10; x < W; x += 20) fill(look.wall2, x, y, 2, 2);
                break;
            }
            case 'pantry': case 'attic': {
                for (let x = 0; x < W; x += 9) { fill(look.wall2, x, 0, 1, H); for (let y = Math.floor(r() * 40); y < H; y += 30 + Math.floor(r() * 30)) fill(shade(look.wall, -0.2), x + 3 + Math.floor(r() * 4), y, 1, 1); }
                if (L.room === 'attic') {
                    // Rafters meeting at a peak
                    const peak = W / 2;
                    for (let i = -1; i <= 1; i += 2) for (let k = 0; k < 4; k++) {
                        const y0 = k * 24;
                        for (let x = 0; x < W / 2; x++) fill(shade(look.wall, -0.35), peak + i * x, y0 + x * 0.55, 1, 4);
                    }
                }
                break;
            }
            case 'library': {
                // Shelves of books behind everything
                for (let y = 4; y < H; y += 22) {
                    let x = 0;
                    while (x < W) {
                        const w = 2 + Math.floor(r() * 3), h = 12 + Math.floor(r() * 7);
                        fill(mix(BOOK_COLOURS[Math.floor(r() * BOOK_COLOURS.length)], look.wall, 0.62), x, y + 18 - h, w, h);
                        if (r() < 0.3) fill(mix('#fcc800', look.wall, 0.6), x, y + 18 - h + 3, w, 1);
                        x += w + (r() < 0.08 ? 4 : 0);
                    }
                    fill(look.wall2, 0, y + 18, W, 4);
                }
                break;
            }
            case 'livingroom': {
                for (let x = 0; x < W; x += 12) fill(look.wall2, x, 0, 5, H);
                for (let x = 2; x < W; x += 12) for (let y = 6; y < H; y += 16) fill(shade(look.wall, 0.15), x, y, 1, 1);
                break;
            }
            case 'toybox': {
                for (let y = 6; y < H; y += 18) for (let x = (y / 18 % 2) * 11; x < W; x += 22) {
                    fill(look.wall2, x + 2, y, 2, 6); fill(look.wall2, x, y + 2, 6, 2); fill(shade(look.wall, 0.3), x + 2, y + 2, 2, 2);
                }
                break;
            }
            case 'trainset': {
                // A painted backdrop: sky, clouds, hills
                for (let y = 0; y < H * 0.55; y += 4) fill(mix('#68b0f0', '#c8e8fc', y / (H * 0.55)), 0, y, W, 4);
                for (let i = 0; i < 6; i++) { const cx = r() * W, cy = 10 + r() * H * 0.25; for (let k = 0; k < 4; k++) fill('#fcfcfc', cx + k * 5 - 8, cy - (k % 2) * 3, 10, 4); }
                for (let x = 0; x < W; x++) {
                    const h1 = H * 0.5 + Math.sin(x / 37) * 14 + Math.sin(x / 13) * 4;
                    fill('#78c858', x, h1, 1, H - h1);
                    const h2 = H * 0.62 + Math.sin(x / 23 + 2) * 10;
                    fill('#58a838', x, h2, 1, H - h2);
                }
                for (let i = 0; i < W / 14; i++) { const x = r() * W, y = H * 0.6 + r() * H * 0.3; fill('#287818', x, y - 6, 4, 6); fill('#185810', x + 1, y - 9, 2, 3); fill('#6c4418', x + 1, y, 2, 2); }
                break;
            }
            case 'greenhouse': {
                for (let y = 0; y < H; y += 4) fill(mix('#b8e4fc', '#e8f8fc', y / H), 0, y, W, 4);
                for (let x = 0; x < W; x += 24) fill('#fcfcfc', x, 0, 2, H);
                for (let y = 0; y < H; y += 32) fill('#fcfcfc', 0, y, W, 2);
                for (let i = 0; i < W / 10; i++) { const x = r() * W, y = r() * H; fill('#e8f8fc', x, y, 3, 1); }
                break;
            }
            case 'tree': {
                for (let x = 0; x < W; x += 10) fill(look.wall2, x, 0, 4, H);
                for (let x = 5; x < W; x += 20) for (let y = 8; y < H; y += 20) { fill('#3c4870', x, y, 1, 3); fill('#3c4870', x - 1, y + 1, 3, 1); }
                break;
            }
        }
    }

    function windowAt(g, fill, x, y, w, h, season, room, r, deco) {
        const night = season === 'halloween' || season === 'christmas' || room === 'attic';
        const sky = { halloween: ['#2c1c4c', '#5c2c6c'], christmas: ['#1c2c5c', '#3c5c9c'], winter: ['#a8c8e8', '#e8f0fc'], autumn: ['#f8b868', '#fce0a8'], spring: ['#88c8f8', '#d8f0fc'], summer: ['#3cbcfc', '#a8e4fc'], hearts: ['#a8c8e8', '#e8f0fc'] }[season] || ['#88c8f8', '#d8f0fc'];
        const top = night && room === 'attic' && season !== 'christmas' && season !== 'halloween' ? ['#1c2c5c', '#3c5c9c'] : sky;
        for (let i = 0; i < h; i += 2) fill(mix(top[0], top[1], i / h), x, y + i, w, 2);
        // What's outside
        if (season === 'halloween' || season === 'christmas' || (night && room === 'attic')) {
            const mx = x + w - 9, my = y + 6;
            for (let dy = -3; dy <= 3; dy++) for (let dx = -3; dx <= 3; dx++) if (dx * dx + dy * dy <= 10 && (dx - 1.6) ** 2 + (dy + 0.8) ** 2 > 6) fill('#fcf4c8', mx + dx, my + dy, 1, 1);
            for (let i = 0; i < 4; i++) fill('#fcfcfc', x + 3 + (i * 7) % (w - 6), y + 3 + (i * 5) % 9, 1, 1);
        }
        if (season === 'summer' || season === 'spring') { fill('#fce848', x + 4, y + 4, 6, 6); }
        const hill = { winter: '#fcfcfc', christmas: '#e8f0fc', hearts: '#fcfcfc', autumn: '#c87838', halloween: '#1c1028', spring: '#58c838', summer: '#38a838' }[season] || '#58c838';
        for (let i = 0; i < w; i++) fill(hill, x + i, y + h - 7 + Math.round(Math.sin(i / 5) * 1.5), 1, 8);
        if (season === 'autumn' || season === 'spring' || season === 'summer') for (let i = 0; i < 3; i++) { const tx = x + 4 + r() * (w - 8); fill(season === 'autumn' ? '#e85818' : '#287818', tx - 2, y + h - 14, 5, 6); fill('#5c3418', tx, y + h - 8, 1, 2); }
        // The frame and its cross
        fill('#fcfcfc', x - 2, y - 2, w + 4, 2); fill('#fcfcfc', x - 2, y + h, w + 4, 3); fill('#fcfcfc', x - 2, y, 2, h); fill('#fcfcfc', x + w, y, 2, h);
        fill('#fcfcfc', x + w / 2 - 1, y, 2, h); fill('#fcfcfc', x, y + h / 2 - 1, w, 2);
        fill('#d8d8e4', x - 2, y + h + 2, w + 4, 1);
        if (season === 'christmas' || season === 'winter' || season === 'hearts') { fill('#fcfcfc', x, y + h - 2, w, 2); for (let i = 0; i < w; i += 3) fill('#fcfcfc', x + i, y - 1, 2, 1); }
        deco.windows.push({ x, y, w, h, snow: season === 'christmas' || season === 'winter' || season === 'hearts', leaves: season === 'autumn', bats: season === 'halloween', petals: season === 'spring' });
    }

    // Big things behind the shelves: a fridge, a dryer, a bathtub, a fireplace...
    function backProps(g, fill, L, look, r, season, deco) {
        const W = L.W, yG = L.yG;
        const side = r() < 0.5 ? 0 : 1;
        const at = w => side ? W - w - 6 : 6;
        switch (L.room) {
            case 'kitchen': {
                const w = 36, h = Math.min(110, L.S * 2.6), x = at(w);
                fill('#e8e8f0', x, yG - h, w, h); fill('#c8c8d8', x + w - 3, yG - h, 3, h); fill('#a8a8b8', x, yG - h * 0.62, w, 1);
                fill('#888898', x + 4, yG - h + 8, 2, 14); fill('#888898', x + 4, yG - h * 0.62 + 6, 2, 18);
                // Magnets and a drawing
                fill('#e83030', x + 12, yG - h + 10, 3, 3); fill('#3c78d8', x + 22, yG - h + 16, 3, 3);
                fill('#fcfcfc', x + 14, yG - h * 0.5, 14, 11); fill('#f89838', x + 16, yG - h * 0.5 + 3, 6, 4); fill('#140c1c', x + 17, yG - h * 0.5 + 4, 1, 1);
                // A round wall clock, its hands at ten past ten
                const cx = W - at(16) - 8, cy = 20;
                for (let dy = -6; dy <= 6; dy++) for (let dx = -6; dx <= 6; dx++) {
                    const d = dx * dx + dy * dy;
                    if (d <= 40) fill(d > 26 ? '#e83030' : '#fcfcfc', cx + dx, cy + dy, 1, 1);
                }
                fill('#140c1c', cx, cy - 4, 1, 4); fill('#140c1c', cx + 1, cy - 1, 3, 1); fill('#140c1c', cx - 3, cy - 2, 3, 1);
                fill('#888898', cx, cy - 5, 1, 1); fill('#888898', cx + 5, cy, 1, 1); fill('#888898', cx, cy + 5, 1, 1); fill('#888898', cx - 5, cy, 1, 1);
                break;
            }
            case 'pantry': {
                // Giant cans and boxes between the shelves
                for (let f = 0; f < L.F; f++) {
                    const y = L.ys[f];
                    for (let x = 4 + r() * 10; x < W - 20; x += 22 + r() * 20) {
                        if (r() < 0.45) continue;
                        const h = 14 + Math.floor(r() * 12), w = 12 + Math.floor(r() * 6), c = ['#e83030', '#3c78d8', '#38a838', '#fcc800', '#f88818'][Math.floor(r() * 5)];
                        if (r() < 0.5) { fill('#a8a8b8', x, y - h, w, h); fill(c, x, y - h + 3, w, h - 6); fill('#fcfcfc', x + 2, y - h * 0.6, w - 4, 3); fill('#d8d8e4', x, y - h, w, 1); }
                        else { fill(c, x, y - h - 4, w, h + 4); fill(shade(c, 0.4), x + 2, y - h, w - 4, 5); fill(shade(c, -0.3), x + w - 2, y - h - 4, 2, h + 4); }
                    }
                }
                break;
            }
            case 'laundry': {
                for (const [k, x] of [[0, at(30)], [1, at(30) + (side ? -34 : 34)]]) {
                    const w = 30, h = 32, y = yG - h;
                    fill('#fcfcfc', x, y, w, h); fill('#c8c8d8', x + w - 2, y, 2, h); fill('#d8d8e4', x, y + 6, w, 1);
                    fill('#a8a8c0', x + 7, y + 10, 16, 16); fill(k ? '#58a8f8' : '#283c58', x + 9, y + 12, 12, 12); fill('#fcfcfc', x + 10, y + 13, 3, 2);
                    fill('#38b838', x + 4, y + 2, 2, 2); fill('#e83030', x + 8, y + 2, 2, 2);
                    if (!k) deco.fires.push({ kind: 'spin', x: x + 15, y: y + 18 });
                }
                // A clothesline with socks pegged on it
                const ly = L.ys[Math.max(1, L.F - 1)] - Math.round(L.S * 0.55);
                fill('#d8d8e4', 0, ly, W, 1);
                for (let x = 10; x < W; x += 24 + r() * 20) { const c = ['#e83030', '#3c78f8', '#fcc800', '#38b838', '#fcfcfc'][Math.floor(r() * 5)]; fill(c, x, ly + 1, 3, 7); fill(c, x, ly + 6, 6, 3); fill('#a87038', x, ly - 1, 1, 3); }
                break;
            }
            case 'bathroom': {
                // A big bathtub along the floor, bubbles heaped up, rubber ducks
                const w = Math.min(120, W * 0.55), x = side ? W - w - 4 : 4, y = yG - 22;
                fill('#fcfcfc', x, y, w, 22); fill('#d8e8f0', x, y + 18, w, 4); fill('#c8c8d8', x + 3, yG, 4, 3); fill('#c8c8d8', x + w - 7, yG, 4, 3);
                for (let i = 0; i < w / 5; i++) { const bx = x + 2 + r() * (w - 6), by = y - 2 - r() * 5; fill('#e8f8fc', bx, by, 4, 3); fill('#fcfcfc', bx + 1, by, 1, 1); }
                for (let i = 0; i < 2; i++) { const dx = x + 12 + i * (w - 30); fill('#fcd800', dx, y - 7, 7, 4); fill('#fcd800', dx + 4, y - 10, 4, 4); fill('#f88818', dx + 8, y - 9, 2, 1); fill('#140c1c', dx + 6, y - 9, 1, 1); }
                fill('#c8c8d8', side ? W - 10 : 8, y - 18, 2, 18); fill('#c8c8d8', side ? W - 16 : 8, y - 18, 8, 2);
                // A mirror
                const mx = W - at(30) - 30 + (side ? 30 : 0);
                fill('#c8c8d8', mx, 10, 26, 32); fill('#d8f4fc', mx + 2, 12, 22, 28); fill('#fcfcfc', mx + 5, 15, 4, 1); fill('#fcfcfc', mx + 4, 16, 1, 4);
                break;
            }
            case 'library': {
                // A globe and a lamp
                const x = at(20);
                fill('#7c4c20', x + 8, yG - 6, 4, 6); fill('#a86c38', x + 4, yG - 2, 12, 2);
                fill('#3c78d8', x + 2, yG - 22, 16, 16); fill('#38a838', x + 5, yG - 19, 6, 5); fill('#38a838', x + 11, yG - 12, 4, 4); fill('#c8a000', x, yG - 15, 1, 2); fill('#c8a000', x + 19, yG - 15, 1, 2);
                break;
            }
            case 'livingroom': {
                // The fireplace, with stockings in December
                const w = 54, h = 40, x = Math.round(W / 2 - w / 2 + (r() - 0.5) * W * 0.3), y = yG - h;
                fill('#a84830', x, y, w, h);
                for (let yy = y; yy < yG; yy += 4) for (let xx = x + ((yy - y) / 4 % 2) * 4; xx < x + w; xx += 8) fill('#7c3020', xx, yy, 1, 4);
                for (let yy = y; yy < yG; yy += 4) fill('#7c3020', x, yy, w, 1);
                fill('#140c1c', x + 12, y + 12, w - 24, h - 12);
                fill('#5c3418', x + 16, yG - 4, w - 32, 3);
                fill('#e8e0d0', x - 4, y - 4, w + 8, 4);
                deco.fires.push({ kind: 'fire', x: x + w / 2, y: yG - 4, w: w - 30 });
                if (season === 'christmas') for (let i = 0; i < 3; i++) { const sx = x + 6 + i * 18; fill('#e83030', sx, y, 6, 10); fill('#e83030', sx + 3, y + 7, 6, 4); fill('#fcfcfc', sx, y, 6, 2); }
                // A painting
                const px = side ? 10 : W - 40;
                fill('#c8a000', px, 16, 30, 22); fill('#88c8f8', px + 2, 18, 26, 18); fill('#58a838', px + 2, 30, 26, 6); fill('#fcd800', px + 20, 20, 4, 4);
                break;
            }
            case 'toybox': {
                // A toy castle with banners
                const w = 70, x = Math.round(W / 2 - w / 2), y = yG - 52;
                fill('#a8a8c0', x, y, w, 52);
                for (let i = 0; i < w; i += 8) fill('#a8a8c0', x + i, y - 4, 5, 4);
                fill('#888898', x - 8, y - 14, 14, 66); fill('#888898', x + w - 6, y - 14, 14, 66);
                for (let i = 0; i < 14; i += 5) { fill('#888898', x - 8 + i, y - 18, 3, 4); fill('#888898', x + w - 6 + i, y - 18, 3, 4); }
                fill('#5c3418', x + w / 2 - 8, yG - 18, 16, 18); fill('#3c2010', x + w / 2 - 8, yG - 18, 16, 2);
                fill('#e83030', x - 2, y - 30, 1, 12); fill('#e83030', x - 1, y - 30, 6, 4);
                fill('#fcd800', x + w, y - 30, 1, 12); fill('#fcd800', x + w + 1, y - 30, 6, 4);
                // Alphabet blocks
                for (let i = 0; i < 3; i++) { const bx = (side ? 6 : W - 40) + i * 11, c = ['#e83030', '#38a838', '#fcd800'][i]; fill(c, bx, yG - 10, 10, 10); fill('#fcfcfc', bx + 3, yG - 8, 4, 6); fill(c, bx + 4, yG - 7, 2, 4); }
                break;
            }
            case 'trainset': {
                // A little station and a tunnel
                const x = at(40);
                fill('#e8c890', x, yG - 22, 40, 22); fill('#a84830', x - 3, yG - 28, 46, 6); fill('#88c8f8', x + 6, yG - 16, 8, 8); fill('#88c8f8', x + 26, yG - 16, 8, 8); fill('#7c4c20', x + 17, yG - 14, 6, 14);
                fill('#fcfcfc', x + 10, yG - 27, 20, 4);
                const tx = W - at(30) - 30 + (side ? 30 : 0);
                fill('#686878', tx, yG - 26, 30, 26); fill('#140c1c', tx + 7, yG - 18, 16, 18);
                break;
            }
            case 'greenhouse': {
                // Leafy plants in pots, hanging baskets
                for (let i = 0; i < W / 40; i++) {
                    const x = 8 + i * 40 + r() * 10, y = yG;
                    fill('#c86838', x, y - 10, 12, 10); fill('#a85028', x - 1, y - 11, 14, 2);
                    for (let k = 0; k < 6; k++) { const lx = x + 6 + Math.cos(k) * (4 + k), ly = y - 14 - k * 3; fill(k % 2 ? '#38a838' : '#58c838', lx - 3, ly, 6, 3); }
                }
                for (let i = 0; i < 3; i++) { const x = W * (0.2 + i * 0.3), y = 18 + r() * 10; fill('#a87048', x, 0, 1, y); fill('#a87048', x - 6, y, 12, 5); fill('#58c838', x - 8, y + 4, 4, 6); fill('#58c838', x + 4, y + 4, 4, 8); fill('#e83030', x - 2, y - 2, 2, 2); }
                break;
            }
            case 'attic': {
                // Boxes, a trunk, an old lamp, cobwebs
                const x = at(48);
                fill('#c89858', x, yG - 18, 22, 18); fill('#a87038', x, yG - 10, 22, 1); fill('#c89858', x + 24, yG - 12, 16, 12); fill('#c89858', x + 4, yG - 30, 16, 12);
                fill('#7c4c20', W - x - 30, yG - 14, 30, 14); fill('#5c3418', W - x - 30, yG - 14, 30, 3); fill('#c8a000', W - x - 16, yG - 10, 2, 3);
                break;
            }
            case 'tree': {
                treePaint(g, fill, L, r, deco);
                // Presents at the base, both sides of the trunk, ribbons and bows
                const cone = L.treeCone, PC = [['#e83030', '#fcd800'], ['#3c78d8', '#fcfcfc'], ['#38a838', '#e83030'], ['#fcc800', '#e83030'], ['#a858d8', '#fcd800'], ['#fcfcfc', '#e83030'], ['#f88818', '#38a838']];
                const nP = W > 300 ? 7 : 5;
                let px = cone.cx - Math.min(cone.half * 0.9, nP * 11);
                for (let i = 0; i < nP; i++) {
                    const [c, rib] = PC[i % PC.length], w = 14 + Math.floor(r() * 7), h = 10 + Math.floor(r() * 7);
                    if (Math.abs(px + w / 2 - cone.cx) < 9) px = cone.cx + 8;
                    const x = Math.round(px);
                    fill('#140c1c', x - 1, yG - h - 1, w + 2, h + 1);
                    fill(c, x, yG - h, w, h); fill(shade(c, -0.25), x + w - 3, yG - h, 3, h); fill(shade(c, 0.25), x, yG - h, w, 1);
                    fill(rib, x + Math.floor(w / 2) - 1, yG - h, 2, h); fill(rib, x, yG - h + Math.floor(h / 2) - 1, w, 2);
                    const bx = x + Math.floor(w / 2);
                    fill(rib, bx - 4, yG - h - 3, 3, 3); fill(rib, bx + 1, yG - h - 3, 3, 3); fill(shade(rib, -0.3), bx - 1, yG - h - 2, 2, 2);
                    px += w + 2 + r() * 3;
                }
                // A fireplace with stockings beside it, room permitting
                if (L.W > 300) {
                    const x = L.treeCone.cx + L.treeCone.half + 20 < W - 50 ? L.treeCone.cx + L.treeCone.half + 16 : 6, y = yG - 36;
                    fill('#a84830', x, y, 44, 36); fill('#140c1c', x + 10, y + 12, 24, 24); fill('#e8e0d0', x - 3, y - 3, 50, 3);
                    deco.fires.push({ kind: 'fire', x: x + 22, y: yG - 3, w: 18 });
                    for (let i = 0; i < 3; i++) { const sx = x + 4 + i * 14; fill(['#e83030', '#38a838', '#3c78d8'][i], sx, y, 5, 9); fill(['#e83030', '#38a838', '#3c78d8'][i], sx + 2, y + 6, 5, 4); fill('#fcfcfc', sx, y, 5, 2); }
                }
                break;
            }
        }
    }

    // The Christmas tree: tiers of dark boughs, ornaments, a star
    function treePaint(g, fill, L, r, deco) {
        const c = L.treeCone, top = c.top, base = c.base;
        // The trunk
        fill('#6c3c18', c.cx - 5, base - 14, 10, 14);
        // Boughs in tiers: each flares out to drooping, snow-dusted tips, lit
        // on the left and in shade on the right
        const TH = Math.max(18, Math.round((base - top) / Math.max(5, Math.round((base - top) / 30))));
        const coneHW = y => Math.min((y - top) * 1.1 + 2, 30 + (c.half - 30) * (y - top) / (base - top));
        for (let y = top; y < base - 10; y++) {
            const t = Math.floor((y - top) / TH), u = ((y - top) % TH) / TH;
            const hw = Math.max(1, coneHW(y) * (0.66 + 0.34 * u));
            const x0 = Math.round(c.cx - hw), w = Math.round(hw * 2);
            fill('#186c38', x0, y, w, 1);
            fill('#22844a', x0, y, Math.round(w * 0.32), 1);
            fill('#0e4c26', x0 + Math.round(w * 0.7), y, w - Math.round(w * 0.7), 1);
            if (u < 0.12 && t > 0) fill('#0a3c1e', x0 + 2, y, w - 4, 1);
            // The tier's hem: tips hanging down, dusted with snow
            if (u > 0.9) for (let x = x0; x < x0 + w; x += 4) {
                const drop = 1 + ((x * 7 + t) % 3);
                fill('#186c38', x, y, 3, drop + 1);
                if ((x + t * 3) % 12 < 4) fill(x < c.cx ? '#e8f4ec' : '#98c0a8', x + 1, y + drop, 1, 1);
                else fill(x < c.cx ? '#38a868' : '#145c30', x + 1, y + drop, 1, 1);
            }
        }
        // Needles
        for (let i = 0; i < c.half * 5; i++) {
            const y = top + 4 + r() * (base - top - 16), hw = coneHW(y) * 0.85, x = c.cx + (r() * 2 - 1) * hw;
            fill(x < c.cx ? '#2c9c58' : '#0a3c1e', x, y, 1, 2);
        }
        // Baubles: round, a cap, a highlight
        const COL = [['#e83030', '#a81818'], ['#fcc800', '#c88800'], ['#3c78f8', '#1c3ca8'], ['#d8d8e8', '#9898b0'], ['#38c8a8', '#188868']];
        const spots = [];
        for (let i = 0; i < c.half * 0.32; i++) {
            const y = Math.round(top + 18 + r() * (base - top - 34)), hw = coneHW(y) * 0.78, x = Math.round(c.cx + (r() * 2 - 1) * hw);
            if (spots.some(([a, b]) => Math.abs(a - x) < 9 && Math.abs(b - y) < 9)) continue;
            if (L.segs.some(s => s.garland && TowerLogic.onSeg(s, x) && Math.abs(TowerLogic.segY(s, x) - y) < 6)) continue;
            spots.push([x, y]);
            const [col, dark] = COL[Math.floor(r() * COL.length)];
            fill('#c8c8d8', x - 1, y - 4, 2, 1); fill('#140c1c', x - 3, y - 2, 6, 6); fill('#140c1c', x - 2, y - 3, 4, 8);
            fill(col, x - 2, y - 2, 4, 5); fill(col, x - 3, y - 1, 6, 3); fill(dark, x, y + 1, 2, 2); fill(dark, x + 2, y, 1, 2);
            fill('#fcfcfc', x - 2, y - 1, 1, 1);
        }
        // Fairy lights tucked in the boughs (the garland carries its own bulbs)
        let n = 0;
        for (let i = 0; i < c.half * 0.7; i++) {
            const y = top + 8 + r() * (base - top - 22), hw = coneHW(y) * 0.82, x = c.cx + (r() * 2 - 1) * hw;
            deco.twinkles.push({ x: Math.round(x), y: Math.round(y), c: n++ % 5, p: r() * 6 });
        }
        for (const sw of L.swags || []) for (let x = sw.x0 + 4; x < sw.x1 - 2; x += 7) {
            const t = (x - sw.x0) / (sw.x1 - sw.x0);
            deco.twinkles.push({ x, y: Math.round(sw.y + sw.d * 4 * t * (1 - t) + 4), c: n++ % 5, p: r() * 6, bulb: true });
        }
        // A skirt under the tree
        const sk = Math.round(Math.min(c.half * 1.1, 70));
        for (let i = 0; i < sk * 2; i++) fill(Math.floor(i / 4) % 2 ? '#a81830' : '#c82840', c.cx - sk + i, base - 3, 1, 3);
        fill('#fcfcfc', c.cx - sk, base - 4, sk * 2, 1);
        deco.star = { x: Math.round(c.cx), y: Math.round(top - 4) };
    }

    // Each tower is a tall piece of furniture: posts up the sides, a top
    function towerFrame(fill, L, T, look) {
        const top = L.ys[L.F] - 8, bot = L.yG;
        const post = shade(look.plat[1], -0.15), hi = look.plat[0];
        const kind = { trainset: 'girder', greenhouse: 'cane', toybox: 'blocks', attic: 'beam', bathroom: 'chrome', laundry: 'chrome' }[L.room] || 'wood';
        for (const x of [T.x0 + 1, T.x1 - 4]) {
            if (kind === 'girder') { fill('#686878', x, top, 3, bot - top); for (let y = top; y < bot; y += 8) { fill('#888898', x - 1, y, 5, 1); } continue; }
            if (kind === 'chrome') { fill('#a8b8c8', x + 1, top, 2, bot - top); fill('#e8f0f8', x + 1, top, 1, bot - top); continue; }
            if (kind === 'cane') { fill('#d8c070', x + 1, top, 2, bot - top); for (let y = top + 5; y < bot; y += 10) fill('#a89040', x + 1, y, 2, 1); continue; }
            if (kind === 'blocks') { for (let y = top; y < bot; y += 6) fill(['#e83030', '#fcd800', '#38a838', '#3c78f8'][Math.floor(y / 6) % 4], x, y, 3, 6); continue; }
            fill(post, x, top, 3, bot - top); fill(hi, x, top, 1, bot - top);
        }
        if (kind === 'wood' || kind === 'beam') { fill(post, T.x0, top - 3, T.x1 - T.x0, 3); fill(hi, T.x0, top - 3, T.x1 - T.x0, 1); }
    }

    function floor(g, fill, L, look, W, H) {
        const y = L.yG;
        fill(look.floor[0], 0, y, W, H - y);
        if (L.room === 'kitchen' || L.room === 'bathroom') for (let x = 0; x < W; x += 8) for (let yy = y + 2; yy < H; yy += 8) fill(look.floor[1], x + ((yy - y) / 8 % 2 ? 4 : 0), yy, 4, 4);
        else for (let yy = y + 3; yy < H; yy += 4) fill(look.floor[1], 0, yy, W, 1);
        fill(shade(look.floor[0], -0.3), 0, y, W, 2);
        fill(shade(look.wall, -0.3), 0, y - 3, W, 3);
        // A mousehole on each side, where things roll out
        for (const x of [3, W - 13]) mousehole(fill, x, y, look);
    }

    // A mousehole in the skirting: an arched trim, dark inside with two
    // eyes looking out, a tiny welcome mat
    function mousehole(fill, x, y, look) {
        const rows = [4, 6, 8, 8, 8, 8, 8, 8, 8];
        const trim = shade(look.wall, -0.45);
        fill(trim, x + 2, y - rows.length - 1, 6, 1);
        rows.forEach((w, i) => {
            const yy = y - rows.length + i, x0 = x + (10 - w) / 2;
            fill(trim, x0 - 1, yy, w + 2, 1);
            fill('#140c1c', x0, yy, w, 1);
        });
        fill('#fce878', x + 3, y - 5, 1, 1); fill('#fce878', x + 6, y - 5, 1, 1);
        fill('#a83838', x + 1, y - 1, 8, 1);
    }

    function platform(g, fill, L, s, look, r) {
        const [top, under, hi] = look.plat;
        const col = x => Math.round(TowerLogic.segY(s, x));
        const w = s.x1 - s.x0;
        if (s.bouncy) return bouncyPaint(fill, s, col);
        if (s.bridge) return bridgePaint(fill, L, s, col, look);
        for (let x = s.x0; x < s.x1; x++) {
            const y = col(x + 0.5);
            switch (L.room) {
                case 'library': {
                    // Books lying on their sides
                    const i = Math.floor((x - s.x0 + s.id * 7) / 9);
                    const c = BOOK_COLOURS[(i * 7 + s.id) % BOOK_COLOURS.length];
                    const t = (i % 3) - 1;
                    fill(c, x, y + t, 1, 5 - t); fill('#fce8b8', x, y + 1 + t, 1, 1);
                    if ((x - s.x0 + s.id * 7) % 9 === 0) fill(shade(c, -0.4), x, y + t, 1, 5 - t);
                    break;
                }
                case 'toybox': {
                    const i = Math.floor((x - s.x0) / 8), c = ['#e83030', '#38a838', '#fcd800', '#3c78f8', '#f88818'][(i + s.id) % 5];
                    fill(c, x, y, 1, 7); if ((x - s.x0) % 8 === 0) fill(shade(c, -0.4), x, y, 1, 7);
                    if ((x - s.x0) % 8 === 3 || (x - s.x0) % 8 === 4) fill('#fcfcfc', x, y + 2, 1, 3);
                    break;
                }
                case 'tree': {
                    // Gold tinsel garland: a twist, a fringe, red beads
                    fill('#fcc800', x, y, 1, 2); fill('#c88800', x, y + 2, 1, 1);
                    if ((x + s.id) % 3 === 0) fill('#fce878', x, y, 1, 1);
                    if ((x * 5 + s.id) % 4 === 0) fill('#d8a000', x, y + 3, 1, 1 + (x % 2));
                    if (x % 6 === 0) { fill('#e83030', x, y, 2, 2); fill('#fcfcfc', x, y, 1, 1); }
                    break;
                }
                case 'trainset': {
                    fill('#6c4418', x, y, 1, 2); if (x % 4 === 0) fill('#3c2008', x, y + 1, 1, 2);
                    fill('#a8a8b8', x, y - 1, 1, 1);
                    // Trestle braces underneath
                    const k = (x - s.x0) % 12;
                    fill('#a87040', x, y + 3 + (k < 6 ? k : 12 - k), 1, 1);
                    fill(under, x, y + 2, 1, 1);
                    break;
                }
                case 'greenhouse': {
                    fill(top, x, y, 1, 3); fill(under, x, y + 3, 1, 1);
                    break;
                }
                case 'attic': {
                    fill(top, x, y, 1, 4); fill(under, x, y + 4, 1, 1); if ((x + s.id * 3) % 17 === 0) fill(under, x, y + 1, 1, 2);
                    if (s.creaky && (x - s.x0) % 14 === 0) fill(under, x, y, 1, 4);
                    break;
                }
                default: {
                    if (s.y0 !== s.y1) {
                        // A tilted plank: one clean band down the diagonal, every
                        // column the same, so it reads as a single board
                        const yy = TowerLogic.segY(s, x + 0.5), fy = Math.floor(yy);
                        fill(hi, x, fy, 1, 1); fill(top, x, fy + 1, 1, 2); fill(under, x, fy + 3, 1, 1);
                        break;
                    }
                    fill(top, x, y, 1, 2); fill(hi, x, y, 1, 1); fill(under, x, y + 2, 1, 2);
                }
            }
        }
        // Brackets, pots, cans: whatever holds each room's shelves up
        if (['kitchen', 'pantry', 'livingroom', 'bathroom', 'laundry'].includes(L.room)) {
            const bc = L.room === 'bathroom' || L.room === 'laundry' ? '#a8b8c8' : under;
            for (const bx of w > 30 ? [s.x0 + 5, s.x1 - 7] : [s.x0 + Math.floor(w / 2) - 1]) { const y = col(bx); fill(bc, bx, y + 3, 2, 5); fill(bc, bx, y + 3, 5, 2); }
        }
        if (L.room === 'greenhouse') for (let x = s.x0 + 4; x < s.x1 - 8; x += 16 + Math.floor(r() * 8)) {
            const y = col(x);
            fill('#c86838', x, y + 4, 8, 6); fill('#58c838', x + 1, y + 10, 2, 3); fill('#38a838', x + 5, y + 10, 2, 4);
        }
        if (L.room === 'pantry') for (let x = s.x0 + 3; x < s.x1 - 6; x += 9 + Math.floor(r() * 6)) { const y = col(x); if (r() < 0.5) { fill('#e8e0c8', x, y + 4, 5, 6); fill('#c84830', x, y + 4, 5, 2); } }
    }
    function bouncyPaint(fill, s, col) {
        const y = col((s.x0 + s.x1) / 2), w = s.x1 - s.x0;
        switch (s.bouncy) {
            case 'basket': fill('#c89858', s.x0, y, w, 8); for (let x = s.x0; x < s.x1; x += 3) fill('#8c6430', x, y, 1, 8); fill('#fcfcfc', s.x0 + 2, y - 2, w - 4, 3); fill('#3c78f8', s.x0 + 5, y - 3, 4, 2); break;
            case 'cushion': fill('#a83838', s.x0, y, w, 5); fill('#c85858', s.x0 + 1, y, w - 2, 2); fill('#fcc800', s.x0, y + 1, 1, 1); fill('#fcc800', s.x1 - 1, y + 1, 1, 1); break;
            case 'drum': fill('#fcfcfc', s.x0, y, w, 2); fill('#e83030', s.x0, y + 2, w, 6); for (let x = s.x0; x < s.x1; x += 4) fill('#fcc800', x, y + 3, 2, 4); break;
            case 'leaf': fill('#58c838', s.x0, y, w, 2); fill('#389818', s.x0 + 2, y + 2, w - 4, 1); fill('#58c838', s.x0 + w / 2, y + 2, 1, 6); break;
            default: fill('#e83030', s.x0, y, w, 4);
        }
    }
    function bridgePaint(fill, L, s, col, look) {
        const kind = (TowerLogic.ROOMS[L.room] || {}).bridge;
        for (let x = s.x0; x < s.x1; x++) {
            const y = col(x);
            switch (kind) {
                case 'line': fill('#d8d8e4', x, y, 1, 1); if (x % 14 === 0) { fill('#3c78f8', x, y + 1, 4, 6); fill('#a87038', x + 1, y - 1, 1, 2); } break;
                case 'rollingpin': fill('#e8c890', x, y, 1, 4); fill('#c8a060', x, y + 3, 1, 1); break;
                case 'spoon': fill('#c8c8d8', x, y, 1, 2); fill('#888898', x, y + 2, 1, 1); break;
                case 'rail': fill('#d8d8e4', x, y, 1, 2); fill('#fcfcfc', x, y, 1, 1); break;
                case 'rod': fill('#c8a000', x, y, 1, 2); break;
                case 'books': fill(BOOK_COLOURS[Math.floor(x / 6) % BOOK_COLOURS.length], x, y, 1, 4); break;
                case 'garland': fill(x % 4 < 2 ? '#fcc800' : '#e83030', x, y, 1, 2); break;
                case 'trestle': fill('#6c4418', x, y, 1, 2); fill('#a8a8b8', x, y - 1, 1, 1); break;
                default: fill(look.plat[0], x, y, 1, 3); fill(look.plat[1], x, y + 3, 1, 1);
            }
        }
    }

    function climbable(g, fill, L, c, r) {
        const x = c.x, y0 = Math.round(c.top) - 2, y1 = Math.round(c.bot);
        const h = y1 - y0;
        switch (c.kind) {
            case 'handles': case 'ladder': case 'signal': {
                const rail = c.kind === 'signal' ? '#686878' : c.kind === 'ladder' ? (L.room === 'toybox' ? '#e83030' : '#a86c38') : '#e8c890';
                if (c.kind === 'handles') { fill('#e8c890', x - 5, y0, 10, h); fill('#c8a060', x - 5, y0, 1, h); fill('#c8a060', x + 4, y0, 1, h); for (let y = y0 + 3; y < y1; y += 6) { fill('#888898', x - 3, y, 6, 1); fill('#c8c8d8', x - 3, y - 1, 6, 1); } }
                else { fill(rail, x - 4, y0, 1, h); fill(rail, x + 3, y0, 1, h); for (let y = y0 + 3; y < y1; y += 5) fill(L.room === 'toybox' ? ['#fcd800', '#38a838', '#3c78f8'][Math.floor(y / 5) % 3] : rail, x - 3, y, 6, 1); }
                if (c.kind === 'signal') { fill('#2c2838', x - 2, y0 - 6, 5, 7); fill('#e83030', x - 1, y0 - 5, 2, 2); fill('#38d838', x - 1, y0 - 2, 2, 2); }
                break;
            }
            case 'towel': {
                // A long tea towel (or bath towel) over a hook, checked or striped
                const col = ['#3c78d8', '#e83030', '#38a838', '#f88818'][c.id % 4];
                fill('#c8c8d8', x - 1, y0 - 2, 3, 2);
                for (let y = y0; y < y1; y++) for (let i = -3; i < 4; i++) {
                    const check = L.room === 'kitchen' ? ((Math.floor(y / 3) + Math.floor((i + 3) / 3)) % 2 === 0) : (Math.floor(y / 4) % 3 === 0);
                    fill(check ? col : '#fcfcfc', x + i, y, 1, 1);
                }
                fill(shade(col, -0.3), x + 3, y0, 1, h);
                for (let i = -3; i < 4; i += 2) fill('#fcfcfc', x + i, y1 - 1, 1, 2);
                break;
            }
            case 'curtain': {
                const col = L.room === 'livingroom' ? '#a81830' : L.room === 'attic' ? '#7c6c9c' : '#e8d8b8';
                fill(col, x - 4, y0, 8, h);
                for (let i = -3; i < 4; i += 3) fill(shade(col, -0.25), x + i, y0, 1, h);
                for (let i = -3; i < 4; i += 3) fill(shade(col, 0.2), x + i + 1, y0, 1, h);
                fill('#c8a000', x - 6, y0 - 1, 12, 1); fill('#c8a000', x - 6, y0 - 2, 1, 3); fill('#c8a000', x + 5, y0 - 2, 1, 3);
                fill(shade(col, -0.3), x - 4, y1 - 2, 8, 2);
                break;
            }
            case 'ribbon': fill('#c81830', x - 1, y0, 3, h); fill('#e83848', x - 1, y0, 1, h); fill('#c81830', x - 2, y1 - 3, 2, 3); fill('#c81830', x + 1, y1 - 3, 2, 3); break;
            case 'post': fill('#c8a068', x - 3, y0, 7, h); for (let y = y0 + (c.id % 3); y < y1; y += 3) fill('#a87c48', x - 3, y, 7, 1); break;
            case 'rope': case 'twine': {
                const a = c.kind === 'rope' && L.room === 'toybox' ? '#e83030' : '#c8a068', b = c.kind === 'rope' && L.room === 'toybox' ? '#fcfcfc' : '#8c6c38';
                for (let y = y0; y < y1; y++) { fill(y % 4 < 2 ? a : b, x - 1, y, 2, 1); fill(y % 4 < 2 ? b : a, x + 1, y, 1, 1); }
                break;
            }
            case 'chain': for (let y = y0; y < y1; y += 3) { fill('#d8d8e4', x - 1, y, 3, 2); fill('#888898', x, y + 2, 1, 1); } break;
            case 'vine': case 'cane': {
                if (c.kind === 'cane') { fill('#d8c070', x - 1, y0, 3, h); for (let y = y0 + 6; y < y1; y += 9) fill('#a89040', x - 1, y, 3, 1); }
                else fill('#389818', x, y0, 2, h);
                for (let y = y0 + 3; y < y1; y += 5) { const s = (Math.floor(y / 5) % 2) ? 1 : -1; fill('#58c838', x + s * 2 - (s < 0 ? 2 : 0), y, 3, 2); }
                break;
            }
            case 'tinsel': {
                for (let y = y0; y < y1; y++) { fill('#d8d8e8', x - 1, y, 3, 1); if ((y * 7 + x) % 5 === 0) { fill('#fcfcfc', x - 2, y, 1, 1); fill('#fcfcfc', x + 2, y, 1, 1); } if ((y * 3) % 7 === 0) fill('#a8c8fc', x, y, 1, 1); }
                break;
            }
            default: fill('#a86c38', x - 1, y0, 3, h);
        }
    }

    function prop(g, fill, p, deco) {
        if (p.kind === 'tap') {
            fill('#c8c8d8', p.x - 8, p.y, 10, 3); fill('#c8c8d8', p.x - 1, p.y, 3, 6); fill('#888898', p.x - 1, p.y + 5, 3, 1); fill('#e83030', p.x - 7, p.y - 2, 3, 2); fill('#3c78f8', p.x - 3, p.y - 2, 3, 2);
            fill('#a8a8b8', p.x - 10, p.y - 4, 2, 8);
            deco.drips.push({ x: p.x, y: p.y + 6 });
        } else if (p.kind === 'can') {
            fill('#58a8a8', p.x - 8, p.y - 2, 10, 8); fill('#3c8888', p.x + 2, p.y, 5, 2); fill('#3c8888', p.x - 8, p.y - 4, 8, 2);
            deco.drips.push({ x: p.x + 6, y: p.y + 2 });
        }
    }

    // Seasonal dressing: pumpkins and cobwebs, lights, flowers, hearts
    function dressing(g, fill, L, season, r, deco) {
        const W = L.W;
        const shelves = L.segs.filter(s => !s.ground && !s.ledge && !s.bouncy && s.x1 - s.x0 > 30);
        const ends = [];
        for (const s of shelves) ends.push([s.x0 + 2, TowerLogic.segY(s, s.x0 + 2)], [s.x1 - 8, TowerLogic.segY(s, s.x1 - 8)]);
        const some = n => { const out = []; for (let i = 0; i < n && ends.length; i++) out.push(ends.splice(Math.floor(r() * ends.length), 1)[0]); return out; };
        if (season === 'halloween') {
            for (const [x, y] of some(Math.ceil(L.F * 0.8))) { fill('#f88818', x, y - 5, 6, 5); fill('#c85808', x + 2, y - 5, 1, 5); fill('#38a838', x + 2, y - 7, 2, 2); fill('#140c1c', x + 1, y - 4, 1, 1); fill('#140c1c', x + 4, y - 4, 1, 1); fill('#140c1c', x + 1, y - 2, 4, 1); }
            for (const [cx, dir] of [[0, 1], [W, -1]]) for (let i = 0; i < 14; i++) { fill('#d8d8e4', cx + dir * i, i * 0.8 + 1, 1, 1); fill('#d8d8e4', cx + dir * i * 0.4, i, 1, 1); fill('#d8d8e4', cx + dir * i, 1, 1, 1); }
            deco.bats = true;
        }
        if (season === 'christmas') {
            for (let x = 4; x < W; x += 9) deco.lights.push({ x, y: 3 + Math.round(Math.sin(x / 9) * 2) + 2, c: Math.floor(x / 9) % 4 });
            for (let x = 0; x < W; x++) fill('#186838', x, 2 + Math.round(Math.sin(x / 9) * 2) + 2, 1, 1);
            // A wreath
            const wx = Math.round(W * 0.15 + r() * W * 0.6), wy = 16;
            if (L.room !== 'tree') { for (let a = 0; a < 24; a++) fill(a % 3 ? '#187838' : '#38a858', wx + Math.cos(a / 24 * 6.28) * 6, wy + Math.sin(a / 24 * 6.28) * 6, 2, 2); fill('#e83030', wx - 2, wy + 5, 5, 3); }
        }
        if ((season === 'spring' || season === 'summer') && L.room !== 'tree') {
            for (const [x, y] of some(Math.ceil(L.F * 0.6))) { fill('#c86838', x, y - 4, 5, 4); fill('#38a838', x + 2, y - 7, 1, 3); const c = season === 'spring' ? ['#fcd800', '#fcfcfc', '#a858d8'][Math.floor(r() * 3)] : '#fcd800'; fill(c, x + 1, y - 9, 3, 2); fill('#f88818', x + 2, y - 9, 1, 1); }
            deco.butterflies = season === 'spring';
        }
        if (season === 'autumn') for (const [x, y] of some(Math.ceil(L.F * 0.5))) { fill('#c87838', x, y - 3, 7, 3); fill('#f8b868', x + 1, y - 4, 5, 1); fill('#e85818', x + 2, y - 2, 1, 1); }
        if (season === 'hearts') for (let x = 6; x < W; x += 16) { const y = 6 + Math.round(Math.sin(x / 16) * 2); fill('#e83030', x, y, 2, 2); fill('#e83030', x + 3, y, 2, 2); fill('#e83030', x, y + 1, 5, 2); fill('#e83030', x + 1, y + 3, 3, 1); fill('#e83030', x + 2, y + 4, 1, 1); }
    }

    // ---- The intermission's picture: the house, cut away ----------------------------
    function paintHouse(bank, W, H, rooms, from, to) {
        const cv = canvas(W, H), g = cv.getContext('2d');
        const fill = (c, x, y, w, h) => { g.fillStyle = c; g.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h)); };
        for (let y = 0; y < H; y += 2) fill(mix('#1c2c5c', '#3c5c9c', y / H), 0, y, W, 2);
        const r = QA.mulberry32(W * 31 + H);
        for (let i = 0; i < W * H / 900; i++) fill(r() < 0.2 ? '#fce878' : '#d8e0fc', r() * W, r() * H * 0.7, 1, 1);
        fill('#fcf4c8', W * 0.8, 16, 10, 10); fill(mix('#1c2c5c', '#3c5c9c', 0.06), W * 0.8 + 3, 15, 8, 8);
        const n = rooms.length, hw = Math.min(W * 0.5, 120), rh = Math.min(28, (H - 50) / (n + 0.5)), x = Math.round(W / 2 - hw / 2), base = H - 18;
        fill('#2c7c2c', 0, base, W, H - base);
        const spots = [];
        for (let i = 0; i < n; i++) {
            const y = base - (i + 1) * rh, look = ROOM_LOOK[rooms[i]] || ROOM_LOOK.kitchen;
            fill(look.wall, x, y, hw, rh); fill(look.plat[0], x, y + rh - 3, hw, 3); fill(shade(look.wall, -0.3), x, y, 2, rh); fill(shade(look.wall, -0.3), x + hw - 2, y, 2, rh);
            fill('#fce8a8', x + 8, y + 6, 8, 8); fill('#fce8a8', x + hw - 16, y + 6, 8, 8);
            spots.push({ x: x + hw / 2, y: y + rh - 3 });
        }
        const top = base - n * rh;
        for (let i = 0; i < hw / 2 + 8; i++) fill('#a84830', x - 8 + i, top - i * 0.6, hw + 16 - i * 2, 1);
        fill('#7c3020', x + hw - 30, top - 26, 10, 18);
        bank.fix(cv);
        return { cv, spots };
    }

    return { FILTERS, mapper, recolorCanvas, recolorCss, Bank, text, paintStage, paintHouse, SPRITES, VILLAIN_ART, ROOM_LOOK, composeFigure };
})();

if (typeof module !== 'undefined') module.exports = TowerArt;
