import { Id } from '@fairgarden/procedure/lib/handbook/model'
import { promptForAsking } from '@fairgarden/procedure/lib/prompts'

// A prompt for asking an AI agent about what is in force. `?policy=` starts from one.
export const GET = async (request: Request, { params }: { params: Promise<{ tenant: string }> }) => {
  const about = Id.safeParse(new URL(request.url).searchParams.get('policy'))
  return promptForAsking((await params).tenant, about.data)
}
