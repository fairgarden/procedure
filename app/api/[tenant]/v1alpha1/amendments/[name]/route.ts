import { readAmendment } from '@fairgarden/procedure/lib/amendments'

// One draft, in words, for the screen of the meeting that votes on it.
export const GET = async (request: Request, { params }: { params: Promise<{ tenant: string; name: string }> }) => {
  const { tenant, name } = await params
  return readAmendment(tenant, request, name)
}
