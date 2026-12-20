// L066-json-marshal-options: json.marshal_with_options (DESIGN.md "Leaves"): json.marshal's encoding, laid out the way
// OPA v1.23.0 lays it out. The options object takes `pretty`, `prefix` and `indent` and nothing else. Naming a prefix
// or an indent turns the layout on by itself; an explicit `pretty` overrules both, so `{"pretty": false, "indent": "  "}`
// is still the compact text and `{}` is too. Pretty means Go's MarshalIndent with a tab unless told otherwise, and the
// prefix stands at the head of every line, the first one included (MarshalIndent leaves that one bare, OPA adds it).

import { operandError, operandOf } from '../core/operands.js';
import { defineBuiltin } from '../core/registry.js';
import { compareStrings, isArray, isBoolean, isObject, isSet, isString, typeName } from '../core/value.js';

const NAME = 'json.marshal_with_options';
const HTML_UNSAFE = new Set(['<', '>', '&', '\u2028', '\u2029']);

function quote(s) {
  let out = '';
  for (const ch of JSON.stringify(s)) {
    out += HTML_UNSAFE.has(ch) ? `\\u${ch.codePointAt(0).toString(16).padStart(4, '0')}` : ch;
  }
  return out;
}

// The compact text, as L065 writes it; a non-string object key is named by this text even in the pretty layout.
function compact(v) {
  if (isString(v)) return quote(v);
  if (isArray(v) || isSet(v)) return `[${(isSet(v) ? v.values() : v).map(compact).join(',')}]`;
  if (isObject(v)) {
    const named = v.entries().map(([k, x]) => [isString(k) ? k : compact(k), x]);
    named.sort((a, b) => compareStrings(a[0], b[0]));
    return `{${named.map(([k, x]) => `${quote(k)}:${compact(x)}`).join(',')}}`;
  }
  if (v === null || isBoolean(v)) return String(v);
  return v.text;
}

function laidOut(v, prefix, indent, depth) {
  const pad = prefix + indent.repeat(depth);
  const closingPad = prefix + indent.repeat(depth - 1);
  if (isArray(v) || isSet(v)) {
    const items = isSet(v) ? v.values() : v;
    if (items.length === 0) return '[]';
    const lines = items.map((x) => pad + laidOut(x, prefix, indent, depth + 1));
    return `[\n${lines.join(',\n')}\n${closingPad}]`;
  }
  if (isObject(v)) {
    if (v.size === 0) return '{}';
    const named = v.entries().map(([k, x]) => [isString(k) ? k : compact(k), x]);
    named.sort((a, b) => compareStrings(a[0], b[0]));
    const lines = named.map(([k, x]) => `${pad}${quote(k)}: ${laidOut(x, prefix, indent, depth + 1)}`);
    return `{\n${lines.join(',\n')}\n${closingPad}}`;
  }
  return compact(v);
}

// A key as OPA prints the term in its error: strings quoted plainly, composites in Rego's own spelling.
function shown(v) {
  if (isString(v)) return JSON.stringify(v);
  if (isArray(v)) return `[${v.map(shown).join(', ')}]`;
  if (isSet(v)) return `{${v.values().map(shown).join(', ')}}`;
  if (isObject(v)) return `{${v.entries().map(([k, x]) => `${shown(k)}: ${shown(x)}`).join(', ')}}`;
  if (v === null || isBoolean(v)) return String(v);
  return v.text;
}

// OPA walks the options in key order and reports the first thing it cannot read, naming that key's place in the walk.
function readOptions(opts) {
  operandOf(NAME, 2, opts, 'object');
  let prefix = '';
  let indent = '\t';
  let pretty;
  let implied = false;
  opts.entries().forEach(([key, value], at) => {
    if (!isString(key)) {
      throw operandError(NAME, 2, `failed to stringify key ${shown(key)} at index ${at}: operand ${at} must be string but got ${typeName(key)}`);
    }
    if (key === 'prefix' || key === 'indent') {
      if (!isString(value)) {
        const cast = `key ${shown(key)} failed cast to string: operand ${at} must be string but got ${typeName(value)}`;
        throw operandError(NAME, 2, cast);
      }
      if (key === 'prefix') prefix = value;
      else indent = value;
      implied = true;
    } else if (key === 'pretty') {
      if (!isBoolean(value)) throw operandError(NAME, 2, `key ${shown(key)} failed cast to bool`);
      pretty = value;
    } else {
      throw operandError(NAME, 2, `object contained unknown key ${shown(key)}`);
    }
  });
  return { prefix, indent, pretty: pretty ?? implied };
}

defineBuiltin(NAME, {
  fn: ([x, opts]) => {
    const { prefix, indent, pretty } = readOptions(opts);
    return pretty ? prefix + laidOut(x, prefix, indent, 1) : compact(x);
  },
});
