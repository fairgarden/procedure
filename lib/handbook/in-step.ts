import { inTheirWords } from './bodies.ts'
import { canonical } from './files.ts'
import { changingTheBylaws } from './library/bylaws.ts'
import type { BylawsChanges, Handbook } from './model.ts'

/**
 * How the bylaws change is said in one of them too, as a rule to be asked.
 * Where that is as it was written from what they said before, it is written
 * again from what they say now.
 */
export const keepInStep = (handbook: Handbook, was: BylawsChanges): void => {
  const { changing_the_bylaws: said } = handbook.policies
  const { changes } = handbook.bylaws
  if (!said || canonical(was) === canonical(changes) || canonical(said) !== canonical(inTheirWords(handbook, changingTheBylaws(was)))) return
  handbook.policies.changing_the_bylaws = inTheirWords(handbook, changingTheBylaws(changes))
}
