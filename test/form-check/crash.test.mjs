import { FORM_LINE, formLineOf, git, projectWithOrigin, proposeOnBranchOf, proposeWithPulls, removeTempFolders, runBuild, specOf } from './support.mjs';
import { KIT } from '../support.mjs';
import assert from 'node:assert/strict';
import { mkdirSync, writeFileSync } from 'node:fs';
import { homedir, tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, describe, test } from 'node:test';
import { pathToFileURL } from 'node:url';
import { withoutMachinePaths } from '../../build/form/reason.mjs';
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

test('TC-form-check-crash-reason-01 a crash in node:fs is named by its error, with no stack line', () => {
  const { repo } = projectWithOrigin();
  mkdirSync(join(repo, 'vendor', 'lib'), { recursive: true });
  git(['update-index', '--add', '--cacheinfo', `160000,${git(['rev-parse', 'HEAD'], repo)},vendor/lib`], repo);
  git(['commit', '-q', '-m', 'Track the vendored library'], repo);
  git(['push', '-q', 'origin', 'main'], repo);
  const built = runBuild(specOf('go-cli'), repo);
  assert.equal(built.status, 0, built.stderr);

  const { run, result, pulls } = proposeWithPulls(repo);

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

const SPACED_ROOT = String.raw`C:\Users\John Smith\work\csv tidy`;
const CUTS = [
  [String.raw`Command failed: git -C c:/Users/John Smith/work/csv tidy rev-parse`, 'Command failed: git -C . rev-parse'],
  [String.raw`open 'C:\Users\John Smith\work\csv tidy\src\a b\x.go'`, "open 'src/a b/x.go'"],
  [String.raw`open 'C:\Users\John Smith\Desktop\other.txt'`, "open 'other.txt'"],
  [String.raw`load file:///C:/Users/John%20Smith/notes/y.mjs:3`, 'load y.mjs:3'],
  [String.raw`at /home/john/kit/x.mjs:3:4 (\\server\share\john\f.txt)`, 'at x.mjs:3:4 (f.txt)'],
  ['see https://github.com/example/csvtidy and node:fs:735', 'see https://github.com/example/csvtidy and node:fs:735'],
];

test('a root with spaces, a path outside every root and a text with no path are cut as the reason needs', () => {
  for (const [text, cut] of CUTS) assert.equal(withoutMachinePaths(text, SPACED_ROOT), cut);
});

const SPACED_HOMES = [String.raw`C:\Users\John Smith`, 'C:/Users/John Smith', '/home/John Smith'];

describe('TC-form-check-crash-reason-07 a home folder whose name holds a space is cut to ~', () => {
  for (const home of SPACED_HOMES) {
    test(`TC-form-check-crash-reason-07 ${home}`, () => {
      for (const [text, cut] of [[`open '${home}'`, "open '~'"], [`open ${home}`, 'open ~']]) {
        const form = withoutMachinePaths(text, SPACED_ROOT, home);

        assert.equal(form, cut);
        assert.doesNotMatch(form, /John|Smith/);
      }
    });
  }
});

const PUNCTUATION_CUTS = [
  [String.raw`open C:\Users\someone.`, String.raw`C:\Users\someone`, 'open ~.'],
  [String.raw`open C:\Users\someone,x`, String.raw`C:\Users\someone`, 'open ~,x'],
  ['open C:/Users/John Smith.', String.raw`C:\Users\John Smith`, 'open ~.'],
  ['open C:/Users/John Smith,x', String.raw`C:\Users\John Smith`, 'open ~,x'],
  [`open ${SPACED_ROOT}.`, '/home/someone', 'open ..'],
  [`open ${SPACED_ROOT}\\src\\x.go, then`, '/home/someone', 'open src/x.go, then'],
];

test('TC-form-check-crash-reason-08 sentence punctuation after a home or root path stays and the path is cut as without it', () => {
  for (const [text, home, cut] of PUNCTUATION_CUTS) assert.equal(withoutMachinePaths(text, SPACED_ROOT, home), cut);
});

test('TC-form-check-crash-reason-09 a file URL with a host leaves no drive path', () => {
  for (const host of ['localhost', 'server']) {
    const form = withoutMachinePaths(`load file://${host}/C:/Users/someone/x.mjs:3`, SPACED_ROOT, '/home/nobody');

    assert.equal(form, 'load x.mjs:3');
    assert.doesNotMatch(form, /[A-Za-z]:[\\/]|someone/);
  }
});

const UNUSUAL_CUTS = [
  ['//server/share/someone/f.txt', 'f.txt'],
  ['open:/home/someone/x.txt', 'open:x.txt'],
  ['</home/someone/x>', '<x>'],
];

test('TC-form-check-crash-reason-10 a forward-slash UNC path and a rooted path after a colon or an angle bracket are cut', () => {
  for (const [text, cut] of UNUSUAL_CUTS) assert.equal(withoutMachinePaths(text, SPACED_ROOT, '/home/nobody'), cut);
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
