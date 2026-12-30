import { itemIn } from '../../lib/handbook/checklist.ts'
import { emptyHandbook, type ChoicePolicy, type Handbook, type Id, type StatementPolicy } from '../../lib/handbook/model.ts'
import { addCommittee, addPosition } from '../../lib/forms/outline.ts'
import { formFrom } from '../../lib/handbook/form.ts'
import { answering, type Given } from './answering.ts'

/**
 * The documents of a community garden, as its checklist writes them: what
 * another app has as its example, to show what an organization's policy looks
 * like and to test with. What a template writes otherwise from now on, the
 * example has to as well: see `examples.test.ts`.
 */
const gardenWith = (settled: readonly (readonly [item: Id, given: Given])[], { committees = [], positions = [] }: { committees?: string[]; positions?: string[] }): Handbook => {
  const handbook = emptyHandbook('Maple Street Community Garden')
  for (const name of committees) addCommittee(handbook, name)
  for (const title of positions) addPosition(handbook, title, ['officers'])
  for (const [id, given] of settled) {
    const { form } = itemIn(handbook, id)!
    form!.build(handbook, answering(form!.questions, given))
  }
  return handbook
}

/**
 * What the garden changed since on the page of that policy: only where
 * somebody lives has to be asked for. The checklist has one answer for all.
 */
const onlyHomesAreAskedFor = (handbook: Handbook): Handbook => {
  const [right, locks] = ['putting-a-detail-right', 'locking-a-checked-detail'].map((id) => handbook.policies[id] as ChoicePolicy)
  const which = locks.facts.find(({ id }) => id === 'which-detail')!
  right.facts.push(which)
  right.cases[0].condition = { match: 'any', tests: [{ fact: 'person-asked', is: true }, { fact: which.id, among: ['legal-name', 'preferred-name', 'address'] }] }
  for (const example of right.examples) example.facts[which.id] = 'residence'
  right.examples.push({ id: 'a-letter-came-back', title: 'A letter to them came back, with their new street on it', facts: { 'person-asked': false, [which.id]: 'address' }, expect: { outcome: 'whoever' } })
  return handbook
}

/** What the garden wrote since on the pages of its application and its bylaws. */
const inTheirOwnWords = (handbook: Handbook): Handbook => {
  handbook.policies['membership-application'] = {
    ...(handbook.policies['membership-application'] as StatementPolicy),
    ...formFrom([
      { words: 'Thank you for wanting to join. Living near the garden is **not** needed.' },
      { heading: 'About you' },
      { question: { id: 'phone', asks: 'What is your phone number?', answer: 'phone', required: false } },
      { question: { id: 'was-referred', asks: 'Did a member tell you about us?', answer: 'yes-no', required: true } },
      { question: { id: 'who-referred', asks: 'Who was it?', answer: 'line', required: false, when: { question: 'was-referred', is: ['yes'] } } },
      { question: { id: 'why-join', asks: 'Why do you want to be a member?', answer: 'paragraph', required: true, help: 'A sentence or two is enough.' } },
      { question: { id: 'most-interested', asks: 'Which of these interests you most?', answer: 'one', required: true, options: ['Gardening', 'Building things', 'I’m not sure'].map((label, at) => ({ id: ['gardening', 'building', 'not-sure'][at], label })) } },
      { question: { id: 'skills', asks: 'What else are you good at?', answer: 'several', required: false, options: ['Office work', 'The accounts', 'Writing for grants'].map((label, at) => ({ id: ['office-work', 'the-accounts', 'grant-writing'][at], label })) } },
      { heading: 'What members agree to' },
      { question: { id: 'comes-to-meetings', asks: 'I understand that members come to the meeting each month.', answer: 'agree', required: true } },
    ]),
  }
  handbook.policies['members-rights'] = {
    id: 'members-rights',
    title: 'Members’ rights',
    topic: 'membership',
    kind: 'statement',
    purpose: 'Everyone knows what belonging gives them.',
    text: 'Every member may:\n- come to every meeting, and speak at it;\n- see the garden’s papers and accounts; and\n- be heard before anything is decided about them.',
  }
  handbook.bylaws.articles.find(({ title }) => title === 'Membership')!.sections.push({ id: 'members-rights', title: 'Members’ rights', policy: 'members-rights' })
  return handbook
}

export interface Example {
  /** The folder its documents are in, beside `services/`. */
  folder: string
  documents: () => Handbook
  /** Which of procedure's own rules work out the rest of what the app asks: kept in `services/`, for an app to be tested by itself. */
  rules: readonly string[]
}

/** The example of each app that has one, in its `examples/`. */
export const EXAMPLES: Readonly<Record<string, Example>> = {
  id: {
    folder: 'privacy',
    documents: () =>
      onlyHomesAreAskedFor(gardenWith([
        ['kind-of-organization', { kind: 'charity' }],
        ['officers', {}],
        ['accounts-on-our-site', { shared: 'but-home' }],
        ['peoples-details', {}],
        ['checking-details', { who: 'the Records Committee', right: 'asked', locked: ['legal-name', 'preferred-name', 'address'] }],
        ['name-tag-colors', { orange: 'the treasurer', green: 'the Garden Committee' }],
        ['writing-to-people', {}],
      ], { committees: ['Records Committee', 'Garden Committee'] })),
    rules: ['documents', 'organizations', 'roles', 'nearest', 'verifying', 'correcting', 'locking', 'name-tag', 'who-meets', 'bodies', 'positions', 'position-keeping'],
  },
  members: {
    folder: 'admission',
    documents: () =>
      inTheirOwnWords(
        gardenWith(
          [
            ['kind-of-organization', { kind: 'charity' }],
            ['who-belongs', { be: 'they live in Minneapolis', age: '0', hours: '2', first: ['vouched'], decides: 'nobody' }],
            ['membership-application', {}],
            ['looking-over-applicants', { who: 'the membership secretary', first: 'probationary' }],
          ],
          { positions: ['Membership Secretary'] }
        )
      ),
    // Who may say what somebody has done is any officer here: with procedure, it is whoever its documents leave it to as well.
    rules: [],
  },
}
