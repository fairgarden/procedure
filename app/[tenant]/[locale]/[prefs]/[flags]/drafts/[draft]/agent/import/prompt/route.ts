import { promptForDrafting } from '@fairgarden/procedure/lib/prompts'

// A prompt for bringing what a group has on paper into a draft, with an AI agent.
export const GET = async (_request: Request, { params }: { params: Promise<{ tenant: string; draft: string }> }) => {
  const { tenant, draft } = await params
  return promptForDrafting(tenant, draft, { purpose: 'import' })
}
