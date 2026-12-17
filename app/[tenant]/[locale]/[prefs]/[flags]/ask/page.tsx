import type { Metadata } from 'next'
import { Locale } from '@fairgarden/procedure/app/[tenant]/[locale]/[prefs]/[flags]/_locales'
import { inForce } from '@fairgarden/procedure/lib/drafts'
import { homesOf } from '@fairgarden/procedure/lib/handbook/placement'
import { href } from '@fairgarden/procedure/lib/href'
import { Link } from '@fairgarden/procedure/lib/link'
import { Reference } from '@fairgarden/procedure/lib/ui/Documents'
import { Note, Page, Section } from '@fairgarden/procedure/lib/ui/Page'
import { PromptButtons } from '@fairgarden/procedure/lib/ui/PromptButtons'
import { readerOf, type PageProps } from '@fairgarden/procedure/lib/viewer'

export async function generateMetadata(): Promise<Metadata> {
  return { title: await Locale.AskAgent.text() }
}

/** Understanding what is in force, with whatever AI agent somebody uses: they take it there, and nothing here talks to one. */
export default async function AskPage({ params, searchParams }: PageProps & { searchParams: Promise<{ policy?: string }> }) {
  const { policy: about } = await searchParams
  const { site, place } = await readerOf(params, about ? `/ask?policy=${encodeURIComponent(about)}` : '/ask')
  const { adoption, handbook } = await inForce(site.tenant)
  const policy = about && Object.hasOwn(handbook.policies, about) ? handbook.policies[about] : undefined
  if (!adoption) {
    return (
      <Page title={<Locale.AskAgent />}>
        <Note>
          <Locale.NotInForceYet />
        </Note>
      </Page>
    )
  }
  return (
    <Page
      eyebrow={
        policy ? (
          <Link href={`/policies/${policy.id}`}>
            <Reference home={homesOf(handbook).get(policy.id)} />
          </Link>
        ) : undefined
      }
      title={policy ? <Locale.AskAgentAbout title={policy.title} /> : <Locale.AskAgent />}
      lede={<Locale.AskAgentLede />}
    >
      <PromptButtons from={href(`/ask/prompt${policy ? `?policy=${policy.id}` : ''}`, place)} copied={<Locale.PromptCopiedAsk />} />
      <p>
        <Locale.AskAgentWrong />
      </p>
      {policy ? null : (
        <Section title={<Locale.AskAgentCould />}>
          <ul>
            <li>
              <Locale.AskAgentExampleMember />
            </li>
            <li>
              <Locale.AskAgentExampleSpend />
            </li>
            <li>
              <Locale.AskAgentExampleComplaint />
            </li>
          </ul>
        </Section>
      )}
    </Page>
  )
}
