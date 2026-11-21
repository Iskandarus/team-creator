#!/usr/bin/env node
// One live attempt of a named run of the creator: a fresh copy of the run's source in its starting state under the live root, the creator with the stand-in owner answering from the run's facts, then everything the attempt made moved into `<root>/<run>/attempt-<n>/` and scored, and the copy put back to its start.
//   node creator/live/attempt.mjs --run <name> --root <live root> [--source <clone>] [--model sonnet] [--max-turns 12]; exits 0 when the attempt passes the bar, 1 otherwise

import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { homedir, tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { Refusal } from '../build/branch.mjs';
import { proposalOf } from '../build/propose.mjs';
import { SpecError } from '../build/spec/fields.mjs';
import { insideHome, sourceCommit } from './rebuild/bare-copy.mjs';
import { memoryFiles } from './rebuild/probe.mjs';
import { BRANCH, CALL, turnsUntilGo } from './rebuild/run.mjs';
import { transcriptOf } from './rebuild/transcript.mjs';
import { attemptChecklist, checklistJson, checklistMarkdown } from './runs/checklist.mjs';
import { resetCopy, startingCopy } from './runs/copy.mjs';
import { hasBranch, moveSessions, moveSpec, moveTeam } from './runs/move.mjs';
import { RUNS, runNames } from './runs/table.mjs';
import { CLONE, creatorSession, dryRunEnvironment, git, gitState, linkSkill, standIn } from './session.mjs';

/** An attempt refused before anything is made, said in one line. */
export class AttemptRefusal extends Error {}

const firstLine = (text) => String(text).split('\n')[0];
const cloneName = () => CLONE.replace(/[\\/]$/, '').split(/[\\/]/).at(-1);

/** The number of the next attempt in a run's folder: one past the highest there. */
export function nextAttempt(runFolder) {
  const numbers = existsSync(runFolder) ? readdirSync(runFolder).map((name) => /^attempt-(\d+)$/.exec(name)).filter(Boolean).map(([, number]) => Number(number)) : [];
  return Math.max(0, ...numbers) + 1;
}

/** The run, its source and its live root, or the refusal of the first that does not hold. */
export function checkedInputs({ run: name, root, source, home = homedir(), table = RUNS }) {
  const run = table[name];
  if (!run) throw new AttemptRefusal(`unknown run ${name}; the runs are ${runNames(table).join(', ')}`);
  if (!root) throw new AttemptRefusal('no live root: pass --root <a folder outside the home folder>');
  if (insideHome(root, home)) throw new AttemptRefusal(`the run must live outside the home folder: ${root}`);
  const from = source ?? process.env[run.variable];
  if (!from) throw new AttemptRefusal(`no source for ${name}: pass --source <a clone of ${run.repository}> or set ${run.variable}`);
  try {
    sourceCommit(from, run.commit);
  } catch (error) {
    throw new AttemptRefusal(firstLine(error.message));
  }
  for (const file of ['answers.md', 'reference.json']) if (!existsSync(join(run.folder, file))) throw new AttemptRefusal(`the run ${name} has no ${file} in ${run.folder}`);
  return { run, source: resolve(from), root: resolve(root) };
}

function probesOf(repo, env, probe) {
  const control = mkdtempSync(join(tmpdir(), 'probe-'));
  try {
    return { control, found: { copy: probe({ cwd: repo, env }), control: probe({ cwd: control, env }) } };
  } finally {
    rmSync(control, { recursive: true, force: true });
  }
}

/** Why the copy holds no team branch: the propose step's refusal, read without changing the copy, or that it never ran. */
export function whyNoBranch(repo) {
  try {
    proposalOf(repo, 'main');
    return 'the creator did not run the propose step';
  } catch (error) {
    if (!(error instanceof Refusal) && !(error instanceof SpecError)) throw error;
    return error.message;
  }
}

function builtState(repo) {
  const branch = hasBranch(repo);
  return { branch, commits: branch ? Number(git(['rev-list', '--count', `main..${BRANCH}`], repo)) : 0, main: git(['rev-parse', 'main'], repo), branches: gitState(repo).branches };
}

function scoreInto(out, { run, number, repo, built, error }) {
  if (!built.branch) return { checklist: null, failure: error ?? `no ${BRANCH}: ${whyNoBranch(repo)}` };
  try {
    const checklist = attemptChecklist(run, repo, { forbidden: [cloneName()] });
    const named = { run: run.name, attempt: number };
    writeFileSync(join(out, 'checklist.json'), `${JSON.stringify(checklistJson(checklist, named), null, 2)}\n`);
    writeFileSync(join(out, 'checklist.md'), checklistMarkdown(checklist, named));
    return { checklist, failure: null };
  } catch (error) {
    return { checklist: null, failure: firstLine(error.message) };
  }
}

function recordInto(out, { run, number, repo, folder, home, model, call, probes, built, session, cost, error, turns }) {
  const folders = [[folder, '<copy>'], [CLONE.replace(/[\\/]$/, ''), '<creator clone>'], [home, '~']];
  const intro = `Attempt ${number} of the run ${run.name}: the creator's live run on a copy of ${run.repository} at ${run.commit.slice(0, 8)} holding ${run.state}, called as \`${call}\` (the Client level), with ${model} as the creator and haiku as the stand-in owner answering from answers.md; ${turns.length} turns. Typographic characters are replaced by keyboard ones and an issue-number hash by the word number; the copy's folder is shown as <copy>.`;
  writeFileSync(join(out, 'transcript.md'), transcriptOf({ title: `Transcript: ${run.name}, attempt ${number}`, intro, turns, folders }));
  writeFileSync(join(out, 'turns.json'), `${JSON.stringify({ run: run.name, attempt: number, session, model, cost, probes, error, built, turns }, null, 2)}\n`);
  const team = moveTeam(repo, out);
  const spec = moveSpec(repo, out);
  const { checklist, failure } = scoreInto(out, { run, number, repo, built, error });
  if (failure) writeFileSync(join(out, 'checklist-error.txt'), `${failure}\n`);
  return { team, spec, checklist, failure };
}

function indexed(runFolder, entry) {
  const file = join(runFolder, 'attempts.json');
  const entries = existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) : [];
  writeFileSync(file, `${JSON.stringify([...entries.filter(({ attempt }) => attempt !== entry.attempt), entry], null, 2)}\n`);
}

/** Runs one attempt of the run named `run` and answers what it made, where it went and how it scored. */
export function attempt({ run: name, root: given, source: from, home = homedir(), table = RUNS, creator = creatorSession, owner = standIn, probe = memoryFiles, model = 'sonnet', maxTurns = 12, call = CALL }) {
  const { run, source, root } = checkedInputs({ run: name, root: given, source: from, home, table });
  const runFolder = join(root, run.name);
  const number = nextAttempt(runFolder);
  const out = join(runFolder, `attempt-${number}`);
  const { repo, folder, start } = startingCopy(run, { source, root, home });
  mkdirSync(out, { recursive: true });
  linkSkill(repo);
  const env = dryRunEnvironment(folder, { forcePersistence: false });
  const { control, found: probes } = probesOf(repo, env, probe);
  const initial = { ...gitState(repo), main: start };
  const turns = [];
  let session = null;
  let cost = null;
  let error = null;
  try {
    const opened = creator({ repo, env, model });
    session = opened.id;
    ({ cost } = turnsUntilGo({ repo, env, folder, maxTurns, call, answers: readFileSync(join(run.folder, 'answers.md'), 'utf8'), session: opened, turns, owner }));
  } catch (thrown) {
    error = `the attempt stopped at turn ${turns.length + 1}: ${firstLine(thrown.message)}`;
  }
  const built = builtState(repo);
  let moved;
  try {
    moved = recordInto(out, { run, number, repo, folder, home, model, call, probes, built, session, cost, error, turns });
  } finally {
    moved = { ...moved, sessions: moveSessions([repo, folder, control], out, home) };
    resetCopy(repo, start);
  }
  const { team, spec, checklist, failure, sessions } = moved;
  const pass = checklist?.pass ?? false;
  const score = checklist?.scored.score ?? null;
  indexed(runFolder, { attempt: number, score, pass, failed: checklist === null, cause: failure ?? error });
  return { run: run.name, attempt: number, out, repo, folder, env, probes, initial, built, session, turns, cost, error, spec, team, sessions, checklist, failure, score, pass, failed: checklist === null };
}

const summaryOf = (result) => `${result.run} attempt ${result.attempt}: ${result.failed ? `failed, ${result.failure}` : `score ${result.score}, ${result.pass ? 'pass' : 'below the bar'}`}; the record is in ${result.out}`;

function main(args) {
  const option = (name) => (args.includes(name) ? args[args.indexOf(name) + 1] : undefined);
  if (!option('--run')) {
    console.error('usage: attempt.mjs --run <name> --root <live root> [--source <clone>] [--model <model>] [--max-turns <n>]');
    return 2;
  }
  try {
    const result = attempt({ run: option('--run'), root: option('--root'), source: option('--source'), model: option('--model') ?? 'sonnet', maxTurns: Number(option('--max-turns') ?? 12) });
    console.log(summaryOf(result));
    return result.pass ? 0 : 1;
  } catch (error) {
    if (!(error instanceof AttemptRefusal)) throw error;
    console.error(error.message);
    return 1;
  }
}

if (process.argv[1] && realpathSync(resolve(process.argv[1])) === realpathSync(fileURLToPath(import.meta.url))) process.exitCode = main(process.argv.slice(2));
