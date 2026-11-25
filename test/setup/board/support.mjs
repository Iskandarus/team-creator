// The board step of the setup run in the test process against the stand-in gh, and the boards its model can start with.

import { emptyRepo, ghCalls, removeTempFolders, specOf, tempFolder } from '../../support.mjs';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { useConfig } from '../../../.kit/kit/scripts/autopilot/config/active.mjs';
import { configOf } from '../../../build/render/config.mjs';
import { validSpec } from '../../../build/spec/validate.mjs';
import { setUpBoard } from '../../../setup/board.mjs';
import { SETUP_RESULT, setupState } from '../../../setup/state.mjs';
import { setupEnvironment } from '../support.mjs';

export { ghCalls, removeTempFolders, specOf };

export const STATUSES = ['Backlog', 'Todo', 'In progress', 'In review', 'Ready for test', 'In test', 'Waiting for owner', 'Blocked', 'Done', 'Cancelled'];
export const VIEW_LINE = /choose its Board layout and group it by Status/;
export const TEST_ON_LINE = /switch on Test on/;

const saved = { PATH: process.env.PATH, FAKE_GH_LOG: process.env.FAKE_GH_LOG, FAKE_GH_STATE: process.env.FAKE_GH_STATE };

export function restoreEnvironment() {
  useConfig(null);
  for (const [name, value] of Object.entries(saved)) {
    if (value === undefined) delete process.env[name];
    else process.env[name] = value;
  }
}

/** The spec of `name` with no board number, so the setup creates its board. */
export function specWithoutBoard(name) {
  const spec = specOf(name);
  delete spec.project.board.number;
  return spec;
}

/** A board the owner already has, with the Status options GitHub starts with unless `options` names others. */
export function ownBoard({ number = 9, repository = 'example/csvtidy', linked = true, options = ['Todo', 'In Progress', 'Done'], items = [], views = [] } = {}) {
  const status = { id: `STATUS_${number}`, name: 'Status', options: options.map((name) => ({ id: `OPT_${name.replace(/ /g, '_')}`, name })) };
  return { number, id: `PVT_${number}`, owner: 'example', title: 'The old board', url: `https://github.com/users/example/projects/${number}`, links: linked ? [repository] : [], items, views, fields: [status] };
}

/** The board step on an empty repository and an empty record, with the stand-in gh answering from `model`. */
export function boardStep(rawSpec, model = {}) {
  const spec = validSpec(rawSpec);
  const fake = setupEnvironment(model);
  Object.assign(process.env, { PATH: fake.env.PATH, FAKE_GH_LOG: fake.log, FAKE_GH_STATE: fake.state });
  const root = emptyRepo();
  const common = tempFolder('common-');
  const record = setupState(common);
  const said = [];
  const run = () => setUpBoard({ root, raw: configOf(spec).raw, spec, record, say: (line) => said.push(line) });
  const fields = (number = 7) => Object.fromEntries(fake.model().projects[number].fields.map((field) => [field.name, field.options.map((option) => option.name)]));
  return { run, said, fake, record, fields, recordWritten: () => existsSync(join(common, SETUP_RESULT)) };
}
