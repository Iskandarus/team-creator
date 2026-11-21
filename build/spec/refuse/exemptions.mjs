// Refuses a docs-extension exemption by a folder wider than the one that holds the files it exempts, so the form check still sees the docs beside them.

import { refuse } from '../fields.mjs';

const DOCS_FORBIDDEN = ['.html', '.css', '.js'];

function commonFolder(files) {
  const [first, ...rest] = files.map((file) => file.split('/').slice(0, -1));
  let length = first.length;
  for (const parts of rest) {
    let same = 0;
    while (same < length && parts[same] === first[same]) same += 1;
    length = same;
  }
  return first.slice(0, length).map((part) => `${part}/`).join('');
}

/** Refuses the first exemption of `form` from `docs-extension` alone whose folder holds the HTML, CSS and JS files of `tracked` only in a narrower folder. */
export function refuseWideDocsExemptions(form, tracked) {
  const exemptions = Array.isArray(form?.exemptions) ? form.exemptions : [];
  for (const [index, exemption] of exemptions.entries()) {
    const { rules, path } = exemption ?? {};
    if (!Array.isArray(rules) || rules.length !== 1 || rules[0] !== 'docs-extension' || typeof path !== 'string' || !path.endsWith('/')) continue;
    const covered = tracked.filter((file) => file.startsWith(path) && DOCS_FORBIDDEN.some((extension) => file.endsWith(extension)));
    if (covered.length === 0) continue;
    const narrowest = commonFolder(covered);
    if (narrowest.length > path.length) refuse(`form.exemptions[${index}].path`, `is wider than ${narrowest}, the folder that holds the files it exempts: exempt that folder`);
  }
}
