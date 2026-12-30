import { listSettings } from '@fairgarden/procedure/lib/meeting-decisions'

// The meetings service, for a motion that changes one of them: see lib/meeting-decisions.ts.
export const GET = async (request: Request, { params }: { params: Promise<{ tenant: string }> }) => listSettings((await params).tenant, request)
