import { openApiFor } from '@fairgarden/procedure/lib/openapi'
import { resolveSite } from '@fairgarden/procedure/lib/site'

// The OpenAPI 3.1 document for this service's API on a site: see lib/openapi.ts.
export const GET = async (request: Request, { params }: { params: Promise<{ tenant: string }> }) => {
  const site = resolveSite((await params).tenant, request.headers)
  if (!site) return Response.json({ kind: 'Status', code: 404, reason: 'NotFound' }, { status: 404 })
  return Response.json(openApiFor(site))
}
