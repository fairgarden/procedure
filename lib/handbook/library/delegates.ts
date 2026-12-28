import type { Answers } from '../questions.ts'
import type { Policy, StatementPolicy } from '../model.ts'
import { namedTogether, oneOfThem, withArticle } from '../calling.ts'
import { always, capitalize, oneOf, permission, type Part } from '../basics/write.ts'
import { APPLICATION_REVIEWED, FEE_PAID } from './facts.ts'
import { all, holds, yesNo } from './helpers.ts'
import { numberOf } from './terms.ts'

/**
 * A federation: whoever belongs to it is an organization, and votes through
 * people it sends. Those delegates meet and decide as the members of another
 * group do, so everything said of its members is said of them; and what an
 * organization does itself, such as joining, paying and leaving, is said of it.
 */

/** What the organizations that belong to it are called: "garden", "gardens". */
export interface Sender {
  one: string
  many: string
}

export const USUAL_SENDER: Sender = { one: 'organization', many: 'organizations' }

/** From what was typed: "Our member gardens" are gardens, since a member here is somebody a garden sent. */
export const senderNamed = (typed: string): Sender => {
  const many = namedTogether(typed.replace(/^\s*(?:the|our|all|every)?\s*members?\s+/i, ''))
  return many && !/^members?$/i.test(many) ? { one: oneOfThem(many), many } : USUAL_SENDER
}

/** What the basics about dues, and about leaving, say of a member that is so of the organization instead, in a federation: each with what it says there. */
const SAID_OF: Readonly<Record<string, (sender: Sender) => readonly (readonly [RegExp, string])[]>> = {
  'good-standing': ({ one }) => [
    [/\bthe member (has|has not) paid\b/g, `the ${one} that sent the member $1 paid`],
    [/\bdues for the member\b/g, `dues for the ${one} that sent the member`],
    [/\bDo members pay dues\b/g, `Does each ${one} pay dues`],
    [/\bWhether members pay dues\b/g, `Whether each ${one} pays dues`],
    [/\bWith dues, a member who is behind on them cannot vote\b/g, `With dues, nobody sent by ${withArticle(one)} that is behind on them can vote`],
    [/\b([Cc]an|[Ww]hether) a member who\b/g, `$1 ${withArticle(one)} that`],
    [/\bany member who asks\b/g, `any ${one} that asks`],
    [/\bwhat members pay\b/g, `what each ${one} pays`],
    [/\bMembers pay no dues\b/g, `No ${one} pays dues`],
  ],
  'name-and-purpose': ({ many }) => [[/\bnever to its members\b/g, `never to the ${many} that belong to it`]],
  'membership-ends': ({ one, many }) => [
    [/\bsomebody who is not a member\b/g, 'somebody who is not a delegate'],
    [/\bsomeone[’']s membership\b/g, `${withArticle(one)}’s membership`],
    [/\bdoes someone stop being a member\b/g, `does ${withArticle(one)} stop being one of its own`],
    [/\bstill a member\b/g, 'still part of the group'],
    [/\bthe list of members\b/g, `the list of ${many}`],
    [/\bThey have said that they are leaving\b/g, 'It has said that it is leaving'],
    [/\bthat they are leaving\b/g, 'that it is leaving'],
    [/\bthey are said to have done\b/g, 'it is said to have done'],
    [/\bto give their side\b/g, 'to give its side'],
    [/\bThey can bring another member to speak for them\b/g, `It can bring another ${one} to speak for it`],
    [/\bSomeone who falls behind\b/g, 'One that falls behind'],
    [/\bA member who keeps up\b/g, `${capitalize(withArticle(one))} that keeps up`],
    [/\b(A|a) member\b/g, `$1 ${one}`],
    [/\b(the|The|another|Another|any|Any) member\b/g, `$1 ${one}`],
    [/\bmoving away\b/g, 'joining another federation'],
  ],
}

/** How one of the basics is said in a federation, where that is another way: the texts of its questions, and of what it writes. */
export const saidOfSenders = (basic: string, sender: Sender | undefined): ((text: string) => string) | undefined => {
  if (!sender || !Object.hasOwn(SAID_OF, basic)) return undefined
  const changes = SAID_OF[basic](sender)
  // "a organization", where the word before was "member".
  const articled = new RegExp(`\\b(A|a)n? ${sender.one.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`, 'g')
  return (text) => changes.reduce((said, [from, to]) => said.replace(from, to), text).replace(articled, (_, a: string) => (a === 'A' ? capitalize(withArticle(sender.one)) : withArticle(sender.one)))
}

export const FROM_SENDERS: readonly string[] = Object.keys(SAID_OF)

/** Joining as an organization, being sent by one, and how many each sends. */
export const federation = (answers: Answers): { policies: Policy[]; sections: { id: string; title: string; policy: string }[] } => {
  const { one } = senderNamed(answers.text('organizations'))
  const a = withArticle(one)
  const asked = answers.several('joins')
  const decides = answers.choice('decides')
  const be = oneOf(answers.text('be'))

  const joining: Part[] = []
  if (be) {
    joining.push({
      requirement: { id: 'one-of-them', condition: all(holds('is-who-it-is-for')), reason: `${capitalize(a)} can belong only if ${be}.` },
      facts: [yesNo('is-who-it-is-for', be, 'it is for others than them')],
      met: { 'is-who-it-is-for': true },
      no: [{ id: 'not-one-of-them', title: 'One it is not for', facts: { 'is-who-it-is-for': false } }],
    })
  }
  const steps = [
    { option: 'vote', id: 'own-vote', fact: yesNo('voted-to-join', 'it has decided to join, by its own rules', 'it has not decided to join, by its own rules'), reason: 'It decides to join by its own rules first, and sends the minutes.', title: 'Its president is keen, and nobody there has voted on it' },
    { option: 'application', id: 'application', fact: APPLICATION_REVIEWED, reason: 'It hands in an application first: that is reviewed before anything else.', title: 'Asked to join, no application yet' },
    { option: 'agree', id: 'agreed', fact: yesNo('agreed-to-the-bylaws', 'it has agreed in writing to these bylaws', 'it has not agreed in writing to these bylaws'), reason: 'It agrees in writing to these bylaws first.', title: 'Has not agreed to the bylaws' },
    { option: 'fee', id: 'fee', fact: FEE_PAID, reason: 'It pays the fee first.', title: 'Everything done but the fee' },
  ] as const
  for (const { option, id, fact, reason, title } of steps) {
    if (asked.includes(option)) joining.push({ requirement: { id, condition: all(holds(fact.id)), reason }, facts: [fact], met: { [fact.id]: true }, no: [{ id: `without-${id}`, title, facts: { [fact.id]: false } }] })
  }
  if (decides !== 'nobody') {
    const committee = decides === 'committee'
    const who = committee ? 'the membership committee has' : 'the members have'
    joining.push({
      requirement: { id: 'welcomed', condition: all(holds('organization-welcomed')), reason: committee ? 'The membership committee has not agreed to it yet.' : 'The members have not agreed to it at a meeting yet. It is on the agenda of the next one.' },
      facts: [yesNo('organization-welcomed', `${who} agreed${committee ? '' : ' at a meeting'} to welcome it`, `${who} not agreed${committee ? '' : ' at a meeting'} to welcome it`)],
      met: { 'organization-welcomed': true },
      no: [{ id: 'meeting-next-month', title: committee ? 'Ready, but the committee meets next month' : 'Ready, but the meeting is next month', facts: { 'organization-welcomed': false } }],
    })
  }
  const described = {
    id: 'joining-as-an-organization',
    title: `How ${a} joins`,
    topic: 'membership' as const,
    purpose: 'Each one that joins has a say in what all of them do, so it should know what it is agreeing to, and the others should know it.',
  }
  const joins: Policy =
    joining.length === 0
      ? always({ ...described, subject: `Any ${one} that asks`, action: 'join' })
      : permission({ ...described, subject: capitalize(a), action: 'join' }, joining, { id: 'ready', title: 'One that has done everything asked' })

  const sent = permission(
    { id: 'becoming-a-member', title: 'Becoming a member', topic: 'membership', purpose: `A delegate speaks and votes for the ${one} that sent them, so everyone should know before a meeting who they are.`, subject: 'Somebody', action: 'be a member' },
    [
      {
        requirement: { id: 'named', condition: all(holds('named-in-writing')), reason: `${capitalize(a)} names each of its delegates to the secretary, in writing.` },
        facts: [yesNo('named-in-writing', `${withArticle(one)} that belongs here has named them to the secretary in writing`, `no ${one} that belongs here has named them to the secretary in writing`)],
        met: { 'named-in-writing': true },
        no: [{ id: 'not-named', title: 'Comes to the meeting, and nobody has named them', facts: { 'named-in-writing': false } }],
      },
      {
        requirement: { id: 'within-number', condition: all(holds('within-its-number')), reason: `The ${one} has as many delegates already as it may send. It can take one back, and name another.` },
        facts: [yesNo('within-its-number', `the ${one} has named no more than it may send`, `the ${one} has named more than it may send`)],
        met: { 'within-its-number': true },
        no: [{ id: 'one-too-many', title: 'One more than it may send', facts: { 'within-its-number': false } }],
      },
    ],
    { id: 'named-in-time', title: 'Named in writing the week before' }
  )

  const bySize = answers.choice('sends') === 'size'
  const sending: StatementPolicy = {
    id: 'sending-delegates',
    title: `How many delegates each ${one} sends`,
    topic: 'voting',
    kind: 'statement',
    purpose: 'So every one of them has its say, and nobody can pack a meeting.',
    text: `Each ${one} sends ${bySize ? 'one delegate for every {per} who belong to it, and at least one, but no more than {most}' : '{delegates}'}. It names them to the secretary in writing before a meeting, and can name others the same way at any time, or somebody to stand in for one who cannot come. Each delegate has one vote.`,
    terms: bySize
      ? [numberOf('per', 'For how many people it sends one', answers.number('per'), 'people'), numberOf('most', 'The most one can send', answers.number('most-delegates'), 'delegates')]
      : [numberOf('delegates', 'How many delegates each sends', answers.number('delegates'), 'delegates')],
  }
  return {
    policies: [joins, sending, sent],
    sections: [
      { id: joins.id, title: joins.title, policy: joins.id },
      { id: sending.id, title: sending.title, policy: sending.id },
      { id: sent.id, title: sent.title, policy: sent.id },
    ],
  }
}
