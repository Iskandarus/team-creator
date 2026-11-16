// A small template language for the creator's Markdown templates: {{name}}, {{#if name}}...{{else}}...{{/if}}, {{#each name}}...{{/each}} and {{.}} for the item.

import { readFileSync } from 'node:fs';

const TAG = /{{\s*([#/]?)\s*([\w.-]+)(?:\s+([\w.]+))?\s*}}/g;
const STANDALONE = /^[ \t]*({{\s*(?:[#/]\w+|else)[^}]*}})[ \t]*\r?\n/gm;

export class TemplateError extends Error {}

function parse(source, name) {
  const root = { children: [] };
  const stack = [root];
  let at = 0;
  for (const match of source.matchAll(TAG)) {
    const top = stack[stack.length - 1];
    const sink = top.inElse ? top.otherwise : top.children;
    if (match.index > at) sink.push({ text: source.slice(at, match.index) });
    at = match.index + match[0].length;
    const [, sigil, word, argument] = match;
    if (sigil === '#') {
      const node = { block: word, path: argument, children: [], otherwise: null };
      sink.push(node);
      stack.push(node);
    } else if (sigil === '/') {
      if (top.block !== word) throw new TemplateError(`${name}: {{/${word}}} closes no {{#${word}}}`);
      stack.pop();
    } else if (word === 'else') {
      if (top.block !== 'if') throw new TemplateError(`${name}: {{else}} outside {{#if}}`);
      top.otherwise = [];
      top.inElse = true;
    } else {
      sink.push({ value: word });
    }
  }
  if (stack.length > 1) throw new TemplateError(`${name}: {{#${stack[stack.length - 1].block}}} is never closed`);
  if (at < source.length) root.children.push({ text: source.slice(at) });
  return root;
}

function lookup(scopes, path, name, strict = true) {
  if (path === '.') return scopes[scopes.length - 1];
  const [head, ...rest] = path.split('.');
  for (let index = scopes.length - 1; index >= 0; index -= 1) {
    const scope = scopes[index];
    if (scope !== null && typeof scope === 'object' && head in scope) return rest.reduce((value, key) => value?.[key], scope[head]);
  }
  if (strict) throw new TemplateError(`${name}: {{${path}}} has no value`);
  return undefined;
}

const truthy = (value) => (Array.isArray(value) ? value.length > 0 : Boolean(value));

function emit(nodes, scopes, name) {
  let out = '';
  for (const node of nodes) {
    if (node.text !== undefined) out += node.text;
    else if (node.value !== undefined) {
      const value = lookup(scopes, node.value, name);
      if (value === undefined || value === null || typeof value === 'object') throw new TemplateError(`${name}: {{${node.value}}} is not text`);
      out += String(value);
    } else if (node.block === 'if') {
      out += emit(truthy(lookup(scopes, node.path, name, false)) ? node.children : node.otherwise ?? [], scopes, name);
    } else if (node.block === 'each') {
      const items = lookup(scopes, node.path, name) ?? [];
      if (!Array.isArray(items)) throw new TemplateError(`${name}: {{#each ${node.path}}} is not a list`);
      for (const item of items) out += emit(node.children, [...scopes, item], name);
    } else throw new TemplateError(`${name}: {{#${node.block}}} is not a block`);
  }
  return out;
}

export function renderText(source, context, name = 'template') {
  const tree = parse(source.replace(/\r\n/g, '\n').replace(STANDALONE, '$1'), name);
  const text = emit(tree.children, [context], name);
  return `${text.replace(/\n{3,}/g, '\n\n').trimEnd()}\n`;
}

export const TEMPLATES = new URL('../../templates/', import.meta.url);

export const renderFile = (relative, context) => renderText(readFileSync(new URL(relative, TEMPLATES), 'utf8'), context, relative);
