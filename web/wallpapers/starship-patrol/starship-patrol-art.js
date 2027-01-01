// ============================================================================
// Starship Patrol — retro sci-fi procedural art & bridge viewscreen renderer
// (SPEC §10.60).
//
// Original procedural artwork for the USS Odyssey (NX-407), strange alien
// worlds, spinning geometric warning buoy, frontier orbital starbase,
// shimmering cloaked cruisers, ionized nebula anomalies, and retro CRT bezel.
// ============================================================================

const StarshipArt = (() => {
    'use strict';

    const TAU = Math.PI * 2;

    function makeCanvas(w, h) {
        const c = document.createElement('canvas');
        c.width = w;
        c.height = h;
        return c;
    }

    function bakeStarship() {
        // Crisp retro 90s sci-fi cruiser sprite (3/4 heroic view, 220x120)
        const c = makeCanvas(220, 120);
        const g = c.getContext('2d');

        // Far warp nacelle (upper-left behind saucer)
        g.fillStyle = '#536275';
        g.beginPath();
        g.roundRect(18, 22, 92, 14, 6);
        g.fill();
        g.fillStyle = '#8b9db5';
        g.fillRect(26, 24, 74, 4);
        // Far nacelle glowing collector cap & warp grill
        g.fillStyle = '#ff6b4a';
        g.beginPath();
        g.arc(109, 29, 6.5, 0, TAU);
        g.fill();
        g.fillStyle = '#ffd18c';
        g.beginPath();
        g.arc(110, 28, 3, 0, TAU);
        g.fill();
        g.fillStyle = '#54d9ff';
        g.fillRect(24, 28, 72, 3);

        // Far nacelle pylon
        g.fillStyle = '#5c6b7e';
        g.beginPath();
        g.moveTo(64, 35); g.lineTo(80, 35); g.lineTo(94, 66); g.lineTo(79, 66);
        g.closePath();
        g.fill();

        // Secondary engineering hull (cylindrical)
        const engGr = g.createLinearGradient(0, 56, 0, 86);
        engGr.addColorStop(0, '#cfd9e8');
        engGr.addColorStop(0.5, '#95a5ba');
        engGr.addColorStop(1, '#4c5a6d');
        g.fillStyle = engGr;
        g.beginPath();
        g.ellipse(106, 71, 46, 14, 0.04, 0, TAU);
        g.fill();

        // Glowing cobalt navigational deflector dish at bow of secondary hull
        g.fillStyle = '#1b4078';
        g.beginPath();
        g.ellipse(150, 72, 7, 11, 0.08, 0, TAU);
        g.fill();
        g.fillStyle = '#56c7ff';
        g.beginPath();
        g.ellipse(151, 72, 4.5, 7.5, 0.08, 0, TAU);
        g.fill();
        g.fillStyle = '#dff7ff';
        g.beginPath();
        g.arc(152, 72, 2.5, 0, TAU);
        g.fill();

        // Dorsal neck connecting engineering hull to primary saucer
        g.fillStyle = '#9aaabf';
        g.beginPath();
        g.moveTo(116, 62); g.lineTo(138, 62); g.lineTo(148, 42); g.lineTo(124, 42);
        g.closePath();
        g.fill();

        // Primary Saucer Section (iconic bright hull disc with subtle ring plating)
        const sauGr = g.createLinearGradient(96, 18, 208, 64);
        sauGr.addColorStop(0, '#f2f6fc');
        sauGr.addColorStop(0.55, '#c4d0e0');
        sauGr.addColorStop(1, '#6f8096');
        g.fillStyle = sauGr;
        g.beginPath();
        g.ellipse(152, 41, 56, 20, 0.05, 0, TAU);
        g.fill();
        g.strokeStyle = '#506075';
        g.lineWidth = 1.6;
        g.stroke();

        // Saucer panel rings & upper bridge dome
        g.strokeStyle = 'rgba(60, 76, 98, 0.35)';
        g.lineWidth = 1.2;
        g.beginPath();
        g.ellipse(152, 40, 38, 13, 0.05, 0, TAU);
        g.stroke();
        g.fillStyle = '#e8effa';
        g.beginPath();
        g.ellipse(150, 34, 15, 6, 0.04, 0, TAU);
        g.fill();
        g.fillStyle = '#ffffff';
        g.beginPath();
        g.ellipse(150, 32, 7, 3, 0.04, 0, TAU);
        g.fill();

        // Warm cabin viewport windows along saucer rim
        g.fillStyle = '#ffe999';
        for (let i = 0; i < 9; i++) {
            const a = -0.35 + i * 0.14;
            const wx = 152 + Math.cos(a) * 46;
            const wy = 42 + Math.sin(a) * 15;
            g.fillRect(wx, wy, 3, 2);
        }
        // Subtle hull pennant stripe + red/green nav lights
        g.fillStyle = '#d9534f';
        g.fillRect(195, 42, 4, 3);
        g.fillStyle = '#4ad97c';
        g.fillRect(102, 39, 4, 3);

        // Near warp pylon & foreground warp nacelle
        g.fillStyle = '#7e8fa6';
        g.beginPath();
        g.moveTo(76, 72); g.lineTo(94, 72); g.lineTo(72, 92); g.lineTo(58, 92);
        g.closePath();
        g.fill();

        const nacGr = g.createLinearGradient(0, 82, 0, 102);
        nacGr.addColorStop(0, '#dde6f4');
        nacGr.addColorStop(0.55, '#95a5ba');
        nacGr.addColorStop(1, '#4c596b');
        g.fillStyle = nacGr;
        g.beginPath();
        g.roundRect(12, 84, 102, 16, 7);
        g.fill();
        g.fillStyle = '#48d6ff';
        g.fillRect(20, 91, 80, 4);
        g.fillStyle = '#dff8ff';
        g.fillRect(24, 92, 70, 1.5);
        // Glowing crimson Bussard collector dome
        g.fillStyle = '#ff5a36';
        g.beginPath();
        g.arc(113, 92, 8, 0, TAU);
        g.fill();
        g.fillStyle = '#ffd584';
        g.beginPath();
        g.arc(115, 90, 3.8, 0, TAU);
        g.fill();

        return c;
    }

    function bakeRivalCruiser() {
        // Sleek emerald-tinted avian-winged patrol cruiser (120x64)
        const c = makeCanvas(120, 64);
        const g = c.getContext('2d');
        // Swept forward wings
        g.fillStyle = '#2d5c48';
        g.beginPath();
        g.moveTo(86, 32); g.lineTo(44, 10); g.lineTo(14, 14); g.lineTo(40, 32);
        g.lineTo(14, 50); g.lineTo(44, 54);
        g.closePath();
        g.fill();
        g.strokeStyle = '#53a87e';
        g.lineWidth = 1.5;
        g.stroke();
        // Forward neck & command bulb
        g.fillStyle = '#448567';
        g.fillRect(58, 28, 38, 8);
        g.fillStyle = '#5eb089';
        g.beginPath();
        g.ellipse(100, 32, 12, 8, 0, 0, TAU);
        g.fill();
        // Glowing plasma wingtips & bridge eye
        g.fillStyle = '#7dffb2';
        g.fillRect(102, 30, 5, 4);
        g.fillStyle = '#ff6b57';
        g.beginPath();
        g.arc(16, 14, 3.5, 0, TAU);
        g.arc(16, 50, 3.5, 0, TAU);
        g.fill();
        return c;
    }

    function bakePlanet(theme) {
        const size = 280;
        const c = makeCanvas(size, size);
        const g = c.getContext('2d');
        const cx = size * 0.5, cy = size * 0.5, r = 112;

        g.save();
        g.beginPath();
        g.arc(cx, cy, r, 0, TAU);
        g.clip();

        if (theme === 'away') {
            // Lush emerald & ochre alien world
            const ocean = g.createRadialGradient(cx - 42, cy - 38, 12, cx, cy, r);
            ocean.addColorStop(0, '#4dd6c4');
            ocean.addColorStop(0.55, '#1d7a8a');
            ocean.addColorStop(1, '#092238');
            g.fillStyle = ocean;
            g.fillRect(0, 0, size, size);
            // Continents
            g.fillStyle = '#b89448';
            g.beginPath(); g.ellipse(cx - 26, cy - 22, 46, 26, -0.3, 0, TAU); g.fill();
            g.fillStyle = '#59a65e';
            g.beginPath(); g.ellipse(cx - 34, cy - 24, 32, 18, -0.2, 0, TAU); g.fill();
            g.beginPath(); g.ellipse(cx + 34, cy + 16, 42, 28, 0.4, 0, TAU); g.fill();
            // Cloud bands
            g.fillStyle = 'rgba(255,255,255,0.28)';
            for (let y = -76; y <= 76; y += 26) {
                g.beginPath();
                g.ellipse(cx + Math.sin(y) * 28, cy + y, 64, 8, 0.12, 0, TAU);
                g.fill();
            }
        } else {
            // Banded indigo-amber ringed gas giant
            const base = g.createLinearGradient(0, cy - r, 0, cy + r);
            base.addColorStop(0, '#435899');
            base.addColorStop(0.22, '#7d92cc');
            base.addColorStop(0.4, '#e6b87d');
            base.addColorStop(0.54, '#c77a52');
            base.addColorStop(0.72, '#697eb8');
            base.addColorStop(1, '#26335e');
            g.fillStyle = base;
            g.fillRect(0, 0, size, size);
            // Atmospheric bands & swirling storm eye
            g.fillStyle = 'rgba(255, 236, 198, 0.22)';
            for (let i = 0; i < 9; i++) {
                g.fillRect(0, cy - r + i * 26, size, 9);
            }
            g.fillStyle = '#f2a16b';
            g.beginPath();
            g.ellipse(cx + 22, cy + 14, 24, 13, 0.08, 0, TAU);
            g.fill();
            g.fillStyle = '#ffd5a8';
            g.beginPath();
            g.ellipse(cx + 20, cy + 13, 12, 6, 0.08, 0, TAU);
            g.fill();
        }

        // Terminator shadow (dramatic crescent lighting from upper-left!)
        const term = g.createRadialGradient(cx - 56, cy - 48, 22, cx + 18, cy + 14, r * 1.38);
        term.addColorStop(0, 'rgba(0,0,0,0)');
        term.addColorStop(0.58, 'rgba(0,0,0,0.12)');
        term.addColorStop(0.84, 'rgba(3,5,16,0.72)');
        term.addColorStop(1, 'rgba(2,3,10,0.94)');
        g.fillStyle = term;
        g.fillRect(0, 0, size, size);
        g.restore();

        // Atmospheric rim glow
        g.strokeStyle = theme === 'away' ? 'rgba(128, 242, 232, 0.45)' : 'rgba(164, 206, 255, 0.42)';
        g.lineWidth = 4;
        g.beginPath();
        g.arc(cx, cy, r + 1, Math.PI * 0.85, Math.PI * 1.85);
        g.stroke();
        return c;
    }

    class Renderer {
        constructor() {
            this.shipSprite = bakeStarship();
            this.rivalSprite = bakeRivalCruiser();
            this.planetGiant = bakePlanet('giant');
            this.planetAway = bakePlanet('away');
            this.nebulaCache = null;
            this.nebulaKey = '';
        }

        _getNebula(W, H) {
            const key = `${W}x${H}`;
            if (this.nebulaKey === key && this.nebulaCache) return this.nebulaCache;
            const c = makeCanvas(W, H);
            const g = c.getContext('2d');
            const blobs = [
                [0.68, 0.38, 0.42, 'rgba(186, 52, 146, 0.34)'],
                [0.52, 0.56, 0.38, 'rgba(72, 92, 212, 0.30)'],
                [0.78, 0.62, 0.32, 'rgba(240, 118, 72, 0.25)'],
                [0.34, 0.32, 0.30, 'rgba(54, 184, 198, 0.20)'],
            ];
            for (const [fx, fy, fr, col] of blobs) {
                const rad = Math.max(W, H) * fr;
                const gr = g.createRadialGradient(W * fx, H * fy, 10, W * fx, H * fy, rad);
                gr.addColorStop(0, col);
                gr.addColorStop(1, 'rgba(0,0,0,0)');
                g.fillStyle = gr;
                g.fillRect(0, 0, W, H);
            }
            this.nebulaCache = c;
            this.nebulaKey = key;
            return c;
        }

        draw(ctx, world, { width: W, height: H, config, insets = { bottom: 0 } }) {
            ctx.fillStyle = '#03050d';
            ctx.fillRect(0, 0, W, H);

            // 1. Streaming 3D Starfield (elongates into Warp Streaks during transitions!)
            const cx = W * 0.5, cy = H * 0.5;
            const fov = Math.min(W, H) * 0.65;
            const warp = world.warp;

            for (const s of world.stars) {
                const sx = cx + (s.x / s.z) * fov;
                const sy = cy + (s.y / s.z) * fov;
                if (sx < -40 || sx > W + 40 || sy < -40 || sy > H + 40) continue;
                const bright = Math.min(1, (1 - s.z) * 1.25 + 0.15);
                if (warp > 0.04) {
                    const prevZ = s.z + 0.04 + warp * 0.18;
                    const px = cx + (s.x / prevZ) * fov;
                    const py = cy + (s.y / prevZ) * fov;
                    ctx.strokeStyle = warp > 0.5 ? '#b3e5ff' : s.tint;
                    ctx.globalAlpha = bright * (0.65 + warp * 0.35);
                    ctx.lineWidth = Math.max(1, (1 - s.z) * 2.6);
                    ctx.beginPath();
                    ctx.moveTo(px, py);
                    ctx.lineTo(sx, sy);
                    ctx.stroke();
                } else {
                    const sz = s.z < 0.35 ? 2.2 : s.z < 0.7 ? 1.5 : 1.0;
                    ctx.globalAlpha = bright;
                    ctx.fillStyle = s.tint;
                    ctx.fillRect(sx, sy, sz, sz);
                }
            }
            ctx.globalAlpha = 1;

            // 2. Active Space Encounter Backdrop (fades gracefully during Warp Jump)
            const encAlpha = Math.max(0, 1 - warp * 1.6);
            const sc = world.currentScene();
            if (encAlpha > 0.02) {
                ctx.save();
                ctx.globalAlpha = encAlpha;
                if (sc.id === 'planet') this._drawPlanetScene(ctx, world, W, H, false);
                else if (sc.id === 'away') this._drawPlanetScene(ctx, world, W, H, true);
                else if (sc.id === 'buoy') this._drawBuoyScene(ctx, world, W, H);
                else if (sc.id === 'outpost') this._drawOutpostScene(ctx, world, W, H);
                else if (sc.id === 'nebula') this._drawNebulaScene(ctx, world, W, H);
                else if (sc.id === 'standoff') this._drawStandoffScene(ctx, world, W, H);
                ctx.restore();
            }

            // 3. Sensor Scan Beams (from Odyssey's deflector dish to target!)
            const shipX = world.ship.x * W;
            const shipY = world.ship.y * H;
            const shipScale = Math.max(0.65, Math.min(1.25, Math.min(W, H) / 720));

            for (const scan of world.scans) {
                const p = scan.age / scan.life;
                const a = Math.sin(p * Math.PI);
                const tx = scan.tx * W, ty = scan.ty * H;
                const ox = shipX + 42 * shipScale, oy = shipY + 12 * shipScale;
                ctx.save();
                ctx.globalAlpha = a * 0.45;
                ctx.fillStyle = '#4de8ff';
                ctx.beginPath();
                ctx.moveTo(ox, oy);
                ctx.lineTo(tx - 16, ty - 16);
                ctx.lineTo(tx + 16, ty + 16);
                ctx.closePath();
                ctx.fill();
                // Expanding telemetry ping ring at scanned coordinate
                ctx.globalAlpha = a * 0.85;
                ctx.strokeStyle = '#7bf2ff';
                ctx.lineWidth = 2;
                ctx.beginPath();
                ctx.arc(tx, ty, 10 + p * 44, 0, TAU);
                ctx.stroke();
                ctx.restore();
            }

            // 4. Our Explorer Starship — USS Odyssey (NX-407)
            ctx.save();
            ctx.translate(shipX, shipY);
            ctx.rotate(world.ship.angle);
            ctx.scale(shipScale, shipScale * (1 - Math.abs(world.ship.bank) * 0.3));
            // Subtle warp engine plasma wakes
            if (warp > 0.05) {
                ctx.globalAlpha = warp * 0.85;
                const wg = ctx.createLinearGradient(-180, 0, -40, 0);
                wg.addColorStop(0, 'rgba(72, 214, 255, 0)');
                wg.addColorStop(1, 'rgba(130, 238, 255, 0.95)');
                ctx.fillStyle = wg;
                ctx.fillRect(-190, -34, 130, 7);
                ctx.fillRect(-200, 28, 130, 9);
                ctx.globalAlpha = 1;
            }
            ctx.drawImage(this.shipSprite, -110, -60);
            ctx.restore();

            // 5. Display style overlays (CRT scanlines / Amber tactical filter)
            const style = config.style || 'vivid';
            if (style === 'amber') {
                ctx.save();
                ctx.globalCompositeOperation = 'color';
                ctx.fillStyle = '#ff9c2a';
                ctx.fillRect(0, 0, W, H);
                ctx.restore();
            }
            if (style === 'crt' || style === 'amber') {
                ctx.fillStyle = 'rgba(0, 0, 0, 0.16)';
                for (let y = 0; y < H; y += 3) ctx.fillRect(0, y, W, 1);
            }

            // 6. Optional Retro Bridge Viewscreen Chrome / Minimal Stardate
            const vs = config.viewscreen || 'minimal';
            if (vs === 'bridge') {
                this._drawBridgeFrame(ctx, world, W, H, sc, insets);
            } else if (vs === 'minimal') {
                this._drawMinimalReadout(ctx, world, W, H, sc);
            }
        }

        _drawPlanetScene(ctx, world, W, H, isAway) {
            const spr = isAway ? this.planetAway : this.planetGiant;
            const r = Math.min(W, H) * (isAway ? 0.36 : 0.33);
            const px = W * 0.72 - Math.sin(world.sceneTime * 0.08) * 18;
            const py = H * 0.44;

            if (!isAway) {
                // Back half of planetary ring
                ctx.save();
                ctx.translate(px, py);
                ctx.rotate(-0.28);
                ctx.strokeStyle = 'rgba(232, 206, 156, 0.42)';
                ctx.lineWidth = r * 0.16;
                ctx.beginPath();
                ctx.ellipse(0, 0, r * 1.65, r * 0.36, 0, Math.PI, TAU);
                ctx.stroke();
                ctx.restore();
            }

            ctx.drawImage(spr, px - r, py - r, r * 2, r * 2);

            if (!isAway) {
                // Front half of planetary ring
                ctx.save();
                ctx.translate(px, py);
                ctx.rotate(-0.28);
                ctx.strokeStyle = 'rgba(242, 218, 172, 0.56)';
                ctx.lineWidth = r * 0.16;
                ctx.beginPath();
                ctx.ellipse(0, 0, r * 1.65, r * 0.36, 0, 0, Math.PI);
                ctx.stroke();
                ctx.restore();

                // Orbiting moon
                const ma = world.sceneTime * 0.32 + 1.1;
                const mx = px + Math.cos(ma) * r * 1.38;
                const my = py + Math.sin(ma) * r * 0.55;
                ctx.fillStyle = '#c8d0de';
                ctx.beginPath();
                ctx.arc(mx, my, Math.max(8, r * 0.08), 0, TAU);
                ctx.fill();
            } else {
                // Shimmering vertical golden transporter beam locking onto the alien surface!
                const pulse = 0.5 + 0.5 * Math.sin(world.time * 2.4);
                const bx = px - r * 0.25;
                const by = py - r * 0.1;
                const gr = ctx.createLinearGradient(bx - 18, 0, bx + 18, 0);
                gr.addColorStop(0, 'rgba(255, 224, 128, 0)');
                gr.addColorStop(0.5, `rgba(255, 232, 148, ${(0.28 + pulse * 0.34).toFixed(3)})`);
                gr.addColorStop(1, 'rgba(255, 224, 128, 0)');
                ctx.fillStyle = gr;
                ctx.fillRect(bx - 18, by - r * 0.9, 36, r * 1.15);
                // Sparkling transporter motes
                ctx.fillStyle = '#fff3b8';
                for (let i = 0; i < 18; i++) {
                    const sy = by - r * 0.85 + (((world.time * 90 + i * 37) % (r * 1.1)));
                    const sx = bx + Math.sin(world.time * 5 + i * 2.1) * 10;
                    ctx.fillRect(sx, sy, 2.5, 4);
                }
            }
        }

        _drawBuoyScene(ctx, world, W, H) {
            // Iconic spinning geometric alien warning cube/octahedron pulsing amber/red/cyan!
            const bx = W * 0.68, by = H * 0.44;
            const rad = Math.min(W, H) * 0.15;
            const t = world.time;

            // Concentric warning aura
            const aura = ctx.createRadialGradient(bx, by, rad * 0.3, bx, by, rad * 2.3);
            const hue = (t * 28) % 360;
            aura.addColorStop(0, `hsla(${hue}, 95%, 62%, 0.42)`);
            aura.addColorStop(0.55, `hsla(${(hue + 50) % 360}, 90%, 50%, 0.14)`);
            aura.addColorStop(1, 'rgba(0,0,0,0)');
            ctx.fillStyle = aura;
            ctx.beginPath();
            ctx.arc(bx, by, rad * 2.3, 0, TAU);
            ctx.fill();

            // 3D wireframe + shaded octahedron/icosahedron facets
            const verts = [
                [0, -1, 0], [1, 0, 0], [0, 0, 1], [-1, 0, 0], [0, 0, -1], [0, 1, 0],
            ];
            const ax = t * 0.65, ay = t * 0.92;
            const ca = Math.cos(ax), sa = Math.sin(ax), cb = Math.cos(ay), sb = Math.sin(ay);
            const proj = verts.map(([x, y, z]) => {
                const x1 = x * cb - z * sb;
                const z1 = x * sb + z * cb;
                const y2 = y * ca - z1 * sa;
                const z2 = y * sa + z1 * ca;
                const s = 1 / (2.6 - z2 * 0.6);
                return [bx + x1 * rad * 2.1 * s, by + y2 * rad * 2.1 * s, z2];
            });
            const faces = [
                [0, 1, 2], [0, 2, 3], [0, 3, 4], [0, 4, 1],
                [5, 2, 1], [5, 3, 2], [5, 4, 3], [5, 1, 4],
            ];
            const sorted = faces.map((f, idx) => ({
                f, idx, z: (proj[f[0]][2] + proj[f[1]][2] + proj[f[2]][2]) / 3,
            })).sort((a, b) => a.z - b.z);

            for (const { f, idx } of sorted) {
                const [a, b, c] = f;
                const fh = (hue + idx * 38) % 360;
                ctx.fillStyle = `hsla(${fh}, 92%, ${48 + (idx % 3) * 10}%, 0.72)`;
                ctx.strokeStyle = '#ffffff';
                ctx.lineWidth = 1.6;
                ctx.beginPath();
                ctx.moveTo(proj[a][0], proj[a][1]);
                ctx.lineTo(proj[b][0], proj[b][1]);
                ctx.lineTo(proj[c][0], proj[c][1]);
                ctx.closePath();
                ctx.fill();
                ctx.stroke();
            }
        }

        _drawOutpostScene(ctx, world, W, H) {
            // Retro multi-tier orbital starbase with blinking beacon spire & docked shuttles
            const ox = W * 0.72, oy = H * 0.46;
            const s = Math.min(W, H) * 0.24;
            const t = world.time;

            // Central vertical spire
            ctx.fillStyle = '#7c8ca3';
            ctx.fillRect(ox - s * 0.08, oy - s * 0.92, s * 0.16, s * 1.84);
            ctx.fillStyle = '#c4d2e6';
            ctx.fillRect(ox - s * 0.04, oy - s * 0.92, s * 0.05, s * 1.84);

            // Upper command mushroom dome
            const domeGr = ctx.createLinearGradient(ox - s * 0.65, oy - s * 0.4, ox + s * 0.65, oy - s * 0.4);
            domeGr.addColorStop(0, '#5a6a82');
            domeGr.addColorStop(0.45, '#d5e0f0');
            domeGr.addColorStop(1, '#48566b');
            ctx.fillStyle = domeGr;
            ctx.beginPath();
            ctx.ellipse(ox, oy - s * 0.25, s * 0.66, s * 0.24, 0, 0, TAU);
            ctx.fill();

            // Lower docking ring
            ctx.fillStyle = '#8b9cb5';
            ctx.beginPath();
            ctx.ellipse(ox, oy + s * 0.28, s * 0.42, s * 0.14, 0, 0, TAU);
            ctx.fill();

            // Lit observation bay windows & blinking red strobe at spire tip
            ctx.fillStyle = '#ffe596';
            for (let i = -5; i <= 5; i++) {
                ctx.fillRect(ox + i * s * 0.1 - 3, oy - s * 0.26, 6, 4);
            }
            const blink = Math.sin(t * 5) > 0;
            ctx.fillStyle = blink ? '#ff5959' : '#661a1a';
            ctx.beginPath();
            ctx.arc(ox, oy - s * 0.94, 4.5, 0, TAU);
            ctx.fill();

            // Passing tiny supply pods
            ctx.fillStyle = '#e8f1ff';
            for (const pod of world.pods) {
                const px = ox - s * 1.1 + pod.t * s * 2.2;
                const py = oy + pod.yOff * H;
                ctx.fillRect(px, py, 8, 4);
                ctx.fillStyle = '#52d6ff';
                ctx.fillRect(px - 4, py + 1, 3, 2);
                ctx.fillStyle = '#e8f1ff';
            }
        }

        _drawNebulaScene(ctx, world, W, H) {
            ctx.drawImage(this._getNebula(W, H), 0, 0);
            // Shimmering crystalline plasma entity floating in the nebula
            const ex = W * 0.70 + Math.sin(world.time * 0.7) * 24;
            const ey = H * 0.43 + Math.cos(world.time * 0.9) * 18;
            const r = Math.min(W, H) * 0.095;
            const gr = ctx.createRadialGradient(ex, ey, 4, ex, ey, r * 2.1);
            gr.addColorStop(0, 'rgba(210, 255, 255, 0.95)');
            gr.addColorStop(0.35, 'rgba(110, 224, 255, 0.48)');
            gr.addColorStop(1, 'rgba(90, 140, 255, 0)');
            ctx.fillStyle = gr;
            ctx.beginPath();
            ctx.arc(ex, ey, r * 2.1, 0, TAU);
            ctx.fill();

            ctx.strokeStyle = 'rgba(205, 250, 255, 0.75)';
            ctx.lineWidth = 2;
            for (let k = 0; k < 6; k++) {
                const a = world.time * 0.8 + k * (TAU / 6);
                ctx.beginPath();
                ctx.moveTo(ex, ey);
                ctx.lineTo(ex + Math.cos(a) * r * (0.9 + 0.35 * Math.sin(world.time * 3 + k)), ey + Math.sin(a) * r * (0.9 + 0.35 * Math.cos(world.time * 2.7 + k)));
                ctx.stroke();
            }
        }

        _drawStandoffScene(ctx, world, W, H) {
            // Subtle green frontier nebula glow
            const gr = ctx.createRadialGradient(W * 0.76, H * 0.42, 20, W * 0.76, H * 0.42, Math.max(W, H) * 0.42);
            gr.addColorStop(0, 'rgba(42, 168, 108, 0.24)');
            gr.addColorStop(1, 'rgba(0,0,0,0)');
            ctx.fillStyle = gr;
            ctx.fillRect(0, 0, W, H);

            // Two sleek emerald cruisers shimmering in & out of cloak!
            const scale = Math.max(0.65, Math.min(1.15, Math.min(W, H) / 760));
            const rivals = [
                { x: W * 0.72, y: H * 0.34, phase: 0.0 },
                { x: W * 0.79, y: H * 0.56, phase: 2.3 },
            ];
            for (const rv of rivals) {
                const cloak = 0.28 + 0.72 * (0.5 + 0.5 * Math.sin(world.time * 0.85 + rv.phase));
                const ry = rv.y + Math.sin(world.time * 1.1 + rv.phase) * 10;
                ctx.save();
                ctx.translate(rv.x, ry);
                ctx.scale(-scale, scale); // facing left toward our Odyssey!
                ctx.globalAlpha = cloak;
                ctx.drawImage(this.rivalSprite, -60, -32);
                ctx.restore();
            }
        }

        _drawMinimalReadout(ctx, world, W, H, sc) {
            ctx.save();
            ctx.font = '600 11px ui-monospace, SFMono-Regular, monospace';
            ctx.textAlign = 'left';
            ctx.fillStyle = 'rgba(176, 214, 255, 0.55)';
            const txt = world.warping
                ? `STARDATE ${world.stardate()}  ·  WARP FACTOR 6`
                : `STARDATE ${world.stardate()}  ·  ${sc.sector}  ·  ${sc.title}`;
            ctx.fillText(txt, 18, 24);
            ctx.restore();
        }

        _drawBridgeFrame(ctx, world, W, H, sc, insets) {
            const bInset = insets.bottom || 0;
            const pad = Math.max(14, Math.min(28, W * 0.02));
            const botH = 44 + bInset;

            // Classic retro curved viewscreen bezel
            ctx.save();
            ctx.fillStyle = '#141926';
            ctx.fillRect(0, 0, W, pad);
            ctx.fillRect(0, H - botH, W, botH);
            ctx.fillRect(0, 0, pad, H);
            ctx.fillRect(W - pad, 0, pad, H);

            // Inner glowing trim line
            ctx.strokeStyle = '#d98c42';
            ctx.lineWidth = 2.5;
            ctx.strokeRect(pad, pad, W - pad * 2, H - pad - botH);

            // Bottom telemetry bar with blinking bridge console LEDs
            const by = H - botH + 10;
            const ledColors = ['#54d9ff', '#ffbd4a', '#52e07c', '#ff6454'];
            for (let i = 0; i < 6; i++) {
                const on = Math.sin(world.time * (2.5 + i * 0.9) + i * 1.7) > -0.2;
                ctx.fillStyle = on ? ledColors[i % ledColors.length] : '#2c3448';
                ctx.fillRect(pad + 10 + i * 18, by + 6, 11, 8);
            }
            ctx.font = '700 12px ui-monospace, SFMono-Regular, monospace';
            ctx.fillStyle = '#ffd58c';
            ctx.textAlign = 'center';
            const status = world.warping ? 'ENGAGING WARP DRIVE — COURSE LAID IN' : `${sc.title}  ·  ${sc.sector}  ·  ${sc.code}`;
            ctx.fillText(status, W * 0.5, by + 15);

            ctx.textAlign = 'right';
            ctx.fillStyle = '#8fd8ff';
            ctx.fillText(`SD ${world.stardate()}`, W - pad - 10, by + 15);
            ctx.restore();
        }
    }

    return { Renderer };
})();
