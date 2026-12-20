// L066-json-marshal-options: json.marshal_with_options (DESIGN.md "Leaves"). The value is encoded the way
// json.marshal encodes it; the options object then decides the layout, following OPA v1.23.0. Only `pretty`,
// `prefix` and `indent` may appear. Giving a prefix or an indent switches the layout on by itself, while an
// explicit `pretty` wins over both, so `{}` and `{"pretty": false, "indent": "  "}` stay compact. Pretty is
// Go's MarshalIndent (tab unless an indent is named) with the prefix heading every line, the first included.

import { operandError, operandOf } from '../core/operands.js';
import { defineBuiltin } from '../core/registry.js';
import { compareStrings, isArray, isBoolean, isObject, isSet, isString, typeName } from '../core/value.js';

const NAME = 'json.marshal_with_options';

// Go's HTML-safe string form: JSON's own quoting, then <, >, & and the two line separators as \uXXXX.
const quoted = (s) => JSON.stringify(s).replace(/[<>&\u2028\u2029]/g,
  (ch) => `\\u${ch.charCodeAt(0).toString(16).padStart(4, '0')}`);

// The value as a small tree the renderer walks: a leaf already holding its final text, a list of child
// trees, or key/tree pairs with the keys already strings in code-point order. A non-string key is named
// by its compact JSON text, which is just the renderer with no layout.
function toTree(v) {
  if (isArray(v) || isSet(v)) return { items: (isSet(v) ? v.values() : v).map(toTree) };
  if (isObject(v)) {
    const pairs = v.entries().map(([k, x]) => [isString(k) ? k : render(toTree(k), null), toTree(x)]);
    pairs.sort((a, b) => compareStrings(a[0], b[0]));
    return { pairs };
  }
  if (isString(v)) return { text: quoted(v) };
  return { text: v === null || isBoolean(v) ? String(v) : v.text };
}

// With no layout the tree renders compact; with one, each child gets its own line at prefix + indent
// per level, empty containers stay `[]`/`{}`, and object entries read `"key": value`.
function render(node, layout, depth = 0) {
  if (node.text !== undefined) return node.text;
  const [open, close] = node.items ? ['[', ']'] : ['{', '}'];
  const children = node.items ?? node.pairs;
  if (children.length === 0) return open + close;
  const pad = layout ? layout.prefix + layout.indent.repeat(depth + 1) : '';
  const body = children.map((child) => {
    if (node.items) return pad + render(child, layout, depth + 1);
    return `${pad}${quoted(child[0])}:${layout ? ' ' : ''}${render(child[1], layout, depth + 1)}`;
  });
  if (!layout) return open + body.join(',') + close;
  return `${open}\n${body.join(',\n')}\n${layout.prefix}${layout.indent.repeat(depth)}${close}`;
}

// A key as OPA prints the term in its error: strings quoted plainly, composites in Rego's own spelling.
function shown(v) {
  if (isString(v)) return JSON.stringify(v);
  if (isArray(v) || isSet(v)) {
    const seq = isSet(v) ? v.values() : v;
    return `${isSet(v) ? '{' : '['}${seq.map(shown).join(', ')}${isSet(v) ? '}' : ']'}`;
  }
  if (isObject(v)) return `{${v.entries().map(([k, x]) => `${shown(k)}: ${shown(x)}`).join(', ')}}`;
  return v === null || isBoolean(v) ? String(v) : v.text;
}

// OPA walks the options in key order and reports the first thing it cannot read, naming that key's
// place in the walk.
function readOptions(opts) {
  operandOf(NAME, 2, opts, 'object');
  const out = { prefix: '', indent: '\t', pretty: null };
  let layoutNamed = false;
  const entries = opts.entries();
  for (let at = 0; at < entries.length; at += 1) {
    const [key, value] = entries[at];
    if (!isString(key)) {
      throw operandError(NAME, 2,
        `failed to stringify key ${shown(key)} at index ${at}: operand ${at} must be string but got ${typeName(key)}`);
    }
    if (key === 'pretty') {
      if (!isBoolean(value)) throw operandError(NAME, 2, `key ${shown(key)} failed cast to bool`);
      out.pretty = value;
    } else if (key === 'prefix' || key === 'indent') {
      if (!isString(value)) {
        throw operandError(NAME, 2,
          `key ${shown(key)} failed cast to string: operand ${at} must be string but got ${typeName(value)}`);
      }
      out[key] = value;
      layoutNamed = true;
    } else {
      throw operandError(NAME, 2, `object contained unknown key ${shown(key)}`);
    }
  }
  return { ...out, pretty: out.pretty ?? layoutNamed };
}

defineBuiltin(NAME, {
  fn: ([x, opts]) => {
    const layout = readOptions(opts);
    const tree = toTree(x);
    return layout.pretty ? layout.prefix + render(tree, layout) : render(tree, null);
  },
});
