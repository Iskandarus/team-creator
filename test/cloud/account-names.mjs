const KINDS = [
  ['registry address', /\b\d{12}\.dkr\.ecr\./],
  ['account ARN', /\barn:aws[\w-]*:[\w-]*:[\w-]*:\d{12}:/],
  ['subnet id', /\bsubnet-[0-9a-f]{8,17}\b/],
  ['security group id', /\bsg-[0-9a-f]{8,17}\b/],
  ['bucket', /\bs3:\/\/(?!<)[\w.-]+/],
];

export const kindsIn = (text) => KINDS.filter(([, pattern]) => pattern.test(text)).map(([kind]) => kind);

/** One line `<file>: <kind>` for each kind found in each file, never the match. */
export const findings = (files) => [...files].flatMap(([path, text]) => kindsIn(text).map((kind) => `${path}: ${kind}`));
