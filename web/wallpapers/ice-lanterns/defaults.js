// Default settings for Ice Lanterns on the Lake. Saved settings store only
// what differs from these (SPEC §4.1).
WP.defaults('ice-lanterns', {
    configVersion: 1,
    // The lanterns
    lanterns: 48,           // on the ice and the bank: a trail of them, a ring round the rink, clusters
    kinds: 'mixed',         // mixed, blocks, domes, towers, buckets
    lamplighter: true,      // at dusk someone walks out with a taper and lights them one by one
    burn: 'late',           // late (they burn down toward midnight; New Year's Eve, after two), dawn (all night)
    brightness: 1,          // × the flames' glow
    // The skaters
    skaters: 10,            // at High, of an evening: fewer by day and late at night
    couples: true,          // some skate hand in hand
    sled: true,             // someone pulls a child on a sled now and then
    scratches: true,        // their blades leave lines in the ice that build up and slowly fade
    // Midnight
    midnight: 'year',       // year (the lake relights from the shore, then the year in candles), wave (just the relighting), off
    midnightWhen: 'newyear', // newyear (New Year's Eve only), nightly (every midnight), demo (every few minutes)
    demoMinutes: 3,         // minutes between midnights, for the demo
    // Sky and weather
    sky: 'live',            // live (the real hour), dusk (the lighting, from now), evening, night, day
    moon: true,
    moonPhase: 'live',      // live, full, gibbous, half, crescent
    moonSize: 1,
    stars: true,
    clouds: 1,
    snowfall: 0.35,
    wind: 0.3,
    smoke: true,
    cabin: true,            // the log cabin on the point
    // Advanced
    horizon: 0.42,          // where the far shore is, as a share of the height
    brush: 1,               // × the width of every stroke
    touch: true,            // taps light lanterns and send skaters out (off: touch is ignored)
});
