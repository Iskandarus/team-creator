#!/usr/bin/env node
// Tells which of the settings the creator asks about the team's kit has and which clouds its heavy checks can run in, reading the kit's files as text and never running them: the kit of a profile, or the version a source and a tag name, by default the newest of the owner's kit, by the description it carries; a setting the kit installed in the project lacks is lacked too.
//   node setup/kit-check/settings/list.mjs [--target <project folder>] [--from <source> --ref <tag> | --profile <file>] [--account <entry>]
// Prints one line of JSON: the settings, the ones the kit lacks, the clouds, and with --account whether that entry of this computer's accounts file is whole (exit 0), or why it cannot tell (exit 1).

import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { repositoryRoot } from '../../../build/git.mjs';
import { SpecError } from '../../../build/spec/fields.mjs';
import { specKit } from '../../../build/spec/kit/kit.mjs';
import { LACKS } from '../profile/capabilities.mjs';
import { ProfileError, readProfile } from '../profile/format.mjs';
import { accountAnswer } from './account.mjs';
import { cloudsIn } from './clouds.mjs';
import { namedVersion } from '../named.mjs';
import { readVersion } from '../version/read.mjs';
import { lackedByInstalled, lackedByKit, lackedInVersion } from './held.mjs';
import { SETTING_NAMES } from './table.mjs';

export const USAGE = 'usage: node setup/kit-check/settings/list.mjs [--target <project folder>] [--from <source> --ref <tag> | --profile <file>] [--account <entry>]';

const FLAGS = ['--target', '--from', '--ref', '--profile', '--account'];

/** The `{target, from, ref, profile, account}` the arguments name, or null when they do not fit the usage. */
export function parseArguments(argv) {
  const given = {};
  for (let at = 0; at < argv.length; at += 2) {
    const [flag, value] = [argv[at], argv[at + 1]];
    if (!FLAGS.includes(flag) || value === undefined || flag in given) return null;
    given[flag] = value;
  }
  const { '--target': target = '.', '--from': from, '--ref': ref, '--profile': profile, '--account': account } = given;
  if ((from === undefined) !== (ref === undefined) || (from !== undefined && profile !== undefined)) return null;
  return { target, from, ref, profile, account };
}

function kitNamed({ from, ref, profile: file }) {
  if (file !== undefined) {
    const profile = readProfile(file);
    return { source: profile.source, ...(profile.pin.tag === undefined ? { commit: profile.pin.commit } : { ref: profile.pin.tag }), profile };
  }
  return from === undefined ? null : specKit({ source: from, ref });
}

/** What the kit `kit` the arguments name lacks of the settings, as `{lacks, profile, files}` or `{reason}`: by its profile, or at the version it names, the newest of the owner's kit for none. */
function lackedByNamed(kit) {
  if (kit?.profile !== undefined) return lackedByKit(SETTING_NAMES, kit);
  const read = readVersion(namedVersion(kit));
  return { lacks: lackedInVersion(SETTING_NAMES, read), profile: read.profile, files: read.files };
}

/** The answer on the kit the arguments name, the newest version of the owner's kit for none, in the project at `target`: the settings it has and lacks, the clouds it offers and the state of the entry `account` when one is named, or the reason it cannot tell. */
export function listSettings({ target, account, ...named }) {
  const root = repositoryRoot(resolve(target));
  if (root === null) return { ok: false, reason: 'the target is not a git repository' };
  try {
    const { lacks, profile, files, reason } = lackedByNamed(kitNamed(named));
    if (reason !== undefined) return { ok: false, reason };
    const all = [...lacks, ...lackedByInstalled(SETTING_NAMES, root)];
    const inCloud = !all.includes('checks.runOn') && profile.capabilities.cloudChecks !== LACKS;
    return {
      ok: true,
      settings: SETTING_NAMES.filter((name) => !all.includes(name)),
      lacks: SETTING_NAMES.filter((name) => all.includes(name)),
      clouds: inCloud ? cloudsIn(files) : [],
      ...(account === undefined ? {} : { account: accountAnswer(account) }),
    };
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
