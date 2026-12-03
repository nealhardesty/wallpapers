// Lone Tree (SPEC §10.48): the animals. Rare, unhurried visitors that come
// from beyond the edge of the picture, cross the slope and go: a deer (a
// careful step, a pause with its head up and its ears turning, a browse in
// the snow) and a fox (a trot, a stop to listen, nose down). Each is a
// skeleton in metres, seen from the side: legs by two-bone IK on a gait
// whose hooves and paws stay planted while they bear weight, so nothing
// slides. Their footprints stay in the snow and slowly fill.
//
// The poses and the plans are pure (unit-tested); draw() paints a pose
// into a context already scaled to metres (y up), with the scene's light.

const LoneAnimals = (() => {
    const TAU = Math.PI * 2;
    const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
    const mix = (a, b, t) => a + (b - a) * t;
    const smooth = t => { t = clamp(t); return t * t * (3 - 2 * t); };
    const ease = (v, target, dt, tau) => target + (v - target) * Math.exp(-dt / tau);

    // Two-bone IK: the joint between a root and a target, bones l1 and l2,
    // bent to one side (bend +1: to the left of root→target, −1 the right).
    function ik2(ax, ay, tx, ty, l1, l2, bend) {
        let dx = tx - ax, dy = ty - ay, d = Math.hypot(dx, dy) || 1e-6;
        const dc = clamp(d, Math.abs(l1 - l2) + 1e-4, l1 + l2 - 1e-4);
        dx /= d; dy /= d;
        const a = (l1 * l1 - l2 * l2 + dc * dc) / (2 * dc), h = Math.sqrt(Math.max(0, l1 * l1 - a * a));
        return [ax + dx * a - dy * h * bend, ay + dy * a + dx * h * bend];
    }

    // ---- The kinds -------------------------------------------------------------------------------

    // Dimensions in metres (a white-tailed deer in winter coat; a red fox),
    // the gait (stance share, stride, phase of each leg: near hind, near
    // fore, far hind, far fore), and the pace.
    const KINDS = {
        deer: {
            speed: 0.7, stride: 0.92, stance: 0.64, lift: { fore: 0.13, hind: 0.1 },
            phases: { nh: 0, nf: 0.25, fh: 0.5, ff: 0.75 },        // a walk: four beats, lateral sequence
            fore: { x: 0.34, elbow: [0.33, 0.55], l1: 0.26, l2: 0.235, pastern: 0.07 },
            hind: { x: -0.4, stifle: [-0.3, 0.58], l1: 0.31, l2: 0.25, pastern: 0.07 },
            neck: { base: [0.42, 0.88], len: 0.46 }, height: 1.55, length: 1.9,
        },
        fox: {
            speed: 1.25, stride: 0.62, stance: 0.5, lift: { fore: 0.06, hind: 0.06 },
            phases: { nh: 0, ff: 0, nf: 0.5, fh: 0.5 },             // a trot: diagonal pairs together
            fore: { x: 0.2, elbow: [0.2, 0.25], l1: 0.125, l2: 0.115, pastern: 0.03 },
            hind: { x: -0.22, stifle: [-0.2, 0.27], l1: 0.145, l2: 0.12, pastern: 0.03 },
            neck: { base: [0.24, 0.36], len: 0.15 }, height: 0.6, length: 1.2,
        },
    };

    // A new visitor: enters beyond one edge of the view [x0, x1] (world m at
    // its depth), walking in. R: a random 0..1 source.
    function make(kind, z, x0, x1, R, groundAt) {
        const K = KINDS[kind], dir = R() < 0.5 ? 1 : -1, margin = K.length * 1.4 + 0.6;
        return {
            kind, z, dir, x: dir > 0 ? x0 - margin : x1 + margin, x0, x1, margin,
            state: 'walk', t: 0, wait: 2.5 + R() * 3, phase: 0, amp: 0, neck: kind === 'deer' ? 0.85 : 0.55, neckT: kind === 'deer' ? 0.85 : 0.55,
            ears: 0, earT: 0, nuzzle: 0, stops: 0, maxStops: kind === 'deer' ? 2 + Math.floor(R() * 2) : 1 + Math.floor(R() * 2),
            planted: {}, prints: [], done: false, groundAt,
        };
    }

    // How far along the gait each leg is: 0..1, from the body's phase.
    const legPhase = (K, a, leg) => ((a.phase + K.phases[leg]) % 1 + 1) % 1;

    // One step of a visitor's life: walking (its legs on the gait), stopping
    // (the stride dies away), alert (head up, ears turning), browsing or
    // sniffing (head down, nose working), then on; out the far side when it
    // has stopped enough. R: random source. Returns new prints (if any).
    function step(a, dt, R) {
        const K = KINDS[a.kind];
        a.t += dt;
        const inView = a.x > a.x0 + K.length && a.x < a.x1 - K.length;
        switch (a.state) {
            case 'walk':
                a.amp = ease(a.amp, 1, dt, 0.35);
                a.neckT = a.kind === 'deer' ? 0.5 : 0.45;
                if (inView && a.stops < a.maxStops && a.t > a.wait) { a.state = 'stop'; a.t = 0; }
                break;
            case 'stop':
                a.amp = ease(a.amp, 0, dt, 0.25);
                if (a.t > 0.9) { a.state = 'alert'; a.t = 0; a.wait = 2.2 + R() * 3; a.stops++; }
                break;
            case 'alert':
                a.amp = ease(a.amp, 0, dt, 0.25);
                a.neckT = a.kind === 'deer' ? 1 : 0.7;
                if (a.t > a.wait) {
                    const graze = R() < (a.kind === 'deer' ? 0.75 : 0.6);
                    if (graze && !a.grazed) { a.state = 'graze'; a.t = 0; a.wait = 4 + R() * 5; a.grazed = true; }
                    else { a.state = 'walk'; a.t = 0; a.wait = 3 + R() * 4; a.grazed = false; }
                }
                break;
            case 'graze':
                a.amp = ease(a.amp, 0, dt, 0.25);
                a.neckT = a.kind === 'deer' ? -1 : -0.6;
                if (a.t > a.wait) { a.state = 'alert'; a.t = 0; a.wait = 1.5 + R() * 2.5; }
                break;
        }
        // The tail flicks now and then, a white flag, more when alert.
        a.flick = Math.max(0, (a.flick || 0) - dt);
        if (R() < dt / (a.state === 'alert' ? 2.5 : 9)) a.flick = 0.6;
        // The ears turn now and then, as something is heard.
        if (R() < dt / (a.state === 'alert' ? 1.2 : 3.5)) a.earT = (R() - 0.5) * 2;
        a.ears = ease(a.ears, a.earT, dt, 0.18);
        a.neck = ease(a.neck, a.neckT, dt, a.neckT < a.neck ? 0.7 : 0.45);
        a.nuzzle = a.state === 'graze' && a.neck < -0.6 ? Math.sin(a.t * 5.3) * 0.5 + Math.sin(a.t * 2.1) * 0.5 : 0;
        // Moving: the gait's phase and the body go on together, so a
        // planted foot stays where it was put.
        const v = K.speed * a.amp;
        a.x += v * dt * a.dir;
        a.phase = (a.phase + v * dt / K.stride + 1) % 1;
        // A print where each foot comes down.
        const fresh = [];
        for (const leg of ['nh', 'nf', 'fh', 'ff']) {
            const p = legPhase(K, a, leg), down = p < K.stance && a.amp > 0.3;
            if (down && !a.planted[leg]) {
                const L = leg[1] === 'f' ? K.fore : K.hind, hx = foot(K, p, L.x, a.amp, leg[1] === 'f' ? K.lift.fore : K.lift.hind)[0];
                fresh.push({ x: a.x + hx * a.dir, z: a.z + (leg[0] === 'n' ? -0.1 : 0.1), kind: a.kind, age: 0 });
            }
            a.planted[leg] = down;
        }
        a.prints.push(...fresh);
        if (a.stops >= a.maxStops && a.state === 'walk') a.leaving = true;
        // Gone once it is beyond the far edge.
        if (a.dir > 0 ? a.x > a.x1 + a.margin : a.x < a.x0 - a.margin) a.done = true;
        return fresh;
    }

    // A foot's place (local, metres; x forward) at gait phase p: on the
    // ground moving back under the body while it bears weight, then lifted
    // and swung forward.
    function foot(K, p, nx, amp, lift) {
        const st = K.stance, s = K.stride * amp, half = s * st / 2;
        if (p < st) return [nx + half - s * st * (p / st), 0];
        const u = (p - st) / (1 - st);
        return [nx - half + s * st * smooth(u), lift * amp * Math.sin(Math.PI * u)];
    }

    // The pose: every joint in local metres (x forward, y up, the ground at 0).
    function pose(a) {
        const K = KINDS[a.kind], legs = {};
        const bob = 0.012 * (K.height / 1.45) * a.amp * Math.cos(a.phase * TAU * 2);
        for (const leg of ['nh', 'nf', 'fh', 'ff']) {
            const fore = leg[1] === 'f', L = fore ? K.fore : K.hind, p = legPhase(K, a, leg);
            const [hx, hy] = foot(K, p, L.x, a.amp, fore ? K.lift.fore : K.lift.hind);
            const swing = p >= K.stance ? Math.sin(Math.PI * (p - K.stance) / (1 - K.stance)) * a.amp : 0;
            // The pastern: up and back from the hoof standing; folded back in the swing.
            const pa = mix(1.95, 2.6, swing) * (fore ? 1 : 0.95), pl = L.pastern;
            const fx = hx + Math.cos(pa) * pl, fy = hy + Math.sin(pa) * pl;
            if (fore) {
                const [ex, ey] = [L.elbow[0] + 0.02 * a.amp * Math.sin((p) * TAU), L.elbow[1] + bob];
                const [cx, cy] = ik2(ex, ey, fx, fy, L.l1, L.l2, 1);          // the knee bends forward
                legs[leg] = { root: [ex, ey], knee: [cx, cy], fet: [fx, fy], hoof: [hx, hy], fore };
            } else {
                const [sx, sy] = [L.stifle[0] + 0.04 * a.amp * Math.sin(p * TAU + 1.2), L.stifle[1] + bob];
                const [jx, jy] = ik2(sx, sy, fx, fy, L.l1, L.l2, -1);         // the hock points back
                legs[leg] = { root: [sx, sy], knee: [jx, jy], fet: [fx, fy], hoof: [hx, hy], fore };
            }
        }
        // Neck and head: −1 down in the snow, 0.8 carried, 1 high and alert.
        const N = K.neck, deer = a.kind === 'deer';
        const ang = (deer ? mix(-62, 74, (a.neck + 1) / 2) : mix(-70, 52, (a.neck + 1) / 2)) * Math.PI / 180 + 0.03 * a.amp * Math.sin(a.phase * TAU * 2);
        const base = [N.base[0], N.base[1] + bob];
        const head = [base[0] + Math.cos(ang) * N.len, base[1] + Math.sin(ang) * N.len + (a.nuzzle ? 0.012 * a.nuzzle : 0)];
        const hAng = deer ? clamp(ang - 1.55, -1.95, -0.42) : clamp(ang - 0.55, -1.7, -0.1);
        return { legs, bob, base, head, hAng, ang, ears: a.ears, kind: a.kind, tail: deer ? (a.flick > 0 ? Math.sin(Math.PI * a.flick / 0.6) : a.state === 'alert' ? 0.25 : 0) : 0, tailSway: deer ? 0 : 0.015 * Math.sin(a.phase * TAU) * a.amp };
    }

    // ---- Painting a pose -------------------------------------------------------------------------

    // Paint a pose into g, already scaled to metres with y up and the
    // ground under the middle of the body at (0, 0), facing +x. c: colours
    // { coat, far (the far legs, in shade), dark, belly, white } as CSS.
    // silhouette: one colour for everything (rims, masks).
    function draw(g, P, c, silhouette) {
        const col = k => silhouette || c[k];
        // A limb segment that tapers, round at both joints.
        const seg = (a, b, wa, wb) => {
            const dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy) || 1e-6, nx = -dy / l, ny = dx / l;
            g.beginPath();
            g.moveTo(a[0] + nx * wa / 2, a[1] + ny * wa / 2); g.lineTo(b[0] + nx * wb / 2, b[1] + ny * wb / 2);
            g.lineTo(b[0] - nx * wb / 2, b[1] - ny * wb / 2); g.lineTo(a[0] - nx * wa / 2, a[1] - ny * wa / 2);
            g.closePath(); g.fill();
            g.beginPath(); g.arc(b[0], b[1], wb / 2, 0, TAU); g.fill();
        };
        // A leg: the upper bone, a joint you can see (knee or hock), the
        // thin cannon, the fetlock, the hoof or paw.
        const leg = (L, w, colour, lower) => {
            g.fillStyle = colour;
            seg(L.root, L.knee, w[0], w[1]);
            g.beginPath(); g.arc(L.knee[0], L.knee[1], w[1] * 0.62, 0, TAU); g.fill();
            if (lower) g.fillStyle = lower;
            seg(L.knee, L.fet, w[2], w[3]);
            g.beginPath(); g.arc(L.fet[0], L.fet[1], w[3] * 0.7, 0, TAU); g.fill();
            seg(L.fet, L.hoof, w[3], w[4]);
        };
        // A leaf: an ear, pointed, from its base along angle a.
        const leaf = (x, y, a, len, wid) => {
            const ca = Math.cos(a), sa = Math.sin(a), nx2 = -sa, ny2 = ca;
            g.beginPath();
            g.moveTo(x + nx2 * wid * 0.35, y + ny2 * wid * 0.35);
            g.quadraticCurveTo(x + ca * len * 0.5 + nx2 * wid, y + sa * len * 0.5 + ny2 * wid, x + ca * len, y + sa * len);
            g.quadraticCurveTo(x + ca * len * 0.5 - nx2 * wid, y + sa * len * 0.5 - ny2 * wid, x - nx2 * wid * 0.35, y - ny2 * wid * 0.35);
            g.closePath(); g.fill();
        };
        // Light and shade over a shape already filled: dark along the back,
        // the coat's own colour on the flank, pale below.
        const tone = (path, yTop, yBot, dark, pale) => {
            if (silhouette) return;
            const gr = g.createLinearGradient(0, yTop, 0, yBot);
            gr.addColorStop(0, dark); gr.addColorStop(0.45, 'rgba(0,0,0,0)'); gr.addColorStop(1, pale);
            g.fillStyle = gr; g.fill(path);
        };
        const b = P.bob, [hx, hy] = P.head, na = P.ang;
        const nx = -Math.sin(na), ny = Math.cos(na);                 // the neck's upper side
        const ha = P.hAng, ux = Math.cos(ha), uy = Math.sin(ha);
        const px = -uy, py = ux;                                     // the head's upper side
        const hk = P.kind === 'deer' ? 1.25 : 1.12, H = (along, side) => [hx + (ux * along + px * side) * hk, hy + (uy * along + py * side) * hk];
        if (P.kind === 'deer') {
            const FORE = [0.08, 0.042, 0.034, 0.026, 0.024], HIND = [0.11, 0.05, 0.036, 0.026, 0.024];
            // Far legs first, in shade.
            leg(P.legs.fh, HIND, col('far')); leg(P.legs.ff, FORE, col('far'));
            // The body: withers, a long back rising to the croup, the round
            // rump and haunch, the flank tucked up, a deep chest; the neck,
            // thick where it leaves the chest and the withers.
            const body = new Path2D();
            body.moveTo(0.26, 1.0 + b);
            body.bezierCurveTo(0.1, 0.98 + b, -0.14, 0.95 + b, -0.32, 0.97 + b);
            body.bezierCurveTo(-0.46, 0.99 + b, -0.58, 0.98 + b, -0.63, 0.9 + b);
            body.bezierCurveTo(-0.68, 0.8 + b, -0.64, 0.64 + b, -0.52, 0.56 + b);
            body.bezierCurveTo(-0.44, 0.5 + b, -0.34, 0.5 + b, -0.28, 0.55 + b);
            body.bezierCurveTo(-0.22, 0.6 + b, -0.14, 0.58 + b, -0.02, 0.54 + b);
            body.bezierCurveTo(0.12, 0.5 + b, 0.3, 0.48 + b, 0.4, 0.55 + b);
            body.bezierCurveTo(0.5, 0.62 + b, 0.55, 0.72 + b, 0.55, 0.8 + b);
            // Up the throat to under the jaw, round the poll, down the crest to the withers.
            body.quadraticCurveTo(hx - nx * 0.13 - Math.cos(na) * 0.24, hy - ny * 0.13 - Math.sin(na) * 0.24, hx - nx * 0.065, hy - ny * 0.065);
            body.lineTo(hx + nx * 0.07, hy + ny * 0.07);
            body.quadraticCurveTo(hx + nx * 0.12 - Math.cos(na) * 0.26, hy + ny * 0.12 - Math.sin(na) * 0.26, 0.18, 1.01 + b);
            body.closePath();
            body.moveTo(-0.23, 0.76 + b); body.ellipse(-0.43, 0.76 + b, 0.2, 0.22, 0.25, 0, TAU);     // the haunch
            body.moveTo(0.47, 0.74 + b); body.ellipse(0.33, 0.74 + b, 0.14, 0.21, -0.2, 0, TAU);     // the shoulder
            g.fillStyle = col('coat'); g.fill(body, 'nonzero');
            tone(body, 0.82 + b, 0.5 + b, c.back, c.belly);
            // The head: a deep skull, a long face tapering to the muzzle.
            const head = new Path2D();
            head.moveTo(...H(-0.04, 0.06));
            head.quadraticCurveTo(...H(0.05, 0.085), ...H(0.12, 0.058));
            head.quadraticCurveTo(...H(0.22, 0.036), ...H(0.3, 0.016));
            head.quadraticCurveTo(...H(0.318, -0.01), ...H(0.29, -0.03));
            head.quadraticCurveTo(...H(0.18, -0.042), ...H(0.08, -0.068));
            head.quadraticCurveTo(...H(-0.02, -0.08), ...H(-0.05, -0.04));
            head.closePath();
            g.fillStyle = col('coat'); g.fill(head);
            // Ears: large, out and up in a V from the poll, pale inside; the far one first.
            const earBase = H(-0.015, 0.07), ER = P.ears;
            const farA = Math.PI * 0.42 - ER * 0.3, nearA = Math.PI * 0.68 + ER * 0.35;
            g.fillStyle = col('far'); leaf(earBase[0] + ux * 0.02, earBase[1] + uy * 0.02, farA, 0.21, 0.07);
            g.fillStyle = col('coat'); leaf(earBase[0], earBase[1], nearA, 0.22, 0.075);
            if (!silhouette) { g.fillStyle = c.inner; leaf(earBase[0] + Math.cos(nearA) * 0.03, earBase[1] + Math.sin(nearA) * 0.03, nearA, 0.15, 0.04); }
            // The tail: down and dark above; flicked up, a white flag.
            const ta = -1.85 + P.tail * 2.0;
            if (!silhouette) { g.fillStyle = c.white; g.beginPath(); g.ellipse(-0.6, 0.82 + b, 0.06, 0.1, 0.2, 0, TAU); g.fill(); }     // the white of the rump
            g.fillStyle = col('coat');
            g.beginPath(); g.ellipse(-0.62 + Math.cos(ta) * 0.08, 0.9 + b + Math.sin(ta) * 0.08, 0.09, 0.04, ta, 0, TAU); g.fill();
            if (!silhouette) {
                g.fillStyle = c.white;
                g.beginPath(); g.ellipse(-0.62 + Math.cos(ta) * 0.085, 0.885 + b + Math.sin(ta) * 0.085, 0.06 + P.tail * 0.03, 0.02 + P.tail * 0.02, ta, 0, TAU); g.fill();
                // The throat patch, the pale band round the muzzle, the dark nose, the eye.
                g.beginPath(); g.ellipse(...H(0.0, -0.08), 0.045, 0.026, ha + 0.4, 0, TAU); g.fill();
                g.fillStyle = c.belly; g.beginPath(); g.ellipse(...H(0.24, -0.012), 0.038, 0.024, ha, 0, TAU); g.fill();
                g.fillStyle = c.dark;
                g.beginPath(); g.ellipse(...H(0.305, 0.002), 0.024, 0.02, ha, 0, TAU); g.fill();
                g.beginPath(); g.arc(...H(0.085, 0.028), 0.015, 0, TAU); g.fill();
            }
            // Near legs, then the hooves.
            leg(P.legs.nh, HIND, col('coat')); leg(P.legs.nf, FORE, col('coat'));
            if (!silhouette) {
                g.fillStyle = c.dark;
                for (const L of [P.legs.nh, P.legs.nf]) { g.beginPath(); g.ellipse(L.hoof[0] + 0.012, L.hoof[1] + 0.016, 0.024, 0.017, 0, 0, TAU); g.fill(); }
            }
        } else {
            // A fox: long and low on black stockings, a deep narrow chest, a
            // full brush with a white tip, tall pointed black-backed ears.
            const FORE = [0.055, 0.032, 0.026, 0.02, 0.02], HIND = [0.075, 0.036, 0.028, 0.02, 0.02];
            const sway = P.tailSway || 0;
            leg(P.legs.fh, HIND, col('far'), col('far')); leg(P.legs.ff, FORE, col('far'), col('far'));
            // The brush: out behind, carried low and level, thick, darker toward its white tip.
            const brush = new Path2D();
            brush.moveTo(-0.28, 0.4 + b);
            brush.bezierCurveTo(-0.44, 0.45 + b + sway, -0.64, 0.4 + b + sway, -0.8, 0.27 + b + sway);
            brush.bezierCurveTo(-0.84, 0.2 + b + sway, -0.76, 0.14 + b + sway, -0.64, 0.16 + b + sway);
            brush.bezierCurveTo(-0.5, 0.2 + b, -0.38, 0.25 + b, -0.3, 0.29 + b);
            brush.closePath();
            g.fillStyle = col('coat'); g.fill(brush);
            if (!silhouette) {
                const tg = g.createLinearGradient(-0.3, 0, -0.8, 0);
                tg.addColorStop(0, 'rgba(0,0,0,0)'); tg.addColorStop(0.8, c.back); tg.addColorStop(1, c.back);
                g.fillStyle = tg; g.fill(brush);
                g.fillStyle = c.white; g.beginPath(); g.ellipse(-0.78, 0.22 + b + sway, 0.075, 0.05, -0.6, 0, TAU); g.fill();
            }
            // The body and the neck to the head.
            const body = new Path2D();
            body.moveTo(0.18, 0.43 + b);
            body.bezierCurveTo(0.04, 0.45 + b, -0.14, 0.43 + b, -0.28, 0.42 + b);
            body.bezierCurveTo(-0.38, 0.41 + b, -0.39, 0.3 + b, -0.32, 0.23 + b);
            body.bezierCurveTo(-0.26, 0.2 + b, -0.2, 0.25 + b, -0.12, 0.25 + b);
            body.bezierCurveTo(0.0, 0.24 + b, 0.12, 0.2 + b, 0.22, 0.23 + b);
            body.bezierCurveTo(0.29, 0.26 + b, 0.32, 0.31 + b, 0.31, 0.34 + b);
            body.quadraticCurveTo(hx - nx * 0.07 - Math.cos(na) * 0.08, hy - ny * 0.07 - Math.sin(na) * 0.08, hx - nx * 0.04, hy - ny * 0.04);
            body.lineTo(hx + nx * 0.045, hy + ny * 0.045);
            body.quadraticCurveTo(hx + nx * 0.06 - Math.cos(na) * 0.07, hy + ny * 0.06 - Math.sin(na) * 0.07, 0.12, 0.44 + b);
            body.closePath();
            body.moveTo(-0.14, 0.33 + b); body.ellipse(-0.24, 0.33 + b, 0.1, 0.1, 0, 0, TAU);
            g.fillStyle = col('coat'); g.fill(body);
            tone(body, 0.44 + b, 0.22 + b, c.back, c.belly);
            // The head: a broad skull, a long fine muzzle.
            const head = new Path2D();
            head.moveTo(...H(-0.03, 0.045));
            head.quadraticCurveTo(...H(0.04, 0.06), ...H(0.08, 0.035));
            head.lineTo(...H(0.17, 0.012));
            head.quadraticCurveTo(...H(0.18, -0.004), ...H(0.165, -0.014));
            head.lineTo(...H(0.07, -0.035));
            head.quadraticCurveTo(...H(-0.02, -0.05), ...H(-0.04, -0.02));
            head.closePath();
            g.fillStyle = col('coat'); g.fill(head);
            // Ears: tall and pointed, their backs black.
            for (const [s, shade] of [[-1, 'far'], [1, 'dark']]) {
                const [ex, ey] = H(0.0 + s * 0.012, 0.045), ea = ha + Math.PI / 2 + 0.25 + P.ears * 0.3 * s + (s < 0 ? 0.25 : 0);
                g.fillStyle = silhouette || (shade === 'far' ? c.far : c.dark);
                leaf(ex, ey, ea, 0.09, 0.03);
            }
            if (!silhouette) {
                // White: the cheek and the lower jaw, a paler muzzle, the chest. The eye, the nose.
                g.fillStyle = c.white;
                g.beginPath(); g.ellipse(...H(0.07, -0.024), 0.065, 0.017, ha, 0, TAU); g.fill();
                g.beginPath(); g.ellipse(0.26, 0.29 + b, 0.055, 0.045, 0.6, 0, TAU); g.fill();
                g.fillStyle = c.belly; g.beginPath(); g.ellipse(...H(0.13, 0.004), 0.04, 0.012, ha, 0, TAU); g.fill();
                g.fillStyle = c.dark;
                g.beginPath(); g.arc(...H(0.172, 0.0), 0.012, 0, TAU); g.fill();
                g.beginPath(); g.arc(...H(0.05, 0.022), 0.009, 0, TAU); g.fill();
            }
            // Near legs: coat above, black stockings below.
            leg(P.legs.nh, HIND, col('coat'), col('dark')); leg(P.legs.nf, FORE, col('coat'), col('dark'));
        }
    }

    return { KINDS, ik2, make, step, foot, pose, legPhase, draw };
})();
