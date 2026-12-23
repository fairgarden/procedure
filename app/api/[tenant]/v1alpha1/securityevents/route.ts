import { takeEvent } from '@fairgarden/procedure/lib/security-events'

// The members service, saying that somebody has to sign in again: see lib/security-events.ts.
export const POST = async (request: Request, { params }: { params: Promise<{ tenant: string }> }) => takeEvent(request, (await params).tenant)
