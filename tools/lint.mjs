#!/usr/bin/env node
// Check every script with ESLint (syntax and unused code, eslint.config.mjs)
// and parse every JSON file. Covers tracked and untracked files, skipping
// anything gitignored.
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { ESLint } from 'eslint';

const files = execFileSync('git', ['ls-files', '-z', '--cached', '--others', '--exclude-standard'])
    .toString().split('\0').filter(file => file && existsSync(file));
const scripts = files.filter(file => /\.m?js$/.test(file));
const json = files.filter(file => file.endsWith('.json'));

const eslint = new ESLint();
const results = await eslint.lintFiles(scripts);
const report = await (await eslint.loadFormatter('stylish')).format(results);
if (report) console.log(report);

let failed = results.filter(result => result.errorCount).length;
for (const file of json) {
    try { JSON.parse(readFileSync(file, 'utf8')); } catch (e) { failed++; console.log(`${file}: ${e.message}\n`); }
}

const checked = scripts.length + json.length;
console.log(failed ? `lint ✗ ${failed} of ${checked} files` : `lint ✓ ${checked} files`);
process.exitCode = failed ? 1 : 0;
