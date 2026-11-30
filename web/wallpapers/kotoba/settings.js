// Settings for Kotoba, as the panel shows them (SPEC §4.4). The values and
// their defaults live in defaults.js.
(() => {
    const mix = (key, label, help) => ({ key, label, type: 'range', min: 0, max: 10, step: 1, help });
    const fonts = table => Object.entries(table).map(([id, [label, stack]]) => [id, label, stack]);
    const levels = KotobaLogic.LEVELS.flatMap(level => {
        const name = level.toUpperCase();
        return [mix(`${level}Words`, `${name} Words`), mix(`${level}Kanji`, `${name} Kanji`)];
    });
    WP.schema('kotoba', [
        { group: '🎴 Decks' },
        mix('hiragana', 'Hiragana', 'How much of the mix each deck is. 0 leaves a deck out; 10 against 2 shows it five times as often.'),
        mix('katakana', 'Katakana'),
        { key: 'kanaSets', label: 'Kana to Practise', type: 'multi',
          options: [['basic', 'あ The 46'], ['voiced', 'が Voiced'], ['combo', 'きゃ Combined'], ['extended', 'ファ Loanword sounds']],
          help: 'For both kana decks. The loanword sounds (ファ, ティ, ウィ) are katakana only.' },
        mix('words', 'Words in Kana', 'Everyday nouns, verbs and adjectives in hiragana, and loanwords in katakana.'),
        { key: 'basics', label: 'Include the Basics', type: 'toggle', help: 'The very first words too: ねこ, みず, たべる.' },
        mix('phrases', 'Sentences in Kana', 'Short sentences to read, the kind a traveller or a first textbook uses.'),
        mix('signs', 'Sign and Menu Kanji', 'The kanji of exits, stations, shop doors and menus.'),

        { group: '🎓 JLPT levels', collapsed: true,
          summary: config => KotobaLogic.levelsWanted(config).map(level => level.toUpperCase()).join(', ') || 'off' },
        ...levels,

        { group: '⏱️ Cards' },
        { key: 'questionSeconds', label: 'Time to Think', type: 'range', min: 1, max: 60, step: 1, unit: ' s', help: 'How long the question shows before the card turns.' },
        { key: 'answerSeconds', label: 'Time on the Answer', type: 'range', min: 1, max: 60, step: 1, unit: ' s' },
        { key: 'lengthBonus', label: 'Longer for Long Cards', type: 'range', min: 0, max: 1, step: 0.05, unit: ' s', digits: 2,
          help: 'Extra seconds for each character past the fourth, so a sentence gets longer than a single kana.' },
        { key: 'reveal', label: 'Kanji Answers', type: 'select', options: [['steps', '🪜 The reading first, then the meaning'], ['once', '⚡ All at once']] },
        { key: 'direction', label: 'Direction', type: 'select',
          options: [['ja-en', '🇯🇵 Japanese first'], ['en-ja', '🔤 English or romaji first'], ['mixed', '🔀 Either way']] },
        { key: 'order', label: 'Order', type: 'select',
          options: [['shuffle', '🔀 Shuffled'], ['focus', '🎯 A few at a time'], ['order', '📖 Textbook order']],
          help: 'A few at a time keeps a small hand of cards going round until each has been seen enough, then swaps in the next. It and textbook order remember where they stopped.' },
        { key: 'focusSize', label: 'Cards in Hand', type: 'range', min: 3, max: 30, step: 1, when: config => config.order === 'focus' },
        { key: 'focusRepeats', label: 'Times Each is Shown', type: 'range', min: 2, max: 12, step: 1, when: config => config.order === 'focus' },

        { group: '🔤 Reading help' },
        { key: 'romaji', label: 'Romaji', type: 'select', options: [['answer', '✅ With the answer'], ['question', '👀 With the question too'], ['never', '🚫 Never']],
          help: 'A kana card’s answer is its romaji, so it always shows there.' },
        { key: 'romajiStyle', label: 'Long Vowels', type: 'select', options: [['hepburn', 'ō  Hepburn (Tōkyō)'], ['kana', 'ou  As written (Toukyou)']] },
        { key: 'spaces', label: 'Spaces Between Words', type: 'toggle', help: 'Japanese is written without them; a beginner reads faster with them.' },
        { key: 'particles', label: 'Colour the Particles', type: 'toggle', help: 'は, を, に and the rest in the accent colour, in sentences.' },
        { key: 'examples', label: 'Example Word on Kana', type: 'toggle', help: 'あ comes with あめ, rain.' },
        { key: 'readings', label: 'Readings on Kanji', type: 'toggle', help: 'The on (音) and kun (訓) readings with a single kanji’s answer.' },

        { group: '✒️ Type' },
        { key: 'jpFont', label: 'Japanese Font', type: 'select', help: 'System fonts only: each shows in its own face, where this device has it. Textbook is the handwritten shape of き, さ and り.',
          options: [...fonts(KotobaLogic.JP_FONTS), ['mix', '🎲 A different one each card'], ['custom', 'My own font…']] },
        { key: 'jpFontCustom', label: 'Font Name', type: 'text', max: 60, placeholder: 'A font installed on this device', when: config => config.jpFont === 'custom' },
        { key: 'jpWeight', label: 'Japanese Weight', type: 'range', min: 100, max: 900, step: 100 },
        { key: 'latinFont', label: 'English and Romaji Font', type: 'select', options: fonts(KotobaLogic.LATIN_FONTS) },
        { key: 'latinWeight', label: 'English Weight', type: 'range', min: 100, max: 900, step: 100 },
        { key: 'textSize', label: 'Text Size', type: 'range', min: 0.6, max: 1.4, step: 0.05, unit: '×', digits: 2 },

        { group: '🎨 Look' },
        { key: 'theme', label: 'Theme', type: 'select', options: [['washi', '📜 Washi paper'], ['indigo', '🌌 Indigo night'], ['chalk', '🟩 Blackboard'], ['sumi', '🖤 Sumi ink']] },
        { key: 'pattern', label: 'Pattern Behind', type: 'select', options: [['seigaiha', '🌊 Waves (seigaiha)'], ['asanoha', '🌿 Hemp leaf (asanoha)'], ['shippo', '⭕ Seven treasures (shippō)'], ['none', 'None']] },
        { key: 'accent', label: 'Accent', type: 'select',
          options: [['theme', '🎨 The theme’s own'], ['vermilion', '🔴 Vermilion'], ['gold', '🟡 Gold'], ['jade', '🟢 Jade'], ['sky', '🔵 Sky'], ['plum', '🟣 Plum'], ['custom', 'My own…']],
          help: 'Romaji, particles, the seal and the timer.' },
        { key: 'accentColor', label: 'Accent Colour', type: 'color', when: config => config.accent === 'custom' },
        { key: 'cardSize', label: 'Card Size', type: 'range', min: 0.5, max: 1.6, step: 0.05, unit: '×', digits: 2 },
        { key: 'position', label: 'Position', type: 'select', options: [['center', 'Centre'], ['top', 'Top'], ['bottom', 'Bottom'], ['left', 'Left'], ['right', 'Right']],
          help: 'Where the card sits, to keep it clear of icons or the clock.' },
        { key: 'turn', label: 'Turning Over', type: 'select', options: [['flip', '🔄 Flip'], ['slide', '⬆️ Slide'], ['fade', '🌫️ Fade']] },
        { key: 'turnSeconds', label: 'Turn Speed', type: 'range', min: 0, max: 2, step: 0.1, unit: ' s', digits: 1 },
        { key: 'signArt', label: 'Draw Signs as Signs', type: 'toggle', help: 'The sign deck’s questions as the exit sign, station board, shop board or menu slat they come from.' },
        { key: 'label', label: 'Deck Name on the Card', type: 'toggle' },
        { key: 'seal', label: 'Deck Seal', type: 'toggle' },
        { key: 'timer', label: 'Timer Line', type: 'toggle', help: 'A line under the card that runs out as its time does.' },

        { group: '⚙️ Advanced', advanced: true },
        { key: 'drift', label: 'Drift', type: 'range', min: 0, max: 10, step: 0.5, unit: '%', digits: 1,
          help: 'Each card lands a little off the last, so nothing rests on the same pixels all day.' },
        { key: 'tapToFlip', label: 'Tap to Turn the Card', type: 'toggle', help: 'A tap or click turns the card over now, or deals the next.' },
    ]);
})();
