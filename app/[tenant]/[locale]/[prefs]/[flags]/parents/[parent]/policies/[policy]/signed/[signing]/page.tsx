import type { Metadata } from 'next'
import { Locale } from '@fairgarden/procedure/app/[tenant]/[locale]/[prefs]/[flags]/_locales'
import { theirSigned } from '@fairgarden/procedure/lib/signed'
import { SignedDocument } from '@fairgarden/procedure/lib/ui/SignedDocument'
import type { PageProps } from '@fairgarden/procedure/lib/viewer'

type Props = PageProps<{ parent: string; policy: string; signing: string }>

export async function generateMetadata(): Promise<Metadata> {
  return { title: await Locale.SigningTitle.text() }
}

/** What both sides sign, or signed one of the times they have, with their signatures, on another organization’s terms. */
export default async function SignedPage({ params, searchParams }: Props) {
  const { tenant, locale, signing } = await params
  return <SignedDocument signed={await theirSigned({ params, searchParams })} which={signing} place={{ tenant, locale }} />
}
