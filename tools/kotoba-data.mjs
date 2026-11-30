#!/usr/bin/env node
// Make Kotoba's JLPT decks, web/wallpapers/kotoba/data/n5.js … n1.js, from
// open lists (THIRD_PARTY.md has the licences; the output is CC BY-SA 4.0):
//
//   words: the JLPT vocabulary lists of open-anki-jlpt-decks (from Jonathan
//          Waller's tanos.co.uk lists; glosses after JMdict);
//   kanji: kanji-data's kanji.json, of which only the KANJIDIC fields
//          (meanings, readings, frequency) and the tanos JLPT level are read.
//
//   node tools/kotoba-data.mjs             download both
//   node tools/kotoba-data.mjs <folder>    or read copies: n5.csv … n1.csv, kanji.json
//
// There has been no official JLPT list since 2010: the levels are these
// lists' estimates. The same input always gives the same files.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';

// Pinned commits, so a regeneration gives the same files.
const WORDS = 'https://raw.githubusercontent.com/jamsinclair/open-anki-jlpt-decks/1ad66734417aca9dbcca6b2d5ee440cb13ab3ba0/src';     // audit-allow: a public git commit, not a secret
const KANJI = 'https://raw.githubusercontent.com/davidluzgouveia/kanji-data/00fd7079c3890f430759536f91aa5e854ec0ca4f/kanji.json';   // audit-allow: a public git commit, not a secret
const OUT = join(resolve(import.meta.dirname, '..'), 'web/wallpapers/kotoba/data');
const LEVELS = ['n5', 'n4', 'n3', 'n2', 'n1'];
const MEANING_CHARS = 46;

const folder = process.argv[2];
async function source(name, url) {
    if (folder) return readFileSync(join(folder, name), 'utf8');
    const response = await fetch(url);
    if (!response.ok) throw new Error(`kotoba-data: ${url} answered ${response.status}`);
    return response.text();
}

// RFC 4180 rows: quoted fields may hold commas, newlines and "" for a quote.
function csv(text) {
    const rows = [];
    let row = [], field = '', quoted = false;
    for (let i = 0; i < text.length; i++) {
        const ch = text[i];
        if (quoted) {
            if (ch === '"' && text[i + 1] === '"') { field += '"'; i++; }
            else if (ch === '"') quoted = false;
            else field += ch;
        } else if (ch === '"') quoted = true;
        else if (ch === ',') { row.push(field); field = ''; }
        else if (ch === '\n') { row.push(field); rows.push(row); row = []; field = ''; }
        else if (ch !== '\r') field += ch;
    }
    if (field || row.length) { row.push(field); rows.push(row); }
    return rows;
}

const KANA = /^[ぁ-ゖァ-ヺー]+$/;

// A gloss short enough for a card: whole senses, as many as fit.
function gloss(text) {
    const clean = text.replace(/\s*--.*?--\s*/g, ' ').replace(/\|/g, '/').replace(/\s+/g, ' ').trim();
    const senses = [];
    let depth = 0, sense = '';
    for (const ch of clean + ',') {
        if (ch === '(') depth++;
        if (ch === ')') depth = Math.max(0, depth - 1);
        if ((ch === ',' || ch === ';') && depth === 0) {
            if (sense.trim()) senses.push(sense.trim());
            sense = '';
        } else sense += ch;
    }
    let out = '';
    for (const s of senses) {
        if (out && out.length + s.length + 2 > MEANING_CHARS) break;
        out += (out ? ', ' : '') + s;
    }
    return out;
}

// ---- Words -----------------------------------------------------------------
const seen = new Set();
const words = {};
for (const level of LEVELS) {
    words[level] = [];
    for (const [expression, reading, meaning] of csv(await source(`${level}.csv`, `${WORDS}/${level}.csv`)).slice(1)) {
        // The first spelling and reading; affixes (～円) and annotated rows are left out.
        const jp = (expression || '').split(';')[0].trim(), kana = (reading || '').split(';')[0].trim();
        const en = gloss(meaning || '');
        if (!jp || !en || !KANA.test(kana) || /[～〜()（）\s]/.test(jp)) continue;
        if (seen.has(`${jp}|${kana}`)) continue;         // an easier level already has it
        seen.add(`${jp}|${kana}`);
        words[level].push(jp === kana ? `${jp}|${en}` : `${jp}|${kana}|${en}`);
    }
}

// ---- Kanji -----------------------------------------------------------------
const toKatakana = text => [...text].map(ch => {
    const code = ch.codePointAt(0);
    return code >= 0x3041 && code <= 0x3096 ? String.fromCodePoint(code + 0x60) : ch;
}).join('');
const few = (list, map) => [...new Set((list || []).map(map).filter(Boolean))].slice(0, 3).join(' ');

const kanji = Object.fromEntries(LEVELS.map(level => [level, []]));
const all = Object.entries(JSON.parse(await source('kanji.json', KANJI)))
    .filter(([, k]) => k.jlpt_new >= 1 && k.jlpt_new <= 5)
    // Most used first, so a deck in order starts with what turns up most.
    .sort(([a, x], [b, y]) => (x.freq ?? 9999) - (y.freq ?? 9999) || a.codePointAt(0) - b.codePointAt(0));
for (const [char, k] of all) {
    const en = (k.meanings || []).filter(m => !/radical/i.test(m)).slice(0, 3).map(m => m.toLowerCase()).join(', ');
    if (!en) continue;
    kanji[`n${k.jlpt_new}`].push([
        char,
        few(k.readings_on, r => toKatakana(r.replace(/^-|-$/g, ''))),
        few(k.readings_kun, r => r.replace(/^-|-$/g, '')),
        en.replace(/\|/g, '/'),
    ].join('|'));
}

// ---- Write -----------------------------------------------------------------
mkdirSync(OUT, { recursive: true });
for (const level of LEVELS) {
    const text = `// Generated by \`make kotoba-data\` (tools/kotoba-data.mjs); don't edit.
// Kotoba's JLPT ${level.toUpperCase()} deck. This file is data under CC BY-SA 4.0, not MIT
// (THIRD_PARTY.md): words 'japanese|kana|english' from the tanos.co.uk JLPT
// lists (Jonathan Waller, CC BY) through open-anki-jlpt-decks, glosses after
// JMdict; kanji 'kanji|on|kun|meanings' from KANJIDIC (both © the Electronic
// Dictionary Research and Development Group, CC BY-SA 4.0), levels from tanos.
KotobaData.levels.${level} = {
    words: ${JSON.stringify(words[level].join('\n'))}.split('\\n'),
    kanji: ${JSON.stringify(kanji[level].join('\n'))}.split('\\n'),
};
`;
    writeFileSync(join(OUT, `${level}.js`), text);
    console.log(`kotoba-data: ${level}  ${words[level].length} words, ${kanji[level].length} kanji, ${(Buffer.byteLength(text) / 1024).toFixed(0)} KB`);
}
