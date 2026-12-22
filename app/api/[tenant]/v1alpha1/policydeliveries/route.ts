import { after } from 'next/server'
import { askedToDeliver } from '@fairgarden/procedure/lib/deliveries'

/** Long enough to compile what came with a deployment, and to hear from every service. */
export const maxDuration = 60

// A service asking to be told what is in force: see lib/deliveries.ts. It is
// told at its own address, which this service knows already, and not here.
export const POST = async (request: Request, { params }: { params: Promise<{ tenant: string }> }) =>
  askedToDeliver(request, (await params).tenant, after)
