// ============================================================================
// Fuzzball Alert — plush fur sprite baker, retro starship compartment backdrop
// & transporter beam renderer (SPEC §10.59).
// ============================================================================

const FuzzballArt = (() => {
    'use strict';

    const TAU = Math.PI * 2;

    const FUR_PALETTES = {
        classic: [
            { base: '#b88355', dark: '#6e4526', light: '#e8c499', spot: '#8c5a33' }, // Warm cinnamon
            { base: '#e5d4be', dark: '#a68d70', light: '#fff6eb', spot: '#c4ab8c' }, // Cream fluff
            { base: '#75533e', dark: '#3e291c', light: '#ad8468', spot: '#523828' }, // Espresso brown
            { base: '#cfa06e', dark: '#8a5d32', light: '#f5d7ae', spot: '#a67442' }, // Golden caramel
            { base: '#9e8f85', dark: '#5e524a', light: '#d6cbc3', spot: '#786b63' }, // Cozy taupe
            { base: '#d9a47e', dark: '#875535', light: '#f7dec8', spot: '#4f3526' }, // Calico spotted
        ],
        pastel: [
            { base: '#d9a7eb', dark: '#8f5ba6', light: '#f5dcff', spot: '#b67ecc' }, // Lavender
            { base: '#95dec7', dark: '#4a947d', light: '#d4fff0', spot: '#6bb89f' }, // Mint
            { base: '#f7b29c', dark: '#b36750', light: '#ffe1d6', spot: '#d98871' }, // Peach
            { base: '#f5df8c', dark: '#b09841', light: '#fff6cf', spot: '#d4bb62' }, // Buttercup
            { base: '#9dc7f7', dark: '#527db0', light: '#d9ecff', spot: '#72a0d6' }, // Sky
            { base: '#f5a6c7', dark: '#b05b7f', light: '#ffd9e8', spot: '#d67da3' }, // Blush
        ],
        monochrome: [
            { base: '#d8dde6', dark: '#7c8391', light: '#ffffff', spot: '#a5adbc' },
            { base: '#a7aebd', dark: '#545b69', light: '#e1e6f0', spot: '#7a8291' },
            { base: '#707785', dark: '#303540', light: '#b2bac9', spot: '#4d5461' },
            { base: '#c2c8d4', dark: '#69707d', light: '#f2f5fa', spot: '#8f96a6' },
            { base: '#8c93a3', dark: '#454a57', light: '#ccd2de', spot: '#636a78' },
            { base: '#e6ebf2', dark: '#8e95a3', light: '#ffffff', spot: '#4a505e' },
        ],
    };

    function makeCanvas(w, h) {
        const c = document.createElement('canvas');
        c.width = w;
        c.height = h;
        return c;
    }

    function bakeFuzzSprite(pal, variant) {
        const size = 96;
        const c = makeCanvas(size, size);
        const g = c.getContext('2d');
        const cx = size * 0.5, cy = size * 0.5;
        const baseR = 34;

        // 1. Soft bottom ambient shadow
        const sh = g.createRadialGradient(cx, cy + 8, 6, cx, cy + 6, baseR + 9);
        sh.addColorStop(0, 'rgba(0,0,0,0.42)');
        sh.addColorStop(1, 'rgba(0,0,0,0)');
        g.fillStyle = sh;
        g.beginPath();
        g.arc(cx, cy + 6, baseR + 9, 0, TAU);
        g.fill();

        // 2. Soft scalloped plush fur perimeter (overlapping fuzzy lobes + fine hair wisps — zero spiky triangles!)
        const lobes = 22 + variant * 3;
        for (let i = 0; i < lobes; i++) {
            const a = (i / lobes) * TAU + variant * 0.25;
            const rad = baseR - 2 + Math.sin(i * 2.9 + variant) * 2.5;
            const lx = cx + Math.cos(a) * rad;
            const ly = cy + Math.sin(a) * rad;
            const lobeR = 7.5 + (i % 3) * 1.4;
            g.fillStyle = Math.sin(a) < -0.15 ? pal.light : Math.sin(a) > 0.35 ? pal.dark : pal.base;
            g.beginPath();
            g.arc(lx, ly, lobeR, 0, TAU);
            g.fill();
        }
        // Wispy soft outer fur hairs
        g.lineCap = 'round';
        for (let i = 0; i < 48; i++) {
            const a = (i / 48) * TAU + variant * 0.17;
            const r0 = baseR - 1;
            const r1 = baseR + 4 + (i % 3) * 2.2;
            const curl = (i % 2 === 0 ? 0.08 : -0.08);
            g.strokeStyle = Math.sin(a) < -0.1 ? pal.light : Math.sin(a) > 0.4 ? pal.dark : pal.base;
            g.globalAlpha = 0.65;
            g.lineWidth = 2.0;
            g.beginPath();
            g.moveTo(cx + Math.cos(a) * r0, cy + Math.sin(a) * r0);
            g.lineTo(cx + Math.cos(a + curl) * r1, cy + Math.sin(a + curl) * r1);
            g.stroke();
        }
        g.globalAlpha = 1;

        // 3. Plump spherical fur body gradient
        const bodyGr = g.createRadialGradient(cx - 10, cy - 12, 4, cx, cy, baseR);
        bodyGr.addColorStop(0, pal.light);
        bodyGr.addColorStop(0.55, pal.base);
        bodyGr.addColorStop(1, pal.dark);
        g.fillStyle = bodyGr;
        g.beginPath();
        g.arc(cx, cy, baseR, 0, TAU);
        g.fill();

        // 4. Calico / fur mottling patches
        g.globalAlpha = 0.36;
        g.fillStyle = pal.spot;
        for (let k = 0; k < 4; k++) {
            const a = k * 1.65 + variant * 0.9;
            const dist = 10 + (k % 2) * 8;
            g.beginPath();
            g.ellipse(cx + Math.cos(a) * dist, cy + Math.sin(a) * dist, 10 - k, 7, a, 0, TAU);
            g.fill();
        }
        g.globalAlpha = 1;

        // 5. Fine directional fur texture strokes
        g.lineCap = 'round';
        for (let i = 0; i < 42; i++) {
            const a = ((i * 2.39996) % TAU);
            const rad = 6 + ((i * 19 + variant * 7) % 24);
            const sx = cx + Math.cos(a) * rad;
            const sy = cy + Math.sin(a) * rad;
            const strokeA = a + 0.35;
            g.strokeStyle = sy < cy - 2 ? pal.light : pal.dark;
            g.globalAlpha = sy < cy - 2 ? 0.42 : 0.32;
            g.lineWidth = 2.0;
            g.beginPath();
            g.moveTo(sx, sy);
            g.lineTo(sx + Math.cos(strokeA) * 7, sy + Math.sin(strokeA) * 7);
            g.stroke();
        }
        g.globalAlpha = 1;
        return c;
    }

    class Renderer {
        constructor() {
            this.spriteSets = {};
            this.bgCache = null;
            this.bgKey = '';
        }

        _getSprites(paletteKey) {
            const key = FUR_PALETTES[paletteKey] ? paletteKey : 'classic';
            if (!this.spriteSets[key]) {
                this.spriteSets[key] = FUR_PALETTES[key].map(pal => [0, 1, 2].map(v => bakeFuzzSprite(pal, v)));
            }
            return this.spriteSets[key];
        }

        _getBackdrop(W, H, room, floorY) {
            const key = `${W}x${H}:${room}:${Math.round(floorY)}`;
            if (this.bgKey === key && this.bgCache) return this.bgCache;
            const c = makeCanvas(W, H);
            const g = c.getContext('2d');

            if (room === 'deepSpace') {
                g.fillStyle = '#04060f';
                g.fillRect(0, 0, W, H);
                for (let i = 0; i < 110; i++) {
                    const sx = ((i * 1973 + 41) % 997) / 997 * W;
                    const sy = ((i * 3571 + 83) % 991) / 991 * H;
                    g.fillStyle = i % 5 === 0 ? '#a8d1ff' : i % 7 === 0 ? '#ffe7b3' : '#ffffff';
                    g.globalAlpha = 0.35 + (i % 6) * 0.11;
                    g.fillRect(sx, sy, i % 4 === 0 ? 2 : 1, i % 4 === 0 ? 2 : 1);
                }
                g.globalAlpha = 1;
            } else {
                // Retro 1960s/90s starship compartment bulkhead!
                const wallGr = g.createLinearGradient(0, 0, 0, H);
                if (room === 'bridgeDeck') {
                    wallGr.addColorStop(0, '#181e2e');
                    wallGr.addColorStop(0.55, '#252c40');
                    wallGr.addColorStop(1, '#141824');
                } else if (room === 'transporterRoom') {
                    wallGr.addColorStop(0, '#1c1824');
                    wallGr.addColorStop(0.55, '#2c2436');
                    wallGr.addColorStop(1, '#16121c');
                } else {
                    // Grain Cargo Bay: classic retro teal-slate steel bulkhead
                    wallGr.addColorStop(0, '#16242b');
                    wallGr.addColorStop(0.6, '#233842');
                    wallGr.addColorStop(1, '#121e24');
                }
                g.fillStyle = wallGr;
                g.fillRect(0, 0, W, H);

                // Vertical structural bulkhead ribs
                const panelW = Math.max(120, Math.round(W / 6));
                for (let x = 0; x <= W; x += panelW) {
                    g.fillStyle = 'rgba(0,0,0,0.28)';
                    g.fillRect(x, 0, 12, floorY);
                    g.fillStyle = 'rgba(255,255,255,0.06)';
                    g.fillRect(x + 12, 0, 2, floorY);
                }

                // Horizontal accent stripe (1960s sci-fi retro trim)
                const stripeY = Math.round(floorY * 0.52);
                g.fillStyle = room === 'bridgeDeck' ? 'rgba(232, 138, 56, 0.25)'
                    : room === 'transporterRoom' ? 'rgba(240, 196, 86, 0.26)'
                    : 'rgba(104, 186, 178, 0.22)';
                g.fillRect(0, stripeY, W, 14);
                g.fillStyle = 'rgba(0,0,0,0.35)';
                g.fillRect(0, stripeY + 14, W, 3);

                // Bridge wide starfield viewport or Transporter golden pads
                if (room === 'bridgeDeck') {
                    const vw = Math.min(W * 0.62, 680);
                    const vh = Math.min(floorY * 0.38, 220);
                    const vx = (W - vw) * 0.5;
                    const vy = Math.round(floorY * 0.14);
                    g.fillStyle = '#0d1018';
                    g.fillRect(vx - 10, vy - 10, vw + 20, vh + 20);
                    g.fillStyle = '#040712';
                    g.fillRect(vx, vy, vw, vh);
                    for (let i = 0; i < 64; i++) {
                        const sx = vx + (((i * 1451) % 997) / 997) * vw;
                        const sy = vy + (((i * 2903) % 991) / 991) * vh;
                        g.fillStyle = i % 4 === 0 ? '#9ecbff' : '#ffffff';
                        g.fillRect(sx, sy, 2, 2);
                    }
                    g.strokeStyle = '#5e6b85';
                    g.lineWidth = 3;
                    g.strokeRect(vx - 1, vy - 1, vw + 2, vh + 2);
                } else if (room === 'transporterRoom') {
                    // Glowing golden emitter columns
                    for (let p = 0; p < 5; p++) {
                        const px = W * (0.22 + p * 0.14);
                        const colGr = g.createLinearGradient(px - 26, 0, px + 26, 0);
                        colGr.addColorStop(0, 'rgba(255, 214, 112, 0)');
                        colGr.addColorStop(0.5, 'rgba(255, 214, 112, 0.16)');
                        colGr.addColorStop(1, 'rgba(255, 214, 112, 0)');
                        g.fillStyle = colGr;
                        g.fillRect(px - 26, 36, 52, floorY - 36);
                    }
                } else {
                    // Cargo bay retro hazard stencil & grain hopper label
                    const sx = W * 0.5;
                    const sy = Math.round(floorY * 0.25);
                    g.fillStyle = 'rgba(12, 18, 22, 0.45)';
                    g.fillRect(sx - 135, sy - 22, 270, 44);
                    g.strokeStyle = 'rgba(240, 178, 76, 0.45)';
                    g.lineWidth = 2;
                    g.strokeRect(sx - 135, sy - 22, 270, 44);
                    g.fillStyle = 'rgba(244, 198, 108, 0.65)';
                    g.font = '700 13px ui-monospace, SFMono-Regular, monospace';
                    g.textAlign = 'center';
                    g.fillText('QUADRO-GRAIN STORAGE BAY 04', sx, sy + 5);
                }

                // Brushed steel deck grating floor
                g.fillStyle = '#1b222c';
                g.fillRect(0, floorY, W, H - floorY);
                g.fillStyle = '#485669';
                g.fillRect(0, floorY, W, 3);
                g.fillStyle = 'rgba(255,255,255,0.06)';
                for (let x = 8; x < W; x += 28) {
                    g.fillRect(x, floorY + 7, 16, 4);
                }
            }

            this.bgCache = c;
            this.bgKey = key;
            return c;
        }

        draw(ctx, world, { width: W, height: H, config }) {
            const room = config.room || 'cargoBay';
            const floorY = world.floorY();
            ctx.drawImage(this._getBackdrop(W, H, room, floorY), 0, 0);

            // Overhead air-duct chutes (rattle open when dropping fuzzballs!)
            if (room !== 'deepSpace') {
                for (const v of world.vents) {
                    const vx = Math.round(v.frac * W);
                    const vw = 76;
                    ctx.fillStyle = '#11161d';
                    ctx.fillRect(vx - vw * 0.5, 0, vw, 26);
                    ctx.strokeStyle = '#536478';
                    ctx.lineWidth = 2;
                    ctx.strokeRect(vx - vw * 0.5, 1, vw, 24);
                    // Hinged louvers swing open with v.open
                    const flapH = Math.max(2, 16 * (1 - v.open * 0.78));
                    ctx.fillStyle = '#2d3947';
                    ctx.fillRect(vx - vw * 0.5 + 5, 5, vw - 10, flapH);
                    ctx.fillStyle = '#10151c';
                    for (let lx = -26; lx <= 26; lx += 13) {
                        ctx.fillRect(vx + lx, 7, 6, Math.max(1, flapH - 4));
                    }
                }

                // Red Alert bulkhead strobe during 'alert' phase
                if (world.phase === 'alert') {
                    const pulse = 0.5 + 0.5 * Math.sin(world.time * 14);
                    ctx.fillStyle = `rgba(255, 42, 42, ${(0.08 + pulse * 0.14).toFixed(3)})`;
                    ctx.fillRect(0, 0, W, H);
                    // Flashing Red Alert indicator pill at top center
                    const pw = 148, ph = 26;
                    const px = (W - pw) * 0.5, py = 36;
                    ctx.fillStyle = `rgba(170, 20, 20, ${(0.55 + pulse * 0.35).toFixed(3)})`;
                    ctx.fillRect(px, py, pw, ph);
                    ctx.strokeStyle = '#ff7070';
                    ctx.lineWidth = 1.5;
                    ctx.strokeRect(px, py, pw, ph);
                    ctx.fillStyle = '#fff3f3';
                    ctx.font = '700 12px ui-monospace, SFMono-Regular, monospace';
                    ctx.textAlign = 'center';
                    ctx.fillText('▲ BEAM-OUT ALERT ▲', W * 0.5, py + 17);
                }
            }

            // Cozy visual purr ripples
            for (const rp of world.ripples) {
                const a = Math.max(0, 1 - rp.age / rp.life);
                ctx.strokeStyle = `rgba(255, 232, 178, ${(a * 0.45).toFixed(3)})`;
                ctx.lineWidth = 1.8;
                ctx.beginPath();
                ctx.arc(rp.x, rp.y, rp.r, 0, TAU);
                ctx.stroke();
            }

            // Fuzzballs!
            const sprites = this._getSprites(config.palette || 'classic');
            const showEyes = config.eyes === 'peeking';

            for (const b of world.balls) {
                const spr = sprites[b.coat % sprites.length][b.variant % 3];
                const breath = 1 + Math.sin(b.wobble) * 0.032 + b.purrGlow * 0.04;
                const sx = (1 + b.squish * 0.36) * breath;
                const sy = (1 - b.squish * 0.28) * (2 - breath);
                const drawD = b.r * 2.55;

                ctx.save();
                ctx.translate(b.x, b.y);
                ctx.rotate(b.angle + Math.sin(b.wobble * 0.5) * 0.04);
                ctx.scale(sx, sy);

                if (b.beaming > 0) {
                    ctx.globalAlpha = Math.max(0, 1 - b.beaming);
                }
                ctx.drawImage(spr, -drawD * 0.5, -drawD * 0.5, drawD, drawD);

                // Shimmering golden transporter overlay while dematerializing
                if (b.beaming > 0.02) {
                    ctx.globalAlpha = Math.sin(b.beaming * Math.PI) * 0.85;
                    ctx.fillStyle = '#ffe58f';
                    ctx.beginPath();
                    ctx.arc(0, 0, b.r * (0.95 - b.beaming * 0.25), 0, TAU);
                    ctx.fill();
                }

                // Optional cute peeking blinking eyes
                if (showEyes && b.beaming < 0.3) {
                    const ey = -b.r * 0.08;
                    const ex = b.r * 0.24;
                    ctx.fillStyle = '#181414';
                    if (b.blinking > 0) {
                        ctx.fillRect(-ex - 3, ey, 6, 1.5);
                        ctx.fillRect(ex - 3, ey, 6, 1.5);
                    } else {
                        ctx.beginPath();
                        ctx.arc(-ex, ey, Math.max(2, b.r * 0.1), 0, TAU);
                        ctx.arc(ex, ey, Math.max(2, b.r * 0.1), 0, TAU);
                        ctx.fill();
                        ctx.fillStyle = '#ffffff';
                        ctx.fillRect(-ex - 1.5, ey - 2, 2, 2);
                        ctx.fillRect(ex - 1.5, ey - 2, 2, 2);
                    }
                }
                ctx.restore();
            }

            // Sweeping transporter beam curtain during beam-out
            if (world.phase === 'beaming') {
                const beamAlpha = Math.sin(Math.min(1, world.beamSweep) * Math.PI) * 0.32;
                if (beamAlpha > 0.01) {
                    const gr = ctx.createLinearGradient(0, 0, 0, H);
                    gr.addColorStop(0, `rgba(255, 226, 130, ${(beamAlpha * 1.1).toFixed(3)})`);
                    gr.addColorStop(0.5, `rgba(145, 228, 255, ${(beamAlpha * 0.85).toFixed(3)})`);
                    gr.addColorStop(1, `rgba(255, 214, 110, ${(beamAlpha * 0.5).toFixed(3)})`);
                    ctx.fillStyle = gr;
                    ctx.fillRect(0, 0, W, H);
                }
            }

            // Rising golden/cyan transporter energy motes
            for (const sp of world.sparks) {
                const a = Math.max(0, 1 - sp.age / sp.life);
                ctx.globalAlpha = a;
                ctx.fillStyle = sp.gold ? '#ffe896' : '#9eeeff';
                ctx.fillRect(sp.x - sp.size * 0.5, sp.y - sp.size * 1.4, sp.size, sp.size * 2.8);
            }
            ctx.globalAlpha = 1;
        }
    }

    return { Renderer };
})();
