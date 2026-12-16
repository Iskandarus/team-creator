// The build of a team on github/spec-kit at the pin of specs/kits/spec-kit.json in a throwaway repository with no remote: the example profile checked against the real kit, the team built and proposed on a branch, and the setup stopped at the owner's go; nothing is pushed and no code of the kit runs.
// Needs CREATOR_KIT_LIVE=1 and git with read access to https://github.com/github/spec-kit; no gh sign-in, no claude CLI, no plan usage. A logging stand-in uvx is first on PATH.
// It proves: describe.mjs answers ok on the real kit with the example's has, lacks and beyond and the commit of the tag; the build exits 0 with kitCommit equal to that commit; creator/build-team names nothing the kit lacks; propose says "The project has no remote origin: the branch creator/build-team holds the team, ..."; after a local fast-forward of main, the setup exits 1 with the go line "The kit is installed by its own installer, which the setup runs only after the owner's go: <run>, at <tag> of https://github.com/github/spec-kit. ..." with main and the status unchanged and the uvx log empty; the temp folder is left as found. The facts are written to .scratch/kit-live/spec-kit.json for the issue.
//   CREATOR_KIT_LIVE=1 node --test live/kit/spec-kit.test.mjs

import '../../.kit/kit/scripts/autopilot/test/support/temp.mjs';
import assert from 'node:assert/strict';
import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { delimiter, join } from 'node:path';
import { after, test } from 'node:test';
import { CAPABILITIES, LACKS } from '../../setup/kit-check/profile/capabilities.mjs';
import { validProfile } from '../../setup/kit-check/profile/format.mjs';
import { BRANCH, branchFiles, exampleSpec, storedProfile } from '../../test/build/example-kits/support.mjs';
import { NAMES } from '../../test/build/kit-profile/names.mjs';
import { VARIANTS, deadLinks, scanFiles } from '../../test/build/kit-profile/support.mjs';
import { statusOf } from '../../test/setup/kit-check/named-kit.mjs';
import { lines, runNode, runSetup, setupEnvironment } from '../../test/setup/support.mjs';
import { CLONE, branchesOf, git, removeTempFolders, runBuild, runPropose, tempFolder } from '../../test/support.mjs';
import { PROJECT_FILES, loggedCalls, loggingStandIn, projectWithoutRemote, taggedCommit, writeFacts } from './steps.mjs';

const LIVE = process.env.CREATOR_KIT_LIVE === '1';
const SKIP = !LIVE && 'needs CREATOR_KIT_LIVE=1 and git read access to https://github.com/github/spec-kit';
const KIT = 'spec-kit';
const DESCRIBE = join(CLONE, 'setup', 'kit-check', 'describe.mjs');
const NO_REMOTE = `The project has no remote origin: the branch ${BRANCH} holds the team, and the owner pushes it and opens the pull request.`;

after(removeTempFolders);

/** The environment of every step: the stand-in gh, the logging uvx before it on PATH, git asking for nothing, and TEMP an empty folder of its own. */
function liveEnvironment() {
  const folder = tempFolder('kit-live-env-');
  const temp = join(folder, 'temp');
  const uvxLog = join(folder, 'uvx.log');
  mkdirSync(temp);
  const { env } = setupEnvironment();
  const path = `${loggingStandIn('uvx', uvxLog)}${delimiter}${env.PATH}`;
  return { env: { ...env, PATH: path, GIT_TERMINAL_PROMPT: '0', TEMP: temp, TMP: temp, TMPDIR: temp }, temp, uvxLog };
}

/** The draft profile in a folder of its own, as the creator keeps one in the session's scratchpad. */
function draftOf(profile) {
  const file = join(tempFolder('kit-live-draft-'), `${KIT}.json`);
  writeFileSync(file, `${JSON.stringify(profile, null, 2)}\n`);
  return file;
}

test('TC-unknown-kit-03 a team is built on github/spec-kit at the pin of its example profile, and the setup stops at the owner\'s go', { skip: SKIP }, async () => {
  process.env.GIT_TERMINAL_PROMPT = '0';
  const raw = storedProfile(KIT);
  const { source, install } = raw;
  const tag = raw.pin.tag;
  const commit = taggedCommit(source, tag);
  const { env, temp, uvxLog } = liveEnvironment();

  const draft = draftOf(raw);
  const described = runNode([DESCRIBE, '--profile', draft], CLONE);
  assert.equal(described.status, 0, described.stdout || described.stderr);
  const answer = JSON.parse(described.stdout);
  const lacks = CAPABILITIES.filter((key) => raw.capabilities[key] === LACKS);
  const expected = { ok: true, source, pin: { tag }, commit, has: CAPABILITIES.filter((key) => !lacks.includes(key)), lacks, beyond: raw.beyond.map(({ name }) => name) };
  assert.deepEqual(answer, expected);

  const repo = projectWithoutRemote();
  const built = runBuild(exampleSpec(JSON.parse(readFileSync(draft, 'utf8'))), repo, env);
  rmSync(draft);
  assert.equal(built.status, 0, built.stderr);
  assert.equal(JSON.parse(built.stdout).kitCommit, commit);
  assert.equal(existsSync(draft), false);

  const proposed = runPropose(repo, env);
  assert.equal(lines(proposed.stderr).at(-1), NO_REMOTE);
  const files = branchFiles(repo);
  const profile = validProfile(raw);
  const named = lacks.filter((key) => key in NAMES);
  assert.deepEqual(named.flatMap((key) => scanFiles(files, key, VARIANTS.bot, profile)), []);
  assert.deepEqual(named.flatMap((key) => NAMES[key].documents(VARIANTS.bot)).filter((path) => files.has(path)), []);
  assert.deepEqual(['autopilot.config.json', '.mcp.json'].filter((path) => files.has(path)), []);
  assert.deepEqual(deadLinks(files), []);

  git(['merge', '-q', '--ff-only', BRANCH], repo);
  git(['branch', '-q', '-D', BRANCH], repo);
  const main = git(['rev-parse', 'main'], repo);
  const status = statusOf(repo);
  const setup = await runSetup(repo, env);
  const go = `The kit is installed by its own installer, which the setup runs only after the owner's go: ${install.run}, at ${tag} of ${source}. Run the setup again with --run-installer once the owner says go; nothing was changed.`;
  assert.equal(setup.status, 1, setup.stdout);
  assert.equal(lines(setup.stderr).at(-1), go);
  assert.deepEqual([git(['rev-parse', 'main'], repo), statusOf(repo), branchesOf(repo)], [main, status, ['main']]);
  assert.deepEqual(loggedCalls(uvxLog), []);
  assert.deepEqual(readdirSync(temp), []);

  const team = git(['ls-tree', '-r', '--name-only', 'main'], repo).split('\n').filter((path) => !Object.hasOwn(PROJECT_FILES, path));
  writeFacts(KIT, { source, tag, commit, has: answer.has, lacks: answer.lacks, beyond: answer.beyond, kitCommit: commit, proposeLine: NO_REMOTE, team, setupLines: lines(setup.stdout), goLine: go, uvxCalls: 0 });
});
