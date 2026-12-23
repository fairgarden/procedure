import { describe, expect, it } from 'vitest'
import { addCommittee, endProgram, readProgram } from '@fairgarden/procedure/lib/forms/outline'
import { addBlank, OWN_PROGRAM } from '@fairgarden/procedure/lib/handbook/blanks'
import { touchedBy } from '@fairgarden/procedure/lib/handbook/changes'
import { checklistOf, itemIn, questionsIn, standingOfItem, writtenFor } from '@fairgarden/procedure/lib/handbook/checklist'
import { check } from '@fairgarden/procedure/lib/handbook/checks'
import { canonical, filesOf } from '@fairgarden/procedure/lib/handbook/files'
import { FIRST_QUESTIONS, writeFirst } from '@fairgarden/procedure/lib/handbook/first'
import { folderOf, handbookFromFolder } from '@fairgarden/procedure/lib/handbook/folder'
import { YOUR_PROGRAMS } from '@fairgarden/procedure/lib/handbook/limits'
import { emptyHandbook, type Handbook } from '@fairgarden/procedure/lib/handbook/model'
import { keeperOf, programsForm, programsIn, templateOf } from '@fairgarden/procedure/lib/handbook/programs'
import { routinesOf } from '@fairgarden/procedure/lib/handbook/routines'
import { buildStarter, STARTERS } from '@fairgarden/procedure/lib/handbook/starters'
import { problemsIn } from '@fairgarden/procedure/lib/handbook/structure'
import { answering } from './helpers/answering'

/** Programs: chapters of what a group puts on for people, each run by a committee, which starts it, changes it and ends it. */

const garden = (): Handbook => {
  const handbook = emptyHandbook()
  writeFirst(handbook, answering(FIRST_QUESTIONS, { name: 'Maple Street Garden', purpose: 'To look after a garden' }))
  handbook.checklist = { ...handbook.checklist, about: ['grows', 'space'] }
  for (const name of ['Events Committee', 'Operations and Maintenance Committee', 'Membership Committee', 'Programs Committee']) addCommittee(handbook, name)
  return handbook
}

const start = (handbook: Handbook, given: Record<string, unknown>) => {
  const form = programsForm(handbook)
  form.build(handbook, answering(form.questions, given))
  return handbook
}
const program = (handbook: Handbook, title: string) => programsIn(handbook).find((chapter) => chapter.title === title)!
const starter = (id: string) => STARTERS.find((candidate) => candidate.id === id)!
const changed = (handbook: Handbook, change: (next: Handbook) => void) => {
  const next = structuredClone(handbook)
  change(next)
  return touchedBy(handbook, next)
}

describe('the programs a group has', () => {
  it('are started from the checklist, each with whichever committee it suits', () => {
    const handbook = garden()
    const item = itemIn(handbook, YOUR_PROGRAMS)!
    expect(checklistOf(handbook).some(({ id }) => id === YOUR_PROGRAMS)).toBe(true)
    expect(standingOfItem(handbook, item)).toBe('open')
    const [which] = questionsIn(handbook, item.form!)
    expect(which.kind === 'several' && which.options.map(({ label }) => label)).toEqual(['Live Music', 'Arts and Crafts', 'Community Gardening', 'Workshops and Classes', 'Mentorship'])

    start(handbook, { which: ['live-music-program', 'community-gardening-program', 'mentorship-program'], others: [{ name: 'Repair Café', about: 'Bring what is broken', often: 'planned', keeper: 'the Programs Committee' }] })
    expect(programsIn(handbook).map((chapter) => [chapter.title, chapter.owner])).toEqual([
      ['Live Music', 'events-committee'],
      ['Community Gardening', 'operations-and-maintenance-committee'],
      ['Mentorship', 'membership-committee'],
      ['Repair Café', 'programs-committee'],
    ])
    expect(program(handbook, 'Repair Café').intro).toBe('Bring what is broken.')
    expect(standingOfItem(handbook, itemIn(handbook, YOUR_PROGRAMS)!)).toBe('settled')
    expect(writtenFor(handbook, itemIn(handbook, YOUR_PROGRAMS)!).programs).toHaveLength(4)
    // Those it has are not offered again, and nothing is started twice.
    const [again] = programsForm(handbook).questions
    expect(again.kind === 'several' && again.options.map(({ value }) => value)).toEqual(['arts-and-crafts-program', 'workshops-program'])
    start(handbook, { which: [], others: [{ name: 'repair café', often: 'month' }] })
    expect(programsIn(handbook)).toHaveLength(4)
  })

  it('are all offered to whoever starts one, with those for a group like it first', () => {
    const handbook = garden()
    const offered = (about: NonNullable<Handbook['checklist']>['about']) => {
      handbook.checklist = { ...handbook.checklist, about }
      const [which] = programsForm(handbook).questions
      return which.kind === 'several' ? which.options.map(({ label }) => label) : []
    }
    expect(offered(['gifts'])).toEqual(['Mentorship', 'Live Music', 'Arts and Crafts', 'Community Gardening', 'Workshops and Classes'])
    expect(offered(['grows'])).toEqual(['Community Gardening', 'Workshops and Classes', 'Mentorship', 'Live Music', 'Arts and Crafts'])
    // Nobody joins one that its board runs.
    handbook.organization.boardRun = true
    expect(offered(['grows'])).not.toContain('Mentorship')
  })

  it('say what each is, who may help, and how one is held, as rules that hold', async () => {
    const handbook = start(garden(), { which: ['live-music-program', 'arts-and-crafts-program', 'community-gardening-program', 'workshops-program', 'mentorship-program'], others: [{ name: 'Film Night', about: 'Films in the garden', often: 'month' }] })
    for (const { policies, procedures } of programsIn(handbook)) expect([policies.length, procedures.length]).toEqual([2, 1])
    // When each is due is worked out with everything else that comes round.
    expect(routinesOf(handbook).map(({ id, by, procedures }) => [id, by, procedures])).toContainEqual(['live-music-held', 'the Events Committee', ['holding-live-music']])
    const { report } = await check(handbook)
    expect(report.problems.filter(({ level }) => level === 'error')).toEqual([])
    expect(report.holds).toBe(true)
  })

  it('are kept in files, and read back as they were', () => {
    const handbook = start(garden(), { which: ['live-music-program'], others: [] })
    handbook.pnp.changes = { ...handbook.pnp.changes, referredDecide: true }
    const folder = folderOf(handbook)
    expect([...folder].some(([file, text]) => file === 'committees/events-committee/live-music/page.md' && text.includes('program: "yes"'))).toBe(true)
    expect(canonical(filesOf(handbookFromFolder(folder)))).toBe(canonical(filesOf(handbook)))
  })

  it('change with the answers they were written from, but for what was said on the chapter itself', () => {
    const handbook = start(garden(), { which: ['live-music-program'], others: [] })
    expect(templateOf(handbook, program(handbook, 'Live Music'))?.id).toBe('live-music-program')
    const template = starter('live-music-program')
    const again = (given: Record<string, unknown>) => buildStarter(handbook, template, answering(template.questions!, { keeper: 'the Events Committee', ...given }))
    again({ about: 'Loud concerts', keeper: 'the Programs Committee', often: 'planned' })
    expect(program(handbook, 'Live Music')).toMatchObject({ intro: 'Loud concerts.', owner: 'programs-committee', program: true })
    expect(routinesOf(handbook)).toEqual([])
    // Named, opened and handed over by hand since: those stay.
    const chapter = program(handbook, 'Live Music')
    Object.assign(chapter, { title: 'Music in the Garden', intro: 'Every June.', owner: 'membership-committee' })
    again({ about: 'Quiet concerts', keeper: 'the Events Committee' })
    expect(programsIn(handbook)).toHaveLength(1)
    expect(programsIn(handbook)[0]).toMatchObject({ title: 'Music in the Garden', intro: 'Every June.', owner: 'membership-committee' })
    expect(keeperOf(handbook, programsIn(handbook)[0])).toBe('Membership Committee')
  })

  it('can be of the group’s own making, as many as it likes', () => {
    const handbook = garden()
    for (const name of ['Film Night', 'Film Night']) addBlank(handbook, OWN_PROGRAM, answering(OWN_PROGRAM.questions, { name, about: 'Films', keeper: 'the Events Committee' }))
    const all = Object.keys(handbook.policies).filter((id) => id.includes('film-night'))
    expect(all).toHaveLength(4)
    expect(handbook.procedures['holding-film-night'].title).toBe('Holding a session of Film Night')
    // Called something else, what it runs by goes by that, where nobody said what one of them is called.
    const [first] = programsIn(handbook)
    readProgram(handbook, first.id, { title: 'Films Under the Trees', intro: 'Films', owner: 'events-committee' })
    expect(first.title).toBe('Films Under the Trees')
    expect(handbook.procedures['holding-film-night'].title).toBe('Holding a session of Films Under the Trees')
    expect(handbook.policies['coming-to-film-night']).toMatchObject({ title: 'When there is a session of Films Under the Trees, and who can come' })
  })
})

describe('whose a program is to start, change and end', () => {
  it('is the committee’s that runs it, and nobody’s besides', () => {
    const before = garden()
    const started = start(structuredClone(before), { which: ['live-music-program'], others: [] })
    expect(touchedBy(before, started)).toMatchObject({ bylaws: false, committees: ['events-committee'], lead: false })
    expect(touchedBy(started, before)).toMatchObject({ committees: ['events-committee'], lead: false })
    // A chapter it was given is not made a program without them, or it could be ended without them too.
    expect(changed(started, (next) => void delete program(next, 'Live Music').program)).toMatchObject({ committees: ['events-committee'], lead: true })
    // The same chapter, and no program: which chapters there are is for whoever leads.
    const chapter = structuredClone(started)
    delete program(chapter, 'Live Music').program
    expect(touchedBy(before, chapter)).toMatchObject({ committees: ['events-committee'], lead: true })
  })

  it('is whoever leads’, where no committee there is runs it', () => {
    const before = garden()
    const nobody = start(structuredClone(before), { which: [], others: [{ name: 'Film Night', often: 'month', keeper: 'the treasurer' }] })
    expect(program(nobody, 'Film Night').owner).toBeUndefined()
    expect(touchedBy(before, nobody)).toMatchObject({ committees: [], lead: true })
    // Nor is it a committee's that the same draft makes.
    const made = start(structuredClone(before), { which: [], others: [] })
    addCommittee(made, 'Film Committee')
    start(made, { which: [], others: [{ name: 'Film Night', often: 'month', keeper: 'the Film Committee' }] })
    expect(touchedBy(before, made)).toMatchObject({ committees: ['film-committee'], lead: true })
  })

  it('takes whoever leads as well, for a rule that other services ask about', () => {
    const before = start(garden(), { which: ['live-music-program'], others: [] })
    const with_ = (standard?: string) => (next: Handbook) => {
      next.policies['who-may-come'] = { id: 'who-may-come', title: 'Who may come', topic: 'programs', kind: 'statement', text: 'Anyone.', ...(standard ? { standard } : {}) }
      program(next, 'Live Music').policies.push('who-may-come')
    }
    expect(changed(before, with_())).toMatchObject({ committees: ['events-committee'], lead: false })
    expect(changed(before, with_('membership.fairgarden.org/policies/joining'))).toMatchObject({ committees: ['events-committee'], lead: true })
    // And so for a document that other services read clause by clause.
    const agreement = { id: 'a-license', title: 'A license', owner: 'events-committee', program: true as const, standard: 'documents.fairgarden.org/policies/license', procedures: [], policies: [], parts: [{ id: 'fees', title: 'Fees', text: 'None.' }] }
    expect(changed(before, (next) => void next.pnp.chapters.push(agreement))).toMatchObject({ committees: ['events-committee'], lead: true })
    // Once it was let, changing its words is the committee's again.
    const let_ = structuredClone(before)
    with_('membership.fairgarden.org/policies/joining')(let_)
    expect(changed(let_, (next) => Object.assign(next.policies['who-may-come'], { text: 'Neighbors.' }))).toMatchObject({ committees: ['events-committee'], lead: false })
  })
})

describe('a program that is over', () => {
  const FACT = { id: 'somebody-may-come', type: 'yes-no' as const, label: 'they may come', negative: 'they may not', policy: 'coming-to-live-music' }
  const goingBy = (id: string) => ({ id, title: id, topic: 'programs' as const, kind: 'permission' as const, subject: 'Somebody', action: 'do it', facts: [FACT], requirements: [{ id: 'let-in', condition: { match: 'all' as const, tests: [{ fact: FACT.id, is: true }] } }], examples: [] })

  it('takes what it ran by with it, and leaves what something else goes by with that', () => {
    const handbook = start(garden(), { which: ['live-music-program', 'arts-and-crafts-program'], others: [] })
    expect(handbook.policies).toHaveProperty(FACT.policy)
    const alone = structuredClone(handbook)
    endProgram(alone, program(alone, 'Live Music').id)
    expect(alone.policies).not.toHaveProperty(FACT.policy)

    const [next, id] = [structuredClone(handbook), program(handbook, 'Live Music').id]
    next.policies['joining-in'] = goingBy('joining-in')
    program(next, 'Arts and Crafts').policies.push('joining-in')
    endProgram(next, id)
    expect(program(next, 'Arts and Crafts').policies).toContain(FACT.policy)
    expect(next.pnp.chapters.some((chapter) => chapter.id === id)).toBe(false)
    expect(problemsIn(next).filter(({ level, code }) => level === 'error' && !code.startsWith('examples-'))).toEqual([])
  })

  it('is kept as no program for what the bylaws go by, which are not changed for it', () => {
    const next = start(garden(), { which: ['live-music-program'], others: [] })
    const { id } = program(next, 'Live Music')
    next.policies['joining-in'] = goingBy('joining-in')
    next.bylaws.articles[0].sections.push({ id: 'joining-in', title: 'Joining in', policy: 'joining-in' })
    const before = structuredClone(next)
    endProgram(next, id)
    expect(next.pnp.chapters.find((chapter) => chapter.id === id)).toEqual({ id, title: 'Live Music', owner: 'events-committee', procedures: [], policies: [FACT.policy] })
    expect(touchedBy(before, next)).toMatchObject({ bylaws: false, committees: ['events-committee'], lead: true })
  })
})
