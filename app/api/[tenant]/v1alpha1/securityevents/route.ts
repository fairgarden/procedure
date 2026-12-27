import { takeEvent } from '@fairgarden/procedure/lib/security-events'

// The id service or the members service, saying what has changed of somebody: see lib/security-events.ts.
export const POST = async (request: Request, { params }: { params: Promise<{ tenant: string }> }) => takeEvent(request, (await params).tenant)
