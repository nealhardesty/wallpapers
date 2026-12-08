// Default settings for First Light. Saved settings store only what differs
// from these (SPEC §4.1).
WP.defaults('first-light', {
    configVersion: 1,
    look: 'painted',        // 'painted' (the night side, lit by the moon and the city lights), 'enamel' (lapis and gold leaf)
    tilt: 'auto',           // where the camera looks from: 'auto' (where the people are under the midnight), 'north' (22°N), 'level' (4°N), 'south' (26°S)
    view: 'globe',          // 'globe' (the whole Earth), 'close' (a curved horizon from low orbit, following the midnight)
    size: 1,                // the globe's size (close up: the zoom)
    sparkle: 1,             // champagne sparks and glints: 0 (none) to 2
    countdown: true,        // the last ten seconds before each zone, and "Happy New Year" as it strikes
    labels: true,           // the names of the next zone's cities, and of the one that has just struck
    hud: true,              // the corner: the next zone, the zones and the people in the new year
    demo: false,            // play the New Year sped up, whatever the date
    demoSpeed: 'steady',    // 'brisk' (an hour every 6 s), 'steady' (15 s), 'slow' (40 s)
    touch: true,            // tap a city for its time and its New Year; drag to turn the globe
});
