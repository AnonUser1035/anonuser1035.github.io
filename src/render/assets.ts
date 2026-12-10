/**
 * Reads the stylesheets and client scripts and minifies them just enough to
 * inline. The CSS pass is regexes (the sources keep comment markers out of
 * strings); the JS pass is a small tokenizer that only removes comments and
 * spaces that don't matter, so it can't change what the code means.
 */
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const SRC = join(dirname(fileURLToPath(import.meta.url)), '..');
const read = (path: string) => readFileSync(join(SRC, path), 'utf8');

export function minifyCss(css: string): string {
  return css
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/\s+/g, ' ')
    .replace(/\s*([{};,>])\s*/g, '$1')
    .replace(/:\s+/g, ':')
    .replace(/\s*!important/g, '!important')
    .replace(/([\s:,(])0\.(\d)/g, '$1.$2')
    .replace(/;}/g, '}')
    .trim();
}

/** Words after which a slash starts a regular expression, not a division. */
const BEFORE_REGEX = new Set([
  'return',
  'typeof',
  'case',
  'in',
  'of',
  'void',
  'delete',
  'throw',
  'new',
  'else',
  'do',
]);

/**
 * Drops comments and the spaces that don't matter, one pass over the
 * source. Line breaks stay (one per run), so statements never run together,
 * and strings, templates and regular expressions are copied untouched.
 */
export function minifyJs(js: string): string {
  const word = /[\w$]/;
  let out = '';
  let i = 0;
  let gap = false; // whitespace seen since the last token
  let newline = false;
  let last = ''; // the last token, for telling a regex from a division

  const emit = (token: string) => {
    if (out && newline) out += '\n';
    else if (gap && out) {
      const a = out[out.length - 1];
      const b = token[0];
      if (
        (word.test(a) && word.test(b)) ||
        (/[+-]/.test(a) && a === b) ||
        (/\d/.test(a) && b === '.')
      ) {
        out += ' ';
      }
    }
    out += token;
    last = token;
    gap = false;
    newline = false;
  };

  while (i < js.length) {
    const c = js[i];
    if (c === '\n') {
      newline = true;
      gap = true;
      i += 1;
    } else if (/\s/.test(c)) {
      gap = true;
      i += 1;
    } else if (c === '/' && js[i + 1] === '/') {
      while (i < js.length && js[i] !== '\n') i += 1;
    } else if (c === '/' && js[i + 1] === '*') {
      const end = js.indexOf('*/', i + 2);
      if (/\n/.test(js.slice(i, end))) newline = true;
      gap = true;
      i = end + 2;
    } else if (c === '"' || c === "'" || c === '`') {
      let j = i + 1;
      let depth = 0; // ${ } nesting inside a template
      while (j < js.length && (js[j] !== c || depth > 0)) {
        if (js[j] === '\\') j += 1;
        else if (c === '`' && js[j] === '$' && js[j + 1] === '{') {
          depth += 1;
          j += 1;
        } else if (c === '`' && js[j] === '}' && depth > 0) depth -= 1;
        j += 1;
      }
      emit(js.slice(i, j + 1));
      i = j + 1;
    } else if ((c === '+' || c === '-') && js[i + 1] === c) {
      // One token, so a slash after `x++` reads as a division: a regex
      // can't follow `++` or `--`.
      emit(c + c);
      i += 2;
    } else if (
      c === '/' &&
      last !== '++' &&
      last !== '--' &&
      (last === '' ||
        (!/[\w$)\]}]$/.test(last) && !word.test(last[0])) ||
        BEFORE_REGEX.has(last))
    ) {
      let j = i + 1;
      let inClass = false;
      while (j < js.length && (js[j] !== '/' || inClass)) {
        if (js[j] === '\\') j += 1;
        else if (js[j] === '[') inClass = true;
        else if (js[j] === ']') inClass = false;
        j += 1;
      }
      j += 1;
      while (j < js.length && /[a-z]/.test(js[j])) j += 1; // flags
      emit(js.slice(i, j));
      i = j;
    } else if (word.test(c)) {
      let j = i + 1;
      while (j < js.length && word.test(js[j])) j += 1;
      emit(js.slice(i, j));
      i = j;
    } else {
      emit(c);
      i += 1;
    }
  }
  return out;
}

/** Stylesheets from src/styles, in order. */
export const styles = (names: string[]) =>
  minifyCss(names.map((name) => read(`styles/${name}.css`)).join('\n'));

/** Client scripts from src/client, in order, each its own IIFE. */
export const scripts = (names: string[]) =>
  names.map((name) => minifyJs(read(`client/${name}.js`))).join('\n');
