#!/usr/bin/env node
// The form rules of the repository over the files git knows: only typed characters, no task numbers, file length, files per folder.
// Limits and exemptions are in form.json beside this file. Needs node 18+ and git on PATH.
//   node scripts/form/check.mjs

import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const BINARY = /\.(png|jpg|jpeg|gif|ico|webp|pdf|zip|so|dll|ttf|otf|woff2?|exe)$/i;
const ISSUE_REF = /(?<![&\w/]|\]\()#(\d{1,5})(?![\w-])/g;
const PHA_REF = /\bPHA-\d+/g;

const form = JSON.parse(readFileSync(join(dirname(fileURLToPath(import.meta.url)), 'form.json'), 'utf8'));
const root = execFileSync('git', ['rev-parse', '--show-toplevel'], { encoding: 'utf8' }).trim();
const files = execFileSync('git', ['-C', root, 'ls-files', '-z'], { maxBuffer: 1 << 28 })
  .toString('utf8').split('\0').filter(Boolean);

function exempt(file, rule) {
  const name = file.slice(file.lastIndexOf('/') + 1);
  return form.exemptions.some((item) => {
    if (!item.rules.includes(rule)) return false;
    if (item.name) return new RegExp(item.name).test(name);
    if (item.exact) return file === item.path;
    return item.path.endsWith('/') ? file.startsWith(item.path) : file === item.path;
  });
}

function untypable(file, text) {
  const hits = [];
  text.split('\n').forEach((line, index) => {
    let column = 0;
    for (const character of line) {
      column += 1;
      const code = character.codePointAt(0);
      if (code > form.maxCodePoint && hits.length < 3) {
        hits.push(`${file}:${index + 1}:${column} U+${code.toString(16).toUpperCase().padStart(4, '0')}`);
      }
    }
  });
  return hits;
}

function taskRefs(file, text) {
  const hits = [];
  text.split('\n').forEach((line, index) => {
    for (const hit of line.matchAll(ISSUE_REF)) {
      if (!hit[1].startsWith('0')) hits.push(`${file}:${index + 1} ${hit[0]}`);
    }
    for (const hit of line.matchAll(PHA_REF)) hits.push(`${file}:${index + 1} ${hit[0]}`);
  });
  return hits;
}

const characters = [];
const tasks = [];
const lengths = [];
const folders = new Map();

for (const file of files) {
  const folder = file.includes('/') ? file.slice(0, file.lastIndexOf('/')) : '.';
  folders.set(folder, (folders.get(folder) ?? 0) + 1);
  if (BINARY.test(file)) continue;
  let bytes;
  try {
    bytes = readFileSync(join(root, file));
  } catch {
    continue;
  }
  if (bytes.includes(0)) continue;
  const text = bytes.toString('utf8');
  if (!exempt(file, 'non-ascii')) characters.push(...untypable(file, text));
  if (!exempt(file, 'task-ref')) tasks.push(...taskRefs(file, text));
  const count = text.split('\n').length - (text.endsWith('\n') ? 1 : 0);
  if (count > form.maxFileLines && !exempt(file, 'file-length')) {
    lengths.push(`${file} ${count} lines (ceiling ${form.maxFileLines})`);
  }
}

const crowded = [...folders]
  .filter(([folder, count]) => count > form.maxFilesPerFolder && !exempt(`${folder}/`, 'folder-size'))
  .map(([folder, count]) => `${folder}/ ${count} files (ceiling ${form.maxFilesPerFolder})`);

const sections = [
  ['non-ASCII characters (first three per file)', characters],
  ['task references (#<n>, PHA-<n>)', tasks],
  [`files past ${form.maxFileLines} lines`, lengths],
  [`folders past ${form.maxFilesPerFolder} files`, crowded],
];
let total = 0;
for (const [title, findings] of sections) {
  console.log(`\n== ${title}`);
  console.log(findings.length === 0 ? 'clean' : findings.slice(0, 40).join('\n'));
  total += findings.length;
}
console.log(total === 0 ? '\nRepo form is clean.' : `\nFAILED: repo form, ${total} finding(s). Exceptions live in scripts/form/form.json.`);
process.exit(total === 0 ? 0 : 1);
