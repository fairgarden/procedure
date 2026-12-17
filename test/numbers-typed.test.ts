import { describe, expect, it } from 'vitest'
import { readNumber } from '@fairgarden/procedure/lib/forms/fields'
import { setTerms, unreadIn } from '@fairgarden/procedure/lib/handbook/adjust'
import { formFor } from '@fairgarden/procedure/lib/handbook/checklist'
import { readAnswers, unreadable, type Question } from '@fairgarden/procedure/lib/handbook/questions'
import { STARTERS } from '@fairgarden/procedure/lib/handbook/starters'
import { all, amount, atMost, yes, no } from '@fairgarden/procedure/lib/handbook/library/helpers'
import { sum } from '@fairgarden/procedure/lib/handbook/library/terms'
import type { PermissionPolicy } from '@fairgarden/procedure/lib/handbook/model'

/** Whatever somebody types where a number goes is used as they meant it, or refused: never made into another number without a word. */

describe('a number as somebody types one', () => {
  it.each([
    ['500', 500],
    ['1,500', 1500],
    ['1,500,000', 1_500_000],
    ['250.50', 250.5],
    ['$500', 500],
    ['$1,250.75', 1250.75],
    ['500 USD', 500],
    ['12 days', 12],
    ['  7 ', 7],
    ['10%', 10],
  ])('reads %j as %d', (typed, read) => {
    expect(readNumber(typed)).toBe(read)
  })

  it.each(['', 'five', '1,5', '1,50,0', '12.5.1', '$', '--3'])('reads %j as no number at all', (typed) => {
    expect(readNumber(typed)).toBeUndefined()
  })

  it('reads nothing past a length no number has, at once however long it is', () => {
    expect(readNumber(`${' '.repeat(60)}1500`)).toBe(1500)
    const long = `5${'a'.repeat(1_000_000)}5`
    const start = performance.now()
    expect(readNumber(long)).toBeUndefined()
    expect(performance.now() - start).toBeLessThan(50)
  })

  it('takes no part of one where it wants whole ones', () => {
    expect(readNumber('7.5', { whole: true })).toBeUndefined()
    expect(readNumber('1,000', { whole: true })).toBe(1000)
  })
})

describe('the answer to a question that asks for a number', () => {
  const spending = formFor(STARTERS.find(({ id }) => id === 'spending_money')!)!
  const questions = spending.questions
  const small = questions.find(({ id }) => id === 'small') as Extract<Question, { kind: 'number' }>
  const answering = (typed: string | undefined) => (id: string) => (id === 'small' ? typed : undefined)

  it.each([
    ['1,500', 1500],
    ['$250.50', 250.5],
    ['500 USD', 500],
  ])('is %j as typed, for an amount', (typed, read) => {
    expect(unreadable(questions, answering(typed))).toEqual([])
    expect(readAnswers(questions, answering(typed)).number('small')).toBe(read)
  })

  it.each(['five hundred', '1,5', '', `${small.max + 1}`, '-5'])('is refused when it is %j, rather than the usual answer or the most it takes', (typed) => {
    expect(unreadable(questions, answering(typed)).map(({ id }) => id)).toEqual(['small'])
  })

  it('is refused with a part of one where it takes whole ones', () => {
    const days: Question = { id: 'days', kind: 'number', label: 'How many days?', unit: 'days', min: 0, max: 60, value: 7 }
    expect(unreadable([days], () => '7.5').map(({ id }) => id)).toEqual(['days'])
    expect(unreadable([days], () => '14')).toEqual([])
  })

  it('is the usual one where nothing was sent, as for a question that hangs on another', () => {
    expect(unreadable(questions, answering(undefined))).toEqual([])
    expect(readAnswers(questions, answering(undefined)).number('small')).toBe(small.value)
  })
})

describe('the numbers in a rule, changed in their boxes', () => {
  const policy: PermissionPolicy = {
    id: 'buying',
    title: 'Buying',
    topic: 'money',
    kind: 'permission',
    subject: 'The treasurer',
    action: 'buy something alone',
    notes: 'Up to {petty} in cash.',
    terms: [sum('petty', 'Cash kept on hand', 50)],
    facts: [amount('cost', 'the cost')],
    requirements: [{ id: 'small', condition: all(atMost('cost', 250)) }],
    examples: [yes('cheap', 'Cheap', { cost: 10 }), no('dear', 'Dear', 'small', { cost: 900 })],
  }

  it('reads them as somebody types them', () => {
    expect(unreadIn(policy, new Map([['0.condition.0', '$1,500']]), new Map([['petty', '75.50']]))).toEqual([])
    expect(setTerms(policy, new Map([['petty', '$75.50']])).terms?.[0]).toMatchObject({ value: 75.5 })
  })

  it('names each box with something in it that is no number', () => {
    expect(unreadIn(policy, new Map([['0.condition.0', 'lots']]), new Map([['petty', '']]))).toEqual(['The cost is at most', 'Cash kept on hand'])
    expect(unreadIn(policy, new Map([['0.condition.0', '-1']]), new Map())).toEqual(['The cost is at most'])
  })
})
