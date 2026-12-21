WP.schema('fractal-explorer', [
    { group: '🌀 Expedition' },
    { key: 'fractal', label: 'Fractal', type: 'select', options: [
        ['mandelbrot', 'Mandelbrot'], ['ship', 'Burning Ship'], ['tricorn', 'Tricorn'],
        ['celtic', 'Celtic'], ['buffalo', 'Buffalo'], ['cubic', 'Cubic Multibrot'],
        ['quartic', 'Quartic Multibrot'], ['rabbit', 'Julia · Rabbit'],
        ['dragon', 'Julia · Dragon'], ['dendrite', 'Julia · Dendrite'],
    ] },
    { key: 'seconds', label: 'Time to double magnification', type: 'range', min: 2, max: 30, step: 1, unit: 's' },
    { key: 'spin', label: 'Rotation', type: 'range', min: -12, max: 12, step: 1, unit: '°/s' },
    { key: 'depth', label: 'Zoom doublings per dive', type: 'range', min: 6, max: 20, step: 1 },
    { group: '🎨 Colour' },
    { key: 'palette', label: 'Palette', type: 'select', options: [
        ['lagoon', 'Bioluminescence'], ['solar', 'Solar flare'], ['candy', 'Electric sorbet'],
        ['jade', 'Jade & gold'], ['silver', 'Moon dust'], ['custom', 'Mix your own'],
    ] },
    { key: 'ink', label: 'Interior', type: 'color', when: c => c.palette === 'custom' },
    { key: 'mid', label: 'Midtone', type: 'color', when: c => c.palette === 'custom' },
    { key: 'light', label: 'Highlight', type: 'color', when: c => c.palette === 'custom' },
    { key: 'bands', label: 'Iterations per colour cycle', type: 'range', min: 4, max: 48, step: 1 },
]);
