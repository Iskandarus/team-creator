import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { CLONE } from '../support.mjs';

export const PAGE = 'docs/ops/remote-checks.md';
export const LOCAL_CHECK = 'unit suite (this computer only)';
export const WHOLE_CHECK = 'unit suite';
export const IDLE_CHECK = 'paths outside the check of this computer';
export const pageText = () => readFileSync(join(CLONE, PAGE), 'utf8');
export const rawConfig = () => JSON.parse(readFileSync(join(CLONE, 'autopilot.config.json'), 'utf8'));
export const imageTag = (page) => /The tag is `([^`]+)`/.exec(page)?.[1];

export const suiteFolders = () => [...readFileSync(join(CLONE, 'scripts', 'test.mjs'), 'utf8').match(/\[((?:'[a-z]+',? ?)+)\]\.map/)[1].matchAll(/'([a-z]+)'/g)].map(([, folder]) => folder);

/** The cells of every table row of `page` whose first cell is a name in backticks, keyed by that name. */
export function rowsOf(page) {
  const rows = new Map();
  for (const line of page.split('\n')) {
    const cells = line.split('|').slice(1, -1).map((cell) => cell.trim());
    const name = /^`([^`]+)`$/.exec(cells[0] ?? '')?.[1];
    if (name) rows.set(name, cells.slice(1));
  }
  return rows;
}

export const listedFiles = (check) => check.run.slice(2);

/** What is wrong in the table of `page` against the configuration, each named by its check or file. */
export function tableProblems(page, config) {
  const rows = rowsOf(page);
  const checks = [...config.checks.always, ...config.checks.areas.flatMap((area) => area.checks)];
  const problems = [];
  const needRow = (name, reasonAt) => {
    const row = rows.get(name);
    if (!row) problems.push(`${name} has no row`);
    else if (!row[reasonAt]) problems.push(`${name} has no reason`);
  };
  needRow(config.checks.form.name, 2);
  for (const check of checks) {
    if (check.local && check.cheap) problems.push(`${check.name} has both marks`);
    if (check.local || check.cheap) needRow(check.name, 2);
  }
  for (const check of checks.filter((candidate) => candidate.local)) {
    for (const file of listedFiles(check)) needRow(file, 0);
  }
  return problems;
}
