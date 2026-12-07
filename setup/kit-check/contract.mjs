// What a project's autopilot kit must hold for a team the creator builds and sets up, in the order of references/kit-contract.md.

import { MANIFEST_FILE } from '../../.kit/kit/scripts/autopilot/kit/manifest.mjs';

export const SEED_LEVELS = /^ {2}- A project that tests on devices adds its device levels to its own copy of this file\..*$/m;
export const SEED_OWNER = /^This file is a seed of the autopilot kit: .*$/m;

const SKILL = 'scripts/autopilot/skill.mjs';
const LOADER = 'scripts/autopilot/config/load.mjs';
const INSTALLER = 'scripts/autopilot/kit/kit.mjs';
const TEST_CASES = 'docs/workflow/test-cases.md';

const manifest = () => ({ kind: 'manifest', path: MANIFEST_FILE, item: MANIFEST_FILE });
const file = (path) => ({ kind: 'file', path, item: path });
const folder = (path) => ({ kind: 'folder', path, item: path });
const seed = (path) => ({ kind: 'seed', path, item: path });
const step = (name) => ({ kind: 'step', path: SKILL, name, item: `${SKILL}: step ${name}` });
const exported = (path, name) => ({ kind: 'export', path, name, item: `${path}: export ${name}` });
const command = (path, name) => ({ kind: 'command', path, name, item: `${path}: command ${name}` });
const line = (path, label, pattern) => ({ kind: 'line', path, pattern, item: `${path}: the line of ${label}` });

/** The items of the contract, each with the file it lives in; the item string is the text the check prints for it. */
export const CONTRACT = [
  manifest(),
  file(SKILL),
  ...['begin', 'done-here', 'start', 'round', 'baseline', 'log', 'decide', 'ready', 'test-take'].map(step),
  file('scripts/autopilot/relay.mjs'),
  file(LOADER),
  exported(LOADER, 'validConfig'),
  exported(LOADER, 'ConfigError'),
  file(INSTALLER),
  command(INSTALLER, 'update'),
  file('scripts/check-repo-form.mjs'),
  file('scripts/form/check-commit-messages.mjs'),
  folder('.githooks/'),
  file('.claude/skills/autopilot/SKILL.md'),
  file('.claude/skills/analyze-autopilot/SKILL.md'),
  ...['.github/pull_request_template.md', '.github/ISSUE_TEMPLATE/task.md', '.github/ISSUE_TEMPLATE/bug.md', '.github/ISSUE_TEMPLATE/config.yml'].map(seed),
  seed(TEST_CASES),
  line(TEST_CASES, 'the seed', SEED_OWNER),
  line(TEST_CASES, 'the device levels', SEED_LEVELS),
];
