// The full spec of the profile tests in its two variants, a team rendered on a changed profile, and the scan of its documents for the names of a capability.

import { posix } from 'node:path';
import { teamFiles } from '../../../build/render/files.mjs';
import { validSpec } from '../../../build/spec/validate.mjs';
import { validProfile } from '../../../setup/kit-check/profile/format.mjs';
import { shippedProfile as rawProfile } from '../../setup/kit-profile/support.mjs';
import { specOf } from '../../support.mjs';
import { NAMES, namesOf } from './names.mjs';

const TESTER = { group: 'desktop', level: 'device-desktop', title: 'Desktop tester', description: 'Runs the built command in a real terminal', duties: 'run the built command in a terminal and check each case on its output', reason: 'the owner judges a change by the real command' };
const EXEMPTION = { rules: ['file-length'], path: 'internal/testdata/', reason: 'sample files kept as they were found' };

function fullSpec({ channel, form }) {
  const spec = specOf('go-cli');
  return {
    ...spec,
    owner: { ...spec.owner, channel, merges: 'The owner merges every pull request, squash only' },
    testers: { 'qa-desktop': TESTER },
    secretVariables: ['CSVTIDY_TOKEN'],
    worktrees: { folder: '../csvtidy-wt', copy: ['config/local.env'] },
    form: { ...form, exemptions: [EXEMPTION] },
  };
}

/** The full spec by the name of its variant, as the owner's answers give it and a proposal reads it. */
export const RAW_VARIANTS = {
  bot: fullSpec({ channel: 'bot', form: {} }),
  chat: fullSpec({ channel: 'chat', form: { maxCodePoint: 1114111, maxFileLines: 1400, maxFilesPerFolder: 60 } }),
};

/** The same as `validSpec` reads it, for what is rendered. */
export const VARIANTS = Object.fromEntries(Object.entries(RAW_VARIANTS).map(([variant, spec]) => [variant, validSpec(spec)]));

/** The shipped profile with `capabilities` over its own, `beyond` in place of its own and the items of `atStart` named by `start` too. */
export function profileWith({ capabilities = {}, beyond = [], atStart = [] }) {
  const raw = rawProfile({ beyond });
  const { start } = raw.capabilities;
  return validProfile({ ...raw, capabilities: { ...raw.capabilities, start: { ...start, files: [...start.files, ...atStart] }, ...capabilities } });
}

/** A capability a kit has in its own way, with no item of the default kit. */
export const OF_ITS_OWN = { commands: [{ run: './kit other', held: 'kit.sh' }] };

export const profileWithout = (keys) => profileWith({ capabilities: Object.fromEntries(keys.map((key) => [key, 'lacks'])) });

export const teamOn = (spec, profile) => teamFiles(spec, { aside: true, profile });

/** The paths whose file is not the same in `team` and in `other`. */
export const differing = (team, other) => [...new Set([...team.keys(), ...other.keys()])].filter((path) => team.get(path) !== other.get(path));

const NOT_A_TEMPLATE = /^(?:\.github\/|\.claude\/settings\.json$|\.mcp\.json$|autopilot\.config\.json$|docs\/workflow\/test-cases\.md$)/;

/** The files of `team` that come from `templates/`. */
export const documentsOf = (team) => new Map([...team].filter(([path]) => !NOT_A_TEMPLATE.test(path)));

const asWords = (name) => new RegExp(`(?<![A-Za-z0-9])${name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}s?(?![A-Za-z0-9])`, 'i');

function withoutFallback(path, text, key) {
  const { fallback } = NAMES[key];
  return fallback?.path === path ? text.replaceAll(fallback.text, '') : text;
}

/** Where the files of `files` name something of `key`, each as `<path>:<line> <capability> <name>`. */
export function scanFiles(files, key, spec, profile) {
  const patterns = namesOf(key, spec, profile).map((name) => [name, asWords(name)]);
  return [...files].flatMap(([path, text]) => withoutFallback(path, text, key).split('\n').flatMap((line, index) => patterns.filter(([, pattern]) => pattern.test(line)).map(([name]) => `${path}:${index + 1} ${key} ${name}`)));
}

/** The same for the documents of `team` alone. */
export const scan = (team, key, spec, profile) => scanFiles(documentsOf(team), key, spec, profile);

/** The headings of level 2 or deeper of the documents of `team` with nothing before the next one of their level or above, or before the end, each as `<path> <heading>`. */
export function emptySections(team) {
  return [...documentsOf(team)].flatMap(([path, text]) => {
    const lines = text.split('\n').filter((line) => line.trim() !== '');
    const level = (line) => /^(#+) /.exec(line)?.[1].length ?? Infinity;
    return lines.filter((line, index) => level(line) >= 2 && level(line) < Infinity && (index === lines.length - 1 || level(lines[index + 1]) <= level(line))).map((line) => `${path} ${line}`);
  });
}

/** Where the documents of `team` hold a value that was not given, each as `<path>: <line>`. */
export const unfilled = (team) => [...documentsOf(team)].flatMap(([path, text]) => text.split('\n').filter((line) => /undefined|{{|: \./.test(line)).map((line) => `${path}: ${line}`));

/** The relative links of the documents of `team` that lead to no file of it and not to `README.md`, each as `<path> -> <target>`. */
export function deadLinks(team) {
  return [...documentsOf(team)].flatMap(([path, text]) => [...text.matchAll(/\]\(([^)#\s]+)(?:#[^)]*)?\)/g)]
    .map(([, target]) => target)
    .filter((target) => !/^[a-z]+:/.test(target))
    .map((target) => [target, posix.normalize(posix.join(posix.dirname(path), target))])
    .filter(([, target]) => target !== 'README.md' && !team.has(target))
    .map(([target]) => `${path} -> ${target}`));
}
