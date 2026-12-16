// The places of a project the team keeps its own files in: the folders and the files the build writes and the owner's local settings and notes, which no folder a kit is copied into may lie at, in or over.

/** The folders whose files are the team's. */
export const TEAM_FOLDERS = ['.claude/agents/', '.github/', '.github/issue_template/', 'docs/workflow/', 'docs/workflow/autopilot/', 'docs/ops/', 'docs/cases/'];

/** The files of the team outside those folders: the settings, the rules, the configuration, the records, the ignore rules and the owner's local settings and notes. */
const TEAM_FILES = ['.claude/settings.json', '.claude/settings.local.json', '.claude/CLAUDE.md', 'CLAUDE.local.md', '.claude/autopilot-team.lock.json', '.mcp.json', 'CLAUDE.md', 'autopilot.config.json', 'autopilot-kit.lock.json', '.gitignore'];

const PLACES = [...TEAM_FOLDERS, ...TEAM_FILES.map((file) => `${file}/`)].map((place) => place.toLowerCase());

/** Whether the folder `folder`, with a slash at its end, lies at, in or over a place of the team, compared case-folded. */
export function onTeamPlace(folder) {
  const folded = folder.toLowerCase();
  return PLACES.some((place) => folded.startsWith(place) || place.startsWith(folded));
}
