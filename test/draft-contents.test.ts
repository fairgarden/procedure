import { describe, expect, test } from 'vitest'
import { listedIn } from '../lib/checklist-page.ts'
import { accountedFor, changesBeside } from '../lib/draft-contents.ts'
import { addChapter, addProcedure } from '../lib/forms/outline.ts'
import { buildBasic, usualAnswers } from '../lib/handbook/basics.ts'
import { checklistOf, formFor, goesBy, itemIn } from '../lib/handbook/checklist.ts'
import { FIRST_QUESTIONS, writeFirst } from '../lib/handbook/first.ts'
import { emptyHandbook, type Handbook } from '../lib/handbook/model.ts'
import { readAnswers } from '../lib/handbook/questions.ts'
import { sidesOf, wholeOf } from '../lib/handbook/text.ts'

/** The first bylaws of a group, as one page of questions writes them, with whatever is answered otherwise than most do. */
const firstBylaws = (otherwise: Record<string, string> = {}): Handbook => {
  const handbook = emptyHandbook()
  const said: Record<string, string> = { name: 'Elm Street', purpose: 'To look after a shared garden', ...otherwise }
  writeFirst(
    handbook,
    readAnswers(FIRST_QUESTIONS, (id) => {
      if (Object.hasOwn(said, id)) return said[id]
      const question = FIRST_QUESTIONS.find((candidate) => candidate.id === id)
      return question?.kind === 'number' ? String(question.value) : question?.value
    })
  )
  return handbook
}

/** Answer an item's questions the way most do. */
const answer = (handbook: Handbook, id: string) => {
  const item = itemIn(handbook, id)!
  if (item.basic) return buildBasic(handbook, item.basic, usualAnswers(item.basic.questions))
  const form = item.form ?? formFor(item.starters[0])!
  form.build(handbook, usualAnswers(form.questions))
}

const drafted = (draft: Handbook, inForce: Handbook) => listedIn(draft, 'd', inForce).filter(({ standing }) => standing === 'drafting')
const beside = (draft: Handbook, inForce: Handbook) => changesBeside(inForce, draft, draft, drafted(draft, inForce)).map(({ path, change }) => `${path}: ${change}`)

describe('what a draft has in it, beside what it checks off', () => {
  test('with nothing checked off, it is every change', () => {
    const inForce = firstBylaws()
    const draft = structuredClone(inForce)
    draft.organization.name = 'Elm Street Garden'
    expect(drafted(draft, inForce)).toEqual([])
    expect(beside(draft, inForce)).toEqual(['organization.json: changed'])
  })

  test('a first draft, with nothing in force, has nothing in it but what it checks off', () => {
    const nothing = emptyHandbook()
    // As most answer its page of questions; with a board the members elect; one there to support another; a group that is just starting; and one that said what it does.
    for (const said of [{}, { votes: 'elect' }, { votes: 'supporting' }, { starting: 'new', founders: 'Ana\nBen' }, { kind: 'charity' }] as Record<string, string>[]) {
      const draft = firstBylaws(said)
      const checked = drafted(draft, nothing)
      expect(checked.length, JSON.stringify(said)).toBeGreaterThan(8)
      // Not its bylaws, its officers or its name, which its items wrote; nor any rule or procedure, each of which is some item's.
      expect(beside(draft, nothing), JSON.stringify(said)).toEqual([])
      const accounted = accountedFor(draft, checked)
      expect([...Object.keys(draft.policies).map((id) => `policies/${id}.json`), ...Object.keys(draft.procedures).map((id) => `procedures/${id}.json`)].filter((path) => !accounted.has(path))).toEqual([])
    }
    // What the group said it does is what its list goes by, and no change to its documents.
    const about = firstBylaws()
    about.checklist = { about: ['grows', 'space'] }
    expect(beside(about, nothing)).toEqual([])
  })

  test('what somebody wrote by hand into a first draft is listed beside its items', () => {
    const nothing = emptyHandbook()
    const draft = firstBylaws()
    // An article of their own.
    draft.bylaws.articles.push({ id: 'our-rules', title: 'Our rules', sections: [{ id: 'plots', title: 'Plots', text: 'Whoever misses three meetings loses their plot.' }] })
    // An officer nobody was asked about, a chapter with words of its own, something asked of local groups, and another notice for changing the bylaws.
    draft.positions.bookkeeper = { id: 'bookkeeper', title: 'Bookkeeper', on: ['officers'] }
    addChapter(draft, 'House rules').intro = 'Whoever misses three meetings loses their plot.'
    draft.checklist = { ...draft.checklist, local: [{ id: 'keys', title: 'Keys', place: 'pnp' }] }
    expect(beside(draft, nothing)).toEqual(['bylaws/articles.json: changed', 'pnp/chapters.json: changed', 'positions/bookkeeper.json: added', 'checklist.json: added'])
    draft.bylaws.changes.noticeDays += 1
    // That one is as its item wrote it no longer; but nothing here can tell, so it stays the item's: see `changesBeside`.
    expect(beside(draft, nothing)).toEqual(['bylaws/articles.json: changed', 'pnp/chapters.json: changed', 'positions/bookkeeper.json: added', 'checklist.json: added'])
  })

  test('how the bylaws change is listed with the first article, unless its own item has it', () => {
    const nothing = emptyHandbook()
    const draft = emptyHandbook('Elm Street')
    draft.bylaws.articles.push({ id: 'our-rules', title: 'Our rules', sections: [{ id: 'plots', title: 'Plots', text: 'Whoever misses three meetings loses their plot.' }] })
    expect(beside(draft, nothing)).toContain('bylaws/changes.json: added')
    answer(draft, 'changing-the-bylaws')
    expect(drafted(draft, nothing).map(({ item }) => item.id)).toContain('changing-the-bylaws')
    expect(beside(draft, nothing).filter((one) => one.startsWith('bylaws/changes.json'))).toEqual([])
    // Of a group with a chapter in force, and numbers of its own with it: new all the same.
    const before = emptyHandbook('Elm Street')
    addChapter(before, 'Tools')
    before.bylaws.changes.noticeDays = 30
    const next = structuredClone(before)
    answer(next, 'changing-the-bylaws')
    expect(beside(next, before).filter((one) => one.startsWith('bylaws/changes.json'))).toEqual([])
  })

  test('a first draft with nothing of the list in it lists whatever it has', () => {
    const nothing = emptyHandbook()
    const draft = emptyHandbook()
    draft.organization.name = 'Elm Street'
    expect(drafted(draft, nothing)).toEqual([])
    expect(beside(draft, nothing)).toEqual(['organization.json: changed'])
  })

  test('what an item wrote is not listed again as its files, nor as the list it was put in', () => {
    const inForce = firstBylaws()
    const items = ['committees', 'holding-a-meeting', 'your-committees', 'adopting-a-budget', 'each-members-share', 'when-rules-are-broken', 'grievances', 'keeping-records']
    // Each is on the list of a group like this one: none is passed over here.
    expect(items.filter((id) => !checklistOf(inForce).some((item) => item.id === id))).toEqual([])
    for (const id of items) {
      const draft = structuredClone(inForce)
      answer(draft, id)
      expect(drafted(draft, inForce).map(({ item }) => item.id), id).toContain(id)
      expect(beside(draft, inForce), id).toEqual([])
    }
  })

  test('a rule that was in force and reads another way now is listed, whatever goes by it', () => {
    const inForce = firstBylaws()
    const draft = structuredClone(inForce)
    // A procedure that turns on a rule of the bylaws in force, and that rule made to read another way.
    answer(draft, 'holding-a-meeting')
    const [procedure] = Object.values(draft.procedures).filter(({ id }) => !Object.hasOwn(inForce.procedures, id))
    const turnsOn = goesBy(procedure).filter((id) => Object.hasOwn(inForce.policies, id))
    expect(turnsOn.length).toBeGreaterThan(0)
    expect(beside(draft, inForce)).toEqual([])
    const [rule] = turnsOn
    draft.policies[rule] = { ...draft.policies[rule], title: `${draft.policies[rule].title}, as amended` }
    expect(beside(draft, inForce)).toEqual([`policies/${rule}.json: changed`])
    // Nothing an item accounts for is one that was there before it.
    expect([...accountedFor(draft, drafted(draft, inForce))].filter((path) => path === `policies/${rule}.json`)).toEqual([])
  })

  test('a rule somebody wrote by hand is listed with its section, even once an item’s procedure turns on it', () => {
    const inForce = firstBylaws()
    const draft = structuredClone(inForce)
    answer(draft, 'holding-a-meeting')
    expect(beside(draft, inForce)).toEqual([])
    // Written into the bylaws by hand, with words of its own.
    draft.policies['who-may-speak'] = { ...structuredClone(Object.values(inForce.policies)[0]), id: 'who-may-speak', title: 'Who may speak' }
    draft.bylaws.articles[0].sections.push({ id: 'who-may-speak', title: 'Who may speak', text: 'Anyone may speak once.', policy: 'who-may-speak' })
    const listed = ['bylaws/articles.json: changed', 'policies/who-may-speak.json: added']
    expect(beside(draft, inForce)).toEqual(listed)
    // And then picked on a step of the procedure the item wrote: it is still nobody's but theirs, and the procedure, which is as the item wrote it no longer, is listed with it.
    const [procedure] = Object.values(draft.procedures).filter(({ id }) => !Object.hasOwn(inForce.procedures, id))
    procedure.steps[0].policies.push({ policy: 'who-may-speak' } as (typeof procedure.steps)[number]['policies'][number])
    const withStep = [...listed, `procedures/${procedure.id}.json: added`, 'pnp/chapters.json: changed']
    expect(beside(draft, inForce)).toEqual(withStep)
    // With no words of its own it is listed too: nothing notes an item as having written it.
    delete draft.bylaws.articles[0].sections.at(-1)!.text
    expect(beside(draft, inForce)).toEqual(withStep)
  })

  test('a procedure somebody wrote by hand is listed, whatever its steps turn on and wherever it was put', () => {
    const inForce = firstBylaws()
    const draft = structuredClone(inForce)
    // Two of their own, each put to a vote: by the rule that says what it takes to decide, which the checklist counts as how a meeting is held.
    const chapter = addChapter(draft, 'How we do things')
    for (const title of ['Someone is asked to leave the group', 'Somebody wants to bring a dog']) {
      addProcedure(draft, { title, chapter: chapter.id }).steps.push({ id: 'vote', actor: 'The members', action: 'vote on it', policies: [{ policy: 'deciding-at-a-meeting' }] as Handbook['procedures'][string]['steps'][number]['policies'] })
    }
    const written = Object.keys(draft.procedures).map((id) => `procedures/${id}.json: added`)
    expect(written).toHaveLength(2)
    expect(beside(draft, inForce)).toEqual(expect.arrayContaining([...written, 'pnp/chapters.json: changed']))

    // And one put in the chapter of a program the draft started, where it goes unasked while that is the only chapter.
    const programs = structuredClone(inForce)
    // One program from the examples and one of the group's own: what each wrote is the item's.
    const { form } = itemIn(programs, 'your-programs')!
    form!.build(
      programs,
      readAnswers(form!.questions, (id) => {
        const question = form!.questions.find((candidate) => candidate.id === id)!
        if (question.kind === 'several') return [question.options[0].value]
        if (question.kind === 'rows') return [{ name: 'Workdays', about: 'We weed together' }]
        return question.kind === 'number' ? String(question.value) : question.value
      })
    )
    const started = programs.pnp.chapters.filter(({ program: is }) => is)
    expect(started).toHaveLength(2)
    expect(drafted(programs, inForce).map(({ item }) => item.id)).toContain('your-programs')
    expect(beside(programs, inForce)).toEqual([])
    for (const program of started) {
      const own = addProcedure(programs, { title: `Someone is asked to leave ${program.title}`, chapter: program.id })
      expect(beside(programs, inForce), program.title).toEqual(expect.arrayContaining([`procedures/${own.id}.json: added`, 'pnp/chapters.json: changed']))
    }
  })

  test('a task force named with the committees is the same item’s, with the list it is on', () => {
    const inForce = firstBylaws()
    const draft = structuredClone(inForce)
    const { form } = itemIn(draft, 'your-committees')!
    const others = form!.questions.find((question) => question.kind === 'rows')!
    const kinds = others.kind === 'rows' ? (others.columns.find(({ options }) => options?.some(({ label }) => /task force/i.test(label)))?.options ?? []) : []
    const taskForce = kinds.find(({ label }) => /^task force/i.test(label))
    expect(taskForce).toBeDefined()
    const kind = others.kind === 'rows' ? others.columns.find(({ options }) => options === kinds || options?.includes(taskForce!))!.id : ''
    form!.build(
      draft,
      readAnswers(form!.questions, (id) => {
        const question = form!.questions.find((candidate) => candidate.id === id)!
        if (question.id === others.id) return [{ name: 'Fence', [kind]: taskForce!.value }]
        return question.kind === 'number' ? String(question.value) : question.value
      })
    )
    expect(Object.values(draft.committees).some(({ taskForce: is }) => is)).toBe(true)
    expect(beside(draft, inForce)).toEqual([])
  })

  test('words somebody put over an item’s new chapter, or whose they said it is, keep the chapters on the list', () => {
    const inForce = firstBylaws()
    for (const id of ['holding-a-meeting', 'adopting-a-budget', 'your-committees', 'keeping-records']) {
      const draft = structuredClone(inForce)
      answer(draft, id)
      expect(beside(draft, inForce), id).toEqual([])
      const chapter = draft.pnp.chapters.find((candidate) => !candidate.program && !inForce.pnp.chapters.some((was) => was.id === candidate.id))!
      chapter.intro = 'Whoever misses three meetings loses their plot.'
      expect(beside(draft, inForce), id).toEqual(['pnp/chapters.json: changed'])
      delete chapter.intro
      chapter.owner = 'events-committee'
      expect(beside(draft, inForce), id).toEqual(['pnp/chapters.json: changed'])
    }
  })

  test('what an example wrote for a program, and somebody changed by hand since, has a row of its own', () => {
    const inForce = firstBylaws()
    const draft = structuredClone(inForce)
    const { form } = itemIn(draft, 'your-programs')!
    form!.build(
      draft,
      readAnswers(form!.questions, (id) => {
        const question = form!.questions.find((candidate) => candidate.id === id)!
        if (question.kind === 'several') return [question.options[0].value]
        return question.kind === 'number' ? String(question.value) : question.value
      })
    )
    expect(beside(draft, inForce)).toEqual([])
    const [program] = draft.pnp.chapters.filter(({ program: is }) => is)
    const procedure = draft.procedures[program.procedures[0]]
    procedure.purpose = 'So that the neighbors are told first.'
    expect(beside(draft, inForce)).toContain(`procedures/${procedure.id}.json: added`)
  })

  test('with nothing in force and no name yet, who votes is said by the item that asked', () => {
    const nothing = emptyHandbook()
    const draft = emptyHandbook()
    answer(draft, 'who-belongs')
    expect(drafted(draft, nothing).map(({ item }) => item.id)).toContain('who-belongs')
    expect(beside(draft, nothing).filter((row) => row.startsWith('organization.json'))).toEqual([])
  })

  test('a program of the group’s own with a long name is its item’s, as one with a short name is', () => {
    const inForce = firstBylaws()
    const draft = structuredClone(inForce)
    const { form } = itemIn(draft, 'your-programs')!
    form!.build(
      draft,
      readAnswers(form!.questions, (id) => {
        const question = form!.questions.find((candidate) => candidate.id === id)!
        if (question.kind === 'several') return []
        if (question.kind === 'rows') return [{ name: 'Saturday Morning Children’s Gardening and Nature Workshop for Families', about: 'We garden with children' }]
        return question.kind === 'number' ? String(question.value) : question.value
      })
    )
    expect(draft.pnp.chapters.filter(({ program }) => program)).toHaveLength(1)
    expect(beside(draft, inForce)).toEqual([])
  })

  test('what an item wrote, and somebody changed by hand since, has a row of its own', () => {
    const inForce = firstBylaws()
    const draft = structuredClone(inForce)
    answer(draft, 'keeping-records')
    expect(beside(draft, inForce)).toEqual([])
    const [procedure] = Object.values(draft.procedures).filter(({ id }) => !Object.hasOwn(inForce.procedures, id))
    procedure.purpose = 'So that whoever comes after us can find things.'
    expect(beside(draft, inForce)).toContain(`procedures/${procedure.id}.json: added`)
  })

  test('a committee’s head who is made an officer is listed: who the officers are is the bylaws’ to say', () => {
    const inForce = firstBylaws()
    const draft = structuredClone(inForce)
    answer(draft, 'your-committees')
    expect(beside(draft, inForce)).toEqual([])
    const head = Object.values(draft.committees).find(({ id, head: position }) => !Object.hasOwn(inForce.committees, id) && position !== undefined)!.head!
    draft.positions[head].on.push('officers')
    expect(beside(draft, inForce)).toEqual([`positions/${head}.json: added`])
  })

  test('a section somebody wrote by hand beside an item’s keeps the bylaws on the list', () => {
    const inForce = firstBylaws()
    const draft = structuredClone(inForce)
    answer(draft, 'grievances')
    expect(beside(draft, inForce)).toEqual([])
    draft.bylaws.articles[0].sections.push({ id: 'a-word-more', title: 'A word more', text: 'Members are kind to each other.' })
    expect(beside(draft, inForce)).toEqual(['bylaws/articles.json: changed'])
  })
})

describe('how a change to one file is shown', () => {
  test('words taken out of what is there are a redline, and never all of it as it reads', () => {
    const before = firstBylaws()
    before.bylaws.articles[0].sections[0].text = 'We garden together.\n\nGuests are welcome on Sundays.'
    const after = structuredClone(before)
    after.bylaws.articles[0].sections[0].text = 'We garden together.'
    expect(wholeOf(before, after, 'bylaws/articles.json', 'changed')).toBeUndefined()
    // What is gone is on the side that was, to strike through.
    expect(sidesOf(before, after, 'bylaws/articles.json').before).toContain('Guests are welcome on Sundays.')
    // The same for a section, and for an article, that is taken out whole.
    const without = structuredClone(before)
    without.bylaws.articles.pop()
    expect(wholeOf(before, without, 'bylaws/articles.json', 'changed')).toBeUndefined()
  })

  test('what is wholly new, wholly gone, or the first words there are, reads whole', () => {
    const [nothing, first] = [emptyHandbook(), firstBylaws()]
    expect(wholeOf(nothing, first, 'bylaws/articles.json', 'changed')).toMatchObject({ gone: false })
    const [rule] = Object.keys(first.policies)
    expect(wholeOf(nothing, first, `policies/${rule}.json`, 'added')).toMatchObject({ gone: false })
    expect(wholeOf(first, nothing, `policies/${rule}.json`, 'removed')).toMatchObject({ gone: true })
    expect(wholeOf(first, nothing, `policies/${rule}.json`, 'removed')!.text).not.toBe('')
  })
})
