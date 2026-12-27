import { describe, expect, it } from 'vitest'
import { findingsIn, onlyText, onlyTextIn, tellAgent } from '../../lib/agent/findings.ts'
import { partsOf } from '../../lib/agent/parts.ts'
import { overwritten, readReply, ReplyError, withReply, type Reply } from '../../lib/agent/reply.ts'
import { touchedBy } from '../../lib/handbook/changes.ts'
import { check } from '../../lib/handbook/checks.ts'
import { FIRST_QUESTIONS, writeFirst } from '../../lib/handbook/first.ts'
import { canonical } from '../../lib/handbook/files.ts'
import { follow } from '../../lib/handbook/inherit.ts'
import { waysToPay } from '../../lib/handbook/dues-ways.ts'
import { emptyHandbook, type Handbook, type PermissionPolicy } from '../../lib/handbook/model.ts'
import { addStarter } from '../../lib/handbook/starters.ts'
import { problemsIn } from '../../lib/handbook/structure.ts'
import { answering } from '../helpers/answering.ts'

const written = (): Handbook => {
  const handbook = emptyHandbook()
  writeFirst(handbook, answering(FIRST_QUESTIONS, { name: 'Maple Street Garden', purpose: 'To look after a garden' }), 'America/New_York')
  addStarter(handbook, 'spending-money')
  return handbook
}
const reply = (put: Record<string, unknown>, remove: string[] = []): Reply => ({ put, remove })
const part = <T>(handbook: Handbook, path: string): T => structuredClone(partsOf(handbook)[path]) as T
const findings = (work: () => unknown): string[] => {
  try {
    work()
  } catch (error) {
    if (error instanceof ReplyError) return error.findings
    throw error
  }
  return []
}

describe('reading what somebody pasted', () => {
  const given = { base: 'abc', put: { 'pnp/changes.json': { approvals: 2 } } }
  const read = { ...given, remove: [] }

  it('finds the JSON by itself, in a code block, or with something said around it', () => {
    expect(readReply(JSON.stringify(given))).toEqual(read)
    expect(readReply(`﻿  ${JSON.stringify(given, null, 2)}\n\n`)).toEqual(read)
    expect(readReply(`Done.\n\n\`\`\`json\n${JSON.stringify(given)}\n\`\`\`\n\nCopy this and paste it.`)).toEqual(read)
    expect(readReply(`Done.\r\n~~~\r\n${JSON.stringify(given, null, 2).replaceAll('\n', '\r\n')}\r\n~~~`)).toEqual(read)
    expect(readReply(`Here you are: ${JSON.stringify(given)} Tell me how it goes.`)).toEqual(read)
  })

  it('takes the last one, of a whole conversation', () => {
    const earlier = { put: { 'pnp/changes.json': { approvals: 9 } } }
    expect(readReply(`\`\`\`json\n${JSON.stringify(earlier)}\n\`\`\`\nNo, two.\n\`\`\`json\n${JSON.stringify(given)}\n\`\`\`\nAnd \`\`\`{}\`\`\``)).toEqual(read)
  })

  it('says what to give back, where it is something else', () => {
    expect(findings(() => readReply('I think you should have two approvals.'))).toEqual([expect.stringMatching(/no JSON/)])
    expect(findings(() => readReply('{"put": {"pnp/changes.json": {"approvals": 2}'))).toEqual([expect.stringMatching(/no JSON/)])
    expect(findings(() => readReply('{"kind": "Handbook", "spec": {}}'))).toEqual([expect.stringMatching(/neither "put" nor "remove"/)])
    expect(findings(() => readReply('{"put": []}'))).toEqual([expect.stringMatching(/^put: /)])
  })
})

describe('putting it in the documents', () => {
  it('has a committee it adds on the list that the members adopt, unless it says that the bylaws make it', () => {
    const handbook = written()
    const committee = (more = {}) => withReply(handbook, reply({ 'committees/kite-committee.json': { name: 'Kite Committee', ...more } }))
    const after = committee()
    expect(after.committees['kite-committee']).toMatchObject({ setIn: 'pnp/member-committees' })
    expect(JSON.stringify(after.policies['committees-the-members-created'])).toContain('Kite Committee')
    expect(touchedBy(handbook, after)).toMatchObject({ members: 'adopt', bylaws: false })
    const [article] = handbook.bylaws.articles
    const byBylaws = committee({ setIn: `bylaws/${article.id}/${article.sections[0].id}` })
    expect(byBylaws.policies).not.toHaveProperty('committees-the-members-created')
    expect(touchedBy(handbook, byBylaws)).toMatchObject({ bylaws: true })
  })

  it('takes the ways there are to pay the dues, and a procedure that says it carries one out is told of it', () => {
    const handbook = written()
    const chapter = Object.keys(partsOf(handbook)).find((path) => path.startsWith('pnp/chapters/'))!
    const { policies, ...rest } = part<{ policies: string[] }>(handbook, chapter)
    const paid = {
      title: 'How the dues are paid',
      topic: 'money',
      kind: 'statement',
      text: 'Dues are paid {quarter}, in parts of {quarter-amount}.',
      terms: [
        { id: 'quarter', label: 'Each quarter', type: 'schedule', value: { every: 3, unit: 'month', months: ['january', 'april', 'july', 'october'] } },
        { id: 'quarter-amount', label: 'A quarter', type: 'money', value: 16 },
      ],
    }
    const after = withReply(handbook, reply({ 'policies/how-the-dues-are-paid.json': paid, [chapter]: { ...rest, policies: [...policies, 'how-the-dues-are-paid'] } }))
    expect(waysToPay(after)?.ways.map(({ id }) => id)).toEqual(['quarter'])
    after.procedures['paying-a-quarter'] = { id: 'paying-a-quarter', title: 'Paying a quarter', steps: [{ id: 'pay', actor: 'Every member', action: 'pays', policies: [] }], carriesOut: { policy: 'how-the-dues-are-paid', term: 'quarter' } }
    expect(findingsIn({ problems: problemsIn(after), examples: [], compiler: null }, after).join(' ')).toContain('or is a way to pay the dues, which nobody carries out')
  })

  it('changes what it has, and nothing else', () => {
    const handbook = written()
    const policy = part<PermissionPolicy>(handbook, 'policies/who-may-vote.json')
    policy.purpose = 'So that everybody who votes has a part in it.'
    const after = withReply(handbook, reply({ 'policies/who-may-vote.json': policy, 'pnp/changes.json': { approvals: 2 } }))
    const [was, is] = [handbook, after].map(partsOf)
    expect(Object.keys(is).filter((path) => canonical(is[path]) !== canonical(was[path]))).toEqual(['pnp/changes.json', 'policies/who-may-vote.json'])
    expect(after.answers).toEqual(handbook.answers)
    // The one it was given is as it was.
    expect(handbook.pnp.changes.approvals).toBe(1)
  })

  it('puts a new article where it is told to, or last', () => {
    const handbook = written()
    const order = part<string[]>(handbook, 'bylaws/order.json')
    const article = { title: 'Children', sections: [{ id: 'children', title: 'Children', text: 'They are welcome.' }] }
    expect(withReply(handbook, reply({ 'bylaws/articles/children.json': article })).bylaws.articles.map(({ id }) => id)).toEqual([...order, 'children'])
    const after = withReply(handbook, reply({ 'bylaws/articles/children.json': article, 'bylaws/order.json': [order[0], 'children', 'no-such-article'] }))
    // Whatever the order leaves out is still there.
    expect(after.bylaws.articles.map(({ id }) => id)).toEqual([order[0], 'children', ...order.slice(1)])
  })

  it('takes out what it is told to, and where it was used', () => {
    const handbook = written()
    const after = withReply(handbook, reply({}, ['policies/who-approves-spending.json', 'policies/gone-already.json']))
    expect(after.policies['who-approves-spending']).toBeUndefined()
    expect(after.pnp.chapters.some(({ policies }) => policies.includes('who-approves-spending'))).toBe(false)
    expect(JSON.stringify(after.procedures)).not.toContain('who-approves-spending')
  })

  it('keeps the rule that says how the bylaws change with what it takes to change them', () => {
    const handbook = written()
    const changes = { ...handbook.bylaws.changes, noticeDays: 30 }
    const after = withReply(handbook, reply({ 'bylaws/changes.json': changes }))
    expect(after.policies['changing-the-bylaws']).not.toEqual(handbook.policies['changing-the-bylaws'])
    expect(JSON.stringify(after.policies['changing-the-bylaws'])).toContain('30')
  })

  it('says everything in it that will not do, and where', () => {
    const handbook = written()
    const policy = part<PermissionPolicy>(handbook, 'policies/who-may-vote.json')
    const wrong = {
      ...policy,
      requirement: [],
      requirements: [{ id: 'good', condition: { match: 'all', tests: [{ fact: 'in-good-standing', compare: 'at-leest', to: { number: 1 } }] } }],
    }
    const found = findings(() =>
      withReply(
        handbook,
        reply(
          {
            'policies/who-may-vote.json': wrong,
            'policies/another.json': { ...policy, id: 'something-else' },
            'policies/stray.json': { ...policy, id: 'stray', examples: [], exampels: [] },
            'policies/twice.json': { ...policy, id: 'twice', examples: [policy.examples[0], policy.examples[1], { ...policy.examples[0], title: 'Somebody else' }] },
            'origins/parent.json': {},
            'answers.json': {},
            '../organization.json': {},
            'policies/__proto__.json': {},
          },
          ['organization.json', 'bylaws/articles/../../x.json']
        )
      )
    )
    expect(found).toEqual(
      expect.arrayContaining([
        expect.stringMatching(/^remove: "organization\.json" is always there/),
        expect.stringMatching(/^remove: there is no "bylaws\/articles\/\.\./),
        expect.stringMatching(/^policies\/who-may-vote\.json: requirements\[0\]\.condition\.tests\[0\]\.compare: /),
        expect.stringMatching(/^policies\/another\.json: its id is "something-else"/),
        expect.stringMatching(/^policies\/stray\.json: exampels: there is no such thing/),
        `policies/twice.json: examples has more than one with the id "${policy.examples[0].id}". Give each an id of its own.`,
        expect.stringMatching(/^put: there is no "origins\/parent\.json"/),
        expect.stringMatching(/^put: there is no "answers\.json"/),
        expect.stringMatching(/^put: there is no "policies\/__proto__\.json"/),
      ])
    )
    expect(tellAgent(found)).toContain(`- ${found[0]}`)
  })

  it('leaves a parent organization’s rules alone', () => {
    const handbook = emptyHandbook('Branch')
    follow(handbook, { name: 'Maple Street Garden', version: 1, handbook: written() })
    const path = 'policies/maple-street-garden-who-may-vote.json'
    const policy = part<PermissionPolicy>(handbook, path)
    // Given back as it is, it is no matter.
    expect(findings(() => withReply(handbook, reply({ [path]: policy })))).toEqual([])
    expect(findings(() => withReply(handbook, reply({ [path]: { ...policy, title: 'Anybody votes' } })))).toEqual([expect.stringContaining("it is Maple Street Garden's")])
    expect(findings(() => withReply(handbook, reply({}, [path])))).toEqual([expect.stringContaining("is Maple Street Garden's")])
    // Its articles stay first, whatever order is given.
    const own = { title: 'Ours', sections: [{ id: 'ours', title: 'Ours', text: 'Ours.' }] }
    const after = withReply(handbook, reply({ 'bylaws/articles/ours.json': own, 'bylaws/order.json': ['ours'] }))
    expect(after.bylaws.articles.at(-1)!.id).toBe('ours')
  })

  it('says what it would put over something that somebody has changed since', () => {
    const seen = written()
    const now = structuredClone(seen)
    now.policies['who-may-vote'].purpose = 'Changed by somebody else.'
    now.policies['who-may-serve'].purpose = 'This too.'
    const policy = { ...part<PermissionPolicy>(seen, 'policies/who-may-vote.json'), purpose: 'Changed by an agent.' }
    const after = withReply(now, reply({ 'policies/who-may-vote.json': policy, 'pnp/changes.json': { approvals: 3 } }))
    expect(overwritten(seen, now, after)).toEqual([{ path: 'policies/who-may-vote.json', title: 'Who may vote' }])
    expect(after.policies['who-may-serve'].purpose).toBe('This too.')
  })
})

describe('what the checks say of it', () => {
  it('is said of the file, with what would put it right', async () => {
    const handbook = written()
    const policy = part<PermissionPolicy>(handbook, 'policies/who-may-vote.json')
    policy.id = 'who-may-speak'
    policy.notes = 'For {minutes}.'
    const fact = policy.facts[0]
    if (fact.type === 'yes-no') fact.policy = 'nobody-wrote-this'
    const after = withReply(handbook, reply({ 'policies/who-may-speak.json': policy }))
    const found = findingsIn((await check(after)).report, after)
    expect(found).toEqual(
      expect.arrayContaining([
        expect.stringMatching(/^policies\/who-may-speak\.json: It is printed nowhere/),
        expect.stringMatching(/^policies\/who-may-speak\.json: its words have \{minutes\}/),
        expect.stringMatching(/answered by the policy "nobody-wrote-this", which does not exist/),
      ])
    )
  })

  it('says which example comes out another way, and what stands in the way', async () => {
    const handbook = written()
    const policy = part<PermissionPolicy>(handbook, 'policies/who-may-vote.json')
    const refused = policy.examples.find(({ expect }) => !expect.allow)!
    policy.examples.push({ ...refused, id: 'mistaken', title: 'Somebody who owes dues', expect: { allow: true } })
    const after = withReply(handbook, reply({ 'policies/who-may-vote.json': policy }))
    expect(findingsIn((await check(after)).report, after)).toEqual([
      expect.stringMatching(/^policies\/who-may-vote\.json: the example "Somebody who owes dues" does not come out as it expects\. It says no.+ What stands in the way: good-standing\./),
    ])
  })

  it('is nothing, of documents that are right', async () => {
    const handbook = written()
    expect(findingsIn((await check(handbook)).report, handbook)).toEqual([])
    // Nothing the questions write is only words either.
    expect(onlyText(handbook)).toEqual([])
  })

  it('wants a policy behind everything that is new in it, and leaves what somebody wrote before alone', () => {
    const handbook = written()
    handbook.bylaws.articles.push({ id: 'votes', title: 'Votes', sections: [{ id: 'by-hand', title: 'By hand', text: 'Somebody wrote this.' }] })
    const votes = part<Handbook['bylaws']['articles'][number]>(handbook, 'bylaws/articles/votes.json')
    votes.sections.push({ id: 'who-votes', title: 'Who votes', text: 'Members vote.' }, { id: 'when', title: 'When', text: 'It is settled here.', policy: 'when-we-vote' })
    const when = { id: 'when-we-vote', title: 'When we vote', topic: 'voting', kind: 'statement', text: 'At a meeting in March.' }
    const after = withReply(handbook, reply({ 'bylaws/articles/votes.json': votes, 'policies/when-we-vote.json': when }))
    expect(onlyTextIn(after, handbook)).toEqual([
      expect.stringMatching(/^bylaws\/articles\/votes\.json: the section "Who votes" is only text/),
      expect.stringMatching(/^policies\/when-we-vote\.json: "When we vote" is a statement with no "terms"/),
    ])
    expect(onlyText(after)).toHaveLength(3)
    const settled = { ...when, text: 'At a meeting in {month}.', terms: [{ id: 'month', label: 'When members vote', type: 'choice', value: 'march', choices: [{ id: 'march', label: 'March' }] }] }
    expect(onlyTextIn(withReply(handbook, reply({ 'policies/when-we-vote.json': settled })), handbook)).toEqual([])
  })
})
