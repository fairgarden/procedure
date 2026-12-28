import { describe, expect, it } from 'vitest'
import {
  conditionInEnglish,
  factValueInEnglish,
  itemText,
  letterFor,
  listInEnglish,
  moneyInEnglish,
  policyInEnglish,
  policyText,
  reasonFor,
  shareInEnglish,
  lowerFirst,
  singularUnit,
  situationInEnglish,
  testInEnglish,
} from '../../lib/handbook/english.ts'
import type { Fact, PermissionPolicy, Test } from '../../lib/handbook/model.ts'
import { election, membership, purchases, statement, USD } from './fixtures.ts'

const facts: Fact[] = [
  { id: 'age', type: 'number', label: "the applicant's age", unit: 'years' },
  { id: 'notice', type: 'number', label: 'the notice given', unit: 'days' },
  { id: 'guests', type: 'number', label: 'the number of guests', unit: 'people' },
  { id: 'hours', type: 'number', label: 'the volunteer hours', unit: 'hours of service' },
  { id: 'count', type: 'number', label: 'the count' },
  { id: 'cost', type: 'money', label: 'the cost of the purchase' },
  { id: 'votes-for', type: 'number', label: 'the number of votes for', unit: 'votes' },
  { id: 'votes-cast', type: 'number', label: 'the number of votes cast', unit: 'votes' },
  { id: 'nearby', type: 'yes-no', label: 'the applicant lives nearby', negative: 'the applicant does not live nearby' },
  {
    id: 'event',
    type: 'choice',
    label: 'the kind of event',
    choices: [
      { id: 'public', label: 'a public event' },
      { id: 'private', label: 'a private gathering' },
      { id: 'workshop', label: 'a workshop' },
    ],
  },
]

const policy: PermissionPolicy = { ...membership(), facts, requirements: [], examples: [] }
const say = (test: Test) => testInEnglish(test, policy, USD)

describe('tests in English', () => {
  it('says numbers with their units, agreeing with one', () => {
    expect(say({ fact: 'age', compare: 'at-least', to: { number: 18 } })).toBe("the applicant's age is at least 18 years")
    expect(say({ fact: 'notice', compare: 'at-least', to: { number: 1 } })).toBe('the notice given is at least 1 day')
    expect(say({ fact: 'guests', compare: 'at-most', to: { number: 1 } })).toBe('the number of guests is at most 1 person')
    expect(say({ fact: 'guests', compare: 'less-than', to: { number: 250 } })).toBe('the number of guests is fewer than 250 people')
    expect(say({ fact: 'hours', compare: 'more-than', to: { number: 1 } })).toBe('the volunteer hours is more than 1 hour of service')
    expect(say({ fact: 'count', compare: 'equals', to: { number: 1200.5 } })).toBe('the count is exactly 1,200.5')
    expect(say({ fact: 'age', compare: 'less-than', to: { number: 0.1 + 0.2 } })).toBe("the applicant's age is less than 0.30000000000000004 years")
  })

  it('says money as the organization writes it, never losing a digit', () => {
    expect(say({ fact: 'cost', compare: 'more-than', to: { number: 500 } })).toBe('the cost of the purchase is more than $500')
    expect(moneyInEnglish(12.5, 'USD')).toBe('$12.50')
    expect(moneyInEnglish(1000, 'USD')).toBe('$1,000')
    expect(moneyInEnglish(12.345, 'USD')).toBe('$12.345')
    expect(moneyInEnglish(0.07, 'USD')).toBe('$0.07')
    expect(moneyInEnglish(500, 'EUR')).toBe('€500')
    expect(moneyInEnglish(12.5, 'JPY')).toBe('¥12.5')
  })

  it('starts words small in the middle of a sentence, but for a name in capitals', () => {
    expect(lowerFirst('The Treasurer')).toBe('the Treasurer')
    expect(lowerFirst('Events')).toBe('events')
    expect(lowerFirst('MLT')).toBe('MLT')
    expect(lowerFirst('MLT’s Executive Director')).toBe('MLT’s Executive Director')
    expect(lowerFirst('A')).toBe('a')
    expect(lowerFirst('')).toBe('')
  })

  it('makes units singular for one', () => {
    expect(singularUnit('days')).toBe('day')
    expect(singularUnit('people')).toBe('person')
    expect(singularUnit('categories')).toBe('category')
    expect(singularUnit('boxes')).toBe('box')
    expect(singularUnit('hours of service')).toBe('hour of service')
    expect(singularUnit('board members')).toBe('board member')
  })

  it('compares with another fact, and with a share of one', () => {
    expect(say({ fact: 'votes-for', compare: 'more-than', to: { fact: 'votes-cast' } })).toBe(
      'the number of votes for is more than the number of votes cast'
    )
    expect(say({ fact: 'votes-for', compare: 'more-than', to: { share: { numerator: 1, denominator: 2, of: 'votes-cast' } } })).toBe(
      'the number of votes for is more than 50% of the votes cast'
    )
    expect(say({ fact: 'votes-for', compare: 'at-least', to: { share: { numerator: 2, denominator: 3, of: 'votes-cast' } } })).toBe(
      'the number of votes for is at least two-thirds of the votes cast'
    )
    // Words that already say whose they are keep their own.
    const members = (label: string): PermissionPolicy => ({ ...policy, facts: [...facts, { id: 'members', type: 'number', label }] })
    const ofMembers: Test = { fact: 'votes-for', compare: 'more-than', to: { share: { numerator: 1, denominator: 2, of: 'members' } } }
    expect(testInEnglish(ofMembers, members('the number of its members'), USD)).toBe('the number of votes for is more than 50% of its members')
    expect(testInEnglish(ofMembers, members('the number of the committee’s members'), USD)).toBe('the number of votes for is more than 50% of the committee’s members')
    expect(testInEnglish(ofMembers, members('the number of MLT’s members'), USD)).toBe('the number of votes for is more than 50% of MLT’s members')
    expect(testInEnglish(ofMembers, members('the number of members'), USD)).toBe('the number of votes for is more than 50% of the members')
  })

  it('names shares the way people say them', () => {
    expect(shareInEnglish(1, 2)).toBe('50% of')
    expect(shareInEnglish(2, 3)).toBe('two-thirds of')
    expect(shareInEnglish(4, 6)).toBe('two-thirds of')
    expect(shareInEnglish(1, 3)).toBe('one-third of')
    expect(shareInEnglish(3, 4)).toBe('75% of')
    expect(shareInEnglish(3, 5)).toBe('60% of')
    expect(shareInEnglish(40, 100)).toBe('40% of')
    expect(shareInEnglish(50, 100)).toBe('50% of')
    expect(shareInEnglish(7, 12)).toBe('7/12 of')
    expect(shareInEnglish(2, 1)).toBe('twice')
    expect(shareInEnglish(3, 1)).toBe('three times')
    expect(shareInEnglish(1, 1)).toBe('all of')
    expect(shareInEnglish(5, 3)).toBe('5/3 of')
  })

  it('says yes or no both ways, in the organization’s words', () => {
    expect(say({ fact: 'nearby', is: true })).toBe('the applicant lives nearby')
    expect(say({ fact: 'nearby', is: false })).toBe('the applicant does not live nearby')
  })

  it('lists choices with an Oxford comma, and negates them without ambiguity', () => {
    expect(say({ fact: 'event', among: ['public'] })).toBe('the kind of event is a public event')
    expect(say({ fact: 'event', among: ['public', 'private'] })).toBe('the kind of event is a public event or a private gathering')
    expect(say({ fact: 'event', among: ['public', 'private', 'workshop'] })).toBe(
      'the kind of event is a public event, a private gathering, or a workshop'
    )
    expect(say({ fact: 'event', among: ['public'], not: true })).toBe('the kind of event is not a public event')
    expect(say({ fact: 'event', among: ['public', 'private'], not: true })).toBe('the kind of event is neither a public event nor a private gathering')
    expect(say({ fact: 'event', among: ['public', 'private', 'workshop'], not: true })).toBe(
      'the kind of event is neither a public event, a private gathering, nor a workshop'
    )
    expect(listInEnglish(['a', 'b', 'c'], 'and')).toBe('a, b, and c')
  })
})

describe('conditions in English', () => {
  it('never leaves all or any to be guessed', () => {
    const any = {
      match: 'any' as const,
      tests: [
        { fact: 'event', among: ['public', 'private'] },
        { fact: 'cost', compare: 'more-than' as const, to: { number: 500 } },
      ],
    }
    expect(conditionInEnglish(any, policy, USD)).toBe(
      'at least one of these is true: (i) the kind of event is a public event or a private gathering; (ii) the cost of the purchase is more than $500'
    )
    expect(conditionInEnglish({ ...any, match: 'all' }, policy, USD)).toMatch(/^all of these are true: \(i\) .*; \(ii\) /)
    expect(conditionInEnglish({ match: 'any', tests: [any.tests[1]] }, policy, USD)).toBe('the cost of the purchase is more than $500')
  })
})

describe('policies in English', () => {
  it('lays out a permission, with an any inside its all and an exception after', () => {
    const english = policyInEnglish(membership(), USD)
    expect(english).toMatchObject({
      kind: 'permission',
      lead: 'An applicant may become a member only if all of these are true:',
      items: [
        { id: 'old-enough', letter: 'a', text: "the applicant's age is at least 18 years", reason: "The applicant's age must be at least 18 years." },
        {
          id: 'nearby',
          letter: 'b',
          text: 'at least one of these is true: (i) the applicant lives in the neighborhood; (ii) the applicant works in the neighborhood',
          condition: { match: 'any', lead: 'at least one of these is true:' },
          reason: 'Only neighbors may join.',
        },
        {
          id: 'paid',
          letter: 'c',
          text: 'the dues paid is at least $12.50',
          unless: 'the applicant is a student',
          reason: 'The dues paid must be at least $12.50. This is not asked when the applicant is a student.',
        },
      ],
    })
    expect(policyText(membership(), USD)).toBe(
      [
        'An applicant may become a member only if all of these are true:',
        "(a) the applicant's age is at least 18 years;",
        '(b) at least one of these is true:',
        '      (i) the applicant lives in the neighborhood;',
        '      (ii) the applicant works in the neighborhood;',
        '(c) the dues paid is at least $12.50, unless the applicant is a student.',
      ].join('\n')
    )
  })

  it('puts an exception to a list of tests on a line of its own', () => {
    const policy = membership()
    policy.requirements = [
      policy.requirements[1],
      { ...policy.requirements[1], id: 'second', unless: { match: 'any', tests: [{ fact: 'student', is: true }, { fact: 'age', compare: 'more-than', to: { number: 65 } }] } },
    ]
    expect(policyText(policy, USD).split('\n').slice(4)).toEqual([
      '(b) at least one of these is true:',
      '      (i) the applicant lives in the neighborhood;',
      '      (ii) the applicant works in the neighborhood;',
      '    unless at least one of these is true:',
      '      (i) the applicant is a student;',
      "      (ii) the applicant's age is more than 65 years.",
    ])
  })

  it('says an exception once, after the list, where all of it has the same one', () => {
    const yes = (fact: string): Test => ({ fact, is: true })
    const shared: PermissionPolicy = {
      ...membership(),
      facts: [...facts, { id: 'agreed', type: 'yes-no', label: 'the applicant agreed to the rules', negative: 'the applicant has not agreed' }, { id: 'guest', type: 'yes-no', label: 'somebody vouches for them', negative: 'nobody vouches for them' }],
      requirements: ['nearby', 'agreed'].map((fact) => ({ id: fact, condition: { match: 'all', tests: [yes(fact)] }, unless: { match: 'all', tests: [yes('guest')] } })),
    }
    const lines = policyText(shared, USD).split('\n')
    expect(lines.slice(1)).toEqual(['(a) the applicant lives nearby;', '(b) the applicant agreed to the rules.', 'None of this is asked when somebody vouches for them.'])
    // In the one rule by itself, as in a comment over it, it is still said.
    expect(itemText(shared, 'nearby', USD).join(' ')).toBe('(a) the applicant lives nearby, unless somebody vouches for them')
    // Of most of them, it says which.
    const most = { ...shared, facts: [...shared.facts, { id: 'student-too', type: 'yes-no' as const, label: 'the applicant studies here', negative: 'the applicant does not' }], requirements: [{ id: 'first', condition: { match: 'all' as const, tests: [yes('student-too')] } }, ...shared.requirements, { ...shared.requirements[1], id: 'third' }] }
    expect(policyText(most, USD).split('\n').slice(1)).toEqual(['(a) the applicant studies here;', '(b) the applicant lives nearby;', '(c) the applicant agreed to the rules;', '(d) the applicant agreed to the rules.', '(b) to (d) are not asked when somebody vouches for them.'])
    // And in each where they differ.
    const differing = { ...shared, requirements: [shared.requirements[0], { ...shared.requirements[1], unless: undefined }] }
    expect(policyText(differing, USD)).toContain('(a) the applicant lives nearby, unless somebody vouches for them;')
  })

  it('finishes the sentence with one requirement, and is the sentence with none', () => {
    const one = { ...membership(), requirements: membership().requirements.slice(0, 1) }
    expect(policyInEnglish(one, USD)).toMatchObject({ lead: 'An applicant may become a member only if' })
    // What counts as something, and as some things in the plural.
    expect(policyInEnglish({ ...one, subject: 'A member', verb: 'is', action: 'in good standing' }, USD)).toMatchObject({ lead: 'A member is in good standing only if' })
    expect(policyInEnglish({ ...one, subject: 'A garden’s records', verb: 'are', action: 'kept well' }, USD)).toMatchObject({ lead: 'A garden’s records are kept well only if' })
    expect(policyText(one, USD)).toBe("An applicant may become a member only if the applicant's age is at least 18 years.")
    const none = { ...membership(), requirements: [] }
    expect(policyInEnglish(none, USD)).toEqual({ kind: 'permission', lead: 'An applicant may become a member.', items: [] })
  })

  it('says which case applies first, and what happens otherwise', () => {
    expect(policyInEnglish(purchases(), USD)).toMatchObject({
      kind: 'choice',
      lead: 'A purchase is approved by the first of these that applies:',
      items: [
        { id: 'small', letter: 'a', outcome: 'the treasurer', outcomeId: 'treasurer', when: 'the cost of the purchase is at most $500' },
        { id: 'budgeted', letter: 'b', outcome: 'the board' },
      ],
      otherwise: 'the members',
    })
    expect(policyText(purchases(), USD)).toBe(
      [
        'A purchase is approved by the first of these that applies:',
        '(a) the treasurer, if the cost of the purchase is at most $500;',
        '(b) the board, if all of these are true:',
        '      (i) the cost of the purchase is at most $5,000;',
        '      (ii) the purchase is in the budget;',
        '(c) the members, in any other case.',
      ].join('\n')
    )
    const unanswered = { ...purchases(), otherwise: undefined }
    expect(policyInEnglish(unanswered, USD)).toMatchObject({ unanswered: 'If none of these applies, this policy gives no answer.' })
    expect(policyText(unanswered, USD).split('\n').at(-1)).toBe('If none of these applies, this policy gives no answer.')
    expect(policyText({ ...purchases(), cases: [] }, USD)).toBe('A purchase is approved by the members.')
  })

  it('letters past z', () => {
    expect([0, 25, 26, 27, 51, 52].map(letterFor)).toEqual(['a', 'z', 'aa', 'bb', 'zz', 'aaa'])
    const many = membership()
    many.requirements = Array.from({ length: 28 }, (_, index) => ({ ...many.requirements[0], id: `r${index}` }))
    const lines = policyText(many, USD).split('\n')
    expect(lines.at(-2)).toMatch(/^\(aa\) /)
    expect(lines.at(-1)).toMatch(/^\(bb\) .*\.$/)
  })

  it('is a statement’s own words', () => {
    expect(policyInEnglish(statement(), USD)).toEqual({ kind: 'statement', text: statement().text })
    expect(policyText(statement(), USD)).toBe(statement().text)
  })
})

describe('reasons', () => {
  it('are the organization’s, or said from the condition', () => {
    const [age, nearby, paid] = membership().requirements
    expect(reasonFor(nearby, membership(), USD)).toBe('Only neighbors may join.')
    expect(reasonFor(age, membership(), USD)).toBe("The applicant's age must be at least 18 years.")
    expect(reasonFor({ ...nearby, reason: undefined }, membership(), USD)).toBe(
      'At least one of these must be true: (i) the applicant lives in the neighborhood; (ii) the applicant works in the neighborhood.'
    )
    expect(reasonFor(paid, membership(), USD)).toBe('The dues paid must be at least $12.50. This is not asked when the applicant is a student.')
    expect(reasonFor({ id: 'x', condition: { match: 'all', tests: [{ fact: 'student', is: false }] } }, membership(), USD)).toBe(
      'It must be true that the applicant is not a student.'
    )
    expect(reasonFor(election().requirements[1], election(), USD)).toBe('The kind of meeting must not be a board meeting.')
  })
})

describe('situations', () => {
  it('says each fact, and what is not known', () => {
    const [age, nearby, , , dues] = membership().facts
    expect(factValueInEnglish(age, 17, USD)).toBe("the applicant's age is 17 years")
    expect(factValueInEnglish(age, 1, USD)).toBe("the applicant's age is 1 year")
    expect(factValueInEnglish(nearby, false, USD)).toBe('the applicant does not live in the neighborhood')
    expect(factValueInEnglish(dues, 12.5, USD)).toBe('the dues paid is $12.50')
    expect(factValueInEnglish(age, '17', USD)).toBe('the applicant\'s age is given as “17”, which is not a number')
    expect(situationInEnglish(membership(), { age: 17, 'lives-nearby': true, student: false }, USD)).toBe(
      "The applicant's age is 17 years, the applicant lives in the neighborhood, and the applicant is not a student. It is not known whether the applicant works in the neighborhood or what the dues paid is."
    )
    expect(situationInEnglish(election(), { 'votes-for': 20, 'votes-cast': 30, kind: 'annual' }, USD)).toBe(
      'The number of votes for it is 20 votes (66.7%), the number of votes cast is 30 votes, and the kind of meeting is the annual meeting.'
    )
  })
})
