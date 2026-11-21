// Drives a real Claude Code CLI for the creator's dry runs: a throwaway repository with the skill linked in, the creator's turns, and a stand-in owner who answers from a run's answers.md.
// Every call loads the settings of the project alone and no MCP server, so the owner's skills, plugins and servers stay out of the run; a throwaway repository under the home folder still loads the owner's ~/.claude/CLAUDE.md through its parent folders.

import { execFileSync, spawnSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { appendFileSync, chmodSync, existsSync, lstatSync, mkdirSync, readFileSync, rmSync, symlinkSync, unlinkSync, writeFileSync } from 'node:fs';
import { delimiter, join } from 'node:path';
import { fileURLToPath } from 'node:url';

export const CLONE = fileURLToPath(new URL('../../', import.meta.url));
const CREATOR = join(CLONE, 'creator');
const TURN_MS = 20 * 60 * 1000;
const CREATOR_TOOLS = ['Read', 'Glob', 'Grep', 'Write', 'Edit', 'Bash(git remote*)', 'Bash(git status*)', 'Bash(git log*)', 'Bash(git branch*)', 'Bash(git diff*)', 'Bash(git ls-files*)', 'Bash(git rev-parse*)', 'Bash(ls*)', 'Bash(cat *)', 'Bash(node *)'];

const ONLY_THE_PROJECT = ['--setting-sources', 'project', '--strict-mcp-config'];

export const git = (args, cwd) => execFileSync('git', args, { cwd, encoding: 'utf8' }).trim();

const SKILLS = ['.claude', 'skills'];
const LINK = 'autopilot-creator';
const HIDE = '/autopilot-creator\n/.gitignore\n';

/** Links the skill into `repo` and hides the link from git, also where the project's .gitignore lets git see .claude/skills/. */
export function linkSkill(repo) {
  const skills = join(repo, ...SKILLS);
  mkdirSync(skills, { recursive: true });
  symlinkSync(CREATOR, join(skills, LINK), process.platform === 'win32' ? 'junction' : 'dir');
  appendFileSync(join(repo, '.git', 'info', 'exclude'), '.claude/skills/\n');
  if (!existsSync(join(skills, '.gitignore'))) writeFileSync(join(skills, '.gitignore'), HIDE);
  return repo;
}

/** Removes the link of the skill from `repo`, never what it leads to, and the file that hid it. */
export function unlinkSkill(repo) {
  const skills = join(repo, ...SKILLS);
  if (lstatSync(join(skills, LINK), { throwIfNoEntry: false })) unlinkSync(join(skills, LINK));
  const hide = join(skills, '.gitignore');
  if (existsSync(hide) && readFileSync(hide, 'utf8') === HIDE) rmSync(hide);
}

/** A git repository named `name` with the given files in one commit (or one empty commit), the skill linked in and hidden from git, and no remote. */
export function throwawayRepo(folder, files, name = 'project') {
  const repo = join(folder, name);
  execFileSync('git', ['init', '-q', '-b', 'main', repo]);
  for (const [key, value] of [['user.name', 'Dry Run Owner'], ['user.email', 'owner@example.com'], ['core.autocrlf', 'false']]) git(['config', key, value], repo);
  for (const [path, text] of Object.entries(files)) {
    mkdirSync(join(repo, path, '..'), { recursive: true });
    writeFileSync(join(repo, path), text);
  }
  git(['add', '-A'], repo);
  git(['commit', '-q', '--allow-empty', '-m', 'Start the project'], repo);
  return linkSkill(repo);
}

/** Whether a variable of this shell stays out of a run: the CLI's and the autopilot's own, and the GitHub tokens. */
export const hidden = (name) => /^(CLAUDE|AUTOPILOT_)/i.test(name) || /^(GH_TOKEN|GITHUB_TOKEN|GH_ENTERPRISE_TOKEN)$/i.test(name);

/** The environment of a dry run: no hidden variable of this shell, transcripts kept (forced unless `forcePersistence` is false), and a gh that fails every call. */
export function dryRunEnvironment(folder, { forcePersistence = true } = {}) {
  const shims = join(folder, 'shims');
  mkdirSync(shims, { recursive: true });
  writeFileSync(join(shims, 'gh.cmd'), '@echo gh is not available in a dry run 1>&2\r\n@exit /b 1\r\n');
  writeFileSync(join(shims, 'gh'), '#!/bin/sh\necho "gh is not available in a dry run" >&2\nexit 1\n');
  chmodSync(join(shims, 'gh'), 0o755);
  const env = Object.fromEntries(Object.entries(process.env).filter(([name]) => !hidden(name)));
  const pathKey = Object.keys(env).find((name) => name.toUpperCase() === 'PATH') ?? 'PATH';
  return { ...env, [pathKey]: `${shims}${delimiter}${env[pathKey]}`, ...(forcePersistence ? { CLAUDE_CODE_FORCE_SESSION_PERSISTENCE: '1' } : {}) };
}

/** One `claude -p` call with the project's settings alone and no MCP server: its result text and cost. */
export function claude(args, input, cwd, env) {
  const result = spawnSync('claude', ['-p', '--output-format', 'json', ...ONLY_THE_PROJECT, ...args], { cwd, env, input, encoding: 'utf8', timeout: TURN_MS, windowsHide: true, maxBuffer: 1 << 26 });
  let parsed = null;
  try {
    parsed = JSON.parse(result.stdout);
  } catch {}
  if (!parsed) throw new Error(`claude gave no result (status ${result.status}): ${(result.stderr || result.error?.message || '').slice(-400)}`);
  return { text: parsed.result ?? '', cost: parsed.total_cost_usd ?? 0, error: parsed.is_error === true };
}

/** One creator session: the first call starts it, later calls resume it. */
export function creatorSession({ repo, env, model }) {
  const id = randomUUID();
  let started = false;
  return {
    id,
    turn(prompt) {
      const args = [...(started ? ['--resume', id] : ['--session-id', id]), '--model', model, '--allowedTools', ...CREATOR_TOOLS, '--disallowedTools', 'AskUserQuestion'];
      started = true;
      return claude(args, prompt, repo, env);
    },
  };
}

/** Whether the facts of a run carry IDs (F01, F02, ...) that the stand-in cites. */
export const citesFacts = (answers) => /^- F\d{2}\. /m.test(answers);

const CITE = 'End every numbered answer, without exception, with the IDs of the facts it uses in square brackets, as [F03] or [F03, F07]; write [fallback] only for a question, or a choice it offers, that no fact speaks to, after giving the fallback for it; a reply without numbered answers ends the same way.';

/** The prompt the stand-in owner answers one creator message with. */
export const standInPrompt = (answers, message) => [
  'You stand in for the owner of a software project in a test. A tool is asking you questions. Answer as the owner, using only the facts below; never invent technical facts the owner would not know.',
  'Answer every numbered question by its number, briefly, in plain words. Where the facts say something, say that, even when the question recommends another option. A question the facts do not answer gets the fallback the facts name.',
  'A question that asks whether a list is complete, or for anything else, is answered by what the facts name: say that is all, with no fallback; from a list to pick all that apply, pick what the facts support and leave the rest unpicked, with no fallback.',
  'Where a fact you use names folders, paths, files, commands, variables or titles, give every one of them word for word, never a summary of them: the tool builds from exactly what you name.',
  ...(citesFacts(answers) ? [CITE] : []),
  'When the message shows a summary of the team and asks whether to build it, set go to true and reply with a short go; otherwise go is false.',
  'Reply with one JSON object only, no code fence: {"reply": "<your answer>", "go": true or false}.',
  '',
  '# The facts',
  answers,
  '',
  '# The message',
  message,
].join('\n');

function replyOf(text) {
  try {
    const parsed = JSON.parse(text.slice(text.indexOf('{'), text.lastIndexOf('}') + 1));
    return { reply: String(parsed.reply), go: parsed.go === true };
  } catch {
    return null;
  }
}

/** The stand-in owner's answer to one creator message, asked once more when its reply is not the JSON it must give. */
export function standIn({ answers, message, folder, env, ask = claude }) {
  const prompt = standInPrompt(answers, message);
  const once = () => ask(['--model', 'haiku', '--tools', '', '--no-session-persistence'], prompt, folder, env);
  const first = once();
  const parsed = replyOf(first.text);
  if (parsed) return { ...parsed, cost: first.cost };
  const second = once();
  return { ...(replyOf(second.text) ?? { reply: second.text.trim(), go: false }), cost: first.cost + second.cost };
}

export const answersOf = (run) => readFileSync(join(CREATOR, 'runs', run, 'answers.md'), 'utf8');

/** The state the creator must leave alone before the go. */
export const gitState = (repo) => ({ status: git(['status', '--porcelain'], repo), branches: git(['branch', '--list', '--format=%(refname:short)'], repo) });
