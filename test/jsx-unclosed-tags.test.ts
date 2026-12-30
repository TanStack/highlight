import { expect, it } from 'vitest'
import { jsx } from '../src/languages/jsx'
import { tsx } from '../src/languages/tsx'

const host = { hasLanguage: () => false, tokenize: () => [] }

it.each([jsx, tsx])('scans a run of unclosed $name tags in linear time', (language) => {
  // Each `</` used to rescan the rest of the code, doubling the time per tag.
  const ranges = language.tokenize('a</'.repeat(10_000) + 'a>', host)
  expect(ranges.filter((range) => range.className === 'tag')).toHaveLength(1)
})

it.each([jsx, tsx])('still closes $name tags around `</` in strings and expressions', (language) => {
  const code = 'const z = <a b="</x>" c={"</"}>t</a>'
  const ranges = language.tokenize(code, host)
  expect(ranges.filter((range) => range.className === 'tag')).toHaveLength(2)
})

it.each([jsx, tsx])('keeps scanning when $name attribute expressions never close', (language) => {
  const code = '<A prop={'.repeat(10_000) + '>'
  const ranges = language.tokenize(code, host)
  expect(ranges.some((range) => range.className === 'tag')).toBe(false)
})

it.each([jsx, tsx])('keeps scanning when $name attribute expressions close only once', (language) => {
  for (const suffix of ['}', '/* } */']) {
    const ranges = language.tokenize('<A prop={'.repeat(10_000) + suffix, host)
    expect(ranges.some((range) => range.className === 'tag')).toBe(false)
  }
})

it.each([jsx, tsx])('ignores braces beyond the last possible $name tag end', (language) => {
  const code = 'const before = <Before />; const value = ' +
    '<A prop={'.repeat(10_000) + '/* ' + '}'.repeat(10_000) + ' */'
  const ranges = language.tokenize(code, host)
  const tags = ranges.filter((range) => range.className === 'tag')
  expect(tags.map(({ start, end }) => code.slice(start, end))).toEqual(['Before'])
})

it.each([jsx, tsx])('still highlights deeply nested $name attributes', (language) => {
  const depth = 300
  const code = 'const value = ' + '<A prop={'.repeat(depth) + 'null' + '} />'.repeat(depth)
  const ranges = language.tokenize(code, host)
  expect(ranges.filter((range) => range.className === 'tag')).toHaveLength(depth)
})

it.each([jsx, tsx])('highlights the closed half of partially closed $name nesting', (language) => {
  // Each failed outer tag used to rescan every inner tag, doubling the time per level.
  const depth = 100
  const code = 'const value = ' + '<A prop={'.repeat(depth) + 'null' + '} />'.repeat(depth / 2)
  const ranges = language.tokenize(code, host)
  expect(ranges.filter((range) => range.className === 'tag')).toHaveLength(depth / 2)
})

it.each([jsx, tsx])('skips braces inside comments and literals when bounding $name attributes', (language) => {
  const braces = '}'.repeat(10_000)
  const prefix = 'const before = <Before />; const broken = '
  for (const context of ['', '<Outer prop={() => ']) {
    for (const suffix of [`/* ${braces} */ >`, `"${braces}" >`, `'${braces}' >`, `\`${braces}\` >`, `/[${braces}]/ >`]) {
      const code = prefix + context + '<A prop={'.repeat(10_000) + suffix
      const ranges = language.tokenize(code, host)
      const tags = ranges.filter((range) => range.className === 'tag')
      expect(tags.map(({ start, end }) => code.slice(start, end))).toEqual(['Before'])
    }
  }
})

it.each([jsx, tsx])('preserves $name tags with multiline attributes and nested expressions', (language) => {
  const code = `const before = <Before />; const value = <Parent title="multi
line }" child={<Child value={/* } */ "}"}/>}/>;`
  const tags = language.tokenize(code, host).filter((range) => range.className === 'tag')
  tags.sort((left, right) => left.start - right.start)
  expect(tags.map(({ start, end }) => code.slice(start, end))).toEqual(['Before', 'Parent', 'Child'])
})

it.each([jsx, tsx])('preserves $name tags around templates, regexes and division', (language) => {
  const code = 'const value = <Parent text={`before } ${<Child />} after }`} pattern={/[}\\/]/} ratio={total / count} />'
  const ranges = language.tokenize(code, host)
  const tags = ranges.filter((range) => range.className === 'tag')
  tags.sort((left, right) => left.start - right.start)
  expect(tags.map(({ start, end }) => code.slice(start, end))).toEqual(['Parent', 'Child'])
})

it.each([jsx, tsx])('treats division after $name postfix updates as division', (language) => {
  const code = 'return <p><b x="{" c={i++ / 2}></b><i d={j-- / 3} /></p>'
  const ranges = language.tokenize(code, host)
  const tags = ranges.filter((range) => range.className === 'tag')
  tags.sort((left, right) => left.start - right.start)
  expect(tags.map(({ start, end }) => code.slice(start, end))).toEqual(['p', 'b', 'b', 'i', 'p'])
})

it.each([jsx, tsx])('keeps $name regexes after comments ending in ++', (language) => {
  const code = 'const patterns = [\n  // C++\n  /\\.cpp$/,\n]'
  const ranges = language.tokenize(code, host)
  const literals = ranges.filter((range) => range.className === 'literal')
  expect(literals.map(({ start, end }) => code.slice(start, end))).toEqual(['/\\.cpp$/'])
})

it.each([jsx, tsx])('keeps $name regexes after prefix updates', (language) => {
  for (const code of [
    'const value = ++/re/.lastIndex',
    'const value = a / --/re/.lastIndex',
    'if (ready) ++/re/.lastIndex',
    'if (ready) {} --/re/.lastIndex',
  ]) {
    const ranges = language.tokenize(code, host)
    const literals = ranges.filter((range) => range.className === 'literal')
    expect(literals.map(({ start, end }) => code.slice(start, end))).toEqual(['/re/'])
  }
})

it.each([jsx, tsx])('skips interpolated template braces when bounding incomplete $name attributes', (language) => {
  const prefix = 'const before = <Before />; const broken = '
  const template = '`prefix ${{ label: "}" }.label} ' + '}'.repeat(500) + '`'
  const code = prefix + '<A prop={'.repeat(500) + template + ' >'
  const tags = language.tokenize(code, host).filter((range) => range.className === 'tag')
  expect(tags.map(({ start, end }) => code.slice(start, end))).toEqual(['Before'])
})

it.each([jsx, tsx])('keeps $name tags around nested interpolated templates', (language) => {
  const code = 'const value = <Parent text={`before } ${`inner ${{ label: "}" }.label}`} after }`} child={<Child />} />'
  const tags = language.tokenize(code, host).filter((range) => range.className === 'tag')
  tags.sort((left, right) => left.start - right.start)
  expect(tags.map(({ start, end }) => code.slice(start, end))).toEqual(['Parent', 'Child'])
})
