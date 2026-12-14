// The programs that start other programs or take code on their command line, by the name a word gives them.

const SHELLS = ['bash', 'sh', 'zsh', 'dash', 'ksh', 'fish', 'tcsh', 'csh', 'busybox'];
const BARE_FILE = ['node', 'python', 'py', 'ruby', 'perl', 'php'];
const INTERPRETERS = [...SHELLS, ...BARE_FILE, 'nodejs', 'tsx', 'ts-node', 'pythonw', 'pypy', 'lua', 'rscript', 'julia'];
const POWERSHELLS = ['pwsh', 'powershell'];
const SCRIPT_RUNTIMES = ['deno', 'bun'];

/** The modules of Python that run any code after `python -m`. */
export const MODULES_WITH_CODE = ['asyncio', 'code', 'cProfile', 'IPython', 'pdb', 'profile', 'runpy', 'timeit', 'trace'];

const NAME_A_TOOL = {
  npx: [],
  bunx: [],
  pnpx: [],
  uvx: [],
  npm: ['exec', 'x'],
  pnpm: ['exec', 'dlx'],
  yarn: ['exec', 'dlx'],
  bun: ['run', 'x'],
  deno: ['run', 'task'],
  dart: ['run'],
  go: ['run'],
  uv: ['run'],
  poetry: ['run'],
  pipenv: ['run'],
  pdm: ['run'],
  hatch: ['run'],
  rye: ['run'],
  pixi: ['run'],
  bundle: ['exec'],
  composer: ['exec'],
  python: ['-m'],
  pythonw: ['-m'],
  py: ['-m'],
  pypy: ['-m'],
};

const OTHER_RUNNERS = {
  ...Object.fromEntries(['pipx', 'env', 'cross-env', 'env-cmd', 'dotenv', 'concurrently', 'sudo', 'xargs', 'time', 'timeout', 'nice', 'nohup', 'wsl', 'corepack', 'stdbuf'].map((name) => [name, []])),
  uv: ['tool'],
  cargo: ['run'],
  dotnet: ['run', 'exec'],
  docker: ['run', 'exec'],
  podman: ['run', 'exec'],
  conda: ['run'],
  mise: ['exec', 'x'],
  devbox: ['run'],
  direnv: ['exec'],
  yarn: ['workspace'],
};

const WITH_COMMANDS = ['npm', 'pnpm', 'yarn', 'dart', 'go', 'cargo', 'uv', 'poetry', 'pipenv', 'pdm', 'hatch', 'rye', 'pixi', 'bundle', 'composer', 'dotnet', 'git', 'docker', 'podman', 'conda', 'mise', 'devbox', 'direnv', ...SCRIPT_RUNTIMES];

const KNOWN = new Set([...INTERPRETERS, ...POWERSHELLS, 'cmd', ...Object.keys(NAME_A_TOOL), ...Object.keys(OTHER_RUNNERS), ...WITH_COMMANDS]);

const PACKAGE_AT_VERSION = /^((?:@[^/@]+\/)?[^/@]+)@/;

/** The name of the program `word` starts: the last part of its path in lower case, without its extension and its version. */
export function nameOf(word) {
  const path = PACKAGE_AT_VERSION.exec(word)?.[1] ?? word;
  return path.split(/[\\/]/).at(-1).toLowerCase().replace(/(?<=.)@.*$/s, '').replace(/\.(?:exe|cmd|bat)$/, '').replace(/-?\d[\d.]*$/, '');
}

const wordsOf = (runners, [program, second]) => {
  const name = nameOf(program);
  if (!Object.hasOwn(runners, name)) return 0;
  if (runners[name].length === 0) return 1;
  return runners[name].includes(second) ? 2 : 0;
};

/** How many words a runner that names a tool takes before that tool, or 0 for any other line. */
export const wordsBeforeTool = (words) => wordsOf(NAME_A_TOOL, words);

export const isOtherRunner = (words) => wordsOf(OTHER_RUNNERS, words) > 0;

export const isInterpreter = (word) => INTERPRETERS.includes(nameOf(word));
export const takesBareFile = (word) => BARE_FILE.includes(nameOf(word));
export const isPowerShell = (word) => POWERSHELLS.includes(nameOf(word));
export const isScriptRuntime = (word) => SCRIPT_RUNTIMES.includes(nameOf(word));
export const hasCommands = (word) => WITH_COMMANDS.includes(nameOf(word));

/** Whether `word` names a program this list has a rule for. */
export const isKnown = (word) => KNOWN.has(nameOf(word));
