import { listAmendments } from '@fairgarden/procedure/lib/amendments'

// The meetings service, for the secretary to choose what the members vote on: see lib/amendments.ts.
export const GET = async (request: Request, { params }: { params: Promise<{ tenant: string }> }) => listAmendments((await params).tenant, request)
