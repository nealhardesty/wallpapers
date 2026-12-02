// Humbug Lane's cast (SPEC §10.45): everybody who moves. People on the
// pavement, carollers under a lamp, cabs and carts in the road, cats on the
// sills, dogs, squirrels along the walls, a raccoon in the bins, a rat now
// and then, robins; whoever is in the tavern; the skaters on the park's
// pond; the church's bell and its clock.
//
// Everyone is drawn straight onto the frame, through the same pen as the
// street (a dozen shapes each), so they come out painted, inked or moulded
// like everything else. Places are in metres along the street (x), a lane's
// height above the picture's foot (z: the road is nearer than the pavement,
// and drawn a little larger) and a height above that lane (y).

const HumbugCast = (() => {
    const L = HumbugLogic, { TAU, clamp, lerp, hash } = L, G = L.GROUND;
    const SKIN = ['#e8b890', '#d9a47a', '#f0c8a0', '#a8724a', '#c98a5a', '#8a5a3a'];
    const COATS = ['#2a3350', '#4a2e1e', '#1f4a38', '#5a1f1f', '#3a3a44', '#6a5a3a', '#22335a', '#3f5a48', '#7a4a2a', '#262322'];
    const SCARVES = ['#b3261e', '#1f6a3a', '#c89a1f', '#e9e2d0', '#22438a', '#e0732a'];
    const CATS = [{ c: '#1c1a1c' }, { c: '#d8842a', s: '#b0601a' }, { c: '#8a8a90', s: '#5a5a62' }, { c: '#efeae0' }, { c: '#1c1a1c', bib: '#efeae0' }, { c: '#efeae0', patch: '#d8842a' }, { c: '#6a4a34', s: '#3a2a20' }];
    const DOGS = [{ c: '#8a5a34', ear: '#5a3a20' }, { c: '#efeae0', ear: '#8a5a34' }, { c: '#2a2422', ear: '#1c1816' }, { c: '#c8a06a', ear: '#8a6a3a' }, { c: '#6a6a70', ear: '#3a3a40' }];

    // ---- How each of them is drawn (facing right, feet at 0,0, metres) ---------------
    function hat(g, p, x, y, s) {
        const D = '#1c1f24';
        switch (p.hat) {
            case 'top': g.rect(x - 0.115 * s, y + 0.09 * s, 0.23 * s, 0.27 * s, D, {}); g.rect(x - 0.2 * s, y + 0.07 * s, 0.4 * s, 0.045 * s, D, {}); g.rect(x - 0.115 * s, y + 0.11 * s, 0.23 * s, 0.05 * s, p.scarf, { edge: false }); break;
            case 'bowler': g.ell(x, y + 0.1 * s, 0.15 * s, 0.13 * s, D, {}); g.rect(x - 0.2 * s, y + 0.06 * s, 0.4 * s, 0.04 * s, D, {}); break;
            case 'cap': g.ell(x - 0.01 * s, y + 0.1 * s, 0.16 * s, 0.08 * s, p.hatCol, {}); g.rect(x + 0.04 * s, y + 0.06 * s, 0.17 * s, 0.035 * s, p.hatCol, { l: 0.8 }); break;
            case 'helmet': g.ell(x, y + 0.12 * s, 0.15 * s, 0.2 * s, '#1c2440', {}); g.rect(x - 0.17 * s, y + 0.05 * s, 0.34 * s, 0.04 * s, '#1c2440', {}); g.dot(x + 0.06 * s, y + 0.15 * s, 0.035 * s, '#d8d8e0', { edge: false }); break;
            case 'bobble': g.ell(x, y + 0.09 * s, 0.155 * s, 0.12 * s, p.hatCol, {}); g.dot(x - 0.02 * s, y + 0.23 * s, 0.055 * s, '#f1ead6', {}); g.rect(x - 0.15 * s, y + 0.03 * s, 0.3 * s, 0.05 * s, '#f1ead6', { edge: false }); break;
            case 'santa': g.poly([[x - 0.15 * s, y + 0.05 * s], [x + 0.15 * s, y + 0.05 * s], [x - 0.2 * s, y + 0.34 * s]], '#1f6a3a', {}); g.dot(x - 0.21 * s, y + 0.33 * s, 0.05 * s, '#f1ead6', {}); g.rect(x - 0.16 * s, y + 0.03 * s, 0.32 * s, 0.06 * s, '#f1ead6', { edge: false }); break;
        }
    }
    // p: { size, coat, legs, skin, scarf, hat, hatCol, skirt, long, carry, phase, moving, sing, wave, jump }
    function person(g, p, t) {
        const s = p.size, sw = p.moving ? Math.sin(p.phase * TAU) : 0, bob = (p.moving ? Math.abs(Math.cos(p.phase * TAU)) * 0.035 : p.sing ? Math.sin(t * 3 + p.seed) * 0.015 : 0) * s + (p.jump || 0);
        const hip = 0.8 * s + bob, sh = 1.34 * s + bob, hd = 1.53 * s + bob, lean = p.sing ? Math.sin(t * 1.7 + p.seed) * 0.03 : 0;
        if (p.bonnet) g.ell(-0.05 * s + lean, hd + 0.02 * s, 0.19 * s, 0.185 * s, p.hatCol, {});
        if (p.skirt) {
            g.poly([[-0.38 * s, 0.03], [0.38 * s, 0.03], [0.17 * s, hip + 0.12 * s], [-0.17 * s, hip + 0.12 * s]], p.coat, { l: 0.86, mat: 'cloth' });
            g.rect(-0.38 * s, 0.03, 0.76 * s, 0.07 * s, p.scarf, { edge: false, l: 0.9 });
        } else {
            g.line([[0.03 * s, hip], [-sw * 0.24 * s, 0.07 * s]], 0.15 * s, p.legs, { l: 0.8 }); g.dot(-sw * 0.24 * s + 0.04 * s, 0.05 * s, 0.075 * s, '#1c1816', { edge: false });
            g.line([[-0.03 * s, hip], [sw * 0.24 * s, 0.07 * s]], 0.15 * s, p.legs, {}); g.dot(sw * 0.24 * s + 0.04 * s, 0.05 * s, 0.075 * s, '#1c1816', { edge: false });
        }
        if (p.carry === 'sled') { g.line([[-0.1 * s, hip], [-0.9, 0.2]], 0.02, '#8a6a4a', { edge: false }); g.rect(-1.5, 0.12, 0.7, 0.07, '#b3261e', {}); g.line([[-1.5, 0.03], [-0.75, 0.03], [-0.68, 0.14]], 0.035, '#8a6a4a', { edge: false }); }
        g.line([[-0.02 * s + lean, sh - 0.07 * s], [sw * 0.17 * s - 0.04 * s, hip + 0.1 * s]], 0.115 * s, p.coat, { l: 0.82 });                    // the far arm
        const hem = p.skirt ? hip + 0.08 * s : hip - (p.long ? 0.34 : 0.06) * s;
        g.poly([[-0.2 * s, hem], [0.2 * s, hem], [0.175 * s + lean, sh], [-0.175 * s + lean, sh]], p.coat, { mat: 'cloth' });
        if (p.cape) g.poly([[-0.26 * s, hip + 0.2 * s], [0.26 * s, hip + 0.2 * s], [0.16 * s, sh + 0.03 * s], [-0.16 * s, sh + 0.03 * s]], p.coat, { l: 1.18, mat: 'cloth' });
        if (p.carry === 'tree') { g.ctx.save(); g.ctx.translate(0.02 * s, sh + 0.02 * s); g.ctx.rotate(1.3); HumbugArt.fir(g, 0, -0.3 * s, 1.45 * s, { seed: p.seed, slim: true, cut: true, snow: false }); g.ctx.restore(); }
        // The near arm: swinging, holding, or up.
        const hand = p.wave ? [0.3 * s, sh + 0.3 * s + Math.sin(t * 9) * 0.07 * s] : p.sing || p.carry === 'book' ? [0.22 * s, sh - 0.22 * s] : p.carry === 'parcels' || p.carry === 'basket' ? [0.26 * s, hip + 0.18 * s] : p.carry === 'pole' || p.carry === 'lantern' ? [0.26 * s, sh - 0.2 * s] : p.carry === 'mug' ? [0.26 * s, sh + (0.05 + 0.25 * (p.cheer || 0)) * s] : [-sw * 0.19 * s + 0.03 * s, hip + 0.1 * s];
        g.line([[0.04 * s + lean, sh - 0.07 * s], hand], 0.115 * s, p.coat, { l: 1.08 });
        g.dot(hand[0], hand[1], 0.05 * s, p.gloves || p.skin, { edge: false });
        if (p.scarf) { g.rect(-0.15 * s + lean, sh - 0.03 * s, 0.3 * s, 0.1 * s, p.scarf, { mat: 'cloth' }); g.line([[-0.1 * s + lean, sh], [-0.17 * s - sw * 0.03, sh - 0.3 * s]], 0.08 * s, p.scarf, { mat: 'cloth' }); }
        g.dot(0.01 * s + lean, hd, 0.14 * s, p.skin, { mat: 'skin' });
        if (g.S.edge || g.S.face) { g.dot(0.075 * s + lean, hd + 0.02 * s, 0.02 * s, '#1c1816', { edge: false, emit: true }); if (p.sing) g.ell(0.1 * s + lean, hd - 0.055 * s, 0.03 * s, 0.035 * s * (0.6 + 0.4 * Math.sin(t * 6 + p.seed)), '#3a1c1c', { edge: false, emit: true }); }
        if (p.beard) g.ell(0.03 * s + lean, hd - 0.1 * s, 0.11 * s, 0.1 * s, '#f1ead6', { edge: false });
        hat(g, p, lean, hd, s);
        // What they carry.
        if (p.carry === 'parcels') { HumbugArt.present(g, hand[0] + 0.08 * s, hand[1] - 0.05 * s, 0.34 * s, 0.24 * s, p.pcol || '#b3261e'); HumbugArt.present(g, hand[0] + 0.07 * s, hand[1] + 0.2 * s, 0.24 * s, 0.17 * s, '#1f6a3a', '#e9e2d0'); }
        else if (p.carry === 'basket') { g.poly([[hand[0] - 0.15 * s, hand[1] - 0.26 * s], [hand[0] + 0.15 * s, hand[1] - 0.26 * s], [hand[0] + 0.19 * s, hand[1] - 0.06 * s], [hand[0] - 0.19 * s, hand[1] - 0.06 * s]], '#a8804a', {}); HumbugArt.goods(g, 'goose', hand[0], hand[1] - 0.1 * s, 0.5 * s, g.r); }
        else if (p.carry === 'book' || p.sing) g.rect(hand[0] - 0.02 * s, hand[1] - 0.06 * s, 0.17 * s, 0.14 * s, '#f1ead6', {});
        else if (p.carry === 'lantern') { g.line([[hand[0], hand[1] - 0.25 * s], [hand[0], hand[1] + 0.75 * s]], 0.035, '#3a2a20', { edge: false }); g.rect(hand[0] - 0.08, hand[1] + 0.72 * s, 0.16, 0.22, '#fff2c8', { emit: true }); g.glow(hand[0], hand[1] + 0.83 * s, 1.5, '#ffc070', 0.9); }
        else if (p.carry === 'pole') { g.line([[hand[0] - 0.05, 0.1], [hand[0] + 0.12, 2.7]], 0.035, '#3a2a20', { edge: false }); g.dot(hand[0] + 0.12, 2.74, 0.055, '#ffd27a', { emit: true, edge: false }); g.glow(hand[0] + 0.12, 2.74, 0.6, '#ffc070', 0.8); }
        else if (p.carry === 'mug') { g.rect(hand[0] - 0.02 * s, hand[1], 0.1 * s, 0.13 * s, '#8a5a34', {}); g.rect(hand[0] - 0.03 * s, hand[1] + 0.12 * s, 0.12 * s, 0.04 * s, '#f6f0e0', { edge: false }); }
        else if (p.carry === 'fiddle') { g.ell(0.2 * s, sh - 0.02 * s, 0.07 * s, 0.11 * s, '#a85a2a', {}); g.line([[0.08 * s, sh + 0.12 * s], [0.42 * s, sh - 0.1 * s + Math.sin(t * 8) * 0.08 * s]], 0.02, '#3a2418', { edge: false }); }
    }
    function tail(g, pts, w, col) { g.line(pts, w, col, {}); }
    // c: { c, s (stripes), bib, patch }, pose: sit, loaf, walk, groom
    function cat(g, c, t) {
        const k = c.size, col = c.coat.c, sway = Math.sin(t * 1.6 + c.seed) * 0.12, up = c.jump || 0;
        if (c.pose === 'walk') {
            const sw = Math.sin(c.phase * TAU);
            for (const [lx, ph] of [[-0.17, 1], [-0.11, -1], [0.13, -1], [0.19, 1]]) g.line([[lx * k, 0.2 * k], [(lx + sw * ph * 0.06) * k, 0.02]], 0.045 * k, col, { edge: false, l: ph > 0 ? 1 : 0.8 });
            tail(g, [[-0.24 * k, 0.26 * k], [-0.36 * k, 0.36 * k], [-0.38 * k, (0.56 + sway * 0.2) * k]], 0.05 * k, col);
            g.ell(0, 0.25 * k, 0.26 * k, 0.11 * k, col, {});
            if (c.coat.s) for (const dx of [-0.1, 0, 0.1]) g.line([[dx * k, 0.33 * k], [dx * k + 0.02, 0.24 * k]], 0.025 * k, c.coat.s, { edge: false });
            head(g, c, 0.27 * k, 0.36 * k, k);
        } else if (c.pose === 'loaf') {
            g.ell(0, 0.12 * k, 0.27 * k, 0.12 * k * (1 + Math.sin(t * 1.3 + c.seed) * 0.05), col, {});
            tail(g, [[-0.22 * k, 0.06 * k], [-0.05 * k, 0.03 * k], [0.14 * k, 0.05 * k]], 0.05 * k, col);
            head(g, c, 0.2 * k, 0.17 * k, k, true);
        } else {
            tail(g, [[-0.1 * k, 0.05 * k], [-0.26 * k, 0.05 * k], [-0.3 * k, (0.16 + sway * 0.5) * k]], 0.05 * k, col);
            g.poly([[-0.14 * k, 0.01 + up], [0.14 * k, 0.01 + up], [0.1 * k, 0.33 * k + up], [-0.06 * k, 0.33 * k + up]], col, {});
            if (c.coat.bib) g.ell(0.07 * k, 0.17 * k + up, 0.05 * k, 0.1 * k, c.coat.bib, { edge: false });
            if (c.coat.patch) g.dot(-0.04 * k, 0.2 * k + up, 0.06 * k, c.coat.patch, { edge: false });
            if (c.pose === 'groom') { g.line([[0.08 * k, 0.2 * k], [0.14 * k, (0.36 + Math.sin(t * 7) * 0.03) * k]], 0.045 * k, col, { edge: false }); head(g, c, 0.06 * k, 0.4 * k + Math.sin(t * 7) * 0.012, k); }
            else head(g, c, 0.05 * k + Math.sin(t * 0.7 + c.seed) * 0.02 * k, 0.43 * k + up, k);
        }
    }
    function head(g, c, x, y, k, asleep) {
        const col = c.coat.c;
        g.poly([[x - 0.1 * k, y + 0.05 * k], [x - 0.085 * k, y + 0.17 * k], [x - 0.02 * k, y + 0.09 * k]], col, { wob: 0 }); g.poly([[x + 0.02 * k, y + 0.09 * k], [x + 0.085 * k, y + 0.17 * k], [x + 0.1 * k, y + 0.05 * k]], col, { wob: 0 });
        g.ell(x, y, 0.105 * k, 0.092 * k, col, {});
        if (c.coat.bib) g.ell(x + 0.02 * k, y - 0.04 * k, 0.05 * k, 0.04 * k, c.coat.bib, { edge: false });
        if (asleep) { g.line([[x - 0.01 * k, y + 0.01 * k], [x + 0.03 * k, y]], 0.012 * k, '#0c0a0c', { edge: false, emit: true }); return; }
        for (const dx of [-0.03, 0.05]) g.dot(x + dx * k, y + 0.015 * k, 0.019 * k, c.coat.c === '#1c1a1c' ? '#e8d84a' : '#2a3a1c', { edge: false, emit: true });
    }
    function dog(g, d, t) {
        const k = d.size, col = d.coat.c, sw = d.moving ? Math.sin(d.phase * TAU) : 0, up = d.jump || 0, wag = Math.sin(t * (d.happy ? 22 : 7) + d.seed) * (d.happy ? 0.16 : 0.06);
        for (const [lx, ph] of [[-0.26, 1], [-0.18, -1], [0.2, -1], [0.28, 1]]) g.line([[lx * k, 0.34 * k + up], [(lx + sw * ph * 0.1) * k, 0.03 + up * 0.4]], 0.07 * k, col, { edge: false, l: ph > 0 ? 1 : 0.82 });
        g.line([[-0.34 * k, 0.44 * k + up], [(-0.5 + wag) * k, (0.66) * k + up]], 0.06 * k, col, {});
        g.ell(0, 0.42 * k + up, 0.38 * k, 0.16 * k, col, {});
        if (d.coatOn) g.rect(-0.2 * k, 0.36 * k + up, 0.38 * k, 0.22 * k, d.coatOn, { mat: 'cloth' });
        g.ell(0.4 * k, 0.6 * k + up, 0.15 * k, 0.13 * k, col, {}); g.ell(0.53 * k, 0.56 * k + up, 0.09 * k, 0.065 * k, col, { l: 1.1 });
        g.poly([[0.3 * k, 0.7 * k + up], [0.36 * k, 0.5 * k + up], [0.24 * k, 0.52 * k + up]], d.coat.ear, {});
        g.dot(0.61 * k, 0.58 * k + up, 0.025 * k, '#0c0a0c', { edge: false, emit: true }); g.dot(0.44 * k, 0.64 * k + up, 0.02 * k, '#0c0a0c', { edge: false, emit: true });
        if (d.collar) g.rect(0.25 * k, 0.48 * k + up, 0.06 * k, 0.17 * k, d.collar, { edge: false });
        if (d.coat.spots) for (const [sx, sy, sr] of [[-0.2, 0.46, 0.05], [-0.04, 0.38, 0.04], [0.12, 0.48, 0.045], [-0.28, 0.36, 0.035], [0.44, 0.66, 0.03]]) g.dot(sx * k, sy * k + up, sr * k, '#1c1816', { edge: false });
    }
    function squirrel(g, q, t) {
        const k = q.size, col = q.red ? '#a8502a' : '#7a7068', run = q.moving, sw = Math.sin(q.phase * TAU), fl = Math.sin(t * 5 + q.seed) * 0.03;
        if (run) {
            g.line([[-0.1 * k, 0.1 * k], [-0.26 * k, 0.2 * k], [-0.4 * k, (0.16 + sw * 0.05) * k]], 0.11 * k, col, { l: 1.12 });
            g.ell(0, (0.1 + Math.abs(sw) * 0.05) * k, 0.15 * k, 0.07 * k, col, {});
            g.dot(0.15 * k, (0.14 + Math.abs(sw) * 0.05) * k, 0.06 * k, col, {});
        } else {
            g.line([[-0.06 * k, 0.03 * k], [-0.19 * k, 0.1 * k], [-0.2 * k, 0.28 * k], [-0.1 * k + fl, 0.38 * k]], 0.12 * k, col, { l: 1.12 });
            g.ell(0, 0.13 * k, 0.085 * k, 0.13 * k, col, {}); g.ell(0.03 * k, 0.12 * k, 0.04 * k, 0.085 * k, '#efe6d8', { edge: false });
            g.dot(0.04 * k, 0.29 * k, 0.065 * k, col, {}); g.poly([[0, 0.33 * k], [0.02 * k, 0.4 * k], [0.05 * k, 0.34 * k]], col, { wob: 0, edge: false });
            g.dot(0.07 * k, 0.3 * k, 0.014 * k, '#0c0a0c', { edge: false, emit: true });
            g.line([[0.03 * k, 0.2 * k], [0.1 * k, 0.22 * k + fl]], 0.03 * k, col, { edge: false }); g.dot(0.11 * k, 0.225 * k + fl, 0.025 * k, '#8a5a34', { edge: false });
        }
    }
    function raccoon(g, q, t) {
        const k = q.size, col = '#7a7672', sw = q.moving ? Math.sin(q.phase * TAU) : 0, up = q.peek ?? 1;
        if (q.inBin) {
            // Only what is out of the bin: the lid on his head, the mask, two paws on the rim.
            if (up <= 0.02) return;
            const y = 0.02 + up * 0.3 * k;
            g.ell(0, y, 0.17 * k, 0.14 * k, col, {}); g.rect(-0.15 * k, y - 0.02 * k, 0.3 * k, 0.07 * k, '#1c1a1c', { edge: false });
            for (const dx of [-0.07, 0.07]) { g.dot(dx * k, y + 0.015 * k, 0.022 * k, '#f1ead6', { edge: false, emit: true }); g.poly([[dx * 1.6 * k - 0.04 * k, y + 0.1 * k], [dx * 1.6 * k + 0.04 * k, y + 0.1 * k], [dx * 1.8 * k, y + 0.2 * k]], col, { wob: 0 }); }
            g.dot(0, y - 0.06 * k, 0.03 * k, '#0c0a0c', { edge: false });
            for (const dx of [-0.2, 0.2]) g.dot(dx * k, -0.02 * k, 0.04 * k, '#3a3836', { edge: false });
            g.ell(0, y + 0.19 * k, 0.4, 0.07, '#7a8088', {});
            return;
        }
        for (const [lx, ph] of [[-0.2, 1], [-0.13, -1], [0.14, -1], [0.2, 1]]) g.line([[lx * k, 0.18 * k], [(lx + sw * ph * 0.06) * k, 0.02]], 0.07 * k, '#3a3836', { edge: false });
        g.line([[-0.24 * k, 0.24 * k], [-0.5 * k, 0.2 * k + sw * 0.02]], 0.13 * k, col, {});
        for (const f of [0.3, 0.55, 0.8]) g.line([[(-0.24 - 0.26 * f) * k, 0.3 * k], [(-0.24 - 0.26 * f) * k, 0.12 * k]], 0.04 * k, '#1c1a1c', { edge: false });
        g.ell(0, 0.26 * k, 0.28 * k, 0.17 * k, col, {});
        g.ell(0.28 * k, 0.33 * k, 0.15 * k, 0.12 * k, col, {}); g.rect(0.19 * k, 0.31 * k, 0.24 * k, 0.06 * k, '#1c1a1c', { edge: false });
        g.dot(0.33 * k, 0.34 * k, 0.02 * k, '#f1ead6', { edge: false, emit: true }); g.dot(0.43 * k, 0.29 * k, 0.025 * k, '#0c0a0c', { edge: false });
        g.poly([[0.2 * k, 0.4 * k], [0.24 * k, 0.5 * k], [0.29 * k, 0.42 * k]], col, { wob: 0 });
    }
    function rat(g, q) {
        const k = q.size, sw = Math.sin(q.phase * TAU);
        g.line([[-0.12 * k, 0.05 * k], [-0.3 * k, 0.04 * k + sw * 0.01], [-0.42 * k, 0.07 * k]], 0.018 * k, '#a08a8a', { edge: false });
        g.ell(0, 0.07 * k, 0.14 * k, 0.065 * k, '#5a5450', {}); g.ell(0.14 * k, 0.07 * k, 0.07 * k, 0.045 * k, '#5a5450', {}); g.dot(0.1 * k, 0.12 * k, 0.03 * k, '#7a6a66', { edge: false });
        g.dot(0.17 * k, 0.085 * k, 0.012 * k, '#0c0a0c', { edge: false, emit: true });
    }
    function robin(g, q, t) {
        const k = q.size, hop = q.jump || 0, fl = q.flying ? Math.sin(t * 30) * 0.08 * k : 0;
        g.line([[-0.05 * k, 0.07 * k + hop], [-0.14 * k, 0.04 * k + hop]], 0.035 * k, '#5a4a3a', { edge: false });
        g.ell(0, 0.08 * k + hop, 0.075 * k, 0.065 * k, '#6a5a44', {}); g.ell(0.03 * k, 0.07 * k + hop, 0.045 * k, 0.045 * k, '#e0562a', { edge: false });
        g.dot(0.06 * k, 0.14 * k + hop, 0.045 * k, '#6a5a44', {}); g.poly([[0.1 * k, 0.15 * k + hop], [0.15 * k, 0.14 * k + hop], [0.1 * k, 0.125 * k + hop]], '#3a2a1c', { wob: 0, edge: false });
        g.dot(0.075 * k, 0.15 * k + hop, 0.01 * k, '#0c0a0c', { edge: false, emit: true });
        if (q.flying) g.poly([[-0.04 * k, 0.1 * k + hop], [0.04 * k, 0.1 * k + hop], [-0.02 * k, 0.2 * k + hop + fl]], '#5a4a3a', { wob: 0 });
        else for (const dx of [-0.01, 0.03]) g.line([[dx * k, 0.03 * k + hop], [dx * k, hop]], 0.01 * k, '#3a2a1c', { edge: false });
    }
    function wheel(g, x, y, r, rot, col = '#3a2418') {
        const pts = [];
        for (let i = 0; i <= 14; i++) { const a = i / 14 * TAU; pts.push([x + Math.cos(a) * r, y + Math.sin(a) * r]); }
        for (let i = 0; i < 4; i++) { const a = rot + i / 4 * Math.PI; g.line([[x - Math.cos(a) * r, y - Math.sin(a) * r], [x + Math.cos(a) * r, y + Math.sin(a) * r]], r * 0.07, col, { edge: false, wob: 0 }); }
        g.line(pts, r * 0.13, col, { wob: 0, edge: false });
        g.dot(x, y, r * 0.14, '#8a6a2a', { edge: false });
    }
    function horse(g, x, h, t) {
        const col = h.col, tr = h.phase * TAU, up = Math.abs(Math.sin(tr)) * 0.04;
        for (const [lx, ph] of [[-0.55, 0], [-0.42, Math.PI], [0.42, Math.PI * 0.5], [0.55, Math.PI * 1.5]]) { const a = Math.sin(tr + ph), knee = [x + lx + a * 0.14, 0.52], foot = [x + lx + a * 0.3, 0.04 + Math.max(0, Math.cos(tr + ph)) * 0.12]; g.line([[x + lx, 1.0 + up], knee, foot], 0.11, col, { l: ph % 2 ? 0.8 : 1 }); g.dot(foot[0], foot[1], 0.07, '#1c1816', { edge: false }); }
        g.line([[x - 0.76, 1.3 + up], [x - 0.98, 1.0 + up], [x - 0.96 - Math.sin(tr) * 0.05, 0.6 + up]], 0.1, h.mane, {});
        g.ell(x, 1.2 + up, 0.82, 0.36, col, { mat: 'hide' });
        g.poly([[x + 0.5, 1.2 + up], [x + 0.76, 1.42 + up], [x + 1.12, 2.02 + up], [x + 0.8, 2.08 + up], [x + 0.36, 1.5 + up]], col, {});
        g.poly([[x + 0.84, 2.1 + up], [x + 1.14, 2.05 + up], [x + 1.42, 1.66 + up], [x + 1.3, 1.56 + up], [x + 0.92, 1.8 + up]], col, {});
        g.poly([[x + 0.9, 2.08 + up], [x + 0.95, 2.26 + up], [x + 1.02, 2.1 + up]], col, { wob: 0 });
        g.line([[x + 0.42, 1.52 + up], [x + 0.7, 1.9 + up], [x + 0.86, 2.1 + up]], 0.09, h.mane, { edge: false });
        g.dot(x + 1.16, 1.9 + up, 0.03, '#0c0a0c', { edge: false, emit: true });
        g.rect(x - 0.36, 1.14 + up, 0.66, 0.44, h.rug, { mat: 'cloth' }); g.rect(x - 0.36, 1.14 + up, 0.66, 0.07, '#e8c96a', { edge: false });
        g.line([[x + 0.56, 1.5 + up], [x + 0.36, 1.1 + up]], 0.05, '#3a2418', { edge: false });
        if (h.bells) for (let i = 0; i < 4; i++) g.dot(x + 0.38 + i * 0.05, 1.18 + i * 0.09 + up, 0.035, '#e8c96a', { edge: false, emit: true });
        if (Math.sin(t * 2 + h.seed) > 0.6) g.glow(x + 1.5, 1.6 + up, 0.5, '#dfe6f6', 0.35);                                // breath
    }
    // v: { kind, phase (wheels), horse: {...}, load, seed }
    function vehicle(g, v, t) {
        const rot = -v.roll, D = '#1c1f24';
        const driver = (x, y, hatKind = 'top', coat = '#2a2a34') => { g.ctx.save(); g.ctx.translate(x, y); person(g, { size: 0.8, coat, legs: coat, skin: '#e8b890', scarf: '#b3261e', hat: hatKind, hatCol: '#3a3a44', long: true, seed: v.seed, phase: 0, moving: false }, t); g.ctx.restore(); };
        if (v.kind === 'cab') {
            g.line([[1.5, 0.95], [3.6, 1.2]], 0.06, '#3a2418', { edge: false });
            horse(g, 3.4, v.horse, t);
            g.poly([[0.1, 0.62], [1.55, 0.62], [1.7, 1.2], [1.55, 2.2], [0.25, 2.2], [0.1, 1.5]], v.col, { mat: 'wood' });
            g.rect(0.6, 1.35, 0.75, 0.6, '#ffd27a', { emit: true }); g.line([[0.98, 1.35], [0.98, 1.95]], 0.04, v.col, { edge: false });
            g.rect(0.2, 2.2, 1.4, 0.08, D, {}); HumbugArt.snowCap(g, 0.2, 2.28, 1.4, 0.1);
            driver(-0.15, 1.75);
            g.rect(-0.3, 1.6, 0.5, 0.14, D, {});
            wheel(g, 0.85, 0.72, 0.72, rot);
            g.rect(1.6, 1.8, 0.14, 0.2, '#fff2c8', { emit: true }); g.glow(1.67, 1.9, 0.9, '#ffc070', 0.8);
        } else if (v.kind === 'cart' || v.kind === 'dray') {
            g.line([[2.3, 0.9], [4.2, 1.2]], 0.06, '#3a2418', { edge: false });
            horse(g, 4.0, v.horse, t);
            g.rect(-0.5, 0.78, 2.9, 0.2, '#6a4a2a', { mat: 'wood' }); g.rect(-0.5, 0.98, 0.1, 0.5, '#6a4a2a', {}); g.rect(2.3, 0.98, 0.1, 0.5, '#6a4a2a', {});
            if (v.load === 'barrels') { for (const x of [-0.05, 0.7, 1.45]) HumbugArt.barrel(g, x, 0.98, 0.9); HumbugArt.barrel(g, 0.33, 1.78, 0.85); }
            else if (v.load === 'coal') for (const x of [-0.1, 0.5, 1.1, 1.6]) g.ell(x, 1.25, 0.34, 0.3, '#2a2a30', {});
            else if (v.load === 'firs') for (let i = 0; i < 5; i++) { g.ctx.save(); g.ctx.translate(-0.2 + i * 0.3, 1.0 + (i % 2) * 0.1); g.ctx.rotate(-1.2 + i * 0.05); HumbugArt.fir(g, 0, 0, 1.9, { seed: v.seed + i, slim: true, cut: true }); g.ctx.restore(); }
            else HumbugArt.presents(g, 0.9, 0.98, 6, L.rng(v.seed), 0.9);
            driver(1.85, 1.0, 'cap', '#5a4a3a');
            wheel(g, -0.05, 0.55, 0.55, rot); wheel(g, 1.85, 0.55, 0.55, rot);
        } else if (v.kind === 'bus') {
            for (const hx of [5.5, 5.9]) { g.line([[3.7, 0.95], [hx + 0.2, 1.2]], 0.06, '#3a2418', { edge: false }); horse(g, hx, { ...v.horse, phase: v.horse.phase + (hx > 5.6 ? 0.2 : 0) }, t); }
            g.rect(-0.7, 0.7, 4.4, 1.75, v.col, { mat: 'wood' }); g.rect(-0.7, 2.0, 4.4, 0.38, '#f1ead6', {});
            g.text('HUMBUG LANE · THE SQUARE', 1.5, 2.1, 0.22, '#2a2420', { maxW: 4 });
            for (let i = 0; i < 5; i++) g.rect(-0.45 + i * 0.82, 1.1, 0.62, 0.75, '#ffd27a', { emit: true });
            for (let i = 0; i < 4; i++) g.dot(-0.1 + i * 0.82, 1.32, 0.13, '#3a2a20', { edge: false, emit: true });
            g.rect(-0.8, 2.45, 4.6, 0.09, D, {}); g.line([[-0.7, 2.9], [3.4, 2.9]], 0.04, D, { edge: false });
            for (let i = 0; i < 3; i++) { g.ctx.save(); g.ctx.translate(0.2 + i * 1.05, 2.1); person(g, { size: 0.78, coat: COATS[(v.seed + i) % COATS.length], legs: '#2a2a34', skin: SKIN[(v.seed + i) % SKIN.length], scarf: SCARVES[(v.seed + i) % SCARVES.length], hat: ['top', 'bobble', 'bowler'][i], hatCol: '#b3261e', long: true, seed: v.seed + i, phase: 0, moving: false, wave: v.cheer > 0 }, t); g.ctx.restore(); }
            driver(3.45, 1.95);
            wheel(g, 0.1, 0.5, 0.5, rot, '#8a2a1e'); wheel(g, 2.9, 0.62, 0.62, rot, '#8a2a1e');
            g.glow(3.75, 1.5, 1.2, '#ffc070', 0.7);
            HumbugArt.wreath(g, -0.72, 1.5, 0.3, g.r);
        } else if (v.kind === 'sleigh') {
            g.line([[2.0, 0.8], [3.3, 1.2]], 0.05, '#3a2418', { edge: false });
            horse(g, 3.1, { ...v.horse, bells: true }, t);
            g.line([[-0.5, 0.42], [-0.3, 0.06], [2.0, 0.06], [2.4, 0.3], [2.3, 0.62]], 0.07, '#c89a1f', {});
            g.poly([[-0.4, 0.3], [1.9, 0.3], [2.25, 0.95], [1.7, 1.05], [1.5, 0.8], [0.1, 0.8], [-0.2, 1.45], [-0.55, 1.4]], '#b3261e', { mat: 'wood' });
            for (let i = 0; i < 2; i++) { g.ctx.save(); g.ctx.translate(0.45 + i * 0.6, 0.35); person(g, { size: 0.82, coat: COATS[(v.seed + i * 3) % COATS.length], legs: '#2a2a34', skin: SKIN[(v.seed + i) % SKIN.length], scarf: SCARVES[(v.seed + i) % SCARVES.length], hat: i ? 'top' : 'bobble', hatCol: '#1f6a3a', bonnet: false, long: true, seed: v.seed + i, phase: 0, moving: false, wave: v.cheer > 0 && i === 0 }, t); g.ctx.restore(); }
            g.rect(0.1, 0.62, 1.5, 0.36, '#1f6a3a', { mat: 'cloth' });
            g.rect(2.05, 1.0, 0.12, 0.18, '#fff2c8', { emit: true }); g.glow(2.1, 1.1, 0.9, '#ffc070', 0.8);
        } else if (v.kind === 'barrow') {
            g.poly([[0.5, 0.5], [1.9, 0.5], [2.1, 1.0], [0.4, 1.0]], '#7a5030', { mat: 'wood' }); g.line([[0.5, 0.95], [-0.25, 0.95]], 0.06, '#7a5030', {});
            wheel(g, 1.6, 0.42, 0.42, rot);
            g.rect(0.9, 1.0, 0.7, 0.42, '#23252e', {}); g.rect(0.93, 1.34, 0.64, 0.1, '#ff7a2a', { emit: true }); g.glow(1.25, 1.4, 1.2, '#ff8a3a', 0.9);
            g.ctx.save(); g.ctx.translate(-0.45, 0); person(g, { ...v.pusher, phase: v.roll * 0.25, moving: true }, t); g.ctx.restore();
        }
    }
    function note(g, x, y, s, col) { g.ell(x, y, 0.07 * s, 0.05 * s, col, { edge: false, emit: true }); g.line([[x + 0.06 * s, y], [x + 0.06 * s, y + 0.26 * s], [x + 0.16 * s, y + 0.2 * s]], 0.022 * s, col, { edge: false, emit: true, wob: 0 }); }
    function heart(g, x, y, s) { g.dot(x - 0.05 * s, y + 0.04 * s, 0.062 * s, '#d8281e', { edge: false, emit: true }); g.dot(x + 0.05 * s, y + 0.04 * s, 0.062 * s, '#d8281e', { edge: false, emit: true }); g.poly([[x - 0.105 * s, y + 0.02 * s], [x + 0.105 * s, y + 0.02 * s], [x, y - 0.12 * s]], '#d8281e', { edge: false, emit: true, wob: 0 }); }

    // Everybody is drawn larger than life, as in a picture-book: the street is tall and they are the point of it.
    const big = e => !e.kind ? 1 : e.kind === 'vehicle' ? 1.15 : e.kind === 'person' ? (e.skater ? 1 : 1.3) : e.kind === 'robin' ? 1.2 : 1.45;

    // ---- The company ------------------------------------------------------------------
    function newPerson(r, kind) {
        const child = kind === 'child', lady = kind === 'lady' || (kind === 'walker' && r.chance(0.45));
        const p = { kind: 'person', size: child ? r.range(0.62, 0.74) : r.range(0.94, 1.06), coat: r.pick(COATS), legs: r.pick(['#2a2a34', '#3a3028', '#22262e']), skin: r.pick(SKIN), scarf: r.pick(SCARVES), seed: r.int(1, 1e6),
            hat: lady ? null : child ? r.pick(['bobble', 'cap', 'bobble']) : r.pick(['top', 'top', 'bowler', 'cap', 'bobble']), hatCol: r.pick(['#b3261e', '#1f6a3a', '#22438a', '#6a5a3a', '#c89a1f']),
            skirt: lady, bonnet: lady, long: r.chance(0.6), cape: lady && r.chance(0.5), carry: r.pick([null, null, 'parcels', 'parcels', 'basket', null, child ? 'sled' : 'tree', null]), pcol: r.pick(L.PRESENTS), phase: r(), v: (child ? 1.25 : 1.0) * r.range(0.8, 1.35), h: 1.7 };
        if (kind === 'constable') Object.assign(p, { hat: 'helmet', coat: '#1c2440', legs: '#1c2440', skirt: false, bonnet: false, cape: true, carry: 'lantern', scarf: null, v: 0.75, long: true });
        if (kind === 'lamplighter') Object.assign(p, { hat: 'cap', coat: '#4a3a2a', skirt: false, bonnet: false, cape: false, carry: 'pole', v: 1.5 });
        if (kind === 'father') Object.assign(p, { hat: 'santa', coat: '#1f6a3a', legs: '#3a2418', skirt: false, bonnet: false, cape: true, beard: true, carry: 'parcels', scarf: '#f1ead6', size: 1.12, v: 0.85, long: true });
        p.h = 1.75 * p.size;
        return p;
    }

    class Cast {
        constructor(m) {
            this.m = m; this.r = L.rng(m.seed + 99);
            this.ents = []; this.fx = []; this.pub = new Map(); this.rings = [];
            this.nextCar = 3; this.nextRat = 14; this.t = 0;
            this.seeded = false;
        }
        // The settings changed: let the numbers find their own way there.
        settle() { const c = this.m.config; if (!c.carolers) this.ents = this.ents.filter(e => !e.choir); if (!(c.cats > 0)) this.ents = this.ents.filter(e => e.kind !== 'cat'); for (const e of this.ents) if (e.kind === 'cat') e.size = (c.catSize || 1) * (e.k0 || 1.05); if (!(c.squirrels > 0)) this.ents = this.ents.filter(e => e.kind !== 'squirrel'); if (!(c.bandits > 0)) this.ents = this.ents.filter(e => e.kind !== 'raccoon' && e.kind !== 'rat'); if (!c.robins) this.ents = this.ents.filter(e => e.kind !== 'robin'); }
        view() { const m = this.m, a = m.camNow(); return [a, a + m.F.view]; }
        density() { return 0.45 + 0.55 * this.m.density(); }

        // ---- Who arrives ----------------------------------------------------------
        walker(x, dir) {
            const r = this.r, p = r();
            const kind = p < 0.05 ? 'constable' : p < 0.09 ? 'lamplighter' : p < 0.11 ? 'father' : p < 0.25 ? 'child' : 'walker';
            const e = newPerson(r, kind);
            e.x = x; e.dir = dir; e.z = r.range(G.pave0 + 0.05, G.pave1 - 0.05); e.moving = true;
            this.ents.push(e);
            const c = this.m.config, dogs = this.ents.filter(d => d.kind === 'dog').length;
            if (kind === 'walker' && dogs < c.dogs && r.chance(0.5)) this.ents.push({ kind: 'dog', lead: e, x: x + dir * 0.9, z: e.z - 0.12, dir, size: r.range(0.75, 1.15), coat: r.pick(DOGS), collar: r.pick(SCARVES), coatOn: r.chance(0.3) ? r.pick(['#b3261e', '#1f6a3a']) : null, seed: r.int(1, 1e6), phase: r(), moving: true, v: e.v, h: 0.7 });
            return e;
        }
        car(x, dir) {
            const r = this.r, kind = r.pick(['cab', 'cab', 'cart', 'dray', 'bus', 'sleigh', 'cart', 'barrow']);
            const v = { kind: 'vehicle', sub: kind === 'dray' ? 'cart' : kind, x, dir, z: dir > 0 ? r.range(G.road0 + 0.35, G.road0 + 0.8) : r.range(G.road1 - 0.9, G.road1 - 0.4), v: kind === 'barrow' ? 0.8 : kind === 'bus' ? 2.3 : r.range(2.4, 3.6), roll: 0, seed: r.int(1, 1e6),
                col: r.pick(['#1c1f24', '#1f4a38', '#6e1f1f', '#22335a', '#8a2a1e']), load: kind === 'dray' ? 'barrels' : r.pick(['coal', 'firs', 'presents', 'barrels']), cheer: 0,
                horse: { col: r.pick(['#5a3a24', '#2a2422', '#8a6a4a', '#d8d2c4', '#6a4a34']), mane: r.pick(['#1c1816', '#3a2a20', '#e8e0d0']), rug: r.pick(['#b3261e', '#1f6a3a', '#22438a']), phase: r(), seed: r.int(1, 99), bells: r.chance(0.4) }, h: 2.3, len: kind === 'bus' ? 7.4 : kind === 'barrow' ? 2.2 : 5 };
            if (kind === 'barrow') v.pusher = newPerson(r, 'walker'), v.pusher.skirt = false, v.pusher.bonnet = false, v.pusher.hat = 'cap', v.pusher.carry = null;
            this.ents.push(v);
        }
        // (They belong to the lot or the lamp they stand by, and go when it does.)
        choir(x, home) {
            const r = this.r, n = r.int(3, 5);
            for (let i = 0; i < n; i++) { const e = newPerson(r, i === n - 1 ? 'child' : 'walker'); Object.assign(e, { x: x + (i - (n - 1) / 2) * 0.62, z: G.pave1 - 0.08 - (i % 2) * 0.16, dir: 1, moving: false, choir: true, sing: true, carry: i === 0 ? 'lantern' : 'book', loud: 0, ...home }); this.ents.push(e); }
        }
        // What lives at a lot: cats on its sills, a squirrel on its wall, the raccoon in its bin, carollers by its tree, skaters on its pond.
        populate(it) {
            const r = this.r, c = this.m.config, s = it.s, base = G.base;
            for (const p of s.perches) {
                const at = { x: s.x + p.x, y: p.y, z: base, lot: s.i };
                if (p.kind === 'bin') { if (c.bandits > 0 && r.chance(0.45 * c.bandits)) this.ents.push({ kind: 'raccoon', ...at, y: p.y - 0.12, inBin: true, peek: 0, want: 0, size: 1, seed: r.int(1, 1e6), next: r.range(1, 5), dir: 1, h: 0.5 }); continue; }
                if ((p.kind === 'wall' || p.kind === 'eave') && c.squirrels > 0 && r.chance(c.squirrels / 14)) { this.ents.push({ kind: 'squirrel', ...at, x0: s.x + 0.4, x1: s.x + s.w - 0.4, size: r.range(0.9, 1.15), red: r.chance(0.5), seed: r.int(1, 1e6), phase: 0, dir: r.chance(0.5) ? 1 : -1, next: r.range(2, 8), h: 0.4, range: p.kind === 'wall' || s.roof?.kind === 'parapet' || s.roof?.kind === 'eaves' }); continue; }
                if (c.cats > 0 && r.chance(c.cats / 26 * (p.kind === 'eave' ? 0.4 : 1))) this.ents.push({ kind: 'cat', ...at, home: { ...at }, pose: r.pick(['sit', 'sit', 'loaf', 'groom']), k0: (this.k0 = r.range(0.95, 1.2)), size: (c.catSize || 1) * this.k0, coat: r.pick(CATS), seed: r.int(1, 1e6), phase: 0, dir: r.chance(0.5) ? 1 : -1, next: r.range(4, 16), h: 0.5 });
            }
            if (s.carols && c.carolers) this.choir(s.x + s.carols.x, { lot: s.i });
            if (s.pond) for (let i = 0; i < s.skaters; i++) { const e = newPerson(r, i === 0 ? 'child' : 'walker'); Object.assign(e, { skater: true, lot: s.i, pond: { x: s.x + s.pond.x, y: s.pond.y, rx: s.pond.rx * 0.82, ry: s.pond.ry * 0.6 }, a: r() * TAU, w: r.range(0.25, 0.5) * (r.chance(0.5) ? 1 : -1), carry: null, moving: true, z: base, size: e.size * 0.82 }); this.ents.push(e); }
            if (s.kind === 'pub') { this.pub.set(s.i, { cheer: 0 }); if (r.chance(0.6)) { const e = newPerson(r, 'walker'); Object.assign(e, { x: s.x + s.door.x + s.door.w + 1.1, z: G.pave1 - 0.05, dir: -1, moving: false, carry: 'fiddle', skirt: false, bonnet: false, hat: 'cap', fiddler: true, lot: s.i, sing: true }); this.ents.push(e); } }
            if (typeof HumbugPlaces !== 'undefined' && HumbugPlaces.POP[s.kind]) HumbugPlaces.POP[s.kind](this, s);
            if (s.kind === 'square' && r.chance(0.9)) for (let i = 0; i < 2; i++) { const e = newPerson(r, 'walker'); Object.assign(e, { x: s.x + s.tree.x + (i ? 2.6 : -2.9) + r.range(-0.4, 0.4), z: G.pave1 - 0.02, dir: i ? -1 : 1, moving: false, carry: i ? 'mug' : null, lot: s.i, idle: true }); this.ents.push(e); }
        }
        lampLife(it) { const r = this.r, c = this.m.config; if (c.robins && r.chance(0.3)) this.ents.push({ kind: 'robin', x: it.x + r.range(-0.2, 0.2), y: 4.12, z: G.kerb, lamp: it.s.i, size: 1.25, seed: r.int(1, 1e6), next: r.range(2, 6), dir: r.chance(0.5) ? 1 : -1, h: 0.25 }); if (c.carolers && it.s.i % 5 === 0 && !this.ents.some(e => e.choir && Math.abs(e.x - it.x) < 30)) this.choir(it.x + 1.4, { lamp: it.s.i }); }

        // ---- A step -----------------------------------------------------------------
        update(dt) {
            const m = this.m, c = m.config, r = this.r, [a, b] = this.view(), sp = m.camSpeed || 0;
            this.t += dt;
            const lots = m.items.lot, lamps = m.items.lamp;
            if (lots) for (const it of lots.values()) { if (!it.peopled) { it.peopled = true; this.populate(it); } if (it.ring) it.ring = Math.max(0, it.ring - dt * 0.25); }
            if (lamps) for (const it of lamps.values()) if (!it.peopled) { it.peopled = true; this.lampLife(it); }
            // Walkers: so many to the view. Whoever would stand still against the street comes in at the side they would cross from.
            const want = Math.round(m.F.view / 5.5 * c.people * this.density()), walkers = this.ents.filter(e => e.kind === 'person' && e.moving && !e.skater).length;
            if (!this.seeded) { this.seeded = true; for (let i = 0; i < want; i++) this.walker(lerp(a, b, r()), r.chance(0.5) ? 1 : -1); if (c.traffic > 0) this.car(lerp(a, b, r.range(0.2, 0.8)), r.chance(0.5) ? 1 : -1); }
            else if (walkers < want && r.chance(dt * 1.2)) { const dir = r.chance(0.55) ? 1 : -1, e = this.walker(0, dir); if (Math.abs(e.v * dir - sp) < 0.25) e.v += 0.4; e.x = e.v * dir - sp > 0 ? a - 1.5 : b + 1.5; for (const d of this.ents) if (d.lead === e) d.x = e.x + dir * 0.9; }
            if (c.traffic > 0) { this.nextCar -= dt * c.traffic; if (this.nextCar <= 0 && this.ents.filter(e => e.kind === 'vehicle').length < 3) { this.nextCar = r.range(9, 22); const dir = r.chance(0.6) ? 1 : -1; this.car(0, dir); const v = this.ents[this.ents.length - 1]; if (Math.abs(v.v * dir - sp) < 0.5) v.v += 1; const out = v.len * 1.2 + 2; v.x = v.v * dir - sp > 0 ? a - (dir > 0 ? out : 2) : b + (dir < 0 ? out : 2); } }
            if (c.bandits > 0) { this.nextRat -= dt * c.bandits; if (this.nextRat <= 0) { this.nextRat = r.range(16, 40); const dir = r.chance(0.5) ? 1 : -1; this.ents.push({ kind: 'rat', x: dir > 0 ? a - 0.5 : b + 0.5, z: G.base - 0.04, y: 0, dir, v: r.range(2.6, 3.6) + Math.abs(sp), size: 1.2, phase: 0, seed: r.int(1, 1e6), h: 0.2, pause: r.range(1, 4) }); } }
            for (let i = this.ents.length - 1; i >= 0; i--) {
                const e = this.ents[i];
                this[e.kind](e, dt, a, b);
                if (e.jumpV !== undefined) { e.jump = (e.jump || 0) + e.jumpV * dt; e.jumpV -= 9 * dt; if (e.jump <= 0) { e.jump = 0; e.jumpV = undefined; } }
                const gone = e.lot !== undefined ? !lots || !lots.has(e.lot) : e.lamp !== undefined ? !lamps || !lamps.has(e.lamp) : e.x < a - 14 || e.x > b + 14;
                if (gone || e.dead) this.ents.splice(i, 1);
            }
            for (let i = this.fx.length - 1; i >= 0; i--) { const f = this.fx[i]; f.age += dt; if (f.age > f.life) this.fx.splice(i, 1); }
            for (let i = this.rings.length - 1; i >= 0; i--) { this.rings[i].age += dt; if (this.rings[i].age > 2.2) this.rings.splice(i, 1); }
            for (const p of this.pub.values()) p.cheer = Math.max(0, p.cheer - dt * 0.4);
            for (const k of this.pub.keys()) if (!lots || !lots.has(k)) this.pub.delete(k);
        }
        person(e, dt) {
            if (e.skater) { const p = e.pond; e.a += e.w * dt; e.x = p.x + Math.cos(e.a) * p.rx; e.y = p.y + Math.sin(e.a) * p.ry - 0.05; e.dir = -Math.sin(e.a) * Math.sign(e.w) >= 0 ? 1 : -1; e.phase += dt * 0.6; return; }
            if (e.choir) { e.loud = Math.max(0, (e.loud || 0) - dt * 0.2); if (this.r.chance(dt * (0.25 + e.loud * 2.5))) this.fx.push({ kind: 'note', x: e.x + this.r.range(-0.3, 0.3), z: e.z, y: 1.9, age: 0, life: 2.6, sway: this.r() * 6, col: this.r.pick(['#fff2c8', '#ffd27a', '#ffffff']) }); return; }
            if (e.fiddler && this.r.chance(dt * 0.5)) this.fx.push({ kind: 'note', x: e.x, z: e.z, y: 1.8, age: 0, life: 2.4, sway: this.r() * 6, col: '#ffd27a' });
            if (e.wave) e.wave = Math.max(0, e.wave - dt);
            if (e.hop && e.jumpV === undefined && this.r.chance(dt * 0.35)) e.jumpV = 2.2;          // children who cannot keep still
            if (!e.moving) return;
            if (e.stop > 0) { e.stop -= dt; return; }
            e.x += e.dir * e.v * dt; e.phase += dt * e.v * 0.85 / e.size;
        }
        dog(e, dt) {
            if (e.sit) { e.moving = false; if (e.happy) e.happy = Math.max(0, e.happy - dt); return; }
            if (e.lead) { const want = e.lead.x + e.lead.dir * (0.95 + Math.sin(this.t * 0.7 + e.seed) * 0.25); e.x += clamp(want - e.x, -3 * dt, 3 * dt); e.dir = e.lead.dir; e.moving = e.lead.moving && !(e.lead.stop > 0); if (!this.ents.includes(e.lead)) e.lead = null; }
            else { e.x += e.dir * (e.v || 1.6) * dt; e.moving = true; }
            if (e.moving) e.phase += dt * 2.6;
            if (e.happy) e.happy = Math.max(0, e.happy - dt);
        }
        cat(e, dt) {
            e.next -= dt;
            if (e.pose === 'walk') {
                e.phase += dt * 2.4; e.x += e.dir * 0.9 * dt;
                if ((e.target.x - e.x) * e.dir <= 0) { e.x = e.target.x; e.y = e.target.y; e.z = G.base; e.pose = this.r.pick(['sit', 'groom', 'loaf']); e.next = this.r.range(6, 20); e.jumpV = 2.2; }
            } else if (e.next <= 0) {
                // Down, along the foot of the wall, and up at another place of this lot's or the next's.
                const lot = this.m.items.lot?.get(e.lot), s = lot && lot.s, spots = s ? s.perches.filter(p => p.kind !== 'bin' && Math.abs(s.x + p.x - e.x) > 0.8) : [];
                if (spots.length && this.r.chance(0.6)) { const p = this.r.pick(spots); e.target = { x: s.x + p.x, y: p.y }; e.dir = e.target.x > e.x ? 1 : -1; e.pose = 'walk'; e.y = 0; e.z = G.base - 0.05; e.jumpV = 1.2; }
                else { e.pose = this.r.pick(['sit', 'groom', 'loaf', 'sit']); e.next = this.r.range(5, 18); }
            }
        }
        squirrel(e, dt) {
            e.next -= dt;
            if (e.moving) { e.phase += dt * 5; e.x += e.dir * 2.6 * dt; if ((e.tx - e.x) * e.dir <= 0) { e.x = e.tx; e.moving = false; e.next = this.r.range(2, 9); } }
            else if (e.next <= 0 && e.range) { e.tx = this.r.range(e.x0, e.x1); e.dir = e.tx > e.x ? 1 : -1; e.moving = true; }
            else if (e.next <= 0) e.next = this.r.range(2, 9), e.dir = -e.dir;
        }
        raccoon(e, dt) {
            e.next -= dt;
            if (e.next <= 0) { e.want = e.want ? 0 : 1; e.next = e.want ? this.r.range(2.5, 7) : this.r.range(3, 10); }
            e.peek += clamp(e.want - e.peek, -dt * 5, dt * 2.5);
        }
        rat(e, dt) { if (e.pause > 0) { e.pause -= dt; if (e.pause < 0.6 && e.pause > 0) return; } e.x += e.dir * e.v * dt; e.phase += dt * 7; }
        robin(e, dt) {
            e.next -= dt;
            if (e.flying) { e.fly += dt; e.x += e.dir * 3 * dt; e.y += (e.fly < 0.8 ? 2.2 : -2.2) * dt; if (e.fly > 1.6) { e.flying = false; e.y = 4.12; e.x = e.home; } }
            else if (e.next <= 0) { e.next = this.r.range(1.5, 5); e.jumpV = 1.1; e.dir = -e.dir; }
        }
        vehicle(e, dt) { e.x += e.dir * e.v * dt; e.roll += e.v * dt / 0.6; e.horse.phase += dt * e.v * 0.55; e.cheer = Math.max(0, e.cheer - dt); }

        // ---- Drawing ----------------------------------------------------------------
        pen(ctx) { const c = this.m.config; return HumbugPens.live(c.style, c.hour, ctx, { seed: 1 }); }
        // The warm light on whoever stands near a lamp.
        warmth(x) { let k = 0; const lamps = this.m.items.lamp; if (lamps) for (const it of lamps.values()) { const d = Math.abs(it.x - x); if (d < 4.5) k = Math.max(k, (1 - d / 4.5) * 0.5); } return k; }
        place(ctx, g, e, fn) {
            const m = this.m, F = m.F, wallside = e.z >= G.base, sc = (wallside ? 1 : L.laneScale(e.z)) * big(e), k = F.ppm * sc;
            const x = (e.x - m.camNow()) * F.ppm, y = F.y(wallside ? G.base : e.z) - (e.y || 0) * F.ppm;
            if (x < -10 * k || x > F.W + 10 * k) return;
            ctx.save(); ctx.translate(x, y); ctx.scale(k * (e.dir < 0 ? -1 : 1), -k);
            g.ppm = k; g.warmth = this.warmth(e.x); g.seed((e.seed || 1) % 9973 + Math.floor(this.t * 5) * 31);
            fn();
            ctx.restore();
        }
        one(ctx, g, e) {
            const t = this.t;
            this.place(ctx, g, e, () => {
                if (e.kind === 'person') { if (e.skater) e.moving = true; if (g.figure) g.figure(e, t); else person(g, e, t); }
                else if (e.kind === 'vehicle') vehicle(g, { ...e, kind: e.sub }, t);
                else if (e.kind === 'cat') cat(g, e, t);
                else if (e.kind === 'dog') { dog(g, e, t); }
                else if (e.kind === 'squirrel') squirrel(g, e, t);
                else if (e.kind === 'raccoon') raccoon(g, e, t);
                else if (e.kind === 'rat') rat(g, e);
                else if (e.kind === 'robin') robin(g, e, t);
            });
            if (e.kind === 'dog' && e.lead) this.place(ctx, g, { ...e.lead, seed: 3 }, () => { const dx = (e.x - e.lead.x) * e.lead.dir; g.line([[0.2, 0.95 * e.lead.size], [dx + 0.3 * e.size, 0.55 * e.size]], 0.018, '#3a2418', { edge: false, wob: 0 }); });
        }
        // Whoever is on the wall's side of the pavement: on sills, in the park, in the tavern's windows; the clock's hands, the bell.
        drawBehind(ctx) {
            const g = this.pen(ctx), m = this.m, t = this.t, lots = m.items.lot;
            if (lots) for (const it of lots.values()) {
                const s = it.s, at = { x: s.x, z: G.base, y: 0, dir: 1, seed: s.i + 7 };
                if (s.kind === 'pub') this.place(ctx, g, at, () => { const p = this.pub.get(s.i) || { cheer: 0 }; s.windows.forEach((w, i) => { if (w.kind !== 'bow' || it.fade[i] < 0.5) return; for (let k = 0; k < 2; k++) { const up = Math.max(0, Math.sin(t * (1.1 + k * 0.4) + i * 2 + k)) * (0.25 + p.cheer), x = w.x + w.w * (0.3 + k * 0.4), y = w.y + 0.05; g.rect(x - 0.2, y, 0.4, 0.62, '#3a2418', { edge: false, emit: true }); g.dot(x, y + 0.76, 0.15, '#3a2418', { edge: false, emit: true }); g.line([[x + 0.12, y + 0.5], [x + 0.32, y + 0.55 + up * 0.5]], 0.09, '#3a2418', { edge: false, emit: true }); g.rect(x + 0.27, y + 0.55 + up * 0.5, 0.12, 0.15, '#5a3418', { edge: false, emit: true }); } }); });
                if (s.clock) this.place(ctx, g, at, () => { const h = L.hands(m.host.now()), c = s.clock; g.line([[c.x, c.y], [c.x + Math.sin(h.hour) * c.r * 0.5, c.y + Math.cos(h.hour) * c.r * 0.5]], 0.11, '#1c1816', { edge: false, emit: true, wob: 0 }); g.line([[c.x, c.y], [c.x + Math.sin(h.minute) * c.r * 0.78, c.y + Math.cos(h.minute) * c.r * 0.78]], 0.07, '#1c1816', { edge: false, emit: true, wob: 0 }); g.dot(c.x, c.y, 0.08, '#1c1816', { edge: false, emit: true }); const sw = Math.sin(t * 5) * (it.ring || 0) * 0.5; if (it.ring) { g.ctx.save(); g.ctx.translate(s.bell.x, s.bell.y + 0.9); g.ctx.rotate(sw); g.poly([[-0.34, -0.8], [0.34, -0.8], [0.22, -0.2], [-0.22, -0.2]], '#c89a1f', { emit: true }); g.dot(0, -0.86, 0.08, '#8a6a1a', { emit: true, edge: false }); g.ctx.restore(); } });
                if (it.wave) for (const [i, until] of it.wave) { if (t > until) { it.wave.delete(i); continue; } const w = s.windows[i]; if (w && it.fade[i] > 0.5) this.place(ctx, g, at, () => { const x = w.x + w.w / 2, y = w.y; g.rect(x - 0.2, y, 0.4, 0.5, '#3a2a30', { edge: false, emit: true }); g.dot(x, y + 0.64, 0.15, '#3a2a30', { edge: false, emit: true }); g.line([[x + 0.15, y + 0.4], [x + 0.36, y + 0.72 + Math.sin(t * 10) * 0.08]], 0.08, '#3a2a30', { edge: false, emit: true }); }); }
                const P = typeof HumbugPlaces !== 'undefined' ? HumbugPlaces : null, live = P && (P.LIVE[s.kind] || (s.shop && P.LIVE_SHOP[s.shop.type]));
                if (live) this.place(ctx, g, at, () => live(g, s, it, t));
                if (it.open > t && s.door && s.door.kind !== 'none') this.place(ctx, g, at, () => { const d = s.door, y = (d.steps || 0) * 0.18; g.rect(d.x + 0.04, y, d.w * 0.86, d.h - 0.04, '#ffd27a', { emit: true, edge: false }); g.rect(d.x + d.w * 0.82, y, d.w * 0.22, d.h, d.col, { l: 0.8 }); g.glow(d.x + d.w / 2, y + 1, 2.6, '#ffc070', 0.8); });
            }
            for (const r of this.rings) this.place(ctx, g, { x: r.x, z: G.base, y: r.y, dir: 1 }, () => { const k = r.age / 2.2; g.glow(0, 0, 1 + k * 7, '#ffe9b0', (1 - k) * 0.5); });
            for (const e of this.ents) if (e.z >= G.base) this.one(ctx, g, e);
        }
        // The pavement and the road, far lane to near, the kerb's lamps where they stand.
        draw(ctx) {
            const g = this.pen(ctx), m = this.m, list = this.ents.filter(e => e.z < G.base), lamps = m.items.lamp;
            if (lamps) for (const it of lamps.values()) list.push({ lampItem: it, z: G.kerb });
            list.sort((p, q) => q.z - p.z);
            for (const e of list) if (e.lampItem) m.lamp(ctx, e.lampItem); else this.one(ctx, g, e);
            const FX = typeof HumbugPlaces !== 'undefined' ? HumbugPlaces.FX : {};
            for (const f of this.fx) if (FX[f.kind] && f.age >= 0) this.place(ctx, g, { kind: 'fx', x: f.x, z: f.z, y: f.y, dir: 1, seed: 5 }, () => FX[f.kind](g, f, this.t));
            for (const f of this.fx) if (!FX[f.kind]) this.place(ctx, g, { kind: 'fx', x: f.x, z: f.z, y: f.y + f.age * (f.kind === 'heart' ? 0.5 : 0.42), dir: 1, seed: 5 }, () => { const a = Math.sin(Math.min(1, f.age / f.life * 5) * 1.57) * (1 - (f.age / f.life) ** 2); ctx.globalAlpha = clamp(a); const sx = Math.sin(f.age * 2.2 + (f.sway || 0)) * 0.14; if (f.kind === 'note') note(g, sx, 0, 1.25, f.col); else if (f.kind === 'heart') heart(g, sx * 0.5, 0, 1.5); else if (f.kind === 'zap') { for (let i = 0; i < 3; i++) g.line([[0.15 + i * 0.12, 0.1 + i * 0.05], [0.3 + i * 0.16, 0.2 + i * 0.12]], 0.035, '#fff2c8', { edge: false, emit: true, wob: 0 }); } else if (f.kind === 'puff') { g.glow(0, 0, 0.3 + f.age * 0.8, '#ffffff', 0.8); } ctx.globalAlpha = 1; });
        }

        // ---- Hands ------------------------------------------------------------------
        tap(px, py) {
            const m = this.m, F = m.F;
            let best = null, bd = Infinity;
            for (const e of this.ents) {
                const wallside = e.z >= G.base, sc = (wallside ? 1 : L.laneScale(e.z)) * big(e), x = (e.x - m.camNow()) * F.ppm, h = (e.h || 0.5) * F.ppm * sc;
                const y = F.y(wallside ? G.base : e.z) - (e.y || 0) * F.ppm - h / 2, wide = e.kind === 'vehicle' ? e.len * F.ppm * sc / 2 : h * 0.5 + 12;
                const dx = Math.abs(px - x - (e.kind === 'vehicle' ? e.dir * wide * 0.6 : 0)), dy = Math.abs(py - y);
                if (dx > wide + 6 || dy > h / 2 + 14) continue;
                const d = dx / wide + dy / h + (e.kind === 'vehicle' || e.kind === 'person' ? 0.6 : 0);
                if (d < bd) { bd = d; best = e; }
            }
            if (!best) return false;
            this.poke(best);
            return true;
        }
        poke(e) {
            const r = this.r, fx = (kind, y, n = 1) => { for (let i = 0; i < n; i++) this.fx.push({ kind, x: e.x + r.range(-0.2, 0.2) * n, z: Math.min(e.z, G.base - 0.01), y: (e.z >= G.base ? (e.y || 0) : 0) + y + i * 0.2, age: -i * 0.15, life: 2.2, sway: r() * 6, col: '#fff2c8' }); };
            if (e.kind === 'cat') { fx('heart', 0.7 * e.size); if (e.pose === 'loaf') e.pose = 'sit'; e.jumpV = 1.6; e.next = Math.max(e.next, 3); }
            else if (e.kind === 'dog') { e.happy = 3; e.jumpV = 2.6; fx('zap', 0.8 * e.size); fx('heart', 1 * e.size); }
            else if (e.kind === 'squirrel') { e.tx = e.range ? (e.x - e.x0 > e.x1 - e.x ? e.x0 : e.x1) : e.x; e.dir = e.tx >= e.x ? 1 : -1; e.moving = e.range; e.jumpV = 2; if (!e.range) e.next = 1; }
            else if (e.kind === 'raccoon') { e.want = 0; e.peek = Math.min(e.peek, 0.5); e.next = r.range(2.5, 5); fx('zap', 0.5); }
            else if (e.kind === 'rat') { e.v *= 1.8; e.pause = 0; fx('zap', 0.3); }
            else if (e.kind === 'robin') { if (!e.flying) { e.flying = true; e.fly = 0; e.home = e.x; } }
            else if (e.kind === 'vehicle') { e.cheer = 3; fx('note', 2.6, 2); }
            else if (e.choir) this.sing(e.x);
            else if (e.kind === 'person') { e.wave = 2.5; e.jumpV = 2.4; e.stop = 1.6; fx('puff', 1.3 * e.size); fx('heart', 1.9 * e.size); }
        }
        sing(x) { let any = false; for (const e of this.ents) if (e.choir && (x === undefined || Math.abs(e.x - x) < 4)) { e.loud = 1; e.jumpV = 1 + this.r() * 0.8; any = true; } return any; }
        windowTapped(it, i) { if (it.on[i]) { (it.wave || (it.wave = new Map())).set(i, this.t + 3.5); } if (it.s.kind === 'pub' && it.s.windows[i].kind === 'bow') this.cheer(it); }
        cheer(it) { const p = this.pub.get(it.s.i); if (p) p.cheer = 1; for (let i = 0; i < 4; i++) this.fx.push({ kind: 'note', x: it.s.x + it.s.w * this.r.range(0.2, 0.8), z: G.base - 0.02, y: 2 + i * 0.3, age: -i * 0.2, life: 2.6, sway: this.r() * 6, col: '#ffd27a' }); it.open = this.t + 3; }
        ring(it) { it.ring = 1; this.rings.push({ x: it.s.x + it.s.bell.x, y: it.s.bell.y, age: 0 }); }
        // A tap a place of its own sort answers first (humbug-places.js): a shop's window, a lion, the music hall's doors.
        special(it, x, y) { return typeof HumbugPlaces !== 'undefined' && HumbugPlaces.tap(this, it, x, y); }
        // A tap on a lot that was not on a window: the door, the bell, the tavern, the tree.
        lotTapped(it, x, y) {
            const s = it.s, d = s.door;
            if (s.bell && s.tower && y > s.tower.h * 0.45 && Math.abs(x - s.bell.x) < s.tower.w / 2) { this.ring(it); return true; }
            if (s.kind === 'pub' && y < s.floors[0].h) { this.cheer(it); return true; }
            if (d && x > d.x - 0.2 && x < d.x + d.w + 0.2 && y < d.h + 0.6) { it.open = this.t + 3.2; if (this.r.chance(0.5) && this.m.config.cats > 0) this.ents.push({ kind: 'cat', x: s.x + d.x + d.w / 2, y: 0, z: G.base - 0.05, lot: s.i, pose: 'walk', target: { x: s.x + (s.perches[0]?.x ?? 1) + 1.5, y: 0 }, dir: 1, size: (this.m.config.catSize || 1) * 1.05, coat: this.r.pick(CATS), seed: this.r.int(1, 1e6), phase: 0, next: 9, h: 0.5 }); return true; }
            if (s.tree && Math.abs(x - s.tree.x) < s.tree.h * 0.3) { it.spark = this.m.time + 4; return true; }
            if (s.pond || s.firs) { it.spark = this.m.time + 3; return true; }
            return false;
        }
        merry() { this.sing(); const lots = this.m.items.lot; if (lots) for (const it of lots.values()) { if (it.s.kind === 'pub') this.cheer(it); if (it.s.tree) it.spark = this.m.time + 4; } for (const e of this.ents) if (e.kind === 'person' && e.moving && !e.skater) { e.wave = 2.5; e.jumpV = 2; } else if (e.kind === 'dog') e.happy = 3; else if (e.kind === 'vehicle') e.cheer = 3; }
        bells() { let any = false; const lots = this.m.items.lot; if (lots) for (const it of lots.values()) if (it.s.bell) { this.ring(it); any = true; } return any; }
    }
    Cast.draw = { person, cat, dog, squirrel, raccoon, rat, robin, horse, vehicle, wheel, note, heart, newPerson };
    return Cast;
})();
