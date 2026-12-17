import { answering, getBundle } from '@fairgarden/procedure/lib/api'

// The compiled policy itself, as an OPA bundle.
export const GET = async (request: Request, { params }: { params: Promise<{ tenant: string; name: string }> }) => {
  const { tenant, name } = await params
  return answering(request, tenant, (site) => getBundle(site, name))
}
