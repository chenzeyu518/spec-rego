// L066-json-marshal-options: json.marshal_with_options (DESIGN.md "Leaves"). Expected outcomes are OPA v1.23.0's.

import assert from 'node:assert/strict';
import { test } from 'node:test';
import { rego } from '../src/index.js';

const marshal = (term, opts) =>
  JSON.parse(rego({ query: `json.marshal_with_options(${term}, ${opts})` }))[0].expressions[0].value;

test('no options, or pretty turned off, is the compact text', () => {
  assert.equal(marshal('[1, 2]', '{}'), '[1,2]');
  assert.equal(marshal('[1, 2]', '{"pretty": false, "prefix": "NO!", "indent": "BAD!"}'), '[1,2]');
  assert.equal(marshal('{"b": 1, "a": [1.50, {"z", "y"}]}', '{}'), '{"a":[1.50,["y","z"]],"b":1}');
});

test('pretty lays the value out with a tab unless an indent is named', () => {
  assert.equal(marshal('[1, [2]]', '{"pretty": true}'), '[\n\t1,\n\t[\n\t\t2\n\t]\n]');
  assert.equal(marshal('{"foo": "bar", "bar": "baz"}', '{"indent": "  "}'),
    '{\n  "bar": "baz",\n  "foo": "bar"\n}');
  assert.equal(marshal('[[[[[[[]]]]]]]', '{"indent": "    "}'),
    '[\n    [\n        [\n            [\n                [\n                    [\n                        []\n                    ]\n                ]\n            ]\n        ]\n    ]\n]');
  assert.equal(marshal('[1, [2]]', '{"pretty": true, "indent": ""}'), '[\n1,\n[\n2\n]\n]');
});

test('a prefix or an indent alone turns the layout on, and the prefix heads every line', () => {
  assert.equal(marshal('[1, 2]', '{"prefix": "JSON => "}'), 'JSON => [\nJSON => \t1,\nJSON => \t2\nJSON => ]');
  assert.equal(marshal('[]', '{"indent": "    ", "prefix": "---"}'), '---[]');
  assert.equal(marshal('{}', '{"prefix": "--"}'), '--{}');
  assert.equal(marshal('"x<y"', '{"prefix": "> "}'), '> "x\\u003cy"');
});

test('sets, non-string keys and number text follow json.marshal', () => {
  assert.equal(marshal('{{"a": 1}: {1, 2}, "b": {"c": null}}', '{"indent": " "}'),
    '{\n "b": {\n  "c": null\n },\n "{\\"a\\":1}": [\n  1,\n  2\n ]\n}');
  assert.equal(marshal('[1.50, 1e3]', '{"pretty": true}'), '[\n\t1.50,\n\t1e3\n]');
});

test('an option OPA cannot read is an eval_type_error in its words', () => {
  // Through input, so the options reach the builtin instead of stopping at the type checker.
  const bad = (opts, message) => assert.throws(
    () => rego({ query: 'json.marshal_with_options([], input)', input: opts, strict: true }),
    (e) => e.code === 'eval_type_error' && e.message === message);
  bad('{"indent": "    ", "include_winning_lottery_numbers": true}',
    'json.marshal_with_options: operand 2 object contained unknown key "include_winning_lottery_numbers"');
  bad('{"indent": 2}',
    'json.marshal_with_options: operand 2 key "indent" failed cast to string: operand 0 must be string but got number');
  bad('{"pretty": "yes"}', 'json.marshal_with_options: operand 2 key "pretty" failed cast to bool');
  bad('{"indent": "  ", "aaa": true}',
    'json.marshal_with_options: operand 2 object contained unknown key "aaa"');
});
