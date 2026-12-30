import { takeDecision } from '@fairgarden/procedure/lib/meeting-decisions'
import { seeingToPulls } from '@fairgarden/procedure/lib/seeing-to-pulls'

// What a meeting decided, told by the service it was held in; or, before it is, what that would change.
export const POST = async (request: Request, { params }: { params: Promise<{ tenant: string }> }) => {
  const { tenant } = await params
  return seeingToPulls(tenant, request, () => takeDecision(tenant, request))
}
