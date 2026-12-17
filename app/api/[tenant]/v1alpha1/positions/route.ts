import { answering, listPositions } from '@fairgarden/procedure/lib/api'

// Every position there is to hold: its title, what it does and what it sits on. Never who holds it.
export const GET = async (request: Request, { params }: { params: Promise<{ tenant: string }> }) => {
  const { tenant } = await params
  return answering(request, tenant, (site) => listPositions(site))
}
