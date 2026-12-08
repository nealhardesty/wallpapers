// Settings for First Light, as the panel shows them (SPEC §4.4). The values
// and their defaults live in defaults.js.
WP.schema('first-light', [
    { group: '🌍 The Globe' },
    { key: 'look', label: 'Look', type: 'select', options: [['painted', '🖌️ Painted night: moonlight and city lights'], ['enamel', '🏺 Lapis and gold: an heirloom globe']],
      help: 'V switches between them.' },
    { key: 'tilt', label: 'Seen From', type: 'select', options: [['auto', '🧭 Wherever midnight’s people are'], ['north', '⬆️ The north (where most people live)'], ['level', '➡️ Over the equator'], ['south', '⬇️ The south']] },
    { key: 'view', label: 'View', type: 'select', options: [['globe', '🌍 The whole globe'], ['close', '🔭 Close: a curved horizon from low orbit']],
      help: 'Close up, the camera follows the midnight from zone to zone, so the next one to strike and its cities sit centre stage. (Z)' },
    { key: 'size', label: 'Size', type: 'range', min: 0.6, max: 1.3, step: 0.05, unit: '×', digits: 2, help: 'Close up, the zoom.' },
    { group: '🥂 The New Year' },
    { key: 'sparkle', label: 'Sparkle', type: 'range', min: 0, max: 2, step: 0.1, unit: '×', digits: 1,
      help: 'Champagne-gold sparks rising from each city as its midnight comes, and glints over the zones already in the new year. (Fewer on Low)' },
    { key: 'countdown', label: 'Countdown', type: 'toggle', help: 'The last ten seconds before each zone’s midnight on New Year’s Eve, then "Happy New Year" to its cities.' },
    { key: 'demo', label: 'Preview the New Year', type: 'toggle',
      help: 'Plays New Year’s Eve sped up, from first light at UTC+14 to the last zone at UTC−12, then round again, whatever the date. (D)' },
    { key: 'demoSpeed', label: 'Preview Speed', type: 'select', when: config => config.demo,
      options: [['brisk', '⏩ An hour every 6 seconds'], ['steady', '▶️ An hour every 15 seconds'], ['slow', '🐢 An hour every 40 seconds']] },
    { group: '🏷️ Words' },
    { key: 'labels', label: 'City Names', type: 'toggle', help: 'The next zone’s biggest cities, and the ones that have just rung in. (L)' },
    { key: 'hud', label: 'The Corner', type: 'toggle', help: 'The next zone to reach midnight and how long until it does; on New Year’s Eve, how many zones and what share of the world are in the new year.' },
    { group: '⚙️ Advanced', advanced: true },
    { key: 'touch', label: 'Tap and Drag', type: 'toggle', help: 'Tap a city for its time and its New Year; drag to turn the globe (it turns back). Off ignores touch entirely.' },
]);
