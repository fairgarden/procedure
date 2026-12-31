import { readDecision } from '@fairgarden/procedure/lib/meeting-decisions'
import { seeingToPulls } from '@fairgarden/procedure/lib/seeing-to-pulls'

// One of them, as it stands now. What was still to do for it is done as somebody asks.
export const GET = async (request: Request, { params }: { params: Promise<{ tenant: string; uid: string }> }) => {
  const { tenant, uid } = await params
  return seeingToPulls(tenant, request, () => readDecision(tenant, request, uid))
}
