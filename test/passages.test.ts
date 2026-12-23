import { describe, expect, it } from 'vitest'
import { fieldsOf, intentOf } from '@fairgarden/procedure/lib/forms/fields'
import { readBylaws, removePolicy } from '@fairgarden/procedure/lib/forms/outline'
import { touchedBy } from '@fairgarden/procedure/lib/handbook/changes'
import { folderOf, handbookFromFolder } from '@fairgarden/procedure/lib/handbook/folder'
import { emptyHandbook, policiesIn, type Handbook, type Passage, type Policy } from '@fairgarden/procedure/lib/handbook/model'
import { carried, marked, numberOf, piecesOf, unmarked } from '@fairgarden/procedure/lib/handbook/passages'
import { homesOf, saidAgainIn, wordsAt } from '@fairgarden/procedure/lib/handbook/placement'
import { problemsIn } from '@fairgarden/procedure/lib/handbook/structure'
import { blocksOfWords } from '@fairgarden/procedure/lib/handbook/word-blocks'

/** Pieces of a section's words that are rules of their own, each with a page to point at. */

const RULES = `The rules of the garden:
1. Close the gate behind you.
2. Harvesting any plot but your own is prohibited,
   unless its gardener says yes.
3. Dogs are welcome:
   - on a leash;
   - and not on the beds.

Anybody may ask what a rule is for.`

const passage = (id: string, title: string, text: string, more: Partial<Passage> = {}): Passage => ({ id, title, text, ...more })
const HARVESTING = passage('harvesting', 'Harvesting', '2. Harvesting any plot but your own is prohibited,\n   unless its gardener says yes.', { policy: 'harvesting-a-plot' })
const DOGS = passage('dogs', 'Dogs in the garden', '3. Dogs are welcome:\n   - on a leash;\n   - and not on the beds.', { policy: 'bringing-a-dog', also: ['cleaning-up'] })

const statement = (id: string, title: string): Policy => ({ id, title, topic: 'conduct', kind: 'statement', purpose: 'So everybody knows.', text: `${title}: as the rules say.` })

const garden = (): Handbook => {
  const handbook = emptyHandbook('Maple')
  handbook.policies = Object.fromEntries(
    [statement('closing-the-gate', 'Closing the gate'), statement('harvesting-a-plot', 'Harvesting a plot'), statement('bringing-a-dog', 'Bringing a dog'), statement('cleaning-up', 'Cleaning up')].map((policy) => [policy.id, policy])
  )
  handbook.bylaws.articles = [{ id: 'conduct', title: 'Conduct', sections: [{ id: 'rules', title: 'Garden rules', text: RULES, policy: 'closing-the-gate', passages: [HARVESTING, DOGS] }] }]
  handbook.pnp.chapters = []
  return handbook
}

describe('the passages of some words', () => {
  it('are found where their lines are, and make the words again with what is between them', () => {
    const pieces = piecesOf(RULES, [DOGS, HARVESTING])
    expect(pieces.map(({ passage }) => passage?.id)).toEqual([undefined, 'harvesting', 'dogs', undefined])
    expect(pieces.map(({ text }) => text).join('\n')).toBe(RULES)
    // Only whole lines, and only what is there.
    expect(piecesOf(RULES, [passage('part', 'Part', 'Close the gate')]).every(({ passage }) => !passage)).toBe(true)
  })

  it('that say the same are each the next place that says it', () => {
    const [one, two] = [passage('one', 'One', '- Knock.'), passage('two', 'Two', '- Knock.')]
    expect(piecesOf('- Knock.\n- Wait.\n- Knock.', [one, two]).map(({ passage }) => passage?.id)).toEqual(['one', undefined, 'two'])
  })

  it('go without their mark on a page of their own, and get it back', () => {
    const { mark, words, indent } = unmarked(DOGS.text)
    expect({ mark, words, indent }).toEqual({ mark: '3.', words: 'Dogs are welcome:\n- on a leash;\n- and not on the beds.', indent: 3 })
    expect(marked(mark, words, indent)).toBe(DOGS.text)
    expect(unmarked('A paragraph.\nMore of it.')).toEqual({ words: 'A paragraph.\nMore of it.', indent: 0 })
  })

  it('go by their own number, with items of their own under them or without, and by none where they are several', () => {
    expect(numberOf('(7) No pesticides.')).toBe('7')
    expect(numberOf('3. The board decides:\na. it looks for another;\nb. it votes.')).toBe('3')
    expect(numberOf('a. Paint.\nb. Lumber.')).toBeUndefined()
    expect(numberOf('- Paint.\n1. Lumber.')).toBeUndefined()
    expect(numberOf('No pesticides.')).toBeUndefined()
  })

  it('are carried along when the words change, and what was read from one that is gone is kept', () => {
    const renumbered = RULES.replace('1. Close the gate behind you.\n', '').replace('2. Harv', '1. Harv').replace('3. Dogs', '2. Dogs')
    expect(carried(RULES, renumbered, [HARVESTING, DOGS]).passages.map(({ text }) => text.split('\n')[0])).toEqual(['1. Harvesting any plot but your own is prohibited,', '2. Dogs are welcome:'])

    const reworded = RULES.replace('is prohibited', 'is not allowed')
    expect(carried(RULES, reworded, [HARVESTING, DOGS]).passages[0].text).toBe('2. Harvesting any plot but your own is not allowed,\n   unless its gardener says yes.')

    const without = RULES.replace(`${DOGS.text}\n`, '')
    expect(carried(RULES, without, [HARVESTING, DOGS])).toEqual({ passages: [HARVESTING], loose: ['bringing-a-dog', 'cleaning-up'] })
  })
})

describe('a section with passages', () => {
  it('keeps each on a page of its own, with a link where its words were, and is the same again', () => {
    const handbook = garden()
    const folder = folderOf(handbook)
    const page = folder.get('bylaws/conduct/rules/page.md')!
    expect(page).toContain('1. Close the gate behind you.\n2. [Harvesting](./harvesting/page.md)\n3. [Dogs in the garden](./dogs/page.md)\n')
    expect(page).not.toContain('on a leash')
    const own = folder.get('bylaws/conduct/rules/dogs/page.md')!
    expect(own).toMatch(/^# Dogs in the garden\n/)
    expect(own).toContain('Dogs are welcome:\n\n- on a leash;\n- and not on the beds.\n')
    expect(own).toContain('Item 3 of')
    // Each policy is beside the words it is read from.
    expect([...folder.keys()].filter((file) => file.startsWith('bylaws/conduct/') && file.endsWith('.rego') && !file.endsWith('_test.rego')).sort()).toEqual([
      'bylaws/conduct/rules/closing-the-gate.rego',
      'bylaws/conduct/rules/dogs/bringing-a-dog.rego',
      'bylaws/conduct/rules/dogs/cleaning-up.rego',
      'bylaws/conduct/rules/harvesting/harvesting-a-plot.rego',
    ])
    expect(handbookFromFolder(folder).bylaws).toEqual(handbook.bylaws)
  })

  it('has each policy where its own words are', () => {
    const handbook = garden()
    const homes = homesOf(handbook)
    expect(homes.get('bringing-a-dog')).toMatchObject({ section: 'rules', passage: 'dogs', item: '3' })
    expect(wordsAt(handbook, homes.get('bringing-a-dog'))).toMatchObject({ title: 'Garden rules', text: DOGS.text, passage: { id: 'dogs' } })
    // One read from the whole of it has the whole of it.
    expect(wordsAt(handbook, homes.get('closing-the-gate'))).toMatchObject({ text: RULES })
    expect(policiesIn(handbook.bylaws.articles[0].sections[0])).toEqual(['closing-the-gate', 'harvesting-a-plot', 'bringing-a-dog', 'cleaning-up'])
  })

  it('is told of one that is not in its words, or has another’s name', () => {
    const codes = (passages: Passage[]) => {
      const handbook = garden()
      handbook.bylaws.articles[0].sections[0].passages = passages
      return problemsIn(handbook).flatMap(({ code, level }) => (code.startsWith('passage-') ? [`${level} ${code}`] : []))
    }
    expect(codes([HARVESTING, DOGS])).toEqual([])
    expect(codes([HARVESTING, { ...DOGS, text: '3. Cats are welcome.' }])).toEqual(['error passage-not-in-words'])
    expect(codes([HARVESTING, { ...DOGS, id: 'harvesting' }])).toEqual(['error passage-named-twice'])
  })

  it('is adopted as one: splitting its words, or not, changes none of them', () => {
    const [whole, split] = [garden(), garden()]
    Object.assign(whole.bylaws.articles[0].sections[0], { passages: undefined, also: ['bringing-a-dog', 'cleaning-up', 'harvesting-a-plot'] })
    // Whoever leads agrees to how they are kept: nothing is adopted by its author alone.
    expect(touchedBy(whole, split)).toEqual({ bylaws: false, committees: [], lead: true, chapters: [] })
    expect(touchedBy(split, whole)).toEqual({ bylaws: false, committees: [], lead: true, chapters: [] })
    // But a passage has the name it has, and a policy is read from the words it is read from: to say otherwise is to amend them.
    const [renamed, relinked] = [structuredClone(split), structuredClone(split)]
    renamed.bylaws.articles[0].sections[0].passages!.find(({ id }) => id === 'dogs')!.title = 'No dogs'
    expect(touchedBy(split, renamed)).toMatchObject({ bylaws: true })
    const [harvesting, dogs] = ['harvesting', 'dogs'].map((id) => relinked.bylaws.articles[0].sections[0].passages!.find((one) => one.id === id)!)
    ;[harvesting.policy, dogs.policy] = [dogs.policy, harvesting.policy]
    expect(touchedBy(split, relinked)).toMatchObject({ bylaws: true })
    split.bylaws.articles[0].sections[0].text = RULES.replace('on a leash', 'on a short leash')
    expect(touchedBy(whole, split).bylaws).toBe(true)
  })

  it('keeps them, and what is read from them, through a form that shows only its words', () => {
    const handbook = garden()
    const [article] = handbook.bylaws.articles
    const posted = (text: string) => {
      const data = new FormData()
      const values = { 'articles.0.id': article.id, 'articles.0.title': article.title, 'articles.0.sections.0.id': 'rules', 'articles.0.sections.0.title': 'Garden rules', 'articles.0.sections.0.policy': 'closing-the-gate', 'articles.0.sections.0.text': text }
      for (const [name, value] of Object.entries(values)) data.append(name, value)
      return data
    }
    const same = posted(RULES)
    handbook.bylaws = readBylaws(handbook.bylaws, fieldsOf(same), intentOf(same))
    expect(handbook.bylaws.articles).toEqual(garden().bylaws.articles)

    const shorter = posted(RULES.replace(`${HARVESTING.text}\n`, '').replace('3. Dogs', '2. Dogs'))
    handbook.bylaws = readBylaws(handbook.bylaws, fieldsOf(shorter), intentOf(shorter))
    const [section] = handbook.bylaws.articles[0].sections
    expect(section.passages?.map(({ id, text }) => [id, text.split('\n')[0]])).toEqual([['dogs', '2. Dogs are welcome:']])
    expect(section.also).toEqual(['harvesting-a-plot'])
  })

  it('goes on having the words of a policy that is taken out', () => {
    const handbook = garden()
    removePolicy(handbook, 'bringing-a-dog')
    const [section] = handbook.bylaws.articles[0].sections
    expect(section.text).toBe(RULES)
    expect(section.passages?.find(({ id }) => id === 'dogs')).toEqual({ id: 'dogs', title: DOGS.title, text: DOGS.text, also: ['cleaning-up'] })
  })
})

describe('a few items that make one rule', () => {
  const PLOTS = `Plots:\n- Yours stays yours next year.\n- The rest go to whoever asks first.\n- Plant by June 1.\n- Clean up by November 30.`
  const plots = passage('who-gets-one', 'Who gets which plot', '- Yours stays yours next year.\n- The rest go to whoever asks first.', { policy: 'closing-the-gate' })
  const withPlots = () => {
    const handbook = garden()
    Object.assign(handbook.bylaws.articles[0].sections[0], { text: PLOTS, policy: undefined, passages: [plots, passage('planting', 'Planting', '- Plant by June 1.', { policy: 'harvesting-a-plot' })] })
    return handbook
  }

  it('have one page, as the list they are, and one place in the list they are from', () => {
    const handbook = withPlots()
    const folder = folderOf(handbook)
    expect(folder.get('bylaws/conduct/rules/page.md')).toContain('- [Who gets which plot](./who-gets-one/page.md)\n- [Planting](./planting/page.md)\n- Clean up by November 30.\n')
    expect(folder.get('bylaws/conduct/rules/who-gets-one/page.md')).toContain('- Yours stays yours next year.\n- The rest go to whoever asks first.\n')
    const back = handbookFromFolder(folder).bylaws.articles[0].sections[0]
    expect({ text: back.text, passages: back.passages }).toEqual({ text: PLOTS, passages: handbook.bylaws.articles[0].sections[0].passages })
  })
})

describe('a rule said in two places', () => {
  const AGAIN = 'Dogs stay on a leash.'
  const said = () => {
    const handbook = garden()
    handbook.bylaws.articles[0].sections.push({ id: 'visitors', title: 'Visitors', text: `Everyone is welcome.\n\n${AGAIN}`, passages: [passage('dogs', 'Dogs', AGAIN, { readWith: ['bringing-a-dog'] })] })
    return handbook
  }

  it('is one policy, which both lead to', () => {
    const handbook = said()
    const folder = folderOf(handbook)
    expect(folder.get('bylaws/conduct/visitors/dogs/page.md')).toContain('Read with other words, as:\n\n- [')
    expect([...folder.keys()].filter((file) => file.endsWith('/bringing-a-dog.rego'))).toEqual(['bylaws/conduct/rules/dogs/bringing-a-dog.rego'])
    expect(handbookFromFolder(folder).bylaws).toEqual(handbook.bylaws)
    expect(saidAgainIn(handbook, 'bringing-a-dog').map((home) => wordsAt(handbook, home)?.text)).toEqual([AGAIN])
    expect(homesOf(handbook).get('bringing-a-dog')).toMatchObject({ section: 'rules' })
  })

  it('has to be one there is, and a page of its own has some rule', () => {
    const codes = (change: Partial<Passage>) => {
      const handbook = said()
      Object.assign(handbook.bylaws.articles[0].sections[1].passages![0], { readWith: undefined, ...change })
      return problemsIn(handbook).flatMap(({ code, level }) => (code.startsWith('passage-') ? [`${level} ${code}`] : []))
    }
    expect(codes({ readWith: ['bringing-a-dog'] })).toEqual([])
    expect(codes({ readWith: ['bringing-a-cat'] })).toEqual(['error passage-unknown-policy'])
    expect(codes({})).toEqual(['advice passage-without-rule'])
  })
})

describe('a document’s own words', () => {
  it('have passages before its parts, and after them', () => {
    const handbook = garden()
    const [opening, ending] = ['Resolved, That the chair may debate.', 'Resolved, That members raise a hand.']
    handbook.pnp.chapters = [
      { id: 'rules-of-order', title: 'Rules of order', intro: `Our rules.\n\n${opening}`, closing: ending, procedures: [], policies: [], passages: [passage('the-chair', 'The chair', opening, { policy: 'gates' }), passage('the-floor', 'The floor', ending, { policy: 'hands' })] },
    ]
    Object.assign(handbook.policies, { gates: statement('gates', 'The chair in debate'), hands: statement('hands', 'Having the floor') })
    const folder = folderOf(handbook)
    const page = [...folder.keys()].find((file) => file.endsWith('rules-of-order/page.md'))!
    expect(folder.get(page)).toContain('Our rules.\n\n[The chair](./the-chair/page.md)\n')
    expect([...folder.keys()].filter((file) => /(gates|hands)\.rego$/.test(file)).map((file) => file.split('/').slice(-2).join('/'))).toEqual(['the-chair/gates.rego', 'the-floor/hands.rego'])
    expect(handbookFromFolder(folder).pnp).toEqual(handbook.pnp)
    expect(wordsAt(handbook, homesOf(handbook).get('hands'))?.text).toBe(ending)
    expect(problemsIn(handbook).filter(({ code }) => code.startsWith('passage-'))).toEqual([])
  })
})

describe('words, as a page sets them out', () => {
  it('have the link to a passage of several lines at the end of it', () => {
    const [two, list] = ['One thing.\n\nAnd more of it.', '- First.\n- Second.']
    const blocks = blocksOfWords(`${two}\n\n${list}\n- Third.`, [passage('two', 'Two', two), passage('list', 'List', list)])
    expect(blocks.map((block) => (block.kind === 'text' ? [block.passage?.id, block.ends?.id] : block.items.map(({ passage: starts, ends }) => [starts?.id, ends?.id])))).toEqual([
      ['two', undefined],
      [undefined, 'two'],
      [['list', undefined], [undefined, 'list'], [undefined, undefined]],
    ])
  })

  it('are paragraphs and lists as deep as they are set in, each with its mark, and which are passages', () => {
    const blocks = blocksOfWords(RULES, [HARVESTING, DOGS])
    expect(blocks.map(({ kind }) => kind)).toEqual(['text', 'list', 'text'])
    const [, list] = blocks
    if (list.kind !== 'list') throw new Error('no list')
    expect(list.items.map(({ mark, passage: { id } = {} as Passage }) => [mark, id])).toEqual([['1.', undefined], ['2.', 'harvesting'], ['3.', 'dogs']])
    expect(list.items[1].text.replace(/\s+/g, ' ')).toBe('Harvesting any plot but your own is prohibited, unless its gardener says yes.')
    expect(list.items.map(({ ends }) => ends?.id)).toEqual([undefined, 'harvesting', 'dogs'])
    expect(list.items[2].inner).toEqual([{ kind: 'list', items: [expect.objectContaining({ text: 'on a leash;' }), expect.objectContaining({ text: 'and not on the beds.' })] }])
  })
})
