import { readDecisionChange } from '@fairgarden/procedure/lib/meeting-decisions'

// What a decision changed, or would, to be read as a whole: every text it touches, and each rule in words, in examples and in Rego.
export const GET = async (request: Request, { params }: { params: Promise<{ tenant: string; uid: string }> }) => {
  const { tenant, uid } = await params
  return readDecisionChange(tenant, request, uid)
}
