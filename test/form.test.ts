import { execFileSync } from 'node:child_process'
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { compileHandbook } from '../lib/handbook/compile.ts'
import { policyText } from '../lib/handbook/english.ts'
import { openBundle } from '../lib/handbook/evaluate.ts'
import { formFrom, givenFrom, isForm, isHeading, partsOfForm, unplacedIn, withForm, type FormPolicy, type GivenPart } from '../lib/handbook/form.ts'
import { opaPath } from '../lib/handbook/opa.ts'
import { policyToRego, regoOptions } from '../lib/handbook/rego.ts'
import { addChapter } from '../lib/forms/outline.ts'
import { emptyHandbook, Policy, type StatementAnswer, type StatementPolicy } from '../lib/handbook/model.ts'

/** A form somebody fills in, as a policy: an application to join. */

const PARTS: GivenPart[] = [
  { words: 'Anyone can ask to join. Somebody writes back within a week' },
  { heading: 'Reaching you.' },
  { question: { asks: 'Phone number', answer: 'phone', required: false, help: 'Only the committee sees it.' } },
  { words: 'Living near the garden is not a requirement of membership.' },
  { heading: 'Placing you' },
  { question: { id: 'gardened-before', asks: 'Have you been involved in a garden before?', answer: 'yes-no', required: true, help: 'It is alright to say no.' } },
  { question: { asks: 'Which garden?', answer: 'line', required: true, when: { question: 'gardened-before', is: ['yes'] } } },
  { question: { asks: 'What does “community” mean to you?', answer: 'paragraph', required: true } },
  { question: { id: 'interest', asks: 'What interests you most?', answer: 'one', required: true, options: [{ label: 'Gardening' }, { label: 'Events' }] } },
  { question: { id: 'skills', asks: 'What else could you help with?', answer: 'several', required: false, options: [{ label: 'Office work' }, { label: 'Writing grants, or letters' }] } },
  { question: { id: 'meetings', asks: 'I understand that members come to the monthly meeting', answer: 'agree', required: true } },
]
const form = (parts: readonly GivenPart[] = PARTS): FormPolicy =>
  Policy.parse({ id: 'the-application', title: 'The application', topic: 'membership', kind: 'statement', ...formFrom(parts) }) as FormPolicy
const USD = { currency: 'USD' }

let folder: string
beforeAll(() => {
  folder = mkdtempSync(path.join(tmpdir(), 'form-'))
})
afterAll(() => rmSync(folder, { recursive: true, force: true }))

describe('a form', () => {
  it('is words with a question wherever its name is, and comes apart as it was put together', () => {
    const policy = form()
    expect(isForm(policy)).toBe(true)
    expect(policy.text).toBe(
      'Anyone can ask to join. Somebody writes back within a week.\n\nReaching you\n- {phone-number}\n\nLiving near the garden is not a requirement of membership.\n\nPlacing you\n- {gardened-before}\n- {which-garden}\n- {what-does-community-mean-to-you}\n- {interest}\n- {skills}\n- {meetings}'
    )
    expect(partsOfForm(policy, USD)).toEqual([
      { words: 'Anyone can ask to join. Somebody writes back within a week.' },
      { heading: 'Reaching you' },
      { question: 'phone-number' },
      { words: 'Living near the garden is not a requirement of membership.' },
      { heading: 'Placing you' },
      ...['gardened-before', 'which-garden', 'what-does-community-mean-to-you', 'interest', 'skills', 'meetings'].map((question) => ({ question })),
    ])
    expect(unplacedIn(policy)).toEqual([])
    expect(unplacedIn({ ...policy, text: 'Nothing is asked.' })).toHaveLength(7)
  })

  it('reads as somebody would say it, with what there is to answer', () => {
    const said = policyText(form(), USD)
    for (const line of [
      '- Phone number (can be left empty). Only the committee sees it.',
      '- Have you been involved in a garden before? (yes or no) It is alright to say no.',
      '- Which garden? (asked only after “yes” to “Have you been involved in a garden before?”)',
      '- What interests you most? (Gardening or Events)',
      '- What else could you help with? (any of Office work; Writing grants, or letters; can be left empty)',
      '- I understand that members come to the monthly meeting (has to be agreed to)',
    ]) expect(said).toContain(line)
  })

  it('keeps the names its questions had, and drops what nobody can answer', () => {
    const { terms } = formFrom([
      { question: { asks: 'Which garden?', answer: 'line', required: true, when: { question: 'gardened-before', is: ['yes'] } } },
      { question: { id: 'gardened-before', asks: 'Have you gardened?', answer: 'yes-no', required: true } },
      { question: { id: 'gardened-before', asks: 'Would you like to?', answer: 'line', required: true, options: [{ label: 'Yes' }] } },
      { question: { asks: '  ', answer: 'line', required: true } },
      { heading: '…' },
      { words: '{gardened-before}' },
    ])
    // Asked after one that comes later, it would never be asked.
    expect(terms).toEqual([
      { id: 'which-garden', label: 'Which garden?', type: 'question', value: 'line' },
      { id: 'gardened-before', label: 'Have you gardened?', type: 'question', value: 'yes-no' },
      { id: 'would-you-like-to', label: 'Would you like to?', type: 'question', value: 'line' },
    ])
  })

  it('tells a heading from words by how they end', () => {
    expect(['Placing you', 'Understanding stewardship'].every(isHeading)).toBe(true)
    expect(formFrom([{ words: 'Our rules:\n\n- No fires\n- No dogs' }]).text).toBe('Our rules:\n- No fires\n- No dogs')
    expect(['It is alright to say no.', 'Two\nlines', '- An item', 'Why?'].some(isHeading)).toBe(false)
  })

  it('says, compiled, what still needs an answer', async () => {
    const handbook = emptyHandbook()
    handbook.organization.name = 'Maple Street Garden'
    handbook.policies['the-application'] = form()
    addChapter(handbook, 'Joining').policies.push('the-application')
    const { archive } = await compileHandbook(handbook)
    const evaluator = await openBundle(archive!)
    const said = evaluator.evaluate('the-application', {}) as StatementAnswer
    expect(said.form).toEqual(partsOfForm(form(), USD))
    expect(said.unanswered).toEqual(['gardened-before', 'interest', 'meetings', 'what-does-community-mean-to-you'])
    expect(said.terms.interest).toEqual({ asks: 'What interests you most?', answer: 'one', required: true, options: [{ id: 'gardening', label: 'Gardening' }, { id: 'events', label: 'Events' }] })
  })
  it('goes by the answers it is given: none for what was not asked, and none that is not one', async () => {
    const handbook = emptyHandbook()
    handbook.policies['the-application'] = form()
    const at = path.join(folder, 'form.rego')
    writeFileSync(at, policyToRego(form(), regoOptions(handbook)))
    const opa = await opaPath()
    const unanswered = (facts: Record<string, unknown>): string[] => {
      const input = path.join(folder, 'input.json')
      writeFileSync(input, JSON.stringify({ facts }))
      const query = `data.${/^package (\S+)/m.exec(policyToRego(form(), regoOptions(handbook)))![1]}.decision.unanswered`
      return JSON.parse(execFileSync(opa, ['eval', '--format', 'raw', '-d', at, '-i', input, query], { encoding: 'utf8' })) as string[]
    }
    const all = { 'gardened-before': 'no', 'what-does-community-mean-to-you': 'Neighbors', interest: 'events', meetings: 'yes' }
    expect(unanswered(all)).toEqual([])
    expect(unanswered({ ...all, 'gardened-before': 'yes' })).toEqual(['which-garden'])
    expect(unanswered({ ...all, 'gardened-before': 'yes', 'which-garden': 'Elm Court' })).toEqual([])
    // Not agreed to, not one there is to pick, and nothing at all.
    expect(unanswered({ ...all, meetings: 'no', interest: 'sleeping', 'what-does-community-mean-to-you': '' })).toEqual(['interest', 'meetings', 'what-does-community-mean-to-you'])
  })
})

describe('a form that somebody changes where it is shown', () => {
  const policy: StatementPolicy = {
    id: 'membership-application',
    title: 'The membership application',
    topic: 'membership',
    kind: 'statement',
    text: 'Joining\n\nIt costs {fee} a year.\n- {why}',
    terms: [
      { id: 'fee', label: 'The yearly fee', type: 'money', value: 20 },
      { id: 'why', label: 'Why do you want to join?', type: 'question', value: 'paragraph' },
    ],
  }
  const given = () => givenFrom(policy as FormPolicy, { currency: 'USD' })

  it('is the same one where nothing was changed, whatever its words say of what it settles', () => {
    expect(given()).toEqual([{ heading: 'Joining' }, { words: 'It costs $20 a year.' }, { question: { id: 'why', asks: 'Why do you want to join?', answer: 'paragraph', required: true } }])
    expect(withForm(policy, given(), { currency: 'USD' })).toEqual(policy)
  })

  it('keeps what it settles for as long as its words say it', () => {
    const [, ...rest] = given()
    expect(withForm(policy, rest, { currency: 'USD' })).toMatchObject({ text: 'It costs {fee} a year.\n- {why}', terms: policy.terms })
    expect(withForm(policy, [{ words: 'It costs nothing' }, rest[1]], { currency: 'USD' })).toMatchObject({ text: 'It costs nothing.\n- {why}', terms: [policy.terms![1]] })
  })
})
