// The files of the default team as hashes, for every model spec and recorded run.
//   node test/build/kit-profile/default-team.mjs writes them into default-team.json, after a change made to the default team on purpose

import { createHash } from 'node:crypto';
import { readFileSync, readdirSync, realpathSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { teamFiles } from '../../../build/render/files.mjs';
import { validSpec } from '../../../build/spec/validate.mjs';

const CLONE = fileURLToPath(new URL('../../../', import.meta.url));
const RECORD = fileURLToPath(new URL('./default-team.json', import.meta.url));

const namesIn = (folder) => readdirSync(join(CLONE, folder)).sort();
const isSpec = (path) => readdirSync(join(CLONE, path)).includes('spec.json');

/** The model specs, the JSON files of specs/ and not the example profiles of its folders, and the recorded runs' specs, as paths of the creator. */
export const SPECS = [...namesIn('specs').filter((name) => name.endsWith('.json')).map((name) => `specs/${name}`),...namesIn('runs').filter((name) => isSpec(`runs/${name}`)).map((name) => `runs/${name}/spec.json`)];

const sha256 = (text) => createHash('sha256').update(text).digest('hex');
const readJson = (path) => JSON.parse(readFileSync(path, 'utf8'));

/** The sha256 of every file of the team of each spec, the language file of a project that keeps its own `CLAUDE.md` among them, rendered with `options`. */
export const teamHashes = (options = {}) => Object.fromEntries(SPECS.map((spec) => [spec, Object.fromEntries([...teamFiles(validSpec(readJson(join(CLONE, spec))), { aside: true, ...options })].map(([path, text]) => [path, sha256(text)]))]));

export const recordedHashes = () => readJson(RECORD);

if (process.argv[1] && realpathSync(resolve(process.argv[1])) === realpathSync(fileURLToPath(import.meta.url))) writeFileSync(RECORD, `${JSON.stringify(teamHashes(), null, 2)}\n`);
