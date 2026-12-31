import { doWhatIsDue } from '@fairgarden/procedure/lib/afterwards'

/** Longer than it goes on for on one site: see lib/emails.ts. */
export const maxDuration = 300

const due = async (request: Request, { params }: { params: Promise<{ tenant: string }> }) => doWhatIsDue(request, (await params).tenant)

// A schedule, or anything else that calls an address every few minutes: see
// lib/afterwards.ts. Vercel's schedules POST, and a plain curl does GET.
export { due as GET, due as POST }
