// The board the setup makes for a team, made against the stand-in gh in a folder of its own and read back as its fields and their options.

import { chmodSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { delimiter, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { useConfig } from '../.kit/kit/scripts/autopilot/config/active.mjs';
import { setUpBoard } from '../setup/board.mjs';
import { setupState } from '../setup/state.mjs';

const FAKE_GH = fileURLToPath(new URL('../test/setup/fake-gh.mjs', import.meta.url));
const ENV = ['PATH', 'Path', 'FAKE_GH_STATE', 'FAKE_GH_LOG', 'GH_REPO'];

function shims(folder) {
  const bin = join(folder, 'bin');
  mkdirSync(bin);
  writeFileSync(join(bin, 'gh.cmd'), `@"${process.execPath}" "${FAKE_GH}" %*\r\n`);
  writeFileSync(join(bin, 'gh'), `#!/bin/sh\nexec "${process.execPath}" "${FAKE_GH}" "$@"\n`);
  chmodSync(join(bin, 'gh'), 0o755);
  return bin;
}

function withEnvironment(values, work) {
  const saved = Object.fromEntries(ENV.map((name) => [name, process.env[name]]));
  Object.assign(process.env, values);
  delete process.env.FAKE_GH_LOG;
  try {
    return work();
  } finally {
    for (const [name, value] of Object.entries(saved)) {
      if (value === undefined) delete process.env[name];
      else process.env[name] = value;
    }
    useConfig(null);
  }
}

/** The fields of the board the setup makes for `config`, as `{ <field>: [<option>, ...] }`; `spec` names the board's title. */
export function fakeBoard(config, spec) {
  const folder = mkdtempSync(join(tmpdir(), 'creator-board-'));
  try {
    const root = join(folder, 'project');
    mkdirSync(root);
    const state = join(folder, 'gh-model.json');
    writeFileSync(state, '{}');
    const pathKey = Object.keys(process.env).find((name) => name.toUpperCase() === 'PATH') ?? 'PATH';
    const values = { [pathKey]: `${shims(folder)}${delimiter}${process.env[pathKey]}`, FAKE_GH_STATE: state, GH_REPO: config.repository };
    const { number, ...project } = config.project ?? {};
    const raw = { ...config, project };
    withEnvironment(values, () => setUpBoard({ root, raw, spec: spec ?? { project: { name: config.repository.split('/')[1] } }, record: setupState(folder), say: () => {} }));
    const model = JSON.parse(readFileSync(state, 'utf8'));
    const board = Object.values(model.projects)[0];
    return Object.fromEntries(board.fields.map((field) => [field.name, field.options.map((option) => option.name)]));
  } finally {
    rmSync(folder, { recursive: true, force: true, maxRetries: 3 });
  }
}
