import { readDecision } from '@fairgarden/procedure/lib/meeting-decisions'

// One of them, as it stands now.
export const GET = async (request: Request, { params }: { params: Promise<{ tenant: string; uid: string }> }) => {
  const { tenant, uid } = await params
  return readDecision(tenant, request, uid)
}
