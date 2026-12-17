import { promptForAskingOfDraft } from '@fairgarden/procedure/lib/prompts'

// A prompt for asking an AI agent about a draft, which changes nothing in it.
export const GET = async (_request: Request, { params }: { params: Promise<{ tenant: string; draft: string }> }) => {
  const { tenant, draft } = await params
  return promptForAskingOfDraft(tenant, draft)
}
