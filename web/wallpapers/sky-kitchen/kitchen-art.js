// ============================================================================
// Sky Kitchen — crisp procedural pixel-art sprite baker & Canvas 2D renderer.
//
// All chrome toasters, baby toasterettes, winged mugs, toast slices (5 darkness
// levels × toppings), flaky croissants and golden waffles are pre-baked onto
// offscreen canvases once so runtime drawing is pure drawImage() blits.
// ============================================================================

const SkyKitchenArt = (() => {
    'use strict';

    const MUG_PALETTES = [
        { body: '#e9eff7', shade: '#b7c5d8', hi: '#ffffff', rim: '#4f7fc4' }, // Classic diner cream & blue rim
        { body: '#d94d4d', shade: '#992c2c', hi: '#ff9696', rim: '#f8e6d0' }, // Retro cherry red
        { body: '#4da89b', shade: '#2c6f66', hi: '#94e3d7', rim: '#fff5e4' }, // Mid-century mint
        { body: '#eab148', shade: '#b07820', hi: '#ffe092', rim: '#6b3e19' }, // Sunny mustard
    ];

    function makeCanvas(w, h) {
        const c = document.createElement('canvas');
        c.width = w;
        c.height = h;
        return c;
    }

    function px(g, x, y, w, h, color) {
        g.fillStyle = color;
        g.fillRect(x, y, w, h);
    }

    // Feathered pixel wing rendered in 4 smooth flap poses (up, mid-up, mid-down, down)
    function drawWing(g, ox, oy, frame, flipX, scale = 1) {
        g.save();
        g.translate(ox, oy);
        if (flipX) g.scale(-1, 1);
        g.scale(scale, scale);

        const poses = [
            // 0: swept high up
            [
                [0, -2, 4, 3, '#d7e2f2'], [3, -6, 5, 4, '#eef4ff'], [6, -10, 6, 5, '#ffffff'],
                [9, -13, 6, 4, '#ffffff'], [12, -15, 5, 3, '#e8f0ff'],
                [5, -5, 5, 2, '#99aac4'], [8, -8, 6, 2, '#b5c4db'], [11, -11, 5, 2, '#c8d5e8'],
            ],
            // 1: horizontal outstretched glide
            [
                [0, -2, 5, 4, '#d7e2f2'], [4, -4, 7, 5, '#eef4ff'], [10, -5, 7, 5, '#ffffff'],
                [15, -4, 5, 4, '#ffffff'], [18, -3, 3, 2, '#dce6f5'],
                [4, 0, 7, 2, '#99aac4'], [10, 0, 7, 2, '#b0bfd6'], [15, -1, 4, 2, '#c8d5e8'],
            ],
            // 2: angled downward power stroke
            [
                [0, -1, 5, 4, '#c7d4e8'], [4, 1, 7, 5, '#e8f0ff'], [9, 4, 7, 5, '#ffffff'],
                [13, 7, 6, 4, '#ffffff'], [16, 10, 4, 3, '#d7e2f2'],
                [4, 5, 6, 2, '#8b9db8'], [9, 8, 6, 2, '#a7b7d0'],
            ],
            // 3: tucked low
            [
                [0, 0, 4, 4, '#c7d4e8'], [2, 3, 5, 5, '#e4edfc'], [5, 7, 6, 5, '#ffffff'],
                [7, 11, 6, 4, '#eef4ff'], [9, 14, 4, 3, '#c7d4e8'],
                [3, 7, 4, 3, '#8b9db8'], [6, 11, 4, 2, '#a7b7d0'],
            ],
        ];
        for (const [x, y, w, h, col] of poses[frame % 4]) {
            px(g, x, y, w, h, col);
        }
        g.restore();
    }

    function bakeToaster(frame, isBaby) {
        const w = 56, h = 48;
        const c = makeCanvas(w, h);
        const g = c.getContext('2d');
        const wingScale = isBaby ? 0.72 : 1.0;

        // Back wing (behind chrome body)
        drawWing(g, isBaby ? 31 : 34, isBaby ? 19 : 16, (frame + 3) % 4, false, wingScale * 0.85);

        if (isBaby) {
            // Adorable rounded mini chrome toasterette
            px(g, 19, 18, 18, 15, '#1b202b'); // outline
            px(g, 20, 17, 16, 15, '#b6c3d6');
            px(g, 21, 18, 14, 13, '#d8e3f2');
            px(g, 22, 18, 5, 12, '#ffffff');   // bright chrome specular
            px(g, 29, 19, 5, 12, '#8b99b0');   // right chrome shadow
            px(g, 20, 29, 16, 3, '#5c6678');   // bottom chrome trim
            px(g, 21, 32, 3, 2, '#2d3340');    // feet
            px(g, 32, 32, 3, 2, '#2d3340');
            // Top slot
            px(g, 22, 16, 12, 2, '#424b5c');
            px(g, 24, 16, 8, 1, '#12151c');
            // Cute tiny lever + rosy highlight
            px(g, 17, 23, 3, 2, '#252a36');
            px(g, 16, 22, 2, 3, '#e85d5d');
            px(g, 23, 25, 2, 1, '#ff9aa8');
            px(g, 31, 25, 2, 1, '#ff9aa8');
            // Front wing
            drawWing(g, 23, 22, frame, true, wingScale);
        } else {
            // Iconic 1940s curved chrome 2-slice toaster (3/4 isometric view)
            // Outer silhouette
            px(g, 14, 16, 26, 20, '#171b24');
            px(g, 16, 14, 22, 22, '#171b24');
            // Main polished chrome casing
            px(g, 16, 15, 22, 19, '#a5b3c8');
            px(g, 15, 17, 24, 16, '#c6d2e4');
            // Vertical chrome sheen bands
            px(g, 17, 16, 5, 17, '#eef4ff');
            px(g, 18, 17, 2, 15, '#ffffff');
            px(g, 23, 16, 4, 17, '#dce6f5');
            px(g, 28, 16, 5, 17, '#95a5bd');
            px(g, 33, 17, 5, 16, '#6d7c94');
            // Top curved deck + dual bread slots
            px(g, 17, 13, 20, 4, '#dfe8f7');
            px(g, 19, 14, 15, 1, '#202633');
            px(g, 20, 16, 14, 1, '#202633');
            // Bakelite dark base & feet
            px(g, 14, 33, 26, 3, '#2d3340');
            px(g, 16, 34, 22, 1, '#4c5569');
            px(g, 15, 36, 4, 2, '#1d222c');
            px(g, 35, 36, 4, 2, '#1d222c');
            // Lever slot & chrome/red handle on left face
            px(g, 15, 21, 2, 8, '#384052');
            px(g, 11, 24, 5, 2, '#222733');
            px(g, 10, 23, 3, 4, '#d94c4c');
            px(g, 10, 23, 2, 1, '#ff9090');
            // Front feathered wing
            drawWing(g, 22, 23, frame, true, wingScale);
        }
        return c;
    }

    function bakeMug(frame, paletteIdx) {
        const w = 52, h = 44;
        const c = makeCanvas(w, h);
        const g = c.getContext('2d');
        const pal = MUG_PALETTES[paletteIdx % MUG_PALETTES.length];

        // Back wing
        drawWing(g, 32, 18, (frame + 3) % 4, false, 0.72);

        // Mug handle (right side)
        px(g, 32, 18, 6, 11, '#1b1f2a');
        px(g, 32, 19, 5, 9, pal.shade);
        px(g, 32, 21, 3, 5, '#000000'); // cutout (clear below)
        g.clearRect(32, 21, 3, 5);

        // Ceramic body
        px(g, 16, 15, 17, 19, '#1b1f2a');
        px(g, 17, 16, 15, 17, pal.body);
        px(g, 18, 17, 4, 15, pal.hi);
        px(g, 27, 17, 5, 15, pal.shade);
        // Rim & steaming coffee surface
        px(g, 17, 15, 15, 3, pal.rim);
        px(g, 19, 16, 11, 2, '#3d2213');
        px(g, 21, 16, 4, 1, '#7a4b2c');

        // Front wing
        drawWing(g, 20, 22, frame, true, 0.8);
        return c;
    }

    function lerpColor(a, b, t) {
        const r = Math.round(a[0] + (b[0] - a[0]) * t);
        const g = Math.round(a[1] + (b[1] - a[1]) * t);
        const bl = Math.round(a[2] + (b[2] - a[2]) * t);
        return `rgb(${r},${g},${bl})`;
    }

    function bakeToast(darknessLevel, topping) {
        // darknessLevel in 0..4 (0=pale, 1=light, 2=golden, 3=dark, 4=charred)
        const t = darknessLevel / 4;
        const c = makeCanvas(30, 30);
        const g = c.getContext('2d');

        const crust = t < 0.75
            ? lerpColor([196, 146, 86], [108, 60, 24], t / 0.75)
            : lerpColor([108, 60, 24], [32, 26, 24], (t - 0.75) / 0.25);
        const crumb = t < 0.5
            ? lerpColor([252, 240, 208], [218, 160, 82], t * 2)
            : t < 0.85
                ? lerpColor([218, 160, 82], [118, 66, 28], (t - 0.5) / 0.35)
                : lerpColor([118, 66, 28], [46, 38, 36], (t - 0.85) / 0.15);
        const speck = t < 0.75
            ? lerpColor([230, 198, 144], [140, 84, 34], t / 0.75)
            : '#221c1a';

        // Classic mushroom-topped sandwich bread silhouette
        px(g, 5, 6, 20, 7, crust);
        px(g, 7, 4, 16, 4, crust);
        px(g, 7, 12, 16, 13, crust);
        // Inner toasted face
        px(g, 7, 7, 16, 5, crumb);
        px(g, 9, 6, 12, 3, crumb);
        px(g, 9, 12, 12, 11, crumb);
        // Porous toast speckles
        px(g, 10, 9, 2, 1, speck);
        px(g, 17, 11, 2, 1, speck);
        px(g, 12, 16, 2, 2, speck);
        px(g, 17, 19, 2, 1, speck);
        px(g, 11, 20, 1, 2, speck);

        if (topping === 'butter') {
            px(g, 11, 11, 8, 7, '#f8d84e');
            px(g, 12, 12, 5, 4, '#fff29c');
            px(g, 13, 18, 3, 2, '#f2c738'); // melty drip
        } else if (topping === 'jam') {
            px(g, 10, 10, 10, 9, '#b82548');
            px(g, 11, 11, 8, 7, '#de3761');
            px(g, 12, 12, 3, 2, '#ff8aa8'); // glossy jam highlight
            px(g, 15, 16, 2, 1, '#7a122b'); // berry seed
            px(g, 12, 18, 4, 2, '#c72c52');
        }
        return c;
    }

    function bakeCroissant() {
        const c = makeCanvas(32, 24);
        const g = c.getContext('2d');
        // Flaky curved golden crescent
        px(g, 5, 12, 5, 6, '#9c5a1f');
        px(g, 8, 8, 6, 8, '#c77c2c');
        px(g, 12, 6, 8, 9, '#e69f3d');
        px(g, 18, 8, 6, 8, '#c77c2c');
        px(g, 22, 12, 5, 6, '#9c5a1f');
        // Layered buttery highlights
        px(g, 13, 7, 6, 4, '#ffd073');
        px(g, 14, 8, 3, 2, '#ffebae');
        px(g, 9, 9, 3, 3, '#f2b855');
        px(g, 20, 9, 3, 3, '#f2b855');
        // Crease seams
        px(g, 12, 8, 1, 7, '#874814');
        px(g, 19, 8, 1, 7, '#874814');
        px(g, 8, 12, 1, 5, '#733b0f');
        px(g, 23, 12, 1, 5, '#733b0f');
        return c;
    }

    function bakeWaffle() {
        const c = makeCanvas(30, 30);
        const g = c.getContext('2d');
        // Round golden Belgian waffle
        px(g, 6, 4, 18, 22, '#995c1e');
        px(g, 4, 6, 22, 18, '#995c1e');
        px(g, 7, 5, 16, 20, '#e5a445');
        px(g, 5, 7, 20, 16, '#e5a445');
        // Crisp waffle pockets (grid)
        for (let gy = 8; gy <= 20; gy += 4) {
            for (let gx = 8; gx <= 20; gx += 4) {
                px(g, gx, gy, 2, 2, '#a86520');
                px(g, gx, gy, 1, 1, '#7a4511');
            }
        }
        // Highlight edge + pat of melting butter + syrup glint
        px(g, 8, 6, 12, 1, '#ffd478');
        px(g, 12, 11, 6, 6, '#ffe56e');
        px(g, 13, 12, 3, 3, '#fff7bd');
        px(g, 16, 17, 2, 4, '#c46c14'); // amber syrup drip
        return c;
    }

    class Renderer {
        constructor() {
            this.toasters = [0, 1, 2, 3].map(f => bakeToaster(f, false));
            this.babies = [0, 1, 2, 3].map(f => bakeToaster(f, true));
            this.mugs = MUG_PALETTES.map((_, ci) => [0, 1, 2, 3].map(f => bakeMug(f, ci)));
            this.toasts = {};
            for (const top of ['plain', 'butter', 'jam']) {
                this.toasts[top] = [0, 1, 2, 3, 4].map(d => bakeToast(d, top));
            }
            this.croissant = bakeCroissant();
            this.waffle = bakeWaffle();
            this.glowSprite = this._makeGlowSprite();
        }

        _makeGlowSprite() {
            const c = makeCanvas(48, 48);
            const g = c.getContext('2d');
            const gr = g.createRadialGradient(24, 24, 2, 24, 24, 24);
            gr.addColorStop(0, 'rgba(255, 224, 138, 0.85)');
            gr.addColorStop(0.5, 'rgba(255, 172, 74, 0.3)');
            gr.addColorStop(1, 'rgba(255, 172, 74, 0)');
            g.fillStyle = gr;
            g.fillRect(0, 0, 48, 48);
            return c;
        }

        draw(ctx, world, { width: W, height: H, config, scrollX = 0.5 }) {
            const backdrop = config.backdrop || 'starry';
            if (backdrop === 'midnight') {
                const gr = ctx.createLinearGradient(0, 0, 0, H);
                gr.addColorStop(0, '#040614');
                gr.addColorStop(0.65, '#0b1029');
                gr.addColorStop(1, '#141736');
                ctx.fillStyle = gr;
                ctx.fillRect(0, 0, W, H);
            } else {
                ctx.fillStyle = '#000000';
                ctx.fillRect(0, 0, W, H);
            }

            if (backdrop !== 'pitch') {
                const pan = (scrollX - 0.5) * 40;
                for (const s of world.stars) {
                    const tw = 0.35 + 0.65 * (0.5 + 0.5 * Math.sin(world.time * s.speed + s.phase));
                    ctx.globalAlpha = tw;
                    ctx.fillStyle = s.tint;
                    const sx = ((s.x * W - pan) % W + W) % W;
                    ctx.fillRect(Math.round(sx), Math.round(s.y * H), s.size, s.size);
                }
                ctx.globalAlpha = 1;
            }

            const ps = config.pixelScale || 2.5;
            const darkBucket = Math.max(0, Math.min(4, Math.round((config.toastDarkness ?? 0.55) * 4)));
            const parallaxShift = (scrollX - 0.5) * 70;

            ctx.imageSmoothingEnabled = false;

            for (const f of world.flyers) {
                const frame = Math.floor(f.flapPhase) % 4;
                const bob = f.flapHz > 0 ? Math.sin(world.time * f.flapHz * 1.1 + f.bobPhase) * 3.5 * f.scale : 0;
                const sx = f.x - parallaxShift * (f.layer + 1) * 0.35;
                const sy = f.y + bob;
                const drawScale = f.scale * ps;

                let spr;
                if (f.kind === 'toaster') spr = this.toasters[frame];
                else if (f.kind === 'baby') spr = this.babies[frame];
                else if (f.kind === 'mug') spr = this.mugs[f.mugColor % this.mugs.length][frame];
                else if (f.kind === 'toast') spr = this.toasts[f.topping || 'plain'][darkBucket];
                else if (f.kind === 'croissant') spr = this.croissant;
                else spr = this.waffle;

                const dw = spr.width * drawScale;
                const dh = spr.height * drawScale;

                if (f.popGlow > 0.02) {
                    ctx.globalAlpha = f.popGlow * 0.85;
                    ctx.drawImage(this.glowSprite, sx - dw * 0.65, sy - dh * 0.65, dw * 1.3, dh * 1.3);
                    ctx.globalAlpha = 1;
                }

                ctx.save();
                ctx.translate(sx, sy);
                if (f.dir > 0 && (f.kind === 'toaster' || f.kind === 'baby' || f.kind === 'mug')) {
                    ctx.scale(-1, 1);
                } else if (f.flapHz === 0) {
                    ctx.rotate(f.angle);
                }
                ctx.drawImage(spr, -dw * 0.5, -dh * 0.5, dw, dh);
                ctx.restore();
            }

            // Pooled crumbs, steam rings & sparkles
            ctx.imageSmoothingEnabled = true;
            for (const p of world.particles) {
                const a = Math.max(0, 1 - p.age / p.life);
                ctx.globalAlpha = p.kind === 'steam' || p.kind === 'smoke' ? a * 0.38 : a;
                if (p.kind === 'steam' || p.kind === 'smoke') {
                    ctx.strokeStyle = p.color;
                    ctx.lineWidth = 1.6;
                    ctx.beginPath();
                    ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
                    ctx.stroke();
                } else {
                    ctx.fillStyle = p.color;
                    ctx.fillRect(p.x - p.size * 0.5, p.y - p.size * 0.5, p.size, p.size);
                }
            }
            ctx.globalAlpha = 1;
        }
    }

    return { Renderer };
})();
