// A stand-in for gh on PATH: it logs each call to FAKE_GH_LOG and answers from a small model of the repository and its boards in FAKE_GH_STATE.

import { appendFileSync, existsSync, readFileSync, writeFileSync } from 'node:fs';

const args = process.argv.slice(2);
if (process.env.FAKE_GH_LOG) appendFileSync(process.env.FAKE_GH_LOG, `${args.join(' ')}\n`);
const file = process.env.FAKE_GH_STATE;
const model = existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) : {};
model.labels ??= ['bug', 'enhancement'];
model.projects ??= {};
model.issues ??= [];
model.pulls ??= [];
model.refuseTitles ??= [];
model.nextProject ??= 7;
model.nextId ??= 1;
const repository = process.env.GH_REPO ?? 'example/repository';

const flag = (name) => (args.includes(name) ? args[args.indexOf(name) + 1] : undefined);
const newId = (prefix) => `${prefix}_${model.nextId++}`;
const options = (names) => names.map((name) => ({ id: newId('OPT'), name }));

function answer(value) {
  writeFileSync(file, JSON.stringify(model, null, 2));
  if (value !== undefined) process.stdout.write(`${typeof value === 'string' ? value : JSON.stringify(value)}\n`);
  process.exit(0);
}

function refuse(line) {
  writeFileSync(file, JSON.stringify(model, null, 2));
  process.stderr.write(`${line}\n`);
  process.exit(1);
}

const input = args[0] === 'api' && args[1] === 'graphql' ? readFileSync(0, 'utf8') : '';

/** Refuses the call with the stderr of the first rule of `refusals` that matches its start and, for GraphQL, a text of its query; a rule with `times` refuses that many calls. */
function refuseByRule() {
  const call = args.join(' ');
  const rule = (model.refusals ?? []).find((candidate) => call.startsWith(candidate.call) && input.includes(candidate.query ?? '') && candidate.times !== 0);
  if (!rule) return;
  if (Number.isInteger(rule.times)) rule.times -= 1;
  refuse(rule.stderr);
}

refuseByRule();

const projectOf = (number) => model.projects[number] ?? refuse(`GraphQL: Could not resolve to a ProjectV2 with the number ${number}. (user.projectV2)`);
const projects = () => Object.values(model.projects);
const fieldById = (id) => projects().flatMap((project) => project.fields).find((field) => field.id === id);

function statusOf(project, item) {
  const field = project.fields.find((candidate) => candidate.name === 'Status');
  return field.options.find((option) => option.id === item.values[field.id])?.name;
}

function project([verb, number]) {
  if (verb === 'create') {
    const created = { number: model.nextProject++, owner: flag('--owner'), title: flag('--title'), links: [], items: [], views: [] };
    created.id = `PVT_${created.number}`;
    created.url = `https://github.com/users/${created.owner}/projects/${created.number}`;
    created.fields = [{ id: `STATUS_${created.number}`, name: 'Status', options: options(['Todo', 'In Progress', 'Done']) }];
    model.projects[created.number] = created;
    answer({ number: created.number, id: created.id });
  }
  const board = projectOf(number);
  if (verb === 'link') {
    board.links.push(flag('--repo'));
    answer('');
  }
  if (verb === 'view') answer({ id: board.id, number: board.number, title: board.title, url: board.url });
  if (verb === 'field-list') answer({ fields: board.fields.map(({ id, name, options: listed }) => ({ id, name, type: 'ProjectV2SingleSelectField', options: listed })), totalCount: board.fields.length });
  if (verb === 'item-list') answer({ items: board.items.map((item) => ({ id: item.id, status: statusOf(board, item), content: { type: 'Issue', number: item.number, url: item.url } })) });
  if (verb === 'item-add') {
    const url = flag('--url');
    let item = board.items.find((candidate) => candidate.url === url);
    if (!item) {
      item = { id: newId('PVTI'), url, number: Number(url.split('/').pop()), values: {} };
      board.items.push(item);
    }
    answer({ id: item.id });
  }
  refuse(`fake gh does not model project ${verb}`);
}

function itemEdit() {
  const item = projects().flatMap((board) => board.items).find((candidate) => candidate.id === flag('--id'));
  const field = fieldById(flag('--field-id'));
  if (!item || !field || !field.options.some((option) => option.id === flag('--single-select-option-id'))) refuse('an item, field or option that is not on the board');
  item.values[field.id] = flag('--single-select-option-id');
  answer('');
}

const itemById = (id) => projects().flatMap((board) => board.items).find((item) => item.id === id) ?? refuse(`no item ${id}`);

/** Writes a batch of card values; once `valueWritesLeft` of the model is 0 it refuses each batch, and `valueWrites` counts every batch it received. */
function writeValues(variables) {
  model.valueWrites = (model.valueWrites ?? 0) + 1;
  if (model.valueWritesLeft === 0) refuse('GraphQL: the stand-in refuses card value writes now');
  if (Number.isInteger(model.valueWritesLeft)) model.valueWritesLeft -= 1;
  const data = {};
  for (const key of Object.keys(variables).filter((name) => /^i\d+$/.test(name))) {
    const index = key.slice(1);
    itemById(variables[key]).values[variables.f] = variables[`o${index}`];
    data[`r${index}`] = { clientMutationId: null };
  }
  answer({ data });
}

function readValues(field) {
  const board = projects().find((candidate) => candidate.fields.some((owned) => owned.id === field.id));
  const valueOf = (item) => {
    const option = field.options.find((candidate) => candidate.id === item.values[field.id]);
    return option ? { name: option.name, optionId: option.id } : null;
  };
  const nodes = board.items.map((item) => ({ id: item.id, value: valueOf(item) }));
  answer({ data: { rateLimit: { remaining: 5000, resetAt: '2026-01-01T00:00:00Z' }, node: { options: field.options, project: { id: board.id, items: { nodes, pageInfo: { hasNextPage: false, endCursor: null } } } } } });
}

function graphql() {
  const { query, variables } = JSON.parse(input);
  if (query.includes('updateProjectV2ItemFieldValue(')) writeValues(variables);
  if (query.includes('fieldValueByName(')) readValues(fieldById(variables.id) ?? refuse('no such field'));
  if (query.includes('views(')) {
    const board = projects().find((candidate) => candidate.id === variables.p) ?? refuse('no such project');
    answer({ data: { node: { views: { nodes: board.views ?? [] } } } });
  }
  if (query.includes('createProjectV2Field(')) {
    const board = projects().find((candidate) => candidate.id === variables.p) ?? refuse('no such project');
    const field = { id: newId('FIELD'), name: variables.n, options: options(variables.o.map(({ name }) => name)) };
    board.fields.push(field);
    answer({ data: { createProjectV2Field: { projectV2Field: { id: field.id } } } });
  }
  if (query.includes('updateProjectV2Field(')) {
    const field = fieldById(variables.f) ?? refuse('no such field');
    field.options = options(variables.o.map(({ name }) => name));
    for (const item of projects().flatMap((board) => board.items)) delete item.values[field.id];
    model.rewrites = (model.rewrites ?? 0) + 1;
    answer({ data: { updateProjectV2Field: { projectV2Field: { id: field.id } } } });
  }
  refuse(`fake gh does not model the query ${query.slice(0, 60)}`);
}

function issue([verb]) {
  if (verb === 'list') answer(model.issues.map(({ number, title, url }) => ({ number, title, url })));
  if (verb === 'create') {
    const title = flag('--title');
    if (model.refuseTitles.includes(title)) refuse('HTTP 502: refused by the test');
    const number = model.issues.length + 1;
    const url = `https://github.com/${repository}/issues/${number}`;
    model.issues.push({ number, title, labels: [flag('--label')], body: readFileSync(flag('--body-file'), 'utf8'), url });
    answer(url);
  }
  refuse(`fake gh does not model issue ${verb}`);
}

const [group, ...rest] = args;
if (group === 'project' && rest[0] === 'item-edit') itemEdit();
if (group === 'project') project(rest);
if (group === 'api' && rest[0] === 'graphql') graphql();
if (group === 'issue') issue(rest);
if (group === 'repo' && rest[0] === 'view' && flag('--json') === 'projectsV2') {
  answer({ projectsV2: { Nodes: projects().filter((board) => board.links.includes(rest[1])).map(({ id, number, title, url }) => ({ id, number, title, url })) } });
}
if (group === 'label' && rest[0] === 'list') answer(model.labels.map((name) => ({ name })));
if (group === 'label' && rest[0] === 'create') {
  model.labels.push(rest[1]);
  answer('');
}
if (group === 'pr' && rest[0] === 'create') {
  model.pulls.push({ base: flag('--base'), head: flag('--head'), title: flag('--title'), body: readFileSync(flag('--body-file'), 'utf8') });
  answer(`https://github.com/${repository}/pull/${model.pulls.length}`);
}
refuse(`fake gh does not model ${args.join(' ')}`);
