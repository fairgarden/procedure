import { describe, expect, it } from 'vitest'
import { checklistOf, formFor, itemIn, othersOf, questionsIn, readBy, standingOfItem } from '../lib/handbook/checklist.ts'
import { addCommittee, addPosition } from '../lib/forms/outline.ts'
import { check } from '../lib/handbook/checks.ts'
import { policyText } from '../lib/handbook/english.ts'
import { folderOf, handbookFromFolder, staleIn } from '../lib/handbook/folder.ts'
import { emptyHandbook, type Handbook, type StatementPolicy } from '../lib/handbook/model.ts'
import { whoeverIn } from '../lib/handbook/left-to.ts'
import { inOrderOfCount, likelyIn, nameTagsIn, saidOtherwise } from '../lib/handbook/name-tags.ts'
import { apart, readAnswers, together, tooLong, type Question } from '../lib/handbook/questions.ts'
import { standardNamed, standardsIn } from '../lib/handbook/standards.ts'
import { buildStarter, STARTERS } from '../lib/handbook/starters.ts'
import { TAG_COLORS } from '../lib/handbook/tag-colors.ts'
import { answering, type Given } from './helpers/answering.ts'
import { asker } from './helpers/asking.ts'
import { readFileSync } from 'node:fs'

/**
 * What color somebody's name tag is, as id asks it with their roles: of
 * documents written from the answers to the questions, by hand, or not at all,
 * built with procedure's own policies as a distribution builds them.
 */

const TAG = 'accounts.fairgarden.org/policies/name-tag'
const COLORS = 'accounts.fairgarden.org/policies/name-tag-colors'
const ID = 'what-color-name-tags-are'

const TAGS = STARTERS.find(({ id }) => id === 'name-tag-colors')!

const group = (): Handbook => {
  const handbook = emptyHandbook('Maple Street')
  for (const title of ['President', 'Secretary', 'Treasurer']) addPosition(handbook, title, ['officers'])
  addPosition(handbook, 'Head of the Garden Committee', [])
  for (const name of ['Finance Committee', 'Garden Committee', 'Events Committee']) addCommittee(handbook, name)
  return handbook
}
const answered = (given: Given = {}, handbook = group()): Handbook => {
  buildStarter(handbook, TAGS, answering(TAGS.questions!, given))
  return handbook
}
const USUAL = { orange: 'the treasurer and the Finance Committee', purple: 'the secretary', green: 'the Garden Committee' }
/** The same, with its words changed by hand. */
const byHand = (handbook: Handbook, change: (text: string) => string): Handbook => {
  const policy = handbook.policies[ID] as StatementPolicy
  policy.text = change(policy.text)
  return handbook
}
const wordsOf = (handbook: Handbook) => policyText(handbook.policies[ID], { currency: 'USD' })
const problems = async (handbook: Handbook) => (await check(handbook)).report.problems.filter(({ about }) => about.kind === 'policy' && about.id === ID).map(({ code, what, color }) => ({ code, what, color }))

describe('what the documents say', () => {
  it('is one sentence with each color in use, white for everybody else, and which of two colors counts', () => {
    expect(wordsOf(answered(USUAL))).toBe(
      'Name tags are orange for the treasurer and the Finance Committee, purple for the secretary, green for the Garden Committee, and white for everybody else. Somebody with two of these roles has the color of their position before that of a committee, and otherwise the color that comes first here.'
    )
    expect(wordsOf(answered({ blue: 'The Events Committee.' }))).toBe('Name tags are blue for the Events Committee, and white for everybody else.')
    expect(wordsOf(answered({ purple: 'nobody', blue: 'the Events Committee', 'everybody-else': 'yellow' }))).toBe('Name tags are blue for the Events Committee, and yellow for everybody else.')
  })

  it('is that they are white, where no color is anybody’s', () => {
    expect(wordsOf(answered())).toBe('Name tags are white for everybody.')
    expect(wordsOf(answered({ 'everybody-else': 'green' }))).toBe('Name tags are green for everybody.')
  })

  it('has the first of two colors, whatever it is for, where that is what they chose', () => {
    expect(wordsOf(answered({ ...USUAL, 'which-counts': 'first-here' }))).toContain('Somebody with two of these roles has the color that comes first here.')
  })

  it('has what is every member’s last, since anybody else with a color is one of them', () => {
    expect(wordsOf(answered({ orange: 'every member', green: 'the Garden Committee' }))).toContain('green for the Garden Committee, orange for every member, and white for everybody else')
  })

  it('fills the standard, and is for the members to read', () => {
    const handbook = answered(USUAL)
    expect(standardNamed(COLORS)?.kind).toBe('statement')
    expect(standardsIn(handbook).get(COLORS)?.id).toBe(ID)
    expect(handbook.policies[ID].readers).toBe('members')
  })
})

describe('what id asks', () => {
  it('is told the roles, and answered with a color and what it is for', () => {
    expect(standardNamed(TAG)).toMatchObject({ kind: 'statement', facts: { roles: 'choice' } })
  })

  it('has no answer where the documents say nothing', async () => {
    const ask = await asker(group())
    expect(ask(TAG, { roles: ['Treasurer'] })).toBeUndefined()
  }, 60_000)

  it('is the first of somebody’s roles that has one, their position before a committee', async () => {
    const ask = await asker(answered(USUAL))
    const tag = (...roles: string[]) => ask(TAG, { roles }).terms
    expect(tag('Treasurer')).toEqual({ color: 'orange', role: 'Treasurer' })
    expect(tag('finance-committee')).toEqual({ color: 'orange', role: 'Finance Committee' })
    expect(tag('Secretary', 'Finance Committee')).toEqual({ color: 'purple', role: 'Secretary' })
    expect(tag('Finance Committee', 'Treasurer')).toEqual({ color: 'orange', role: 'Treasurer' })
    expect(tag('Garden Committee', 'Finance Committee')).toEqual({ color: 'orange', role: 'Finance Committee' })
    // A position on a committee is one of those on it.
    expect(tag('Head of the Garden Committee', 'Garden Committee')).toEqual({ color: 'green', role: 'Garden Committee' })
    for (const roles of [[], ['President'], ['Events Committee'], ['Choir Committee']]) expect(tag(...roles)).toEqual({ color: 'white' })
    expect(ask(TAG, {})).toMatchObject({ terms: {}, missing: ['roles'] })
  }, 60_000)

  it('is a color with no role, where it is every member’s, and everybody else’s as they said', async () => {
    const all = await asker(answered({ green: 'every member', orange: 'the Finance Committee' }))
    expect(all(TAG, { roles: [] }).terms).toEqual({ color: 'green' })
    expect(all(TAG, { roles: ['Finance Committee'] }).terms).toEqual({ color: 'orange', role: 'Finance Committee' })
    const rest = await asker(answered({ orange: 'the Finance Committee', 'everybody-else': 'blue' }))
    expect(rest(TAG, { roles: [] }).terms).toEqual({ color: 'blue' })
    const white = await asker(answered())
    expect(white(TAG, { roles: ['Treasurer'] }).terms).toEqual({ color: 'white' })
  }, 90_000)

  it('is an officer’s by the office they hold, and by its name for a board or an executive committee', async () => {
    const ask = await asker(answered({ red: 'the officers', yellow: 'the executive committee' }))
    expect(ask(TAG, { roles: ['Secretary'] }).terms).toEqual({ color: 'red', role: 'Secretary' })
    expect(ask(TAG, { roles: [] }).terms).toEqual({ color: 'white' })
  }, 60_000)

  it('is that of whoever is there, beside a name that is nobody here', async () => {
    const ask = await asker(answered({ orange: 'the bookkeeper or the Finance Committee', blue: 'the heads of the Events Committee and the Garden Committee' }))
    expect(ask(TAG, { roles: ['Finance Committee'] }).terms).toEqual({ color: 'orange', role: 'Finance Committee' })
    // What is said of the one could be meant of the other: they have none, rather than all of a committee.
    for (const role of ['Events Committee', 'Garden Committee']) expect(ask(TAG, { roles: [role] }).terms).toEqual({ color: 'white' })
  }, 60_000)

  it('is the first in the words, where they say that, or not which: and the position, of two roles with one color', async () => {
    const both = ['Secretary', 'Finance Committee']
    const chosen = await asker(answered({ ...USUAL, 'which-counts': 'first-here' }))
    expect(chosen(TAG, { roles: both }).terms).toEqual({ color: 'orange', role: 'Finance Committee' })
    expect(chosen(TAG, { roles: ['Finance Committee', 'Treasurer'] }).terms).toEqual({ color: 'orange', role: 'Treasurer' })
    const unsaid = await asker(byHand(answered(USUAL), (text) => text.replace(/ Somebody with two.*$/, '')))
    expect(unsaid(TAG, { roles: both }).terms).toEqual({ color: 'orange', role: 'Finance Committee' })
    const last = await asker(byHand(answered({ green: 'everybody', orange: 'the Finance Committee', 'which-counts': 'first-here' }), () => 'Name tags are green for {green}, and orange for {orange}. Two of them: {which-counts}.'))
    expect(last(TAG, { roles: ['Finance Committee'] }).terms).toEqual({ color: 'orange', role: 'Finance Committee' })
    expect(last(TAG, { roles: ['Secretary'] }).terms).toEqual({ color: 'green' })
  }, 120_000)

  it('goes by the words as they are now: in another order, or written over by hand', async () => {
    const handbook = answered(USUAL)
    const policy = handbook.policies[ID] as StatementPolicy
    policy.text = 'Green is for {green}, orange for {orange}. {everybody-else} for the rest.'
    const ask = await asker(handbook)
    expect(ask(TAG, { roles: ['Garden Committee', 'Finance Committee'] }).terms).toEqual({ color: 'green', role: 'Garden Committee' })
    // One that they do not have any more, no program goes by either.
    expect(ask(TAG, { roles: ['Secretary'] }).terms).toEqual({ color: 'white' })
    // In words of their own, with no term for any color, nobody has one.
    handbook.policies[ID] = { ...policy, text: 'Name tags are orange for the treasurer.', terms: [] }
    expect((await asker(handbook))(TAG, { roles: ['Treasurer'] }).terms).toEqual({ color: 'white' })
  }, 90_000)
})

describe('an organization that is a part of another', () => {
  const parent = () => {
    const handbook = emptyHandbook('Hill Trust')
    addPosition(handbook, 'Treasurer', ['officers'])
    addCommittee(handbook, 'Garden Committee')
    return handbook
  }

  it('goes by the parent’s where it says nothing itself, and by both where both do, the parent first', async () => {
    const theirs = answered({ blue: 'the Garden Committee' }, parent())
    // What a parent says for itself is its own affair, unless it says that it binds those who follow it.
    expect((await asker(group(), theirs))(TAG, { roles: ['Garden Committee'] })).toBeUndefined()
    theirs.policies[ID].bindsFollowers = true
    const alone = await asker(group(), theirs)
    expect(alone(TAG, { roles: ['Garden Committee'] }).terms).toEqual({ color: 'blue', role: 'Garden Committee' })
    expect(alone(TAG, { roles: ['Treasurer'] }).terms).toEqual({ color: 'white' })
    const both = await asker(answered(USUAL), theirs)
    expect(both(TAG, { roles: ['Garden Committee'] }).terms).toEqual({ color: 'blue', role: 'Garden Committee' })
    expect(both(TAG, { roles: ['Treasurer'] }).terms).toEqual({ color: 'orange', role: 'Treasurer' })
    const own = await asker(answered(USUAL), parent())
    expect(own(TAG, { roles: ['Garden Committee'] }).terms).toEqual({ color: 'green', role: 'Garden Committee' })
  }, 120_000)
})

describe('a role that is renamed, or gone', () => {
  it('is pointed out, with the color that is nobody’s for it', async () => {
    const handbook = answered(USUAL)
    expect(await problems(handbook)).toEqual([])
    handbook.committees['garden-committee'].name = 'Grounds Committee'
    delete handbook.positions.treasurer
    expect(await problems(handbook)).toEqual([
      { code: 'color-is-nobodys', what: 'the treasurer', color: 'orange' },
      { code: 'color-is-nobodys', what: 'the Garden Committee', color: 'green' },
    ])
  }, 60_000)

  it('is not, before anybody has said who does what', async () => {
    expect(await problems(answered(USUAL, emptyHandbook('Test')))).toEqual([])
  }, 60_000)
})

describe('whose a color is', () => {
  const read = (words: string) => {
    const [orange] = nameTagsIn(answered({ orange: words }))!.colors
    return [orange.roles, orange.unknown]
  }

  it.each([
    ['the treasurer and the bookkeeper', ['position:treasurer'], ['the bookkeeper']],
    ['our greeter, the treasurer, the clerk and the Finance Committee', ['position:treasurer', 'committee:finance-committee'], ['our greeter', 'the clerk']],
    ['the heads of the Finance Committee and the Garden Committee', [], ['the heads of the Finance Committee']],
    ['the volunteers in the Finance Committee and the Garden Committee', [], ['the volunteers in the Finance Committee']],
    ['whoever runs the pantry and the Garden Committee', [], ['whoever runs the pantry']],
    // Nothing comes after it that it could be meant of.
    ['the Garden Committee and the heads of the Finance Committee', ['committee:garden-committee'], ['the heads of the Finance Committee']],
    ['the treasurer, once two officers agree', [], ['the treasurer, once two officers agree']],
    ['everybody', ['membership'], []],
    ['Everyone', ['membership'], []],
    ['all members', ['membership'], []],
    ['everybody and the treasurer', ['membership', 'position:treasurer'], []],
  ])('is each of them who is there: “%s”', (words, roles, unknown) => {
    expect(read(words)).toEqual([roles, unknown])
  })

  it('is no more than a color: who may do something is nobody, where any of them is', () => {
    for (const words of ['the treasurer and the bookkeeper', 'the bookkeeper or the Finance Committee', 'everybody', 'everyone and the treasurer']) {
      expect(whoeverIn(group(), words, { everybody: true }).roles).toEqual([])
    }
  })
})

describe('words that were changed by hand', () => {
  const said = (change: (text: string) => string, given: Given = USUAL) => saidOtherwise(byHand(answered(given), change)).map(({ said, color, what }) => [said, color, what])
  const TREASURER = USUAL.orange

  it('are pointed out, where they say another color than the apps go by', () => {
    expect(said((text) => text.replace('orange for', 'blue for'))).toEqual([['blue', 'orange', TREASURER]])
    expect(said((text) => text.replace('orange for', 'purple for').replace('purple for {purple}', 'orange for {purple}'))).toEqual([
      ['purple', 'orange', TREASURER],
      ['orange', 'purple', 'the secretary'],
    ])
    expect(said((text) => text.replace('orange for {orange}', 'blue for the auditor and {orange}'))).toEqual([['blue', 'orange', TREASURER]])
    expect(said((text) => text.replace('orange for', 'white for'))).toEqual([['white', 'orange', TREASURER]])
    expect(said((text) => text.replace('{everybody-else} for', 'yellow for'))).toEqual([['yellow', 'white', undefined]])
  })

  it.each([
    ['Name tags are blue for the auditor, orange for {orange}, purple for {purple} and green for {green}.'],
    ['Name tags are orange for {orange}, purple for {purple}, green for {green}, and blue for the auditor.'],
    ['Name tags are orange for {orange}, purple for {purple} and green for {green}. The auditor’s is blue.'],
    ['Name tags are orange for {orange}, purple for {purple} and green for {green}. Blue is for the auditor.'],
    ['Name tags are orange for {orange}, purple for {purple} and green for {green}. The auditor has a blue one.'],
    ['Name tags are orange for {orange}, purple for {purple} and green for {green}. The auditor wears a blue name tag.'],
    ['Name tags are orange for {orange}, purple for {purple} and green for {green}. Everybody on the Choir Committee gets blue, too.'],
    ['**Blue** for the auditor, orange for {orange}, purple for {purple} and green for {green}. The rest are white.'],
  ])('are, where nobody has the color as the apps have it: %s', (text) => {
    expect(said(() => text)).toEqual([['blue', undefined, undefined]])
  })

  it.each([
    ['{orange} is orange, {purple} is purple, and {green} is green.'],
    ['Orange is for {orange}; for {purple}, purple; and green goes to {green}.'],
    ['Name tags are for {orange} orange, for {purple} purple and for {green} green.'],
    ['Name tags:\n\n- Orange: {orange}\n- Purple: {purple}\n- **Green**: {green}'],
    ['Name tags are orange for {orange}, purple for {purple} and green for {green}. Ask for one at the blue shed, or at the Red Hook Garden.'],
    ['Name tags are orange for {orange}, purple for {purple} and green for {green}. Lanyards are blue for visitors, and the shed is red.'],
    ['Name tags are orange for {orange}, purple for {purple} and green for {green}. None is blue, and red is not used.'],
    ['Name tags are orange for {orange}, purple for {purple}, green for {green}, and white for everybody else.'],
    ['Name tags are orange for {orange}, purple for {purple} and green for {green}. Mrs. Green’s are in the drawer that is yellow.'],
    ['Los gafetes son de color azul para {orange}, rojo para {purple} y verde para {green}, de toda la red.'],
    ['Etiquetas: naranja, para la red {green}. {orange}. {purple}.'],
  ])('are not, where they say the same, or say it of something else, or in another language: %s', (text) => {
    expect(said(() => text)).toEqual([])
  })

  it('are advice, in the draft; and not before anything was changed, or where a parent says it', async () => {
    for (const given of [{}, USUAL, { ...USUAL, 'everybody-else': 'blue' }, { green: 'every member', 'which-counts': 'first-here', orange: 'the treasurer' }]) expect(said((text) => text, given)).toEqual([])
    expect(await problems(byHand(answered(USUAL), (text) => text.replace('orange for', 'blue for')))).toEqual([{ code: 'color-said-otherwise', what: TREASURER, color: 'orange' }])
  }, 60_000)

  it('of its own, with no color that a program knows, are nobody’s as the apps have it', () => {
    const handbook = answered(USUAL)
    handbook.policies[ID] = { ...(handbook.policies[ID] as StatementPolicy), text: 'Name tags are orange for the treasurer.', terms: [] }
    expect(saidOtherwise(handbook)).toEqual([{ policy: ID, code: 'color-said-otherwise', said: 'orange' }])
  })
})

describe('the question', () => {
  const asks = (handbook: Handbook) => questionsIn(handbook, formFor(TAGS)!)
  const color = (handbook: Handbook, id: string) => asks(handbook).find((question) => question.id === id) as Extract<Question, { kind: 'text' }>

  it('is beside checking somebody’s details, and nobody is told that they lack it', () => {
    const handbook = group()
    const item = itemIn(handbook, 'name-tag-colors')!
    expect([item.beside, item.milestone]).toEqual(['checking-details', 'growing'])
    expect(checklistOf(handbook).map(({ id }) => id)).not.toContain('name-tag-colors')
    expect(othersOf(handbook).map(({ id }) => id)).toContain('name-tag-colors')
    const settled = answered(USUAL)
    const on = checklistOf(settled).map(({ id }) => id)
    expect(on[on.indexOf('checking-details') + 1]).toBe('name-tag-colors')
    expect(standingOfItem(settled, item)).toBe('settled')
    expect(othersOf(settled).map(({ id }) => id)).not.toContain('name-tag-colors')
  })

  it('offers whoever each color most often is, of those they have, and picks nobody', () => {
    const handbook = group()
    expect(Object.fromEntries(TAG_COLORS.map((each) => [each, color(handbook, each).offers]))).toEqual({
      orange: ['the treasurer', 'the Finance Committee'],
      purple: ['the secretary'],
      red: [],
      yellow: [],
      blue: ['the Events Committee'],
      green: ['the Garden Committee'],
    })
    for (const each of TAG_COLORS) expect(color(handbook, each).value).toBe('')
    // A color that is most likely nobody's is out of the way, but not all of them.
    expect(TAG_COLORS.filter((each) => color(handbook, each).more)).toEqual(['red', 'yellow'])
    expect(TAG_COLORS.filter((each) => color(emptyHandbook('Test'), each).more)).toEqual([])
    expect(asks(handbook).slice(-2)).toMatchObject([{ id: 'everybody-else', value: 'white' }, { id: 'which-counts', value: 'position-first' }])
  })

  it('has purple for a committee that signs people up, and then not for the secretary', () => {
    const handbook = group()
    addCommittee(handbook, 'Credentialing Committee')
    expect(likelyIn(handbook).get('purple')).toEqual(['the Credentialing Committee'])
    Object.values(handbook.positions).find(({ title }) => title === 'Secretary')!.duties = 'Keeps the list of members.'
    expect(likelyIn(handbook).get('purple')).toEqual(['the secretary', 'the Credentialing Committee'])
  })

  it('is answered by what is ticked and what is typed, together', () => {
    const read = (sent: unknown) => readAnswers(readBy(group(), formFor(TAGS)!), (id) => (id === 'orange' ? sent : '')).text('orange')
    expect(read(['the treasurer', 'the Finance Committee', ''])).toBe('the treasurer and the Finance Committee')
    expect(read(['the treasurer', 'the auditor'])).toBe('the treasurer and the auditor')
    expect(read('')).toBe('')
    expect(read('the auditor')).toBe('the auditor')
    // Whoever has it already is not named twice.
    expect(read(['the treasurer', 'the treasurer and the auditor'])).toBe('the treasurer and the auditor')
  })

  it.each([
    [['the treasurer'], ''],
    [['the treasurer', 'the Finance Committee'], ''],
    [['the treasurer'], 'the auditor'],
    [['the treasurer'], 'the auditor and the president'],
    [['the Committee for Plants and the Pond'], 'the auditor'],
    [[], 'the treasurer of the Finance Committee'],
  ])('is ticked and typed again as it was: %j and “%s”', (ticked, others) => {
    const offers = ['the treasurer', 'the Finance Committee', 'the Committee for Plants', 'the Committee for Plants and the Pond']
    const again = apart(offers, together([...ticked, others]))
    expect(again.ticked.toSorted()).toEqual(ticked.toSorted())
    expect(again.others).toBe(others)
  })

  it('names a committee that has “and” in it beside another', () => {
    const handbook = group()
    addCommittee(handbook, 'Committee for Plants and the Pond')
    const said = together(['the treasurer', 'the Committee for Plants and the Pond'])
    expect(nameTagsIn(answered({ green: said }, handbook))?.colors[0].unknown).toEqual([])
    const typed = together(['the treasurer', 'the Finance Committee', 'the Committee for Plants and the Pond'])
    expect(nameTagsIn(answered({ green: typed }, handbook))?.colors[0].roles).toHaveLength(3)
  })

  it('has room for every committee there is, and says so rather than cut one short where there is not', () => {
    const questions = readBy(group(), formFor(TAGS)!)
    const names = Array.from({ length: 40 }, (_, index) => `the Garden Committee of Block ${index + 1}`)
    const given = (sent: unknown) => (id: string) => (id === 'green' ? sent : '')
    expect(readAnswers(questions, given([...names, ''])).text('green')).toBe(together([...names, '']))
    expect(tooLong(questions, given([...names, '']))).toEqual([])
    // What is kept is read whole again.
    expect(readAnswers(questions, given(together(names))).text('green')).toBe(together(names))
    expect(tooLong(questions, given([...names, 'x'.repeat(401)]))).toEqual([{ label: 'Whose name tag is green?', most: 400, typed: true }])
    expect(tooLong(questions, given('x'.repeat(401)))).toEqual([{ label: 'Whose name tag is green?', most: 400, typed: true }])
    expect(tooLong(questions, given([...names, ...names.map((name) => `${name} West`), ...names.map((name) => `${name} East`), '']))).toEqual([{ label: 'Whose name tag is green?', most: 4000, typed: false }])
  })

  it('starts from which of two counts as the documents have it now', () => {
    const which = (handbook: Handbook) => asks(handbook).find(({ id }) => id === 'which-counts')!.value
    expect(which(answered({ ...USUAL, 'which-counts': 'first-here' }))).toBe('first-here')
    expect(which(byHand(answered(USUAL), (text) => text.replace(/ Somebody with two.*$/, '')))).toBe('first-here')
    // Of one color, there is nothing to say, and what they said stays.
    expect(which(answered({ orange: 'the treasurer' }))).toBe('position-first')
  })

  it('starts from what the documents say now, whatever it was answered before', () => {
    const handbook = answered(USUAL)
    const policy = handbook.policies[ID] as StatementPolicy
    const term = policy.terms!.find(({ id }) => id === 'purple')!
    if (term.type === 'text') term.value = 'the president'
    policy.terms = policy.terms!.filter(({ id }) => id !== 'green')
    policy.text = policy.text.replace(', green for {green}', '')
    expect(color(handbook, 'purple').value).toBe('the president')
    expect(color(handbook, 'green').value).toBe('')
    expect(color(handbook, 'green').unread).toBeUndefined()
    expect(color(handbook, 'orange').value).toBe(USUAL.orange)
  })
})

describe('a color that is added', () => {
  const D = 'app/[tenant]/[locale]/[prefs]/[flags]'
  const file = (path: string) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8')

  it('is in the standard, on each swatch, and in every text that names one', () => {
    expect(standardNamed(COLORS)?.terms).toEqual([...TAG_COLORS, 'everybody-else', 'which-counts'])
    expect([...file('lib/ui/swatch.module.css').matchAll(/data-color='([a-z]+)'\] \{\s+background-color: var\(--\1\d+\)/g)].map(([, color]) => color).toSorted()).toEqual([...TAG_COLORS].toSorted())
    const texts = [`${D}/_locales/en.ftl`, `${D}/drafts/_locales/en.ftl`, `${D}/drafts/[draft]/_locales/en.ftl`].flatMap((path) => [...file(path).matchAll(/\{ \$(?:color|said) ->\n([\s\S]*?)\n {2}\}/g)].map(([, choices]) => choices))
    expect(texts.length).toBeGreaterThan(8)
    for (const choices of texts) {
      const named = [...choices.matchAll(/^ *\*?\[([a-z]+)\] (.+)$/gm)].filter(([, color]) => color !== 'other' && color !== 'white')
      expect(named.map(([, color]) => color)).toEqual([...TAG_COLORS])
      for (const [, color, words] of named) expect(words.toLowerCase()).toContain(color)
    }
  })
})

describe('the policy as files', () => {
  it('is the same again when it is read back, and written the same again', () => {
    const handbook = answered(USUAL)
    const files = folderOf(handbook)
    const again = handbookFromFolder(files)
    expect(staleIn(files, again)).toEqual([])
    expect(again.policies[ID]).toEqual(handbook.policies[ID])
    expect(inOrderOfCount(again, nameTagsIn(again)!)).toEqual(inOrderOfCount(handbook, nameTagsIn(handbook)!))
  })
})
