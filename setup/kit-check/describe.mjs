#!/usr/bin/env node
// Tells what the kit a profile describes has and lacks, after checking that the kit at the profile's source and pin holds everything the profile names, reading its files and never running them.
//   node setup/kit-check/describe.mjs [--profile <file>]
// Prints one line of JSON: the capabilities on a pass (exit 0), or the items the kit does not hold, why it cannot be read or why the profile does not fit (exit 1).

import { fileURLToPath, pathToFileURL } from 'node:url';
import { holdsInside, present } from './check.mjs';
import { readPinned } from './pin.mjs';
import { CAPABILITIES, LACKS } from './profile/capabilities.mjs';
import { ProfileError, readProfile } from './profile/format.mjs';

export const USAGE = 'usage: node setup/kit-check/describe.mjs [--profile <file>]';

/** The profile of the default kit at the tag the creator pins. */
export const SHIPPED_PROFILE = fileURLToPath(new URL('./profile/autopilot-kit.json', import.meta.url));

const heldOf = ({ held }) => held;

/** Every place of `profile` that names items of the kit, in the order the answer lists them. */
function placesOf({ install, capabilities, beyond }) {
  return [
    { place: 'install', items: install.files },
    { place: 'install', items: install.seeds, seedsOnly: true },
    ...CAPABILITIES.filter((key) => capabilities[key] !== LACKS).map((key) => ({ place: key, items: [...capabilities[key].files, ...capabilities[key].commands.map(heldOf)] })),
    ...beyond.map((extra, index) => ({ place: `beyond[${index}]`, items: [heldOf(extra)] })),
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

/** The answer of the check on a profile `readProfile` gave: what its kit has, lacks and has beyond, the items it does not hold, or the reason it cannot be read. */
export function describeKit(profile) {
  const { source, pin, capabilities, beyond } = profile;
  const places = placesOf(profile);
  const read = readPinned(profile, places.flatMap(({ items }) => items).filter(({ name }) => name !== undefined).map(({ path }) => path));
  if (read.reason !== undefined) return { ok: false, source, pin, reason: read.reason };
  const { commit } = read;
  const missing = [...new Set(places.flatMap((place) => missingIn(place, read)))];
  if (missing.length > 0) return { ok: false, source, pin, commit, missing };
  const lacks = CAPABILITIES.filter((key) => capabilities[key] === LACKS);
  return { ok: true, source, pin, commit, has: CAPABILITIES.filter((key) => !lacks.includes(key)), lacks, beyond: beyond.map(({ name }) => name) };
}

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
