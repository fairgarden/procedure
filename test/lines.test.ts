import { describe, expect, it } from 'vitest'
import { rowText } from '@fairgarden/design/content/text-diff'
import { emptyHandbook, type Handbook, type Policy } from '@fairgarden/procedure/lib/handbook/model'
import { chosenWords, digestOf, drawnAs, firstWords, foundAgain, keptOf, lineAt, namesOfLines, nearIn, partsBetween, placeOf, readChosen, readReach, sidesOfLine, type Line, type Part } from '@fairgarden/procedure/lib/lines'
import { lineId, reachesOf } from '@fairgarden/procedure/lib/reaches'

const same = (text: string): Line => ({ type: 'equal', text })
const added = (text: string): Line => ({ type: 'inserted', text })
const gone = (text: string): Line => ({ type: 'deleted', text })
const changed = (kept: string, was: string, is: string): Line => ({
  type: 'changed',
  segments: [
    { type: 'equal', text: kept },
    { type: 'deleted', text: was },
    { type: 'inserted', text: is },
  ],
})
const part = (...lines: Line[]): Part => ({ path: 'policies/dues.json', title: 'Dues', change: 'changed', lines })

const statement = (id: string, title: string, text: string): Policy => ({ id, title, topic: 'membership', kind: 'statement', text, examples: [] }) as unknown as Policy
const having = (...policies: Policy[]): Handbook => ({ ...emptyHandbook(), policies: Object.fromEntries(policies.map((policy) => [policy.id, policy])) })

describe('what a draft changes, by its lines', () => {
  it('compares a rule that is there already, and marks none of one that is new, whose title is over it', () => {
    const before = having(statement('dues', 'Dues', 'Dues are $10.\n\nThey are paid in May.'))
    const after = having(statement('dues', 'Dues', 'Dues are $12.\n\nThey are paid in May.'), statement('keys', 'Keys', 'Everybody has one.\n\nThey bring it back.'))
    const parts = partsBetween(before, after)
    const dues = parts.find(({ path }) => path === 'policies/dues.json')!
    expect(dues).toMatchObject({ title: 'Dues', change: 'changed' })
    expect(dues.whole).toBeUndefined()
    expect(dues.lines.map(({ type }) => type)).toEqual(expect.arrayContaining(['changed', 'equal']))
    const keys = parts.find(({ path }) => path === 'policies/keys.json')!
    expect(keys).toMatchObject({ title: 'Keys', change: 'added', whole: 'new' })
    expect(keys.lines.slice(0, 2)).toEqual([added('Everybody has one.'), added('They bring it back.')])
    expect(partsBetween(after, before).find(({ path }) => path === 'policies/keys.json')).toMatchObject({ change: 'removed', whole: 'gone' })
  })

  it('draws a line again from its two texts, and calls it by its first words', () => {
    expect(sidesOfLine(changed('Dues are ', '$10', '$12'))).toEqual({ before: 'Dues are $10', after: 'Dues are $12' })
    expect(sidesOfLine(gone('It was so.'))).toEqual({ before: 'It was so.', after: '' })
    expect(firstWords(changed('Dues are ', '$10', '$12'))).toBe('Dues are $12')
    expect(firstWords(same('Everybody who votes has been a member for thirty days.'))).toBe('Everybody who votes has been a member…')
    expect(firstWords(gone('It was so.'))).toBe('It was so.')
  })

  it('has a place for each in an address, and none for one that is not there', () => {
    const parts = [part(same('One.'), added('Two.'))]
    expect(lineAt(parts, ['policies', 'dues', '2'])).toEqual({ part: parts[0], index: 1 })
    for (const address of [['policies', 'dues', '3'], ['policies', 'dues', '0'], ['policies', 'dues', 'x'], ['policies', 'keys', '1'], ['2'], []]) expect(lineAt(parts, address)).toBeUndefined()
    expect(lineId('policies/dues.json', 1)).toBe('line-policies-dues-2')
  })

  it('draws what is wholly new, or gone, in plain words, and marks what changed in anything else', () => {
    const lines = [same('One.'), changed('Dues are ', '$10', '$12'), added('Three.'), gone('Four.')]
    expect(drawnAs(lines, undefined)).toEqual(lines)
    expect(drawnAs([added('One.'), added('Two.')], 'new')).toEqual([same('One.'), same('Two.')])
    // Every letter is still counted where it was.
    expect(drawnAs([gone('One.')], 'gone').map((line) => rowText(line))).toEqual(['One.'])
  })
})

describe('what a comment is on', () => {
  const lines = [same('One.'), same('Two.'), same('Three.'), same('Four.'), changed('Dues are ', '$10', '$12'), added('Six.'), same('Seven.')]

  it('goes from one line through itself, or through one of the next few', () => {
    const names = namesOfLines(part(...lines))
    expect(reachesOf(names, 3).map(({ name }) => name)).toEqual(['Four.', 'Dues are $12', 'Six.', 'Seven.'])
    expect(reachesOf(names, 6)).toHaveLength(1)
    const [itself, , through] = reachesOf(names, 3)
    expect(readReach(part(...lines), 3, itself.value)).toEqual({ first: 3, last: 3 })
    expect(readReach(part(...lines), 3, through.value)).toEqual({ first: 3, last: 5 })
  })

  it('is refused where any of those lines has changed since, and where nobody was offered them', () => {
    const [itself, further] = reachesOf(namesOfLines(part(...lines)), 3)
    const now = part(...lines.with(4, changed('Dues are ', '$10', '$15')))
    expect(readReach(now, 3, itself.value)).toEqual({ first: 3, last: 3 })
    expect(readReach(now, 3, further.value)).toBeUndefined()
    const seen = (from: number, to: number) => lines.slice(from, to + 1).map(digestOf).join('.')
    for (const [first, sent] of [[3, `2:${seen(2, 2)}`], [-1, `0:${seen(0, 0)}`], [6, `7:${seen(6, 7)}`], [0, ''], [0.5, `1:${seen(0, 1)}`]] as const) expect(readReach(part(...lines), first, sent)).toBeUndefined()
    expect(readReach(undefined, 3, itself.value)).toBeUndefined()
  })

  it('is shown with the nearest on each side, and those further off only where there are enough of them to put away', () => {
    const [a, b, c] = [same('A.'), same('B.'), same('C.')]
    expect(nearIn({ before: [a, b, c], after: [a, b, c] })).toEqual({ over: [a, b], before: [c], after: [a], under: [b, c] })
    // One further is as tall by itself as what would stand in for it.
    expect(nearIn({ before: [a, b], after: [a, b] })).toEqual({ over: [], before: [a, b], after: [a, b], under: [] })
    expect(nearIn({ before: [a], after: [] })).toEqual({ over: [], before: [a], after: [], under: [] })
  })

  it('is found again by what its form sent, wherever its first line is by then, or nowhere', () => {
    const [, , through] = reachesOf(namesOfLines(part(...lines)), 3)
    expect(foundAgain(part(same('Before.'), ...lines), 3, through.value)).toBe(4)
    expect(foundAgain(part(...lines.toSpliced(3, 1)), 3, through.value)).toBeUndefined()
    expect(foundAgain(part(...lines.with(3, same('Four, then.'))), 3, through.value)).toBeUndefined()
    // The nearest to where it was, of several that read the same.
    expect(foundAgain(part(lines[3], same('A.'), same('B.'), same('C.'), lines[3]), 3, through.value)).toBe(4)
    for (const sent of ['', '3', '3:', 'x:y.z']) expect(foundAgain(part(...lines), 3, sent)).toBeUndefined()
  })

  it('keeps those lines, and up to three on each side', () => {
    expect(keptOf(part(...lines), 4, 5)).toEqual({ title: 'Dues', change: 'changed', before: lines.slice(1, 4), on: lines.slice(4, 6), after: [lines[6]] })
    expect(keptOf(part(...lines), 0, 0).before).toEqual([])
  })

  /** On the lines from the `first`, of a part that has these, with whatever words of them somebody chose. */
  const commentOn = (was: readonly Line[], first: number, last = first, words?: string) => {
    const kept = keptOf(part(...was), first, last)
    const seen = rowText(was[first])
    const from = words === undefined ? undefined : seen.indexOf(words)
    return { path: 'policies/dues.json', first, lines: { ...kept, ...(from === undefined ? {} : { chosen: { from, to: from + words!.length } }) } }
  }
  /** Where it is among other lines; and the words it is on, or nothing where that is all of them. */
  const now = (comment: ReturnType<typeof commentOn>, ...lines: Line[]) => {
    const place = placeOf([part(...lines)], comment)
    return place && [place.first, place.chosen ? rowText(place.part.lines[place.first]).slice(place.chosen.from, place.chosen.to) : undefined]
  }

  it('is where its paragraph is, however far it has moved, and however the database gives it back', () => {
    expect(now(commentOn(lines, 4, 5), ...lines)).toEqual([4, undefined])
    expect(now(commentOn(lines, 4, 5), added('Put in over it.'), ...lines)).toEqual([5, undefined])
    expect(now(commentOn(lines, 4, 5), ...lines.with(6, gone('Seven.')))).toEqual([4, undefined])
    // With what is in it in another order.
    const kept = [{ segments: [{ text: 'Dues are ', type: 'equal' }, { text: '$10', type: 'deleted' }, { text: '$12', type: 'inserted' }], type: 'changed' } as Line, lines[5]]
    expect(placeOf([part(...lines)], { path: 'policies/dues.json', first: 4, lines: { on: kept } })).toMatchObject({ first: 4, last: 5 })
    // Its blanks are nothing that anybody reads.
    expect(now(commentOn([same('It is  so.\nFor all.')], 0), same('It is so. For all.'))).toEqual([0, undefined])
  })

  it('is nowhere once its paragraph reads any other way, by as much as a comma, or is not there', () => {
    const one = commentOn([same('Dues are paid in May by everybody.')], 0)
    for (const other of ['Dues are paid in May, by everybody.', 'Dues are paid in may by everybody.', 'Dues are paid in May by everybody', 'Dues are paid in May.']) expect(now(one, same(other)), other).toBeUndefined()
    expect(now(one, changed('Dues are paid in ', 'May', 'June'))).toBeUndefined()
    expect(now(one)).toBeUndefined()
    expect(placeOf([], one)).toBeUndefined()
    // The same in another rule is another paragraph.
    expect(placeOf([{ ...part(same('Dues are paid in May by everybody.')), path: 'policies/keys.json' }], one)).toBeUndefined()
    // It is in the draft, or it is what the draft takes out: one is not the other.
    expect(now(one, gone('Dues are paid in May by everybody.'))).toBeUndefined()
    expect(now(commentOn([gone('Nobody pays.')], 0), same('Nobody pays.'))).toBeUndefined()
  })

  it('is on several only while all of them are there, in a row and in order', () => {
    const run = commentOn(lines, 1, 3)
    expect(now(run, ...lines.slice(1))).toEqual([0, undefined])
    expect(now(run, ...lines.with(2, same('Three!')))).toBeUndefined()
    expect(now(run, ...lines.toSpliced(2, 0, added('Between them.')))).toBeUndefined()
    expect(now(run, same('Two.'), same('Four.'), same('Three.'))).toBeUndefined()
    expect(now(run, same('Two.'), same('Three.'))).toBeUndefined()
  })

  it('is on the nearest to where it was, of paragraphs that read the same', () => {
    const so = same('It is so.')
    const was = [same('One.'), so, same('Three.'), same('Four.'), so]
    expect(now(commentOn(was, 4), ...was)).toEqual([4, undefined])
    expect(now(commentOn(was, 1), ...was)).toEqual([1, undefined])
    expect(now(commentOn(was, 4), same('One.'), so, same('Three.'), same('Four.'))).toEqual([1, undefined])
    // Further down than the part goes now, that is the last of them: also where they are put in now, and were not then.
    expect(now(commentOn([...was, ...was], 9), added('It is so.'), same('b'), added('It is so.'))).toEqual([2, undefined])
  })

  it('is on the one with the same paragraph beside it, of two as near', () => {
    // One put in over them all: the first is a line above where it was, and its own a line below.
    const was = [same('The same.'), same('Between.'), same('The same.'), same('Last.')]
    const now = part(same('First of all.'), ...was)
    const kept = keptOf(part(...was), 2, 2)
    expect(placeOf([now], { path: now.path, first: 2, lines: kept })?.first).toBe(3)
    // As it is kept while somebody is still writing it: no more than the one beside it on each side.
    expect(placeOf([now], { path: now.path, first: 2, lines: { on: [was[2]], before: [was[1]], after: [was[3]] } })?.first).toBe(3)
    // By the one after it, where what is before both reads the same, or as neither did; with nothing before it, by there being nothing.
    const [over, under] = [part(same('X.'), same('A.'), same('B.'), same('X.'), same('A.'), same('C.')), { on: [same('A.')], after: [same('C.')] }]
    expect(placeOf([over], { path: over.path, first: 2.5, lines: { ...under, before: [same('X.')] } })?.first).toBe(4)
    expect(placeOf([over], { path: over.path, first: 2.5, lines: { ...under, before: [same('Y.')] } })?.first).toBe(4)
    const top = part(same('A.'), same('B.'), same('A.'))
    expect(placeOf([top], { path: top.path, first: 1, lines: { on: [same('A.')], before: [], after: [same('C.')] } })?.first).toBe(0)
    // The first, where neither says; and the nearer all the same, whatever is beside it.
    expect(placeOf([now], { path: now.path, first: 2, lines: { on: [was[2]] } })?.first).toBe(1)
    expect(placeOf([now], { path: now.path, first: 2, lines: { on: [was[2]], before: [same('Y.')], after: [same('Z.')] } })?.first).toBe(1)
    expect(placeOf([now], { path: now.path, first: 1, lines: kept })?.first).toBe(1)
    // And never one that reads another way for having the same beside it.
    const changed = part(same('First of all.'), same('Between.'), same('The same!'), same('Last.'))
    expect(placeOf([changed], { path: changed.path, first: 2, lines: kept })).toBeUndefined()
  })

  describe('on words that another paragraph has too', () => {
    const paragraph = (words: string, was: string, ...others: string[]) => now(commentOn([same(was), ...others.map(same)], 0, 0, words), ...others.map(same))

    it('never goes to that one, whether its own is changed or is taken out', () => {
      for (const [words, was, is, ...others] of [
        ['by the executive committee', 'Money over $500 is spent only once it is approved by the executive committee at a meeting.', 'Money over $500 is spent only once the members approve it.', 'Members who break a rule are heard first, and suspended by the executive committee if need be.', 'Committees are started by the executive committee.'],
        ['two thirds', 'These bylaws are changed by two thirds of the members voting at a meeting.', 'These bylaws are changed by a majority of the members voting at a meeting.', 'An officer is taken out of office by two thirds of the members voting at a meeting.'],
        ['within 7 days', 'The secretary sends the minutes within 7 days of the meeting.', 'The secretary sends the minutes within 14 days of the meeting.', 'Somebody who was away can object within 7 days of the meeting.'],
        ['due', 'Dues are due in May.', 'Dues are gathered in June.', 'Fees are due in May.'],
        ['The executive committee may', 'The executive committee may spend up to $500.', 'The board may spend up to $500.', 'The executive committee may meet by phone.'],
        ['by a vote of the members', 'A new member is let in by a vote of the members present.', 'A new member is let in by the president.', 'A new policy is let in by a vote of the members present.'],
        ['30 days', 'The treasurer pays it within 30 days.', 'The treasurer pays it within 10 days.', 'Dues are paid within 30 days.'],
        ['at a meeting of the members.', 'Anything over that is decided at a meeting of the members.', 'Anything over that is decided by the board.', 'Officers are elected at a meeting of the members.'],
      ]) {
        expect(paragraph(words, was, is, ...others), `${words}, changed`).toBeUndefined()
        expect(paragraph(words, was, ...others), `${words}, taken out`).toBeUndefined()
        // And while it reads as it did, it is on those very words of it, wherever it has got to.
        expect(paragraph(words, was, ...others, was), `${words}, moved`).toEqual([others.length, words])
      }
    })

    it('nor to the same word somewhere else in its own, once a clause of that has gone', () => {
      const pays = 'The member pays the dues in May, and the member pays the fee in June.'
      const second = { ...commentOn([same(pays)], 0), lines: { on: [same(pays)], chosen: { from: pays.lastIndexOf('pays'), to: pays.lastIndexOf('pays') + 4 } } }
      expect(placeOf([part(same(pays))], second)?.chosen?.from).toBe(pays.lastIndexOf('pays'))
      expect(placeOf([part(same('The member pays the dues in May.'))], second)).toBeUndefined()
    })
  })

  describe('on a paragraph that nobody has touched since', () => {
    const base = ['Everybody has a key.', 'They bring it back.', 'Nobody lends theirs.']
    const lost = 'A lost key costs $5.'
    const saying = (...paragraphs: string[]) => having(statement('keys', 'Keys', paragraphs.join('\n\n')))
    const linesOf = (before: Handbook, after: Handbook) => partsBetween(before, after)[0].lines
    /** On the paragraph that says that, where it is put in between the last two: all of it, or some of its words. */
    const on = (before: Handbook, words?: string) => {
      const was = linesOf(before, saying(base[0], base[1], lost, base[2]))
      return commentOn(was, was.findIndex((line) => rowText(line) === lost), undefined, words)
    }
    /** What is tinted of a place, letter by letter: of a line that is two paragraphs drawn as one, those of its own. */
    const tinted = (comment: ReturnType<typeof commentOn>, before: Handbook, after: Handbook) => {
      const place = placeOf([{ ...part(...linesOf(before, after)) }], comment)
      if (!place) return undefined
      const line = place.part.lines[place.first]
      const { from, to } = place.chosen ?? { from: 0, to: rowText(line).length }
      let at = 0
      return (line.type === 'changed' ? line.segments : [line])
        .map(({ type, text }) => {
          const start = at
          at += text.length
          return place.sides && type === (place.sides[0] === 'in' ? 'deleted' : 'inserted') ? '' : text.slice(Math.max(0, from - start), Math.max(0, to - start))
        })
        .join('')
    }

    it('is there whatever is done to those beside it, with the words that were chosen, and none of those it is drawn with now', () => {
      const was = saying(...base)
      for (const [what, after] of Object.entries({
        'the one before it is taken out': saying(base[0], lost, base[2]),
        'the one after it is taken out': saying(base[0], base[1], lost),
        'both are': saying(base[0], lost),
        'the one before it is reworded': saying(base[0], 'They bring it back in May.', lost, base[2]),
        'another is put in before it': saying(base[0], base[1], 'Put in.', lost, base[2]),
      })) {
        expect(tinted(on(was), was, after), what).toBe(lost)
        expect(tinted(on(was, 'lost key'), was, after), what).toBe('lost key')
      }
      // Drawn with one that shares some of its words, each is still its own.
      const twin = saying(base[0], 'A key that is lost costs nothing.', base[2])
      expect(tinted(on(twin, 'lost key costs'), twin, saying(base[0], lost, base[2]))).toBe('lost key costs')
    })

    it('is there once an earlier text of the rule is in force, and once its own is', () => {
      expect(tinted(on(having(), 'costs $5'), saying(...base), saying(base[0], base[1], lost, base[2]))).toBe('costs $5')
      expect(tinted(on(saying(...base)), saying(base[0], base[1], lost, base[2]), saying('Everybody has a key to the gate.', base[1], lost, base[2]))).toBe(lost)
    })

    it('is gone once it is reworded, or taken out again', () => {
      expect(tinted(on(saying(...base)), saying(...base), saying(base[0], base[1], 'A lost key costs $8.', base[2]))).toBeUndefined()
      expect(tinted(on(saying(...base)), saying(base[0], base[1], lost, base[2]), saying(...base))).toBeUndefined()
    })

    it('is there for one that is taken out, for as long as it is, whatever is put in beside it', () => {
      const was = linesOf(saying(...base), saying(base[0], base[2]))
      const comment = commentOn(was, was.findIndex(({ type }) => type === 'deleted'), undefined, 'bring it')
      expect(tinted(comment, saying(...base), saying(base[0], base[2]))).toBe('bring it')
      expect(tinted(comment, saying(...base), saying(base[0], 'Somebody else has them all, and lends it.', base[2]))).toBe('bring it')
      // Another in its place, that says some of it another way: the one that was there is still out.
      expect(tinted(comment, saying(...base), saying(base[0], 'They bring them back.', base[2]))).toContain('bring')
      // Put back with a word more, it is not: it is there, and that word with it.
      expect(tinted(comment, saying(...base), saying(base[0], 'They bring it back clean.', base[2]))).toBeUndefined()
      // Or with another mark at its end: a full stop that is struck out is no word of it.
      expect(tinted(comment, saying(...base), saying(base[0], 'They bring it back!', base[2]))).toBeUndefined()
      // Nor put back as it was.
      expect(tinted(comment, saying(...base), saying('Everybody has a key to the gate.', base[1], base[2]))).toBeUndefined()
    })
  })
})

describe('the words somebody chose', () => {
  const days = 'The member brings it back clean within 7 days, and says if anything broke.'
  const line = same(days)
  const from = days.indexOf('within 7 days')
  const chosen = { from, to: from + 'within 7 days'.length }

  it('are kept where they are some of the lines, counted in all that is seen of one', () => {
    expect(readChosen([line], chosen.from, chosen.to)).toEqual(chosen)
    // All of it is the line, and so is what is not in it.
    for (const [start, end] of [[0, days.length], [undefined, 5], [5, 5], [9, 4], [-1, 4], [0, days.length + 1], [days.length, days.length], [0.5, 4]] as const) expect(readChosen([line], start, end)).toBeUndefined()
    // From within one through the start of another.
    expect(readChosen([line, same('Four.')], 70, 2)).toEqual({ from: 70, to: 2 })
    expect(rowText(changed('Dues are ', '$10', '$12'))).toBe('Dues are $10$12')
  })

  it('are said as they are read, of one line or of several, and as they were where they are taken out', () => {
    expect(chosenWords({ on: [line], chosen })).toBe('within 7 days')
    expect(chosenWords({ on: [line] })).toBeUndefined()
    expect(chosenWords({ on: [same('Two words.'), same('Then more.')], chosen: { from: 4, to: 4 } })).toBe('words. Then')
    const dues = changed('Dues are ', '$10', '$12')
    expect(chosenWords({ on: [dues], chosen: { from: 5, to: 15 } })).toBe('are $12')
    expect(chosenWords({ on: [dues], chosen: { from: 9, to: 12 } })).toBe('$10')
  })

  it('are the lines, where they are not in them after all', () => {
    const place = placeOf([part(line)], { path: 'policies/dues.json', first: 0, lines: { on: [line], chosen: { from: 5, to: 900 } } })
    expect(place).toMatchObject({ first: 0, last: 0 })
    expect(place!.chosen).toBeUndefined()
  })
})
