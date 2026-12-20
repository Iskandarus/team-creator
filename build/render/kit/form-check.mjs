// The commands of another kit's form check a team may run without asking: exact lines that can do nothing but start the kit's own file (references/setup/team-on-kit.md).

const PLAIN_WORD = /^[A-Za-z0-9_./=@,+-]+$/;
const BARRED_WORD = /^[-./]*(?:merge|push|force)\b/i;
const INTERPRETERS = ['node', 'python', 'python3'];
const SHELLS = ['bash', 'sh'];
const NODE_DEBUGGERS = ['inspect', 'debug'];

/** Whether every one of `words` is only letters, digits and the signs that mean nothing to a shell. */
export const arePlain = (words) => words.every((word) => PLAIN_WORD.test(word));

/** Whether the files of a kit installed this way stand in the project at the paths its profile names. */
export const standsInProject = ({ way }) => way === 'manifest' || way === 'copy';

const isPathForTheShell = (path) => path.includes('/') && !path.includes('=');

function startsHeld([first, second], path) {
  if (first === `./${path}`) return true;
  if (first === path) return isPathForTheShell(path);
  if (SHELLS.includes(first)) return second === path && path.includes('/');
  return INTERPRETERS.includes(first) && second === path && !(first === 'node' && NODE_DEBUGGERS.includes(path));
}

function isExact({ run, held }) {
  const words = run.split(' ');
  return held.kind !== 'folder' && arePlain(words) && !words.some((word) => BARRED_WORD.test(word)) && startsHeld(words, held.path);
}

/** The lines of `commands` a team may run exactly as written, for a kit installed by `install`; the rest are left to the owner's answer. */
export const exactLines = (commands, install) => (standsInProject(install) ? commands.filter(isExact).map(({ run }) => run) : []);
