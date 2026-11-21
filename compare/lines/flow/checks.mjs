// The lines of the checks: the ones every change runs, the ones of each area with the dependency rule, the test case folders and the security paths.

import { close, command, listed, missing, overlaps, same, sameSet, spoken, without } from '../verdict.mjs';

const CONFIG = 'autopilot.config.json';

function always(reference, team) {
  const form = command(team.config.checks?.form?.run ?? []);
  const runs = (team.config.checks?.always ?? []).map(({ run }) => command(run));
  const value = listed([form, ...runs].filter(Boolean));
  const hasForm = form.includes('check-repo-form');
  const absent = without(reference.checks.always, runs);
  if (hasForm && absent.length === 0) return same(value);
  if (!hasForm && absent.length === reference.checks.always.length) return missing(value, 'neither the form check nor the checks of every change');
  return close(value, hasForm ? `${spoken(absent)} is not run` : 'no form check');
}

const headOf = (run) => run.split(' ').slice(0, 2).join(' ');

function areas(reference, team) {
  const teamAreas = team.config.checks?.areas ?? [];
  const value = listed(teamAreas.map((area) => `${area.label ?? area.folder} (${area.paths.join(', ')}): ${area.checks.map(({ run }) => headOf(command(run))).join(', ')}`));
  const gaps = [];
  const notes = [];
  for (const wanted of reference.checks.areas) {
    const matched = teamAreas.filter((area) => area.paths.some((path) => overlaps(path, wanted.paths[0])));
    if (matched.length === 0) {
      gaps.push(`no checks for ${wanted.paths[0]}`);
      continue;
    }
    const runs = matched.flatMap((area) => area.checks.map(({ run }) => command(run)));
    const absent = wanted.runs.filter((run) => !runs.some((given) => headOf(given) === headOf(run)));
    if (absent.length > 0) gaps.push(`${wanted.label} does not run ${spoken(absent.map(headOf))}`);
    if (wanted.runs.some((run) => !runs.includes(run))) notes.push(`${wanted.label} runs other words`);
    if (!matched.some((area) => sameSet(area.paths, wanted.paths))) notes.push(`${wanted.label} covers ${listed(matched.flatMap((area) => area.paths))}`);
  }
  const dependencies = team.config.dependencies ?? [];
  for (const wanted of reference.checks.dependencies) {
    if (!dependencies.some((rule) => rule.folder === wanted.folder && sameSet(rule.files, wanted.files))) notes.push(`no dependency rule for ${spoken(wanted.files)}`);
  }
  if (gaps.length > 0) return missing(value, [...gaps, ...notes].join('; '));
  return notes.length > 0 ? close(value, notes.join('; ')) : same(value);
}

function testCaseFolders(reference, team) {
  const folders = team.config.testCases?.folders ?? [];
  const wanted = reference.checks.testCaseFolders;
  const value = listed(folders);
  const absent = without(wanted, folders);
  const extra = without(folders, wanted);
  if (absent.length === 0 && extra.length === 0) return same(value);
  if (wanted.length > 0 && absent.length === wanted.length) return missing(value, 'none of the folders');
  return close(value, [absent.length > 0 ? `lacks ${spoken(absent)}` : '', extra.length > 0 ? `adds ${spoken(extra)}` : ''].filter(Boolean).join('; '));
}

/** The team's security paths: the configuration's, or else the spec's, as names with their paths. */
function teamSecurity(team) {
  const given = team.config.securityPaths ?? [];
  if (given.length > 0) return given;
  return (team.spec?.securityPaths ?? []).map((item) => (typeof item === 'string' ? { name: item, paths: [] } : item));
}

function securityPaths(reference, team) {
  const entries = teamSecurity(team);
  const value = listed(entries.map(({ name, paths }) => `${name} (${paths.length === 0 ? 'no paths' : paths.join(' ')})`));
  const paths = entries.flatMap((entry) => entry.paths);
  const wanted = reference.checks.securityPaths;
  if (wanted.length === 0) return paths.length === 0 ? same(value) : close(value, 'adds paths the reference does not hold');
  const unmatched = wanted.filter((entry) => !entry.paths.some((path) => paths.some((given) => overlaps(given, path)))).map(({ name }) => name);
  if (unmatched.length === wanted.length) return missing(value, paths.length === 0 ? 'the security paths name no path' : 'no path overlaps a security path of the reference');
  return unmatched.length > 0 ? close(value, `no path for ${spoken(unmatched)}`) : same(value);
}

export const CHECK_LINES = [
  { id: 'L22', line: 'Always checks', category: 'checks', evidence: `${CONFIG} checks.form, checks.always`, judge: always },
  { id: 'L23', line: 'Area checks', category: 'checks', evidence: `${CONFIG} checks.areas, dependencies`, judge: areas },
  { id: 'L24', line: 'Test case folders', category: 'checks', evidence: `${CONFIG} testCases.folders`, judge: testCaseFolders },
  { id: 'L25', line: 'Security paths', category: 'checks', evidence: `${CONFIG} securityPaths, spec.securityPaths`, judge: securityPaths },
];
