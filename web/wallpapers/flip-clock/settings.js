// Settings for Flip Clock, as the panel shows them (SPEC §4.4). The values
// and their defaults live in defaults.js. A lot of them: the main block is
// short, and everything else sits in collapsed sections with a summary.
(function () {
    'use strict';
    const on = key => c => !!c[key];
    const pick = (options, value) => (options.find(([v]) => v === value) || [, ''])[1].replace(/^\S+\s/, '');
    const FACES = [
        ['flip', '🃏 Flip cards'], ['solari', '🚉 Station board (riffles through the digits)'], ['segment', '🔴 LED, seven segments'],
        ['vfd', '🟢 VFD, the glowing blue-green'], ['lcd', '📟 LCD, a pocket game’s'], ['nixie', '🟠 Nixie tubes'],
        ['dots', '🟡 Dot matrix'], ['crt', '🖥️ CRT terminal'],
    ];
    const THEMES = [
        ['auto', '✨ The face’s own colours'], ['classic', '⬜ White on charcoal'], ['noir', '⬛ White on black, no cards'],
        ['paper', '📜 Ink on paper'], ['amber', '🟧 Amber'], ['green', '🟩 Phosphor green'], ['red', '🟥 Red'],
        ['ice', '🧊 Ice blue'], ['cyan', '🩵 Cyan'], ['nixie', '🔶 Nixie orange'], ['lcd', '🫒 LCD olive'],
        ['solari', '🚉 Station white'], ['mustard', '🟨 Mustard'], ['custom', '🎨 My own colours'],
    ];
    const NOISES = [
        ['white', '⚪ White noise'], ['pink', '🔉 Pink noise'], ['brown', '🟤 Brown noise'], ['grey', '🩶 Grey noise'],
        ['blue', '🔵 Blue noise'], ['violet', '🟣 Violet noise'],
        ['rain', '🌧️ Rain'], ['downpour', '⛈️ Downpour'], ['roof', '🏚️ Rain on a tin roof'], ['tent', '⛺ Rain on a tent'],
        ['storm', '🌩️ Thunderstorm'], ['waterfall', '🏞️ Waterfall'], ['creek', '💧 Babbling creek'], ['ocean', '🌊 Ocean surf'],
        ['wind', '🌬️ Wind'], ['fan', '🪭 Box fan'], ['ceiling', '🌀 Ceiling fan'], ['ac', '❄️ Air conditioner'],
        ['plane', '✈️ Airplane cabin'], ['train', '🚂 Night train'], ['dryer', '🧺 Clothes dryer'], ['spaceship', '🚀 Starship engine room'],
        ['crickets', '🦗 Crickets'], ['campfire', '🔥 Campfire'], ['clock', '🕰️ Ticking clock'], ['heartbeat', '❤️ Heartbeat'],
        ['purr', '🐈 Purring cat'], ['vinyl', '💿 Vinyl crackle'], ['womb', '🫧 Womb'], ['static', '📻 Radio static'],
        ['binaural-delta', '🎧 Binaural delta, 2 Hz'], ['binaural-theta', '🎧 Binaural theta, 6 Hz'], ['binaural-alpha', '🎧 Binaural alpha, 10 Hz'],
    ];
    const LINE_FONTS = [
        ['face', '🃏 The clock’s own: little flip cards (or LED, Nixie…)'], ['pixel', '👾 Pixel (5x7, retro)'],
        ['mono', 'Monospace', 'ui-monospace, Menlo, Consolas, monospace'], ['sans', 'Helvetica', '"Helvetica Neue", Helvetica, Arial, sans-serif'],
        ['serif', 'Didone', 'Didot, Georgia, serif'], ['typewriter', 'Typewriter', '"American Typewriter", "Courier New", monospace'],
    ];
    const hours = Array.from({ length: 48 }, (_, i) => i / 2);
    const hourText = h => `${String(Math.floor(h)).padStart(2, '0')}:${h % 1 ? '30' : '00'}`;
    const hourOptions = hours.map(h => [h, hourText(h)]);
    const dim = c => c.dimMode !== 'off';

    WP.schema('flip-clock', [
        { type: 'status', name: 'info' },
        { group: '🕰️ The clock' },
        { key: 'face', label: 'Face', type: 'select', options: FACES, help: 'L steps through them.' },
        { key: 'theme', label: 'Colours', type: 'select', options: THEMES },
        { key: 'ink', label: 'Digits', type: 'color', when: c => c.theme === 'custom' },
        { key: 'card', label: 'Cards (or the panel behind)', type: 'color', when: c => c.theme === 'custom' },
        { key: 'background', label: 'Background', type: 'color', when: c => c.theme === 'custom' },
        { key: 'hour12', label: 'Hours', type: 'select', options: [['auto', 'From the language'], ['12', '12-hour'], ['24', '24-hour']], help: 'H switches.' },
        { key: 'ampm', label: 'AM and PM', type: 'toggle', when: c => c.hour12 !== '24', help: 'A small label in the corner of the hour.' },
        { key: 'seconds', label: 'Seconds', type: 'toggle', help: 'S switches.' },
        { key: 'secondsStyle', label: 'Seconds as', type: 'select', when: on('seconds'), options: [['small', 'Small cards beside'], ['card', 'A third card'], ['bar', 'A bar filling under the clock']] },
        { key: 'datePlace', label: 'Date', type: 'select', options: [['above', 'A line above'], ['below', 'A line below'], ['cards', 'Small cards under the clock'], ['off', 'Off']] },

        { group: '🎨 Time and look', collapsed: true, summary: c => `${pick([['digits', '· Digits'], ['words', '· In words'], ['fuzzy', '· Roughly'], ['roman', '· Roman']], c.timeStyle)}` },
        { key: 'timeStyle', label: 'Tell the time', type: 'select', options: [
            ['digits', '🔢 In digits'], ['words', '🔤 In words: NINE FORTY-FIVE'], ['fuzzy', '🌫️ Roughly: ALMOST QUARTER TO TEN'], ['roman', '🏛️ In Roman numerals'],
        ] },
        { key: 'leadingZero', label: 'A leading zero (09:05)', type: 'toggle', when: c => c.hour12 !== '24' && c.timeStyle === 'digits' },
        { key: 'colon', label: 'Colon', type: 'select', options: [['auto', 'Only on glyph faces'], ['steady', 'Steady'], ['blink', 'Blinking'], ['breathe', 'Breathing'], ['off', 'None']] },
        { key: 'orientation', label: 'Layout', type: 'select', options: [['auto', 'Hours over minutes when tall'], ['row', 'Always in a row'], ['stack', 'Always stacked']] },
        { key: 'size', label: 'Size', type: 'range', min: 0.3, max: 1, step: 0.05, unit: '%', scale: 100, digits: 0 },
        { key: 'position', label: 'Position', type: 'select', options: [['center', 'Middle'], ['upper', 'Higher'], ['lower', 'Lower']] },

        { group: '🃏 Cards', collapsed: true, when: c => c.face === 'flip' || c.face === 'solari', summary: c => pick([['sans', '· Helvetica'], ['condensed', '· Condensed'], ['rounded', '· Rounded'], ['serif', '· Didone'], ['mono', '· Mono'], ['typewriter', '· Typewriter'], ['pixel', '· Pixel'], ['segment', '· Segments']], c.font) },
        { key: 'font', label: 'Font', type: 'select', options: [
            ['sans', 'Helvetica, bold', '"Helvetica Neue", Helvetica, Arial, sans-serif'], ['condensed', 'Condensed', '"Avenir Next Condensed", "Arial Narrow", sans-serif'],
            ['rounded', 'Rounded', 'ui-rounded, "SF Pro Rounded", "Arial Rounded MT Bold", sans-serif'], ['serif', 'Didone', 'Didot, "Bodoni 72", Georgia, serif'],
            ['mono', 'Monospace', 'ui-monospace, Menlo, Consolas, monospace'], ['typewriter', 'Typewriter', '"American Typewriter", "Courier New", monospace'],
            ['pixel', 'Pixel (5x7)'], ['segment', 'Seven segments'],
        ] },
        { key: 'weight', label: 'Weight', type: 'range', min: 300, max: 900, step: 100, digits: 0, when: c => !['pixel', 'segment'].includes(c.font) },
        { key: 'cardSplit', label: 'Cards', type: 'select', options: [['pair', 'Two digits a card'], ['single', 'A card for each digit']] },
        { key: 'cardRadius', label: 'Corners', type: 'range', min: 0, max: 0.25, step: 0.01, digits: 2 },
        { key: 'hinge', label: 'The hinge line', type: 'toggle' },
        { key: 'cardShadow', label: 'Shadows', type: 'toggle' },
        { key: 'flipSpeed', label: 'Flip speed', type: 'range', min: 0.25, max: 3, step: 0.05, unit: '×', digits: 2 },
        { key: 'bounce', label: 'A bounce as the flap lands', type: 'toggle' },
        { key: 'stagger', label: 'Cards flip one after another', type: 'toggle' },
        { key: 'stickyFlap', label: 'A sticky flap, now and then', type: 'toggle', help: 'Once in a while a card catches, shivers and drops. Old clocks did.' },
        { key: 'clack', label: 'Flap sound', type: 'range', min: 0, max: 1, step: 0.05, unit: '%', scale: 100, digits: 0, help: 'A plastic clack as each card lands. 0 is off.' },

        { group: '📅 Date', collapsed: true, when: c => c.datePlace !== 'off', summary: c => c.dateExtras.length ? `· +${c.dateExtras.length}` : '' },
        { key: 'dateFormat', label: 'Format', type: 'select', when: c => c.datePlace !== 'cards', options: [
            ['long', 'Wednesday, December 16'], ['medium', 'Wed, Dec 16'], ['full', 'Wednesday, December 16, 2026'], ['numeric', '12/16/2026'], ['iso', '2026-12-16'], ['day', 'Wednesday'],
        ], help: 'Shown in your language’s order.' },
        { key: 'dateExtras', label: 'Also', type: 'multi', empty: true, when: c => c.datePlace !== 'cards', options: [['moon', '🌙 The moon'], ['week', 'Week number'], ['dayOfYear', 'Day of the year'], ['countdown', '🎄 Days to the next holiday']] },

        { group: '🔤 Lines of text', collapsed: true, summary: c => `· ${c.lineFont === 'face' ? 'flip cards' : c.lineFont}` },
        { key: 'lineFont', label: 'Font', type: 'select', options: LINE_FONTS, help: 'The date, the weather, the timer and the headlines. In the clock’s own style they flip, letter by letter, as they change.' },
        { key: 'lineSize', label: 'Size', type: 'range', min: 0.5, max: 2, step: 0.05, unit: '×', digits: 2 },
        { key: 'lineOpacity', label: 'Brightness', type: 'range', min: 0.2, max: 1, step: 0.05, unit: '%', scale: 100, digits: 0 },

        { group: '🌦️ Weather', collapsed: true, summary: c => c.weather ? '· on' : '· off' },
        { key: 'weather', label: 'Show the weather', type: 'toggle', help: 'A line under the clock, from Open-Meteo, for the place under 📍 Location.' },
        { key: 'weatherIcons', label: 'Icons', type: 'select', when: on('weather'), options: [['pixel', '👾 Pixel art'], ['mono', '▪️ Pixel art, in the clock’s colour'], ['emoji', '☁️ Emoji'], ['text', 'Words']] },
        { key: 'weatherUnits', label: 'Units', type: 'select', when: on('weather'), options: [['auto', 'From the language'], ['metric', '°C, km/h'], ['imperial', '°F, mph']] },
        { key: 'weatherDetails', label: 'Show', type: 'multi', empty: true, when: on('weather'), options: [
            ['hilo', 'High and low'], ['feels', 'Feels like'], ['next', 'Rain coming, or stopping'], ['wind', 'Wind'], ['humidity', 'Humidity'],
            ['sun', 'Sunrise or sunset'], ['notes', '💡 Notes: frost, heat, wind, UV'], ['place', 'The place'],
        ] },

        { group: '📰 Headlines', collapsed: true, summary: c => c.news ? '· on' : '· off' },
        { key: 'news', label: 'Show the headlines', type: 'toggle', help: 'A few lines under the clock.' },
        { key: 'newsSource', label: 'From', type: 'select', when: on('news'), options: [['wikipedia', '📚 Wikipedia’s In the news'], ['hn', '🟧 Hacker News'], ['both', 'Both, in turn']] },
        { key: 'newsCount', label: 'How many', type: 'range', min: 1, max: 5, step: 1, digits: 0, when: on('news') },
        { key: 'newsGrim', label: 'Skip grim stories', type: 'toggle', when: on('news'), help: 'Leaves out stories about deaths, disasters, war and crime, by their words. It errs both ways.' },
        { key: 'newsLength', label: 'Longest line', type: 'range', min: 32, max: 160, step: 4, unit: ' letters', digits: 0, when: on('news'), help: 'Longer stories are cut at a comma or a word.' },
        { key: 'newsMode', label: 'Show them', type: 'select', when: on('news'), options: [['list', 'All at once'], ['cycle', 'One at a time']] },
        { key: 'newsSeconds', label: 'Each for', type: 'range', min: 5, max: 120, step: 5, unit: ' s', digits: 0, when: c => c.news && c.newsMode === 'cycle' },
        { key: 'newsReveal', label: 'Arriving', type: 'select', when: on('news'), options: [['riffle', '🚉 Riffling in, like a station board'], ['type', '⌨️ Typed in'], ['fade', 'Fading in'], ['none', 'Just there']] },
        { key: 'newsMinutes', label: 'Check every', type: 'select', when: on('news'), options: [[30, '30 minutes'], [60, 'Hour'], [120, 'Two hours'], [240, 'Four hours']] },

        { group: '🌙 Dimmer', collapsed: true, summary: c => pick([['off', '· off'], ['schedule', '· by the clock'], ['sun', '· sunset to sunrise']], c.dimMode) },
        { key: 'dimMode', label: 'Dim at night', type: 'select', options: [['off', 'Never'], ['schedule', '🕙 Between two times'], ['sun', '🌅 From sunset to sunrise (needs 📍 Location)']], help: 'D dims or brightens it now, until the next change.' },
        { key: 'dimFrom', label: 'From', type: 'select', options: hourOptions, when: c => c.dimMode === 'schedule' },
        { key: 'dimTo', label: 'Until', type: 'select', options: hourOptions, when: c => c.dimMode === 'schedule' },
        { key: 'dimFade', label: 'Dusk and dawn', type: 'range', min: 0, max: 90, step: 5, unit: ' min', digits: 0, when: dim, help: 'It fades down over this long, and brightens before the end like a sunrise lamp.' },
        { key: 'dimLevel', label: 'Night brightness', type: 'range', min: 0.02, max: 1, step: 0.01, unit: '%', scale: 100, digits: 0, when: dim },
        { key: 'dimStyle', label: 'At night', type: 'select', when: dim, options: [
            ['plain', 'Just dimmer'], ['red', '🔴 Red, kind to night vision'], ['amber', '🟠 Warm amber'], ['candle', '🕯️ Candlelight, flickering'], ['outline', '✏️ Outlines only'],
        ] },
        { key: 'nightHide', label: 'Hide at night', type: 'multi', empty: true, when: dim, options: [['news', 'Headlines'], ['weather', 'Weather'], ['date', 'Date'], ['seconds', 'Seconds'], ['neko', 'The cat']] },
        { key: 'brightness', label: 'Brightness, always', type: 'range', min: 0.1, max: 1, step: 0.05, unit: '%', scale: 100, digits: 0 },
        { key: 'wakeSeconds', label: 'A key or the mouse brightens it for', type: 'range', min: 0, max: 60, step: 5, unit: ' s', digits: 0, help: 'Taps too, with tap controls on. 0 never does.' },
        { key: 'idleMinutes', label: 'Dim when nobody’s about for', type: 'range', min: 0, max: 120, step: 5, unit: ' min', digits: 0, help: '0 never does.' },

        { group: '🛡️ Burn-in care', collapsed: true, summary: c => c.shiftPx ? `· shifting ${c.shiftPx} px` : '' },
        { key: 'shiftPx', label: 'Shift a little each minute', type: 'range', min: 0, max: 24, step: 1, unit: ' px', digits: 0, help: 'Everything moves to a new spot this close to its place, so no pixel stays lit for long. For OLED screens.' },
        { key: 'driftMinutes', label: 'Wander around the screen', type: 'select', options: [[0, 'Never'], [10, 'Every 10 minutes'], [30, 'Every half hour'], [60, 'Every hour']] },
        { key: 'inkCap', label: 'Brightest white', type: 'range', min: 0.5, max: 1, step: 0.01, unit: '%', scale: 100, digits: 0 },
        { key: 'wipe', label: 'A refreshing sweep', type: 'select', options: [['off', 'Never'], ['hourly', 'On the hour'], ['nightly', 'At 3 in the morning']], help: 'A bar that inverts the screen as it crosses.' },

        { group: '🔊 Sound', collapsed: true, summary: c => c.noiseOn ? `· ${pick(NOISES, c.noise)}` : '· off' },
        { key: 'noiseOn', label: 'Play a sound', type: 'toggle', help: 'N switches it; Shift+N tries the next. Browsers start it at your first click or key on the clock.' },
        { key: 'noise', label: 'Sound', type: 'select', options: NOISES, when: on('noiseOn') },
        { key: 'noiseVolume', label: 'Volume', type: 'range', min: 0, max: 1, step: 0.01, unit: '%', scale: 100, digits: 0, when: on('noiseOn') },
        { key: 'noise2', label: 'With', type: 'select', options: [['off', 'Nothing else'], ...NOISES], when: on('noiseOn'), help: 'Mix in a second sound: rain with a campfire, crickets with a creek.' },
        { key: 'noise2Volume', label: 'Its volume', type: 'range', min: 0, max: 1, step: 0.01, unit: '%', scale: 100, digits: 0, when: c => c.noiseOn && c.noise2 !== 'off' },
        { key: 'noiseTone', label: 'Tone', type: 'range', min: -1, max: 1, step: 0.05, digits: 2, when: on('noiseOn'), help: 'Darker to the left, brighter to the right.' },
        { key: 'sleepMinutes', label: 'Fade out after', type: 'range', min: 0, max: 180, step: 15, unit: ' min', digits: 0, when: on('noiseOn'), help: '0 plays on.' },
        { key: 'nightVolume', label: 'Volume at night', type: 'range', min: 0, max: 1, step: 0.05, unit: '%', scale: 100, digits: 0, when: c => c.noiseOn && c.dimMode !== 'off' },
        { key: 'chime', label: 'Chime', type: 'select', options: [['off', 'Never'], ['hour', 'On the hour'], ['half', 'On the hour and half hour'], ['quarter', 'Every quarter hour']] },
        { key: 'chimeSound', label: 'Chime with', type: 'select', when: c => c.chime !== 'off', options: [
            ['bell', '🔔 A bell'], ['westminster', '🏰 Westminster quarters'], ['ship', '⚓ Ship’s bells'], ['cuckoo', '🐦 Cuckoo'],
            ['beep', '⌚ A digital watch’s beep'], ['bowl', '🥣 A singing bowl'], ['meow', '🐈 Meow'],
        ] },
        { key: 'chimeCount', label: 'Count the hours', type: 'toggle', when: c => c.chime !== 'off' },
        { key: 'chimeVolume', label: 'Chime volume', type: 'range', min: 0, max: 1, step: 0.05, unit: '%', scale: 100, digits: 0, when: c => c.chime !== 'off' },
        { key: 'quiet', label: 'Quiet hours', type: 'toggle', help: 'No chimes, clacks or buzzing.' },
        { key: 'quietFrom', label: 'From', type: 'select', options: hourOptions, when: on('quiet') },
        { key: 'quietTo', label: 'Until', type: 'select', options: hourOptions, when: on('quiet') },

        { group: '⏳ Timers', collapsed: true, summary: c => `· T for ${c.timerMinutes} min` },
        { key: 'timerMinutes', label: 'T starts', type: 'range', min: 1, max: 120, step: 1, unit: ' min', digits: 0, help: 'T starts, pauses and goes on; Shift+T clears. W is a stopwatch.' },
        { key: 'timerShow', label: 'Show it', type: 'select', options: [['cards', 'On the cards (the time moves to the line above)'], ['line', 'On a line under the clock']] },
        { key: 'timerSound', label: 'When it’s done', type: 'select', options: [['beeps', '⏰ Beeps'], ['bell', '🔔 A bell'], ['ding', '🛎️ A kitchen ding'], ['chirp', '🐦 Chirps'], ['meow', '🐈 Meow']] },
        { key: 'timerVolume', label: 'Its volume', type: 'range', min: 0.05, max: 1, step: 0.05, unit: '%', scale: 100, digits: 0 },
        { key: 'pomodoro', label: '🍅 25 minutes is a pomodoro', type: 'toggle', help: '25 minutes of work, then a 5-minute break (15 after every fourth), on and on.' },
        { key: 'tapControls', label: 'Tap controls', type: 'toggle', help: 'A tap shows buttons: timers, a stopwatch, the sound, the dimmer. Tap the clock to pause a timer, the cat to shoo it. Off, taps do nothing.' },
        { key: 'timerPresets', label: 'Timer buttons', type: 'multi', when: on('tapControls'), options: [1, 2, 3, 5, 10, 15, 20, 25, 30, 45, 60, 90].map(m => [m, `${m} min`]) },

        { group: '📳 Buzzing', collapsed: true, summary: c => c.haptics.length ? `· ${c.haptics.join(', ')}` : '· off' },
        { key: 'haptics', label: 'Buzz', type: 'multi', empty: true, options: [['minute', 'Each minute (a tick)'], ['hour', 'On the hour'], ['timer', 'When a timer’s done']], help: 'Phones with the Android app only. Not in quiet hours.' },
        { key: 'hapticCount', label: 'Count the hours', type: 'toggle', when: c => c.haptics.includes('hour') },

        { group: '🐈 The cat', collapsed: true, summary: c => c.neko ? `· every ${c.nekoMinutes} min or so` : '· away' },
        { key: 'neko', label: 'A cat drops by', type: 'toggle', help: 'M brings one now. The original Neko, in its December Santa hat.' },
        { key: 'nekoMinutes', label: 'About every', type: 'select', when: on('neko'), options: [[5, '5 minutes'], [10, '10 minutes'], [20, '20 minutes'], [30, '30 minutes'], [60, 'Hour']] },
        { key: 'nekoAntics', label: 'Up to', type: 'multi', when: on('neko'), options: [['dash', 'Dashing across'], ['wash', 'A wash'], ['claw', 'Clawing the wall'], ['perch', 'Sitting on the clock'], ['nap', 'Napping on it at night']] },
        { key: 'nekoCoat', label: 'Coat', type: 'select', when: on('neko'), options: [
            ['classic', '🤍 Classic white'], ['black', '🖤 Black'], ['orange', '🧡 Orange tabby'], ['gray', '🩶 Grey tabby'], ['calico', '🎨 Calico'],
            ['tuxedo', '🤵 Tuxedo'], ['siamese', '💙 Siamese'], ['cow', '🐄 Cow cat'], ['ghost', '👻 Ghost'],
            ['galaxy', '🌌 Galaxy'], ['gold', '🪙 Lucky gold'], ['assorted', '🎲 A different one each day'],
        ] },
        { key: 'nekoHat', label: 'Hat', type: 'select', when: on('neko'), options: [['holiday', '🗓️ On holidays (a Santa hat, Dec 10–26)'], ['assorted', '🎲 A different one each day'], ['off', '🚫 None'], ['santa', '🎅 Santa hat'], ['top', '🎩 Top hat'], ['wizard', '🧙 Wizard hat'], ['crown', '👑 Crown'], ['beanie', '🌀 Propeller beanie']] },
        { key: 'nekoSize', label: 'Size', type: 'range', min: 0.5, max: 2, step: 0.1, unit: '×', digits: 1, when: on('neko') },

        { group: '✨ Whimsy', collapsed: true },
        { key: 'newYear', label: 'New Year’s Eve', type: 'toggle', help: 'The last ten seconds of the year, large, then confetti.' },
    ]);
})();
