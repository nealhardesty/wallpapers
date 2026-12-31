// Settings schema for Starship Patrol (SPEC §4.4, §10.60).
WP.schema('starship-patrol', [
    { group: '🚀 Mission & Encounters' },
    { key: 'scene', label: 'Encounter', type: 'select', options: [
        ['cycle', '🌌 Full voyage (cycle all 6 encounters)'],
        ['planet', '🪐 Strange New World'],
        ['buoy', '🔶 The Warning Buoy'],
        ['outpost', '🛰️ Frontier Starbase'],
        ['nebula', '✨ Nebula Anomaly'],
        ['standoff', '⚔️ Border Standoff'],
        ['away', '📡 Transporter Orbit'],
    ] },
    { key: 'sceneDuration', label: 'Time per encounter', type: 'range', min: 12, max: 45, step: 3, unit: 's' },
    { key: 'warpSpeed', label: 'Cruising speed', type: 'range', min: 0.5, max: 2.0, step: 0.1, unit: '×', digits: 1 },

    { group: '🖥️ Viewscreen & Retro Look' },
    { key: 'viewscreen', label: 'Viewscreen chrome', type: 'select', options: [
        ['minimal', '🔹 Minimal stardate readout'],
        ['bridge', '🖥️ Classic bridge viewscreen bezel'],
        ['full', '🌌 Borderless deep space'],
    ] },
    { key: 'style', label: 'Display style', type: 'select', options: [
        ['vivid', '🎨 1992 Mac Vivid Color'],
        ['crt', '📺 Warm CRT Scanlines'],
        ['amber', '🟠 Amber Tactical Monitor'],
    ] },
    { key: 'touch', label: 'Tap to sweep ship sensor scan beam', type: 'toggle', advanced: true },
]);
