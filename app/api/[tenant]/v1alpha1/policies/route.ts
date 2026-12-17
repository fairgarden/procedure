import { answering, listPolicies } from '@fairgarden/procedure/lib/api'

// Every policy in force: what it says, and the Rego it is.
export const GET = async (request: Request, { params }: { params: Promise<{ tenant: string }> }) => {
  const { tenant } = await params
  return answering(request, tenant, (site) => listPolicies(site))
}
