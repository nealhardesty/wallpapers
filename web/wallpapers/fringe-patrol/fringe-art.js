// ============================================================================
// Fringe Patrol — authentic 1991 glossy 3D-shaded Mac sprite baker & classic
// right-hand Macintosh sidebar HUD renderer (SPEC §10.61).
//
// Pre-bakes glossy ray-traced-style 256-color Mac sprites matching Ben Haller's
// 1991 Lunatic Fringe Bestiary:
//   - Royal-blue delta ship with golden canopy
//   - Silver-blue spoked wheel Your Base & jagged rocky Enemy Base
//   - Cratered dark metallic asteroids (Rocko & Pebbles)
//   - MultiBlaster (crimson sphere + 4 silver barrels), Puffer (purple rocket
//     with orange smokestack), Hammerhead (orange-blue hull + spiked mace),
//     Slicer (purple thruster + 3 silver trident blades), Sludger (grape-purple
//     clustered spheres + purple orb mines)
//   - Glossy 3D red/orange upgradable shot spheres & 3D + Yummies
//   - Authentic 1991 right-hand sidebar HUD (square radar, 4-orb Condition,
//     Green/Yellow/Red Fuel Level, 5x4 Damage Control orbs, blue Spare Parts,
//     Lives, Shield/Turbo badges, Score & Level).
// ============================================================================

const FringeArt = (() => {
    'use strict';

    const TAU = Math.PI * 2;

    function makeCanvas(w, h) {
        const c = document.createElement('canvas');
        c.width = w;
        c.height = h;
        return c;
    }

    // Reusable 1991 ray-traced glossy sphere helper
    function drawSphere(g, x, y, r, lightCol, midCol, darkCol) {
        const gr = g.createRadialGradient(x - r * 0.34, y - r * 0.34, r * 0.08, x, y, r);
        gr.addColorStop(0, lightCol);
        gr.addColorStop(0.45, midCol);
        gr.addColorStop(1, darkCol);
        g.fillStyle = gr;
        g.beginPath();
        g.arc(x, y, r, 0, TAU);
        g.fill();
    }

    function bakePlayerShip() {
        // Glossy royal-blue 3D delta fighter with golden canopy (56x56, facing +X)
        const c = makeCanvas(56, 56);
        const g = c.getContext('2d');
        g.translate(28, 28);

        // Swept glossy cobalt wings
        const wingGr = g.createLinearGradient(-16, -20, 20, 20);
        wingGr.addColorStop(0, '#6298ff');
        wingGr.addColorStop(0.45, '#1e4de0');
        wingGr.addColorStop(1, '#0b1e6e');
        g.fillStyle = wingGr;
        g.beginPath();
        g.moveTo(22, 0);
        g.lineTo(4, -10);
        g.lineTo(-14, -20);
        g.lineTo(-18, -12);
        g.lineTo(-12, -5);
        g.lineTo(-17, 0);
        g.lineTo(-12, 5);
        g.lineTo(-18, 12);
        g.lineTo(-14, 20);
        g.lineTo(4, 10);
        g.closePath();
        g.fill();

        // Bright upper-left chrome-blue specular bevel edge
        g.strokeStyle = '#9ac2ff';
        g.lineWidth = 1.4;
        g.beginPath();
        g.moveTo(21, -0.5); g.lineTo(4, -9.5); g.lineTo(-13, -18.5);
        g.stroke();

        // Raised sculpted fuselage spine
        const hullGr = g.createLinearGradient(-14, -7, 18, 7);
        hullGr.addColorStop(0, '#85b8ff');
        hullGr.addColorStop(0.5, '#2b64f5');
        hullGr.addColorStop(1, '#102985');
        g.fillStyle = hullGr;
        g.beginPath();
        g.ellipse(0, 0, 17, 7, 0, 0, TAU);
        g.fill();

        // Gleaming golden-yellow 3D cockpit canopy!
        const cabGr = g.createRadialGradient(5, -2.5, 1, 3, 0, 8);
        cabGr.addColorStop(0, '#fff9bd');
        cabGr.addColorStop(0.45, '#ffd026');
        cabGr.addColorStop(1, '#9c5c00');
        g.fillStyle = cabGr;
        g.beginPath();
        g.ellipse(4, 0, 7.5, 4.2, 0, 0, TAU);
        g.fill();

        // Twin rear thruster nozzles
        g.fillStyle = '#5e6b82';
        g.fillRect(-16, -6, 4, 4);
        g.fillRect(-16, 2, 4, 4);
        return c;
    }

    function bakeYourBase() {
        // Iconic silver-blue spoked wheel space station (112x112)
        const c = makeCanvas(112, 112);
        const g = c.getContext('2d');
        const cx = 56, cy = 56;

        // Soft docking blue field
        const glow = g.createRadialGradient(cx, cy, 10, cx, cy, 52);
        glow.addColorStop(0, 'rgba(84, 168, 255, 0.34)');
        glow.addColorStop(0.75, 'rgba(54, 120, 224, 0.14)');
        glow.addColorStop(1, 'rgba(0,0,0,0)');
        g.fillStyle = glow;
        g.beginPath(); g.arc(cx, cy, 52, 0, TAU); g.fill();

        // 8 metallic spokes
        for (let k = 0; k < 8; k++) {
            const a = k * (TAU / 8);
            g.strokeStyle = '#9db4d4';
            g.lineWidth = 4.5;
            g.beginPath();
            g.moveTo(cx, cy);
            g.lineTo(cx + Math.cos(a) * 40, cy + Math.sin(a) * 40);
            g.stroke();
            g.strokeStyle = '#e8f1ff';
            g.lineWidth = 1.6;
            g.beginPath();
            g.moveTo(cx, cy);
            g.lineTo(cx + Math.cos(a) * 40, cy + Math.sin(a) * 40);
            g.stroke();
        }

        // Outer beveled 3D metallic wheel rim
        g.strokeStyle = '#485975';
        g.lineWidth = 11;
        g.beginPath(); g.arc(cx, cy, 40, 0, TAU); g.stroke();
        const rimGr = g.createLinearGradient(16, 16, 96, 96);
        rimGr.addColorStop(0, '#ffffff');
        rimGr.addColorStop(0.45, '#b6c6de');
        rimGr.addColorStop(1, '#586985');
        g.strokeStyle = rimGr;
        g.lineWidth = 7.5;
        g.beginPath(); g.arc(cx, cy, 40, 0, TAU); g.stroke();

        // Central landing pad hub
        drawSphere(g, cx, cy, 14, '#e6f2ff', '#4b86e8', '#142a63');
        drawSphere(g, cx, cy, 6, '#ffffff', '#94caff', '#2957a8');
        return c;
    }

    function bakeEnemyBase() {
        // Huge jagged dark-gray 3D rocky asteroid-fortress (132x132)
        const c = makeCanvas(132, 132);
        const g = c.getContext('2d');
        const cx = 66, cy = 66;
        // Overlapping faceted metallic-gray rock chunks!
        const chunks = [
            [-18, -22, 26], [16, -24, 24], [-28, 6, 25], [26, 8, 26],
            [-10, 26, 24], [18, 24, 22], [0, 0, 34], [-24, -10, 18], [24, -12, 19],
        ];
        for (const [ox, oy, r] of chunks) {
            drawSphere(g, cx + ox, cy + oy, r, '#b8bec9', '#5a606b', '#1b1d24');
        }
        // Jagged dark-gray metal superstructure plates & red core vents
        for (let k = 0; k < 7; k++) {
            const a = k * (TAU / 7) + 0.3;
            g.fillStyle = '#8b929e';
            g.fillRect(cx + Math.cos(a) * 24 - 5, cy + Math.sin(a) * 24 - 3, 10, 6);
            drawSphere(g, cx + Math.cos(a) * 18, cy + Math.sin(a) * 18, 4.5, '#ffb8a8', '#e83828', '#520a05');
        }
        drawSphere(g, cx, cy, 11, '#ffcf8a', '#e84422', '#4a0c05');
        return c;
    }

    function bakeAsteroid(big) {
        const size = big ? 68 : 40;
        const c = makeCanvas(size, size);
        const g = c.getContext('2d');
        const cx = size * 0.5, cy = size * 0.5, r = big ? 28 : 15;
        drawSphere(g, cx, cy, r, '#9fa6b2', '#525761', '#181a20');
        // Recessed 3D craters (Rocko & Pebbles look!)
        const craters = big
            ? [[-10, -8, 7], [9, -5, 5], [-4, 11, 6], [12, 9, 4.5], [-14, 5, 4]]
            : [[-5, -4, 4], [5, 3, 3.5], [-2, 6, 2.5]];
        for (const [ox, oy, cr] of craters) {
            const cg = g.createRadialGradient(cx + ox + cr * 0.25, cy + oy + cr * 0.25, 0.5, cx + ox, cy + oy, cr);
            cg.addColorStop(0, '#6e7480');
            cg.addColorStop(0.7, '#282b33');
            cg.addColorStop(1, '#181a20');
            g.fillStyle = cg;
            g.beginPath(); g.arc(cx + ox, cy + oy, cr, 0, TAU); g.fill();
        }
        return c;
    }

    function bakeMultiBlaster() {
        // Glossy crimson sphere hub with 4 silver radial gun barrels (56x56)
        const c = makeCanvas(56, 56);
        const g = c.getContext('2d');
        g.translate(28, 28);
        for (let k = 0; k < 4; k++) {
            g.save();
            g.rotate(k * Math.PI * 0.5);
            const bGr = g.createLinearGradient(0, -4, 0, 4);
            bGr.addColorStop(0, '#ffffff');
            bGr.addColorStop(0.45, '#9ea8b8');
            bGr.addColorStop(1, '#363c47');
            g.fillStyle = bGr;
            g.fillRect(6, -3.5, 18, 7);
            g.fillStyle = '#252930';
            g.fillRect(21, -2.5, 4, 5);
            g.restore();
        }
        drawSphere(g, 0, 0, 11.5, '#ff9e9e', '#e02424', '#520606');
        return c;
    }

    function bakePuffer() {
        // Glossy purple rocket/sub hull with orange smokestack chimney! (56x56, facing +X)
        const c = makeCanvas(56, 56);
        const g = c.getContext('2d');
        g.translate(28, 28);
        // Orange rear fins
        g.fillStyle = '#e86e1c';
        g.beginPath(); g.moveTo(-10, -4); g.lineTo(-22, -16); g.lineTo(-16, -2); g.closePath(); g.fill();
        g.beginPath(); g.moveTo(-10, 4); g.lineTo(-22, 16); g.lineTo(-16, 2); g.closePath(); g.fill();
        // Orange top smokestack chimney
        const stGr = g.createLinearGradient(-4, -18, 6, -4);
        stGr.addColorStop(0, '#ffd06b');
        stGr.addColorStop(0.5, '#e86814');
        stGr.addColorStop(1, '#7a2c04');
        g.fillStyle = stGr;
        g.fillRect(-3, -17, 7, 12);
        g.fillStyle = '#2e1608';
        g.beginPath(); g.ellipse(0.5, -17, 4.5, 2, 0, 0, TAU); g.fill();
        // Glossy purple torpedo hull
        const hGr = g.createRadialGradient(4, -5, 2, 0, 0, 20);
        hGr.addColorStop(0, '#f0a6ff');
        hGr.addColorStop(0.42, '#9c36e8');
        hGr.addColorStop(1, '#3b0b66');
        g.fillStyle = hGr;
        g.beginPath();
        g.ellipse(1, 1, 19, 9.5, 0, 0, TAU);
        g.fill();
        return c;
    }

    function bakeHammerhead() {
        // Glossy orange-and-blue winged chassis towing a spiked iron wrecking ball! (64x56, facing +X)
        const c = makeCanvas(64, 56);
        const g = c.getContext('2d');
        g.translate(32, 28);
        // Tether chain
        g.strokeStyle = '#9aa6b8';
        g.lineWidth = 2.5;
        g.beginPath(); g.moveTo(-2, 0); g.lineTo(-14, 0); g.stroke();
        // Spiked metallic wrecking ball at rear
        g.strokeStyle = '#d8dee8';
        g.lineWidth = 2;
        for (let k = 0; k < 8; k++) {
            const a = k * (TAU / 8);
            g.beginPath();
            g.moveTo(-16, 0);
            g.lineTo(-16 + Math.cos(a) * 14, Math.sin(a) * 14);
            g.stroke();
        }
        drawSphere(g, -16, 0, 9.5, '#c8d0dc', '#5f6878', '#1d2028');
        // Forward glossy orange-gold armored head with cobalt dome
        const oGr = g.createRadialGradient(12, -5, 2, 10, 0, 16);
        oGr.addColorStop(0, '#ffe38a');
        oGr.addColorStop(0.45, '#eb6f14');
        oGr.addColorStop(1, '#6b2404');
        g.fillStyle = oGr;
        g.beginPath();
        g.moveTo(24, 0); g.quadraticCurveTo(16, -15, -2, -10); g.lineTo(-5, 0);
        g.lineTo(-2, 10); g.quadraticCurveTo(16, 15, 24, 0);
        g.closePath();
        g.fill();
        drawSphere(g, 8, -2, 6, '#a6d8ff', '#2a6ef0', '#0d2266');
        return c;
    }

    function bakeSlicer() {
        // Purple thruster body with 3 wicked silver metallic trident blades! (58x56, facing +X)
        const c = makeCanvas(58, 56);
        const g = c.getContext('2d');
        g.translate(29, 28);
        // 3 gleaming silver trident blades pointing forward
        const bladeGr = g.createLinearGradient(0, -14, 24, 14);
        bladeGr.addColorStop(0, '#ffffff');
        bladeGr.addColorStop(0.5, '#b8c4d4');
        bladeGr.addColorStop(1, '#525c6e');
        g.fillStyle = bladeGr;
        // Center blade
        g.beginPath(); g.moveTo(26, 0); g.lineTo(2, -5); g.lineTo(2, 5); g.closePath(); g.fill();
        // Upper & lower curved pincer blades
        g.beginPath(); g.moveTo(22, -11); g.quadraticCurveTo(8, -14, -4, -6); g.lineTo(4, -3); g.closePath(); g.fill();
        g.beginPath(); g.moveTo(22, 11); g.quadraticCurveTo(8, 14, -4, 6); g.lineTo(4, 3); g.closePath(); g.fill();
        // Glossy violet rear thruster pod with crimson collar
        const pGr = g.createLinearGradient(-22, -9, 2, 9);
        pGr.addColorStop(0, '#eb9eff');
        pGr.addColorStop(0.5, '#8c2ee0');
        pGr.addColorStop(1, '#360a5e');
        g.fillStyle = pGr;
        g.beginPath(); g.roundRect(-20, -8, 22, 16, 6); g.fill();
        g.fillStyle = '#e83448';
        g.fillRect(-10, -8, 5, 16);
        return c;
    }

    function bakeSludger() {
        // Authentic 1991 Sludger ("cosmic chicken"): glossy clustered grape-purple 3D spheres! (56x56)
        const c = makeCanvas(56, 56);
        const g = c.getContext('2d');
        g.translate(28, 28);
        const orbs = [[-9, -6, 10], [8, -8, 9.5], [-7, 9, 10.5], [9, 6, 9], [0, 0, 11.5]];
        for (const [x, y, r] of orbs) {
            drawSphere(g, x, y, r, '#f0b8ff', '#8f24e6', '#2b064d');
        }
        return c;
    }

    function bakeYummyCross(light, mid, dark) {
        // Glossy 3D + cross ("Yummies": Blue Parts, Red Fuel, Green Repair) (32x32)
        const c = makeCanvas(32, 32);
        const g = c.getContext('2d');
        const gr = g.createLinearGradient(4, 4, 28, 28);
        gr.addColorStop(0, light);
        gr.addColorStop(0.5, mid);
        gr.addColorStop(1, dark);
        g.fillStyle = gr;
        g.beginPath();
        g.roundRect(11, 3, 10, 26, 3);
        g.roundRect(3, 11, 26, 10, 3);
        g.fill();
        g.strokeStyle = 'rgba(255,255,255,0.65)';
        g.lineWidth = 1.2;
        g.strokeRect(12, 4, 8, 24);
        return c;
    }

    function drawOrbLight(ctx, cx, cy, r, color) {
        const pal = {
            blue: ['#a6dcff', '#2466f0', '#0b1e66'],
            green: ['#c2ffc2', '#1ec23c', '#064014'],
            yellow: ['#fff8b0', '#e6bd12', '#5e4400'],
            red: ['#ffb5b5', '#e02424', '#520606'],
            gray: ['#767d8a', '#3b3f47', '#14161a'],
        }[color] || ['#767d8a', '#3b3f47', '#14161a'];
        drawSphere(ctx, cx, cy, r, pal[0], pal[1], pal[2]);
    }

    class Renderer {
        constructor() {
            this.ship = bakePlayerShip();
            this.homeBase = bakeYourBase();
            this.enemyBase = bakeEnemyBase();
            this.astBig = bakeAsteroid(true);
            this.astSmall = bakeAsteroid(false);
            this.enemies = {
                multiblaster: bakeMultiBlaster(),
                puffer: bakePuffer(),
                hammerhead: bakeHammerhead(),
                slicer: bakeSlicer(),
                sludger: bakeSludger(),
            };
            this.yummies = {
                parts: bakeYummyCross('#9cc8ff', '#2464f0', '#0d2273'),
                fuel: bakeYummyCross('#ffa8a8', '#e82929', '#610909'),
                repair: bakeYummyCross('#a8ffb8', '#22cc4c', '#0a4f1b'),
            };
            this.shots = [1, 2, 3].map(tier => {
                const sz = 24;
                const c = makeCanvas(sz, sz);
                const g = c.getContext('2d');
                const r = tier === 1 ? 4.5 : tier === 2 ? 6.8 : 9.2;
                if (tier === 1) drawSphere(g, 12, 12, r, '#fff5a8', '#f59e18', '#783400');
                else if (tier === 2) drawSphere(g, 12, 12, r, '#ffd699', '#eb5718', '#6b1200');
                else drawSphere(g, 12, 12, r, '#ffb8b8', '#e81c28', '#5c050a');
                return c;
            });
            this.purpleMine = (() => {
                const c = makeCanvas(28, 28);
                drawSphere(c.getContext('2d'), 14, 14, 10, '#f5c2ff', '#9c2be8', '#2d064f');
                return c;
            })();
        }

        draw(ctx, world, { width: W, height: H, config, insets = { bottom: 0 }, touchPoint = null }) {
            const palette = config.palette || 'classic';
            const mode = config.hud || 'adaptive';
            const showSidebar = mode === 'full' || (mode === 'adaptive' && world.manual);
            const sidebarW = showSidebar ? Math.min(182, Math.max(148, Math.round(W * 0.16))) : 0;
            const viewW = W - sidebarW;

            ctx.fillStyle = palette === 'phosphor' ? '#020b05' : '#000000';
            ctx.fillRect(0, 0, W, H);

            const shkX = world.shake > 0.2 ? Math.sin(world.time * 61) * world.shake : 0;
            const shkY = world.shake > 0.2 ? Math.cos(world.time * 53) * world.shake : 0;
            const toScreen = (wx, wy) => [
                viewW * 0.5 + FringeLogic.delta(world.camX, wx, world.size) + shkX,
                H * 0.5 + FringeLogic.delta(world.camY, wy, world.size) + shkY,
            ];

            ctx.save();
            ctx.beginPath();
            ctx.rect(0, 0, viewW, H);
            ctx.clip();

            // 1. Crisp deep-black starfield speckled with tiny colored 1991 Mac stars
            for (const st of world.stars) {
                const sx = ((viewW * 0.5 + FringeLogic.delta(world.camX * st.depth, st.x, world.size)) % viewW + viewW) % viewW;
                const sy = ((H * 0.5 + FringeLogic.delta(world.camY * st.depth, st.y, world.size)) % H + H) % H;
                ctx.fillStyle = palette === 'phosphor' ? '#58e882' : st.tint;
                ctx.globalAlpha = 0.3 + st.depth * 0.7;
                ctx.fillRect(sx, sy, st.size, st.size);
            }
            ctx.globalAlpha = 1;

            // 2. Your Base (spoked silver-blue wheel station!)
            {
                const [bx, by] = toScreen(world.homeBase.x, world.homeBase.y);
                if (bx > -80 && bx < viewW + 80 && by > -80 && by < H + 80) {
                    ctx.save();
                    ctx.translate(bx, by);
                    ctx.rotate(world.homeBase.angle);
                    ctx.drawImage(this.homeBase, -56, -56);
                    ctx.restore();
                }
            }

            // 3. Enemy Base (massive jagged dark-gray asteroid fortress!)
            if (world.enemyBase) {
                const eb = world.enemyBase;
                const [ex, ey] = toScreen(eb.x, eb.y);
                if (ex > -100 && ex < viewW + 100 && ey > -100 && ey < H + 100) {
                    ctx.save();
                    ctx.translate(ex, ey);
                    ctx.rotate(eb.angle);
                    ctx.drawImage(this.enemyBase, -66, -66);
                    if (eb.hitFlash > 0.2) {
                        ctx.globalAlpha = eb.hitFlash * 0.45;
                        ctx.fillStyle = '#ffffff';
                        ctx.beginPath(); ctx.arc(0, 0, eb.radius, 0, TAU); ctx.fill();
                    }
                    ctx.restore();
                }
            }

            // 4. Pushable 3D Cratered Asteroids ("Rocko and Pebbles")
            for (const a of world.asteroids) {
                const [ax, ay] = toScreen(a.x, a.y);
                if (ax < -50 || ax > viewW + 50 || ay < -50 || ay > H + 50) continue;
                const spr = a.big ? this.astBig : this.astSmall;
                ctx.save();
                ctx.translate(ax, ay);
                ctx.rotate(a.angle);
                ctx.drawImage(spr, -spr.width * 0.5, -spr.height * 0.5);
                ctx.restore();
            }

            // 5. Puffer smoke clouds
            for (const sm of world.smokePuffs) {
                const [sx, sy] = toScreen(sm.x, sm.y);
                if (sx < -40 || sx > viewW + 40 || sy < -40 || sy > H + 40) continue;
                const a = Math.max(0, 1 - sm.age / sm.life) * 0.36;
                ctx.fillStyle = `rgba(190, 198, 214, ${a.toFixed(3)})`;
                ctx.beginPath(); ctx.arc(sx, sy, sm.r, 0, TAU); ctx.fill();
            }

            // 6. Collectible Yummies & Power-Ups
            for (const pod of world.pods) {
                const [px, py] = toScreen(pod.x, pod.y);
                if (px < -30 || px > viewW + 30 || py < -30 || py > H + 30) continue;
                const pulse = 1 + Math.sin(world.time * 6 + pod.age * 4) * 0.08;
                ctx.save();
                ctx.translate(px, py);
                ctx.scale(pulse, pulse);
                if (this.yummies[pod.kind]) {
                    ctx.drawImage(this.yummies[pod.kind], -16, -16);
                } else if (pod.kind === 'shield') {
                    // Metallic red-cored Invulnerability shield badge!
                    ctx.fillStyle = '#aeb8c8';
                    ctx.beginPath(); ctx.roundRect(-11, -12, 22, 22, 5); ctx.fill();
                    ctx.fillStyle = '#d92828';
                    ctx.fillRect(-7, -7, 14, 11);
                    ctx.fillStyle = '#ffffff';
                    ctx.fillRect(-4, -4, 8, 5);
                } else if (pod.kind === 'turbo') {
                    // Stacked red Double Chevron Turbo!
                    ctx.fillStyle = '#ff4438';
                    ctx.beginPath(); ctx.moveTo(0, -13); ctx.lineTo(11, -2); ctx.lineTo(-11, -2); ctx.closePath(); ctx.fill();
                    ctx.beginPath(); ctx.moveTo(0, -2); ctx.lineTo(11, 9); ctx.lineTo(-11, 9); ctx.closePath(); ctx.fill();
                } else if (pod.kind === 'double') {
                    // Glossy blue orb with glowing red '2'!
                    drawSphere(ctx, 0, 0, 12, '#8ac4ff', '#1c52d6', '#081852');
                    ctx.fillStyle = '#ff3838';
                    ctx.font = '900 15px system-ui, sans-serif';
                    ctx.textAlign = 'center';
                    ctx.textBaseline = 'middle';
                    ctx.fillText('2', 0, 1);
                } else {
                    // Weapon upgrade orb (big glossy red sphere!)
                    ctx.drawImage(this.shots[2], -12, -12);
                }
                ctx.restore();
            }

            // 7. Glossy purple Sludger mines
            for (const m of world.mines) {
                const [mx, my] = toScreen(m.x, m.y);
                if (mx < -24 || mx > viewW + 24 || my < -24 || my > H + 24) continue;
                const sc = 0.85 + 0.18 * Math.sin(world.time * 8 + m.age * 4);
                ctx.save();
                ctx.translate(mx, my);
                ctx.scale(sc, sc);
                ctx.drawImage(this.purpleMine, -14, -14);
                ctx.restore();
            }

            // 8. Authentic 1991 Bestiary Enemies
            for (const e of world.enemies) {
                const [ex, ey] = toScreen(e.x, e.y);
                if (ex < -60 || ex > viewW + 60 || ey < -60 || ey > H + 60) continue;
                const spr = this.enemies[e.kind] || this.enemies.sludger;
                ctx.save();
                ctx.translate(ex, ey);
                ctx.rotate(e.angle);
                ctx.drawImage(spr, -spr.width * 0.5, -spr.height * 0.5);
                if (e.hitFlash > 0.25) {
                    ctx.globalAlpha = e.hitFlash * 0.55;
                    ctx.fillStyle = '#ffffff';
                    ctx.beginPath(); ctx.arc(0, 0, e.radius * 0.85, 0, TAU); ctx.fill();
                }
                ctx.restore();
            }

            // 9. Glossy 3D Player Shots & Enemy Plasma Orbs
            for (const b of world.bullets) {
                const [bx, by] = toScreen(b.x, b.y);
                if (bx < -20 || bx > viewW + 20 || by < -20 || by > H + 20) continue;
                const spr = this.shots[Math.max(0, Math.min(2, (b.tier || 1) - 1))];
                ctx.drawImage(spr, bx - 12, by - 12);
            }
            for (const b of world.enemyBullets) {
                const [bx, by] = toScreen(b.x, b.y);
                if (bx < -16 || bx > viewW + 16 || by < -16 || by > H + 16) continue;
                drawSphere(ctx, bx, by, 4.5, '#fff0b3', b.color, '#5c0e05');
            }

            // 10. Your Glossy Royal-Blue Delta Ship
            if (world.ship && world.ship.alive) {
                const s = world.ship;
                const [sx, sy] = toScreen(s.x, s.y);
                ctx.save();
                ctx.translate(sx, sy);
                ctx.rotate(s.angle);
                if (s.thrusting) {
                    const fl = 10 + Math.sin(world.time * 48) * 5 + (s.turboTimer > 0 ? 11 : 0);
                    ctx.fillStyle = s.turboTimer > 0 ? '#66f2ff' : '#ff8c2e';
                    ctx.beginPath();
                    ctx.moveTo(-15, -5); ctx.lineTo(-15 - fl, 0); ctx.lineTo(-15, 5);
                    ctx.closePath(); ctx.fill();
                    ctx.fillStyle = '#fff8bd';
                    ctx.beginPath();
                    ctx.moveTo(-15, -2.2); ctx.lineTo(-15 - fl * 0.55, 0); ctx.lineTo(-15, 2.2);
                    ctx.closePath(); ctx.fill();
                }
                ctx.drawImage(this.ship, -28, -28);
                if (s.invuln > 0) {
                    ctx.strokeStyle = '#7bf0ff';
                    ctx.globalAlpha = 0.45 + 0.35 * Math.sin(world.time * 18);
                    ctx.lineWidth = 2.4;
                    ctx.beginPath(); ctx.arc(0, 0, s.radius + 8, 0, TAU); ctx.stroke();
                }
                ctx.restore();
            }

            // 11. Sparks & Explosions
            for (const p of world.vfx) {
                const [px, py] = toScreen(p.x, p.y);
                if (px < -20 || px > viewW + 20 || py < -20 || py > H + 20) continue;
                ctx.globalAlpha = Math.max(0, 1 - p.age / p.life);
                ctx.fillStyle = p.color;
                ctx.fillRect(px - p.size * 0.5, py - p.size * 0.5, p.size, p.size);
            }
            ctx.globalAlpha = 1;

            // Touch reticle in manual touch mode
            if (touchPoint && world.manual) {
                this._drawTouchReticle(ctx, viewW, H, touchPoint);
            }

            // Wave Banner & Summary Card
            if (world.waveBanner > 0) {
                ctx.globalAlpha = Math.min(1, world.waveBanner);
                ctx.font = '700 17px ui-monospace, SFMono-Regular, monospace';
                ctx.fillStyle = '#d470ff';
                ctx.textAlign = 'center';
                ctx.fillText(`LEVEL ${world.wave} · DESTROY THE ENEMY BASE`, viewW * 0.5, 38);
                ctx.globalAlpha = 1;
            }
            if (world.summaryCard) {
                const cw = 280, ch = 100;
                const cx = (viewW - cw) * 0.5;
                const cy = Math.min(H - ch - (insets.bottom || 0) - 24, H * 0.5 - ch * 0.5);
                ctx.fillStyle = 'rgba(6, 8, 18, 0.92)';
                ctx.strokeStyle = '#9aa8c2';
                ctx.lineWidth = 1.5;
                ctx.beginPath(); ctx.roundRect(cx, cy, cw, ch, 6); ctx.fill(); ctx.stroke();
                ctx.textAlign = 'center';
                ctx.font = '700 14px ui-monospace, SFMono-Regular, monospace';
                ctx.fillStyle = '#ff7066';
                ctx.fillText('FLEET DESTROYED — NEW PATROL', viewW * 0.5, cy + 28);
                ctx.fillStyle = '#eef4ff';
                ctx.font = '600 13px ui-monospace, SFMono-Regular, monospace';
                ctx.fillText(`SCORE ${world.summaryCard.score.toLocaleString()} · LEVEL ${world.summaryCard.wave}`, viewW * 0.5, cy + 56);
                ctx.fillStyle = '#8ec8ff';
                ctx.font = '600 11px ui-monospace, SFMono-Regular, monospace';
                ctx.fillText(`${world.summaryCard.destroyed} HOSTILES DESTROYED`, viewW * 0.5, cy + 78);
            }
            ctx.restore();

            // 12. Authentic 1991 Macintosh Right-Hand Sidebar HUD (or Minimal corner readout in autopilot)
            if (showSidebar) {
                this._drawClassicSidebar(ctx, world, viewW, sidebarW, H, insets);
            } else if (mode === 'minimal' || (mode === 'adaptive' && !world.manual)) {
                this._drawMinimalHud(ctx, world, W);
            }

            // 13. Display style filters
            if (palette === 'phosphor') {
                ctx.save();
                ctx.globalCompositeOperation = 'color';
                ctx.fillStyle = '#38d96c';
                ctx.fillRect(0, 0, W, H);
                ctx.restore();
            }
            if (palette === 'crt' || palette === 'phosphor') {
                ctx.fillStyle = 'rgba(0,0,0,0.16)';
                for (let y = 0; y < H; y += 3) ctx.fillRect(0, y, W, 1);
            }
        }

        _drawClassicSidebar(ctx, world, x, w, H, insets) {
            ctx.save();
            ctx.fillStyle = '#000000';
            ctx.fillRect(x, 0, w, H);
            ctx.strokeStyle = '#788090';
            ctx.lineWidth = 1;
            ctx.beginPath(); ctx.moveTo(x + 0.5, 0); ctx.lineTo(x + 0.5, H); ctx.stroke();

            const pad = 8;
            const innerW = w - pad * 2;
            const rx = x + pad;
            const ry = pad;

            // 1. Top Square White-Bordered Tactical Radar
            const rSize = Math.min(innerW, Math.round(H * 0.34));
            ctx.fillStyle = '#000000';
            ctx.fillRect(rx, ry, rSize, rSize);
            ctx.strokeStyle = '#9aa2b2';
            ctx.strokeRect(rx + 0.5, ry + 0.5, rSize - 1, rSize - 1);

            const s = world.ship;
            const rHealth = s ? s.systems.radar / 100 : 1;
            const flicker = rHealth < 0.7 && Math.sin(world.time * 41) > (rHealth - 0.15);
            if (!flicker && s) {
                const rcx = rx + rSize * 0.5;
                const rcy = ry + rSize * 0.5;
                const rScale = (rSize * 0.45) / (world.size * 0.5);
                const blip = (wx, wy, col, sz = 2.5) => {
                    const bx = rcx + FringeLogic.delta(s.x, wx, world.size) * rScale;
                    const by = rcy + FringeLogic.delta(s.y, wy, world.size) * rScale;
                    ctx.fillStyle = col;
                    ctx.fillRect(bx - sz * 0.5, by - sz * 0.5, sz, sz);
                };
                // Asteroids (dim gray)
                for (const a of world.asteroids) blip(a.x, a.y, '#6d7585', 2);
                // Yummies (bright green)
                for (const p of world.pods) blip(p.x, p.y, '#45e66b', 2.5);
                // Your Base (bright blue)
                blip(world.homeBase.x, world.homeBase.y, '#57a8ff', 4.5);
                // Enemy Base (bright red)
                if (world.enemyBase) blip(world.enemyBase.x, world.enemyBase.y, '#ff4545', 5);
                // Enemies (yellow/magenta)
                for (const e of world.enemies) blip(e.x, e.y, e.kind === 'sludger' ? '#d470ff' : '#ffcf45', 3);
                // Player center dot
                ctx.fillStyle = '#ffffff';
                ctx.fillRect(rcx - 1.5, rcy - 1.5, 3, 3);
            }

            // 2. Classic Framed System Status Box right below Radar!
            const boxY = ry + rSize + 8;
            const boxH = Math.max(240, H - boxY - pad - (insets.bottom || 0));
            ctx.strokeStyle = '#8b93a3';
            ctx.strokeRect(rx + 0.5, boxY + 0.5, innerW - 1, boxH - 1);

            const lx = rx + 8;
            const orbX = rx + innerW - 60;
            let y = boxY + 20;
            ctx.font = '500 11px -apple-system, BlinkMacSystemFont, "Geneva", sans-serif';
            ctx.textAlign = 'left';

            const drawOrbRow = (label, pct, fullColor = 'blue') => {
                ctx.fillStyle = '#b8c0cf';
                ctx.fillText(label, lx, y);
                const lit = Math.ceil((pct / 100) * 4);
                for (let k = 0; k < 4; k++) {
                    const col = k < lit
                        ? (pct <= 28 ? 'red' : pct <= 55 ? 'yellow' : fullColor)
                        : 'gray';
                    drawOrbLight(ctx, orbX + k * 14, y - 3.5, 4.5, col);
                }
                y += 17;
            };

            // Condition (4 glossy orb lights: blue, green, yellow/red)
            if (s) {
                ctx.fillStyle = '#b8c0cf';
                ctx.fillText('Condition:', lx, y);
                const cLit = Math.ceil((s.condition / 100) * 4);
                const cCols = ['blue', 'green', 'yellow', 'red'];
                for (let k = 0; k < 4; k++) {
                    drawOrbLight(ctx, orbX + k * 14, y - 3.5, 4.5, k < cLit ? cCols[k] : 'gray');
                }
                y += 19;

                // Fuel Level (authentic Green 60% | Yellow 20% | Red 20% segmented bar!)
                ctx.fillStyle = '#b8c0cf';
                ctx.fillText('Fuel Level:', lx, y);
                const barW = 54, barH = 8;
                const bx = orbX - 4, by = y - 7.5;
                ctx.fillStyle = '#22c442'; ctx.fillRect(bx, by, barW * 0.6, barH);
                ctx.fillStyle = '#ebd024'; ctx.fillRect(bx + barW * 0.6, by, barW * 0.2, barH);
                ctx.fillStyle = '#e02828'; ctx.fillRect(bx + barW * 0.8, by, barW * 0.2, barH);
                const fillW = barW * (s.fuel / 100);
                ctx.fillStyle = '#000000';
                ctx.fillRect(bx + fillW, by, barW - fillW, barH);
                ctx.strokeStyle = '#6f7785';
                ctx.strokeRect(bx - 0.5, by - 0.5, barW + 1, barH + 1);
                y += 22;

                // Damage Control header + 5 authentic rows
                ctx.fillStyle = '#9aa2b2';
                ctx.fillText('Damage Control:', lx, y);
                y += 17;
                drawOrbRow('Engines:', s.systems.engines, 'blue');
                drawOrbRow('Turn Jets:', s.systems.turnJets, 'blue');
                drawOrbRow('Guns:', s.systems.guns, 'blue');
                drawOrbRow('Scanner:', s.systems.scanner, 'blue');
                drawOrbRow('Radar:', s.systems.radar, 'blue');
                y += 5;

                // Spare Parts (solid royal blue horizontal gauge!)
                ctx.fillStyle = '#b8c0cf';
                ctx.fillText('Spare Parts:', lx, y);
                const spx = orbX - 4, spy = y - 7.5;
                ctx.fillStyle = '#1d4be0';
                ctx.fillRect(spx, spy, barW * (s.spareParts / 100), barH);
                ctx.strokeStyle = '#6f7785';
                ctx.strokeRect(spx - 0.5, spy - 0.5, barW + 1, barH + 1);
                y += 24;

                // Lives: mini royal-blue ship icon = N
                ctx.drawImage(this.ship, 0, 0, 56, 56, lx, y - 13, 22, 22);
                ctx.fillStyle = '#c8d0de';
                ctx.fillText(`= ${world.lives}`, lx + 26, y + 2);
                y += 26;

                // Invulnerability Shield & Double-Chevron Turbo badges
                const ix = rx + innerW * 0.5 - 22;
                ctx.globalAlpha = s.shieldCharges > 0 || s.invuln > 0 ? 1 : 0.3;
                ctx.fillStyle = '#aeb8c8'; ctx.fillRect(ix, y - 11, 16, 16);
                ctx.fillStyle = '#d92828'; ctx.fillRect(ix + 3, y - 8, 10, 8);
                ctx.fillStyle = '#ffffff'; ctx.fillRect(ix + 5, y - 6, 6, 4);

                ctx.globalAlpha = s.turboCharges > 0 || s.turboTimer > 0 ? 1 : 0.3;
                ctx.fillStyle = '#ff4438';
                ctx.beginPath(); ctx.moveTo(ix + 34, y - 11); ctx.lineTo(ix + 42, y - 3); ctx.lineTo(ix + 26, y - 3); ctx.closePath(); ctx.fill();
                ctx.beginPath(); ctx.moveTo(ix + 34, y - 3); ctx.lineTo(ix + 42, y + 5); ctx.lineTo(ix + 26, y + 5); ctx.closePath(); ctx.fill();
                ctx.globalAlpha = 1;
                y += 26;

                // Score & Level readouts
                ctx.fillStyle = '#b8c0cf';
                ctx.fillText('Score:', lx, y);
                ctx.textAlign = 'right';
                ctx.fillStyle = world.doubleTimer > 0 ? '#7bf0ff' : '#e6edf8';
                ctx.fillText(world.score.toLocaleString(), rx + innerW - 10, y);
                y += 17;
                ctx.textAlign = 'left';
                ctx.fillStyle = '#b8c0cf';
                ctx.fillText('Level:', lx, y);
                ctx.textAlign = 'right';
                ctx.fillStyle = '#e6edf8';
                ctx.fillText(String(world.wave), rx + innerW - 10, y);
            }
            ctx.restore();
        }

        _drawMinimalHud(ctx, world, W) {
            ctx.save();
            ctx.fillStyle = 'rgba(0, 0, 0, 0.58)';
            ctx.strokeStyle = 'rgba(138, 160, 198, 0.32)';
            ctx.lineWidth = 1;
            ctx.beginPath(); ctx.roundRect(14, 14, 152, 42, 8); ctx.fill(); ctx.stroke();
            ctx.font = '700 12px ui-monospace, SFMono-Regular, monospace';
            ctx.fillStyle = '#e6effc';
            ctx.textAlign = 'left';
            ctx.fillText(`SCORE ${world.score.toLocaleString()}`, 24, 32);
            ctx.font = '600 11px ui-monospace, SFMono-Regular, monospace';
            ctx.fillStyle = '#8ec8ff';
            ctx.fillText(`LEVEL ${world.wave} · ${world.enemies.length} LEFT`, 24, 47);

            // Compact square radar in top-right
            const rSize = 76;
            const rx = W - rSize - 14, ry = 14;
            ctx.fillStyle = 'rgba(0, 0, 0, 0.68)';
            ctx.strokeStyle = 'rgba(154, 162, 178, 0.45)';
            ctx.strokeRect(rx + 0.5, ry + 0.5, rSize - 1, rSize - 1);
            ctx.fillRect(rx + 1, ry + 1, rSize - 2, rSize - 2);
            if (world.ship) {
                const rcx = rx + rSize * 0.5, rcy = ry + rSize * 0.5;
                const rScale = (rSize * 0.45) / (world.size * 0.5);
                const blip = (wx, wy, col, sz = 2.5) => {
                    const bx = rcx + FringeLogic.delta(world.ship.x, wx, world.size) * rScale;
                    const by = rcy + FringeLogic.delta(world.ship.y, wy, world.size) * rScale;
                    ctx.fillStyle = col;
                    ctx.fillRect(bx - sz * 0.5, by - sz * 0.5, sz, sz);
                };
                blip(world.homeBase.x, world.homeBase.y, '#57a8ff', 4);
                if (world.enemyBase) blip(world.enemyBase.x, world.enemyBase.y, '#ff4545', 4.5);
                for (const e of world.enemies) blip(e.x, e.y, '#ffcf45', 2.5);
                ctx.fillStyle = '#ffffff';
                ctx.fillRect(rcx - 1.5, rcy - 1.5, 3, 3);
            }
            ctx.restore();
        }

        _drawTouchReticle(ctx, W, H, pt) {
            const cx = W * 0.5, cy = H * 0.5;
            const dx = pt.x - cx, dy = pt.y - cy;
            const dist = Math.hypot(dx, dy);
            ctx.save();
            if (dist > 28) {
                const ux = dx / dist, uy = dy / dist;
                ctx.strokeStyle = '#7bf0ff';
                ctx.globalAlpha = 0.24;
                ctx.lineWidth = 2;
                ctx.setLineDash([4, 6]);
                ctx.beginPath();
                ctx.moveTo(cx + ux * 26, cy + uy * 26);
                ctx.lineTo(pt.x - ux * 18, pt.y - uy * 18);
                ctx.stroke();
                ctx.setLineDash([]);
            }
            ctx.globalAlpha = 0.38;
            ctx.strokeStyle = '#ffffff';
            ctx.lineWidth = 2;
            ctx.beginPath(); ctx.arc(pt.x, pt.y, 18, 0, TAU); ctx.stroke();
            ctx.globalAlpha = 0.72;
            ctx.fillStyle = '#7bf0ff';
            ctx.beginPath(); ctx.arc(pt.x, pt.y, 4, 0, TAU); ctx.fill();
            ctx.restore();
        }
    }

    return { Renderer };
})();
