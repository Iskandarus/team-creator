import assert from 'node:assert/strict';
import { test } from 'node:test';
import { heavyRunLines } from '../../../build/render/kit/heavy-runs.mjs';
import { besideKept } from '../../../build/spec/settings.mjs';
import { validSpec } from '../../../build/spec/validate.mjs';
import { shippedProfile } from '../../../setup/kit-check/profile/shipped.mjs';
import { CLOUD_LINE, REMOTE, cloudSpec, waitingSpec } from './support.mjs';

const KEPT = "- The project's own autopilot.config.json is kept, so these are not applied:";
const REMOTE_GIVEN = `remote: ${JSON.stringify(REMOTE)}`;
const hybridLine = (here) => `- The owner chose \`hybrid\`: the checks marked \`"local": true\` run on this computer (${here}), every other heavy check runs in the cloud, and this computer takes over when the cloud gives no answer.`;

/** The section of `spec` beside the project's own configuration `config`. */
function linesBeside(spec, config) {
  const read = validSpec(spec);
  return heavyRunLines(spec, { ...besideKept(read, JSON.stringify(config)), cloudSteps: ['steps.md'] }, shippedProfile());
}

const holding = (spec, changes = {}) => ({ checks: structuredClone(spec.checks), remote: spec.remote, ...changes });

/** Areas that each run `npm test`, every one `[fields, whether its check is marked]`. */
const areasOf = (...areas) => areas.map(([fields, local]) => ({ paths: [`${fields.folder}/`], ...fields, checks: [{ run: ['npm', 'test'], ...(local ? { local } : {}) }] }));

/** The cloud spec whose checks are those of `areas`, with `always` beside them. */
function areasSpec(areas, always) {
  const spec = cloudSpec({ marked: false });
  return { ...spec, checks: { runOn: 'hybrid', areas, ...(always === undefined ? {} : { always }) } };
}

test('a kept configuration that differs in one mark alone has that mark named and nothing else', () => {
  const spec = cloudSpec();
  const more = holding(spec);
  more.checks.areas[0].checks[1].local = true;
  const other = structuredClone(more);
  delete other.checks.areas[0].checks[0].local;

  assert.deepEqual(linesBeside(spec, holding(spec)), [hybridLine('`gofmt`'), CLOUD_LINE]);
  assert.deepEqual(linesBeside(spec, more), [`${KEPT} no "local": true on \`go vet ./...\` (that file has it).`]);
  assert.deepEqual(linesBeside(spec, other), [`${KEPT} "local": true on \`gofmt\`, no "local": true on \`go vet ./...\` (that file has it).`]);
});

test('a kept configuration that differs in the word or the cloud alone has that part named', () => {
  const spec = cloudSpec();
  const { runOn, ...unnamed } = spec.checks;

  assert.deepEqual(linesBeside(spec, holding(spec, { checks: { ...spec.checks, runOn: 'local' } })), [`${KEPT} checks.runOn: "hybrid".`]);
  assert.deepEqual(linesBeside(spec, holding(spec, { remote: { ...REMOTE, account: 'other' } })), [`${KEPT} ${REMOTE_GIVEN}.`]);
  assert.deepEqual(linesBeside(spec, holding(spec, { checks: unnamed })), [hybridLine('`gofmt`'), CLOUD_LINE]);
});

test('a cloud that is not set up keeps the word beside its section, since the section alone would switch it on', () => {
  const spec = waitingSpec({ marked: false });
  const { runOn, ...unnamed } = spec.checks;
  const word = 'checks.runOn: "local"';

  assert.equal(linesBeside(spec, { checks: unnamed })[0], `${KEPT} ${word}, remote: ${JSON.stringify(spec.remote)}.`);
  assert.equal(linesBeside(spec, { checks: unnamed, remote: spec.remote })[0], `${KEPT} ${word}.`);
  assert.equal(linesBeside(spec, { checks: { ...unnamed, runOn: 'local' } })[0], `${KEPT} remote: ${JSON.stringify(spec.remote)}.`);
});

test('a check that shares its name with one of another area is named with its area, as the kit names it', () => {
  const here = (areas, always) => linesBeside(areasSpec(areas, always), holding(areasSpec(areas, always)))[0];

  assert.equal(here(areasOf([{ label: 'site', folder: 'web' }, true], [{ folder: 'server' }, false])), hybridLine('`npm test (site)`'));
  assert.equal(here(areasOf([{ label: 'site', folder: 'web' }, false], [{ folder: 'server' }, true])), hybridLine('`npm test (server)`'));
  assert.equal(here(areasOf([{ folder: 'web' }, true], [{ folder: 'server' }, true])), hybridLine('`npm test (web)`, `npm test (server)`'));
  assert.equal(here(areasOf([{ folder: 'web' }, false]), [{ run: ['npm', 'test'], local: true }]), hybridLine('`npm test (always)`'));
});

test('a kept configuration that marks the check of another area is not the choice', () => {
  const spec = areasSpec(areasOf([{ label: 'site', folder: 'web' }, true], [{ folder: 'server' }, false]));
  const other = areasSpec(areasOf([{ label: 'site', folder: 'web' }, false], [{ folder: 'server' }, true]));
  const alone = areasSpec(areasOf([{ folder: 'server' }, true]));
  const line = `${KEPT} "local": true on \`npm test (site)\`, no "local": true on \`npm test (server)\` (that file has it).`;

  assert.deepEqual(linesBeside(spec, holding(other)), [line]);
  assert.deepEqual(linesBeside(spec, holding(alone)), [line]);
});

test('an area with a label in one of the two configurations only is the same area', () => {
  const [plain, labelled] = [cloudSpec(), cloudSpec()];
  labelled.checks.areas[0].label = 'backend';
  const unmarked = holding(labelled);
  delete unmarked.checks.areas[0].checks[0].local;

  for (const [spec, kept] of [[plain, labelled], [labelled, plain]]) assert.deepEqual(linesBeside(spec, holding(kept)), [hybridLine('`gofmt`'), CLOUD_LINE]);
  assert.deepEqual(linesBeside(plain, unmarked), [`${KEPT} "local": true on \`gofmt\`.`]);
});

test('areas that run one command in two folders stay apart when a label stands in one configuration only', () => {
  const spec = areasSpec(areasOf([{ label: 'site', folder: 'web' }, true], [{ folder: 'server' }, false]));
  const keptWith = (areas, always) => linesBeside(spec, holding(areasSpec(areas, always)));

  assert.deepEqual(keptWith(areasOf([{ folder: 'web' }, true], [{ label: 'api', folder: 'server' }, false])), [hybridLine('`npm test (site)`'), CLOUD_LINE]);
  assert.deepEqual(keptWith(areasOf([{ folder: 'web' }, false], [{ label: 'api', folder: 'server' }, true])), [`${KEPT} "local": true on \`npm test (site)\`, no "local": true on \`npm test (api)\` (that file has it).`]);
  assert.deepEqual(keptWith(areasOf([{ folder: 'web' }, false]), [{ run: ['npm', 'test'], local: true }]), [`${KEPT} "local": true on \`npm test (site)\`, no "local": true on \`npm test (always)\` (that file has it).`]);
});

test('a project with no configuration to read has every part of the choice named', () => {
  const spec = cloudSpec();

  assert.deepEqual(heavyRunLines(spec, { ...besideKept(validSpec(spec), ''), removed: ['autopilot.config.json'] }, shippedProfile()), [`- The project removed autopilot.config.json, so these are not applied: checks.runOn: "hybrid", ${REMOTE_GIVEN}, "local": true on \`gofmt\`.`]);
});
