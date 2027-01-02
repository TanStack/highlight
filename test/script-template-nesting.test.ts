import { expect, it } from 'vitest'
import { ts } from '../src/languages/ts'
import { tsx } from '../src/languages/tsx'

const host = { hasLanguage: () => false, tokenize: () => [] }

it.each([ts, tsx])('keeps $name template highlighting bounded', (language) => {
  const inner = 'return "innermost" 123 true f()'
  const innerRanges = (depth: number) => {
    let code = inner
    for (let level = 0; level < depth; level++) {
      code = '`prefix ${' + code + '} suffix`'
    }
    const start = code.indexOf(inner)
    const end = start + inner.length
    return language
      .tokenize(code, host)
      .filter((range) => range.start < end && range.end > start)
      .sort((a, b) => a.start - b.start)
      .map((range) => code.slice(range.start, range.end))
  }
  expect(innerRanges(64)).toEqual(['return', '"innermost"', '123', 'true', 'f'])
  expect(innerRanges(65)).toEqual([])
})

it.each([ts, tsx])('still highlights nested $name templates', (language) => {
  const code = 'const s = `a${`b${f(1)}c`}d`'
  const ranges = language.tokenize(code, host)
  const text = (className: string) =>
    ranges
      .filter((range) => range.className === className)
      .map(({ start, end }) => code.slice(start, end))
  expect(text('string')).toEqual(['`a', '`b', 'c`', 'd`'])
  expect(text('number')).toEqual(['1'])
  expect(text('function')).toEqual(['f'])
})

it.each([ts, tsx])('tokenizes very deep $name templates without throwing', (language) => {
  let nested = '1'
  for (let level = 0; level < 5000; level++) nested = '`${' + nested + '}`'
  expect(() => language.tokenize(nested, host)).not.toThrow()
  expect(() => language.tokenize('`${'.repeat(20000), host)).not.toThrow()
})

it('keeps JSX text inside template expressions plain', () => {
  const code = 'const a = `${<b>if return 1</b>}`'
  const text = code.indexOf('if return 1')
  expect(
    tsx
      .tokenize(code, host)
      .filter((range) => range.start < text + 11 && range.end > text),
  ).toEqual([])
})
