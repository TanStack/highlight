import type { TokenRange } from '../core.js'
import { collectPatternRanges, offsetRanges } from './patterns.js'

const keywords =
  'abstract|as|asserts|async|await|break|case|catch|class|const|continue|debugger|declare|default|delete|do|else|enum|export|extends|finally|for|from|function|get|if|implements|import|in|infer|instanceof|interface|is|keyof|let|module|namespace|new|of|override|package|private|protected|public|readonly|return|satisfies|set|static|super|switch|this|throw|try|type|typeof|using|var|while|with|yield'

const semanticPatterns = [
  [/(?<!\.)\.([A-Za-z_$][\w$]*)/g, 'property' as const, 1],

  [/@[A-Za-z_$][\w$]*/g, 'function' as const],
  [new RegExp(`\\b(?:${keywords})\\b`, 'g'), 'keyword' as const],
  [/\b(?:false|null|true|undefined|NaN|Infinity)\b/g, 'literal' as const],
  [/\b(?:0x[\da-f](?:_?[\da-f])*n?|0b[01](?:_?[01])*n?|0o[0-7](?:_?[0-7])*n?|\d(?:_?\d)*(?:\.\d(?:_?\d)*)?(?:e[+-]?\d(?:_?\d)*)?n?)\b/gi, 'number' as const],
  [/\bfunction\s*\*?\s*([A-Za-z_$][\w$]*)/g, 'function' as const, 1],
  [/(^|[^.A-Za-z0-9_$])([A-Za-z_$][\w$]*)(?=\s*\()/g, 'function' as const, 2],
  [/\b(?:Array|Record|Promise|Readonly|Set|Map|WeakMap|WeakSet|string|number|boolean|bigint|symbol|object|unknown|never|void|any|[A-Z][A-Za-z0-9_$]*)\b/g, 'type' as const],
] as const

// Template interpolations nest by recursion. Past this depth the inner code
// stays plain to keep tokenization bounded.
let templateDepth = 0

export function collectScriptRanges(
  code: string,
  jsx = false,
  jsxAtLineStart = false,
): Array<TokenRange> {
  if (templateDepth > 64) return []
  templateDepth++
  try {
    // Spans the semantic pass must skip: JSX text and template expressions,
    // which their own nested pass already handled or left plain.
    const occupied = new Uint8Array(code.length)
    const initial: Array<TokenRange> = []
    collectScriptInitialRanges(
      code,
      jsx,
      jsxAtLineStart,
      occupied,
      initial,
    )
    return collectPatternRanges(code, semanticPatterns, initial, occupied)
  } finally {
    templateDepth--
  }
}

function createJsxBraceScan(code: string, lastBrace: number) {
  // Skip complete literals with known boundaries. An ambiguous delimiter
  // ends the scan so we do not rule out a brace that could close a tag.
  const delimiters = /\/\/[^\n]*|\/\*[^]*?(?:\*\/|$)|(["'])(?:\\[^]|(?!\1)[^\\\n])*\1|`(?:\\[^]|\$(?!\{)|[^`\\$])*`|[}>/'"`]/g
  let start = -1
  let end = -1
  let brace = -1

  return (body: number) => {
    if (body >= start && body <= end) return brace
    start = body
    end = lastBrace
    brace = -1
    delimiters.lastIndex = body
    let match: RegExpExecArray | null
    while ((match = delimiters.exec(code)) && match.index <= lastBrace) {
      if (match[0] === '}') brace = match.index
      else if (match[0].length === 1) {
        const index = match.index
        if (
          match[0] === '/' &&
          code[index - 1] !== '<' &&
          code[index + 1] !== '>' &&
          isRegexStart(code, index, true)
        ) {
          const regexEnd = findRegexEnd(code, index)
          if (regexEnd > index + 1) {
            delimiters.lastIndex = regexEnd
            continue
          }
        }
        if (match[0] === '`') {
          const templateEnd = findUnambiguousTemplateEnd(code, index)
          if (templateEnd >= 0) {
            delimiters.lastIndex = templateEnd
            continue
          }
        }
        end = match.index
        brace = lastBrace
        break
      }
    }
    return brace
  }
}

// A brace in an interpolation cannot close the surrounding JSX attribute.
// Return to the regular scanner if a delimiter needs JSX or regex context.
function findUnambiguousTemplateEnd(code: string, start: number) {
  const depths = [0]
  let index = start + 1
  while (index < code.length) {
    const top = depths.length - 1
    const character = code[index]
    const next = code[index + 1]
    if (depths[top] === 0) {
      if (character === '\\') {
        index += 2
        continue
      }
      if (character === '`') {
        depths.pop()
        if (!depths.length) return index + 1
      } else if (character === '$' && next === '{') {
        depths[top] = 1
        index++
      }
    } else if (character === '`') {
      depths.push(0)
    } else if (character === '{') {
      depths[top]++
    } else if (character === '}') {
      depths[top]--
    } else if (character === '"' || character === "'") {
      const end = findQuotedEnd(code, index, character)
      if (end <= index + 1 || end >= code.length || code[end - 1] !== character) {
        return -1
      }
      index = end
      continue
    } else if (character === '/') {
      if (next === '/') {
        index += 2
        while (index < code.length && !/[\r\n\u2028\u2029]/.test(code[index])) {
          index++
        }
      } else if (next === '*') {
        const close = code.indexOf('*/', index + 2)
        if (close < 0) return -1
        index = close + 2
      } else {
        return -1
      }
      continue
    } else if (character === '<') {
      return -1
    }
    index++
  }
  return -1
}

function collectScriptInitialRanges(
  code: string,
  jsx: boolean,
  jsxAtLineStart: boolean,
  occupied: Uint8Array,
  ranges: Array<TokenRange>,
  index = 0,
  // A brace after the last possible tag end cannot close a tag attribute.
  limit = jsx ? code.lastIndexOf('}', code.lastIndexOf('>')) : -1,
  failed: Array<number> = [],
  braceScan = jsx ? createJsxBraceScan(code, limit) : undefined,
) {
  const tagBody = index > 0
  const objectBraces: Array<boolean> = []
  const expressions: Array<number> = []
  // Each open attribute expression needs its own later `}`.
  let jsxDepth = 0

  while (index < code.length) {
    const expression = expressions.at(-1)
    const inJsxText = jsxDepth > (expression || 0)
    const character = code[index]
    const next = code[index + 1]

    if (tagBody && character === '{') {
      if (index > limit) return -1
      limit = code.lastIndexOf('}', limit - 1)
    }

    if (inJsxText) {
      if (character === '{') {
        expressions.push(jsxDepth)
        index++
        continue
      }
      if (character !== '<') {
        const start = index
        while (index < code.length && code[index] !== '<' && code[index] !== '{') {
          index++
        }
        occupied.fill(1, start, index)
        continue
      }
    }

    if (tagBody && !expressions.length && !jsxDepth) {
      if (character === '>') return index
      // A closing tag cannot start between an opening tag's name and its `>`.
      if (character === '<' && next === '/') return -1
    }

    if (character === '/' && next === '/') {
      const end = findLineEnd(code, index + 2)
      ranges.push({ start: index, end, className: 'comment' })
      index = end
      continue
    }

    if (character === '/' && next === '*') {
      const close = code.indexOf('*/', index + 2)
      const end = close < 0 ? code.length : close + 2
      ranges.push({ start: index, end, className: 'comment' })
      index = end
      continue
    }

    if (character === "'" || character === '"') {
      const end = findQuotedEnd(
        code,
        index,
        character,
        tagBody && !expressions.length,
      )
      ranges.push({ start: index, end, className: 'string' })
      index = end
      continue
    }

    if (character === '`') {
      const start = index
      index = collectTemplateRanges(code, index, ranges, jsx, jsxAtLineStart)
      occupied.fill(1, start, index)
      continue
    }

    if (
      character === '/' &&
      !(jsx && code[index - 1] === '<') &&
      isRegexStart(code, index)
    ) {
      const end = findRegexEnd(code, index)
      if (end > index + 1) {
        ranges.push({ start: index, end, className: 'literal' })
        index = end
        continue
      }
    }

    if (character === '{') {
      const before = previousCodeIndex(code, index, ranges)
      let wordStart = before
      while (wordStart >= 0 && /[\w$]/.test(code[wordStart])) wordStart--
      const word = code.slice(wordStart + 1, before + 1)
      objectBraces.push(
        '=(:,['.includes(code[before] || '\0') ||
          /^(?:return|yield|const|let|var)$/.test(word),
      )
    } else if (character === '}') {
      objectBraces.pop()
    } else if (objectBraces.at(-1) && /[A-Za-z_$]/.test(character)) {
      let end = index + 1
      while (end < code.length && /[\w$]/.test(code[end])) end++
      const before = previousCodeIndex(code, index, ranges)
      if ('{,;'.includes(code[before] || '\0')) {
        const after = end + (code.slice(end).match(/^(?:\s|\/\*[\s\S]*?\*\/|\/\/[^\n]*(?:\n|$))*/)?.[0].length || 0)
        if (code[after] === ':') {
          ranges.push({ start: index, end, className: 'property' })
        }
      }
      // Identifier characters cannot contain a lexical delimiter.
      index = end
      continue
    }

    if (!jsx) {
      index++
      continue
    }

    if (
      !inJsxText &&
      character === '{' &&
      (expressions.length || tagBody)
    ) {
      expressions.push(expressions.length ? expression! : jsxDepth)
      index++
      continue
    }
    if (!inJsxText && expressions.length && character === '}') {
      expressions.pop()
      if (tagBody) limit = code.indexOf('}', limit + 1)
      index++
      continue
    }

    if (character !== '<') {
      index++
      continue
    }

    if (code.startsWith('</>', index)) {
      jsxDepth--
      index += 3
      continue
    }
    if (
      code.startsWith('<>', index) &&
      (inJsxText || isJsxStart(code, index, jsxAtLineStart))
    ) {
      jsxDepth++
      index += 2
      continue
    }

    const closing = next === '/'
    const nameStart = index + (closing ? 2 : 1)
    const nameMatch = /^[A-Za-z][\w:.-]*/.exec(code.slice(nameStart))
    if (
      !nameMatch ||
      (!closing &&
        !inJsxText &&
        !isJsxStart(code, index, jsxAtLineStart))
    ) {
      index++
      continue
    }

    const body = nameStart + nameMatch[0].length
    const childLimit = body <= limit ? Math.min(limit, braceScan!(body)) : limit
    if (failed[body] === childLimit) {
      index++
      continue
    }
    const end = collectScriptInitialRanges(
      code,
      true,
      jsxAtLineStart,
      occupied,
      ranges,
      body,
      childLimit,
      failed,
      braceScan,
    )
    if (end < 0) failed[body] = childLimit
    if (end < 0 || isTypeParameter(code, index, end, closing)) {
      index++
      continue
    }

    ranges.push({
      start: nameStart,
      end: body,
      className: 'tag',
    })

    if (!closing) {
      collectJsxAttributes(code, body, end, ranges)
    }
    const selfClosing = /\/\s*$/.test(code.slice(nameStart, end))
    if (closing) jsxDepth--
    else if (!selfClosing) jsxDepth++
    index = end + 1
  }

  return -1
}

function collectTemplateRanges(
  code: string,
  start: number,
  ranges: Array<TokenRange>,
  jsx: boolean,
  jsxAtLineStart: boolean,
) {
  let segmentStart = start
  let index = start + 1

  while (index < code.length) {
    if (code[index] === '\\') {
      index += 2
      continue
    }

    if (code[index] === '`') {
      ranges.push({ start: segmentStart, end: index + 1, className: 'string' })
      return index + 1
    }

    if (code[index] === '$' && code[index + 1] === '{') {
      if (segmentStart < index) {
        ranges.push({ start: segmentStart, end: index, className: 'string' })
      }
      ranges.push({ start: index, end: index + 2, className: 'operator' })

      const end = findInterpolationEnd(code, index + 2)
      const expressionEnd = end < 0 ? code.length : end
      const expression = code.slice(index + 2, expressionEnd)
      for (const range of offsetRanges(
        collectScriptRanges(expression, jsx, jsxAtLineStart),
        index + 2,
      )) ranges.push(range)

      if (end < 0) return code.length
      ranges.push({ start: end, end: end + 1, className: 'operator' })
      index = end + 1
      segmentStart = index
      continue
    }

    index++
  }

  if (segmentStart < code.length) {
    ranges.push({ start: segmentStart, end: code.length, className: 'string' })
  }
  return code.length
}

function findInterpolationEnd(code: string, start: number) {
  // Nested templates keep their outer brace depths here instead of on the
  // call stack.
  const outer: Array<number> = []
  let depth = 1
  let index = start

  while (index < code.length) {
    const character = code[index]
    const next = code[index + 1]

    if (character === "'" || character === '"') {
      index = findQuotedEnd(code, index, character)
      continue
    }
    if (character === '`' || (character === '}' && depth === 1 && outer.length)) {
      if (character === '}') depth = outer.pop()!
      index = skipTemplateText(code, index + 1)
      if (code[index - 1] === '{') {
        outer.push(depth)
        depth = 1
      }
      continue
    }
    if (character === '/' && next === '/') {
      index = findLineEnd(code, index + 2)
      continue
    }
    if (character === '/' && next === '*') {
      const close = code.indexOf('*/', index + 2)
      index = close < 0 ? code.length : close + 2
      continue
    }
    if (character === '/' && isRegexStart(code, index)) {
      index = findRegexEnd(code, index)
      continue
    }
    if (character === '{') depth++
    if (character === '}' && --depth === 0) return index
    index++
  }

  return -1
}

// Returns the index after the closing backtick or after the next `${`.
function skipTemplateText(code: string, index: number) {
  while (index < code.length) {
    if (code[index] === '\\') index += 2
    else if (code[index] === '`') return index + 1
    else if (code[index] === '$' && code[index + 1] === '{') return index + 2
    else index++
  }
  return code.length
}

function collectJsxAttributes(
  code: string,
  start: number,
  end: number,
  ranges: Array<TokenRange>,
) {
  const source = code.slice(start, end)
  const regex = /\s([:@A-Za-z_$][\w$:.-]*)(?=\s*(?:=|\/?>))/g
  let match: RegExpExecArray | null
  while ((match = regex.exec(source))) {
    const attributeStart = start + match.index + 1
    ranges.push({
      start: attributeStart,
      end: attributeStart + match[1].length,
      className: 'attr',
    })
  }
}

function isJsxStart(code: string, index: number, jsxAtLineStart: boolean) {
  if (
    jsxAtLineStart &&
    /^\s*$/.test(code.slice(code.lastIndexOf('\n', index - 1) + 1, index))
  ) {
    return true
  }

  const before = code.slice(0, index).trimEnd()
  if (!before) return true
  if (/\b(?:return|case|yield)$/.test(before)) return true
  return /(?:[=([{,:;!&|?]|>)$/.test(before)
}

function isTypeParameter(
  code: string,
  start: number,
  end: number,
  closing: boolean,
) {
  if (closing) return false
  const inside = code.slice(start + 1, end)
  const after = code.slice(end + 1).trimStart()
  return (
    /\s+extends\s+/.test(inside) ||
    (after[0] === '(' && !inside.trimEnd().endsWith('/'))
  )
}

function isRegexStart(code: string, index: number, jsxBraceScan = false) {
  let end = index
  let sameLine = true
  while (end > 0 && /\s/.test(code[end - 1])) {
    if (/[\r\n\u2028\u2029]/.test(code[--end])) sameLine = false
  }
  // Keep the longest keyword, instanceof, plus its preceding word boundary.
  let before = code.slice(Math.max(0, end - 11), end)
  if (sameLine && /(?:\+\+|--)$/.test(before)) {
    // The brace scan must stop if it cannot safely skip a slash.
    if (jsxBraceScan) return false
    end -= 2
    while (end > 0 && /\s/.test(code[end - 1])) {
      if (/[\r\n\u2028\u2029]/.test(code[--end])) return true
    }
    before = code.slice(Math.max(0, end - 11), end)
    // A word or bracket can end the operand of a postfix update. Other
    // contexts, such as a closing control-flow parenthesis, are ambiguous.
    if (!/[\w$\]]$/.test(before) || /\b(?:await|do|else)$/.test(before)) return true
  }
  if (!before) return true
  // A keyword used as a property name, such as obj.return, ends an operand.
  // A spread, such as ...typeof, does not.
  if (/(?<![\w$]|(?<!\.\.)\.)(?:case|delete|in|instanceof|of|return|throw|typeof|void|yield)$/.test(before)) {
    return true
  }
  return /[=([{,:;!&|?~+*%^<>-]$/.test(before)
}

function findRegexEnd(code: string, start: number) {
  let inClass = false
  let index = start + 1
  while (index < code.length && code[index] !== '\n') {
    if (code[index] === '\\') index += 2
    else if (code[index] === '[') {
      inClass = true
      index++
    } else if (code[index] === ']') {
      inClass = false
      index++
    } else if (code[index] === '/' && !inClass) {
      index++
      while (/[a-z]/i.test(code[index] || '')) index++
      return index
    } else index++
  }
  return start + 1
}

function findQuotedEnd(
  code: string,
  start: number,
  quote: string,
  multiline = false,
) {
  let index = start + 1
  while (index < code.length) {
    if (code[index] === '\\') index += 2
    else if (code[index] === quote) return index + 1
    else if (!multiline && code[index] === '\n') return index
    else index++
  }
  return code.length
}

function findLineEnd(code: string, start: number) {
  const end = code.indexOf('\n', start)
  return end < 0 ? code.length : end
}

// Comments do not change the syntactic position of a property or opening brace.
function previousCodeIndex(code: string, index: number, ranges: Array<TokenRange>) {
  let before = index - 1
  let rangeIndex = ranges.length - 1
  while (before >= 0) {
    if (/\s/.test(code[before])) {
      before--
      continue
    }
    const range = ranges[rangeIndex]
    if (range && range.end > before) {
      rangeIndex--
      if (range.className === 'comment' && range.start <= before) {
        before = range.start - 1
        continue
      }
    } else break
  }
  return before
}
