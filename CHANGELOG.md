# @tanstack/highlight

## 1.2.18

### Patch Changes

- 93982d2: Keep highlighting responsive for deeply nested JavaScript and TypeScript templates. Past 64 levels, leave the innermost expression plain. JSX text inside a template expression now stays plain, like other JSX text.

## 1.2.17

### Patch Changes

- 7c4adee: Skip braces inside interpolated template literals with clear boundaries when looking for the end of a JSX or TSX tag.

## 1.2.16

### Patch Changes

- c1fbaaf: Treat a slash after a keyword used as a property name, such as `obj.return / 2`, as division in JavaScript and TypeScript.

## 1.2.15

### Patch Changes

- 87c6ee6: Skip braces inside plain template strings and regex literals when bounding JSX and TSX attribute scans. Treat a slash after `++` or `--` as division.

## 1.2.14

### Patch Changes

- 187b195: Keep JSX and TSX highlighting responsive when unclosed attributes are followed by braces inside comments or strings.

## 1.2.13

### Patch Changes

- d546487: Keep JSX and TSX highlighting responsive when unclosed attributes are followed by braces after the last possible tag end.
- bfec923: Skip JSX and TSX tag scans when a tag attribute expression has no closing brace.
- a8ad7bb: Stop a run of unclosed JSX and TSX closing tags such as `a</a</` from taking exponential time to highlight.
- 56630d1: Keep CRLF line endings together after highlighted comments and between numbered or decorated lines.

## 1.2.12

### Patch Changes

- f23d29c: Add JSONL alias to JSON language definition
- 9c88155: Keep Swift string boundaries stable when regex instrumentation reenters tokenization.
- 9c88155: Recognize Swift macro declarations with short names while preserving identifiers and member calls.
- 1e75b89: Ignore non-integer character-range offsets (NaN, infinities, and fractions), plus empty or reversed ranges, so rendering preserves source text and valid annotations. Preserve arbitrary line-decoration data keys.

## 1.2.11

### Patch Changes

- 19df144: Render Markdown HAST directly from tokens to avoid allocating an intermediate render tree.

## 1.2.10

### Patch Changes

- 94fb0b2: Keep optional language scanners moving when regex instrumentation reenters tokenization.
- 4ca857c: Reduce temporary allocations when highlighting SCSS and LESS stylesheets.

## 1.2.9

### Patch Changes

- b32f26d: Scan YAML block scalar indentation without constructing prefix matches.

## 1.2.8

### Patch Changes

- b1891d2: Handle large template interpolations in JavaScript, TypeScript, JSX and TSX without exceeding the JavaScript argument limit.

## 1.2.7

### Patch Changes

- 08125a1: Handle large highlighted Markdown code fences without exceeding the JavaScript argument limit.

## 1.2.6

### Patch Changes

- 48c3f23: Avoid JavaScript argument-count limits when appending large embedded-language token results in markup.

## 1.2.5

### Patch Changes

- 01e5bf0: Avoid repeatedly scanning impossible tag endings in malformed markup while preserving comment, template and inner-tag recovery.

## 1.2.4

### Patch Changes

- 81b6d79: Use native newline search when rendering line numbers and line decorations, reducing the scan cost for long source lines while preserving line boundaries and escaping.

## 1.2.3

### Patch Changes

- c133368: Reduce repeated identifier scanning inside JavaScript and TypeScript object expressions.

## 1.2.2

### Patch Changes

- a52b8f6: Improve JavaScript and TypeScript highlighting speed for division-heavy code by bounding regex literal context checks.

## 1.2.1

### Patch Changes

- 57dc919: Reduce intermediate token-range and regular-expression allocations while preserving highlighting output.

  Use compact internal pattern records to reduce selective and all-language bundle sizes.

  Initialize optional-language tokenizers on first use to reduce unused startup work.

  Render decorated HTML directly while preserving the public render-node output.

  Reuse boundary edges and defer decoration sets until a slice overlaps a range.

  Reuse normalized internal attribute names and inline key formatting.

  Order eligible whole-word vocabulary alternatives to improve bundle compression.

  Reuse freshly owned lexical ranges to avoid intermediate copies and overlap scans.

  Compile proven case-sensitive word categories into one exact-word scanner while native insensitive imports retain their smaller backend.

  Retain only non-keyword classes after compiling the exact vocabulary.

  Release owned tokenizer construction state after successful initialization while preserving live generic options.

  Share the fixed nested-comment scanner across Rust, Kotlin, Swift and Dart, using direct delimiter runs and cached forward searches without match arrays.

  Keep fresh PHP lexical ranges owned while changing coordinate systems, avoiding intermediate range and array copies.

  Canonicalize ASCII spellings in case-insensitive Ada and Fortran vocabularies to reduce compressed bundle bytes.

## 1.2.0

### Minor Changes

- 36fc879: Add 40 independently importable language definitions, bringing the built-in registry to 79 including plaintext. Named language-barrel imports and direct language subpaths are checked for tree shaking. New definitions provide lightweight lexical coverage using shared scanning helpers and vendored Highlight.js vocabularies, without adding runtime dependencies. The full registry grows; existing selective language imports do not retain the new definitions.

  Serialize ordinary HTML blocks directly and avoid replacement work for text that needs no HTML escaping. Keep token output and decorated rendering unchanged. Measured local docs highlighting takes 20% less time in Node and 27% less in Bun for 73 additional gzip bytes in core.

  Preserve all existing language names and aliases, including `cmd` for `shell`. The new Windows Batch definition uses `batch`, `bat`, and `dos`.

## 1.1.0

### Minor Changes

- 49c2ba6: Add isolated Java, Kotlin, Rust, Ruby, C#, Dart, Lua, and Perl language definitions. Core and existing selective bundles are unchanged.
- 0b8d429: Add an isolated Swift language definition. Core and existing selective bundles are unchanged.

## 1.0.0

### Major Changes

- e125561: Release the stable 1.0 highlighting and adapter contracts. Correct JavaScript and TypeScript keyword property names while preserving switch defaults, accessors, strings, and comments. Validate installed package exports and bounded malformed input across supported Node runtimes, and document migration and compatibility guarantees.

## 0.1.0

### Minor Changes

- 6f0dd9c: Add isolated C++ and CMake language definitions with contextual strings and comments, C++ aliases and numeric literals, and CMake variables and generator expressions. Core and unrelated selective bundles are unchanged.
- Add an isolated Go language definition with the `golang` alias and isolated Gruvbox Dark and Light themes. Existing selective language bundles and the core are unchanged.
- 9ffa69e: Add an isolated PHP language definition with PHP tags, attributes, strings, heredoc/nowdoc, and optional HTML delegation. Core and unrelated selective bundles are unchanged.

## 0.0.11

### Patch Changes

- a1a39c2: Speed up highlighting and numbered blocks, avoid unused HTML rendering in Markdown adapters, and let root helper imports remove unused language code. Reduce the theme helper's size and fix embedded language scanning, captured token offsets, template regex literals, Windows diff annotations, and fence metadata. Preserve existing attributes and plugin data in Rehype output.
