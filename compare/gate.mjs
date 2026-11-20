#!/usr/bin/env node
// The gate of the recorded runs: each run with a spec, a reference and a checklist is built again with the current build and scored, and no line may score lower than recorded.
//   node creator/compare/gate.mjs; exits 1 when a run scores lower

import { execFileSync, spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, realpathSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { LINE_IDS } from './lines/index.mjs';
import { POINTS } from './lines/verdict.mjs';
import { readReference } from './reference.mjs';
import { scoreTeam } from './score.mjs';
import { teamOn } from './team.mjs';
import { creatorTexts } from './texts.mjs';

const CREATOR = fileURLToPath(new URL('../', import.meta.url));
export const RUNS = join(CREATOR, 'runs');
export const BRANCH = 'creator/build-team';
const RECORD = ['spec.json', 'reference.json', 'checklist.json'];

/** Every run folder, each marked scored when it holds a spec, a reference and a checklist, and live only otherwise. */
export function recordedRuns(folder = RUNS) {
  return readdirSync(folder).filter((name) => statSync(join(folder, name)).isDirectory()).sort().map((name) => ({ name, folder: join(folder, name), scored: RECORD.every((file) => existsSync(join(folder, name, file))) }));
}

/** The build and the propose steps of the current clone on a new repository: the team ends on `creator/build-team`. */
export function renderTeam(spec, folder) {
  const repo = join(folder, 'project');
  mkdirSync(repo, { recursive: true });
  const git = (args) => execFileSync('git', args, { cwd: repo, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
  git(['init', '-q', '-b', 'main']);
  for (const [key, value] of [['user.name', 'Gate Owner'], ['user.email', 'owner@example.com'], ['core.autocrlf', 'false']]) git(['config', key, value]);
  git(['commit', '-q', '--allow-empty', '-m', 'Start the project']);
  const specFile = join(folder, 'team-spec.json');
  writeFileSync(specFile, JSON.stringify(spec));
  const built = spawnSync(process.execPath, [join(CREATOR, 'build', 'build.mjs'), '--spec', specFile, '--target', repo], { cwd: repo, encoding: 'utf8' });
  if (built.status !== 0) throw new Error(`the build refused the recorded spec: ${(built.stdout + built.stderr).trim().split('\n').at(-1)}`);
  spawnSync(process.execPath, [join(CREATOR, 'build', 'propose.mjs'), '--target', repo], { cwd: repo, encoding: 'utf8' });
  git(['rev-parse', '--verify', BRANCH]);
  return repo;
}

const readJson = (file) => JSON.parse(readFileSync(file, 'utf8'));

/** One recorded run built and scored again: the recorded and the new score, the lines that went down, and whether the live runs are due. */
export function regate(runFolder, { render = renderTeam } = {}) {
  const recorded = readJson(join(runFolder, 'checklist.json'));
  const reference = readReference(join(runFolder, 'reference.json'), LINE_IDS);
  const folder = mkdtempSync(join(tmpdir(), 'creator-gate-'));
  try {
    const repo = render(readJson(join(runFolder, 'spec.json')), folder);
    const now = scoreTeam(reference, teamOn(repo, BRANCH));
    const down = now.lines.flatMap((line) => {
      const before = recorded.lines.find(({ id }) => id === line.id);
      return before && POINTS[line.verdict] < POINTS[before.verdict] ? [{ id: line.id, from: before.verdict, to: line.verdict }] : [];
    });
    const ok = down.length === 0 && now.score >= recorded.score;
    const said = ok ? '' : [...down.map(({ id, from, to }) => `${id} ${to} < ${from}`), `score ${now.score}, recorded ${recorded.score}`].join('; ');
    return { recorded: recorded.score, score: now.score, down, ok, said, liveDue: recorded.creatorTexts !== creatorTexts() };
  } finally {
    rmSync(folder, { recursive: true, force: true, maxRetries: 3 });
  }
}

function main() {
  let failed = false;
  for (const run of recordedRuns()) {
    if (!run.scored) {
      console.log(`${run.name}: live only`);
      continue;
    }
    const result = regate(run.folder);
    failed ||= !result.ok;
    console.log(`${run.name}: ${result.ok ? 'kept' : 'lower'}, score ${result.score} (recorded ${result.recorded})${result.said ? `: ${result.said}` : ''}${result.liveDue ? '; the live runs are due, since SKILL.md, guide.md or references/ changed' : ''}`);
  }
  return failed ? 1 : 0;
}

if (process.argv[1] && realpathSync(resolve(process.argv[1])) === realpathSync(fileURLToPath(import.meta.url))) process.exitCode = main();
