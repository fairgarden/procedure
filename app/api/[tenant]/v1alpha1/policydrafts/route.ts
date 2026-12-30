import { after } from 'next/server'
import { afterwards } from '@fairgarden/procedure/lib/afterwards'
import { failure } from '@fairgarden/procedure/lib/api'
import { draftsFor, takeDraft } from '@fairgarden/procedure/lib/apps'
import { canPropose } from '@fairgarden/procedure/lib/propose'
import { tendPulls } from '@fairgarden/procedure/lib/pulls'
import { resolveSite, type Site } from '@fairgarden/procedure/lib/site'

/** Long enough to compile what the draft makes of the documents. */
export const maxDuration = 60

const at = async (request: Request, { params }: { params: Promise<{ tenant: string }> }, answer: (site: Site, request: Request) => Promise<Response>) => {
  const site = resolveSite((await params).tenant, request.headers)
  return site ? answer(site, request) : failure(404, 'NotFound', 'There is no such site.')
}

// An app of the site's, for somebody who lets it write drafts for them: see lib/apps.ts.
export const GET = (request: Request, context: { params: Promise<{ tenant: string }> }) => at(request, context, draftsFor)
export const POST = (request: Request, context: { params: Promise<{ tenant: string }> }) =>
  at(request, context, async (site) => {
    const since = new Date()
    const answer = await takeDraft(site, request)
    // Whoever has to approve it is sent an email.
    if (answer.ok) afterwards(site)
    // As what is written here does: see `act` in the drafts' actions.
    if (answer.ok && canPropose()) after(() => tendPulls(site, since))
    return answer
  })
