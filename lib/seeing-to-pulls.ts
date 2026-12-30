import { after } from 'next/server'
import { afterwards } from './afterwards.ts'
import { canPropose } from './propose.ts'
import { tendPulls } from './pulls.ts'
import { resolveSite } from './site.ts'

/**
 * Answer the meetings service, and see to what is proposed to the repository
 * then, as every page does that is drawn: a draft that a decision began, or
 * brought up to date, is there without anybody opening this site. So does
 * whoever has something to do for it now have their email. Nobody waits for
 * either.
 */
export const seeingToPulls = async (segment: unknown, request: Request, answer: () => Promise<Response>): Promise<Response> => {
  const answered = await answer()
  const site = answered.ok ? resolveSite(segment, request.headers) : undefined
  if (!site) return answered
  afterwards(site)
  if (canPropose()) after(() => tendPulls(site))
  return answered
}
