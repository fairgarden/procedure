import { describe, expect, it } from 'vitest'
import { withAsks } from '../lib/handbook/asks.ts'
import { BASICS, buildBasic, usualAnswers } from '../lib/handbook/basics.ts'
import { filesOf, handbookOf } from '../lib/handbook/files.ts'
import { AMENDING } from '../lib/handbook/amending.ts'
import { keepInStep, stepOf } from '../lib/handbook/in-step.ts'
import { mergeHandbooks } from '../lib/handbook/merge.ts'
import { emptyHandbook, type Handbook, type PermissionPolicy } from '../lib/handbook/model.ts'
import { rename } from '../lib/handbook/naming.ts'
import { amongFixed, asInRepository, changedInRepository, hasOwnAdditions, inRepository, isFixed, repositoryDigest, withRepository } from '../lib/handbook/repository.ts'
import { standardsIn } from '../lib/handbook/standards.ts'
import { addStarter } from '../lib/handbook/starters.ts'
import { problemsIn } from '../lib/handbook/structure.ts'
import { addArticle, addChapter, movePolicy, placePolicy, readStructure } from '../lib/forms/outline.ts'

/** What an organization keeps in its repository, in force with what it adopts here: never changed here, and never in the way of the rest. */

const policy = (id: string, title = id, more: Partial<PermissionPolicy> = {}): PermissionPolicy => ({
  id,
  title,
  topic: 'spaces',
  kind: 'permission',
  subject: 'A member',
  action: 'do it',
  facts: [{ id: 'asked', type: 'yes-no', label: 'they asked', negative: 'they did not ask' }],
  requirements: [{ id: 'asked', condition: { match: 'all', tests: [{ fact: 'asked', is: true }] } }],
  examples: [
    { id: 'yes', title: 'Asked', facts: { asked: true }, expect: { allow: true } },
    { id: 'no', title: 'Did not ask', facts: { asked: false }, expect: { allow: false, because: ['asked'] } },
  ],
  ...more,
})

const kept = (): Handbook => {
  const handbook = emptyHandbook('Maple Street Garden')
  handbook.bylaws.title = 'The Bylaws of Maple Street'
  handbook.bylaws.changes = { noticeDays: 30, votes: { numerator: 2, denominator: 3, atLeast: true } }
  handbook.policies = { gates: policy('gates', 'Closing the gates'), plots: policy('plots', 'Having a plot') }
  handbook.bylaws.articles = [
    { id: 'membership', title: 'Membership', sections: [{ id: 'plots', title: 'Plots', text: 'As Article II says, a member may have a plot.', policy: 'plots' }] },
    { id: 'meetings', title: 'Meetings', sections: [{ id: 'quorum', title: 'Quorum', text: 'A third of the members.' }] },
  ]
  handbook.pnp.chapters = [{ id: 'spaces', title: 'Spaces', procedures: [], policies: ['gates'] }]
  handbook.committees = { compost: { id: 'compost', name: 'Compost' } }
  handbook.positions = { 'compost-head': { id: 'compost-head', title: 'Compost Head', on: ['committee:compost'] } }
  handbook.inconsistencies = [{ id: 'when', title: 'When the gates close', question: 'At dusk, or at nine?', says: 'Both.', policies: ['gates'] }]
  return handbook
}

const brings = (handbook: Handbook, builtAt = '2026-12-01T00:00:00.000Z') => ({ handbook, digest: repositoryDigest(handbook), builtAt, url: 'https://example.org/maple' })
/** As it is kept and read again. */
const again = (handbook: Handbook) => handbookOf(filesOf(handbook))
const inForce = (handbook = kept(), current = emptyHandbook()) => again(withRepository(current, brings(handbook)))

/** Something of the site's own, in each place it can be. */
const withOurs = (handbook: Handbook): Handbook => {
  const next = structuredClone(handbook)
  next.policies.hoses = policy('hoses', 'Using the hoses')
  next.policies.dogs = policy('dogs', 'Bringing a dog')
  next.bylaws.articles.push({ id: 'guests', title: 'Guests', sections: [{ id: 'dogs', title: 'Dogs', policy: 'dogs' }] })
  next.pnp.chapters.push({ id: 'water', title: 'Water', procedures: [], policies: ['hoses'] })
  next.committees.water = { id: 'water', name: 'Water' }
  next.positions['water-head'] = { id: 'water-head', title: 'Water Head', on: ['committee:water'] }
  return next
}

describe('documents kept in a repository', () => {
  it('are all in force on a site with nothing, each known for where it is kept', () => {
    const handbook = inForce()
    const { repository, ...documents } = handbook
    expect(documents).toEqual(again(kept()))
    expect(repository).toMatchObject({ url: 'https://example.org/maple', builtAt: '2026-12-01T00:00:00.000Z' })
    expect(changedInRepository(handbook)).toEqual([])
    expect(hasOwnAdditions(handbook)).toBe(false)
    for (const thing of [{ kind: 'policies', id: 'gates' }, { kind: 'articles', id: 'meetings' }, { kind: 'chapters', id: 'spaces' }, { kind: 'committees', id: 'compost' }, 'organization', 'bylaws/changes'] as const) {
      expect(isFixed(handbook, thing)).toBe(true)
    }
    // Nothing is said of them that somebody here could only read.
    expect(problemsIn(handbook)).toEqual([])
    expect(problemsIn(kept()).length).toBeGreaterThan(0)
  })

  it('are not changed by what a parent asks, which is added to its entry to work a checklist out from', () => {
    const documents = kept()
    documents.origins.trust = { id: 'trust', name: 'Land Trust', kind: 'parent' }
    const asks = [{ id: 'keys', title: 'Keys', place: 'pnp' as const, asks: 'Who has a key?' }]
    const asked = (handbook: Handbook) => withAsks(handbook, [{ id: 'trust', name: 'Land Trust', asks, handbook: emptyHandbook('Land Trust') }])
    const handbook = asked(inForce(documents))
    expect(handbook.origins.trust).toMatchObject({ asks })
    expect(changedInRepository(handbook)).toEqual([])
    expect(problemsIn(handbook)).toEqual([])
    // One that was changed here still is.
    const mine = inForce(documents)
    mine.origins.trust.name = 'Another Trust'
    expect(changedInRepository(asked(mine))).toEqual([{ key: 'origins/trust', title: 'Another Trust' }])
  })

  it('take in what a site had adopted, after them, so that their own words still name the right article', () => {
    const before = withOurs(emptyHandbook('Something else'))
    const handbook = inForce(kept(), before)
    expect(handbook.organization.name).toBe('Maple Street Garden')
    expect(handbook.bylaws.articles.map(({ id }) => id)).toEqual(['membership', 'meetings', 'guests'])
    expect(handbook.pnp.chapters.map(({ id }) => id)).toEqual(['spaces', 'water'])
    expect(Object.keys(handbook.policies).sort()).toEqual(['dogs', 'gates', 'hoses', 'plots'])
    expect(hasOwnAdditions(handbook)).toBe(true)
    expect(inRepository(handbook, { kind: 'policies', id: 'hoses' })).toBe(false)
  })

  it('take the place of the ones before them whole, with what was adopted here beside them', () => {
    const now = withOurs(inForce())
    const next = kept()
    delete next.policies.gates
    next.pnp.chapters = []
    next.inconsistencies = []
    next.bylaws.articles[1].sections[0].text = 'A quarter of the members.'
    next.bylaws.articles.push({ id: 'dues', title: 'Dues', sections: [{ id: 'dues', title: 'Dues', text: 'Paid in May.' }] })
    const handbook = inForce(next, now)
    expect(Object.keys(handbook.policies).sort()).toEqual(['dogs', 'hoses', 'plots'])
    expect(handbook.pnp.chapters.map(({ id }) => id)).toEqual(['water'])
    expect(handbook.bylaws.articles.map(({ id }) => id)).toEqual(['membership', 'meetings', 'dues', 'guests'])
    expect(handbook.bylaws.articles[1].sections[0].text).toBe('A quarter of the members.')
    expect(handbook.inconsistencies ?? []).toEqual([])
    expect(changedInRepository(handbook)).toEqual([])
  })

  it('are the ones in force where both have the same thing, and lose nothing else that was with it', () => {
    const now = withOurs(inForce())
    now.pnp.chapters.at(-1)!.policies.push('dogs')
    now.bylaws.articles.pop()
    const next = kept()
    next.policies.hoses = policy('hoses', 'The hoses, as the repository has them')
    next.pnp.chapters.push({ id: 'water', title: 'Water', procedures: [], policies: ['hoses'] })
    const handbook = inForce(next, now)
    expect(handbook.policies.hoses.title).toBe('The hoses, as the repository has them')
    // What was in the site's own chapter of that name is still in one.
    expect(handbook.pnp.chapters.map(({ id, policies }) => [id, policies])).toEqual([['spaces', ['gates']], ['water', ['hoses']], ['water-2', ['dogs']]])
    expect(problemsIn(handbook).filter(({ level }) => level === 'error')).toEqual([])
  })

  it('are what a draft has of them too, whatever it was started from', () => {
    const base = inForce()
    const mine = withOurs(base)
    // As a draft from before anybody was told not to.
    mine.policies.gates.title = 'Leaving the gates'
    const next = kept()
    next.policies.gates.title = 'The gates at night'
    const now = inForce(next, base)
    expect(changedInRepository(mine)).toEqual([{ key: 'policies/gates', title: 'Leaving the gates' }])
    const { handbook, conflicts } = mergeHandbooks(asInRepository(base, now), asInRepository(mine, now), now)
    expect(conflicts).toEqual([])
    expect(changedInRepository(handbook)).toEqual([])
    expect(handbook.policies.gates.title).toBe('The gates at night')
    expect(Object.keys(handbook.policies)).toContain('hoses')
  })
})

describe('writing beside them', () => {
  it('leaves every one of them as it is, whatever is answered, taken up, renamed or moved', () => {
    const handbook = withOurs(inForce())
    for (const basic of BASICS) {
      // Not what the organization itself is asked, which is for the repository to say.
      const next = structuredClone(handbook)
      const before = stepOf(next)
      buildBasic(next, basic, usualAnswers(basic.questions))
      keepInStep(next, before)
      const changed = changedInRepository(next).filter(({ key }) => key !== 'organization' && key !== 'bylaws/changes')
      expect({ basic: basic.id, changed }).toEqual({ basic: basic.id, changed: [] })
    }
    addStarter(handbook, 'tools')
    addStarter(handbook, 'spending-money')
    // Said of a body that both the site's own and the repository's name.
    handbook.policies.hoses.purpose = 'So that the membership committee knows.'
    rename(handbook, new Map([['membership committee', 'welcoming committee'], ['gates', 'doors']]))
    expect(handbook.policies.hoses.purpose).toBe('So that the welcoming committee knows.')
    movePolicy(handbook, 'hoses', 'bylaws', 'Meetings')
    movePolicy(handbook, 'dogs', 'pnp', 'Spaces')
    expect(changedInRepository(handbook)).toEqual([])
  })

  it('goes by the one of them that fills a standard, rather than writing a second', () => {
    const next = kept()
    const other = emptyHandbook()
    addStarter(other, 'spending-money')
    next.policies.approvals = { ...other.policies['who-approves-spending'], id: 'approvals', title: 'Approving expenses', standard: 'finances.fairgarden.org/policies/spending-approval' }
    next.pnp.chapters[0].policies.push('approvals')
    const handbook = inForce(next)
    addStarter(handbook, 'spending-money')
    expect(standardsIn(handbook).get('finances.fairgarden.org/policies/spending-approval')?.id).toBe('approvals')
    expect(handbook.policies).not.toHaveProperty('who-approves-spending')
    // And its steps turn on that one.
    expect(Object.values(handbook.procedures).flatMap(({ steps }) => steps.flatMap(({ policies }) => policies.map(({ policy: used }) => used)))).toContain('approvals')
    expect(changedInRepository(handbook)).toEqual([])
  })

  it('names a new article or chapter like none of them', () => {
    const handbook = inForce()
    const [article, chapter] = [addArticle({ ...emptyHandbook() }, 'Meetings'), addChapter({ ...emptyHandbook() }, 'Spaces')]
    expect(amongFixed(handbook, 'articles', [article]).map(({ id }) => id)).toEqual(['membership', 'meetings', 'meetings-2'])
    expect(amongFixed(handbook, 'chapters', [chapter]).map(({ id }) => id)).toEqual(['spaces', 'spaces-2'])
  })

  it('keeps their positions and committees, which are not on the form, and takes out the right one of its own', () => {
    const handbook = withOurs(inForce())
    readStructure(
      handbook,
      { committees: { 0: { id: 'water', name: 'Water', head: 'water-head' } }, positions: { 0: { id: 'water-head', title: 'Water Head', on: ['committee:water'] } } } as never,
      { verb: 'remove', path: ['committees', '0'] }
    )
    expect(Object.keys(handbook.committees)).toEqual(['compost'])
    expect(Object.keys(handbook.positions)).toEqual(['compost-head'])
    expect(changedInRepository(handbook)).toEqual([])
  })

  it('never has a rule of the site’s own change how their bylaws do', () => {
    const handbook = inForce()
    const before = stepOf(handbook)
    const changing = BASICS.find(({ policies }) => policies.includes(AMENDING))!
    const other = emptyHandbook()
    buildBasic(other, changing, usualAnswers(changing.questions))
    handbook.policies[AMENDING] = other.policies[AMENDING]
    placePolicy(handbook, AMENDING, { place: 'pnp', chapter: 'spaces' })
    keepInStep(handbook, before)
    expect(handbook.bylaws.changes).toEqual(kept().bylaws.changes)
  })
})
