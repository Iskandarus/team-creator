#!/usr/bin/env node
// The gate of the recorded runs: each run with a spec, a reference and a checklist is built again with the current build, on its recorded base files when it has them, and scored; no line may score lower than recorded, no team file may hold a stack word of the run, and the project's own files must stay as they are.
//   node compare/gate.mjs; exits 1 when a run scores lower or a team breaks its stack words or its kept files

import { execFileSync, spawnSync } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, realpathSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { RUNS as TABLE } from '../live/runs/table.mjs';
import { baseFindings, filesUnder, keptFindings } from './files/kept.mjs';
import { stackFindings, teamFilesOn } from './files/stack.mjs';
import { LINE_IDS } from './lines/index.mjs';
import { POINTS } from './lines/verdict.mjs';
import { keptOf, readReference, stackWordsOf } from './reference.mjs';
import { scoreTeam } from './score.mjs';
import { teamOn } from './team.mjs';
import { creatorTexts } from './texts.mjs';
import { shippedProfile } from '../setup/kit-check/profile/shipped.mjs';

const CREATOR = fileURLToPath(new URL('../', import.meta.url));
export const RUNS = join(CREATOR, 'runs');
export const BRANCH = 'creator/build-team';
export const BASE = 'base';
const RECORD = ['spec.json', 'reference.json', 'checklist.json'];

/** Every run folder, each marked scored when it holds a spec, a reference and a checklist, and live only otherwise. */
export function recordedRuns(folder = RUNS) {
  return readdirSync(folder).filter((name) => statSync(join(folder, name)).isDirectory()).sort().map((name) => ({ name, folder: join(folder, name), scored: RECORD.every((file) => existsSync(join(folder, name, file))) }));
}

function startCommit(repo, base) {
  const git = (args) => execFileSync('git', args, { cwd: repo, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
  git(['init', '-q', '-b', 'main']);
  for (const [key, value] of [['user.name', 'Gate Owner'], ['user.email', 'owner@example.com'], ['core.autocrlf', 'false']]) git(['config', key, value]);
  const files = base && existsSync(base) ? filesUnder(base) : [];
  for (const path of files) {
    mkdirSync(dirname(join(repo, path)), { recursive: true });
    copyFileSync(join(base, path), join(repo, path));
  }
  if (files.length > 0) git(['add', '-A']);
  git(['commit', '-q', '--allow-empty', '-m', 'Start the project']);
  return git;
}

/** `spec` with the owner's kit at the tag the creator pins when it names no kit, so a run is built on the same kit whatever the source has released since, and with no network. */
export const onPinnedKit = (spec) => (spec?.kit === undefined ? { ...spec, kit: { source: shippedProfile().source, ref: shippedProfile().pin.tag } } : spec);

/** The build and the propose steps of the current clone on a new repository holding the `base` files, if any, the spec on the pinned kit unless it names another: the team ends on `creator/build-team`. */
export function renderTeam(spec, folder, base = null) {
  const repo = join(folder, 'project');
  mkdirSync(repo, { recursive: true });
  const git = startCommit(repo, base);
  const specFile = join(folder, 'team-spec.json');
  writeFileSync(specFile, JSON.stringify(onPinnedKit(spec)));
  const built = spawnSync(process.execPath, [join(CREATOR, 'build', 'build.mjs'), '--spec', specFile, '--target', repo], { cwd: repo, encoding: 'utf8' });
  if (built.status !== 0) throw new Error(`the build refused the recorded spec: ${(built.stdout + built.stderr).trim().split('\n').at(-1)}`);
  spawnSync(process.execPath, [join(CREATOR, 'build', 'propose.mjs'), '--target', repo], { cwd: repo, encoding: 'utf8' });
  git(['rev-parse', '--verify', BRANCH]);
  return repo;
}

const readJson = (file) => JSON.parse(readFileSync(file, 'utf8'));

/** The stack words of the run named `name`: the run table's and its reference's. */
export const stackWords = (name, reference, table = TABLE) => [...(table[name]?.forbidden ?? []), ...stackWordsOf(reference)];

/** One recorded run built and scored again: the recorded and the new score, the lines that moved and those that went down, the stack words and kept files it breaks, and whether the creator texts changed since the run was recorded. */
export function regate(runFolder, { render = renderTeam, name = runFolder.split(/[\\/]/).at(-1), table = TABLE } = {}) {
  const recorded = readJson(join(runFolder, 'checklist.json'));
  const reference = readReference(join(runFolder, 'reference.json'), LINE_IDS);
  const base = join(runFolder, BASE);
  const folder = mkdtempSync(join(tmpdir(), 'creator-gate-'));
  try {
    const repo = render(readJson(join(runFolder, 'spec.json')), folder, existsSync(base) ? base : null);
    const now = scoreTeam(reference, teamOn(repo, BRANCH));
    const moved = now.lines.flatMap((line) => {
      const before = recorded.lines.find(({ id }) => id === line.id);
      return before && POINTS[line.verdict] !== POINTS[before.verdict] ? [{ id: line.id, from: before.verdict, to: line.verdict, note: line.note }] : [];
    });
    const down = moved.filter(({ from, to }) => POINTS[to] < POINTS[from]).map(({ id, from, to }) => ({ id, from, to }));
    const stack = stackFindings(teamFilesOn(repo, BRANCH), stackWords(name, reference, table));
    const kept = [...keptFindings(repo, { branch: BRANCH, kept: keptOf(reference) }), ...(existsSync(base) ? baseFindings(repo, BRANCH, base) : [])];
    const ok = down.length === 0 && now.score >= recorded.score && stack.length === 0 && kept.length === 0;
    const said = ok ? '' : [...down.map(({ id, from, to }) => `${id} ${to} < ${from}`), ...stack.map((finding) => `stack ${finding}`), ...kept, `score ${now.score}, recorded ${recorded.score}`].join('; ');
    return { recorded: recorded.score, score: now.score, moved, down, stack, kept, ok, said, liveDue: recorded.creatorTexts !== creatorTexts() };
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
    console.log(`${run.name}: ${result.ok ? 'kept' : 'lower'}, score ${result.score} (recorded ${result.recorded})${result.said ? `: ${result.said}` : ''}${result.liveDue ? '; SKILL.md, guide.md or references/ changed since the run was recorded, and a live run is made when a task names it' : ''}`);
  }
  return failed ? 1 : 0;
}

if (process.argv[1] && realpathSync(resolve(process.argv[1])) === realpathSync(fileURLToPath(import.meta.url))) process.exitCode = main();
