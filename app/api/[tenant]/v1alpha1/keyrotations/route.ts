import { rotateKeys } from '@fairgarden/procedure/lib/key-rotations'

// Whoever runs the deployment asks here for its keys to be replaced: see
// lib/key-rotations.ts. The tenant comes after `/api`, as for every API.
export const POST = async (request: Request, { params }: { params: Promise<{ tenant: string }> }) =>
  rotateKeys(request, (await params).tenant)
