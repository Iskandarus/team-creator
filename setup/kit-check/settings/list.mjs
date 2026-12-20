#!/usr/bin/env node
// Tells which of the settings the creator asks about the team's kit has, reading the kit's files as text and never running them; a setting the kit installed in the project lacks is lacked too.
//   node setup/kit-check/settings/list.mjs [--target <project folder>] [--from <source> --ref <tag> | --profile <file>]
// Prints one line of JSON: the settings and the ones the kit lacks (exit 0), or why it cannot tell (exit 1).

import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { repositoryRoot } from '../../../build/git.mjs';
import { SpecError } from '../../../build/spec/fields.mjs';
import { specKit } from '../../../build/spec/kit/kit.mjs';
import { ProfileError, readProfile } from '../profile/format.mjs';
import { lackedByInstalled, lackedByKit } from './held.mjs';
import { SETTING_NAMES } from './table.mjs';

export const USAGE = 'usage: node setup/kit-check/settings/list.mjs [--target <project folder>] [--from <source> --ref <tag> | --profile <file>]';

const FLAGS = ['--target', '--from', '--ref', '--profile'];

/** The `{target, from, ref, profile}` the arguments name, or null when they do not fit the usage. */
export function parseArguments(argv) {
  const given = {};
  for (let at = 0; at < argv.length; at += 2) {
    const [flag, value] = [argv[at], argv[at + 1]];
    if (!FLAGS.includes(flag) || value === undefined || flag in given) return null;
    given[flag] = value;
  }
  const { '--target': target = '.', '--from': from, '--ref': ref, '--profile': profile } = given;
  if ((from === undefined) !== (ref === undefined) || (from !== undefined && profile !== undefined)) return null;
  return { target, from, ref, profile };
}

function kitNamed({ from, ref, profile: file }) {
  if (file !== undefined) {
    const profile = readProfile(file);
    return { source: profile.source, ...(profile.pin.tag === undefined ? { commit: profile.pin.commit } : { ref: profile.pin.tag }), profile };
  }
  return from === undefined ? null : specKit({ source: from, ref });
}

/** The answer on the kit the arguments name, the pinned one for none, in the project at `target`: the settings it has and lacks, or the reason it cannot tell. */
export function listSettings({ target, ...named }) {
  const root = repositoryRoot(resolve(target));
  if (root === null) return { ok: false, reason: 'the target is not a git repository' };
  try {
    const { lacks, reason } = lackedByKit(SETTING_NAMES, kitNamed(named));
    if (reason !== undefined) return { ok: false, reason };
    const all = [...lacks, ...lackedByInstalled(SETTING_NAMES, root)];
    return { ok: true, settings: SETTING_NAMES.filter((name) => !all.includes(name)), lacks: SETTING_NAMES.filter((name) => all.includes(name)) };
  } catch (error) {
    if (error instanceof SpecError || error instanceof ProfileError) return { ok: false, reason: error.message };
    throw error;
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const options = parseArguments(process.argv.slice(2));
  if (options === null) {
    process.stderr.write(`${USAGE}\n`);
    process.exitCode = 2;
  } else {
    const answer = listSettings(options);
    process.stdout.write(`${JSON.stringify(answer)}\n`);
    process.exitCode = answer.ok ? 0 : 1;
  }
}
