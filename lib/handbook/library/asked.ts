import { usualAnswers } from '../questions.ts'
import type { Starter } from '../starters.ts'

/** A starter written from its questions: what it has is what they write as usually answered. */
export const asked = (starter: Required<Pick<Starter, 'questions' | 'fill'>> & Omit<Starter, 'procedures' | 'policies' | 'bylaws'>): Starter => ({
  ...starter,
  ...starter.fill(usualAnswers(starter.questions), { policies: {} }),
})
