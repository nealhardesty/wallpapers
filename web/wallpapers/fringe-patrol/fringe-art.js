// ============================================================================
// Fringe Patrol — crisp 1991 Mac retro arcade renderer (SPEC §10.61).
//
// Draws the toroidal starfield, Interceptor ship with engine plume & shield
// halo, all 7 whimsical alien species (Cosmic Chicken, inflating Puffer,
// HammerHead, MultiBlaster, Seeker Eye, Mine Layer, Mothership), power-up
// capsules, classic corner sector radar, and 5-system ship status bars.
// ============================================================================

const FringeArt = (() => {
    'use strict';

    const TAU = Math.PI * 2;

    const POD_COLORS = {
        spread: { fill: '#f5b83d', label: 'S' },
        rapid: { fill: '#47d9ff', label: 'R' },
        laser: { fill: '#f062d8', label: 'L' },
        shield: { fill: '#579eff', label: '✦' },
        turbo: { fill: '#ff7a45', label: '⚡' },
        repair: { fill: '#52e07c', label: '+' },
    };

    const ENEMY_COLORS = {
        chicken: '#ffd84d',
        puffer: '#ff74b8',
        hammerhead: '#ff664a',
        multiblaster: '#5ce0ff',
        eye: '#ff5274',
        minelayer: '#b685ff',
        mothership: '#e27dff',
    };

    class Renderer {
        draw(ctx, world, { width: W, height: H, config, insets = { bottom: 0 }, touchPoint = null }) {
            const palette = config.palette || 'classic';
            ctx.fillStyle = palette === 'phosphor' ? '#020b05' : '#030510';
            ctx.fillRect(0, 0, W, H);

            // Subtle camera shake on impacts
            const shkX = world.shake > 0.2 ? (Math.sin(world.time * 61) * world.shake) : 0;
            const shkY = world.shake > 0.2 ? (Math.cos(world.time * 53) * world.shake) : 0;

            const toScreen = (wx, wy) => [
                W * 0.5 + FringeLogic.delta(world.camX, wx, world.size) + shkX,
                H * 0.5 + FringeLogic.delta(world.camY, wy, world.size) + shkY,
            ];

            // 1. Multi-layer Parallax Starfield
            for (const st of world.stars) {
                const sx = ((W * 0.5 + FringeLogic.delta(world.camX * st.depth, st.x, world.size)) % W + W) % W;
                const sy = ((H * 0.5 + FringeLogic.delta(world.camY * st.depth, st.y, world.size)) % H + H) % H;
                ctx.fillStyle = palette === 'phosphor' ? '#58e882' : st.tint;
                ctx.globalAlpha = 0.25 + st.depth * 0.7;
                ctx.fillRect(sx, sy, st.size, st.size);
            }
            ctx.globalAlpha = 1;

            // 2. Collectible Power-Up Pods
            for (const pod of world.pods) {
                const [sx, sy] = toScreen(pod.x, pod.y);
                if (sx < -40 || sx > W + 40 || sy < -40 || sy > H + 40) continue;
                const meta = POD_COLORS[pod.kind] || POD_COLORS.repair;
                const pulse = 1 + Math.sin(world.time * 6 + pod.age * 4) * 0.1;
                ctx.save();
                ctx.translate(sx, sy);
                ctx.scale(pulse, pulse);
                ctx.fillStyle = meta.fill;
                ctx.globalAlpha = 0.22;
                ctx.beginPath(); ctx.arc(0, 0, pod.radius + 6, 0, TAU); ctx.fill();
                ctx.globalAlpha = 1;
                ctx.strokeStyle = meta.fill;
                ctx.lineWidth = 2;
                ctx.fillStyle = '#0c1324';
                ctx.beginPath(); ctx.arc(0, 0, pod.radius, 0, TAU); ctx.fill(); ctx.stroke();
                ctx.fillStyle = '#ffffff';
                ctx.font = '700 13px ui-monospace, SFMono-Regular, monospace';
                ctx.textAlign = 'center';
                ctx.textBaseline = 'middle';
                ctx.fillText(meta.label, 0, 1);
                ctx.restore();
            }

            // 3. Proximity Mines & Cosmic Chicken Eggs
            for (const m of world.mines) {
                const [sx, sy] = toScreen(m.x, m.y);
                if (sx < -30 || sx > W + 30 || sy < -30 || sy > H + 30) continue;
                const blink = Math.sin(world.time * 10 + m.age * 6) > 0;
                ctx.save();
                ctx.translate(sx, sy);
                if (m.egg) {
                    // Glowing explosive space egg!
                    ctx.fillStyle = blink ? '#fff0a8' : '#f2c15c';
                    ctx.beginPath(); ctx.ellipse(0, 0, 7, 9, 0, 0, TAU); ctx.fill();
                    ctx.fillStyle = '#ff594a';
                    ctx.fillRect(-2, -2, 4, 4);
                } else {
                    ctx.strokeStyle = '#a8b8d0';
                    ctx.lineWidth = 2;
                    for (let k = 0; k < 4; k++) {
                        const a = k * (Math.PI * 0.25) + world.time * 0.8;
                        ctx.beginPath();
                        ctx.moveTo(Math.cos(a) * -12, Math.sin(a) * -12);
                        ctx.lineTo(Math.cos(a) * 12, Math.sin(a) * 12);
                        ctx.stroke();
                    }
                    ctx.fillStyle = '#333d52';
                    ctx.beginPath(); ctx.arc(0, 0, 8, 0, TAU); ctx.fill();
                    ctx.fillStyle = blink ? '#ff4a4a' : '#7a1919';
                    ctx.beginPath(); ctx.arc(0, 0, 3.5, 0, TAU); ctx.fill();
                }
                ctx.restore();
            }

            // 4. All 7 Whimsical Alien Enemies
            for (const e of world.enemies) {
                const [sx, sy] = toScreen(e.x, e.y);
                if (sx < -80 || sx > W + 80 || sy < -80 || sy > H + 80) continue;
                this._drawEnemy(ctx, e, sx, sy, world.time);
            }

            // 5. Player & Enemy Projectiles
            for (const b of world.bullets) {
                const [sx, sy] = toScreen(b.x, b.y);
                if (sx < -30 || sx > W + 30 || sy < -30 || sy > H + 30) continue;
                ctx.save();
                ctx.translate(sx, sy);
                ctx.rotate(b.angle);
                ctx.fillStyle = b.color;
                ctx.fillRect(-8, -2, b.pierce ? 22 : 14, b.pierce ? 4 : 3.2);
                ctx.fillStyle = '#ffffff';
                ctx.fillRect(-4, -1, b.pierce ? 14 : 8, 1.4);
                ctx.restore();
            }
            for (const b of world.enemyBullets) {
                const [sx, sy] = toScreen(b.x, b.y);
                if (sx < -20 || sx > W + 20 || sy < -20 || sy > H + 20) continue;
                ctx.fillStyle = b.color;
                ctx.beginPath(); ctx.arc(sx, sy, 4.2, 0, TAU); ctx.fill();
                ctx.fillStyle = '#ffffff';
                ctx.beginPath(); ctx.arc(sx, sy, 1.8, 0, TAU); ctx.fill();
            }

            // 6. Player Interceptor Ship
            if (world.ship && world.ship.alive) {
                const [sx, sy] = toScreen(world.ship.x, world.ship.y);
                this._drawPlayerShip(ctx, world.ship, sx, sy, world.time);
            }

            // 7. Sparks & Pixel Explosions
            for (const p of world.vfx) {
                const [sx, sy] = toScreen(p.x, p.y);
                if (sx < -20 || sx > W + 20 || sy < -20 || sy > H + 20) continue;
                ctx.globalAlpha = Math.max(0, 1 - p.age / p.life);
                ctx.fillStyle = p.color;
                ctx.fillRect(sx - p.size * 0.5, sy - p.size * 0.5, p.size, p.size);
            }
            ctx.globalAlpha = 1;

            // 8. Retro display filters (Phosphor / CRT scanlines)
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

            // 9. Touch steering reticle (only while a touch finger is held down in manual mode)
            if (touchPoint && world.manual) {
                this._drawTouchReticle(ctx, W, H, touchPoint);
            }

            // 10. Adaptive HUD, Sector Radar, Wave Banner & Summary Card
            this._drawHud(ctx, world, W, H, config, insets);
        }

        _drawPlayerShip(ctx, s, sx, sy, time) {
            ctx.save();
            ctx.translate(sx, sy);
            ctx.rotate(s.angle);

            // Thruster flame
            if (s.thrusting) {
                const fl = 12 + Math.sin(time * 48) * 5 + (s.turboTimer > 0 ? 10 : 0);
                ctx.fillStyle = s.turboTimer > 0 ? '#66f2ff' : '#ff9442';
                ctx.beginPath();
                ctx.moveTo(-12, -5);
                ctx.lineTo(-12 - fl, 0);
                ctx.lineTo(-12, 5);
                ctx.closePath();
                ctx.fill();
                ctx.fillStyle = '#fff5b8';
                ctx.beginPath();
                ctx.moveTo(-12, -2.5);
                ctx.lineTo(-12 - fl * 0.55, 0);
                ctx.lineTo(-12, 2.5);
                ctx.closePath();
                ctx.fill();
            }

            // Classic sleek 1991 Lunatic Fringe wedge interceptor
            ctx.fillStyle = '#dce8ff';
            ctx.strokeStyle = '#4c78c8';
            ctx.lineWidth = 1.6;
            ctx.beginPath();
            ctx.moveTo(20, 0);
            ctx.lineTo(-12, -13);
            ctx.lineTo(-7, -4);
            ctx.lineTo(-14, 0);
            ctx.lineTo(-7, 4);
            ctx.lineTo(-12, 13);
            ctx.closePath();
            ctx.fill();
            ctx.stroke();

            // Wing laser tips & cobalt cockpit canopy
            ctx.fillStyle = '#ff6654';
            ctx.fillRect(-10, -13, 6, 3);
            ctx.fillRect(-10, 10, 6, 3);
            ctx.fillStyle = '#45d4ff';
            ctx.beginPath();
            ctx.ellipse(4, 0, 6, 3.2, 0, 0, TAU);
            ctx.fill();

            // Invulnerability / Shield shimmer halo
            if (s.invuln > 0) {
                ctx.strokeStyle = '#7bf0ff';
                ctx.globalAlpha = 0.45 + 0.35 * Math.sin(time * 18);
                ctx.lineWidth = 2.4;
                ctx.beginPath();
                ctx.arc(0, 0, s.radius + 7, 0, TAU);
                ctx.stroke();
            }
            ctx.restore();
        }

        _drawEnemy(ctx, e, sx, sy, time) {
            ctx.save();
            ctx.translate(sx, sy);
            const flash = e.hitFlash > 0.25;

            if (e.kind === 'chicken') {
                // Iconic flapping Cosmic Chicken!
                const flip = Math.cos(e.angle) < 0 ? -1 : 1;
                ctx.scale(flip, 1);
                const flap = Math.sin(e.anim * 2.4) * 7;
                // Wing
                ctx.fillStyle = flash ? '#ffffff' : '#f2a830';
                ctx.beginPath();
                ctx.ellipse(-4, -3 + flap * 0.5, 11, 6, -0.35 + flap * 0.04, 0, TAU);
                ctx.fill();
                // Plump yellow-white space-chicken body
                ctx.fillStyle = flash ? '#ffffff' : '#ffe67a';
                ctx.beginPath(); ctx.ellipse(0, 2, 16, 12, 0, 0, TAU); ctx.fill();
                // Red comb & sharp beak + helmet visor
                ctx.fillStyle = '#ff4a4a';
                ctx.fillRect(6, -13, 4, 5);
                ctx.fillRect(10, -11, 4, 4);
                ctx.fillStyle = '#ff8c2b';
                ctx.beginPath(); ctx.moveTo(15, -4); ctx.lineTo(23, -1); ctx.lineTo(15, 2); ctx.closePath(); ctx.fill();
                ctx.fillStyle = '#141824';
                ctx.beginPath(); ctx.arc(11, -3, 2.5, 0, TAU); ctx.fill();
            } else if (e.kind === 'puffer') {
                // Bouncy spiked Puffer that inflates on every hit!
                const r = e.radius;
                ctx.rotate(e.angle);
                ctx.strokeStyle = flash ? '#ffffff' : '#ffb8df';
                ctx.lineWidth = 2.4;
                for (let k = 0; k < 10; k++) {
                    const a = k * (TAU / 10);
                    ctx.beginPath();
                    ctx.moveTo(Math.cos(a) * (r * 0.7), Math.sin(a) * (r * 0.7));
                    ctx.lineTo(Math.cos(a) * (r + 7), Math.sin(a) * (r + 7));
                    ctx.stroke();
                }
                ctx.fillStyle = flash ? '#ffffff' : '#e85da8';
                ctx.beginPath(); ctx.arc(0, 0, r, 0, TAU); ctx.fill();
                ctx.fillStyle = '#ffd4eb';
                ctx.beginPath(); ctx.arc(-r * 0.28, -r * 0.28, r * 0.26, 0, TAU); ctx.fill();
                // Silly surprised eyes
                ctx.fillStyle = '#141824';
                ctx.beginPath();
                ctx.arc(-r * 0.22, 0, 2.8, 0, TAU);
                ctx.arc(r * 0.22, 0, 2.8, 0, TAU);
                ctx.fill();
            } else if (e.kind === 'hammerhead') {
                // Armored T-shaped charging HammerHead!
                ctx.rotate(e.angle);
                ctx.fillStyle = flash ? '#ffffff' : '#e8533c';
                ctx.beginPath();
                ctx.moveTo(16, -18); ctx.lineTo(22, -14); ctx.lineTo(22, 14); ctx.lineTo(16, 18);
                ctx.lineTo(8, 12); ctx.lineTo(8, 6); ctx.lineTo(-18, 9); ctx.lineTo(-14, 0);
                ctx.lineTo(-18, -9); ctx.lineTo(8, -6); ctx.lineTo(8, -12);
                ctx.closePath();
                ctx.fill();
                ctx.fillStyle = '#ffda78';
                ctx.fillRect(15, -13, 4, 5);
                ctx.fillRect(15, 8, 4, 5);
            } else if (e.kind === 'multiblaster') {
                // Rotating hexagonal 4-turret cruiser
                ctx.rotate(e.angle);
                ctx.fillStyle = flash ? '#ffffff' : '#3098c8';
                ctx.strokeStyle = '#9cf0ff';
                ctx.lineWidth = 2;
                ctx.beginPath();
                for (let k = 0; k < 6; k++) {
                    const a = k * (TAU / 6);
                    const px = Math.cos(a) * 20, py = Math.sin(a) * 20;
                    if (k === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
                }
                ctx.closePath();
                ctx.fill(); ctx.stroke();
                ctx.fillStyle = '#ff944d';
                for (let k = 0; k < 4; k++) {
                    const a = k * (Math.PI * 0.5);
                    ctx.fillRect(Math.cos(a) * 16 - 3, Math.sin(a) * 16 - 3, 6, 6);
                }
            } else if (e.kind === 'eye') {
                // Floating Seeker Eye tracking your ship!
                ctx.fillStyle = flash ? '#ffffff' : '#f2f5ff';
                ctx.strokeStyle = '#ff5478';
                ctx.lineWidth = 2.4;
                ctx.beginPath(); ctx.arc(0, 0, 18, 0, TAU); ctx.fill(); ctx.stroke();
                const ix = Math.cos(e.angle) * 6, iy = Math.sin(e.angle) * 6;
                ctx.fillStyle = '#d93256';
                ctx.beginPath(); ctx.arc(ix, iy, 8, 0, TAU); ctx.fill();
                ctx.fillStyle = '#120a14';
                ctx.beginPath(); ctx.arc(ix + Math.cos(e.angle) * 2, iy + Math.sin(e.angle) * 2, 4, 0, TAU); ctx.fill();
            } else if (e.kind === 'minelayer') {
                ctx.rotate(e.angle);
                ctx.fillStyle = flash ? '#ffffff' : '#805ad5';
                ctx.strokeStyle = '#d6bcfa';
                ctx.lineWidth = 2;
                ctx.beginPath(); ctx.roundRect(-22, -14, 44, 28, 8); ctx.fill(); ctx.stroke();
                ctx.fillStyle = '#ffe066';
                ctx.fillRect(-10, -5, 20, 10);
            } else {
                // Mothership Boss!
                ctx.rotate(e.angle);
                ctx.fillStyle = flash ? '#ffffff' : '#7330a8';
                ctx.strokeStyle = '#f0a6ff';
                ctx.lineWidth = 2.5;
                ctx.beginPath(); ctx.arc(0, 0, 42, 0, TAU); ctx.fill(); ctx.stroke();
                for (let k = 0; k < 6; k++) {
                    const a = k * (TAU / 6);
                    ctx.fillStyle = Math.sin(time * 8 + k) > 0 ? '#7bf2ff' : '#ffcf5c';
                    ctx.beginPath(); ctx.arc(Math.cos(a) * 29, Math.sin(a) * 29, 5, 0, TAU); ctx.fill();
                }
                ctx.fillStyle = '#ff5988';
                ctx.beginPath(); ctx.arc(0, 0, 14, 0, TAU); ctx.fill();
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

        _drawHud(ctx, world, W, H, config, insets) {
            const mode = config.hud || 'adaptive';
            if (mode === 'off') return;
            const full = mode === 'full' || (mode === 'adaptive' && world.manual);

            // Top-left Score & Wave pill
            ctx.save();
            ctx.fillStyle = 'rgba(8, 12, 24, 0.62)';
            ctx.strokeStyle = 'rgba(130, 186, 255, 0.28)';
            ctx.lineWidth = 1;
            ctx.beginPath();
            ctx.roundRect(14, 14, full ? 196 : 158, full ? 124 : 44, 10);
            ctx.fill(); ctx.stroke();

            ctx.font = '700 13px ui-monospace, SFMono-Regular, monospace';
            ctx.fillStyle = '#e8f4ff';
            ctx.textAlign = 'left';
            ctx.fillText(`SCORE ${world.score.toLocaleString()}`, 24, 34);
            ctx.font = '600 11px ui-monospace, SFMono-Regular, monospace';
            ctx.fillStyle = '#8ec8ff';
            ctx.fillText(`WAVE ${world.wave} · ${world.enemies.length} LEFT`, 24, 50);

            // Authentic 5-System Ship Status Bars (when playing or Full HUD)
            if (full && world.ship) {
                const sys = world.ship.systems;
                const rows = [
                    ['SHLD', sys.shields, '#57b8ff'],
                    ['WEAP', sys.weapons, '#ffcf54'],
                    ['THRU', sys.thrusters, '#66f0c8'],
                    ['RADR', sys.radar, '#c98aff'],
                    ['HULL', sys.hull, '#ff6859'],
                ];
                ctx.font = '600 10px ui-monospace, SFMono-Regular, monospace';
                for (let i = 0; i < rows.length; i++) {
                    const [lbl, val, col] = rows[i];
                    const ry = 66 + i * 13;
                    ctx.fillStyle = '#9bb0cc';
                    ctx.fillText(lbl, 24, ry + 7);
                    ctx.fillStyle = 'rgba(255,255,255,0.1)';
                    ctx.fillRect(62, ry, 134, 7);
                    ctx.fillStyle = val < 35 ? '#ff4a4a' : col;
                    ctx.fillRect(62, ry, Math.max(0, 134 * (val / 100)), 7);
                }
            }

            // Top-right Sector Radar (flickers subtly if Radar system is damaged!)
            const rSize = full ? 104 : 78;
            const rx = W - rSize - 14;
            const ry = 14;
            const rHealth = world.ship ? world.ship.systems.radar / 100 : 1;
            const staticFlicker = rHealth < 0.7 && Math.sin(world.time * 43) > (rHealth - 0.15);

            ctx.fillStyle = 'rgba(6, 12, 22, 0.72)';
            ctx.strokeStyle = 'rgba(110, 210, 255, 0.38)';
            ctx.beginPath(); ctx.roundRect(rx, ry, rSize, rSize, 8); ctx.fill(); ctx.stroke();

            if (!staticFlicker && world.ship) {
                const rcx = rx + rSize * 0.5;
                const rcy = ry + rSize * 0.5;
                const rScale = (rSize * 0.46) / (world.size * 0.5);
                // Crosshair
                ctx.strokeStyle = 'rgba(110, 210, 255, 0.16)';
                ctx.beginPath();
                ctx.moveTo(rx + 6, rcy); ctx.lineTo(rx + rSize - 6, rcy);
                ctx.moveTo(rcx, ry + 6); ctx.lineTo(rcx, ry + rSize - 6);
                ctx.stroke();
                // Pods (green dots)
                ctx.fillStyle = '#52e07c';
                for (const pod of world.pods) {
                    const px = rcx + FringeLogic.delta(world.ship.x, pod.x, world.size) * rScale;
                    const py = rcy + FringeLogic.delta(world.ship.y, pod.y, world.size) * rScale;
                    ctx.fillRect(px - 1.5, py - 1.5, 3, 3);
                }
                // Enemies
                for (const e of world.enemies) {
                    const px = rcx + FringeLogic.delta(world.ship.x, e.x, world.size) * rScale;
                    const py = rcy + FringeLogic.delta(world.ship.y, e.y, world.size) * rScale;
                    ctx.fillStyle = ENEMY_COLORS[e.kind] || '#ff6859';
                    const sz = e.kind === 'mothership' ? 5 : 3;
                    ctx.fillRect(px - sz * 0.5, py - sz * 0.5, sz, sz);
                }
                // Player center dot
                ctx.fillStyle = '#ffffff';
                ctx.fillRect(rcx - 2, rcy - 2, 4, 4);
            }

            // Brief Wave Banner
            if (world.waveBanner > 0) {
                const a = Math.min(1, world.waveBanner);
                ctx.globalAlpha = a;
                ctx.font = '700 18px ui-monospace, SFMono-Regular, monospace';
                ctx.fillStyle = '#ffe58f';
                ctx.textAlign = 'center';
                ctx.fillText(`WAVE ${world.wave}${world.wave % 3 === 0 ? ' — MOTHERSHIP DETECTED' : ''}`, W * 0.5, 42);
                ctx.globalAlpha = 1;
            }

            // Brief Ship Destroyed Summary Card
            if (world.summaryCard) {
                const cw = 280, ch = 104;
                const cx = (W - cw) * 0.5;
                const cy = Math.min(H - ch - (insets.bottom || 0) - 24, H * 0.5 - ch * 0.5);
                ctx.fillStyle = 'rgba(10, 14, 28, 0.88)';
                ctx.strokeStyle = '#ff7b5c';
                ctx.lineWidth = 2;
                ctx.beginPath(); ctx.roundRect(cx, cy, cw, ch, 12); ctx.fill(); ctx.stroke();
                ctx.textAlign = 'center';
                ctx.font = '700 15px ui-monospace, SFMono-Regular, monospace';
                ctx.fillStyle = '#ff9d7a';
                ctx.fillText('HULL BREACH — LAUNCHING NEW SHIP', W * 0.5, cy + 30);
                ctx.font = '600 13px ui-monospace, SFMono-Regular, monospace';
                ctx.fillStyle = '#eef4ff';
                ctx.fillText(`SCORE ${world.summaryCard.score.toLocaleString()} · WAVE ${world.summaryCard.wave}`, W * 0.5, cy + 58);
                ctx.font = '600 11px ui-monospace, SFMono-Regular, monospace';
                ctx.fillStyle = '#9ac6ff';
                ctx.fillText(`${world.summaryCard.destroyed} ALIENS BLASTED`, W * 0.5, cy + 80);
            }
            ctx.restore();
        }
    }

    return { Renderer };
})();
