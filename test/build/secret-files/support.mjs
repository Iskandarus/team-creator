// The full spec with files with secrets, and what its team says and refuses about them.

import { RAW_VARIANTS } from '../kit-profile/support.mjs';
import { teamFiles } from '../../../build/render/files.mjs';
import { validSpec } from '../../../build/spec/validate.mjs';

export const SETTINGS = '.claude/settings.json';
export const SECTION = 'Files with secrets';
export const AGENTS = ['core', 'docs', 'test-designer', 'reviewer', 'fixer', 'qa-desktop'].map((name) => `.claude/agents/${name}.md`);

/** The full spec, as the owner's answers give it, with `secretFiles` and `changes` over its fields. */
export const withSecrets = (secretFiles, changes = {}) => ({ ...RAW_VARIANTS.bot, ...changes, secretFiles });

export const teamWith = (secretFiles, { changes, ...options } = {}) => teamFiles(validSpec(withSecrets(secretFiles, changes)), options);

export const settingsWith = (secretFiles, options) => JSON.parse(teamWith(secretFiles, options).get(SETTINGS));

/** The entries the files with secrets add to the deny list of the full spec. */
export const addedRules = (secretFiles, options) => settingsWith(secretFiles, options).permissions.deny.slice(settingsWith([], options).permissions.deny.length);

/** The section an agent file has when the files with secrets are said as `files`. */
export const sectionSaying = (files) => `## ${SECTION}\n\nNever open the files with secrets of the project, with any tool or command and in any copy of it: ${files}. A build or a check that needs one reads it by itself.`;
