import { promptForDrafting } from '@fairgarden/procedure/lib/prompts'

// A prompt for finding where a draft's documents disagree with themselves, with an AI agent.
export const GET = async (_request: Request, { params }: { params: Promise<{ tenant: string; draft: string }> }) => {
  const { tenant, draft } = await params
  return promptForDrafting(tenant, draft, { purpose: 'review' })
}
