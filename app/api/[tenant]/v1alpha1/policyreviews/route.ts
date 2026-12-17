import { answering, reviewPolicy } from '@fairgarden/procedure/lib/api'

// Ask a policy: the facts go in, and the answer comes back in `status`. Nothing is kept.
export const POST = async (request: Request, { params }: { params: Promise<{ tenant: string }> }) => {
  const { tenant } = await params
  return answering(request, tenant, (site) => reviewPolicy(site, request))
}
