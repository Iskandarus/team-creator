// Drives a real Claude Code CLI for the creator's dry runs: a throwaway repository with the skill linked in, the creator's turns, and a stand-in owner who answers from a run's answers.md.
// Every call loads the settings of the project alone and no MCP server, so the owner's skills, plugins and servers stay out of the run; a throwaway repository under the home folder still loads the owner's ~/.claude/CLAUDE.md through its parent folders.

import { execFileSync, spawnSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { appendFileSync, chmodSync, mkdirSync, readFileSync, symlinkSync, writeFileSync } from 'node:fs';
import { delimiter, join } from 'node:path';
import { fileURLToPath } from 'node:url';

export const CLONE = fileURLToPath(new URL('../../', import.meta.url));
const CREATOR = join(CLONE, 'creator');
const TURN_MS = 20 * 60 * 1000;
const CREATOR_TOOLS = ['Read', 'Glob', 'Grep', 'Write', 'Edit', 'Bash(git remote*)', 'Bash(git status*)', 'Bash(git log*)', 'Bash(git branch*)', 'Bash(git diff*)', 'Bash(git ls-files*)', 'Bash(git rev-parse*)', 'Bash(ls*)', 'Bash(cat *)', 'Bash(node *)'];

const ONLY_THE_PROJECT = ['--setting-sources', 'project', '--strict-mcp-config'];

export const git = (args, cwd) => execFileSync('git', args, { cwd, encoding: 'utf8' }).trim();

/** A git repository with the given files in one commit (or one empty commit), the skill linked in and hidden from git, and no remote. */
export function throwawayRepo(folder, files) {
  const repo = join(folder, 'project');
  execFileSync('git', ['init', '-q', '-b', 'main', repo]);
  for (const [key, value] of [['user.name', 'Dry Run Owner'], ['user.email', 'owner@example.com'], ['core.autocrlf', 'false']]) git(['config', key, value], repo);
  for (const [path, text] of Object.entries(files)) {
    mkdirSync(join(repo, path, '..'), { recursive: true });
    writeFileSync(join(repo, path), text);
  }
  git(['add', '-A'], repo);
  git(['commit', '-q', '--allow-empty', '-m', 'Start the project'], repo);
  mkdirSync(join(repo, '.claude', 'skills'), { recursive: true });
  symlinkSync(CREATOR, join(repo, '.claude', 'skills', 'autopilot-creator'), process.platform === 'win32' ? 'junction' : 'dir');
  appendFileSync(join(repo, '.git', 'info', 'exclude'), '.claude/skills/\n');
  return repo;
}

/** The environment of a dry run: no CLAUDE or AUTOPILOT variable of this shell, transcripts kept, and a gh that fails every call. */
export function dryRunEnvironment(folder) {
  const shims = join(folder, 'shims');
  mkdirSync(shims, { recursive: true });
  writeFileSync(join(shims, 'gh.cmd'), '@echo gh is not available in a dry run 1>&2\r\n@exit /b 1\r\n');
  writeFileSync(join(shims, 'gh'), '#!/bin/sh\necho "gh is not available in a dry run" >&2\nexit 1\n');
  chmodSync(join(shims, 'gh'), 0o755);
  const env = Object.fromEntries(Object.entries(process.env).filter(([name]) => !/^(CLAUDE|AUTOPILOT_)/i.test(name)));
  const pathKey = Object.keys(env).find((name) => name.toUpperCase() === 'PATH') ?? 'PATH';
  return { ...env, [pathKey]: `${shims}${delimiter}${env[pathKey]}`, CLAUDE_CODE_FORCE_SESSION_PERSISTENCE: '1' };
}

function claude(args, input, cwd, env) {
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

const standInPrompt = (answers, message) => [
  'You stand in for the owner of a software project in a test. A tool is asking you questions. Answer as the owner, using only the facts below; never invent technical facts the owner would not know.',
  'Answer every numbered question by its number, briefly, in plain words. Where the facts say something, say that, even when the question recommends another option. A question the facts do not answer gets the fallback the facts name.',
  'When the message shows a summary of the team and asks whether to build it, set go to true and reply with a short go; otherwise go is false.',
  'Reply with one JSON object only, no code fence: {"reply": "<your answer>", "go": true or false}.',
  '',
  '# The facts',
  answers,
  '',
  '# The message',
  message,
].join('\n');

/** The stand-in owner's answer to one creator message. */
export function standIn({ answers, message, folder, env }) {
  const { text, cost } = claude(['--model', 'haiku', '--tools', '', '--no-session-persistence'], standInPrompt(answers, message), folder, env);
  const json = text.slice(text.indexOf('{'), text.lastIndexOf('}') + 1);
  try {
    const parsed = JSON.parse(json);
    return { reply: String(parsed.reply), go: parsed.go === true, cost };
  } catch {
    return { reply: text.trim(), go: false, cost };
  }
}

export const answersOf = (run) => readFileSync(join(CREATOR, 'runs', run, 'answers.md'), 'utf8');

/** The state the creator must leave alone before the go. */
export const gitState = (repo) => ({ status: git(['status', '--porcelain'], repo), branches: git(['branch', '--list', '--format=%(refname:short)'], repo) });
