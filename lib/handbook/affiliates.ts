import { withoutBindings } from './bindings.ts'
import { asServiceUrl, type Affiliate, type Handbook, type Id } from './model.ts'

/**
 * The organizations affiliated with this one, and what makes them so.
 *
 * What one can be is the documents' to say, by the words that make it: a
 * member garden by the bylaws' section on who belongs, a licensee by the
 * agreement each signs. Who is one is adopted beside that, as anything else in
 * the documents is: in the repository or on the dashboard, with whatever
 * approval it takes, and as it was in any version there has been. In the
 * compiled policy both are data, so a rule can turn on them:
 *
 *     "licensee" in data.handbook.mlt.affiliates.serenity.affiliations
 *
 * An affiliate that has a service of its own is told there of what is adopted
 * here, and may read these documents: see `services.ts` and `parents.ts`.
 */

/** Every one of them, by name. */
export const affiliatesIn = ({ affiliates }: Pick<Handbook, 'affiliates'>): Affiliate[] => Object.values(affiliates).sort((one, other) => one.name.localeCompare(other.name, 'en'))

/** What an affiliate is to this organization, by name. */
export const affiliationsOf = ({ affiliations }: Pick<Handbook, 'affiliations'>, affiliate: Pick<Affiliate, 'affiliations'>): string[] =>
  affiliate.affiliations.flatMap((id) => (Object.hasOwn(affiliations, id) ? [affiliations[id].name] : []))

const at = (url: string) => (URL.canParse(url) ? asServiceUrl(url) : url)

/** Where an affiliate has its service, the way every other address is written; undefined where it has none. */
export const addressOf = ({ url }: Pick<Affiliate, 'url'>): string | undefined => (url === undefined ? undefined : at(url))

/** Which of the affiliates has its service there. */
export const affiliateAt = ({ affiliates }: Pick<Handbook, 'affiliates'>, url: string): Affiliate | undefined =>
  Object.values(affiliates).find((affiliate) => affiliate.url !== undefined && at(affiliate.url) === at(url))

/** Whom binding policies are for that concern an affiliate: everybody that is something, and itself. */
export const concerning = <T extends Pick<Handbook, 'policies' | 'procedures' | 'bylaws' | 'pnp'>>(handbook: T, who: string): T => withoutBindings(handbook, ({ binds }) => binds.who.startsWith('affiliation:') || binds.who === who)

/**
 * The documents as the affiliate whose service is there is given them: without
 * who else is affiliated, or the terms another is bound on, which are no
 * business of its, so that another one joining changes nothing for it to look
 * over, and what it is itself does. Nor what this organization keeps for its
 * own work on them: where they disagree, what it put aside of its checklist,
 * what it answered to the templates, and which of it is in its repository. Of
 * the checklist, what it asks of its local groups is for them.
 *
 * `known` is which of them it is now: in documents from before, its service
 * may have been somewhere else, or it had none and signed on paper.
 */
export const asToldTo = (handbook: Handbook, url: string, known?: Id): Handbook => {
  const itself = known !== undefined && Object.hasOwn(handbook.affiliates, known) ? handbook.affiliates[known] : affiliateAt(handbook, url)
  const { checklist, inconsistencies: _inconsistencies, answers: _answers, written: _written, repository: _repository, ...told } = concerning(handbook, itself ? `affiliate:${itself.id}` : '')
  return { ...told, ...(checklist?.local ? { checklist: { local: checklist.local } } : {}), affiliates: itself ? { [itself.id]: itself } : {} }
}
