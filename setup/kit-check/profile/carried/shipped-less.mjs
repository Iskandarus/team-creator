// The shipped profile less what a kit lacks of it: the description of a version that carries none of its own.

import { lackOf } from '../../check.mjs';
import { CAPABILITIES, CORE, LACKS } from '../capabilities.mjs';

const holdsCore = (key, { commands, files }) => commands.length > 0 || (key !== 'start' && files.length > 0);

/** `profile` less each item the files `{kit, seeds}` do not hold, as `{profile, without}` with the items dropped, or `{missing}` with what a core capability left empty has lost. */
export function lessLacked(profile, { kit, seeds }) {
  const without = new Set();
  const missing = new Set();

  const held = (place, files = kit) => (item) => {
    const lack = lackOf(files, item);
    if (lack !== undefined) without.add(`${place}: ${lack}`);
    return lack === undefined;
  };

  function capability(key) {
    const whole = profile.capabilities[key];
    if (whole === LACKS) return LACKS;
    const before = without.size;
    const left = { ...whole, files: whole.files.filter(held(key)), commands: whole.commands.filter((command) => held(key)(command.held)) };
    if (CORE.includes(key) && !holdsCore(key, left)) [...without].slice(before).forEach((item) => missing.add(item));
    return left.files.length + left.commands.length === 0 ? LACKS : left;
  }

  const install = { ...profile.install, files: profile.install.files.filter(held('install')), seeds: profile.install.seeds.filter(held('install', seeds)) };
  const capabilities = Object.fromEntries(CAPABILITIES.map((key) => [key, capability(key)]));
  const beyond = profile.beyond.filter((part, index) => held(`beyond[${index}]`)(part.held));
  return missing.size > 0 ? { missing: [...missing] } : { profile: { ...profile, install, capabilities, beyond }, without: [...without] };
}
