#!/usr/bin/env node
// Tells what the kit a profile describes has and lacks, after checking that the kit at the profile's source and pin holds everything the profile names, reading its files and never running them.
//   node setup/kit-check/describe.mjs [--profile <file>]
// Prints one line of JSON: the capabilities on a pass (exit 0), or the items the kit does not hold, why it cannot be read or why the profile does not fit (exit 1).

import { pathToFileURL } from 'node:url';
import { holdsInside, present } from './check.mjs';
import { readPinned } from './pin.mjs';
import { CAPABILITIES, LACKS, itemsOf } from './profile/capabilities.mjs';
import { ProfileError, readProfile } from './profile/format.mjs';
import { readItem } from './profile/items.mjs';
import { SHIPPED_PROFILE } from './profile/shipped.mjs';

export const USAGE = 'usage: node setup/kit-check/describe.mjs [--profile <file>]';

/** The starting text of the kit's own configuration as an item, none when the profile names no such text. */
export const startingText = ({ config }) => (config.file?.from === undefined ? [] : [readItem(config.file.from)]);

/** Every place of `profile` that names items of the kit, in the order the answer lists them. */
function placesOf({ install, capabilities, beyond }) {
  return [
    { place: 'install', items: install.files },
    { place: 'install', items: install.seeds, seedsOnly: true },
    ...CAPABILITIES.map((key) => ({ place: key, items: [...itemsOf(capabilities[key]), ...(key === 'config' ? startingText(capabilities) : [])] })),
    ...beyond.map(({ held }, index) => ({ place: `beyond[${index}]`, items: [held] })),
  ];
}

function missingIn({ place, items, seedsOnly }, { kit, seeds }) {
  const files = seedsOnly ? seeds : kit;
  const missing = new Set();
  for (const item of items) {
    if (!present({ kit: files }, item)) missing.add(`${place}: ${item.path}`);
    else if (item.name !== undefined && !holdsInside(files.get(item.path), item)) missing.add(`${place}: ${item.item}`);
  }
  return [...missing];
}

/** The check on a profile `readProfile` gave as `{answer, files}`, with the files of its kit by their path only on a pass, those of `install.seeds`, of `extra` and the starting text of its configuration with their bytes. */
export function inspectProfile(profile, extra = []) {
  const { source, pin, install, capabilities, beyond } = profile;
  const places = placesOf(profile);
  const read = readPinned(profile, [...places.flatMap(({ items }) => items).filter(({ name }) => name !== undefined), ...install.seeds, ...startingText(capabilities)].map(({ path }) => path).concat(extra));
  if (read.reason !== undefined) return { answer: { ok: false, source, pin, reason: read.reason } };
  const { commit } = read;
  const missing = [...new Set(places.flatMap((place) => missingIn(place, read)))];
  if (missing.length > 0) return { answer: { ok: false, source, pin, commit, missing } };
  const lacks = CAPABILITIES.filter((key) => capabilities[key] === LACKS);
  return { answer: { ok: true, source, pin, commit, has: CAPABILITIES.filter((key) => !lacks.includes(key)), lacks, beyond: beyond.map(({ name }) => name) }, files: read.kit };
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

/** The profile file the arguments name, the shipped one for none, or null when they do not fit the usage. */
function profileFile(argv) {
  if (argv.length === 0) return SHIPPED_PROFILE;
  return argv.length === 2 && argv[0] === '--profile' ? argv[1] : null;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const file = profileFile(process.argv.slice(2));
  if (file === null) {
    process.stderr.write(`${USAGE}\n`);
    process.exitCode = 2;
  } else {
    const answer = describeFile(file);
    process.stdout.write(`${JSON.stringify(answer)}\n`);
    process.exitCode = answer.ok ? 0 : 1;
  }
}
