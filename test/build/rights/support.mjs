// The full spec with the rights the cases change, and the settings of a team as text.

import { teamFiles } from '../../../build/render/files.mjs';
import { validSpec } from '../../../build/spec/validate.mjs';
import { RAW_VARIANTS } from '../kit-profile/support.mjs';

export const SETTINGS = '.claude/settings.json';
export const READING = ['Read', 'Grep', 'Glob'];
export const AUTHORS_TOOLS = [...READING, 'Edit', 'Write', 'Bash'];

/** `spec` with `tools` over those of its roles, by the name of the role. */
export const withTools = (spec, tools) => ({ ...spec, roles: Object.fromEntries(Object.entries(spec.roles).map(([name, role]) => [name, tools[name] === undefined ? role : { ...role, tools: tools[name] }])) });

/** The full spec, as the owner's answers give it, with one secret file and `tools` over those of its roles. */
export const secretSpec = (tools = {}) => ({ ...withTools(RAW_VARIANTS.bot, tools), secretFiles: ['.env'] });

export const settingsText = (raw) => teamFiles(validSpec(raw)).get(SETTINGS);
