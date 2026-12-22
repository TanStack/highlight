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
