// An offline word-overlap stand-in for the facts lookup of answers.md: it proves each recorded question has a sourced fact, not what the live stand-in reads.

const STOP = new Set(['the', 'and', 'that', 'this', 'with', 'from', 'what', 'which', 'should', 'does', 'have', 'there', 'when', 'your', 'are', 'for', 'its', 'any', 'only', 'them', 'they', 'then', 'also', 'must', 'will', 'into', 'than', 'beyond']);

/** The facts of an answers file: id, text and the source cited after "Source:". */
export function factsOf(markdown) {
  return [...markdown.matchAll(/^- (F\d{2})\. (.+)$/gm)].map(([, id, line]) => {
    const split = line.indexOf(' Source: ');
    return { id, text: split < 0 ? line : line.slice(0, split), source: split < 0 ? '' : line.slice(split + ' Source: '.length) };
  });
}

const wordsOf = (text) => new Set(text.toLowerCase().match(/[a-z_][a-z0-9_]{3,}/g)?.filter((word) => !STOP.has(word)) ?? []);

/** The fact whose words, rarer ones counting more, best match a question, or null when it shares fewer than two. */
export function factFor(question, facts) {
  const asked = wordsOf(question);
  const sets = facts.map((fact) => wordsOf(fact.text));
  const weight = (word) => Math.log(facts.length / sets.filter((set) => set.has(word)).length);
  const scored = facts.map((fact, index) => {
    const shared = [...sets[index]].filter((word) => asked.has(word));
    return { fact, count: shared.length, score: shared.reduce((sum, word) => sum + weight(word), 0) };
  }).sort((a, b) => b.score - a.score);
  return scored[0] && scored[0].count >= 2 ? scored[0].fact : null;
}

/** The quoted passages and the files a source names. */
export function sourceParts(source) {
  return {
    files: [...new Set(source.match(/CLAUDE\.md|docs\/[\w./-]+\.md/g) ?? [])],
    quotes: [...source.matchAll(/"([^"]{12,})"/g)].map(([, quote]) => quote),
  };
}
