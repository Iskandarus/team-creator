// A version of the owner's kit that ships agent files of its own by its manifest, with an installer of its own that lets exactly those in, built over whatever the pinned plan.mjs holds.

import { describedTree, versionDescription } from './support.mjs';

export const KIT_AGENT = '.claude/agents/autopilot-read-only.md';
export const KIT_HELPER = '.claude/agents/kit-helper.md';

/** The variable whose JSON, path to text, the stand-in's installer writes beside its manifest when a test sets it. */
export const EXTRA_WRITES = 'KIT_STAND_IN_EXTRA_WRITES';

const PLAN = 'kit/scripts/autopilot/kit/plan.mjs';
const PLAN_WITHOUT = 'plan-without-agents.mjs';

/** The text the stand-in ships at the agent file `path`. */
export const agentText = (path) => `---\nname: ${path.split('/').pop().replace(/\.md$/, '')}\ndescription: The kit's own agent\n---\n\nThe kit ships this agent.\n`;

/** The plan.mjs of the stand-in: the one it had, renamed, planning every kit file but `paths`, which it then writes where the project has other bytes or none, with the lock of every kit file and the extra writes a test asks for. */
const letInPlan = (paths) => `import { planInstall as planWithout } from './${PLAN_WITHOUT}';
import { LOCK_FILE, lockBytes, onDisk, sameContent } from './project.mjs';

export * from './${PLAN_WITHOUT}';

const LET_IN = new Set(${JSON.stringify(paths)});

export function planInstall(root, target) {
  const { fetched } = target;
  const plan = planWithout(root, { ...target, fetched: { ...fetched, kit: new Map([...fetched.kit].filter(([path]) => !LET_IN.has(path))) } });
  for (const [path, entry] of fetched.kit) {
    if (!LET_IN.has(path)) continue;
    const disk = onDisk(root, path);
    if (disk.kind === 'file' && sameContent(disk.bytes, entry.hash)) continue;
    plan.writes.push({ path, bytes: entry.bytes, executable: false });
    plan.report[disk.kind === 'file' ? 'replaced' : 'written'].push(path);
  }
  for (const [path, text] of Object.entries(JSON.parse(process.env.${EXTRA_WRITES} || '{}'))) plan.writes.push({ path, bytes: Buffer.from(text), executable: false });
  const files = Object.fromEntries([...fetched.kit].map(([path, entry]) => [path, entry.hash]));
  plan.writes = plan.writes.map((write) => (write.path === LOCK_FILE ? { ...write, bytes: lockBytes({ source: target.source, tag: target.tag, commit: fetched.commit, files }) } : write));
  return plan;
}
`;

/** Changes a kit tree to ship the agent files `paths` by its manifest and to let exactly those in by its own installer. */
export const withKitAgents = (paths) => (tree) => {
  for (const path of paths) tree.write(`kit/${path}`, agentText(path));
  tree.editManifest((manifest) => ({ ...manifest, files: [...manifest.files, ...paths] }));
  tree.write(`kit/scripts/autopilot/kit/${PLAN_WITHOUT}`, tree.read(PLAN));
  tree.write(PLAN, letInPlan(paths));
};

/** The tree of a version as v15 of the stand-ins, with the agent files `paths` its own installer lets in. */
export const agentsTree = (paths) => (tree) => {
  describedTree(versionDescription())(tree);
  withKitAgents(paths)(tree);
};
