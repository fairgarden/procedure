import { takeVote } from '@fairgarden/procedure/lib/amendments'
import { seeingToPulls } from '@fairgarden/procedure/lib/seeing-to-pulls'

// What the members voted at a meeting, told by the service it was held in.
export const POST = async (request: Request, { params }: { params: Promise<{ tenant: string; name: string }> }) => {
  const { tenant, name } = await params
  return seeingToPulls(tenant, request, () => takeVote(tenant, request, name))
}
