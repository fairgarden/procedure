import type { Basic } from '../basics.ts'
import type { Handbook, Id, StatementPolicy } from '../model.ts'
import { oneOf, words } from '../library/terms.ts'
import type { Answers, Option, Question } from '../questions.ts'
import { organizationIn, whichOrganization } from './directors.ts'
import { options, phrase } from './write.ts'

/**
 * What kind of non-profit it is, as the U.S. tax law sorts them: section
 * 501(c) by what one is for, and 509(a) by whom a charity answers to. It is
 * worth settling by a group that never files a thing: each kind is a few rules
 * to live by, on who may gain from it, what it says in an election, and whose
 * its things are in the end.
 *
 * It says how a group is run, and proves nothing. Where its money does come
 * from is for its accounts to show: they go by the policy's terms, under
 * `finances.fairgarden.org/policies/kind-of-organization`.
 */

export const KIND_OF_ORGANIZATION = 'kind-of-organization'
const KIND_STANDARD = 'finances.fairgarden.org/policies/kind-of-organization'

interface TaxKind {
  label: string
  note: string
  section?: string
  /** "It is a charity: its work is for the public." */
  said: string
  asks: readonly string[]
}

const NOT_THEIRS = 'What it has or earns never goes to the people who run it, or to those close to them. They can be paid fairly for work they do, and paid back what they spend for it.'
const SPEAKING_UP = 'It can speak up about laws as much as its purpose asks. Taking a side in an election is only ever a smaller part of what it does.'

const TAX_KINDS = {
  charity: {
    label: 'A charity',
    note: '501(c)(3). Its work is for the public: food, teaching, housing, health, faith, art or nature.',
    section: '501(c)(3)',
    said: 'a charity: its work is for the public',
    asks: [
      NOT_THEIRS,
      'It takes no side for or against anybody running for public office.',
      'It speaks up about laws only as a small part of what it does.',
      'If it ends, what is left goes to another charity, or to a government for the good of the public.',
    ],
  },
  civic: {
    label: 'A civic group',
    note: '501(c)(4). It works for the good of a whole town or neighborhood, and may do much of it by changing laws.',
    section: '501(c)(4)',
    said: 'a civic group: it works for the good of a whole community',
    asks: [NOT_THEIRS, 'What it does is for everyone in that community, and not only for those who belong to it.', SPEAKING_UP],
  },
  labor: {
    label: 'A union, or an association of farmers',
    note: '501(c)(5). It works for better conditions, or better harvests, for people who do the same work.',
    section: '501(c)(5)',
    said: 'an association of people who do the same work: it is there to make that work better for them',
    asks: [NOT_THEIRS, SPEAKING_UP],
  },
  trade: {
    label: 'A trade or business association',
    note: '501(c)(6). It works for a whole line of business, as a chamber of commerce does.',
    section: '501(c)(6)',
    said: 'an association of people in one line of business: it is there to make things better for all of it',
    asks: [NOT_THEIRS, 'It does not do business for any one of those who belong to it.', SPEAKING_UP],
  },
  club: {
    label: 'A club',
    note: '501(c)(7). People who enjoy the same thing do it together, mostly with their own money.',
    section: '501(c)(7)',
    said: 'a club: people who enjoy the same thing do it together',
    asks: [
      NOT_THEIRS,
      'Those who belong to it pay for most of it. What it takes in from anybody else is only a smaller part.',
      'It turns nobody away for their race or color, nor for their religion, unless it is for people of one faith.',
    ],
  },
} as const satisfies Record<string, TaxKind>
export type TaxKindName = keyof typeof TAX_KINDS

/** Whom a charity answers to, which is what 509(a) sorts them by. */
const SUPPORTS = {
  public: {
    label: 'Gifts and grants, from many people',
    note: '509(a)(1): a public charity.',
    section: '509(a)(1)',
    said: 'It is a public charity: most of what it lives on is gifts and grants, from many people.',
    asks: [],
  },
  activities: {
    label: 'What people pay for what it does, with gifts and dues',
    note: '509(a)(2): a public charity too, as a museum or a theater often is.',
    section: '509(a)(2)',
    said: 'It is a public charity: most of what it lives on is gifts, dues and what people pay for what it does, from many people.',
    asks: [],
  },
  itself: {
    label: 'It is a congregation, a school or a hospital',
    note: '509(a)(1): each is a public charity by what it is, wherever its money comes from.',
    section: '509(a)(1)',
    said: 'It is a public charity by what it is, wherever its money comes from.',
    asks: [],
  },
  supporting: {
    label: 'It is there to support another charity',
    note: '509(a)(3): a supporting organization, as a library’s friends or a hospital’s foundation often is.',
    section: '509(a)(3)',
    said: '',
    asks: ['Nobody who gives much to it, nor their family, has control of it.'],
  },
  private: {
    label: 'One person, one family or one company',
    note: 'A private foundation: a charity as well, with stricter rules.',
    said: 'It is a private foundation: most of what it lives on comes from one person, one family or one company.',
    asks: [
      'It sells nothing to those who give to it or run it, buys nothing from them and lends them nothing.',
      'Each year it gives away, or spends on its work, as much as the law asks.',
      'It owns no more of a business than the law lets it, and never risks its money in a way that puts its purpose in danger.',
    ],
  },
} as const satisfies Record<string, Omit<TaxKind, 'section'> & { section?: string }>
type Support = keyof typeof SUPPORTS

/** How a supporting organization is tied to the one it supports, which the tax law has three types of. */
export type Tie = 'chosen' | 'shared' | 'works-with'
const TIES: Readonly<Record<Tie, { label: string; note: string; said(supported: string): string }>> = {
  chosen: { label: 'The one it supports chooses more than half of those who direct it', note: 'Type I.', said: (supported) => `more than half of those who direct it are chosen by ${supported}` },
  shared: { label: 'The same people direct both', note: 'Type II.', said: (supported) => `the same people direct it and ${supported}` },
  'works-with': {
    label: 'Neither: the two work closely together',
    note: 'Type III. It tells the other each year what it did, and the other has a say in what it does.',
    said: (supported) => `it tells ${supported} each year what it did, and ${supported} has a say in what it does`,
  },
}

const labeled = (kinds: Readonly<Record<string, { label: string; note: string }>>): Option[] =>
  options(Object.fromEntries(Object.entries(kinds).map(([id, { label, note }]) => [id, [label, note] as [string, string]])))

const OF_A_CHARITY: Question['when'] = { question: 'kind', is: ['charity'] }
const SUPPORTING: Question['when'] = { question: 'support', is: ['supporting'] }

/** Where nobody has said: a kind is never written for a group that was not asked. */
export const UNSAID = 'unsaid'

export const KIND_QUESTIONS: readonly Question[] = [
  {
    id: 'kind',
    kind: 'choice',
    label: 'Which of these is it most like?',
    note: 'The numbers are sections of the U.S. tax law. A group can go by the rules of one without filing anything, and most of them make sense anywhere.',
    options: [
      ...labeled(TAX_KINDS),
      ...options({
        under: ['A part of another non-profit', 'A chapter of it, or a project it sponsors: that one’s rules are its own as well.'],
        other: ['Something else', 'As an owners’ association, a veterans’ post or a co-op.'],
      }),
    ],
    value: 'charity',
  },
  { ...whichOrganization('under', { question: 'kind', is: ['under'] }, 'Which organization is it a part of?') },
  { id: 'which', kind: 'text', needed: true, most: 200, label: 'What is it?', note: 'Finish the sentence: it is…', example: 'an owners’ association', when: { question: 'kind', is: ['other'] }, value: '' },
  {
    id: 'support',
    kind: 'choice',
    label: 'What does it mostly live on?',
    note: 'Section 509(a) sorts charities by this. Its accounts show in time whether it holds: this says what it means to be.',
    options: [...labeled(SUPPORTS), ...options({ [UNSAID]: 'We do not know yet' })],
    when: OF_A_CHARITY,
    value: 'public',
  },
  whichOrganization('supports', SUPPORTING, 'Which organization does it support?'),
  { id: 'tie', kind: 'choice', label: 'How are the two tied together?', options: labeled(TIES), when: SUPPORTING, value: 'chosen' },
  {
    id: 'cited',
    kind: 'choice',
    more: true,
    label: 'Do the bylaws name the section of the U.S. tax law?',
    note: 'Of use to whoever reads them for a grant, or for the tax office.',
    options: options({ yes: 'Yes', no: ['No, only what it asks of us', 'For a group outside the United States.'] }),
    when: { question: 'kind', is: Object.keys(TAX_KINDS) },
    value: 'yes',
  },
]

/** What a group's documents say it is, by what the policy settles: whoever wrote it, as long as it fills the standard. */
export const kindOf = ({ policies }: Pick<Handbook, 'policies'>): { kind: string; supports?: string } | undefined => {
  const policy = Object.values(policies).find(({ id, kind, standard }) => kind === 'statement' && (standard ? standard === KIND_STANDARD : id === KIND_OF_ORGANIZATION))
  if (policy?.kind !== 'statement') return undefined
  const settled = (id: Id) => {
    const term = policy.terms?.find((each) => each.id === id)
    return term?.type === 'choice' || term?.type === 'text' ? term.value : undefined
  }
  const [kind, supports] = [settled('kind'), settled('supports')]
  return kind ? { kind, ...(supports ? { supports } : {}) } : undefined
}

const isTaxKind = (kind: string): kind is TaxKindName => Object.hasOwn(TAX_KINDS, kind)

/** What it is, with what that asks of it, and what the policy settles for whoever goes by it. */
const kindSaid = (answers: Answers): Pick<StatementPolicy, 'text' | 'terms'> => {
  const kind = answers.choice('kind')
  if (kind === 'under') {
    const under = organizationIn(answers, 'under')
    return {
      text: 'It is {kind}. It goes by the rules of {under} as well as its own, and does nothing that {under} could not do itself.',
      terms: [oneOf('kind', 'What kind of organization it is', 'under', { under: 'a part of another non-profit, which answers for it' }), words('under', 'What it is a part of', under)],
    }
  }
  if (!isTaxKind(kind)) {
    return { text: 'It is {kind}, and is run for its purpose.', terms: [oneOf('kind', 'What kind of organization it is', 'other', { other: phrase(answers.text('which')) || 'a non-profit' })] }
  }
  const { said, section, asks } = TAX_KINDS[kind]
  const support = kind === 'charity' && Object.hasOwn(SUPPORTS, answers.choice('support')) ? (answers.choice('support') as Support) : undefined
  const standing: (typeof SUPPORTS)[Support] | undefined = support && SUPPORTS[support]
  const supported = support === 'supporting' ? organizationIn(answers, 'supports') : undefined
  const tie = answers.choice('tie') as Tie
  const and = standing && 'section' in standing ? `, and ${standing.section}` : ''
  return {
    text: [
      'It is {kind}.',
      supported ? 'It is a supporting organization. It is there only for {supports}, to help with its work or to pay for it, and {tie}.' : standing ? '{support}' : '',
      `${answers.choice('cited') === 'no' ? '' : `This is section ${section}${and} of the U.S. tax law. `}It goes by these rules, whether or not it has asked the tax office to agree:`,
    ]
      .filter(Boolean)
      .join('\n\n')
      .concat('\n', [...asks, ...(standing?.asks ?? [])].map((rule) => `- ${rule}`).join('\n')),
    terms: [
      oneOf('kind', 'What kind of organization it is', kind, { [kind]: said } as Record<TaxKindName, string>),
      ...(standing && support && !supported ? [oneOf('support', 'What it mostly lives on', support, { [support]: standing.said } as Record<Support, string>)] : []),
      ...(supported ? [words('supports', 'What it supports', supported), oneOf('tie', 'How the two are tied together', tie, { [tie]: TIES[tie].said(supported) } as Record<Tie, string>)] : []),
    ],
  }
}

export const KIND_OF_ORGANIZATION_BASIC: Basic = {
  id: KIND_OF_ORGANIZATION,
  title: 'What kind of non-profit it is',
  asks: 'Is it a charity, a club, a trade association, or there to support another organization?',
  why: 'Each kind lives by different rules on who may gain from it, what it says in an election, and whose its things are in the end. A group that knows which it is finds many later questions answered, even one that never files a thing.',
  questions: KIND_QUESTIONS,
  build(answers) {
    return {
      article: 'Name and purpose',
      sections: [{ id: KIND_OF_ORGANIZATION, title: 'What kind of non-profit it is', policy: KIND_OF_ORGANIZATION }],
      policies: [
        {
          id: KIND_OF_ORGANIZATION,
          title: 'What kind of non-profit it is',
          topic: 'membership',
          kind: 'statement',
          purpose: 'So everyone who runs it, gives to it or joins it knows the rules it lives by.',
          ...kindSaid(answers),
        },
      ],
    }
  },
  policies: [KIND_OF_ORGANIZATION],
  prompts: [
    'Whether its work is for the public, for one community, or for those who belong to it',
    'That nobody who runs it gains from it, beyond fair pay',
    'Whether it can take a side in an election: a charity never does',
    'For a charity, what it lives on, or which other charity it is there to support',
    'Where what it has goes if it ends',
  ],
}
