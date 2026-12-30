import { takeApproval } from '@fairgarden/procedure/lib/meeting-decisions'
import { seeingToPulls } from '@fairgarden/procedure/lib/seeing-to-pulls'

// The minutes that have it were approved: from then on they put nothing right.
export const POST = async (request: Request, { params }: { params: Promise<{ tenant: string; uid: string }> }) => {
  const { tenant, uid } = await params
  return seeingToPulls(tenant, request, () => takeApproval(tenant, request, uid))
}
