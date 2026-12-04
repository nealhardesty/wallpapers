// Default settings for Im-paw-sible Tower (SPEC §10.49). Saved settings
// store only what differs from these (SPEC §4.1).
WP.defaults('impawsible-tower', {
    configVersion: 1,

    // Who climbs
    hero: 'cats',          // cats | everyone | any of Pixel Quest's heroes
    heroVariant: 0,        // the look, for one chosen hero
    hat: 'none',           // any of Pixel Quest's hats

    // Who took the treats, and where
    villain: 'rotate',     // rotate (a new one each game) | trashpanda | vacuumort | ...
    room: 'tour',          // tour (up through the house) | one room
    levels: 'mixed',       // mixed | handcrafted | generated
    xmasTree: true,        // December opens on the Christmas tree
    seasonal: true,        // pumpkins in October, lights in December...

    // Challenge
    difficulty: 'normal',  // peaceful | easy | normal | hard | impawsible
    hazardDensity: 1,      // 0 (the villain only taunts) to 2
    lives: 9,              // 3 | 5 | 9 (Im-paw-sible allows three at most)
    gameSpeed: 1,
    distractions: true,    // yarn and string: very tempting
    friends: 'sometimes',  // often | sometimes (about one a stage) | rarely

    // Look
    palette: 'none',
    hud: 'subtle',         // off | subtle | full
    bubbles: true,

    // Playing along
    keyboard: true,
    touch: true,

    // On-screen touch controller (Pixel Quest's): off until someone asks for it
    touchControls: false,
    touchScale: 1.0,
    touchPosition: 'bottom',   // bottom | middle | top
    touchSwap: false,          // D-pad on the right instead
});
