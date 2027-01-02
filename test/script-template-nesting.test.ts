import { expect, it } from 'vitest'
import { ts } from '../src/languages/ts'
import { tsx } from '../src/languages/tsx'

const host = { hasLanguage: () => false, tokenize: () => [] }

it.each([ts, tsx])('keeps $name template highlighting bounded', (language) => {
  const stringIsHighlighted = (depth: number) => {
    const inner = '"innermost"'
    let code = inner
    for (let level = 0; level < depth; level++) {
      code = '`prefix ${' + code + '} suffix`'
    }
    return language.tokenize(code, host).some(
      ({ start, end, className }) =>
        className === 'string' && code.slice(start, end) === inner,
    )
  }
  expect(stringIsHighlighted(64)).toBe(true)
  expect(stringIsHighlighted(65)).toBe(false)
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
