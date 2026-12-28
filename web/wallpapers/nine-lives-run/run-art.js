// ============================================================================
// Nine Lives Run: the art (SPEC §10.50)
//
// Heroes, hats, friends, treats and Pixel Quest's monsters come from
// QuestArt and Im-paw-sible Tower's TowerArt (loaded first), composed and
// recoloured the same way; everything new is drawn here in the same style:
// little character maps traced with Quest's outline, or whole-pixel
// rectangles on a canvas.
//
// What's baked, once: each biome's three parallax strips (480 px wide,
// repeating), each chunk of terrain as it's built, every sprite. A frame is
// a gradient sky, the strips, the chunks and some sprites, at a few hundred
// pixels across, blown up once. Palettes (Game Boy, CGA, ...) recolour each
// baked canvas as it's made.
// ============================================================================

const NineArt = (() => {
    'use strict';
    const QA = QuestArt, TA = TowerArt, N = NineLogic;
    const { PixelGrid, half, shade, mix } = QA;
    const OUT = QA.OUTLINE;
    const LW = 480;                   // parallax strips repeat every this many pixels
    const LH = 320;                   // and are this tall
    const TILE = N.TILE, ROWS = N.ROWS;

    function canvas(w, h) {
        const c = document.createElement('canvas');
        c.width = Math.max(1, Math.ceil(w)); c.height = Math.max(1, Math.ceil(h));
        return c;
    }
    // A 32-bit unsigned hash of a position (Quest's hash2 gives a fraction)
    const hash = (a, b = 0, s = 0) => Math.floor(QA.hash2(a | 0, b | 0, s) * 4294967296) >>> 0;
    const grid = (rows, pal) => new PixelGrid(rows[0].length + 2, rows.length + 2).stamp(rows, pal, 1, 1);

    // ---- Each biome's look ---------------------------------------------------------------
    //   top/top2/hi: the surface; dirt/dirt2/dirt3: below it; edge: the side of a step
    //   block: [light, mid, dark] for blocks; ledge: [top, under, dark]
    //   pit: what you see in a gap: [surface, deep, glint]
    //   haze: the far layer's air; tint: a wash on the sky
    const LOOK = {
        garden: { top: '#58d838', top2: '#30a818', hi: '#b8f878', dirt: '#a86c38', dirt2: '#7c4c20', dirt3: '#c88848', edge: '#5c3418', ground: 'grass',
            block: ['#d88c48', '#a85c28', '#6c3814'], ledge: ['#e8a868', '#a86c38', '#6c3814'], pit: ['#3cbcfc', '#1c78d8', '#d8f8fc'], pitKind: 'pond' },
        fences: { top: '#e8c088', top2: '#c89058', hi: '#fce0b0', dirt: '#b87c48', dirt2: '#94603a', dirt3: '#d09868', edge: '#5c3418', ground: 'fence',
            block: ['#a8b8c8', '#7c8ca0', '#4c5868'], ledge: ['#f0c890', '#b88050', '#6c4418'], pit: ['#58b838', '#388818', '#a8e070'], pitKind: 'yard' },
        rooftops: { top: '#8c94b0', top2: '#646c88', hi: '#b8c0d8', dirt: '#5c6480', dirt2: '#464c68', dirt3: '#747c98', edge: '#2c3048', ground: 'roof',
            block: ['#c86c4c', '#94482c', '#5c2818'], ledge: ['#a8b0c8', '#686c88', '#383c58'], pit: ['#1c1830', '#100c1c', '#383060'], pitKind: 'alley' },
        park: { top: '#68d048', top2: '#40a828', hi: '#c0f888', dirt: '#987048', dirt2: '#6c4c2c', dirt3: '#b88c60', edge: '#4c3418', ground: 'grass',
            block: ['#c8c8c0', '#98988c', '#5c5c54'], ledge: ['#c8884c', '#8c5828', '#5c3414'], pit: ['#48b0f0', '#2070c8', '#d8f8fc'], pitKind: 'pond' },
        market: { top: '#b8b0a0', top2: '#8c8478', hi: '#e0d8c8', dirt: '#8c7c68', dirt2: '#6c5c4c', dirt3: '#a89880', edge: '#4c4034', ground: 'cobble',
            block: ['#d8b078', '#a88048', '#6c4c24'], ledge: ['#38a058', '#fcfcfc', '#1c6030'], pit: ['#3c88b8', '#1c5880', '#a8e0f0'], pitKind: 'canal' },
        nighttown: { top: '#9890a0', top2: '#6c6878', hi: '#c8c0d0', dirt: '#6c6474', dirt2: '#504858', dirt3: '#847c8c', edge: '#302c3c', ground: 'cobble',
            block: ['#a89c8c', '#7c7064', '#4c443c'], ledge: ['#8c8494', '#5c5868', '#383444'], pit: ['#2c5888', '#183c64', '#a8c8f0'], pitKind: 'canal' },
        meadow: { top: '#80d010', top2: '#58a800', hi: '#c8f858', dirt: '#c88050', dirt2: '#985828', dirt3: '#e0a070', edge: '#6c3c18', ground: 'grass',
            block: ['#bcbcbc', '#8c8c8c', '#5c5c5c'], ledge: ['#ac7c00', '#7c5400', '#4c3400'], pit: ['#3c8cf8', '#1c58c8', '#c8e8fc'], pitKind: 'stream' },
        woods: { top: '#38a838', top2: '#187818', hi: '#78d058', dirt: '#7c5c3c', dirt2: '#5c4028', dirt3: '#9c7850', edge: '#3c2814', ground: 'grass',
            block: ['#7ca870', '#587c50', '#34503c'], ledge: ['#8c5c2c', '#5c3814', '#3c2008'], pit: ['#2c4830', '#182c1c', '#4c7c48'], pitKind: 'ravine' },
        desert: { top: '#fcd8a8', top2: '#e8b878', hi: '#fcf0d0', dirt: '#e0a868', dirt2: '#c08448', dirt3: '#f0c088', edge: '#94603a', ground: 'sand',
            block: ['#f0b878', '#c88448', '#8c5428'], ledge: ['#f8c890', '#c89058', '#8c5c30'], pit: ['#d8a060', '#a87038', '#f0c890'], pitKind: 'quicksand' },
        islands: { top: '#fce8b0', top2: '#e8cc88', hi: '#fcfce0', dirt: '#e0c080', dirt2: '#b89858', dirt3: '#f0d8a0', edge: '#8c7040', ground: 'beach',
            block: ['#a8a090', '#7c7468', '#4c483c'], ledge: ['#c89058', '#8c5c30', '#5c3814'], pit: ['#28a8e8', '#1468c0', '#e0fcfc'], pitKind: 'sea' },
        winter: { top: '#fcfcfc', top2: '#d0e4f8', hi: '#ffffff', dirt: '#8c9cc8', dirt2: '#6c7cac', dirt3: '#a8b8e0', edge: '#48548c', ground: 'snow',
            block: ['#c8f0fc', '#88c8e8', '#4c88b8'], ledge: ['#e8f8fc', '#a8d8f0', '#5c98c8'], pit: ['#58a8d8', '#2868a8', '#e8fcfc'], pitKind: 'ice' },
        candy: { top: '#fcfcfc', top2: '#a8f0d8', hi: '#ffffff', dirt: '#c88848', dirt2: '#9c6430', dirt3: '#e0a868', edge: '#5c3418', ground: 'frosting',
            block: ['#a8e8f8', '#58b8e0', '#2c78a8'], ledge: ['#f8d890', '#c89c50', '#8c6424'], pit: ['#7c4c28', '#5c3418', '#a87048'], pitKind: 'cocoa' },
        spooky: { top: '#4c7c5c', top2: '#2c5c44', hi: '#78a888', dirt: '#4c3c5c', dirt2: '#382c48', dirt3: '#5c4c70', edge: '#201830', ground: 'grass',
            block: ['#8c8c9c', '#686878', '#3c3c4c'], ledge: ['#5c4c3c', '#3c3024', '#201810'], pit: ['#584c78', '#382c58', '#8c7cb0'], pitKind: 'mist' },
    };

    // ---- Sprites of our own: critters, crates, power-ups, warps, props --------------------
    const S = {
        // Critters (foes): snail, beetle, crow, squirrel, pigeon, moth, cart, gull
        snail: [{ pal: { s: '#e8b048', S: '#a87020', b: '#c8c8a0', B: '#8c8c68', k: '#140c1c' }, rows: ['....sss..', '...sSSss.', '..sSsssS.', '..sSssSs.', 'b..sSSs..', 'bkbbbbbb.', 'bbbbbbbbB'] },
            { pal: { s: '#e8b048', S: '#a87020', b: '#c8c8a0', B: '#8c8c68', k: '#140c1c' }, rows: ['....sss..', '...sSSss.', '..sSsssS.', 'b.sSssSs.', 'bk.sSSs..', 'bbbbbbbb.', '.bbbbbbbB'] }],
        beetle: [{ pal: { g: '#38a868', G: '#187848', k: '#140c1c', w: '#a8f0c8' }, rows: ['..gggg..', '.gwgGgg.', 'kggGgggk', 'kgGGggGk', '.k.k.k..'] },
            { pal: { g: '#38a868', G: '#187848', k: '#140c1c', w: '#a8f0c8' }, rows: ['..gggg..', '.gwgGgg.', 'kggGgggk', 'kgGGggGk', 'k.k.k.k.'] }],
        crow: [{ pal: { k: '#2c2c3c', K: '#4c4c64', y: '#fcb818', w: '#fcfcfc' }, rows: ['..kk....', '.kwkk...', 'yykkk...', '..kkkk..', '..kKkkkk', '..kkkKkk', '...kkk..', '...y.y..'] },
            { pal: { k: '#2c2c3c', K: '#4c4c64', y: '#fcb818', w: '#fcfcfc' }, rows: ['........', '..kk....', '.kwkk...', 'yykkkk..', '..kKkkkk', '..kkkKkk', '...kkk..', '..y...y.'] }],
        squirrel: [{ pal: { o: '#c86c28', O: '#8c4410', c: '#fce0b0', k: '#140c1c' }, rows: ['.......oo', '..o...oOo', '.ook..oOo', 'ooooo.oo.', '.oocoooO.', '..occoo..', '..o..o...'] },
            { pal: { o: '#c86c28', O: '#8c4410', c: '#fce0b0', k: '#140c1c' }, rows: ['......oo.', '..o..oOo.', '.ook.oOo.', 'oooooooo.', '.oocoooO.', '..occoo..', '.o....o..'] }],
        pigeon: [{ pal: { g: '#9898b0', G: '#686880', n: '#58a898', k: '#140c1c', o: '#e86830' }, rows: ['.gg.....', 'gkg.....', 'ogng....', '.nggggg.', '.gGGgggg', '..gggGg.', '...o.o..'] },
            { pal: { g: '#9898b0', G: '#686880', n: '#58a898', k: '#140c1c', o: '#e86830' }, rows: ['........', '.gg.....', 'gkg.....', 'ongggggg', '.gGGgggg', '..gggGg.', '...o.o..'] }],
        moth: [{ pal: { m: '#d8ccb0', M: '#a89c80', k: '#3c3830' }, rows: ['mm.mm', 'MmkmM', '.mkm.'] }, { pal: { m: '#d8ccb0', M: '#a89c80', k: '#3c3830' }, rows: ['.....', 'mmkmm', 'MMkMM'] }],
        cart: [{ pal: { c: '#c8c8d8', C: '#888898', k: '#2c2838', r: '#e83030', g: '#58d838', y: '#fcd800' }, rows: ['k.........', '.k.ry.gr..', '.cccccccc.', '.cCcCcCc..', '..cccccc..', '..cCcCc...', '...k..k...'] }],
        gull: [{ pal: { w: '#fcfcfc', g: '#b8b8c8', k: '#2c2838', y: '#fcb818' }, rows: ['gg.......gg', '.ggw...wgg.', '...wwwww...', '...kwwwy...'] },
            { pal: { w: '#fcfcfc', g: '#b8b8c8', k: '#2c2838', y: '#fcb818' }, rows: ['...........', '...wwwww...', '.ggkwwwyg..', 'gg.......gg'] }],
        // The newer critters (all ours): shelled walkers and their shells, a
        // hopper, fliers on a wavy line, things that peek out of pots (and the
        // pots), a charger, throwers and what they throw, a dangler
        snail_shell: [{ pal: { s: '#e8b048', S: '#a87020' }, rows: ['.sss.', 'sSSss', 'sSsSs', 'sSssS', '.sSS.'] }],
        hermit: [{ pal: { s: '#e8c890', S: '#b08850', r: '#e85030', R: '#a83018', k: '#140c1c' }, rows: ['...ssss..', '..sSSsSs.', '.rsSssSs.', 'rkrSsSss.', 'rrrsSss..', '.R.R.R...'] },
            { pal: { s: '#e8c890', S: '#b08850', r: '#e85030', R: '#a83018', k: '#140c1c' }, rows: ['...ssss..', '..sSSsSs.', 'r.sSssSs.', 'rkrSsSss.', '.rrsSss..', 'R.R.R....'] }],
        hermit_shell: [{ pal: { s: '#e8c890', S: '#b08850' }, rows: ['..sss..', '.sSSss.', 'sSssSs.', 'sSsSss.', '.sSSss.'] }],
        pillbug: [{ pal: { g: '#8c8c9c', G: '#5c5c6c', k: '#140c1c' }, rows: ['.ggggg.', 'gGgGgGg', 'kgGgGgg', 'g.g.g.g'] },
            { pal: { g: '#8c8c9c', G: '#5c5c6c', k: '#140c1c' }, rows: ['.ggggg.', 'gGgGgGg', 'kgGgGgg', '.g.g.g.'] }],
        pillbug_shell: [{ pal: { g: '#8c8c9c', G: '#5c5c6c' }, rows: ['.ggg.', 'gGgGg', 'gGgGg', '.ggg.'] }],
        grasshopper: [{ pal: { g: '#78c838', G: '#48a020', k: '#140c1c' }, rows: ['.g.......', 'gkgg.....', 'ggggggGg.', '.gGGGgGGg', '..G...G.G'] },
            { pal: { g: '#78c838', G: '#48a020', k: '#140c1c' }, rows: ['.g.......', 'gkgggggG.', '.ggGGGgGg', '..G....GG', '.G......G'] }],
        dragonfly: [{ pal: { b: '#3c9cd8', w: '#d8f0fc', k: '#140c1c' }, rows: ['..ww.ww..', 'kbbbbbbbb', '..ww.ww..'] },
            { pal: { b: '#3c9cd8', w: '#d8f0fc', k: '#140c1c' }, rows: ['.w.w.w...', 'kbbbbbbbb', '.w.w.w...'] }],
        plane: [{ pal: { p: '#fcfcfc', P: '#b8c0d0' }, rows: ['pp.......', 'pPppp....', '.pPPPpppp', '....PPP..'] },
            { pal: { p: '#fcfcfc', P: '#b8c0d0' }, rows: ['.........', 'ppppp....', 'pPPPPpppp', '...PPP...'] }],
        mole: [{ pal: { m: '#6c5848', M: '#4c3c30', n: '#e0a070', k: '#140c1c', c: '#e8d8b8' }, rows: ['..mmmm..', '.mmmmmm.', 'mmkmmkmm', 'mmmnnmmm', '.cmmmmc.', 'cc.mm.cc', '..mmmm..'] },
            { pal: { m: '#6c5848', M: '#4c3c30', n: '#e0a070', k: '#140c1c', c: '#e8d8b8' }, rows: ['..mmmm..', '.mmmmmm.', 'mmMmmMmm', 'mmmnnmmm', 'c.mmmm.c', '.cmmmmc.', '..mmmm..'] }],
        burrow: [{ pal: { d: '#a87848', D: '#7c5430', k: '#2c1c10' }, rows: ['...dddd...', '.ddDDDDdd.', 'dDDkkkkDDd', 'dddddddddd'] }],
        snapdragon: [{ pal: { r: '#e84828', R: '#a82818', k: '#140c1c', w: '#fcfcfc', g: '#38a838', l: '#78d858' }, rows: ['.rrrr..', 'rRrRrr.', 'kRRRRrr', 'w....rr', 'w...Rrr', 'rwwRRr.', '.rrrr..', '...g...', 'lg.g...', '.lgg.gl', '...g.l.', '...g...'] },
            { pal: { r: '#e84828', R: '#a82818', k: '#140c1c', w: '#fcfcfc', g: '#38a838', l: '#78d858' }, rows: ['.......', '.rrrr..', 'rRrRrr.', 'kRRRRrr', 'wwwwRrr', 'rRRRRr.', '.rrrr..', '...g...', 'lg.g...', '.lgg.gl', '...g.l.', '...g...'] }],
        flowerpot: [{ pal: { t: '#d8784c', T: '#a8502c' }, rows: ['tttttttttt', 'TTTTTTTTTT', '.tttttttt.', '.ttTTTTtt.', '..tttttt..', '..TTTTTT..'] }],
        seal: [{ pal: { s: '#9ca8b8', S: '#6c7888', k: '#140c1c', n: '#2c2c3c', w: '#d8e0e8', f: '#7c8898' }, rows: ['..sss..', '.sssss.', 'sksssks', 'ssnnnss', '.swwws.', '.sssss.', 'fsssssf', '.sssss.', '.sSSSs.'] },
            { pal: { s: '#9ca8b8', S: '#6c7888', k: '#140c1c', n: '#2c2c3c', w: '#d8e0e8', f: '#7c8898' }, rows: ['..sss..', '.sssss.', 'sksssks', 'ssnnnss', 'fswwwsf', 'fsssssf', '.sssss.', '.sssss.', '.sSSSs.'] }],
        icehole: [{ pal: { c: '#e8f8fc', C: '#a8d0e8', k: '#1c3c68' }, rows: ['.ccccccccc.', 'cCkkkkkkkCc', '.ccccccccc.'] }],
        jackbox: [{ pal: { y: '#fcd800', r: '#e83030', f: '#fce0b0', k: '#3c3c4c', w: '#fcfcfc' }, rows: ['y..r..y', 'yy.r.yy', '.yrrry.', '.fffff.', 'fkfffkf', 'fffrfff', '.fffff.', '..www..', '..k.k..', '..kkk..', '..k.k..', '..kkk..', '..k.k..'] },
            { pal: { y: '#fcd800', r: '#e83030', f: '#fce0b0', k: '#3c3c4c', w: '#fcfcfc' }, rows: ['r..y..r', 'rr.y.rr', '.ryyyr.', '.fffff.', 'fkfffkf', 'ffrrrff', '.fffff.', '..www..', '...k.k.', '..kkk..', '.k.k...', '..kkk..', '..k.k..'] }],
        giftbox: [{ pal: { b: '#38a838', B: '#1c7c28', y: '#e83030', Y: '#a82018' }, rows: ['bbbbybbbbb', 'BBBByBBBBB', 'yyyyyyyyyy', 'bbbbybbbbb', 'bbbbybbbbB', 'BBBBYBBBBB'] }],
        terrier: [{ pal: { b: '#8c5c34', w: '#f0ece0', W: '#c8c0b0', k: '#140c1c', n: '#2c2c3c' }, rows: ['bb........', 'bwwb.....b', 'wkww.....w', 'nwwwwwwbww', '.wwwwwbbw.', '.wWwwwwWw.', '.w.w..w.w.', '.k.k..k.k.'] },
            { pal: { b: '#8c5c34', w: '#f0ece0', W: '#c8c0b0', k: '#140c1c', n: '#2c2c3c' }, rows: ['bb........', 'bwwb......', 'wkww.....b', 'nwwwwwwbww', '.wwwwwbbw.', '.wWwwwwWw.', 'w..w.w..w.', 'k..k.k..k.'] }],
        nutkin: [{ pal: { o: '#c86c28', O: '#8c4410', c: '#fce0b0', k: '#140c1c', a: '#8c5c2c' }, rows: ['.......oo', '......oOo', '..o...oOo', '.ook..oOo', 'ooooo.oo.', '.aoooooO.', '..occoo..', '..occoo..', '..o..o...'] },
            { pal: { o: '#c86c28', O: '#8c4410', c: '#fce0b0', k: '#140c1c', a: '#8c5c2c' }, rows: ['.......oo', '.a....oOo', '.oo...oOo', '.ook..oOo', 'ooooo.oo.', '.ooooooO.', '..occoo..', '..occoo..', '..o..o...'] }],
        snowkid: [{ pal: { r: '#e83030', w: '#fcfcfc', k: '#140c1c', b: '#3c78d8' }, rows: ['...r...', '..rrr..', '.rrrrr.', '.wwwww.', 'wkwwwkw', 'wwwwwww', '.bbbbb.', 'wbbbbbw', '.bbbbb.', '.k...k.'] },
            { pal: { r: '#e83030', w: '#fcfcfc', k: '#140c1c', b: '#3c78d8' }, rows: ['w..r...', 'w.rrr..', '.rrrrr.', '.wwwww.', 'wkwwwkw', 'wwwwwww', '.bbbbb.', '.bbbbbw', '.bbbbb.', '.k...k.'] }],
        spider: [{ pal: { k: '#2c2438', w: '#fcfcfc' }, rows: ['k.k.k.k', '.kkkkk.', 'kkwkwkk', '.kkkkk.', 'k.k.k.k'] },
            { pal: { k: '#2c2438', w: '#fcfcfc' }, rows: ['.k.k.k.', 'kkkkkkk', '.kwkwk.', 'kkkkkkk', '.k.k.k.'] }],
        acorn: [{ pal: { b: '#5c3c1c', a: '#c88848' }, rows: ['bbb', 'aaa', '.a.'] }],
        snowball: [{ pal: { w: '#fcfcfc', W: '#c8d8e8' }, rows: ['.w.', 'wwW', '.W.'] }],
        // Little living-world critters (never in the way)
        bird: [{ pal: { b: '#7c5838', w: '#e8d8c0', k: '#140c1c', o: '#fca018' }, rows: ['.bb..', 'bkbb.', 'obbbb', '.wbbb', '..o.o'] },
            { pal: { b: '#7c5838', w: '#e8d8c0', k: '#140c1c', o: '#fca018' }, rows: ['b...b', '.bbb.', 'obkbb', '.wbbb', '.....'] },
            { pal: { b: '#7c5838', w: '#e8d8c0', k: '#140c1c', o: '#fca018' }, rows: ['.....', '.bbb.', 'obkbb', 'bwbbb', 'b...b'] }],
        bluebird: [{ pal: { b: '#3c78d8', w: '#fce8c8', k: '#140c1c', o: '#fca018' }, rows: ['.bb..', 'bkbb.', 'obbbb', '.wbbb', '..o.o'] },
            { pal: { b: '#3c78d8', w: '#fce8c8', k: '#140c1c', o: '#fca018' }, rows: ['b...b', '.bbb.', 'obkbb', '.wbbb', '.....'] },
            { pal: { b: '#3c78d8', w: '#fce8c8', k: '#140c1c', o: '#fca018' }, rows: ['.....', '.bbb.', 'obkbb', 'bwbbb', 'b...b'] }],
        butterfly: [{ pal: { y: '#fcd800', o: '#f88818', k: '#2c2838' }, rows: ['yy.yy', 'yokoy', '.yky.'] }, { pal: { y: '#fcd800', o: '#f88818', k: '#2c2838' }, rows: ['.....', 'yykyy', '.oko.'] }],
        butterfly2: [{ pal: { y: '#78c8fc', o: '#3c78d8', k: '#2c2838' }, rows: ['yy.yy', 'yokoy', '.yky.'] }, { pal: { y: '#78c8fc', o: '#3c78d8', k: '#2c2838' }, rows: ['.....', 'yykyy', '.oko.'] }],
        duck: [{ pal: { g: '#289848', w: '#fcfcfc', b: '#a87848', B: '#7c5028', y: '#fcb818', k: '#140c1c' }, rows: ['..gg.....', '.gkg.....', 'yygg.....', '..bbbbbb.', '..bwwwbbb', '...BBBBB.'] }],
        fish: [{ pal: { o: '#f88818', O: '#c85808', w: '#fcfcfc', k: '#140c1c' }, rows: ['..ooo..o', '.owkooOo', 'ooooooo.', '.OOOO..o'] }],
        // The mail carrier: a satchel of letters and a wave
        carrier: [{ pal: { c: '#3c5ca8', C: '#283c78', s: '#f0c098', h: '#5c3418', b: '#a87040', k: '#140c1c', w: '#fcfcfc', l: '#e8e0c8' }, rows: [
            '...ccc..', '..ccccc.', '...shh..', '...ssk..', '...sss..', '..ccccb.', '.sccccbb', '.sccccbb', '..cclbb.', '..CCCC..', '..CC.CC.', '..kk.kk.'] },
            { pal: { c: '#3c5ca8', C: '#283c78', s: '#f0c098', h: '#5c3418', b: '#a87040', k: '#140c1c', w: '#fcfcfc', l: '#e8e0c8' }, rows: [
            '...ccc..', '..ccccc.', '...shh..', '...ssk..', '...sss.s', '..ccccbs', '..ccccbb', '..ccccbb', '..cclbb.', '..CCCC..', '...CC...', '..kkkk..'] }],
        // Crates: yarn, paw, urn, coconut, gift, pumpkin; and spent
        crate_yarn: [{ pal: { w: '#d8a060', W: '#a87038', d: '#6c4018', r: '#e83030', R: '#a81818', l: '#f87858' }, rows: [
            'wwwwwwww', 'wWWWWWWd', 'wW.rr.Wd', 'wWrlRrWd', 'wWrRlrWd', 'wW.rr.Wd', 'wWWWWWWd', 'dddddddd'] }],
        crate_paw: [{ pal: { w: '#e8b868', W: '#b88038', d: '#7c4c18', p: '#7c4c18' }, rows: [
            'wwwwwwww', 'wWWWWWWd', 'wWp.p.Wd', 'wW.p.pWd', 'wWpppWWd', 'wW.ppWWd', 'wWWWWWWd', 'dddddddd'] }],
        crate_urn: [{ pal: { w: '#f0b878', W: '#c88448', d: '#8c5428', b: '#3c78c8' }, rows: [
            '.wwwwww.', 'wwWWWWdd', 'wbbbbbbd', 'wWWWWWWd', 'wWbWWbWd', 'wWWWWWWd', 'wbbbbbbd', '.dddddd.'] }],
        crate_coconut: [{ pal: { w: '#d8a060', W: '#a87038', d: '#6c4018', c: '#8c5c30', k: '#3c2410' }, rows: [
            'wwwwwwww', 'wWWWWWWd', 'wW.cc.Wd', 'wWckkcWd', 'wWcckcWd', 'wW.cc.Wd', 'wWWWWWWd', 'dddddddd'] }],
        crate_gift: [{ pal: { r: '#e83030', R: '#a81818', y: '#fcd800', Y: '#c8a000' }, rows: [
            'rrryyrrr', 'rrRyyRrR', 'yyyyyyyy', 'YYYyyYYY', 'rrryyrrR', 'rrryyrRR', 'rRRyyRRR', 'RRRYYRRR'] }],
        crate_giftb: [{ pal: { r: '#3c78d8', R: '#1c4ca8', y: '#fcfcfc', Y: '#c8d8e8' }, rows: [
            'rrryyrrr', 'rrRyyRrR', 'yyyyyyyy', 'YYYyyYYY', 'rrryyrrR', 'rrryyrRR', 'rRRyyRRR', 'RRRYYRRR'] }],
        crate_pumpkin: [{ pal: { o: '#f88818', O: '#c05808', g: '#38a838', k: '#3c1c08', y: '#fcd800' }, rows: [
            '...gg...', '.oooOoo.', 'ooOooOoo', 'oykoOkyo', 'oooOoooo', 'ooykkyoo', '.ooOooO.', '..OOOO..'] }],
        crate_used: [{ pal: { w: '#8c7c6c', W: '#6c5c4c', d: '#4c3c2c' }, rows: [
            'wwwwwwww', 'wWWWWWWd', 'wWWWWWWd', 'wWW..WWd', 'wWW..WWd', 'wWWWWWWd', 'wWWWWWWd', 'dddddddd'] }],
        // Power-ups
        p_box: [{ pal: { b: '#d8a868', B: '#a87840', d: '#7c5028', t: '#e8d8b0' }, rows: ['b.b..b.b', '.bbbbbb.', 'bBBBBBBd', 'bBtttBBd', 'bBBBBBBd', 'bBBBBBBd', 'dddddddd'] }],
        box_worn: [{ pal: { b: '#d8a868', B: '#a87840', d: '#7c5028', t: '#e8d8b0', k: '#5c3818' }, rows: [
            'b.............b', '.b...........b.', '..bbbbbbbbbbb..', '..bBBBBBBBBBd..', '..bBttttBBBBd..', '..bBBBBBBkBBd..', '..bBBBBBBBBBd..', '..bBBBBBBBBBd..', '..ddddddddddd..'] }],
        p_balloon: [{ pal: { r: '#e83030', R: '#a81818', w: '#fcb8a8', k: '#3c3c4c' }, rows: ['.rrrr.', 'rwrrrr', 'rwrrrr', 'rrrrrR', '.rrRR.', '..RR..', '...k..', '..k...', '...k..'] }],
        p_catnip: [{ pal: { g: '#38b838', G: '#187818', l: '#78e858', b: '#c89858', B: '#8c6430' }, rows: ['.l.lg.', '..glG.', '.bbbb.', 'bbBbbb', 'bbbbbB', '.BBBB.'] }],
        p_laser: [{ pal: { k: '#3c3c4c', g: '#a8a8b8', r: '#f83838', R: '#fcb8a8' }, rows: ['.....rR', '....kr.', '...kk..', '..gk...', '.kk....', 'kg.....'] }],
        p_magnet: [{ pal: { r: '#e83030', R: '#a81818', w: '#e8e8f0', k: '#140c1c' }, rows: ['rr..rr', 'rr..rr', 'rr..rr', 'rR..Rr', 'rrrrrr', '.rRRr.', 'ww..ww'] }],
        p_bell: [{ pal: { y: '#fcd800', Y: '#c8a000', w: '#fcf8a8', r: '#e83030', k: '#5c4000' }, rows: ['..rr..', '.yyyy.', 'ywyyyy', 'ywyyyY', 'yyyyYY', 'YYkkYY', '..kk..'] }],
        // Little bits
        note: [{ pal: { y: '#fcd800' }, rows: ['.yy', '.y.', '.y.', 'yy.'] }],
        heart: [{ pal: { r: '#e83030', w: '#fca8a8' }, rows: ['r.r', 'rwr', '.r.'] }],
        flower_r: [{ pal: { p: '#e83030', y: '#fcd800', g: '#38a838' }, rows: ['.p.', 'pyp', '.p.', '.g.', 'gg.'] }],
        flower_y: [{ pal: { p: '#fcd800', y: '#f88818', g: '#38a838' }, rows: ['.p.', 'pyp', '.p.', '.g.', '.gg'] }],
        flower_w: [{ pal: { p: '#fcfcfc', y: '#fcd800', g: '#38a838' }, rows: ['.p.', 'pyp', '.p.', '.g.', 'gg.'] }],
        flower_b: [{ pal: { p: '#78a8fc', y: '#fcfcfc', g: '#38a838' }, rows: ['.p.', 'pyp', '.p.', '.g.', '.gg'] }],
        tulip: [{ pal: { p: '#e83030', P: '#a81818', g: '#38a838' }, rows: ['p.p', 'ppP', 'pPP', '.g.', 'gg.'] }],
        sunflower: [{ pal: { y: '#fcd800', Y: '#e8a000', b: '#7c4c18', g: '#38a838', G: '#187818' }, rows: ['.yyy.', 'yybyy', 'ybbby', 'yybyy', '.yyy.', '..g..', '.Gg..', '..gG.', '..g..', '..g..'] }],
        pumpkin: [{ pal: { o: '#f88818', O: '#c05808', g: '#38a838', k: '#3c1c08' }, rows: ['...g..', '.oogOo.', 'ooOooOo', 'ooOooOo', '.oOOOo.'].map(r => r.slice(0, 7)) }],
        jack: [{ pal: { o: '#f88818', O: '#c05808', g: '#38a838', y: '#fce048', k: '#3c1c08' }, rows: ['...g...', '.ooOoo.', 'oykOkyo', 'ooOoOoo', 'oykkkyo', '.oOOOo.'] }],
        mushroom: [{ pal: { r: '#e83030', w: '#fcfcfc', s: '#fce0b8', S: '#d8b088' }, rows: ['.rrrr.', 'rwrrwr', 'rrrrrr', '..sS..', '..sS..'] }],
        shell: [{ pal: { s: '#fce0c8', S: '#e8b888', k: '#c88858' }, rows: ['.sss.', 'sSsSs', 'sSsSs', '.kkk.'] }],
        snowman_s: [{ pal: { w: '#fcfcfc', W: '#c8d8e8', k: '#2c2838', o: '#f88818', r: '#e83030' }, rows: ['..kkk..', '..kkk..', '.kkkkk.', '..wkw..', '..wwo..', '.rrrrr.', '.wwkww.', 'wwwkwww', 'wwwwwwW', '.wwwwW.'] }],
        gravestone: [{ pal: { g: '#9c9cac', G: '#6c6c7c', k: '#3c3c4c' }, rows: ['.ggg.', 'ggggG', 'gkkgG', 'ggggG', 'gkggG', 'ggggG', 'GGGGG'] }],
        lolly: [{ pal: { a: '#fcd800', b: '#58b8f0', w: '#fcfcfc', s: '#e8e0d0' }, rows: ['.aab.', 'awbba', 'abwba', 'abbaa', '.aab.', '..s..', '..s..', '..s..', '..s..'] }],
        cane: [{ pal: { r: '#e83030', w: '#fcfcfc' }, rows: ['.rww.', 'r...w', 'w...r', '....w', '....r', '....w', '....r', '....w', '....r'] }],
        bush: [{ pal: { g: '#38a838', G: '#187818', l: '#78d858' }, rows: ['..ggg...', '.glggg..', 'gllgggg.', 'ggggggGg', 'gGgggGGG'] }],
        rock: [{ pal: { g: '#a8a8a8', G: '#787878', l: '#d8d8d8' }, rows: ['..ggg.', '.glggg', 'gggggG', 'GgGGGG'] }],
        tuft: [{ pal: { g: '#38a838', l: '#78d858' }, rows: ['l.g.l', '.lgl.', 'glggl'] }],
        cushion: [{ pal: { r: '#d84830', R: '#a02818', y: '#fcd800', w: '#f87858' }, rows: ['y.............y', '.rrrrrrrrrrrrr.', 'rwwwrrrrrrrrrrR', 'rwrrrrrrrrrrrRR', 'rrrrrrrrrrrrRRR', '.RRRRRRRRRRRRR.'] }],
        mat: [{ pal: { b: '#3c78d8', B: '#1c4ca8', y: '#fcd800' }, rows: ['y.............y', 'bbbbbbbbbbbbbbb', 'bybbybbybbybbyb', 'bbbbbbbbbbbbbbb', 'BBBBBBBBBBBBBBB'] }],
        lamp: [{ pal: { k: '#2c2838', K: '#4c4858', y: '#fce890' }, rows: ['.kkk.', 'kyyyk', 'kyyyk', '.kkk.', '..k..', '..K..', '..k..', '..K..', '..k..', '..K..', '..k..', '..K..', '..k..', '.kkk.'] }],
        mailbox: [{ pal: { b: '#3c78d8', B: '#1c4ca8', r: '#e83030', k: '#2c2838', w: '#a87040' }, rows: ['.bbbb.r', 'bbbbbbr', 'bBBBBBr', 'bbbbbb.', '...w...', '...w...', '...w...', '..www..'] }],
        bench: [{ pal: { w: '#c8884c', W: '#8c5828', k: '#2c2838' }, rows: ['wwwwwwwwwwww', 'WWWWWWWWWWWW', '............', 'wwwwwwwwwwww', 'WWWWWWWWWWWW', '.k........k.', '.k........k.'] }],
    };

    // Quest's monsters, recoloured where they'd be pink
    const FOE_PAL = {
        gummy: { g: '#78d838', G: '#389818', l: '#c8f8a0' },
        cupcake: { p: '#a8e8d0', P: '#58b898' },
        ghost: { p: '#f8c8a8' },
        cactus: { p: '#fce800' },
        boar: { p: '#b87850', P: '#7c4c30' },
        shroom: { r: '#d83c28', R: '#8c2018' },
    };

    // ---- The bank: everything baked once per palette ------------------------------------
    class Bank extends TA.Bank {
        spr(name, frame = 0) {
            if (!S[name]) return this.sprite(name, frame);
            return this.get(`run:${name}:${frame}`, () => {
                const list = S[name], d = list[frame % list.length];
                return this.fix(grid(d.rows, d.pal).outline(OUT).toCanvas());
            });
        }
        sprFlip(name, frame = 0) { return this.get(`runf:${name}:${frame}`, () => QA.flipCanvas(this.spr(name, frame))); }
        // A critter: Quest's monster, or one of ours; frames facing left and right
        foe(kind) {
            return this.get('foe:' + kind, () => {
                const d = N.FOES[kind];
                let frames;
                if (d.art.startsWith('q:')) {
                    const key = d.art.slice(2), def = QA.ENEMIES[key];
                    const src = def.ref ? QA.ENEMIES[def.ref] : def;
                    let maps = src.half ? src.half.map(half) : src.frames.slice();
                    if (src.flipB || maps.length === 1) maps = [maps[0], QA.flipRows(maps[0])];
                    const pal = { ...def.pal, ...(FOE_PAL[key] || {}) };
                    frames = maps.map(m => this.fix(new PixelGrid(16, 16).stamp(m, pal).outline(OUT).toCanvas()));
                } else frames = S[d.art].map((_, i) => this.spr(d.art, i));
                // Our sprites face left as drawn; Quest's face the viewer
                return { left: frames, right: frames.map(QA.flipCanvas), q: d.art.startsWith('q:') };
            });
        }
        // A hero's sprites, with where the top of the head is in each (for snow on hats)
        heroSet(key, variant, hat) {
            const set = this.hero(key, variant, hat);
            if (!set.tops) {
                set.tops = new Map();
                for (const img of [...set.right, ...set.left, ...set.down, ...set.up]) {
                    const g = img.getContext('2d', { willReadFrequently: true });
                    const d = g.getImageData(0, 0, img.width, img.height).data, top = [];
                    for (let x = 0; x < img.width; x++) { let t = -1; for (let y = 0; y < img.height; y++) if (d[(y * img.width + x) * 4 + 3]) { t = y; break; } top.push(t); }
                    set.tops.set(img, top);
                }
            }
            return set;
        }
    }

    // ---- The sky ------------------------------------------------------------------------------
    // Keyframes by the hour: [hour, top, bottom]
    const SKY = [
        [0, '#0c1030', '#1c2450'], [5, '#0c1030', '#1c2450'], [6, '#3c4c8c', '#f0a070'], [7, '#58a0e8', '#f8d8a0'],
        [9, '#3cbcfc', '#b8e8fc'], [16, '#3cbcfc', '#b8e8fc'], [17.5, '#5890e0', '#fcd090'], [18.6, '#4c5cb0', '#f89848'],
        [19.5, '#2c2c70', '#c86030'], [20.5, '#18184c', '#583c68'], [21.5, '#0c1030', '#1c2450'], [24, '#0c1030', '#1c2450'],
    ];
    const TINT = { candy: ['#a8f0e0', 0.18], spooky: ['#5c3c8c', 0.35], desert: ['#fcc878', 0.15], winter: ['#d8ecfc', 0.18], islands: ['#58e0fc', 0.1] };
    function skyColours(hour, biome) {
        let a = SKY[0], b = SKY[1];
        for (let i = 0; i < SKY.length - 1; i++) if (hour >= SKY[i][0] && hour <= SKY[i + 1][0]) { a = SKY[i]; b = SKY[i + 1]; break; }
        const k = (hour - a[0]) / Math.max(0.001, b[0] - a[0]);
        let top = mix(a[1], b[1], k), bot = mix(a[2], b[2], k);
        const t = TINT[biome];
        if (t) { top = mix(top, t[0], t[1] * 0.6); bot = mix(bot, t[0], t[1]); }
        return [top, bot];
    }
    // A sky: a dithered gradient, 1 px wide, stretched across
    function skyStrip(bank, hour, biome, H) {
        const [top, bot] = skyColours(hour, biome);
        const cv = canvas(4, H), g = cv.getContext('2d');
        const bands = 14;
        for (let i = 0; i < bands; i++) {
            const y0 = Math.floor(i * H / bands), y1 = Math.floor((i + 1) * H / bands);
            g.fillStyle = mix(top, bot, i / (bands - 1));
            g.fillRect(0, y0, 4, y1 - y0);
            // a dither row between bands, the NES way
            if (i < bands - 1) { g.fillStyle = mix(top, bot, (i + 1) / (bands - 1)); g.fillRect(0, y1 - 1, 1, 1); g.fillRect(2, y1 - 1, 1, 1); }
        }
        return bank.fix(cv);
    }
    function cloudSprite(bank, w, seed) {
        return bank.get(`cloud:${w}:${seed}`, () => {
            const h = Math.round(w * 0.46), cv = canvas(w, h), g = cv.getContext('2d');
            const r = QA.mulberry32(seed);
            const puffs = [];
            const n = 4 + Math.floor(r() * 3);
            for (let i = 0; i < n; i++) puffs.push([w * (0.14 + i / (n - 1) * 0.72 + (r() - 0.5) * 0.06), h * (0.58 - Math.sin(i / (n - 1) * Math.PI) * 0.26 + (r() - 0.5) * 0.08), h * (0.24 + Math.sin(i / (n - 1) * Math.PI) * 0.2 + r() * 0.06)]);
            const disc = (c, dx, dy, k = 1) => { g.fillStyle = c; for (const [x, y, rr0] of puffs) { const rr = rr0 * k; for (let yy = -rr; yy <= rr; yy++) { const ww = Math.sqrt(rr * rr - yy * yy); g.fillRect(Math.round(x - ww + dx), Math.round(y + yy + dy), Math.round(ww * 2), 1); } } };
            disc('#a8b8d8', 0, 2);          // the shadowed underside
            disc('#dce6f6', 0, 1);
            disc('#fcfcfc', -1, -1, 0.82);   // lit from above
            g.fillStyle = '#a8b8d8'; g.fillRect(Math.round(w * 0.1), Math.round(h * 0.84), Math.round(w * 0.8), 1);
            return bank.fix(cv);
        });
    }
    // Soil below the ground: earth, stones with a highlight, roots near the top
    // of grassy places; a darker one for the far bank of a gap
    function soilTile(bank, biome, far = false) {
        return bank.get(`soil:${biome}:${far}`, () => {
            const L = LOOK[biome] || LOOK.garden, cv = canvas(32, 32), g = cv.getContext('2d'), f = painter(g);
            const base = far ? shade(L.dirt2, -0.28) : L.dirt2, mid = far ? shade(L.dirt2, -0.14) : L.dirt, hi = far ? L.dirt2 : L.dirt3;
            f(base, 0, 0, 32, 32);
            for (let i = 0; i < 40; i++) { const n = hash(i, 17, biome.length); f(mid, n % 32, (n >> 6) % 32, 1 + (n >> 12) % 3, 1); }
            for (let i = 0; i < 5; i++) {
                const n = hash(i, 23, biome.charCodeAt(0)), x = n % 28, y = (n >> 7) % 28, w = 3 + (n >> 13) % 3, h = 2 + (n >> 16) % 2;
                f(shade(base, -0.25), x, y + 1, w, h); f(mid, x, y, w, h); f(hi, x, y, Math.max(1, w - 2), 1);
            }
            if (L.ground === 'grass' && !far) for (let i = 0; i < 3; i++) { let x = 4 + i * 11, y = 2 + i * 9; for (let k = 0; k < 9; k++) { f(shade(base, -0.3), x, y, 1, 1); x += (hash(i, k) % 3) - 1; y += 1; } }
            return bank.fix(cv);
        });
    }

    // ---- Painting helpers ----------------------------------------------------------------------
    function painter(g, wrap = 0) {
        // fill a rect; with `wrap`, also a strip's width to either side, so it repeats
        const f = (c, x, y, w, h) => {
            g.fillStyle = c;
            x = Math.round(x); y = Math.round(y); w = Math.round(w); h = Math.round(h);
            g.fillRect(x, y, w, h);
            if (wrap) { if (x < 0) g.fillRect(x + wrap, y, w, h); if (x + w > wrap) g.fillRect(x - wrap, y, w, h); }
        };
        return f;
    }
    function stampImg(g, img, x, y, wrap = 0) {
        x = Math.round(x); y = Math.round(y);
        g.drawImage(img, x, y);
        if (wrap) { if (x < 0) g.drawImage(img, x + wrap, y); if (x + img.width > wrap) g.drawImage(img, x - wrap, y); }
    }
    // A blob, row by row
    function blob(f, cx, cy, rx, ry, c) {
        for (let y = -ry; y <= ry; y++) { const w = Math.round(rx * Math.sqrt(Math.max(0, 1 - (y / ry) ** 2))); if (w > 0) f(c, cx - w, cy + y, w * 2, 1); }
    }
    // Rolling hills: a smooth wave, with a lighter crest
    function hills(f, W, base, amp, waves, phase, c, crest, r) {
        const pts = [];
        for (let x = 0; x < W; x++) {
            let y = 0;
            for (const [k, a, p] of waves) y += Math.sin((x / W) * Math.PI * 2 * k + p + phase) * a;
            pts.push(Math.round(base - amp - y));
        }
        for (let x = 0; x < W; x++) { f(c, x, pts[x], 1, 400); if (crest) f(crest, x, pts[x], 1, 1 + (hash(x, 3) % 3 === 0 ? 1 : 0)); }
        return pts;
    }
    // Trees, all standing on `y`
    // A broadleaf tree: a trunk that forks, and a crown of five to seven
    // shaded clusters, lit from the upper left, speckled with shadow and light
    function roundTree(f, x, y, s, leaf, dark, light, trunk, opts = {}) {
        x = Math.round(x); y = Math.round(y);
        const th = Math.round(s * 0.5), tw = Math.max(2, Math.round(s * 0.16));
        const bark = opts.birch ? ['#e8e4dc', '#9c988c'] : trunk;
        f(bark[0], x - tw / 2, y - th, tw, th); f(bark[1], x + tw / 2 - 1, y - th, 1, th);
        if (opts.birch) for (let i = 2; i < th; i += 3) f('#3c3830', x - tw / 2 + (i % 2), y - th + i, 2, 1);
        f(bark[0], x - tw / 2 - 2, y - th - 2, 2, 3); f(bark[0], x + tw / 2, y - th - 3, 2, 3);
        const cy = y - th - s * 0.38, n = 5 + (hash(x, s) % 3);
        const lobes = [[0, 0, 0.42]];
        for (let i = 0; i < n; i++) {
            const a = Math.PI * (0.95 + i / (n - 1) * 1.1) + ((hash(x, i, 7) % 100) / 100 - 0.5) * 0.5;
            lobes.push([Math.cos(a) * s * 0.36, Math.sin(a) * s * 0.3 + s * 0.08, 0.26 + (hash(i, x, 8) % 100) / 100 * 0.1]);
        }
        for (const [dx, dy, r] of lobes) blob(f, x + dx + 1, cy + dy + 2, s * r, s * r * 0.86, dark);
        for (const [dx, dy, r] of lobes) blob(f, x + dx, cy + dy, s * r, s * r * 0.86, leaf);
        for (const [dx, dy, r] of lobes) blob(f, x + dx - s * r * 0.3, cy + dy - s * r * 0.32, s * r * 0.45, s * r * 0.36, light);
        // shadow speckles low and right, light ones high and left
        for (let i = 0; i < s * 1.4; i++) {
            const a = (hash(x, i, 3) % 1000) / 1000 * Math.PI * 2, d = (hash(i, x, 4) % 100) / 100 * s * 0.5;
            const px = x + Math.cos(a) * d, py = cy + Math.sin(a) * d * 0.8;
            f(Math.cos(a) + Math.sin(a) > 0.3 ? dark : light, px, py, 1, 1);
        }
        if (opts.blossom) for (let i = 0; i < s * 3; i++) { const a = hash(x, i, 5) / 0xffffffff * Math.PI * 2, d = (hash(x, i, 6) % 100) / 100 * s * 0.5; f(i % 3 ? opts.blossom : '#fcf8d8', x + Math.cos(a) * d * 1.1, cy + Math.sin(a) * d * 0.9, 1, 1); }
        if (opts.fruit) for (let i = 0; i < 6; i++) { const fx = x - s * 0.34 + (hash(x, i) % Math.max(1, Math.round(s * 0.68))), fy = cy - s * 0.12 + (hash(i, x) % Math.max(1, Math.round(s * 0.42))); f(opts.fruit, fx, fy, 2, 2); f('#fcfcfc', fx, fy, 1, 1); }
    }
    // A candy tree: a striped trunk and a round puff
    function candyTree(f, x, y, s, puff, puff2) {
        const th = Math.round(s * 0.6);
        for (let i = 0; i < th; i++) f(i % 4 < 2 ? '#e83030' : '#fcfcfc', x - 1, y - i, 3, 1);
        const cy = y - th - s * 0.3;
        blob(f, x + 1, cy + 1, s * 0.42, s * 0.36, puff2);
        blob(f, x, cy, s * 0.4, s * 0.34, puff);
        blob(f, x - s * 0.12, cy - s * 0.12, s * 0.14, s * 0.1, '#fcfcfc');
        for (let i = 0; i < 8; i++) f(['#e83030', '#fcd800', '#3c78d8', '#58d838'][i % 4], x - s * 0.3 + (hash(x, i) % Math.round(s * 0.6)), cy - s * 0.2 + (hash(i, x) % Math.round(s * 0.4)), 1, 1);
    }
    function pine(f, x, y, s, leaf, dark, trunk, snow) {
        f(trunk, x - 1, y - s * 0.22, 3, s * 0.22);
        const tiers = 4;
        for (let i = 0; i < tiers; i++) {
            const ty = y - s * 0.18 - i * s * 0.2, tw = s * 0.45 * (1 - i / tiers * 0.7);
            for (let k = 0; k < s * 0.32; k++) {
                const w = tw * (k / (s * 0.32));
                f(dark, x - w, ty - s * 0.32 + k, w * 2 + 1, 1);
                f(leaf, x - w, ty - s * 0.32 + k, w + 1, 1);
                if (k % 3 === 2) f(dark, x - w * 0.6, ty - s * 0.32 + k, 1, 1);
            }
            // a drooping lower edge, shadow under it
            for (let k = -tw; k <= tw; k += 2) f(dark, x + k, ty + (Math.abs(k) % 4 === 0 ? 1 : 0), 1, 1);
            if (snow) { f(snow, x - tw * 0.9, ty - 1, tw * 1.8, 1); f(snow, x - tw * 0.5, ty - 2, tw, 1); f(snow, x - 1, ty - s * 0.32, 3, 1); }
        }
    }
    function palm(f, x, y, s, leaf, dark, trunk, trunk2) {
        for (let i = 0; i < s; i++) { const bend = Math.sin(i / s * 1.4) * s * 0.25; f(i % 3 ? trunk : trunk2, x + bend, y - i, 3, 1); }
        const tx = x + Math.sin(1.4) * s * 0.25 + 1, ty = y - s;
        for (const [dx, dy] of [[-1, 0.15], [1, 0.15], [-0.7, -0.3], [0.7, -0.3], [-1, 0.5], [1, 0.5]]) {
            for (let i = 0; i < s * 0.55; i++) { const k = i / (s * 0.55); f(i % 4 ? leaf : dark, tx + dx * i, ty + dy * i + k * k * s * 0.25, 2, 2); }
        }
        f('#7c4c18', tx - 2, ty + 1, 2, 2); f('#7c4c18', tx + 1, ty + 2, 2, 2);
    }
    function deadTree(f, x, y, s, c, c2) {
        f(c, x - 2, y - s, 4, s); f(c2, x + 1, y - s, 1, s);
        const br = (bx, by, dx, len) => { for (let i = 0; i < len; i++) f(c, bx + dx * i, by - i * 0.8, 2, 2); };
        br(x, y - s * 0.6, -1, s * 0.4); br(x, y - s * 0.75, 1, s * 0.35); br(x, y - s * 0.95, -1, s * 0.25); br(x + 1, y - s * 0.4, 1, s * 0.3);
    }
    // A house: walls, a roof, windows (returned, for lighting at dusk), a door
    function house(f, x, y, w, h, c, opts = {}) {
        const roofH = Math.round(w * 0.42);
        f(c.wall2, x, y - h, w, h);
        f(c.wall, x + 1, y - h, w - 2, h - 1);
        // the roof, gabled
        for (let i = 0; i < roofH; i++) {
            const k = i / roofH, half_ = Math.round((w / 2 + 3) * k);
            f(c.roof2, x + w / 2 - half_ - 1, y - h - roofH + i, half_ * 2 + 2, 1);
            f(c.roof, x + w / 2 - half_, y - h - roofH + i, half_ * 2, 1);
        }
        if (opts.snow) for (let i = 0; i < roofH; i += 1) { const k = i / roofH, hw = Math.round((w / 2 + 3) * k); f('#fcfcfc', x + w / 2 - hw - 1, y - h - roofH + i, 2, 1); f('#fcfcfc', x + w / 2 + hw - 1, y - h - roofH + i, 2, 1); if (i < roofH * 0.45) f(i % 3 === 2 ? '#d8e4f0' : '#fcfcfc', x + w / 2 - hw, y - h - roofH + i, hw * 2, 1); if (i === roofH - 1) for (let k2 = 0; k2 < w + 4; k2 += 3) f('#e8f4fc', x - 2 + k2, y - h, 1, 2 + (k2 % 2)); }
        if (opts.chimney) { f(c.roof2, x + w * 0.7, y - h - roofH * 0.8, 4, roofH * 0.6); f('#5c5c64', x + w * 0.7 - 1, y - h - roofH * 0.8, 6, 2); }
        const wins = [];
        const cols = Math.max(1, Math.floor((w - 4) / 9)), rowsN = Math.max(1, Math.floor((h - 6) / 10));
        const span = (cols - 1) * 9, x0 = Math.round(x + w / 2 - span / 2 - 2.5);
        const seed = hash(Math.round(x), Math.round(w), 31);
        for (let ry = 0; ry < rowsN; ry++) for (let cx = 0; cx < cols; cx++) {
            const wx = x0 + cx * 9, wy = y - h + 4 + ry * 10;
            if (ry === rowsN - 1 && cx === Math.floor(cols / 2) && opts.door !== false) continue;
            const ww = 5, wh = 6, k = hash(cx, ry, seed);
            f(c.frame || '#fcfcfc', wx - 1, wy - 1, ww + 2, wh + 2);
            f(opts.dark ? '#283048' : '#5888c0', wx, wy, ww, wh);
            f(opts.dark ? '#384060' : '#98c8f0', wx, wy, 2, 2);
            if (!opts.dark && k % 3 === 0) { f('#fcf0d8', wx, wy, 1, wh); f('#fcf0d8', wx + ww - 1, wy, 1, wh); }     // curtains
            if (!opts.dark && k % 7 === 1) { f('#383040', wx + 1, wy + 3, 3, 3); f('#383040', wx + 1, wy + 2, 1, 1); f('#383040', wx + 3, wy + 2, 1, 1); f('#fcd800', wx + 2, wy + 4, 1, 1); }   // a cat looking out
            if (!opts.dark && ry === rowsN - 1 && k % 2 === 0) { f('#8c5c30', wx - 1, wy + wh + 1, ww + 2, 2); for (let i = 0; i < ww + 2; i += 2) f(['#e83030', '#fcd800', '#fcfcfc'][(i + k) % 3], wx - 1 + i, wy + wh, 1, 1); }   // a window box
            wins.push({ x: wx, y: wy, w: ww, h: wh });
        }
        if (opts.door !== false) {
            const dx = Math.round(x + w / 2 - 3), dh = Math.min(9, h - 2);
            f(c.door || '#7c4c20', dx, y - dh, 6, dh); f(shade(c.door || '#7c4c20', -0.3), dx + 5, y - dh, 1, dh); f('#fcd800', dx + 4, y - dh / 2, 1, 1);
            // a little porch roof on two posts, a step and a mat
            if (!opts.dark && w > 30) { f(c.roof2, dx - 3, y - dh - 3, 12, 2); f(c.roof, dx - 2, y - dh - 3, 10, 1); f('#fcfcfc', dx - 3, y - dh - 1, 1, dh + 1); f('#fcfcfc', dx + 8, y - dh - 1, 1, dh + 1); f('#b8b0a0', dx - 1, y - 1, 8, 1); }
            if (opts.wreath) { f('#187818', dx + 1, y - dh + 1, 4, 4); f('#38a838', dx + 2, y - dh + 1, 2, 1); f('#e83030', dx + 2, y - dh + 4, 2, 1); }
        }
        const smoke = opts.chimney ? { x: Math.round(x + w * 0.7 + 2), y: Math.round(y - h - roofH * 0.8 - 1) } : null;
        return { wins, smoke, roof: { x: x - 3, y: y - h, w: w + 6, apex: { x: x + w / 2, y: y - h - roofH } } };
    }

    // ---- The parallax strips: three per biome --------------------------------------------------
    // Each strip is LW wide and repeats; `base` is where its ground line sits in
    // the strip, and everything below that is solid, so nothing shows through a
    // gap. Returns { layers: [{ cv, k, base }], lights: { windows, bulbs, lamps } }.
    const HOUSE_COLS = [
        { wall: '#f8e8c8', wall2: '#d8c098', roof: '#c85838', roof2: '#8c3418', door: '#3c78c8' },
        { wall: '#b8d8f0', wall2: '#88a8c8', roof: '#58607c', roof2: '#383c58', door: '#e83030' },
        { wall: '#fce898', wall2: '#d8b868', roof: '#7c5c48', roof2: '#4c3428', door: '#38a058' },
        { wall: '#c8e0b0', wall2: '#98b080', roof: '#a84830', roof2: '#6c2818', door: '#fcd800' },
        { wall: '#e8e0f0', wall2: '#b8b0c8', roof: '#3c6c8c', roof2: '#244860', door: '#a84830' },
    ];
    // One function per kind of place. Each makes its strips (far, mid, near) and paints them; they share
    // the random stream `r`, so the order of what they draw matters.
    // Gardens, fences and the park: hills, a row of houses, hedges and flowers.
    function paintHomes({ bank, biome, r, xmas, oct, spring, autumn, snowy, lights, make, addWins, addBulbs, leafy, T }) {
        const far = make(0.12), mid = make(0.3), near = make(0.55);
        hills(far.f, LW, far.base, 34, [[2, 10, 0.3], [5, 5, 1.1]], 0, biome === 'park' ? '#98d0a8' : '#a8dca0', '#c8f0c0', r);
        for (let i = 0; i < 9; i++) { const x = (i + r() * 0.5) * LW / 9; roundTree(far.f, x, far.base - 28 - r() * 10, 14 + r() * 8, '#78b888', '#68a078', '#98d0a8', ['#68806c', '#58705c']); }
        // Houses, middle distance
        const nh = biome === 'park' ? 3 : 5;
        for (let i = 0; i < nh; i++) {
            const w = 36 + Math.round(r() * 16), h = 28 + Math.round(r() * 14), x = Math.round(i * LW / nh + r() * 16);
            const hs = house(mid.f, x, mid.base - 2, w, h, HOUSE_COLS[(i + (biome === 'fences' ? 2 : 0)) % HOUSE_COLS.length], { chimney: r() < 0.6, snow: snowy, wreath: xmas });
            addWins(mid.li, hs.wins, 0.25); if (hs.smoke) lights.smoke.push({ li: mid.li, ...hs.smoke });
            if (xmas) addBulbs(mid.li, hs.roof);
            if (oct) { stampImg(mid.g, bank.spr('jack'), x + w / 2 + 4, mid.base - 8, LW); stampImg(mid.g, bank.spr('pumpkin'), x + 2, mid.base - 7, LW); lights.pumpkins += 2; }
        }
        if (biome === 'park') for (let i = 0; i < 6; i++) roundTree(mid.f, (i + 0.5) * LW / 6 + r() * 20, mid.base - 1, 28 + r() * 10, ...leafy(['#38a838', '#187818', '#78d858']), T.trunk, { blossom: spring ? '#fcfcfc' : null });
        mid.f(biome === 'park' ? '#58b848' : '#68c050', 0, mid.base - 2, LW, LH);
        // a picket fence or hedges
        if (biome === 'garden') { for (let x = 0; x < LW; x += 4) { mid.f('#fcfcfc', x, mid.base - 9, 2, 8); mid.f('#d8d8e0', x + 1, mid.base - 9, 1, 8); } mid.f('#fcfcfc', 0, mid.base - 7, LW, 1); mid.f('#fcfcfc', 0, mid.base - 4, LW, 1); }
        // Near: hedges, bushes, flowers, a tree or two
        const hedge = biome === 'fences' ? '#4ca840' : '#38a838';
        hills(near.f, LW, near.base, 6, [[6, 3, 0], [13, 2, 1]], 0, hedge, '#78d858', r);
        for (let i = 0; i < 4; i++) roundTree(near.f, (i + 0.3) * LW / 4 + r() * 30, near.base - 4, 34 + r() * 12, ...leafy(['#30a030', '#187818', '#68c848']), T.trunk, { blossom: spring ? '#fcfcfc' : null, fruit: !spring && !autumn && biome === 'garden' && i % 2 ? '#e83030' : null, birch: biome === 'park' && i === 2 });
        for (let i = 0; i < 40; i++) near.f(['#e83030', '#fcd800', '#fcfcfc', '#78a8fc'][i % 4], r() * LW, near.base - 2 - r() * 6, 1, 1);
        near.f('#30a030', 0, near.base, LW, LH);
        if (biome === 'fences') {
            // Washing lines between the houses
            for (let i = 0; i < 3; i++) { const x = (i + 0.4) * LW / 3; mid.f('#7c5c48', x, mid.base - 30, 1, 28); mid.f('#7c5c48', x + 44, mid.base - 30, 1, 28); mid.f('#e8e8e8', x, mid.base - 29, 44, 1); for (let k = 0; k < 5; k++) mid.f(['#e83030', '#fcfcfc', '#3c78d8', '#fcd800', '#58d838'][(i + k) % 5], x + 4 + k * 8, mid.base - 28, 5, 6 + (k % 2) * 3); }
        }
    }
    // Rooftops, the town by night and the market: a skyline, then roofs or shopfronts.
    function paintTown({ bank, biome, r, xmas, oct, snowy, lights, make, addWins, addBulbs }) {
        const night = biome !== 'market';
        const far = make(0.1), mid = make(0.28), near = make(0.5);
        // A skyline far off
        const sky1 = biome === 'rooftops' ? '#4c4078' : biome === 'nighttown' ? '#2c2c50' : '#a8b8d0';
        const sky2 = biome === 'rooftops' ? '#3c3060' : biome === 'nighttown' ? '#202040' : '#8898b8';
        for (let x = 0; x < LW;) {
            const w = 16 + Math.round(r() * 24), h = 34 + Math.round(r() * 64);
            far.f(r() < 0.5 ? sky1 : sky2, x, far.base - h, w, h + 200);
            if (r() < 0.3) far.f(sky2, x + w / 2, far.base - h - 8, 1, 8);
            for (let wy = far.base - h + 4; wy < far.base - 4; wy += 6) for (let wx = x + 2; wx < x + w - 3; wx += 5) if (r() < 0.35) lights.windows.push({ li: 0, x: wx, y: wy, w: 2, h: 2, on: 0.3 + r() * 0.6, warm: r() < 0.7 });
            x += w + Math.round(r() * 3);
        }
        if (biome === 'nighttown') { const x = LW * 0.62; far.f('#2c2c50', x, far.base - 118, 18, 120); for (let i = 0; i < 12; i++) far.f('#2c2c50', x + 9 - i, far.base - 130 + i, i * 2, 1); far.f('#fce8a8', x + 4, far.base - 108, 10, 10); far.f('#2c2c50', x + 8, far.base - 107, 1, 5); far.f('#2c2c50', x + 9, far.base - 103, 4, 1); lights.lamps.push({ li: 0, x: x + 9, y: far.base - 103, r: 9 }); }
        // Middle: rooftops or shopfronts
        if (biome === 'market') {
            for (let i = 0; i < 6; i++) {
                const w = 46 + Math.round(r() * 12), x = Math.round(i * LW / 6), h = 58 + Math.round(r() * 22);
                const c = HOUSE_COLS[i % HOUSE_COLS.length];
                mid.f(c.wall2, x, mid.base - h, w, h + 100); mid.f(c.wall, x + 1, mid.base - h, w - 2, h);
                mid.f(c.roof2, x - 1, mid.base - h - 3, w + 2, 3);
                for (let wy = mid.base - h + 5; wy < mid.base - 22; wy += 11) for (let wx = x + 5; wx < x + w - 6; wx += 9) { mid.f('#fcfcfc', wx - 1, wy - 1, 7, 8); mid.f('#5888c0', wx, wy, 5, 6); lights.windows.push({ li: 1, x: wx, y: wy, w: 5, h: 6, on: 0.4 + r() * 0.4, warm: true }); }
                // An awning over a shop window
                const aw = ['#e83030', '#38a058', '#3c78d8', '#f88818'][i % 4];
                for (let k = 0; k < w; k++) mid.f(k % 6 < 3 ? aw : '#fcfcfc', x + k, mid.base - 20, 1, 5);
                for (let k = 0; k < w; k += 3) mid.f(k % 6 < 3 ? aw : '#fcfcfc', x + k, mid.base - 15, 2, 1);
                mid.f('#283048', x + 4, mid.base - 13, w - 8, 11); mid.f('#fce8a8', x + 6, mid.base - 11, w - 12, 2);
                if (xmas) addBulbs(1, { x: x, y: mid.base - h - 3, w });
                if (oct) { stampImg(mid.g, bank.spr('jack'), x + 2, mid.base - 8, LW); lights.pumpkins++; }
            }
            mid.f('#a89880', 0, mid.base - 2, LW, LH);
            // Near: stalls, crates of fruit, bunting
            for (let i = 0; i < 4; i++) {
                const x = (i + 0.2) * LW / 4 + r() * 20, aw = ['#fcd800', '#e83030', '#38a058', '#3c78d8'][i];
                near.f('#8c5c30', x, near.base - 22, 2, 22); near.f('#8c5c30', x + 30, near.base - 22, 2, 22);
                for (let k = 0; k < 34; k++) near.f(k % 6 < 3 ? aw : '#fcfcfc', x - 1 + k, near.base - 26, 1, 5);
                near.f('#c89058', x, near.base - 9, 32, 9); near.f('#8c5c30', x, near.base - 9, 32, 1);
                for (let k = 0; k < 12; k++) near.f(['#e83030', '#f88818', '#fcd800', '#58d838'][(k + i) % 4], x + 2 + (k % 6) * 5, near.base - 12 + Math.floor(k / 6) * 2, 3, 3);
            }
            for (let x = 0; x < LW; x += 1) { const y = near.base - 46 + Math.sin(x / LW * Math.PI * 8) * 4; near.f('#3c3c4c', x, y, 1, 1); if (x % 8 === 0) { near.f(['#e83030', '#fcd800', '#3c78d8', '#38a058'][(x / 8) % 4], x, y + 1, 3, 2); near.f(['#e83030', '#fcd800', '#3c78d8', '#38a058'][(x / 8) % 4], x + 1, y + 3, 1, 1); } }
            near.f('#8c8478', 0, near.base, LW, LH);
        } else {
            for (let x = 0; x < LW;) {
                const w = 32 + Math.round(r() * 24), h = 30 + Math.round(r() * 30), c = night ? { wall: '#3c3c5c', wall2: '#2c2c48', roof: '#2c2840', roof2: '#1c1830' } : HOUSE_COLS[0];
                const hs = house(mid.f, x, mid.base - 2, w, h, { ...c, frame: '#4c4c6c', door: '#1c1830' }, { dark: true, chimney: r() < 0.7, snow: snowy, door: biome === 'nighttown' });
                addWins(1, hs.wins, biome === 'nighttown' ? 0 : 0.2);
                if (xmas) addBulbs(1, hs.roof);
                if (biome === 'rooftops' && r() < 0.6) { const ax = x + w * 0.3; mid.f('#1c1830', ax, mid.base - h - w * 0.42 - 10, 1, 10); mid.f('#1c1830', ax - 4, mid.base - h - w * 0.42 - 8, 9, 1); mid.f('#1c1830', ax - 2, mid.base - h - w * 0.42 - 5, 5, 1); }
                x += w + 2 + Math.round(r() * 8);
            }
            mid.f(night ? '#2c2c48' : '#584c78', 0, mid.base - 2, LW, LH);
            // Near: chimney pots and roofs, or lamp posts and railings
            if (biome === 'rooftops') {
                for (let x = 0; x < LW;) { const w = 34 + Math.round(r() * 34), h = 14 + Math.round(r() * 20); for (let i = 0; i < h; i++) near.f(i % 3 ? '#4c4c6c' : '#3c3c58', x - i * 0.6, near.base - h + i, w + i * 1.2, 1); if (r() < 0.6) { near.f('#8c4830', x + w * 0.6, near.base - h - 8, 5, 8); near.f('#5c2818', x + w * 0.6 - 1, near.base - h - 8, 7, 2); } x += w + 6 + Math.round(r() * 14); }
                near.f('#3c3c58', 0, near.base, LW, LH);
            } else {
                for (let x = 0; x < LW; x += 3) { near.f('#1c1830', x, near.base - 10, 1, 10); }
                near.f('#1c1830', 0, near.base - 10, LW, 1); near.f('#1c1830', 0, near.base - 3, LW, 1);
                for (let i = 0; i < 4; i++) { const x = (i + 0.5) * LW / 4; near.f('#1c1830', x, near.base - 34, 2, 34); near.f('#1c1830', x - 3, near.base - 38, 8, 4); near.f('#fce8a8', x - 2, near.base - 37, 6, 2); lights.lamps.push({ li: 2, x: x + 1, y: near.base - 36, r: 12 }); if (xmas) { near.f('#187818', x - 3, near.base - 30, 8, 3); near.f('#e83030', x, near.base - 28, 2, 2); } }
                near.f('#2c2838', 0, near.base, LW, LH);
            }
        }
    }
    // The meadow.
    function paintMeadow({ bank, r, spring, make, leafy, T }) {
        const far = make(0.1), mid = make(0.3), near = make(0.55);
        // Blue mountains, green hills with round trees, a castle far off
        for (let i = 0; i < 6; i++) { const x = i * LW / 6 + r() * 30, h = 62 + r() * 50, w = h * 1.4; for (let k = 0; k < h; k++) { const ww = w * k / h; far.f('#78a0e0', x - ww / 2, far.base - h + k, ww, 1); far.f('#a0c0f0', x - ww / 2, far.base - h + k, ww * 0.35, 1); if (k < h * 0.22) far.f('#fcfcfc', x - ww / 2, far.base - h + k, ww, 1); } }
        far.f('#78a0e0', 0, far.base, LW, LH);
        const cx = LW * 0.35; far.f('#98a8c8', cx, far.base - 42, 30, 42); for (let k = 0; k < 30; k += 4) far.f('#98a8c8', cx + k, far.base - 45, 2, 3); for (const tx of [cx - 4, cx + 26]) { far.f('#98a8c8', tx, far.base - 58, 8, 58); for (let k = 0; k < 6; k++) far.f('#3c78d8', tx + 4 - k * 0.8, far.base - 66 + k, k * 1.6, 1); } far.f('#6878a0', cx + 12, far.base - 14, 6, 14);
        hills(mid.f, LW, mid.base, 22, [[3, 8, 0.5], [7, 3, 0]], 0, '#58b828', '#88e048', r);
        for (let i = 0; i < 8; i++) roundTree(mid.f, (i + r()) * LW / 8, mid.base - 24 + r() * 8, 20 + r() * 8, ...leafy(['#289818', '#106808', '#58c838']), T.trunk, { blossom: spring ? '#fcfcfc' : null });
        hills(near.f, LW, near.base, 7, [[5, 3, 0], [11, 2, 1]], 0, '#68c018', '#a0e848', r);
        for (let i = 0; i < 6; i++) stampImg(near.g, bank.spr('bush'), (i + r()) * LW / 6, near.base - 10, LW);
        for (let i = 0; i < 50; i++) near.f(['#fcfcfc', '#fcd800', '#e83030', '#78a8fc'][i % 4], r() * LW, near.base - 3 - r() * 5, 1, 1);
        near.f('#68c018', 0, near.base, LW, LH);
    }
    // The deep woods.
    function paintWoods({ bank, r, oct, autumn, layers, make }) {
        const far = make(0.1), mid = make(0.3), near = make(0.55);
        // Deep woods: a dark treeline, big trunks, ferns
        hills(far.f, LW, far.base, 40, [[4, 10, 0], [9, 6, 1], [17, 3, 2]], 0, '#1c5c34', '#2c7044', r);
        for (let i = 0; i < 16; i++) pine(far.f, (i + r()) * LW / 16, far.base - 30, 54 + r() * 26, '#1c5c34', '#145028', '#143c20');
        for (let i = 0; i < 7; i++) { const x = (i + r() * 0.6) * LW / 7, w = 8 + r() * 6; mid.f('#4c3420', x, mid.base - 270, w, 270); mid.f('#5c4028', x + 1, mid.base - 270, 2, 270); mid.f('#3c2814', x + w - 2, mid.base - 270, 2, 270); for (let k = 0; k < 3; k++) mid.f('#3c2814', x + w / 2 - 1 + (k - 1) * 3, mid.base - 200 + k * 50, 2, 6); }
        layers[1].fillTop = autumn || oct ? '#a85818' : '#186c28';
        for (let i = 0; i < 18; i++) { const x = r() * LW; blob(mid.f, x, mid.base - 262 + r() * 10, 26 + r() * 12, 14 + r() * 6, autumn || oct ? '#a85818' : '#186c28'); blob(mid.f, x - 4, mid.base - 266 + r() * 6, 14, 7, autumn || oct ? '#e8a020' : '#2c8c38'); }
        mid.f(autumn || oct ? '#a85818' : '#186c28', 0, 0, LW, mid.base - 268);
        mid.f('#2c5c2c', 0, mid.base - 4, LW, LH);
        for (let i = 0; i < 4; i++) { const x = (i + r()) * LW / 4; near.f('#5c3c20', x, near.base - 276, 14, 276); near.f('#7c5430', x + 2, near.base - 276, 3, 276); near.f('#3c2410', x + 11, near.base - 276, 2, 276); }
        for (let i = 0; i < 20; i++) { const x = r() * LW; for (let k = 0; k < 8; k++) near.f(k % 2 ? '#2c8c38' : '#186c28', x - k, near.base - 8 + k * 0.6, k * 2 + 1, 1); }
        for (let i = 0; i < 6; i++) stampImg(near.g, bank.spr('mushroom'), r() * LW, near.base - 6, LW);
        near.f('#1c5c28', 0, near.base, LW, LH);
    }
    // Mesas, a pyramid, dunes and an oasis.
    function paintDesert({ bank, r, make }) {
        const far = make(0.08), mid = make(0.25), near = make(0.5);
        for (let i = 0; i < 5; i++) { const x = (i + r()) * LW / 5, w = 46 + r() * 46, h = 34 + r() * 44; far.f('#e09060', x, far.base - h, w, h + 200); far.f('#f0a878', x, far.base - h, w, 3); far.f('#c07848', x + w - 5, far.base - h + 3, 5, h); }
        const px = LW * 0.6; for (let k = 0; k < 56; k++) { far.f('#e8b070', px - k, far.base - 56 + k, k * 2, 1); far.f('#c88c50', px, far.base - 56 + k, k, 1); }
        far.f('#e8a070', 0, far.base - 2, LW, LH);
        hills(mid.f, LW, mid.base, 16, [[3, 8, 0], [7, 3, 1]], 0, '#f8c888', '#fce0b0', r);
        for (let i = 0; i < 7; i++) { const x = (i + r()) * LW / 7, y = mid.base - 16, h = 20 + r() * 12; mid.f('#58b838', x, y - h, 4, h); mid.f('#287818', x + 3, y - h, 1, h); mid.f('#58b838', x - 4, y - h * 0.6, 4, 2); mid.f('#58b838', x - 4, y - h * 0.8, 2, h * 0.2); mid.f('#58b838', x + 4, y - h * 0.5, 4, 2); mid.f('#58b838', x + 6, y - h * 0.7, 2, h * 0.2); }
        hills(near.f, LW, near.base, 5, [[5, 3, 0], [12, 2, 1]], 0, '#f0c080', '#fcd8a8', r);
        for (let i = 0; i < 5; i++) stampImg(near.g, bank.spr('rock'), r() * LW, near.base - 6, LW);
        // An oasis
        const ox = LW * 0.2; near.f('#3cbcfc', ox, near.base - 3, 40, 3); palm(near.f, ox + 4, near.base - 2, 26, '#38a838', '#187818', '#a87040', '#7c5028'); palm(near.f, ox + 34, near.base - 2, 20, '#38a838', '#187818', '#a87040', '#7c5028');
        near.f('#f0c080', 0, near.base, LW, LH);
    }
    // The sea to the horizon, with islands, sails and a lighthouse.
    function paintIslands({ r, lights, make }) {
        const far = make(0.05), mid = make(0.2), near = make(0.45);
        // The sea to the horizon, islands on it, sails
        far.f('#3cb0f0', 0, far.base - 30, LW, LH); far.f('#78d0fc', 0, far.base - 30, LW, 1);
        for (let i = 0; i < 40; i++) far.f('#a8e8fc', r() * LW, far.base - 28 + r() * 26, 3 + r() * 4, 1);
        for (let i = 0; i < 3; i++) {
            const x0 = (i + r()) * LW / 3, w = Math.round(30 + r() * 30), sea = far.base - 30;
            for (let k = 0; k < w; k++) { const h = Math.round(Math.sin((k + 0.5) / w * Math.PI) * 9); far.f('#58a868', x0 + k, sea - h, 1, h); }
        }
        for (let i = 0; i < 4; i++) { const x = (i + r()) * LW / 4; for (let k = 0; k < 9; k++) far.f('#fcfcfc', x, far.base - 40 + k, k * 0.7, 1); far.f('#a87040', x - 4, far.base - 31, 10, 2); }
        mid.f('#28a0e8', 0, mid.base - 18, LW, LH); for (let i = 0; i < 50; i++) mid.f('#a8e8fc', r() * LW, mid.base - 17 + r() * 16, 2 + r() * 4, 1);
        for (let i = 0; i < 4; i++) { const x = (i + r()) * LW / 4; blob(mid.f, x, mid.base - 18, 30, 6, '#fce8b0'); palm(mid.f, x - 6, mid.base - 20, 24, '#38a838', '#187818', '#a87040', '#7c5028'); palm(mid.f, x + 10, mid.base - 20, 18, '#38a838', '#187818', '#a87040', '#7c5028'); }
        // a lighthouse
        const lx = LW * 0.72; mid.f('#fcfcfc', lx, mid.base - 52, 8, 34); for (let k = 0; k < 34; k += 8) mid.f('#e83030', lx, mid.base - 52 + k, 8, 4); mid.f('#2c2838', lx - 1, mid.base - 58, 10, 6); mid.f('#fce890', lx + 2, mid.base - 57, 4, 4); lights.lamps.push({ li: 1, x: lx + 4, y: mid.base - 55, r: 10 });
        near.f('#1c88d8', 0, near.base - 8, LW, LH); for (let i = 0; i < 40; i++) near.f('#e0fcfc', r() * LW, near.base - 8 + r() * 6, 3 + r() * 5, 1);
        for (let i = 0; i < 3; i++) { const x = (i + r()) * LW / 3; near.f('#c87838', x, near.base - 12, 22, 4); near.f('#8c4c18', x + 2, near.base - 9, 18, 2); near.f('#fcfcfc', x + 10, near.base - 30, 1, 18); for (let k = 0; k < 14; k++) near.f('#fcfcfc', x + 11, near.base - 30 + k, k * 0.6, 1); }
    }
    // Snowy peaks, pines and a cabin or two.
    function paintWinter({ bank, r, xmas, lights, make, addWins, addBulbs }) {
        const far = make(0.08), mid = make(0.25), near = make(0.5);
        for (let i = 0; i < 6; i++) { const x = (i + r()) * LW / 6, h = 76 + r() * 56, w = h * 1.3; for (let k = 0; k < h; k++) { const ww = w * k / h; far.f('#a8b8e0', x - ww / 2, far.base - h + k, ww, 1); far.f('#d8e4fc', x - ww / 2, far.base - h + k, ww * 0.4, 1); if (k < h * 0.4) far.f('#fcfcfc', x - ww / 2, far.base - h + k, ww * 0.6, 1); } }
        far.f('#a8b8e0', 0, far.base, LW, LH);
        hills(mid.f, LW, mid.base, 16, [[3, 6, 0], [8, 2, 1]], 0, '#e8f0fc', '#fcfcfc', r);
        for (let i = 0; i < 12; i++) pine(mid.f, (i + r()) * LW / 12, mid.base - 14 + r() * 4, 32 + r() * 14, '#287848', '#185838', '#5c3c20', '#fcfcfc');
        for (let i = 0; i < 2; i++) { const x = (i + 0.3) * LW / 2 + r() * 40; const hs = house(mid.f, x, mid.base - 10, 38, 24, { wall: '#a86c38', wall2: '#7c4c20', roof: '#fcfcfc', roof2: '#c8d8e8', frame: '#5c3418', door: '#5c3418' }, { chimney: true, snow: true, wreath: xmas }); addWins(1, hs.wins, 0.05); if (hs.smoke) lights.smoke.push({ li: 1, ...hs.smoke }); if (xmas) addBulbs(1, hs.roof); }
        hills(near.f, LW, near.base, 6, [[6, 3, 0], [13, 2, 1]], 0, '#fcfcfc', '#ffffff', r);
        for (let i = 0; i < 5; i++) pine(near.f, (i + r()) * LW / 5, near.base - 4, 40 + r() * 16, '#2c8c58', '#1c6c40', '#5c3c20', '#fcfcfc');
        stampImg(near.g, bank.spr('snowman_s'), LW * 0.4, near.base - 13, LW);
        near.f('#fcfcfc', 0, near.base, LW, LH);
    }
    // Candy hills, lollipops and gingerbread houses.
    function paintCandy({ bank, r, lights, make, addWins }) {
        const far = make(0.08), mid = make(0.25), near = make(0.5);
        for (let i = 0; i < 6; i++) { const x = (i + r()) * LW / 6, h = 64 + r() * 50, w = h * 1.2; const c = ['#c8b8f0', '#a8e8d0', '#f8e0a0'][i % 3]; for (let k = 0; k < h; k++) { const ww = w * Math.sqrt(k / h); far.f(c, x - ww / 2, far.base - h + k, ww, 1); } for (let k = 0; k < 8; k++) far.f('#fcfcfc', x - (w * Math.sqrt(k / h)) / 2, far.base - h + k, w * Math.sqrt(k / h), 1); }
        far.f('#c8b8f0', 0, far.base, LW, LH);
        hills(mid.f, LW, mid.base, 16, [[3, 7, 0], [7, 3, 1]], 0, '#a8e8d0', '#fcfcfc', r);
        for (let i = 0; i < 7; i++) { const x = (i + r()) * LW / 7, h = 22 + r() * 14, rr = 6 + Math.round(r() * 3); mid.f('#e8e0d0', x, mid.base - 16 - h, 2, h); const cy = mid.base - 16 - h - rr; blob(mid.f, x + 1, cy, rr, rr, ['#fcd800', '#58b8f0', '#78d858', '#f88818'][i % 4]); for (let a = 0; a < 18; a++) { const t = a / 18 * Math.PI * 4, d = a / 18 * rr; mid.f('#fcfcfc', x + 1 + Math.cos(t) * d, cy + Math.sin(t) * d, 1, 1); } }
        for (let i = 0; i < 2; i++) { const x = (i + 0.3) * LW / 2 + r() * 40; const hs = house(mid.f, x, mid.base - 10, 34, 24, { wall: '#c87838', wall2: '#8c4c18', roof: '#fcfcfc', roof2: '#e8e0d0', frame: '#fcfcfc', door: '#e83030' }, { snow: false }); addWins(1, hs.wins, 0.2); if (hs.smoke) lights.smoke.push({ li: 1, ...hs.smoke }); for (let k = 0; k < 26; k += 4) mid.f(['#e83030', '#58d838', '#fcd800'][k / 4 % 3], x + k, mid.base - 25, 2, 2); }
        hills(near.f, LW, near.base, 6, [[5, 3, 0], [11, 2, 1]], 0, '#fcfcfc', null, r);
        for (let i = 0; i < 4; i++) candyTree(near.f, (i + r()) * LW / 4, near.base - 2, 26 + r() * 10, ['#a8f0d8', '#fcd890', '#c8b8f0', '#fce8a8'][i], ['#58b898', '#c8a050', '#9888c8', '#d8b878'][i]);
        for (let i = 0; i < 6; i++) stampImg(near.g, bank.spr('cane'), (i + r()) * LW / 6, near.base - 12, LW);
        for (let i = 0; i < 10; i++) { const x = r() * LW, c = ['#58d838', '#fcd800', '#3c78d8', '#f88818', '#a858d8'][i % 5]; blob(near.f, x, near.base - 2, 5, 4, c); near.f('#fcfcfc', x - 2, near.base - 5, 2, 1); }
        near.f('#a8f0d8', 0, near.base, LW, LH);
    }
    // Spooky Hollow: a crooked house, bare trees, gravestones, a railing.
    function paintHollow({ bank, r, lights, make }) {
        const far = make(0.08), mid = make(0.25), near = make(0.5);
        hills(far.f, LW, far.base, 34, [[2, 12, 0], [5, 5, 1]], 0, '#3c2c5c', '#4c3c70', r);
        const hx = LW * 0.55; far.f('#2c2048', hx, far.base - 62, 36, 46); for (let i = 0; i < 16; i++) far.f('#2c2048', hx + 18 - i * 1.4, far.base - 78 + i, i * 2.8, 1); far.f('#2c2048', hx + 28, far.base - 84, 6, 20); for (let i = 0; i < 6; i++) far.f('#2c2048', hx + 31 - i, far.base - 92 + i, i * 2, 1);
        for (const [wx, wy] of [[hx + 6, far.base - 54], [hx + 24, far.base - 54], [hx + 15, far.base - 40]]) { far.f('#1c1430', wx, wy, 5, 6); lights.windows.push({ li: 0, x: wx, y: wy, w: 5, h: 6, on: 0, warm: true }); }
        for (let i = 0; i < 9; i++) deadTree(mid.f, (i + r()) * LW / 9, mid.base - 4, 38 + r() * 24, '#2c2438', '#1c1828');
        hills(mid.f, LW, mid.base, 6, [[4, 3, 0], [9, 2, 1]], 0, '#2c4c3c', '#3c5c4c', r);
        for (let i = 0; i < 10; i++) stampImg(mid.g, bank.spr('gravestone'), (i + r()) * LW / 10, mid.base - 12, LW);
        for (let x = 0; x < LW; x += 4) { near.f('#1c1828', x, near.base - 14, 1, 14); near.f('#1c1828', x, near.base - 16, 1, 1); }
        near.f('#1c1828', 0, near.base - 12, LW, 1); near.f('#1c1828', 0, near.base - 5, LW, 1);
        for (let i = 0; i < 4; i++) stampImg(near.g, bank.spr('jack'), (i + r()) * LW / 4, near.base - 7, LW);
        for (let i = 0; i < 4; i++) lights.lamps.push({ li: 2, x: 0, y: 0, r: 0, jack: true });
        near.f('#2c3c34', 0, near.base, LW, LH);
    }

    function paintLayers(bank, biome, season, viewH) {
        const r = QA.mulberry32(QA.hash2(biome.length * 97, biome.charCodeAt(0) * 31, 7));
        const xmas = season === 'christmas', oct = season === 'halloween', spring = season === 'spring', autumn = season === 'autumn';
        const snowy = xmas || season === 'winter';
        const lights = { windows: [], bulbs: [], lamps: [], pumpkins: 0, smoke: [] };
        const layers = [];
        // every strip's ground line sits 44 px above its foot; the art stands on it
        const make = (k) => { const cv = canvas(LW, LH), g = cv.getContext('2d'), base = LH - 44; layers.push({ cv, k, base, li: layers.length }); return { g, f: painter(g, LW), base, li: layers.length - 1 }; };
        const addWins = (li, wins, from) => { for (const w of wins) lights.windows.push({ ...w, li, on: from + r() * 0.45, warm: r() < 0.8 }); };
        const addBulbs = (li, roof) => {
            // Along both slopes of a gable (or the eave of a flat roof), a bulb every 4 px
            const { x, y, w, apex } = roof;
            const pts = apex ? [[x, y, apex.x, apex.y], [apex.x, apex.y, x + w, y]] : [[x, y, x + w, y]];
            let k = 0;
            for (const [x0, y0, x1, y1] of pts) { const n = Math.max(1, Math.round(Math.hypot(x1 - x0, y1 - y0) / 4)); for (let i = 0; i < n; i++, k++) lights.bulbs.push({ li, x: Math.round(x0 + (x1 - x0) * i / n), y: Math.round(y0 + (y1 - y0) * i / n) + 1, c: k % 4 }); }
        };
        const leafy = (spr) => (autumn || oct ? ['#e8a020', '#c86018', '#fcd060'] : spr);
        const T = { trunk: ['#7c4c20', '#5c3418'] };
        const home = N.BIOMES[biome].group === 'home';
        const scene = { bank, biome, r, xmas, oct, spring, autumn, snowy, lights, layers, make, addWins, addBulbs, leafy, T };
        if (biome === 'garden' || biome === 'fences' || biome === 'park') paintHomes(scene);
        else if (biome === 'rooftops' || biome === 'nighttown' || biome === 'market') paintTown(scene);
        else if (biome === 'meadow') paintMeadow(scene);
        else if (biome === 'woods') paintWoods(scene);
        else if (biome === 'desert') paintDesert(scene);
        else if (biome === 'islands') paintIslands(scene);
        else if (biome === 'winter') paintWinter(scene);
        else if (biome === 'candy') paintCandy(scene);
        else paintHollow(scene);
        for (const l of layers) bank.fix(l.cv);
        lights.windows = lights.windows.filter(w => w.on <= 1);
        return { layers, lights, home };
    }

    // ---- A chunk of terrain, painted once -------------------------------------------------------
    // Ground and blocks in the biome's look (a transition chunk mixes two,
    // column by column), ledges, springs, the biome's ways about, props.
    function styleOf(ch, c) {
        if (!ch.from) return ch.biome;
        const k = (c - ch.x0) / ch.w;
        const t = Math.min(1, Math.max(0, (k - 0.2) / 0.6));
        return (hash(c, 11, 3) % 1000) / 1000 < t ? ch.biome : ch.from;
    }
    function paintChunk(bank, ch, W, season) {
        const w = ch.w, cv = canvas(w * TILE, ROWS * TILE), g = cv.getContext('2d');
        const f = painter(g);
        const X = c => (c - ch.x0) * TILE;
        const tile = (c, r) => W.tile(c, r);
        const xmas = season === 'christmas', snowy = xmas || season === 'winter';
        for (let c = ch.x0; c < ch.x0 + w; c++) {
            const b = styleOf(ch, c), L = LOOK[b], x = X(c);
            let surf = -1;
            for (let r = 0; r < ROWS; r++) {
                const t = tile(c, r), y = r * TILE;
                if (t === N.GROUND) {
                    const top = !N.solidT(tile(c, r - 1)) && tile(c, r - 1) !== N.PLAT;
                    if (top && surf < 0) surf = r;
                    groundTile(f, L, b, c, r, x, y, top, !N.solidT(tile(c - 1, r)), !N.solidT(tile(c + 1, r)), r - surf, snowy);
                } else if (t === N.BLOCK) {
                    // a block standing in a gap is a stepping stone: a rock, a post, a boat, a floe...
                    if (tile(c, ROWS - 1) !== N.GROUND) stoneTile(f, L, b, c, r, x, y, tile(c, r - 1) !== N.BLOCK, snowy);
                    else blockTile(f, L, b, c, r, x, y, !N.solidT(tile(c, r - 1)), snowy);
                } else if (t === N.PLAT) ledgeTile(f, L, b, c, r, x, y, tile(c - 1, r) !== N.PLAT, tile(c + 1, r) !== N.PLAT, snowy);
                else if (t === N.SPRING) springTile(f, b, x, y);
            }
        }
        // Floating ledges look meant: a shelf held up by two balloons, a bow in the middle
        for (let r = 1; r < ROWS; r++) for (let c = ch.x0; c < ch.x0 + w; c++) {
            if (tile(c, r) !== N.PLAT || tile(c - 1, r) === N.PLAT) continue;
            let e = c; while (tile(e + 1, r) === N.PLAT) e++;
            ledgeDecor(f, styleOf(ch, c), X(c), X(e) + TILE, r * TILE, hash(c, r, 41));
        }
        // The biome's ways about
        for (const wp of ch.warps) warpPaint(f, g, bank, ch, wp, X, W);
        // Props: flowers, rocks, signs, the nap cushion
        const r = QA.mulberry32(ch.seed ^ 0x51ed27);
        for (let c = ch.x0 + 1; c < ch.x0 + w - 1; c++) {
            const s = W.surface(c);
            if (s >= ROWS || tile(c, s) !== N.GROUND || N.solidT(tile(c, s - 1))) continue;
            const b = styleOf(ch, c), x = X(c), y = s * TILE;
            if (r() < 0.22) propPaint(g, bank, b, x, y, r, season);
        }
        for (const p of ch.pois) {
            const c = Math.floor(p.x / TILE), b = styleOf(ch, c), x = p.x - ch.x0 * TILE, y = p.y;
            poiPaint(g, f, bank, b, p.k, x, y, season);
        }
        if (ch.nap) {
            const b = ch.biome, x = ch.nap.x - ch.x0 * TILE, y = ch.nap.y;
            const img = bank.spr(b === 'islands' || b === 'desert' || b === 'meadow' ? 'mat' : 'cushion');
            stampImg(g, img, x - img.width / 2, y - img.height + 1);
        }
        return bank.fix(cv);
    }
    function groundTile(f, L, b, c, r, x, y, top, openL, openR, depth, snowy) {
        const n = hash(c, r, 1);
        const kind = L.ground;
        if (kind === 'fence') {
            // Fence panels: planks, a rail along the top
            f(L.dirt, x, y, 8, 8);
            for (let i = 0; i < 8; i += 4) { f(L.dirt3, x + i, y, 3, 8); f(L.dirt2, x + i + 3, y, 1, 8); }
            if ((r + (c % 2)) % 3 === 0) f(L.dirt2, x + 1 + (n % 5), y + 3, 1, 1);
            if (top) { f(L.top, x, y, 8, 3); f(L.hi, x, y, 8, 1); f(L.top2, x, y + 3, 8, 1); if (snowy) f('#fcfcfc', x, y - 1, 8, 2); }
            if (depth === 3) { f(L.top2, x, y + 2, 8, 2); f(L.top, x, y + 2, 8, 1); }
            if (openL) f(L.edge, x, y, 1, 8);
            if (openR) f(L.edge, x + 7, y, 1, 8);
            return;
        }
        if (kind === 'roof') {
            // Slates in staggered rows, a ridge along the top
            f(L.dirt, x, y, 8, 8);
            // scalloped slates: rounded bottoms, a light top edge, staggered rows
            for (let row = 0; row < 2; row++) for (let i = -4; i < 8; i += 4) {
                const sx = x + i + ((r * 2 + row) % 2) * 2, sy = y + row * 4;
                f(L.dirt3, sx, sy, 4, 3); f(L.hi, sx, sy, 3, 1); f(L.dirt2, sx, sy + 3, 4, 1); f(L.edge, sx + 3, sy, 1, 3);
            }
            if (top) { f(L.top, x, y, 8, 3); f(L.hi, x, y, 8, 1); f(L.edge, x, y + 3, 8, 1); if (snowy) f('#fcfcfc', x, y - 1, 8, 2); }
            if (openL) f(L.edge, x, y, 1, 8);
            if (openR) f(L.edge, x + 7, y, 1, 8);
            return;
        }
        // Earth with speckles, stones and roots, darker deeper down
        f(depth > 3 ? mix(L.dirt, L.dirt2, Math.min(0.6, (depth - 3) * 0.15)) : L.dirt, x, y, 8, 8);
        if (n % 9 === 3 && depth > 0) { f(L.dirt2, x + 1 + n % 4, y + 3, 4, 3); f(L.dirt3, x + 1 + n % 4, y + 3, 3, 1); f(L.edge, x + 1 + n % 4, y + 6, 4, 1); }
        if (kind === 'grass' && depth >= 1 && depth <= 2 && n % 4 === 1) { let rx = x + n % 6; for (let k = 0; k < 6; k++) { f(L.edge, rx, y + k, 1, 1); rx += (hash(c, k) % 3) - 1; } }
        if (n % 4 === 0) f(L.dirt2, x + (n >> 3) % 6, y + (n >> 6) % 6, 2, 1);
        if (n % 5 === 1) f(L.dirt3, x + (n >> 4) % 6, y + (n >> 7) % 6, 1, 1);
        if (n % 7 === 2) { f(L.dirt2, x + (n >> 5) % 5, y + 2 + (n >> 8) % 4, 3, 2); f(L.dirt3, x + (n >> 5) % 5, y + 2 + (n >> 8) % 4, 1, 1); }
        if (kind === 'cobble' && depth <= 1) {
            for (let i = 0; i < 8; i += 4) { f(L.top2, x + i + (r % 2) * 2, y + (top ? 3 : 0), 3, 3); f(L.top, x + i + (r % 2) * 2, y + (top ? 3 : 0), 2, 2); }
        }
        if (top) {
            if (kind === 'grass') {
                f(L.top2, x, y, 8, 4); f(L.top, x, y, 8, 3); f(L.hi, x, y, 8, 1);
                // blades dipping into the earth, and sticking up out of the grass
                for (let i = 0; i < 8; i++) if (hash(c, i, 2) % 3 === 0) f(L.top2, x + i, y + 4, 1, 1 + hash(i, c) % 2);
                for (let i = 0; i < 8; i++) { const k = hash(c, i, 9) % 7; if (k === 0) f(L.top, x + i, y - 2, 1, 2); else if (k === 1) f(L.hi, x + i, y - 1, 1, 1); }
                if (n % 11 === 0) { f(['#fcfcfc', '#fcd800', '#e83030'][n % 3], x + 3, y - 2, 1, 1); f(L.top2, x + 3, y - 1, 1, 1); }
                if (n % 13 === 5) { f('#a8a098', x + 5, y + 5, 2, 1); f('#d8d0c8', x + 5, y + 5, 1, 1); }
            } else if (kind === 'sand' || kind === 'beach') {
                f(L.top, x, y, 8, 3); f(L.hi, x, y, 8, 1);
                if (n % 3 === 0) f(L.top2, x + n % 6, y + 2, 2, 1);
                // ripples in the sand
                f(L.top2, x + (c % 2) * 3, y + 1, 3, 1);
                if (n % 5 === 0) f(L.hi, x + n % 6, y - 1, 2, 1);
                if (kind === 'beach' && n % 4 === 0) { f('#58b838', x + n % 6, y - 2, 1, 2); f('#58b838', x + n % 6 + 1, y - 1, 1, 1); }
            } else if (kind === 'snow') {
                f(L.top2, x, y, 8, 4); f(L.top, x, y, 8, 3); f('#ffffff', x, y, 8, 1);
                for (let i = 0; i < 8; i++) if (hash(c, i, 4) % 3 === 0) f(L.top2, x + i, y + 4, 1, 1);
                // drifts: soft mounds along the top
                const dh = Math.round(1.5 + Math.sin(c * 0.9) * 1.5);
                if (dh > 0) { f('#fcfcfc', x, y - dh, 8, dh); f('#e8f0fc', x, y - dh, 8, 1); }
            } else if (kind === 'frosting') {
                f(L.top, x, y, 8, 3); f(L.top2, x, y + 3, 8, 1);
                // drips
                for (let i = 0; i < 8; i++) if (hash(c, i, 5) % 4 === 0) f(L.top, x + i, y + 3, 1, 2 + hash(i, c, 2) % 3);
                if (n % 3 === 0) f(['#e83030', '#58d838', '#fcd800', '#3c78d8'][n % 4], x + n % 7, y + 1, 1, 1);
            } else if (kind === 'cobble') {
                f(L.top2, x, y, 8, 3); f(L.top, x, y, 8, 2); f(L.hi, x, y, 8, 1);
                f(L.edge, x + (r * 3 + c * 5) % 8, y, 1, 3);
            }
            if (snowy && kind !== 'snow' && kind !== 'frosting') { f('#fcfcfc', x, y - 1, 8, 3); f('#d0e0f0', x, y + 2, 8, 1); if (n % 2) f('#fcfcfc', x + n % 6, y - 2, 3, 1); if (n % 3 === 0) f('#fcfcfc', x + n % 5, y + 2, 2, 1); }
        } else if (depth === 1 && kind === 'grass') {
            for (let i = 0; i < 8; i++) if (hash(c, i, 2) % 5 === 0) f(L.top2, x + i, y, 1, 1);
        }
        if (openL) { f(L.edge, x, y, 1, 8); if (top) f(L.top2, x, y, 1, 4); }
        if (openR) { f(L.edge, x + 7, y, 1, 8); if (top) f(L.top2, x + 7, y, 1, 4); }
    }
    function blockTile(f, L, b, c, r, x, y, top, snowy) {
        const [lt, md, dk] = L.block;
        if (b === 'winter') { f(md, x, y, 8, 8); f(lt, x + 1, y + 1, 6, 6); f('#fcfcfc', x + 1, y + 1, 2, 1); f('#fcfcfc', x + 1, y + 1, 1, 2); f(dk, x, y + 7, 8, 1); f(dk, x + 7, y, 1, 8); }
        else if (b === 'candy') { f(md, x, y, 8, 8); f(lt, x, y, 7, 7); f('#fcfcfc', x + 1, y + 1, 2, 2); f(dk, x, y + 7, 8, 1); f(dk, x + 7, y, 1, 8); if (top) { f('#fcfcfc', x, y, 8, 2); f('#fcfcfc', x + 2, y + 2, 1, 2); f('#fcfcfc', x + 5, y + 2, 1, 1); } }
        else if (b === 'garden') {
            // A dry-stone garden wall: field stones of every size, moss on top
            f('#5c5040', x, y, 8, 8);
            const n = hash(c, r, 21);
            const stones = [[0, 0, 4 + n % 2, 3], [5 + n % 2, 0, 3 - n % 2, 4], [0, 4, 3, 4], [4, 4 + (n >> 3) % 2, 4, 4 - (n >> 3) % 2]];
            stones.forEach(([sx, sy, sw, sh], i) => {
                const col = ['#b8a888', '#a8987c', '#c4b494', '#9c8c70'][(n >> (i * 2)) % 4];
                f(col, x + sx, y + sy, sw, sh - 1);
                f('#d8ccb0', x + sx, y + sy, Math.max(1, sw - 2), 1);
            });
            if (top) { f('#58a838', x, y, 8, 1); if (hash(c, r) % 2) f('#78d858', x + 2, y - 1, 3, 1); }
        } else if (b === 'fences' || b === 'market') {
            // A wooden box: two posts and slats with gaps between
            f(dk, x, y, 8, 8);
            f(md, x, y, 2, 8); f(md, x + 6, y, 2, 8);
            for (let i = 0; i < 3; i++) { f(lt, x + 2, y + 1 + i * 2.5, 4, 2); }
            f(lt, x, y, 1, 8); f(lt, x + 6, y, 1, 8);
            if (b === 'market' && top) { for (let i = 0; i < 3; i++) f(['#e83030', '#f88818', '#58d838', '#fcd800'][(c + i) % 4], x + 1 + i * 2, y - 2, 2, 2); }
        } else if (b === 'desert') {
            // Sandstone: one big weathered block a tile
            f(dk, x, y, 8, 8); f(md, x, y, 7, 7); f(lt, x, y, 7, 2); f(lt, x, y, 2, 7);
            if (hash(c, r, 9) % 3 === 0) f(dk, x + 3 + hash(c, r) % 3, y + 3, 2, 1);
        } else if (b === 'rooftops') {
            // Chimney stone
            f(dk, x, y, 8, 8); f(md, x, y, 7, 3); f(md, x + ((r % 2) ? 0 : 4), y + 4, 4, 3); f(lt, x + ((r % 2) ? 4 : 0), y + 4, 3, 3); f(lt, x, y, 3, 1);
            if (top) { f('#5c5c64', x - 1, y, 10, 2); f('#8c8c94', x - 1, y, 10, 1); }
        } else {
            // Stone: a rounded block with a light corner
            f(dk, x, y, 8, 8); f(md, x, y, 7, 7); f(lt, x + 1, y + 1, 4, 2); f(lt, x + 1, y + 1, 2, 4);
            if (b === 'woods' && hash(c, r) % 2) f('#38a838', x, y, 8, 2);
            if (b === 'spooky' && top) { f('#9c9cac', x + 1, y - 2, 6, 2); f('#9c9cac', x + 2, y - 3, 4, 1); f('#3c3c4c', x + 3, y - 2, 2, 1); f('#3c3c4c', x + 2, y + 1, 4, 1); f('#3c3c4c', x + 3, y, 2, 4); }
        }
        if (top && snowy && b !== 'winter') f('#fcfcfc', x, y - 1, 8, 2);
    }
    function ledgeTile(f, L, b, c, r, x, y, endL, endR, snowy) {
        const [tp, un, dk] = L.ledge;
        if (b === 'market') {
            // A striped awning, bouncy-looking (but just a ledge)
            for (let i = 0; i < 8; i++) f((c * 8 + i) % 8 < 4 ? '#38a058' : '#fcfcfc', x + i, y, 1, 4);
            f('#1c6030', x, y + 4, 8, 1);
            for (let i = 0; i < 8; i += 4) f('#38a058', x + i, y + 4, 2, 1);
        } else if (b === 'garden' || b === 'park' || b === 'fences' || b === 'islands') {
            f(tp, x, y, 8, 3); f(un, x, y + 3, 8, 1); f(dk, x + (endL ? 1 : 3), y + 4, 1, 3); if (endR) f(dk, x + 6, y + 4, 1, 3);
            f(dk, x + 3, y, 1, 3);
        } else if (b === 'woods' || b === 'spooky' || b === 'meadow') {
            // A branch or a log
            f(un, x, y, 8, 4); f(tp, x, y, 8, 2); f(dk, x, y + 4, 8, 1); f(dk, x + (c * 3) % 7, y + 1, 1, 1);
            if (b === 'woods' && endR) { f('#38a838', x + 5, y - 2, 4, 3); f('#78d858', x + 6, y - 2, 2, 1); }
        } else if (b === 'winter') {
            f(tp, x, y, 8, 3); f(un, x, y + 3, 8, 1);
            for (let i = 0; i < 8; i += 3) f('#a8d8f0', x + i, y + 4, 1, 2 + (c + i) % 3);
        } else if (b === 'candy') {
            // A wafer
            f(tp, x, y, 8, 4); f(un, x, y + 4, 8, 1); for (let i = 1; i < 8; i += 3) f(un, x + i, y, 1, 4); f(un, x, y + 1, 8, 1);
        } else {
            f(tp, x, y, 8, 2); f(un, x, y + 2, 8, 2); f(dk, x, y + 4, 8, 1);
        }
        if (endL) f(dk, x, y, 1, 4);
        if (endR) f(dk, x + 7, y, 1, 4);
        if (snowy && b !== 'winter') f('#fcfcfc', x, y - 1, 8, 1);
    }
    function springTile(f, b, x, y) {
        // A coiled spring with a red pad (a mattress spring, a gumdrop in the candy lands)
        if (b === 'candy') { f('#58d838', x, y + 2, 8, 6); f('#a8f088', x + 1, y + 2, 4, 2); f('#fcfcfc', x + 2, y + 3, 1, 1); return; }
        if (b === 'market') { for (let i = 0; i < 8; i++) f(i % 4 < 2 ? '#e83030' : '#fcfcfc', x + i, y + 1, 1, 3); f('#a81818', x, y + 4, 8, 1); f('#7c5c48', x + 1, y + 5, 1, 3); f('#7c5c48', x + 6, y + 5, 1, 3); return; }
        f('#e83030', x, y, 8, 2); f('#a81818', x, y + 2, 8, 1);
        for (let i = 3; i < 8; i += 2) { f('#c8c8d8', x + 1, y + i, 6, 1); f('#787888', x + 1 + ((i >> 1) % 2) * 5, y + i, 1, 1); }
    }
    // Stepping stones, by biome, standing in the water of a gap
    function stoneTile(f, L, b, c, r, x, y, top, snowy) {
        const n = hash(c, r, 51);
        if (b === 'islands') {
            // a little boat: a hull, a stripe, a mast on the top tile
            f('#a85c28', x, y + (top ? 3 : 0), 8, top ? 5 : 4); f('#fcfcfc', x, y + (top ? 5 : 1), 8, 1); f('#6c3414', x, y + (top ? 7 : 3), 8, 1);
            if (top) { f('#7c5c48', x + 3, y - 6, 1, 9); f('#fcfcfc', x + 4, y - 6, 3, 4); f('#e83030', x + 4, y - 6, 3, 1); }
            return;
        }
        if (b === 'desert') { f('#c88448', x, y, 8, 8); f('#f0b878', x, y, 7, 7); f('#fcd8a8', x, y, 7, 1); if (top) { f('#f8c890', x - 1, y, 10, 2); f('#fcd8a8', x - 1, y, 10, 1); } if (n % 3 === 0) f('#c88448', x + 2, y + 4, 3, 1); return; }
        if (b === 'winter') { f('#c8f0fc', x, y, 8, 8); f('#fcfcfc', x, y, 8, 2); f('#88c8e8', x + 7, y, 1, 8); f('#a8e0f8', x + 1, y + 3, 3, 1); return; }
        if (b === 'candy') { blob(f, x + 4, y + 4, 4, 4, ['#58d838', '#fcd800', '#3c78d8', '#f88818'][c % 4]); if (top) f('#fcfcfc', x + 2, y + 1, 2, 1); return; }
        if (b === 'spooky') { f('#8c8c9c', x, y + (top ? 1 : 0), 8, 8); if (top) { f('#8c8c9c', x + 1, y, 6, 1); f('#5c5c6c', x + 3, y + 3, 2, 1); f('#5c5c6c', x + 3, y + 2, 1, 3); } f('#5c5c6c', x + 7, y, 1, 8); return; }
        if (b === 'fences' || b === 'market' || b === 'nighttown' || b === 'rooftops') { f('#8c5c30', x + 1, y, 6, 8); f('#a87040', x + 1, y, 2, 8); if (top) { f('#c89058', x, y, 8, 2); f('#6c4418', x, y + 2, 8, 1); } return; }
        if (b === 'woods') { f('#7c5430', x, y, 8, 8); f('#5c3c20', x + 6, y, 2, 8); if (top) { f('#c8a070', x, y, 8, 2); f('#a87c50', x + 2, y, 4, 1); f('#38a838', x + 5, y - 1, 3, 1); } return; }
        // a rounded rock with moss on top
        f('#686878', x, y, 8, 8); f('#9c9cac', x, y, 7, 7); f('#c8c8d4', x + 1, y + (top ? 2 : 0), 3, 2);
        if (top) { f('#9c9cac', x + 1, y, 6, 1); f('#58a838', x + 1, y, 5, 1); if (n % 2) f('#78d858', x + 2, y - 1, 2, 1); }
        if (snowy && top) f('#fcfcfc', x, y - 1, 8, 2);
    }
    // What a floating ledge wears, by biome
    function ledgeDecor(f, b, x0, x1, y, n) {
        const mid = Math.round((x0 + x1) / 2);
        if (['garden', 'park', 'fences', 'meadow', 'islands', 'desert', 'candy'].includes(b)) {
            // two balloons hold it up, and a bow in the middle
            const cols = ['#e83030', '#fcd800', '#3c78d8', '#58d838', '#f88818'];
            for (const [bx, k] of [[x0 + 1, 0], [x1 - 2, 1]]) {
                f('#5c5c6c', bx, y - 9, 1, 9);
                const c = cols[(n + k * 2) % cols.length];
                f(c, bx - 2, y - 15, 5, 5); f(c, bx - 1, y - 16, 3, 1); f(c, bx - 1, y - 10, 3, 1); f('#fcfcfc', bx - 1, y - 14, 1, 2); f(c, bx, y - 9, 1, 1);
            }
            f('#e83030', mid - 3, y - 2, 2, 2); f('#e83030', mid + 1, y - 2, 2, 2); f('#a81818', mid - 1, y - 1, 2, 2);
        } else if (b === 'spooky' || b === 'nighttown') {
            // a little lantern hanging under it
            f('#2c2838', mid, y + 4, 1, 3); f('#2c2838', mid - 2, y + 7, 5, 5); f('#fce890', mid - 1, y + 8, 3, 3);
        } else if (b === 'winter') {
            f('#fcfcfc', x0, y - 2, x1 - x0, 2); f('#fcfcfc', x0 + 2, y - 3, Math.max(1, x1 - x0 - 4), 1);
        }
    }
    // The foreground strip: tall grass, flowers, posts, reeds... sliding by in
    // front of everything, at the foot of the picture (LW wide, 48 tall)
    function paintForeground(bank, biome, season) {
        const cv = canvas(LW, 48), g = cv.getContext('2d'), f = painter(g, LW);
        const r = QA.mulberry32(biome.length * 131 + 7);
        const grass = (x, h, c1, c2) => { for (let i = 0; i < 7; i++) { const bx = x + i * 2 - 6, bh = h * (0.5 + ((i * 37) % 10) / 20); let px = bx; for (let k = 0; k < bh; k++) { f(i % 2 ? c1 : c2, px, 47 - k, 1, 1); if (k % 5 === 4) px += (i % 3) - 1; } } };
        const flower = (x, h, c) => { f('#287818', x, 48 - h, 1, h); f(c, x - 1, 47 - h, 3, 3); f('#fcd800', x, 48 - h, 1, 1); };
        const L = LOOK[biome];
        for (let i = 0; i < 5; i++) {
            const x = Math.round((i + 0.3 + r() * 0.4) * LW / 5);
            switch (biome) {
                case 'garden': case 'park': case 'meadow':
                    grass(x, 18 + r() * 14, '#289818', '#58c838');
                    if (r() < 0.7) flower(x + 6, 14 + r() * 12, season === 'halloween' ? '#f88818' : ['#e83030', '#fcfcfc', '#fcd800', '#78a8fc'][i % 4]);
                    if (biome === 'park' && i === 2) for (let k = 0; k < 4; k++) { f('#5c4c28', x + 14 + k * 3, 20, 1, 28); f('#7c4c20', x + 13 + k * 3, 16, 3, 5); }
                    break;
                case 'fences': case 'rooftops': case 'nighttown': case 'market':
                    if (i % 2 === 0) { f(L.top2, x, 14, 6, 34); f(L.hi, x, 14, 2, 34); f(L.edge, x + 5, 14, 1, 34); f(L.top, x - 1, 12, 8, 3); }
                    else grass(x, 12 + r() * 8, '#38883c', '#58a848');
                    break;
                case 'woods': for (let k = 0; k < 9; k++) f(k % 2 ? '#2c8c38' : '#186c28', x - k, 30 + k * 2, k * 2 + 1, 2); grass(x + 10, 20, '#186c28', '#2c8c38'); break;
                case 'desert': if (i % 2) { f('#58b838', x, 22, 4, 26); f('#287818', x + 3, 22, 1, 26); f('#58b838', x - 4, 30, 4, 2); f('#58b838', x - 4, 26, 2, 4); } else grass(x, 10, '#c8a058', '#a87c38'); break;
                case 'islands': grass(x, 20 + r() * 10, '#78a838', '#a8c858'); break;
                case 'winter': blob(f, x, 44, 9, 6, '#fcfcfc'); blob(f, x - 3, 41, 4, 3, '#ffffff'); f('#287848', x + 4, 36, 2, 3); break;
                case 'candy': { const c = ['#e83030', '#fcfcfc']; for (let k = 0; k < 30; k++) f(c[Math.floor(k / 3) % 2], x, 18 + k, 3, 1); for (let k = 0; k < 6; k++) f(c[k % 2], x + k, 18 - Math.sin(k / 5 * Math.PI) * 5, 3, 2); break; }
                case 'spooky': grass(x, 16, '#2c4c3c', '#3c5c4c'); if (i % 2) { f('#1c1828', x + 8, 10, 2, 38); f('#1c1828', x + 3, 18, 12, 2); } break;
            }
        }
        return bank.fix(cv);
    }
    function warpPaint(f, g, bank, ch, wp, X, W) {
        const x = X(wp.c), y = wp.r * TILE;
        if (wp.k === 'mousehole' && wp.x0 !== undefined) {
            // An arched little hole at the foot of the wall, two eyes watching
            const hx = X(wp.x0);
            f('#140c1c', hx, y - 7, 5, 7); f('#140c1c', hx + 1, y - 8, 3, 1);
            f('#fcfcfc', hx + 1, y - 5, 1, 1); f('#fcfcfc', hx + 3, y - 5, 1, 1);
            const ex = X(wp.to.c) - 5;
            f('#140c1c', ex, y - 7, 5, 7); f('#140c1c', ex + 1, y - 8, 3, 1);
            f('#a87040', hx - 3, y - 1, 7, 1); f('#a87040', ex - 1, y - 1, 7, 1);
        } else if (wp.k === 'log' && wp.x0 !== undefined) {
            // The hollow log's open ends
            const hx = X(wp.x0), ex = X(wp.x0 + wp.w) - 1;
            for (const lx of [hx, ex - 6]) { f('#c89058', lx, y - 3 * TILE + 2, 7, 3 * TILE - 2); f('#7c4c20', lx + 1, y - 3 * TILE + 4, 5, 3 * TILE - 5); f('#140c1c', lx + 2, y - 3 * TILE + 6, 3, 3 * TILE - 7); }
            for (let i = hx + 7; i < ex - 6; i += 3) f('#5c3418', i, y - 3 * TILE + 1, 1, 3 * TILE - 2);
        } else if (wp.k === 'hose') {
            // A coiled green hose and its nozzle, pointing over the pond
            const img = bank.get('hosecoil', () => { const c2 = canvas(14, 9), g2 = c2.getContext('2d'), p = painter(g2); blob(p, 6, 5, 6, 3, '#287818'); blob(p, 6, 5, 4, 2, '#58c838'); blob(p, 6, 5, 2, 1, '#287818'); p('#58c838', 10, 2, 4, 2); p('#a8a8b8', 12, 1, 2, 3); return bank.fix(c2); });
            stampImg(g, img, x - 9, y - 9);
            // the landing: a puddle and a faint line of drops where it lands
            const lx = X(wp.to.c);
            f('#a8e4fc', lx - 4, y - 1, 9, 1);
        } else if (wp.k === 'balloon') {
            // A hot-air balloon tethered by a peg; the far peg
            const img = bank.get('balloonbig', () => balloonBig(bank));
            stampImg(g, img, x - img.width / 2, y - img.height);
            const lx = X(wp.to.c);
            f('#a87040', lx - 1, y - 6, 2, 6); f('#e83030', lx + 1, y - 6, 4, 3);
        } else if (wp.k === 'chute') {
            // A laundry chute hatch on the roof, and its open end below
            f('#5c5c6c', x - 4, y - 3, 9, 3); f('#8c8c9c', x - 4, y - 3, 9, 1); f('#2c2838', x - 2, y - 2, 5, 1);
            const lx = X(wp.to.c), ly = wp.to.r * TILE;
            f('#7c7c8c', lx + 3, ly - 10, 6, 10); f('#a8a8b8', lx + 3, ly - 10, 6, 2); f('#2c2838', lx + 4, ly - 7, 4, 6);
        }
    }
    function balloonBig(bank) {
        const cv = canvas(22, 34), g = cv.getContext('2d'), f = painter(g);
        const stripes = ['#e83030', '#fcd800', '#3c78d8', '#fcd800'];
        for (let y = 0; y < 20; y++) {
            const w = Math.round(10 * Math.sin(Math.min(1, (y + 2) / 14) * Math.PI * 0.5 + (y > 12 ? (y - 12) * 0.12 : 0)) * (y > 12 ? 1 - (y - 12) / 14 : 1));
            for (let x = -w; x < w; x++) f(stripes[Math.floor((x + 12) / 3) % 4], 11 + x, y, 1, 1);
        }
        f('#fcfcfc', 6, 4, 2, 3);
        f('#7c5c48', 7, 20, 1, 7); f('#7c5c48', 14, 20, 1, 7);
        f('#a87040', 6, 27, 10, 6); f('#c89058', 6, 27, 10, 2); f('#7c4c20', 6, 32, 10, 1);
        return bank.fix(QA.flipCanvas(QA.flipCanvas(cv)));
    }
    // Little things on the ground, by biome and season
    function propPaint(g, bank, b, x, y, r, season) {
        const pick = list => list[Math.floor(r() * list.length)];
        let name = null;
        const flowers = season === 'spring' ? ['tulip', 'flower_w', 'flower_y', 'tulip'] : season === 'summer' ? ['flower_r', 'flower_y', 'flower_b', 'flower_w', 'sunflower'] : ['flower_y', 'tuft', 'flower_w'];
        switch (b) {
            case 'garden': name = pick([...flowers, 'tuft', season === 'halloween' ? 'pumpkin' : 'tuft']); break;
            case 'park': name = pick([...flowers, 'tuft', 'tuft', season === 'halloween' ? 'pumpkin' : 'bush']); break;
            case 'meadow': name = pick([...flowers, 'tuft', 'rock', 'bush']); break;
            case 'woods': name = pick(['tuft', 'mushroom', 'tuft', 'bush']); break;
            case 'desert': name = pick(['rock', 'rock']); break;
            case 'islands': name = pick(['shell', 'shell', 'rock']); break;
            case 'winter': name = r() < 0.1 ? 'snowman_s' : null; break;
            case 'candy': name = pick(['cane', 'lolly']); break;
            case 'spooky': name = pick(['gravestone', 'pumpkin', 'tuft', 'jack']); break;
            case 'market': name = r() < 0.3 ? 'mailbox' : null; break;
            case 'fences': case 'rooftops': case 'nighttown': name = null; break;
        }
        if (season === 'halloween' && N.BIOMES[b].group === 'home' && r() < 0.3) name = r() < 0.5 ? 'jack' : 'pumpkin';
        if (!name) return;
        const img = bank.spr(name);
        stampImg(g, img, x + 4 - img.width / 2 + Math.round(r() * 2 - 1), y - img.height + 1);
    }
    // What the autoplay stops for, drawn where it is
    function poiPaint(g, f, bank, b, k, x, y, season) {
        const s = name => { const img = bank.spr(name); stampImg(g, img, x - img.width / 2, y - img.height + 1); };
        switch (k) {
            case 'flower': s(season === 'spring' ? 'tulip' : b === 'meadow' ? 'flower_w' : 'sunflower'); break;
            case 'mushroom': s('mushroom'); break;
            case 'shell': s('shell'); break;
            case 'pumpkin': s('jack'); break;
            case 'grave': s('gravestone'); break;
            case 'lolly': s('lolly'); break;
            case 'pine': case 'snowdrift': s('snowman_s'); break;
            case 'bench': s('bench'); break;
            case 'lamp': s('lamp'); break;
        }
    }

    return { LW, LOOK, S, Bank, skyStrip, cloudSprite, soilTile, paintForeground, paintLayers, paintChunk, styleOf, blob, balloonBig, canvas };
})();
