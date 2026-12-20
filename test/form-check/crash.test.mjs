import { FORM_LINE, formLineOf, git, projectWithOrigin, proposeOnBranchOf, proposeWithPulls, removeTempFolders, runBuild, specOf } from './support.mjs';
import { KIT } from '../support.mjs';
import assert from 'node:assert/strict';
import { mkdirSync, writeFileSync } from 'node:fs';
import { homedir, tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, describe, test } from 'node:test';
import { pathToFileURL } from 'node:url';
import { configOf } from '../../build/render/config.mjs';
import { validSpec } from '../../build/spec/validate.mjs';

after(removeTempFolders);

const BRANCH = 'creator/form-case';
const CONFIG = 'autopilot.config.json';
const PLAN = 'notes/plan.md';
const HOOK = pathToFileURL(join(import.meta.dirname, 'crash-hook.mjs')).href;
const EISDIR = 'it did not run: Error: EISDIR: illegal operation on a directory, read';

const builtRaw = () => structuredClone(configOf(validSpec(specOf('go-cli'))).raw);
const forward = (path) => path.replace(/\\/g, '/');
const backward = (path) => path.replace(/\//g, '\\');

function assertNoMachinePath(form, repo) {
  assert.ok(!form.includes('file://'), form);
  assert.doesNotMatch(form, /\b[A-Za-z]:[\\/]/);
  for (const path of [homedir(), tmpdir(), repo, git(['rev-parse', '--show-toplevel'], repo)]) {
    for (const shape of [forward(path), backward(path)]) assert.ok(!form.includes(shape), `${form} holds ${shape}`);
  }
}

function projectWithPlan(raw = builtRaw()) {
  const { repo } = projectWithOrigin();
  const text = raw === null ? null : `${JSON.stringify(raw, null, 2)}\n`;
  if (text !== null) writeFileSync(join(repo, CONFIG), text);
  mkdirSync(join(repo, 'notes'));
  writeFileSync(join(repo, PLAN), '# Plan\n\nTidy the CSV files.\n');
  return { repo, paths: [...(text === null ? [] : [CONFIG]), PLAN] };
}

function crashedProposal(crash, message) {
  const { repo, paths } = projectWithPlan();
  const env = { NODE_OPTIONS: `--import=${HOOK}`, CREATOR_CRASH: crash, CREATOR_CRASH_MESSAGE: typeof message === 'function' ? message(repo) : message ?? '' };
  const { result } = proposeOnBranchOf(repo, { branch: BRANCH, paths, env });
  return { repo, form: result.form };
}

/** The team of go-cli built in a project whose main holds what `track` staged. */
function builtBeside(track) {
  const { repo } = projectWithOrigin();
  track(repo);
  git(['commit', '-q', '-m', 'Track the file of the case'], repo);
  git(['push', '-q', 'origin', 'main'], repo);
  const built = runBuild(specOf('go-cli'), repo);
  assert.equal(built.status, 0, built.stderr);
  return repo;
}

test('a submodule, which the form check does not read, leaves the answer clean', () => {
  const repo = builtBeside((project) => {
    mkdirSync(join(project, 'vendor', 'lib'), { recursive: true });
    git(['update-index', '--add', '--cacheinfo', `160000,${git(['rev-parse', 'HEAD'], project)},vendor/lib`], project);
  });

  assert.equal(proposeWithPulls(repo).result.form, 'clean');
});

test('TC-form-check-crash-reason-01 a crash in node:fs is named by its error, with no stack line', () => {
  const repo = builtBeside((project) => {
    mkdirSync(join(project, 'notes'));
    writeFileSync(join(project, PLAN), '# Plan\n\nTidy the CSV files.\n');
    git(['add', PLAN], project);
  });

  const { run, result, pulls } = proposeWithPulls(repo, { NODE_OPTIONS: `--import=${HOOK}`, CREATOR_CRASH: 'folder' });

  assert.equal(run.status, 0, run.stderr);
  assert.equal(result.form, EISDIR);
  assert.ok(!result.form.includes('node:fs'), result.form);
  assert.equal(formLineOf(pulls()[0].body), `${FORM_LINE}${EISDIR}.`);
  assertNoMachinePath(result.form, repo);
});

test('TC-form-check-crash-reason-02 an error the kit\'s check throws at its own line is named by its message', () => {
  const { repo, form } = crashedProposal('null');

  assert.equal(form, "it did not run: TypeError: Cannot read properties of null (reading 'includes')");
  assertNoMachinePath(form, repo);
});

const topLevel = (repo) => git(['rev-parse', '--show-toplevel'], repo);

const PATH_EXAMPLES = [
  { label: "git's forward-slash root", message: (repo) => `EACCES: permission denied, open '${topLevel(repo)}/${PLAN}'`, form: "it did not run: Error: EACCES: permission denied, open 'notes/plan.md'" },
  { label: "the root's backslashes", message: (repo) => `EACCES: permission denied, open '${backward(topLevel(repo))}\\notes\\plan.md'`, form: "it did not run: Error: EACCES: permission denied, open 'notes/plan.md'" },
  { label: 'a file URL inside the kit', message: () => `cannot load ${pathToFileURL(`${KIT}/scripts/form/characters.mjs`)}`, form: 'it did not run: Error: cannot load scripts/form/characters.mjs' },
];

describe('TC-form-check-crash-reason-03 a machine path in the error is cut to the path inside the project or the kit', () => {
  for (const { label, message, form: expected } of PATH_EXAMPLES) {
    test(`TC-form-check-crash-reason-03 ${label}`, () => {
      const { repo, form } = crashedProposal('error', message);

      assert.equal(form, expected);
      assertNoMachinePath(form, repo);
    });
  }
});

test('TC-form-check-crash-reason-04 a thrown non-Error falls back to its location, cut to the creator\'s folder', () => {
  const { repo, form } = crashedProposal('string');

  assert.match(form, /^it did not run: test\/form-check\/[\w-]+\.mjs:\d+$/);
  assertNoMachinePath(form, repo);
});

const HOME_EXAMPLES = [
  { label: "the home folder's own separators", home: () => homedir() },
  { label: 'the other separator form', home: () => (homedir().includes('\\') ? forward(homedir()) : backward(homedir())) },
];
const userNameOf = () => homedir().split(/[\\/]/).filter(Boolean).pop();

describe('TC-form-check-crash-reason-06 the home folder itself is cut to ~, never to the user name', () => {
  for (const { label, home } of HOME_EXAMPLES) {
    test(`TC-form-check-crash-reason-06 ${label}`, () => {
      const { repo, form } = crashedProposal('error', () => `EACCES: permission denied, open '${home()}'`);

      assert.equal(form, "it did not run: Error: EACCES: permission denied, open '~'");
      assert.ok(!form.includes(userNameOf()), `${form} holds the user name`);
      assertNoMachinePath(form, repo);
    });
  }
});

const doubled = (path) => path.replaceAll('\\', '\\\\');

test('TC-doubled-backslash-paths-03 the running user\'s home with doubled backslashes leaves only the file name', () => {
  const separator = homedir().includes('\\') ? '\\\\' : '/';
  const { repo, form } = crashedProposal('error', `EACCES: permission denied, open '${doubled(homedir())}${separator}notes.txt'`);

  assert.equal(form, "it did not run: Error: EACCES: permission denied, open 'notes.txt'");
  assert.ok(!form.includes(userNameOf()), `${form} holds the user name`);
  for (const shape of [forward(homedir()), backward(homedir()), doubled(homedir())]) assert.ok(!form.includes(shape), `${form} holds ${shape}`);
  assertNoMachinePath(form, repo);
});

test('TC-doubled-backslash-paths-05 a configuration that is no JSON and holds a doubled path comes out as the loader\'s line', () => {
  const { repo } = projectWithOrigin();
  writeFileSync(join(repo, CONFIG), `${String.raw`{"worktrees": {"folder": C:\\Users\\jdoe\\wt}}`}\n`);
  mkdirSync(join(repo, 'notes'));
  writeFileSync(join(repo, PLAN), '# Plan\n\nTidy the CSV files.\n');

  const { result } = proposeOnBranchOf(repo, { branch: BRANCH, paths: [CONFIG, PLAN] });

  assert.equal(result.form, 'it did not run: autopilot.config.json: the file is not valid JSON.');
  assert.ok(!result.form.includes('jdoe'), result.form);
  assert.ok(!result.form.includes('\\\\'), result.form);
});

test('TC-escaped-paths-and-snippets-06 a JSON parse error V8 quotes around a path comes out with its snippet dropped', () => {
  const { repo, form } = crashedProposal('json', String.raw`["C:\\Users\\jdoe", x]`);

  assert.equal(form, `it did not run: SyntaxError: Unexpected token 'x', "..." is not valid JSON`);
  assert.ok(!form.includes('jdoe'), form);
  assert.ok(!form.includes('\\'), form);
  assertNoMachinePath(form, repo);
});

const LOADER_EXAMPLES = [
  { label: 'form.maxFileLines 0', config: () => ({ ...builtRaw(), form: { ...builtRaw().form, maxFileLines: 0 } }), line: 'autopilot.config.json: form.maxFileLines must be a whole number above 0.' },
  { label: 'no form key', config: () => { const { form, ...rest } = builtRaw(); return rest; }, line: 'autopilot.config.json: form is missing.' },
  { label: 'no configuration at all', config: () => null, line: 'autopilot.config.json: the file is missing at the root of the project.' },
];

describe('TC-form-check-crash-reason-05 a line the loader refuses with comes out as it is', () => {
  for (const { label, config, line } of LOADER_EXAMPLES) {
    test(`TC-form-check-crash-reason-05 ${label}`, () => {
      const { repo, paths } = projectWithPlan(config());

      const { result } = proposeOnBranchOf(repo, { branch: BRANCH, paths });

      assert.equal(result.form, `it did not run: ${line}`);
    });
  }
});
