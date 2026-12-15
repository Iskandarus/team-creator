// Loaded by NODE_OPTIONS into the setup of an unconfirmed-stop case: the stop of the installer's tree ends it as it would, then answers that a process of it was still running after the wait.

import { register } from 'node:module';
import { isMainThread } from 'node:worker_threads';

const TREE = '/setup/install/command/run/tree.mjs';

/** The stop module that runs the real one at `real`, which this hook passes, and answers that the tree did not end. */
const fakeOf = (real) => `import { stopTree as stop } from ${JSON.stringify(real)};
export * from ${JSON.stringify(real)};
export const stopTree = async (...args) => {
  await stop(...args);
  return false;
};
`;

/** Hands the setup the fake stop module in place of the real one. */
export async function resolve(specifier, context, next) {
  const found = await next(specifier, context);
  if (!found.url.endsWith(TREE)) return found;
  return { url: `data:text/javascript,${encodeURIComponent(fakeOf(`${found.url}?real`))}`, format: 'module', shortCircuit: true };
}

const onSetup = process.argv[1]?.replace(/\\/g, '/').endsWith('setup/setup.mjs');
if (isMainThread && onSetup) register(import.meta.url);
