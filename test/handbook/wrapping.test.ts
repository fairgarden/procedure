import { parse } from 'yaml'
import { describe, expect, it } from 'vitest'
import { asWords, MARKDOWN_WIDTH, readWords, wrapMarkdown } from '../../lib/handbook/markdown.ts'
import { METADATA_WIDTH, yamlEntry, yamlWords } from '../../lib/handbook/rego.ts'

/** Words that keep to a width, and read back exactly: in pages, and in METADATA. */

/** A generator of words, seeded, so a failure can be found again. */
const random = (seed: number) => {
  let state = seed
  return () => {
    state = (state * 1103515245 + 12345) % 2 ** 31
    return state / 2 ** 31
  }
}

const PIECES = [
  'word', 'words', 'a', 'Garden', '(a)', '(ii)', '- ', '1.', '2)', '#', '##', '>', '*', '---', '===', '`code`', '[link](./page.md)', '[a]:',
  '\\', '\\\\', 'end\\', '"quoted"', '“curly”', "it's", '$12.50', '18', '§ 2.5', '<!--', '-->', 'METADATA', 'éclair', '漢字', '🌱',
  'averyveryveryveryveryveryveryveryveryveryveryveryveryveryveryverylongwordthatcannotbebrokenatall',
]

/** Words as documents have them: every line can be broken somewhere. */
const PROSE = ['the', 'Garden', 'members', 'shall', 'meet', 'each', 'year,', 'and', '(a)', 'vote;', '“the Board”', '$50', '18', 'Corporation’s', 'it’s']

const wordsFrom = (next: () => number, pieces = PIECES) => {
  const length = Math.floor(next() * 120)
  let text = ''
  for (let i = 0; i < length; i += 1) {
    const roll = next()
    text += roll < 0.07 ? '\n' : roll < 0.09 ? '\n\n' : roll < 0.11 ? '  ' : ' '
    text += pieces[Math.floor(next() * pieces.length)]
  }
  return text.replace(/^\s+|\s+$/g, '')
}

describe('words on a page', () => {
  it('keep to the width, and read back exactly as they were', () => {
    const next = random(7)
    for (let n = 0; n < 2000; n += 1) {
      // As the words have them: an empty line before a list after a paragraph is none, as Markdown reads it the same way.
      const text = asWords(wordsFrom(next))
      expect(readWords(wrapMarkdown(text)), JSON.stringify(text)).toBe(text)
      // Words as documents have them keep to the width.
      const prose = wordsFrom(next, PROSE)
      expect(readWords(wrapMarkdown(prose)), JSON.stringify(prose)).toBe(prose)
      for (const line of wrapMarkdown(prose).split('\n')) expect(line.length, JSON.stringify(line)).toBeLessThanOrEqual(MARKDOWN_WIDTH)
    }
  })

  it('break a line of the words’ own as CommonMark does, and a paragraph with an empty line', () => {
    // A list's items start anew by themselves: no backslash, which Markdown would show at the end of an item.
    expect(wrapMarkdown('The purpose is to\n1) look after gardens;\n2) teach.\n\nIt has members.')).toBe('The purpose is to\n\n1) look after gardens;\n2) teach.\n\nIt has members.')
    // A list after a paragraph has an empty line before it, and starts at the margin; read back as the words have it.
    expect(wrapMarkdown('Authorized\n  - If so:\n  - [Name]\n- Balance\n  - Covered?')).toBe('Authorized\n\n- If so:\n- [Name]\n- Balance\n  - Covered?')
    expect(readWords('The purpose is to\n\n1) look after gardens;')).toBe('The purpose is to\n1) look after gardens;')
    // An address alone is an autolink, read back as itself.
    expect(wrapMarkdown('Email financial@example.org, or see https://example.org/x.')).toBe('Email <financial@example.org>, or see <https://example.org/x>.')
    expect(readWords('Email <financial@example.org>, or see <https://example.org/x>.')).toBe('Email financial@example.org, or see https://example.org/x.')
    expect(wrapMarkdown('- Maintained By: MLT\n- Revisions:\n  - The Executive Committee may update it.')).toBe('- Maintained By: MLT\n- Revisions:\n  - The Executive Committee may update it.')
    // Inside a paragraph, a line of its own is a backslash's, as an item a numbered list cannot start with.
    expect(wrapMarkdown('Members shall:\n(a) meet;\n2) vote.')).toBe('Members shall:\\\n(a) meet;\\\n2) vote.')
    expect(readWords('- Maintained By: MLT\n- Revisions:\n  - The Executive Committee may\n    update it.')).toBe('- Maintained By: MLT\n- Revisions:\n  - The Executive Committee may update it.')
    expect(readWords('A long paragraph,\nwrapped where it\nwas long.\\\nA line of its own.')).toBe('A long paragraph, wrapped where it was long.\nA line of its own.')
    // An item's lines are indented under its marker, which is never read as words.
    expect(wrapMarkdown(`- Involve Stakeholders: ${'engage many members '.repeat(5).trim()}`).split('\n')[1]).toMatch(/^ {2}\S/)
  })

  it('never leave the last word on a line by itself, where the word before it can go down too', () => {
    const link = '[P&P § 17.12: Looking after the space](../looking-after-the-space/page.md)'
    const last = wrapMarkdown(`Every day from May to October, as ${link} sets it`).split('\n').at(-1)!
    expect(last).toMatch(/ sets it$/)
    expect(last).not.toBe('it')
  })
})

/** METADATA as OPA reads it: each comment line without its `#` and the space after it. */
const read = (lines: string[]) => parse(lines.map((line) => (line === '#' ? '' : line.replace(/^# /, ''))).join('\n'), { schema: 'core' }) as Record<string, unknown>

describe('words in METADATA', () => {
  it('keep to the width, and read back exactly, folded or quoted', () => {
    const next = random(11)
    for (let n = 0; n < 2000; n += 1) {
      const text = wordsFrom(next)
      if (!text) continue
      const lines = yamlWords('description', text, 0)
      expect(read(lines).description, JSON.stringify(text)).toBe(text)
      const entry = yamlEntry('custom', { words: text, list: [text, 'short'], nested: { id: 'x', label: text } }, 0)
      expect(read(entry).custom, JSON.stringify(text)).toEqual({ words: text, list: [text, 'short'], nested: { id: 'x', label: text } })
      // No line of it starts another block of METADATA.
      for (const line of [...lines, ...entry]) expect(line.slice(1).trim().startsWith('METADATA') && line !== '# METADATA', JSON.stringify(line)).toBe(false)
      const prose = wordsFrom(next, PROSE)
      if (!prose) continue
      const folded = yamlWords('description', prose, 0)
      expect(read(folded).description, JSON.stringify(prose)).toBe(prose)
      for (const line of folded) expect(line.length, JSON.stringify(line)).toBeLessThanOrEqual(METADATA_WIDTH)
    }
  })

  it('fold as Markdown does: a line break is an empty line, a paragraph two', () => {
    expect(yamlWords('description', `${'Members treat one another with respect. '.repeat(3).trim()}\n\nThey talk first.`, 0)).toEqual([
      '# description: >-',
      '#   Members treat one another with respect. Members treat one another with',
      '#   respect. Members treat one another with respect.',
      '#',
      '#',
      '#   They talk first.',
    ])
  })
})
