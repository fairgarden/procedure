import { describe, expect, test } from 'vitest'
import { readLocal } from '../lib/forms/local.ts'
import { withAsks } from '../lib/handbook/asks.ts'
import { buildBasic, setUnneeded, usualAnswers } from '../lib/handbook/basics.ts'
import { candidatesIn, checklistOf, copyTheirs, couldSettle, draftedItems, everyItemOf, isOpen, itemIn, retitled, settledIn, settleWith, shownWith, standingOfItem, titleFor, writeItem, writtenFor, type Item } from '../lib/handbook/checklist.ts'
import { follow } from '../lib/handbook/inherit.ts'
import { emptyHandbook, Handbook, policiesIn, type PermissionPolicy } from '../lib/handbook/model.ts'
import { setLeads } from '../lib/handbook/bodies.ts'
import { addStarter } from '../lib/handbook/starters.ts'
import { problemsIn } from '../lib/handbook/structure.ts'
import { suggest } from '../lib/handbook/suggest.ts'
import { listedIn, tally } from '../lib/checklist-page.ts'
import { folderOf, handbookFromFolder } from '../lib/handbook/folder.ts'

const blank = (name = 'Elm Street') => {
  const handbook = emptyHandbook()
  handbook.organization.name = name
  return handbook
}
const standing = (handbook: Handbook, id: string) => standingOfItem(handbook, itemIn(handbook, id)!)
const settle = (handbook: Handbook, id: string) => {
  const { basic } = itemIn(handbook, id)!
  buildBasic(handbook, basic!, usualAnswers(basic!.questions))
}

/** A parent that asks two things of its groups, one with a procedure of its own to start from. */
const parent = () => {
  const handbook = blank('Regional Gardens')
  addStarter(handbook, 'tools')
  const [procedure] = Object.keys(handbook.procedures)
  handbook.checklist = {
    local: [
      { id: 'spring-cleanup', title: 'Spring cleanup', asks: 'When do you clean up, and who brings what?', place: 'pnp', procedure },
      { id: 'officers', title: 'Who speaks for the garden', place: 'bylaws' },
    ],
  }
  return handbook
}

describe('the checklist', () => {
  test('says of many documents at once what is settled in each, and an item alone as it is said in the list, whatever a group calls whoever votes', () => {
    for (const member of [undefined, 'keyholder', 'member household', 'member']) {
      const handbook = blank()
      if (member) handbook.organization.member = { one: member, many: `${member}s` }
      settle(handbook, 'meetings')
      addStarter(handbook, 'tools')
      const all = everyItemOf(handbook)
      expect([...settledIn(handbook)]).toEqual(all.filter((item) => standingOfItem(handbook, item) === 'settled').map(({ id }) => id))
      expect(settledIn(handbook).has('meetings')).toBe(true)
      // What the committees' questions do with their answers is made each time: the rest of it is the same.
      const plain = (item: Item | undefined) => item && { ...item, form: item.form?.questions }
      for (const item of all) expect(plain(itemIn(handbook, item.id))).toEqual(plain(item))
    }
  })

  test('starts open, the bylaws before the procedures, with no id twice', () => {
    const handbook = blank()
    const items = checklistOf(handbook)
    expect(new Set(items.map(({ id }) => id)).size).toBe(items.length)
    expect(items.every((item) => standingOfItem(handbook, item) === 'open')).toBe(true)
    expect(items.map(({ place }) => place)).toEqual(items.map(({ place }) => place).sort())
  })

  test('every procedure on it has an example that settles it, and reads back', () => {
    for (const item of checklistOf(blank()).filter(({ place, makes }) => place === 'pnp' && !makes)) {
      const handbook = blank()
      expect(item.starters, item.id).toHaveLength(1)
      addStarter(handbook, item.starters[0].id)
      expect(standing(handbook, item.id), item.id).toBe('settled')
      const { procedures, policies } = writtenFor(handbook, item)
      // Who began it, what somebody who wants to join is asked, and who looks after an app: none of them takes steps.
      expect((['founding-agreement', 'membership-application', 'looking-after-our-apps'].includes(item.id) ? policies : procedures).length, item.id).toBeGreaterThan(0)
      expect(Handbook.parse(handbook)).toEqual(handbook)
    }
  })

  test('is not checked off by a rule that is only a part of it', () => {
    const handbook = blank()
    addStarter(handbook, 'undoing-a-decision')
    addStarter(handbook, 'an-officer-leaves')
    for (const id of ['deciding', 'officers', 'electing']) expect(standing(handbook, id), id).toBe('open')
  })

  test('is checked off by answers, by what is there, or put aside', () => {
    const handbook = blank()
    settle(handbook, 'officers')
    expect(standing(handbook, 'officers')).toBe('settled')

    setUnneeded(handbook, 'committees', true)
    expect(standing(handbook, 'committees')).toBe('unneeded')
    settle(handbook, 'committees')
    expect(standing(handbook, 'committees')).toBe('settled')
    expect(handbook.checklist).toBeUndefined()

    // A procedure of their own, which does what the item asks for.
    addStarter(handbook, 'tools')
    const item = itemIn(handbook, 'keeping-records')!
    const [first] = couldSettle(handbook, item)
    settleWith(handbook, item, first.value)
    expect(standing(handbook, 'keeping-records')).toBe('settled')
    expect(couldSettle(handbook, item).map(({ value }) => value)).not.toContain(first.value)
    settleWith(handbook, itemIn(handbook, 'spending')!, 'procedures/nothing-like-it')
    expect(standing(handbook, 'spending')).toBe('open')
  })

  test('written by hand, it is started until it says something', () => {
    const handbook = blank()
    expect(writeItem(handbook, itemIn(handbook, 'grievances')!)).toBeUndefined()
    expect(standing(handbook, 'grievances')).toBe('started')
    handbook.bylaws.articles[0].sections[0].text = 'We talk it over.'
    expect(standing(handbook, 'grievances')).toBe('settled')

    const id = writeItem(handbook, itemIn(handbook, 'spending')!)!
    expect(standing(handbook, 'spending')).toBe('started')
    expect(writeItem(handbook, itemIn(handbook, 'spending')!)).toBe(id)
    handbook.procedures[id].steps.push({ id: 'ask', actor: 'A member', action: 'asks the treasurer', policies: [] })
    expect(standing(handbook, 'spending')).toBe('settled')
  })

  test('a group that calls its executive committee something else reads its own name', () => {
    const handbook = blank()
    // Written before it had a name, and after.
    settle(handbook, 'electing')
    expect(handbook.policies['filling-an-office']).toMatchObject({ outcomes: [{ label: 'the vice president' }, { label: 'the executive committee' }] })
    setLeads(handbook, { leads: 'executive', executive: 'The Council' })
    expect(handbook.organization.executive).toBe('Council')
    addStarter(handbook, 'committees')
    expect(JSON.stringify(handbook)).not.toMatch(/the executive committee/i)
    expect(handbook.policies['filling-an-office']).toMatchObject({ outcomes: [{ label: 'the vice president' }, { label: 'the Council' }] })
    expect(JSON.stringify(checklistOf(handbook).map(({ basic }) => basic?.questions))).not.toMatch(/the executive committee/i)
    setLeads(handbook, { leads: 'executive', executive: 'Executive Committee' })
    expect(handbook.organization).not.toHaveProperty('executive')
    expect(JSON.stringify(handbook)).not.toMatch(/council/i)
    // A board in its place does what it did; with one of its own, the committee goes on doing it.
    setLeads(handbook, { leads: 'board' })
    expect(handbook.policies['filling-an-office']).toMatchObject({ outcomes: [{ label: 'the vice president' }, { label: 'the Board of Directors' }] })
    setLeads(handbook, { leads: 'both', board: 'Board of Trustees' })
    expect(handbook.policies['filling-an-office']).toMatchObject({ outcomes: [{ label: 'the vice president' }, { label: 'the executive committee' }] })
  })
})

describe('what an item reads back', () => {
  test('is every rule that its usual answers write, here or with the item it is for', () => {
    const shownBy = (handbook: Handbook, item: Item) => {
      const written = writtenFor(handbook, item)
      return [...written.sections.flatMap(({ section }) => policiesIn(section)), ...written.policies.map(({ policy }) => policy.id), ...shownWith(handbook, item, written)]
    }
    for (const { id, form } of everyItemOf(emptyHandbook('Maple Street Garden'))) {
      if (!form) continue
      const handbook = emptyHandbook('Maple Street Garden')
      form.build(handbook, usualAnswers(form.questions))
      const here = new Set(shownBy(handbook, itemIn(handbook, id)!))
      const rest = Object.keys(handbook.policies).filter((policy) => !here.has(policy))
      const elsewhere = new Set(rest.length > 0 ? everyItemOf(handbook).flatMap((item) => shownBy(handbook, item)) : [])
      expect(rest.filter((policy) => !elsewhere.has(policy)), id).toEqual([])
    }
  })

  test('is what no step turns on as well, and not what another item is for', () => {
    const handbook = emptyHandbook('Maple Street Garden')
    for (const id of ['opening-and-closing', 'holding-an-election']) {
      const { form } = itemIn(handbook, id)!
      form!.build(handbook, usualAnswers(form!.questions))
    }
    const shown = (id: string) => shownWith(handbook, itemIn(handbook, id)!, writtenFor(handbook, itemIn(handbook, id)!))
    expect(shown('opening-and-closing')).toContain('the-open-hours')
    expect(Object.keys(handbook.policies)).toContain('the-officers')
    expect(shown('holding-an-election')).not.toContain('the-officers')
  })
})

describe('a draft’s checklist', () => {
  test('is being drafted where the draft settles what is not in force, and is half checked off', () => {
    const adopted = blank()
    settle(adopted, 'who-belongs')
    const draft = structuredClone(adopted)
    settle(draft, 'meetings')
    setUnneeded(draft, 'officers', true)
    const listed = listedIn(draft, 'd1', adopted)
    const of = (id: string) => listed.find(({ item }) => item.id === id)!.standing
    // In force already, it is settled; settled only in the draft, it is being drafted until it is adopted.
    expect([of('who-belongs'), of('meetings'), of('officers')]).toEqual(['settled', 'drafting', 'unneeded'])
    expect(listed.find(({ item }) => item.id === 'meetings')!.href).toBe('/drafts/d1/checklist/meetings')
    // Not left to write, and not checked off yet: a group's progress counts it apart.
    expect(isOpen(standing(draft, 'meetings'))).toBe(false)
    const counted = tally(listed)
    expect(counted).toMatchObject({ settled: 1, drafting: 1, unneeded: 1 })
    expect(counted.total).toBe(listed.length - 1)
    // Without what is in force to set it beside, the draft is all there is.
    expect(listedIn(draft, 'd1').find(({ item }) => item.id === 'meetings')!.standing).toBe('settled')
    // With nothing in force yet, all it settles is still being drafted.
    expect(listedIn(draft, 'd1', blank()).find(({ item }) => item.id === 'who-belongs')!.standing).toBe('drafting')
  })

  test('counts what a parent asks, and is in force, as done: whoever reads what is in force need not know what is asked', () => {
    const adopted = blank()
    adopted.policies.checks = { id: 'checks', title: 'Two to sign', topic: 'money', kind: 'statement', text: 'Two people sign.', standard: 'finances.fairgarden.org/policies/account-signatures' }
    adopted.bylaws.articles.push({ id: 'money', title: 'Money', sections: [{ id: 'checks', title: 'Checks', policy: 'checks' }] })
    const asks = [{ id: 'garden-money', title: 'Money in the open', place: 'pnp' as const, starter: 'money-in-the-open' }]
    const draft = withAsks(structuredClone(adopted), [{ id: 'trust', name: 'Land Trust', asks, handbook: blank() }])
    expect(listedIn(draft, 'd1', adopted).find(({ item }) => item.id === 'garden-money')!.standing).toBe('settled')
  })
})

describe('a draft’s title from the checklist', () => {
  test('names what it settles, a few and then how many more', () => {
    const titled = (...titles: string[]) => titleFor(titles.map((title) => ({ title })))
    expect(titled()).toBe('')
    expect(titled('Electing officers')).toBe('Electing officers')
    expect(titled('Electing officers', 'Meetings')).toBe('Electing officers and meetings')
    expect(titled('Electing officers', 'Meetings', 'Committees')).toBe('Electing officers, meetings and committees')
    expect(titled('Electing officers', 'Meetings', 'Committees', 'Grievances', 'Dues')).toBe('Electing officers, meetings and 3 more')
    // A name that starts with capitals is kept as it is.
    expect(titled('Meetings', 'MLT reports')).toBe('Meetings and MLT reports')
  })

  test('follows what a draft settles of what it started from', () => {
    const base = blank()
    settle(base, 'who-belongs')
    const one = structuredClone(base)
    settle(one, 'electing')
    const two = structuredClone(one)
    settle(two, 'meetings')
    // What was in force already is none of the draft's.
    expect(draftedItems(two, base).map(({ id }) => id)).toEqual(['electing', 'meetings'])
    const first = itemIn(base, 'electing')!.title
    expect(retitled(first, two, base)).toBe(`${first} and meetings`)
    // What it puts aside it writes nothing for: a draft started by doing without one keeps its name until it settles something.
    const aside = structuredClone(base)
    setUnneeded(aside, 'electing', true)
    expect(retitled(first, aside, base)).toBe(first)
    settle(aside, 'meetings')
    expect(retitled(first, aside, base)).toBe(itemIn(base, 'meetings')!.title)
    // Nothing left to say: it keeps the title it had.
    expect(retitled(first, base, base)).toBe(first)
  })
})

describe('an item a group does without', () => {
  test('keeps why, where the group says, until it is taken up again; and reads back from files', () => {
    const handbook = blank()
    setUnneeded(handbook, 'committees', true, '  We are six people, and meet as one.  ')
    setUnneeded(handbook, 'grievances', true)
    expect(handbook.checklist).toEqual({ unneeded: ['committees', 'grievances'], because: { committees: 'We are six people, and meet as one.' } })
    expect(listedIn(handbook, 'd1').find(({ item }) => item.id === 'committees')).toMatchObject({ standing: 'unneeded', because: 'We are six people, and meet as one.' })
    expect(listedIn(handbook, 'd1').find(({ item }) => item.id === 'grievances')).not.toHaveProperty('because')
    const read = handbookFromFolder(folderOf(handbook))
    expect(read.checklist).toEqual(handbook.checklist)
    // Taken up again, why it was put aside goes with it.
    setUnneeded(handbook, 'committees', false)
    expect(handbook.checklist).toEqual({ unneeded: ['grievances'] })
    setUnneeded(handbook, 'grievances', false)
    expect(handbook.checklist).toBeUndefined()
  })
})

describe('what a parent asks', () => {
  test('comes first, apart from an item of the same name, and is settled its own way', () => {
    const handbook = blank()
    follow(handbook, { name: 'Regional Gardens', version: 3, handbook: parent() })
    const [cleanup, speaks] = checklistOf(handbook)
    expect(cleanup).toMatchObject({ title: 'Spring cleanup', from: { name: 'Regional Gardens' }, place: 'pnp' })
    expect(speaks.id).not.toBe('officers')
    expect(standingOfItem(handbook, cleanup)).toBe('open')

    // The parent's own procedure is there to copy, and is not the group's answer.
    copyTheirs(handbook, cleanup)
    expect(standingOfItem(handbook, cleanup)).toBe('settled')
    const { procedures } = writtenFor(handbook, cleanup)
    expect(procedures).toHaveLength(1)
    expect(procedures[0].holder).toBeUndefined()
    expect(problemsIn(handbook).filter(({ level }) => level === 'error')).toEqual([])

    settle(handbook, 'officers')
    expect(standingOfItem(handbook, speaks)).toBe('open')
    const value = couldSettle(handbook, speaks)
    expect(value).toEqual([])
    writeItem(handbook, speaks)
    expect(standingOfItem(handbook, itemIn(handbook, speaks.id)!)).toBe('started')
  })

  test('what a group settled stays settled when the parent changes its list', () => {
    const handbook = blank()
    const theirs = parent()
    follow(handbook, { name: 'Regional Gardens', version: 3, handbook: theirs })
    copyTheirs(handbook, checklistOf(handbook)[0])
    theirs.checklist!.local!.push({ id: 'open-days', title: 'Open days', place: 'pnp', policy: Object.keys(theirs.policies)[0] })
    follow(handbook, { name: 'Regional Gardens', version: 4, handbook: theirs })
    const asked = checklistOf(handbook).filter(({ from }) => from)
    expect(asked.map((item) => standingOfItem(handbook, item))).toEqual(['settled', 'open', 'open'])
    // An example that is a rule alone settles it too.
    copyTheirs(handbook, asked[2])
    expect(standingOfItem(handbook, itemIn(handbook, asked[2].id)!)).toBe('settled')
    expect(Handbook.parse(handbook)).toEqual(handbook)
  })

  test('never writes over a rule of the parent’s, or in its articles', () => {
    const handbook = blank()
    const theirs = parent()
    settle(theirs, 'officers')
    follow(handbook, { name: 'Regional Gardens', version: 1, handbook: theirs })
    const before = structuredClone(handbook.bylaws.articles)
    expect(writtenFor(handbook, itemIn(handbook, 'officers')!).sections[0].holder?.name).toBe('Regional Gardens')
    settle(handbook, 'officers')
    addStarter(handbook, 'officers')
    expect(handbook.bylaws.articles.slice(0, before.length)).toEqual(before)
    expect(handbook.bylaws.articles.filter(({ title }) => title === 'Officers')).toHaveLength(2)
  })

  test('is settled by what settles everybody’s, where it stands in for that, and by the bylaws as much as anywhere', () => {
    const handbook = blank()
    // Written long before it had a checklist: under names of its own, which say what they are.
    const says = (id: string, topic: 'events' | 'money', standard: string) => void (handbook.policies[id] = { id, title: id, topic, kind: 'statement', text: 'As we have always done it.', standard })
    const theirs = parent()
    const asks = [
      { id: 'holding-an-event', title: 'Events in the garden', place: 'pnp' as const, starter: 'partners-and-outside-help' },
      { id: 'garden-money', title: 'Money in the open', place: 'pnp' as const, starter: 'money-in-the-open' },
    ]
    const stands = (id: string) => standing(withAsks(handbook, [{ id: 'trust', name: 'Land Trust', asks, handbook: theirs }]), id)
    expect([stands('holding-an-event'), stands('garden-money')]).toEqual(['open', 'open'])

    says('our-gatherings', 'events', 'events.fairgarden.org/policies/event-approval')
    handbook.pnp.chapters.push({ id: 'gatherings', title: 'Gatherings', policies: ['our-gatherings'], procedures: [] })
    says('two-to-sign', 'money', 'finances.fairgarden.org/policies/account-signatures')
    handbook.bylaws.articles.push({ id: 'money', title: 'Money', sections: [{ id: 'checks', title: 'Checks', policy: 'two-to-sign' }] })
    expect([stands('holding-an-event'), stands('garden-money')]).toEqual(['settled', 'settled'])
  })

  test('is written by a form, which keeps the items it was given and takes only examples that are there', () => {
    const handbook = parent()
    const [first] = handbook.checklist!.local!
    readLocal(
      handbook,
      { local: [{ id: first.id, title: 'Cleanup day', asks: '', place: 'bylaws', example: 'policy:nothing' }, { id: 'made-up', title: 'x', place: 'pnp' }], wanted: { local: 'Open days' } },
      { verb: 'add', path: ['local'] }
    )
    expect(handbook.checklist!.local).toEqual([
      { id: 'spring-cleanup', title: 'Cleanup day', asks: undefined, place: 'bylaws' },
      { id: 'open-days', title: 'Open days', place: 'pnp' },
    ])
    readLocal(handbook, { local: [{ id: 'spring-cleanup', title: 'Cleanup day', place: 'pnp', example: 'starter:tools' }] }, { verb: 'remove', path: ['local', '0'] })
    expect(handbook.checklist).toBeUndefined()
  })
})

describe('what a title is about', () => {
  const offered = candidatesIn(blank())
  const first = (typed: string) => suggest(typed, offered)[0]?.title

  test.each([
    ['How the officers are elected', /offic|elect/i],
    ['grievances', /grievance/i],
    ['What happens when two members fight', /complaint|grievance/i],
    ['quorum', /decid|meeting/i],
    ['reimbursements', /paying somebody back/i],
    ['tool shed', /tool/i],
    ['kids in the garden', /child/i],
    ['waitlist', /full/i],
    ['amending the bylaws', /changing the bylaws/i],
    ['elec', /elect/i],
    ['meeting on zoom', /online/i],
    ["Robert's Rules", /rules of order|robert/i],
    ['overturning a vote', /changing a decision/i],
    ['board of directors', /board/i],
    ['booking a room for a birthday', /^booking a room or a space$/i],
  ])('%s', (typed, expected) => {
    expect(first(typed)).toMatch(expected)
  })

  test('booking a place offers both what it can be about: a meeting of the group’s, and somebody’s own use of its space', () => {
    expect(suggest('who books the place for our meetings', offered, 2).map(({ title }) => title).sort()).toEqual(['Booking a room or a space', 'Holding a meeting'])
  })

  test('nothing typed is what comes next, and nonsense is nothing', () => {
    expect(suggest('', offered, 3)).toEqual(offered.slice(0, 3))
    expect(suggest('How we', offered, 3)).toEqual(offered.slice(0, 3))
    expect(suggest('zzyzx', offered)).toEqual([])
  })

  test('what is settled is no longer offered, and everything else can be started once', () => {
    const handbook = blank()
    settle(handbook, 'officers')
    addStarter(handbook, 'tools')
    const starts = candidatesIn(handbook).map(({ start }) => start)
    expect(starts).not.toContain('item:officers')
    expect(starts).not.toContain('starter:tools')
    expect(new Set(starts).size).toBe(starts.length)
    expect(checklistOf(handbook).filter((item) => isOpen(standingOfItem(handbook, item))).every(({ id }) => starts.includes(`item:${id}`))).toBe(true)
  })
})

describe('Rules under other names', () => {
  /** One a group wrote before there was a checklist, by the standard it says it fills. */
  const rule = (id: string, standard: string, title = id): PermissionPolicy => ({
    id,
    title,
    topic: 'membership',
    kind: 'permission',
    subject: 'Somebody',
    action: 'do it',
    standard: `${standard.replace('/', '.fairgarden.org/policies/')}`,
    facts: [{ id: 'asked', type: 'yes-no', label: 'they asked', negative: 'they did not ask' }],
    requirements: [{ id: 'asked', condition: { match: 'all', tests: [{ fact: 'asked', is: true }] } }],
    examples: [],
  })
  const written = () => {
    const handbook = emptyHandbook('Maple Street Garden')
    handbook.policies = {
      sprouts: rule('sprouts', 'membership/joining', 'Becoming a sprout'),
      heard: rule('heard', 'membership/due-process', 'Being heard'),
      roberts: rule('roberts', 'procedure/parliamentary-authority', 'Robert’s Rules'),
    }
    handbook.bylaws.articles = [{ id: 'people', title: 'People', sections: [{ id: 'sprouts', title: 'Sprouts', text: 'Anybody can ask.', policy: 'sprouts' }] }]
    handbook.pnp.chapters = [{ id: 'order', title: 'Special Rules of Order', policy: 'roberts', procedures: ['upset'], policies: ['heard'] }]
    handbook.procedures = { upset: { id: 'upset', title: 'When somebody is upset', topic: 'membership', steps: [{ id: 'hear', title: 'Hear them', policies: [{ policy: 'heard' }] }] } } as never
    return handbook
  }
  const standing = (handbook: Handbook, id: string) => standingOfItem(handbook, itemIn(handbook, id)!)

  test('settle what they are about, and are shown there', () => {
    const handbook = written()
    expect(standing(handbook, 'who-belongs')).toBe('settled')
    expect(writtenFor(handbook, itemIn(handbook, 'who-belongs')!).sections.map(({ section }) => section.id)).toEqual(['sprouts'])
    // Kept in a chapter's own words, and not in the bylaws.
    expect(standing(handbook, 'rules-of-order')).toBe('settled')
    expect(writtenFor(handbook, itemIn(handbook, 'rules-of-order')!).policies.map(({ policy }) => policy.id)).toEqual(['roberts'])
    expect(standing(handbook, 'handling-a-complaint')).toBe('settled')
    expect(writtenFor(handbook, itemIn(handbook, 'handling-a-complaint')!).procedures.map(({ procedure }) => procedure.id)).toEqual(['upset'])
  })

  test('settle nothing else', () => {
    const handbook = written()
    // Who can join is in the bylaws; what is done when somebody asks to is nowhere.
    expect(standing(handbook, 'welcoming-a-member')).toBe('open')
    expect(standing(handbook, 'electing')).toBe('open')
    handbook.procedures = {}
    expect(standing(handbook, 'handling-a-complaint')).toBe('open')
    delete handbook.policies.sprouts.standard
    expect(standing(handbook, 'who-belongs')).toBe('open')
  })
})
