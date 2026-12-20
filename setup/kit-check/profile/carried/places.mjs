// The places of a profile that name items of its kit, and what the files of a kit lack of them.

import { lackOf } from '../../check.mjs';
import { CAPABILITIES, itemsOf } from '../capabilities.mjs';
import { readItem } from '../items.mjs';
import { provedBy } from './settings.mjs';

/** The starting text of the kit's own configuration as an item, none when the profile names no such text. */
export const startingText = ({ config }) => (config.file?.from === undefined ? [] : [readItem(config.file.from)]);

/** Every place of `profile`, and of the `settings` of a description, that names items of the kit, in the order an answer lists them. */
export function placesOf({ install, capabilities, beyond }, settings = []) {
  return [
    { place: 'install', items: install.files },
    { place: 'install', items: install.seeds, seedsOnly: true },
    ...CAPABILITIES.map((key) => ({ place: key, items: [...itemsOf(capabilities[key]), ...(key === 'config' ? startingText(capabilities) : [])] })),
    ...beyond.map(({ held }, index) => ({ place: `beyond[${index}]`, items: [held] })),
    ...settings.map((setting, index) => ({ place: `settings[${index}]`, items: provedBy(setting) })),
  ];
}

/** The paths of the files whose bytes the check of `places` and a team on `profile` read. */
export const pathsToRead = ({ install, capabilities }, places) => [...places.flatMap(({ items }) => items).filter(({ name }) => name !== undefined), ...install.seeds, ...startingText(capabilities)].map(({ path }) => path);

/** What the files `{kit, seeds}` lack of `places`, one `<place>: <item>` for each, its place given by `nameOf`. */
export function missingOf(places, { kit, seeds }, nameOf = (place) => place) {
  const missing = places.flatMap(({ place, items, seedsOnly }) => items.map((item) => lackOf(seedsOnly ? seeds : kit, item)).filter((lack) => lack !== undefined).map((lack) => `${nameOf(place)}: ${lack}`));
  return [...new Set(missing)];
}
