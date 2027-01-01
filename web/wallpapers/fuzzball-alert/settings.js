// Settings schema for Fuzzball Alert (SPEC §4.4, §10.59).
WP.schema('fuzzball-alert', [
    { group: '🧶 Fuzzballs' },
    { key: 'palette', label: 'Fur palette', type: 'select', options: [
        ['classic', '🐻 Classic warm earth tones'],
        ['pastel', '🍬 Cosmic pastels'],
        ['monochrome', '🖥️ 1989 Mac monochrome'],
    ] },
    { key: 'rate', label: 'Multiplication speed', type: 'select', options: [
        ['chill', '😌 Chill (slow & cozy)'],
        ['normal', '🧶 Normal (steady pile-up)'],
        ['swarm', '🚨 Swarm (rapid avalanche!)'],
    ] },
    { key: 'size', label: 'Fuzzball size', type: 'range', min: 0.7, max: 1.5, step: 0.1, unit: '×', digits: 1 },
    { key: 'eyes', label: 'Eyes', type: 'select', options: [
        ['classic', '🧶 Classic (hidden in fluff)'],
        ['peeking', '👀 Cute peeking blinkers'],
    ] },
    { key: 'purrRipples', label: 'Visual purr ripples', type: 'toggle' },

    { group: '🚀 Starship Compartment' },
    { key: 'room', label: 'Compartment', type: 'select', options: [
        ['cargoBay', '📦 Grain Cargo Bay'],
        ['bridgeDeck', '🛰️ Command Bridge'],
        ['transporterRoom', '✨ Transporter Room'],
        ['deepSpace', '🌌 Deep Space'],
    ] },
    { key: 'beamFill', label: 'Beam out at pile height', type: 'range', min: 0.55, max: 0.95, step: 0.05, digits: 2,
      help: 'How full the screen gets before Red Alert beams the pile away' },
    { key: 'touch', label: 'Tap to pet & multiply, drag to toss', type: 'toggle', advanced: true },
]);
