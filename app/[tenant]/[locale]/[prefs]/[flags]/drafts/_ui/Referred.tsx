import { LocaleDrafts } from '@fairgarden/procedure/app/[tenant]/[locale]/[prefs]/[flags]/drafts/[draft]/_locales'
import type { localTo } from '@fairgarden/procedure/lib/handbook/dates'

/** That one committee left it to another, who wrote that down, and whose word it then takes. */
export function Referred({ from, to, name, date, decides }: { from: string; to: string; name: string; date: ReturnType<typeof localTo>; /** Whoever it is left to decides on it as well. */ decides: boolean }) {
  return (
    <>
      <LocaleDrafts.Referred from={from} to={to} name={name} date={date} /> {decides ? <LocaleDrafts.ReferredDecides /> : <LocaleDrafts.ReferredComesBack from={from} />}
    </>
  )
}
