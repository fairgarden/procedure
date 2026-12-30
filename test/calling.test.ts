import { describe, expect, it } from 'vitest'
import { BASICS, buildBasic } from '../lib/handbook/basics.ts'
import { alsoTakes } from '../lib/handbook/additions.ts'
import { calling, MEMBERS, namedTogether, oneOfThem, votersOf } from '../lib/handbook/calling.ts'
import { formFor, itemIn, questionsIn } from '../lib/handbook/checklist.ts'
import { policyText } from '../lib/handbook/english.ts'
import { FIRST_QUESTIONS, writeFirst } from '../lib/handbook/first.ts'
import { emptyHandbook, type Handbook, type PermissionPolicy } from '../lib/handbook/model.ts'
import { buildStarter, STARTERS } from '../lib/handbook/starters.ts'
import { adoptable, ALLOWED_ADVICE, answering, type Given } from './helpers/answering.ts'
import './handbook/fixtures.ts'

/**
 * A group's own word for whoever votes in it: a board's directors, a co-op's
 * owners. The library says "member", and nobody else should have to.
 */

const BOARD = votersOf({ boardRun: true })
const OWNERS = votersOf({ member: { one: 'owner', many: 'owners' } })

const first = (given: Given): Handbook => {
  const handbook = emptyHandbook()
  writeFirst(handbook, answering(FIRST_QUESTIONS, { name: 'Harbor Street Food Pantry', purpose: 'To see that members of our community never go hungry.', ...given }), 'America/New_York')
  return handbook
}
const textsOf = (value: unknown): string[] =>
  typeof value === 'string' ? (/\s/.test(value) ? [value] : []) : value && typeof value === 'object' ? Object.values(value).flatMap(textsOf) : []

describe('whoever votes, in a group’s own word', () => {
  it.each([
    ['A member may vote at a members’ meeting.', 'A director may vote at a board meeting.', 'An owner may vote at an owners’ meeting.'],
    ['The members’ list, and each member’s dues', 'The directors’ list, and each director’s dues', 'The owners’ list, and each owner’s dues'],
    ['It takes a vote of the membership.', 'It takes a vote of the board.', 'It takes a vote of the owners.'],
    ['When someone’s membership ends', 'When someone’s directorship ends', 'When someone’s membership ends'],
    ['Who may vote, and members with an “s’”', 'Who may vote, and directors with an “s’”', 'Who may vote, and owners with an “s’”'],
  ])('says it as they would: %s', (text, board, owners) => {
    expect(calling(MEMBERS, BOARD)(text)).toBe(board)
    expect(calling(MEMBERS, OWNERS)(text)).toBe(owners)
  })

  it('leaves whoever sits on something, ids, addresses and paths alone', () => {
    for (const text of ['two committee members', 'a member of the Grounds Committee', 'a family member', 'members-present', 'members', 'write to members@example.org', 'see file://./members/page.md for it']) expect(calling(MEMBERS, BOARD)(text)).toBe(text)
    expect(calling(MEMBERS, BOARD, ['Coordinating Circle'])('three members of the Coordinating Circle')).toBe('three members of the Coordinating Circle')
  })

  it('goes back again, and from one word to another', () => {
    const text = 'A member may ask any member at the members’ meeting.'
    expect(calling(BOARD, MEMBERS)(calling(MEMBERS, BOARD)(text))).toBe(text)
    expect(calling(OWNERS, votersOf({ member: { one: 'resident', many: 'residents' } }))(calling(MEMBERS, OWNERS)(text))).toBe('A resident may ask any resident at the residents’ meeting.')
  })

  it.each([['residents', 'resident'], ['families', 'family'], ['people', 'person'], ['churches', 'church'], ['unit owners', 'unit owner'], ['staff', 'staff'], ['parents and teachers', 'parent or teacher']])('knows what one of the %s is', (many, one) => expect(oneOfThem(many)).toBe(one))
})

describe('what the group wrote itself', () => {
  const belongs = BASICS.find(({ id }) => id === 'who-belongs')!
  const called = (handbook: Handbook, given: Given) => buildBasic(handbook, belongs, answering(belongs.questions, given))
  const starter = (handbook: Handbook, id: string, given: Given = {}) => {
    const found = STARTERS.find((each) => each.id === id)!
    buildStarter(handbook, found, answering(found.questions!, given))
  }

  it('is never said in another word: it is listed, to look over', () => {
    const handbook = first({})
    const ours = { id: 'ours', title: 'What members are', text: 'A member is anyone who tends a plot. The members’ meeting is on Sunday.' }
    handbook.bylaws.articles.push({ id: 'ours', title: 'What members are', sections: [ours] })
    handbook.committees.membership = { id: 'membership', name: 'Membership' }
    starter(handbook, 'who-gets-help')
    handbook.policies['getting-help'] = alsoTakes(handbook.policies['getting-help'] as PermissionPolicy, 'they are a member of the food bank network')
    for (const given of [{ votes: 'members', called: 'gardeners' }, { votes: 'board' }]) {
      const after = structuredClone(handbook)
      called(after, given)
      expect(after.bylaws.articles.at(-1)).toEqual({ id: 'ours', title: 'What members are', sections: [ours] })
      expect(after.committees.membership.name).toBe('Membership')
      expect(textsOf(after.policies['getting-help'])).toContain('they are a member of the food bank network')
      // What was written for it says the new word beside that.
      expect((after.policies['who-may-vote'] as PermissionPolicy).subject).toBe(given.called ? 'A gardener' : 'A director')
      expect(after.inconsistencies).toMatchObject([{ id: 'what-whoever-votes-is-called', says: expect.stringContaining('“What members are”') }])
      // Back to what it was, and there is nothing to look over.
      called(after, { votes: 'members' })
      expect(after.inconsistencies).toBeUndefined()
    }
  })

  it('changes the word for them a second time only where it is them', () => {
    const handbook = first({ votes: 'members', called: 'parents' })
    starter(handbook, 'signing-up')
    starter(handbook, 'working-with-children')
    called(handbook, { votes: 'members', called: 'families' })
    const said = textsOf([handbook.policies, handbook.procedures]).join('\n')
    expect((handbook.policies['who-may-vote'] as PermissionPolicy).subject).toBe('A family')
    expect(said).toContain('the form is signed, by a parent for a child')
    expect(said).not.toContain('a family for a child')
    // And what was written is still known as that: nobody worked on it.
    called(handbook, { votes: 'members' })
    expect((handbook.policies['who-may-vote'] as PermissionPolicy).subject).toBe('A member')
  })

  it('does not take the answer it was offered, and left as it was, for something typed', () => {
    const handbook = first({ votes: 'members', called: 'residents' })
    const spending = STARTERS.find(({ id }) => id === 'signing-a-contract')!
    expect(spending).toBeDefined()
    // As a form sends it: every field, with what was in it.
    for (const { id, questions } of STARTERS.filter((each) => each.questions?.some((question) => question.kind === 'text' && /\bmembers?\b/.test(question.value)))) {
      const form = formFor(STARTERS.find((each) => each.id === id)!)!
      const asked = questionsIn(handbook, form)
      const given = Object.fromEntries(asked.flatMap((question) => (question.kind === 'text' ? [[question.id, question.value]] : [])))
      form.build(handbook, answering(questions!, given))
      const kept = handbook.answers![`example-${id}`]
      for (const question of questions!) if (question.kind === 'text') expect(kept[question.id], `${id} ${question.id}`).toBe(question.value)
    }
  })

  it('has one board, once the board alone votes, whoever they had elect one', async () => {
    const handbook = first({ votes: 'elect' })
    expect(handbook.organization.leads).toBe('board')
    called(handbook, { votes: 'board' })
    expect(handbook.organization).toMatchObject({ boardRun: true })
    expect(handbook.organization.leads).toBeUndefined()
    expect(JSON.stringify([handbook.policies, handbook.bylaws])).not.toContain('elect the Board of Directors')
    await adoptable(handbook, 'one board')
  }, 60_000)

  it.each([
    ['Our Residents', 'residents'],
    ['Quakers', 'Quakers'],
    ['parents and teachers at Lincoln School', 'parents and teachers'],
    ['PTA parents', 'PTA parents'],
    ['the owners of a home here.', 'owners'],
  ])('takes a name for them as it goes in a sentence: %s', (typed, many) => expect(namedTogether(typed)).toBe(many))

  it('says a name with “member” in it once', () => {
    const handbook = first({ votes: 'members', called: 'voting members' })
    const asked = STARTERS.filter(({ questions }) => questions).map((each) => questionsIn(handbook, formFor(each)!))
    for (const id of ['good-standing', 'raising-money', 'each-members-share']) asked.push(questionsIn(handbook, itemIn(handbook, id)!.form!))
    expect(textsOf(asked).filter((text) => /voting voting/i.test(text))).toEqual([])
  })
})

describe('the documents of a group its board alone runs', () => {
  it('are a board’s from the first draft: nobody in them is a member, and what the group typed is as it typed it', async () => {
    const handbook = first({ votes: 'board' })
    expect(handbook.organization.boardRun).toBe(true)
    expect(handbook.bylaws.articles.map(({ title }) => title)).toEqual(expect.arrayContaining(['Directors', 'Between the board meetings']))
    expect(textsOf(handbook.policies).filter((text) => /\bmembers?\b/i.test(text) && !text.includes('members of our community'))).toEqual([])
    expect(textsOf(handbook.policies['name-and-purpose']).join(' ')).toContain('members of our community never go hungry')
    await adoptable(handbook, 'a board’s first draft')
  }, 60_000)

  it('ask another service the same questions as anybody’s: only words differ', () => {
    const facts = (handbook: Handbook) => Object.values(handbook.policies).map((policy) => [policy.id, 'facts' in policy ? policy.facts.map(({ id }) => id) : []])
    // Beside who sets the dues, which a board has none of, and what is said of the people on one.
    expect(facts(first({ votes: 'board', dues: 'no' })).filter(([id]) => id !== 'the-directors')).toEqual(facts(first({ dues: 'no' })).filter(([id]) => id !== 'who-sets-the-dues'))
  })

  it('can take up any example there is, and still be adopted', async () => {
    const handbook = first({ votes: 'board' })
    // Each as its questions are when they are opened: the dues in the month that the year has them in.
    for (const starter of STARTERS.filter(({ replaces, questions }) => !replaces && questions)) buildStarter(handbook, starter, answering(questionsIn(handbook, formFor(starter)!)))
    const says = textsOf(handbook.policies).filter((text) => /\b(a|the|every|each|any) members?\b(?! (of|on))/i.test(text) && !text.includes('members of our community'))
    expect(says).toEqual([])
    await adoptable(handbook, 'every example, as a board', new Set([...ALLOWED_ADVICE, 'belongs-in-pnp', 'belongs-in-bylaws', 'bylaws-long', 'policies-disagree']))
  }, 120_000)

  it('is changed everywhere when the answer is', () => {
    const handbook = first({})
    const belongs = BASICS.find(({ id }) => id === 'who-belongs')!
    buildBasic(handbook, belongs, answering(belongs.questions, { votes: 'members', called: 'Our Residents' }))
    expect(handbook.organization.member).toEqual({ one: 'resident', many: 'residents' })
    expect((handbook.policies['who-may-vote'] as PermissionPolicy).subject).toBe('A resident')
    buildBasic(handbook, belongs, answering(belongs.questions, { votes: 'members' }))
    expect(handbook.organization.member).toBeUndefined()
    expect((handbook.policies['who-may-vote'] as PermissionPolicy).subject).toBe('A member')
  })

  it('has members with a vote and the board they elect, from the first page', () => {
    const handbook = emptyHandbook()
    writeFirst(handbook, answering(FIRST_QUESTIONS, { name: 'Elm Court', purpose: 'To look after our homes', votes: 'elect', called: 'owners', directors: '7' }))
    expect(handbook.organization).toMatchObject({ member: { one: 'owner', many: 'owners' }, leads: 'board', board: 'Board of Directors' })
    expect(handbook.organization.boardRun).toBeUndefined()
    const said = JSON.stringify([handbook.bylaws, handbook.policies])
    expect(said).toContain('The owners elect the Board of Directors, of {')
    expect(said).not.toContain('executive committee')
    // Asked again, each question says what was answered: the first page wrote no answer the checklist does not have.
    expect(handbook.answers?.['who-belongs']).toMatchObject({ votes: 'members', called: 'owners' })
    expect(handbook.answers?.leading).toMatchObject({ leads: 'board', directors: '7' })
  })

  it('says who can belong, whichever way they put it', () => {
    const becoming = (be: string) => {
      const handbook = first({ votes: 'members', called: 'owners', joining: 'anyone', be })
      return policyText(handbook.policies['becoming-a-member'], handbook.organization)
    }
    expect(becoming('They own a home at Elm Court.')).toBe('An applicant may become an owner only if they own a home at Elm Court.')
    expect(becoming('Parents of a pupil')).toBe('An applicant may become an owner only if they are one of these: parents of a pupil.')
    expect(becoming('')).toBe('Anyone who asks may become an owner.')
  })
})
