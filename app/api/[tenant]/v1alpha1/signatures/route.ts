import { after } from 'next/server'
import { affiliateAsking, answering } from '@fairgarden/procedure/lib/api'
import { takeSignature } from '@fairgarden/procedure/lib/countersigning'
import { deliver } from '@fairgarden/procedure/lib/deliveries'
import { tendPulls } from '@fairgarden/procedure/lib/pulls'

/** Long enough to compile what it is a part of, and to have every service told. */
export const maxDuration = 60

// An affiliate's site sending its signature of a policy that binds it: see lib/countersigning.ts.
export const POST = async (request: Request, { params }: { params: Promise<{ tenant: string }> }) =>
  answering(
    request,
    (await params).tenant,
    (site, affiliate) =>
      takeSignature(site, affiliate, request, () =>
        // Side by side: an affiliate that does not answer is no reason for the repository to wait.
        after(() => Promise.all([deliver(site), tendPulls(site)]))
      ),
    affiliateAsking
  )
