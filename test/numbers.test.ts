import { describe, expect, it } from 'vitest'
import { wholeFor } from '@fairgarden/procedure/lib/handbook/numbers'
import { votesOutsideMeeting } from '@fairgarden/procedure/lib/handbook/placement'
import type { Policy } from '@fairgarden/procedure/lib/handbook/model'

describe('a share, in people', () => {
  const share = (numerator: number, denominator: number, compare: 'at-least' | 'more-than' = 'at-least') => ({ numerator, denominator, compare })
  it('is what a group of 14 would find it to be', () => {
    // 51% of 14 is 8, and a majority of those 8 is 5; a third is 5, and two thirds of those is 4.
    expect(wholeFor(share(51, 100), 14)).toBe(8)
    expect(wholeFor(share(1, 2, 'more-than'), 8)).toBe(5)
    expect(wholeFor(share(1, 3), 14)).toBe(5)
    expect(wholeFor(share(2, 3), 5)).toBe(4)
  })
  it('is exact where it comes out whole', () => {
    expect(wholeFor(share(2, 3), 9)).toBe(6)
    expect(wholeFor(share(1, 2, 'more-than'), 10)).toBe(6)
    expect(wholeFor({ ...share(1, 2), compare: 'at-most' }, 5)).toBe(2)
    expect(wholeFor({ ...share(1, 2), compare: 'less-than' }, 10)).toBe(4)
    expect(wholeFor({ ...share(1, 2), compare: 'equals' }, 5)).toBeUndefined()
  })
})

describe('voting outside of a meeting', () => {
  const says = (text: string): Policy => ({ id: 'urgent', title: 'Urgent spending', topic: 'money', kind: 'statement', text })
  it('is advised against, and agreeing is not', () => {
    expect(votesOutsideMeeting(says('Five members can vote to approve it outside of a meeting.'))).toBe(true)
    expect(votesOutsideMeeting(says('Five members can vote for it by email.'))).toBe(true)
    expect(votesOutsideMeeting(says('Three officers can agree to it between meetings.'))).toBe(false)
    expect(votesOutsideMeeting(says('The members vote on it at the next meeting.'))).toBe(false)
  })
})
