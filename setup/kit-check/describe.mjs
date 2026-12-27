#!/usr/bin/env node
// Tells what a kit has and lacks, after checking that the kit at its source and pin holds everything its profile names, reading its files and never running them: the kit a profile describes, or the one at a source and a tag, described by the file it carries or by the shipped profile less what it lacks.
//   node setup/kit-check/describe.mjs [--profile <file>]
//   node setup/kit-check/describe.mjs --from <source> --ref <tag>
// Prints one line of JSON: the capabilities on a pass (exit 0), or the items the kit does not hold, why it cannot be read or why the profile does not fit (exit 1).

import { existsSync, realpathSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { gitAddress, tagName } from '../../build/spec/kit/address.mjs';
import { readPinned } from './pin.mjs';
import { CAPABILITIES, LACKS, UX_RULES } from './profile/capabilities.mjs';
import { describeAt } from './profile/carried/kit.mjs';
import { missingOf, pathsToRead, placesOf, startingText } from './profile/carried/places.mjs';
import { ProfileError, readProfile } from './profile/format.mjs';
import { SHIPPED_PROFILE } from './profile/shipped.mjs';

export const USAGE = 'usage: node setup/kit-check/describe.mjs [--profile <file> | --from <source> --ref <tag>]';

export { startingText };

class ArgumentError extends Error {}

/** What a kit has, lacks and has beyond by its `profile`. */
function partsOf({ capabilities, beyond }) {
  const lacks = CAPABILITIES.filter((key) => capabilities[key] === LACKS);
  const had = [...CAPABILITIES.filter((key) => !lacks.includes(key)), ...(capabilities[UX_RULES] === undefined ? [] : [UX_RULES])];
  return { has: had, lacks, beyond: beyond.map(({ name }) => name) };
}

/** The check on a profile `readProfile` gave as `{answer, files}`, with the files of its kit by their path only on a pass, those of `install.seeds`, of `extra` and the starting text of its configuration with their bytes. */
export function inspectProfile(profile, extra = []) {
  const { source, pin } = profile;
  const places = placesOf(profile);
  const read = readPinned(profile, [...pathsToRead(profile, places), ...extra]);
  if (read.reason !== undefined) return { answer: { ok: false, source, pin, reason: read.reason } };
  const { commit } = read;
  const missing = missingOf(places, read);
  if (missing.length > 0) return { answer: { ok: false, source, pin, commit, missing } };
  return { answer: { ok: true, source, pin, commit, ...partsOf(profile) }, files: read.kit };
}

/** The answer of that check: what the kit has, lacks and has beyond, the items it does not hold, or the reason it cannot be read. */
export const describeKit = (profile) => inspectProfile(profile).answer;

function describeFile(file) {
  try {
    return describeKit(readProfile(file));
  } catch (error) {
    if (error instanceof ProfileError) return { ok: false, reason: error.message };
    throw error;
  }
}

const refuseArgument = (flag, problem) => {
  throw new ArgumentError(`${flag} ${problem}.`);
};

function describeNamed({ from, ref }) {
  try {
    const named = { source: gitAddress(from, '--from', refuseArgument), pin: { tag: tagName(ref, '--ref', refuseArgument) } };
    const { commit, by, missing, reason, profile, settings, leftOut, without } = describeAt(named);
    if (profile === undefined) return { ok: false, ...named, commit, by, missing, reason };
    return { ok: true, ...named, commit, by, ...partsOf(profile), settings: settings.map(({ field }) => field), leftOut, without };
  } catch (error) {
    if (error instanceof ArgumentError) return { ok: false, reason: error.message };
    throw error;
  }
}

/** The answer the arguments ask for, or null when they do not fit the usage. */
function answerTo(argv) {
  if (argv.length === 0) return describeFile(SHIPPED_PROFILE);
  if (argv.length === 2 && argv[0] === '--profile') return describeFile(argv[1]);
  const given = { [argv[0]]: argv[1], [argv[2]]: argv[3] };
  const named = argv.length === 4 && Object.hasOwn(given, '--from') && Object.hasOwn(given, '--ref');
  return named ? describeNamed({ from: given['--from'], ref: given['--ref'] }) : null;
}

if (existsSync(process.argv[1] ?? '') && realpathSync(process.argv[1]) === realpathSync(fileURLToPath(import.meta.url))) {
  const answer = answerTo(process.argv.slice(2));
  if (answer === null) {
    process.stderr.write(`${USAGE}\n`);
    process.exitCode = 2;
  } else {
    process.stdout.write(`${JSON.stringify(answer)}\n`);
    process.exitCode = answer.ok ? 0 : 1;
  }
}
