import { diffText, rowText } from '@fairgarden/design/content/text-diff'
import { describe, expect, it } from 'vitest'
import { wholeTimes, wholeTimesIn } from '@fairgarden/procedure/lib/ui/whole-times'

describe('a time on a page', () => {
  it('stays on one line, and nothing else changes', () => {
    expect(wholeTimes('From 6:30 p.m. to 9 PM, at 5 a table.')).toBe('From 6:30\u00a0p.m. to 9\u00a0PM, at 5 a table.')
    expect(wholeTimes({ before: 'At 6 p.m.', after: 'At 7 a.m.' })).toEqual({ before: 'At 6\u00a0p.m.', after: 'At 7\u00a0a.m.' })
  })

  it('does where only a part of it was changed, and each piece is as long as it was', () => {
    for (const [before, after] of [
      ['They meet at 6:30 p.m. on Tuesday.', 'They meet at 7:00 p.m. on Tuesday.'],
      ['They meet at 6:30 p.m. on Tuesday.', 'They meet at 6:30 a.m. on Tuesday.'],
      ['They meet at 6:30 p.m. on Tuesday.', 'They meet on Tuesday.'],
      ['The members meet at 6 p.m.', 'The members meet at 6 p.m., in the shed.'],
    ]) {
      for (const row of diffText(before, after)) {
        const whole = wholeTimesIn(row)
        for (const version of ['before', 'after'] as const) expect(rowText(whole, version)).toBe(wholeTimes(rowText(row, version)))
        const lengths = (one: typeof row) => (one.type === 'changed' ? one.segments : [one]).map(({ type, text }) => [type, text.length])
        expect(lengths(whole)).toEqual(lengths(row))
      }
    }
    expect(wholeTimesIn({ type: 'inserted', text: 'At 6 p.m.' })).toEqual({ type: 'inserted', text: 'At 6\u00a0p.m.' })
  })
})
