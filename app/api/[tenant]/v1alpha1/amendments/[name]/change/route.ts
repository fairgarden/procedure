import { readAmendmentChange } from '@fairgarden/procedure/lib/amendments'

// All that one draft changes, to be read as a whole: every text it touches, and each rule in words, in examples and in Rego.
export const GET = async (request: Request, { params }: { params: Promise<{ tenant: string; name: string }> }) => {
  const { tenant, name } = await params
  return readAmendmentChange(tenant, request, name)
}
