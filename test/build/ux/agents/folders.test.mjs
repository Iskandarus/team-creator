import { projectWithOrigin, removeTempFolders } from '../../../support.mjs';
import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { statusOf } from '../../../setup/kit-check/named-kit.mjs';
import { buildOn } from '../../described-kit/support.mjs';
import { PROFILE_LINE, TEAM, UI, agentsWhere, countOf, lantern, rendered, sectionOf, skillsOf } from './support.mjs';

after(removeTempFolders);

const EVERY_UI_TEAM = ['test-designer', 'reviewer', 'qa-browser'];
const authorsWhere = (files, holds) => agentsWhere(files, holds).filter((name) => !EVERY_UI_TEAM.includes(name));

const SHELL = { folders: ['web/shell/'], title: 'shell engineer', description: 'Works in web/shell/ on the frame of the page', duties: 'the frame the page stands in', reason: 'the frame is a stack of its own' };
const withShell = () => ({ roles: { ...UI(lantern()).roles, shell: SHELL } });

const CHOSEN = [
  ['a folder inside a role', { folders: ['web/src/'] }, ['web'], 'Any change under `web/src/` counts as one.'],
  ['folders of two roles, one without its slash', { folders: ['web', 'docs/design/'] }, ['web', 'design'], 'Any change under `web/` or `docs/design/` counts as one.'],
  ['no folders', { folders: null }, ['web', 'ops', 'design'], undefined],
  ['the folder of a role with another role inside it', { folders: ['web/'], ...withShell() }, ['web'], 'Any change under `web/` counts as one.'],
  ['a folder both roles hold, the inner one closer', { folders: ['web/shell/views/'], ...withShell() }, ['shell'], 'Any change under `web/shell/views/` counts as one.'],
];

for (const [name, changes, authors, counted] of CHOSEN) {
  test(`TC-ux-in-agents-05 the authors of the UI are told by ${name}`, () => {
    const files = rendered(UI(lantern(), changes));

    assert.deepEqual(authorsWhere(files, (text) => countOf(text, PROFILE_LINE) === 1), authors);
    assert.deepEqual(authorsWhere(files, (text) => skillsOf(text) !== undefined), authors);
    const section = sectionOf(files.get(TEAM), 'UI tasks');
    assert.ok(section.includes('A UI task changes what people see or do on a screen.'), section);
    if (counted === undefined) assert.equal(files.get(TEAM).includes('counts as one'), false);
    else assert.ok(section.includes(counted), section);
  });
}

const REFUSED = [
  ['a folder of no role', ['mobile/'], 'team spec: ux.folders[0] lies in no folder of a role.'],
  ['a folder whose name only starts as a role folder does', ['website/'], 'team spec: ux.folders[0] lies in no folder of a role.'],
  ['a folder that holds the one of a role', ['web/', 'docs/'], 'team spec: ux.folders[1] lies in no folder of a role.'],
  ['an empty list', [], 'team spec: ux.folders must be a list that is not empty.'],
  ['a folder outside the project', ['../web'], 'team spec: ux.folders[0] must be a folder inside the project.'],
];

for (const [name, folders, line] of REFUSED) {
  test(`TC-ux-in-agents-05 the build refuses ${name} and writes nothing`, () => {
    const { repo } = projectWithOrigin();

    const run = buildOn(repo, UI(lantern(), { folders }));

    assert.deepEqual([run.status, run.stdout, run.stderr], [1, '', `${line}\n`]);
    assert.equal(statusOf(repo), '');
  });
}
