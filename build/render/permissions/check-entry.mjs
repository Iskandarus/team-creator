// The entry that lets a team run a check of its project without asking: after the tool or the script it names, its exact line, or none (docs/build/team-settings.md).

import { hasCommands, isInterpreter, isKnown, isOtherRunner, isPowerShell, isScriptRuntime, nameOf, takesBareFile, wordsBeforeTool } from './programs.mjs';

const ASSIGNMENT = /^[A-Za-z_]\w*=/;
const PLAIN = /^[A-Za-z0-9_./=@,+-]+$/;
const UNSAFE_IN_PREFIX = /[\s*]/;
const EVAL_OPTION = /^--eval(?:=.*)?$/s;
const SHORT_CODE_OPTION = /^-[ce]$/;
const NODE_CODE = /^(?:-e|-p|-pe|--eval|--print)(?:=.*)?$/s;
const FROM_INPUT = /^(?:-$|\/(?:dev|proc)\/)/;
const RUN_ANY_CODE = ['code', 'pdb', 'runpy', 'timeit'];
const RUNTIME_CODE = { deno: ['eval', 'repl'], bun: ['exec', 'repl'] };
const ALWAYS_ASKED = ['cmd', 'xargs'];
const SHELL_WITHOUT_A_COMMAND = ['npx', 'npm', 'sudo', 'wsl'];

const isOption = (word) => /^[-+]/.test(word);
const isFile = (word = '') => /[./]/.test(word) && !isOption(word) && !FROM_INPUT.test(word);

const anyAfter = (words) => `Bash(${words.join(' ')} *)`;
const exactLine = (words) => (words.every((word) => PLAIN.test(word) && !FROM_INPUT.test(word)) ? `Bash(${words.join(' ')})` : null);

const isShortFor = (option, word) => word.length > 1 && option.startsWith(word.toLowerCase());
const isPowerShellCode = (word) => isShortFor('-command', word) || isShortFor('-encodedcommand', word) || word.toLowerCase() === '-ec';

function powerShellEntry(words) {
  const options = words.slice(1);
  const startsFile = isFile(options[0]) || (options.some((word) => word.toLowerCase() === '-file') && !options.some(isPowerShellCode));
  return startsFile ? exactLine(words) : null;
}

function toolEntry(words, before) {
  const tool = words[before];
  if (words[before - 1] === '-m' && RUN_ANY_CODE.includes(tool)) return null;
  return tool !== undefined && PLAIN.test(tool) && !isOption(tool) && !FROM_INPUT.test(tool) ? anyAfter(words.slice(0, before + 1)) : exactLine(words);
}

function interpreterEntry(words) {
  const [program, file] = words;
  if (isFile(file)) return PLAIN.test(file) ? anyAfter([program, file]) : null;
  return file !== undefined && !isOption(file) && takesBareFile(program) ? exactLine(words) : null;
}

const opensShell = (words, before) => SHELL_WITHOUT_A_COMMAND.includes(nameOf(words[0])) && words.slice(before).every(isOption);

/** The entry `words` get by their own program, whatever other program stands among the later ones. */
function ownEntry(words) {
  const [program, second] = words;
  const name = nameOf(program);
  if (ASSIGNMENT.test(program) || words.slice(0, 2).some((word) => UNSAFE_IN_PREFIX.test(word)) || ALWAYS_ASKED.includes(name)) return null;
  if (second !== undefined && (EVAL_OPTION.test(second) || FROM_INPUT.test(second))) return null;
  if (second !== undefined && SHORT_CODE_OPTION.test(second)) return isKnown(program) ? null : exactLine(words);
  if (isPowerShell(program)) return powerShellEntry(words);
  if (name === 'node' && second === '--test' && !words.some((word) => NODE_CODE.test(word))) return anyAfter([program, second]);
  const before = wordsBeforeTool(words);
  if ((before > 0 || isOtherRunner(words)) && opensShell(words, before || 1)) return null;
  if (before > 0) return toolEntry(words, before);
  if (isOtherRunner(words)) return exactLine(words);
  if (isInterpreter(program)) return interpreterEntry(words);
  if (isScriptRuntime(program) && (second === undefined || isOption(second) || RUNTIME_CODE[name].includes(second))) return null;
  if (hasCommands(program) && (second === undefined || isOption(second) || isKnown(second))) return exactLine(words);
  return anyAfter(words.slice(0, 2));
}

const startsOthers = (words) => wordsBeforeTool(words) > 0 || isOtherRunner(words) || (hasCommands(words[0]) && words.length > 1 && (isOption(words[1]) || isKnown(words[1])));

/** The lines that start at a program this rule knows among the later words, up to the first script file: what follows a file goes to the script. */
function linesInside(words) {
  const inside = [];
  for (let at = 1; at < words.length; at += 1) {
    if (!isKnown(words[at])) continue;
    inside.push(words.slice(at));
    if (isInterpreter(words[at]) && isFile(words[at + 1])) break;
  }
  return inside;
}

/** The entry for a check that runs `words`, or null for one Claude Code asks about. */
export function entryOf(words) {
  const inside = startsOthers(words) ? linesInside(words) : [];
  if (inside.length === 0) return ownEntry(words);
  return ownEntry(words) === null || inside.some((line) => ownEntry(line) === null) ? null : exactLine(words);
}
