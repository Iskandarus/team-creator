// The clouds a kit can run the heavy checks in and what the owner sets up for them, read as text from the kit's own pages: one page that names its cloud in the title, or a page per cloud.

const PAGE = '.claude/skills/autopilot/references/remote-checks.md';
const FOLDER = '.claude/skills/autopilot/references/clouds/';

/** The file and the folder of a kit that hold its pages on clouds, at their paths in a project. */
export const CLOUD_PATHS = [PAGE, FOLDER];
export const OWNERS_STEPS = 'What the owner sets up';

function sectionUnder(lines, heading) {
  const start = lines.indexOf(`## ${heading}`);
  if (start === -1) return '';
  const end = lines.findIndex((line, at) => at > start && line.startsWith('## '));
  return lines.slice(start + 1, end === -1 ? undefined : end).join('\n').trim();
}

/** The cloud of the page `file` whose title fits `title`, or null when its title names none or it holds no steps of the owner. */
function cloudOn(file, title, { entryOf }) {
  const lines = String(entryOf(file)?.bytes ?? '').replace(/\r\n/g, '\n').split('\n');
  const name = title.exec(lines.find((line) => line.startsWith('# ')) ?? '')?.[1].trim();
  const steps = sectionUnder(lines, OWNERS_STEPS);
  return name === undefined || steps === '' ? null : { name, steps, file };
}

const isPage = (path) => path.endsWith('.md') && !path.slice(FOLDER.length).includes('/');

function pagesIn(files) {
  const pages = files.pathsIn(FOLDER).filter(isPage).sort();
  return [cloudOn(PAGE, /^# Remote checks on (\S.*)$/, files), ...pages.map((page) => cloudOn(page, /^# (\S.*)$/, files))].filter((cloud) => cloud !== null);
}

/** The clouds of a kit, each as `{name, steps}`; `files` reads the kit by project paths, `entryOf` a path to its entry and `pathsIn` the paths under a folder. */
export const cloudsIn = (files) => pagesIn(files).map(({ name, steps }) => ({ name, steps }));

/** The paths of the pages that hold the owner's steps of those clouds, the one page on checks in the cloud when no page names any. */
export function ownersPages(files) {
  const pages = pagesIn(files).map(({ file }) => file);
  return pages.length === 0 ? [PAGE] : pages;
}
