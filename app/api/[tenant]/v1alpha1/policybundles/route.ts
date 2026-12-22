import { serveBundle } from '@fairgarden/procedure/lib/deliveries'

/** Long enough to compile the policy. */
export const maxDuration = 60

// A service that was just told of a version fetching it, as part of the policy
// it was deployed with: see lib/deliveries.ts.
export const POST = async (request: Request, { params }: { params: Promise<{ tenant: string }> }) =>
  serveBundle(request, (await params).tenant)
