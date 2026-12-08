// Default settings for Nine Lives Run (SPEC §10.50). Saved settings store
// only what differs from these (SPEC §4.1).
WP.defaults('nine-lives-run', {
    configVersion: 1,

    // Who strolls
    hero: 'cats',          // cats | everyone | any of Pixel Quest's heroes
    heroVariant: 0,        // the look, for one chosen hero
    hat: 'none',           // any of Pixel Quest's hats
    companions: true,      // a friend joins the trail now and then (rarely; five at most)

    // The journey
    pace: 'stroll',        // stroll | trot | dash (the autoplay's; anyone steering goes at full speed)
    route: 'journey',      // journey (garden to the fantasy lands and round) | one biome
    sky: 'clock',          // clock (day and night by the real hour) | day | night
    seasonal: true,        // lights in December, pumpkins in October, blossom in spring
    weather: true,
    critters: true,        // birds, butterflies, ducks, fish, the mail carrier

    // Challenge
    difficulty: 'normal',  // peaceful | easy | normal | hard
    enemyDensity: 1,
    gameSpeed: 1,

    // Look
    palette: 'none',
    zoom: 'cozy',          // chunky (Pixel Quest's big pixels) | cozy (big pixels) | classic | roomy
    hud: 'subtle',         // off | subtle | full
    bubbles: true,

    // Playing along
    keyboard: true,
    touch: true,
    touchControls: false,
    touchScale: 1,
    touchPosition: 'bottom', // bottom | middle | top
    touchSwap: false,
});
