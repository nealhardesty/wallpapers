// Default settings for Flip Clock. Saved settings store only what differs
// from these (SPEC §4.1).
WP.defaults('flip-clock', {
    configVersion: 1,
    // The clock
    face: 'flip',              // flip, solari, segment, vfd, lcd, nixie, dots, crt
    theme: 'auto',             // auto (the face's own), classic, noir, paper, amber, green, red, ice, cyan, nixie, lcd, solari, mustard, custom
    ink: '#ececec',            // custom theme only
    card: '#1b1b1d',
    background: '#000000',
    hour12: 'auto',            // auto (the language), 12, 24
    ampm: true,
    leadingZero: false,
    seconds: false,
    secondsStyle: 'small',     // small, card, bar
    timeStyle: 'digits',       // digits, words, fuzzy, roman
    colon: 'auto',             // auto (none on cards, blinking on glyphs), steady, blink, breathe, off
    // Layout
    orientation: 'auto',       // auto (stacked when portrait), row, stack
    size: 0.8,
    position: 'center',        // center, upper, lower
    // Cards
    cardSplit: 'pair',         // pair (two digits a card), single
    font: 'sans',              // sans, condensed, rounded, serif, mono, typewriter, pixel, segment
    weight: 700,
    cardRadius: 0.06,
    hinge: true,
    cardShadow: true,
    flipSpeed: 1,
    bounce: true,
    stagger: true,
    stickyFlap: false,
    clack: 0,                  // the flap's sound, 0 off
    // Date
    datePlace: 'above',        // off, above, below, cards
    dateFormat: 'long',        // long, medium, full, numeric, iso, day
    dateExtras: [],            // moon, week, dayOfYear, countdown
    // Lines of text
    lineFont: 'face',          // face (small flaps, or the face's glyphs), pixel, mono, sans, serif, typewriter
    lineSize: 1,
    lineOpacity: 0.7,
    // Weather (Open-Meteo, a place from 📍)
    weather: false,
    weatherIcons: 'pixel',     // pixel, mono, emoji, text
    weatherUnits: 'auto',
    weatherDetails: ['hilo', 'next', 'notes'],   // hilo, feels, next, wind, humidity, sun, notes, place
    // Headlines
    news: false,
    newsSource: 'wikipedia',   // wikipedia, hn, both
    newsCount: 3,
    newsGrim: true,
    newsLength: 72,
    newsReveal: 'riffle',      // riffle, type, fade, none
    newsMode: 'list',          // list, cycle
    newsSeconds: 20,
    newsMinutes: 60,
    // The dimmer
    dimMode: 'off',            // off, schedule, sun
    dimFrom: 22,
    dimTo: 7,
    dimFade: 20,
    dimLevel: 0.25,
    dimStyle: 'plain',         // plain, red, amber, candle, outline
    brightness: 1,
    wakeSeconds: 10,
    idleMinutes: 0,
    nightHide: [],             // news, weather, date, seconds, neko
    // Burn-in
    shiftPx: 4,
    driftMinutes: 0,
    inkCap: 1,
    wipe: 'off',               // off, hourly, nightly
    // Sound
    noiseOn: false,
    noise: 'brown',
    noiseVolume: 0.4,
    noiseTone: 0,
    noise2: 'off',
    noise2Volume: 0.3,
    sleepMinutes: 0,
    nightVolume: 1,
    chime: 'off',              // off, hour, half, quarter
    chimeSound: 'bell',        // bell, westminster, ship, cuckoo, beep, bowl, meow
    chimeCount: true,
    chimeVolume: 0.5,
    quiet: true,
    quietFrom: 22,
    quietTo: 7,
    // Timers
    timerMinutes: 5,
    timerPresets: [5, 10, 25],
    timerShow: 'cards',        // cards, line
    timerSound: 'beeps',       // beeps, bell, ding, chirp, meow
    timerVolume: 0.7,
    pomodoro: false,
    tapControls: false,
    // Haptics (the Android app)
    haptics: ['hour', 'timer'],   // minute, hour, timer
    hapticCount: false,
    // The cat
    neko: true,
    nekoMinutes: 20,
    nekoCoat: 'classic',
    nekoHat: 'holiday',
    nekoSize: 1,
    nekoAntics: ['dash', 'wash', 'claw', 'perch', 'nap'],
    // Whimsy
    newYear: true,
});
