# L066-json-marshal-options: json.marshal_with_options

`json.marshal_with_options(x, opts)` writes `x` the way `json.marshal` does — numbers keep their text, sets become
arrays in set order, object keys become strings sorted by code point, strings escape as Go's HTML-safe encoder
escapes them — and lays it out as `opts` asks. The options object takes `pretty`, `prefix` and `indent` and nothing
else: an unknown key, a prefix or indent that is not a string, or a `pretty` that is not a boolean is an
`eval_type_error` in OPA's words.

Naming a prefix or an indent turns the layout on by itself, so `{"indent": "  "}` and `{"prefix": "JSON => "}` are
both pretty; an explicit `pretty` overrules that, so `{"pretty": false, "indent": "  "}` is still the compact text,
and so is `{}`. The layout is Go's MarshalIndent: a tab of indent unless one is named, `"key": value` in objects,
empty arrays and objects left as `[]` and `{}`. The prefix stands at the head of every line, the first one included —
MarshalIndent leaves that line bare and OPA puts the prefix there itself, so `[]` with a `---` prefix is `---[]`.

Tests: `test/L066-json-marshal-options.js` (expected outcomes are OPA v1.23.0's).
