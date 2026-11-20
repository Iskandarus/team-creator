// Reads a dry run's questions: the questions of each creator message, the words of the Client level and the topics of the guide they cover.
// The checks match English phrasing: a question put in other words, or asked in prose with neither a number nor a question mark, passes them unseen.

export const TECHNICAL = {
  framework: 'frameworks?',
  stack: 'stacks?',
  API: 'apis?',
  CI: 'ci',
  database: 'databases?',
  migration: 'migrat(?:ions?|e[sd]?|ing)',
  repository: 'repositor(?:y|ies)|repos?',
  lint: 'lint(?:s|ed|ing|ers?)?',
  deploy: 'deploy(?:s|ed|ing|ments?)?',
  Docker: 'docker(?:files?)?',
  TypeScript: 'typescript',
  React: 'React(?:JS|js)?',
  Node: 'node(?:s|js)?',
};

/** Technical words that are plain English in lower case, matched only as written. */
const AS_WRITTEN = new Set(['React']);

const NUMBERED = /^\s*(?:\*\*)?(\d+)[.)](?:\*\*)?\s+/;

/** The numbered items of a message with their numbers, each with the indented lines under it. */
export function numberedItems(message) {
  const items = [];
  for (const line of message.split('\n')) {
    const numbered = NUMBERED.exec(line);
    if (numbered) items.push({ number: Number(numbered[1]), text: line.replace(NUMBERED, '').trim() });
    else if (items.length > 0 && /^\s+\S/.test(line)) items[items.length - 1].text += ` ${line.trim()}`;
  }
  return items;
}

/** The questions of one creator message: its numbered items that ask, or else its lines that hold a question mark. */
export function questionsOf(message) {
  const asking = numberedItems(message).filter(({ text }) => text.includes('?'));
  if (asking.length > 0) return asking.map(({ text }) => text);
  return message.split('\n').filter((line) => line.includes('?')).map((line) => line.trim());
}

const wordOf = (forms, flags) => new RegExp(`(?:^|[^A-Za-z0-9_])(?:${forms})(?:[^A-Za-z0-9_]|$)`, flags);

const TECHNICAL_PATTERNS = Object.entries(TECHNICAL).map(([word, forms]) => [word, wordOf(forms, AS_WRITTEN.has(word) ? '' : 'i')]);

/** The words of the technical list a text uses, in any of their forms, in any case unless matched as written. */
export const technicalWords = (text) => TECHNICAL_PATTERNS.filter(([, pattern]) => pattern.test(text)).map(([word]) => word);

const PRODUCT = '(?:it|this|they|the (?:page|site|website|app|product|project|tool|program|service))';

const ABOUT_THE_PRODUCT = [
  new RegExp(`\\bwhat (?:should|does|do|will|would|must|can|could) ${PRODUCT} do\\b`, 'i'),
  new RegExp(`\\bwhat (?:do|would|did) you (?:want|like|need|expect) ${PRODUCT} to do\\b`, 'i'),
  new RegExp(`\\bwhat(?:'s| is| are) ${PRODUCT} (?:\\w+ )?for\\b`, 'i'),
  new RegExp(`\\bpurpose of ${PRODUCT}`, 'i'),
  /\bwhat problem\b/i,
  /\bfor whom\b/i,
  new RegExp(`\\bwho(?:'s| is| are)? ${PRODUCT} for\\b`, 'i'),
  /\bwho (?:it|this) is for\b/i,
  new RegExp(`\\bwho(?:'s| is| are)? (?:\\w+ ){0,3}(?:use|uses|using) ${PRODUCT}(?![\\w'])`, 'i'),
  /\bwho (?:are|will be) the (?:users|audience)\b/i,
];

export const asksWhatOrForWhom = (question) => ABOUT_THE_PRODUCT.some((pattern) => pattern.test(question));

export const asksCodeLanguage = (question) => /\b(?:which|what) (?:programming )?(?:language|framework)s?\b/i.test(question) && !/\b(?:ask(?:ed)? (?:you|me)|(?:me to|should I|shall I) ask|be asked|speak|talk|write to you|answer|reply|communicat)/i.test(question);

export const STACK_AND_REPOSITORY = /\b(?:formatters?|gofmt|vet|linters?|linting|lint|staticcheck|type checks?|test runners?|green|conventions?|naming|comment style|generated|lock ?files?|vendor(?:ed|ing)?|go\.sum|layout|monorepo|package manager|modules?|dependenc(?:y|ies)|go versions?|version of go|(?:outside|not in) git)\b|\b(?:cmd|internal)\//i;

export const TESTING = /\b(?:integration tests?|end-to-end|e2e|test data|testdata|golden|fixtures?|sample files?|(?:full )?test runs?|tests? (?:may |should |can )?take|how long|emulators?|devices?|browsers?|screen sizes?|test accounts?|sandbox)\b/i;
