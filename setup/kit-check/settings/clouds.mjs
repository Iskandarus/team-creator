// The clouds a kit can run the heavy checks in and what the owner sets up for them, read as text from the kit's own file on them.

/** The file of a kit that names its cloud in its title, at its path in a project. */
export const CLOUDS_FILE = '.claude/skills/autopilot/references/remote-checks.md';
export const OWNERS_STEPS = 'What the owner sets up';

const TITLE = /^# Remote checks on (\S.*)$/;

function sectionUnder(lines, heading) {
  const start = lines.indexOf(`## ${heading}`);
  if (start === -1) return '';
  const end = lines.findIndex((line, at) => at > start && line.startsWith('## '));
  return lines.slice(start + 1, end === -1 ? undefined : end).join('\n').trim();
}

/** The clouds of a kit whose files `entryOf`, a reader of a path to its entry, gives, each as `{name, steps}`; none when the file is not there, its title names no cloud or it holds no steps. */
export function cloudsIn(entryOf) {
  const lines = String(entryOf(CLOUDS_FILE)?.bytes ?? '').replace(/\r\n/g, '\n').split('\n');
  const [, name] = TITLE.exec(lines.find((line) => line.startsWith('# ')) ?? '') ?? [];
  const steps = sectionUnder(lines, OWNERS_STEPS);
  return name === undefined || steps === '' ? [] : [{ name: name.trim(), steps }];
}
