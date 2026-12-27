// The files of docs/ux/ a project with a UI gets: its profile, the page of its learned rules and a page for each platform the kit declares no way to check.

import { renderFile } from '../template.mjs';
import { undeclared } from './tasks.mjs';

/** The UX profile of a project with a UI. */
export const UX_PROFILE = 'docs/ux/profile.md';

/** The UX rules a project has learned itself. */
export const UX_RULES_FILE = 'docs/ux/rules.md';

/** The folder of the pages on how the project checks a platform. */
export const UX_PLATFORMS = 'docs/ux/platforms/';

/** Whether `path` is where a team keeps one of the files of docs/ux/. */
export const isUxPath = (path) => [UX_PROFILE, UX_RULES_FILE].includes(path) || (path.startsWith(UX_PLATFORMS) && path.endsWith('.md'));

const profileText = ({ scenarios, ...ux }) => renderFile('ux-profile.md', { ...ux, scenarios: scenarios.map((text, index) => ({ number: index + 1, text })) });

/** The files of docs/ux/ for the UX answers `ux` of a valid spec on the kit value `kit`, as pairs of path and text; none without answers. */
export function uxFiles(ux, kit) {
  if (!ux) return [];
  const pages = undeclared(ux.platforms, kit).map((platform) => [`${UX_PLATFORMS}${platform}.md`, renderFile('ux-platform.md', { platform })]);
  return [[UX_PROFILE, profileText(ux)], [UX_RULES_FILE, renderFile('ux-rules.md', {})], ...pages];
}
