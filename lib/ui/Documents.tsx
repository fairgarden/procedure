import { boardName, hasBoard } from '@fairgarden/procedure/lib/handbook/bodies'
import { votersOf } from '@fairgarden/procedure/lib/handbook/calling'
import { boardAdopts } from '@fairgarden/procedure/lib/handbook/changes'
import { capitalize, scheduleInEnglish, shareName } from '@fairgarden/procedure/lib/handbook/english'
import type { ReactNode } from 'react'
import type from '@fairgarden/design/utils/type.module.css'
import { Locale } from '@fairgarden/procedure/app/[tenant]/[locale]/[prefs]/[flags]/_locales'
import type { BylawsChanges, Chapter, Handbook, Id, Part, Policy } from '@fairgarden/procedure/lib/handbook/model'
import { anchor } from '@fairgarden/procedure/lib/handbook/contents'
import { homesOf, type Home } from '@fairgarden/procedure/lib/handbook/placement'
import { hasOwnAdditions, inRepository } from '@fairgarden/procedure/lib/handbook/repository'
import { scheduleOf } from '@fairgarden/procedure/lib/handbook/routines'
import { Link } from '@fairgarden/procedure/lib/link'
import { Affiliates, hasAffiliates } from './Affiliates'
import { Citation } from './Citation'
import { Handles } from './Handles'
import { CommitteeKind } from './CommitteeKind'
import { RepositoryBadge } from './InRepository'
import { PolicyText, Prose } from './PolicyText'
import { Positions } from './Positions'
import { ProcedureReference, Reference } from './Reference'
import { wholeTimes } from './whole-times'
import { Words } from './Words'
import styles from './documents.module.css'

/**
 * The two documents, set out as documents: to read here, and to print. They
 * are made from what is in force, or from a draft, whole, each time.
 */

export interface DocumentProps {
  handbook: Handbook
  /** Where a policy or procedure can be opened; none on paper. */
  hrefOf?: (kind: 'policies' | 'procedures', id: Id) => string
  /** Where a chapter can be printed by itself. */
  printOf?: (chapter: Id) => string
  /** Whose the documents are, where they are another organization's: a card about one of its rules says so. */
  theirs?: string
}

function Titled({ href, children }: { href: string | undefined; children: ReactNode }) {
  return href ? (
    <Link href={href} className={styles.titleLink}>
      {children}
    </Link>
  ) : (
    children
  )
}

export { ProcedureReference, Reference }

/** A rule named in a step: its number and its title, and more of it to a mouse that rests there. */
function CitedRule({ handbook, id, homes, hrefOf, theirs }: DocumentProps & { id: Id; homes: Map<Id, Home> }) {
  const words = (
    <>
      <Reference home={homes.get(id)} /> · {handbook.policies[id].title}
    </>
  )
  return hrefOf ? (
    <Citation handbook={handbook} kind="policies" id={id} href={hrefOf('policies', id)} theirs={theirs}>
      {words}
    </Citation>
  ) : (
    words
  )
}

/** That an article or a chapter is the repository's, among ones that were adopted here: where all of them are, or none, there is nothing to tell apart. */
function Kept({ handbook, kind, id }: { handbook: Handbook; kind: 'articles' | 'chapters'; id: Id }) {
  if (!inRepository(handbook, { kind, id }) || !hasOwnAdditions(handbook)) return null
  return (
    <p className={styles.owner}>
      <RepositoryBadge handbook={handbook} />
    </p>
  )
}

/** Whose an article or a chapter was, or still is. */
function From({ handbook, id }: { handbook: Handbook; id: Id | undefined }) {
  const origin = id && Object.hasOwn(handbook.origins, id) ? handbook.origins[id] : undefined
  if (!origin) return null
  return (
    <p className={`${type.typeSmall} ${styles.owner}`}>
      {origin.kind === 'parent' ? <Locale.FromParent name={origin.name} /> : <Locale.FromPrevious name={origin.name} />}
    </p>
  )
}

/** What it takes to change the bylaws, as they say it. */
export function ChangesInWords({ changes }: { changes: BylawsChanges }) {
  const { votes, quorum, noticeDays } = changes
  const majority = !votes.atLeast && votes.numerator * 2 === votes.denominator
  const present = votes.of === 'present'
  return (
    <>
      <Locale.BylawsChangeNotice days={noticeDays} />{' '}
      {present ? (
        votes.atLeast ? (
          <Locale.BylawsChangePresentAtLeast share={shareName(votes.numerator, votes.denominator)} />
        ) : (
          <Locale.BylawsChangePresentMoreThan share={shareName(votes.numerator, votes.denominator)} />
        )
      ) : majority ? (
        <Locale.BylawsChangeMajority />
      ) : votes.atLeast ? (
        <Locale.BylawsChangeAtLeast share={shareName(votes.numerator, votes.denominator)} />
      ) : (
        <Locale.BylawsChangeMoreThan share={shareName(votes.numerator, votes.denominator)} />
      )}{' '}
      {quorum ? (
        <>
          <Locale.BylawsChangeQuorum share={shareName(quorum.numerator, quorum.denominator)} />{' '}
        </>
      ) : null}
      {changes.withoutNotice && noticeDays > 0 ? (
        <>
          <Locale.BylawsChangeUnannounced share={shareName(changes.withoutNotice.numerator, changes.withoutNotice.denominator)} />{' '}
        </>
      ) : null}
      {changes.consent ? (
        <>
          <Locale.BylawsChangeConsent by={capitalize(changes.consent)} />{' '}
        </>
      ) : null}
      {changes.atMeeting ? <>{changes.atMeeting === 'within' ? <Locale.BylawsChangeWithin /> : <Locale.BylawsChangeAsSent />} </> : null}
    </>
  )
}

export function BylawsDocument({ handbook, hrefOf, theirs }: DocumentProps) {
  const { articles, changes } = handbook.bylaws
  const { currency } = handbook.organization
  return (
    <div className={styles.document}>
      {articles.map((article, a) => (
        <section key={article.id} id={anchor('article', article.id)} className={styles.part}>
          <h2 className={type.typeH2}>
            <span className={styles.number}>
              <Locale.ArticleNumber number={a + 1} />
            </span>{' '}
            {article.title}
          </h2>
          <From handbook={handbook} id={article.from} />
          {hrefOf ? <Kept handbook={handbook} kind="articles" id={article.id} /> : null}
          {article.sections.map((section, s) => {
            const policy = section.policy ? handbook.policies[section.policy] : undefined
            return (
              <section key={section.id} id={anchor(`article-${article.id}`, section.id)} className={styles.item}>
                <h3 className={type.typeSubhead}>
                  <span className={styles.number}>
                    <Locale.SectionNumber article={a + 1} number={s + 1} />
                  </span>{' '}
                  <Titled href={policy && hrefOf?.('policies', policy.id)}>{section.title || policy?.title}</Titled>
                </h3>
                <Words passages={section.passages} handbook={handbook} hrefOf={hrefOf} theirs={theirs} anchor={anchor(`article-${article.id}`, section.id)}>
                  {section.text}
                </Words>
                {/* Its own words are what is binding, where it has them: its policy is how a program reads them, a link away. */}
                {policy && section.text === undefined ? <PolicyText policy={policy} currency={currency} /> : null}
              </section>
            )
          })}
        </section>
      ))}
      {/* Not before there are any: it would read as if the group had decided it. */}
      {articles.length > 0 ? (
        <section id="bylaws-change" className={styles.part}>
          <h2 className={type.typeH2}>
            <span className={styles.number}>
              <Locale.ArticleNumber number={articles.length + 1} />
            </span>{' '}
            <Locale.HowBylawsChange />
          </h2>
          <p className={styles.prose}>
            <ChangesInWords changes={changes} />
            <Locale.BylawsChangeAbstain />
          </p>
        </section>
      ) : null}
    </div>
  )
}

/** A procedure, as its steps: who does what, and what each turns on. */
export function ProcedureSteps({ handbook, id, homes, hrefOf, theirs }: DocumentProps & { id: Id; homes: Map<Id, Home> }) {
  const procedure = handbook.procedures[id]
  const numbers = new Map(procedure.steps.map((step, index) => [step.id, index + 1]))
  // How often is the policy's to say, and not the procedure's: said here from there, for whoever is to do it.
  const due = scheduleOf(handbook, procedure)
  return (
    <>
      <Prose>{procedure.purpose}</Prose>
      {due ? (
        <p className={styles.prose}>
          <strong>
            <Locale.DoneEvery />
          </strong>{' '}
          {scheduleInEnglish(due.term.value)}
          {' · '}
          <CitedRule handbook={handbook} id={due.policy} homes={homes} hrefOf={hrefOf} theirs={theirs} />
        </p>
      ) : null}
      {procedure.trigger ? (
        <p className={styles.prose}>
          <strong>
            <Locale.StartsWhen />
          </strong>{' '}
          {procedure.trigger}
        </p>
      ) : null}
      <ol className={styles.steps}>
        {procedure.steps.map((step) => (
          <li key={step.id}>
            <p className={styles.prose}>
              <strong>{step.actor}</strong> {wholeTimes(step.action)}
            </p>
            <Prose>{step.details}</Prose>
            {step.policies.map(({ policy: policyId, otherwise, goTo }) => {
              const policy = handbook.policies[policyId] as Policy | undefined
              if (!policy) return null
              const number = goTo && goTo !== 'end' ? numbers.get(goTo) : undefined
              return (
                <div key={policyId} className={styles.turns}>
                  <p className={styles.prose}>
                    <CitedRule handbook={handbook} id={policyId} homes={homes} hrefOf={hrefOf} theirs={theirs} />
                  </p>
                  {otherwise || goTo ? (
                    <p className={styles.prose}>
                      <em>
                        <Locale.IfNot />
                      </em>{' '}
                      {otherwise} {number ? <Locale.GoToStep number={number} /> : goTo === 'end' ? <Locale.StopsHere /> : null}
                    </p>
                  ) : null}
                </div>
              )
            })}
          </li>
        ))}
      </ol>
      {procedure.outcome ? (
        <p className={styles.prose}>
          <strong>
            <Locale.EndsWhen />
          </strong>{' '}
          {procedure.outcome}
        </p>
      ) : null}
    </>
  )
}

/** A chapter: whose it is, and everything in it. `alone`, it is the whole of what is printed, under a title that is the page's. */
export function ChapterDocument({ handbook, hrefOf, printOf, theirs, chapter, number, homes, alone = false }: DocumentProps & { chapter: Chapter; number: number; homes: Map<Id, Home>; alone?: boolean }) {
  const { currency } = handbook.organization
  const Heading = alone ? 'h2' : 'h3'
  const looksAfter = (chapter.owner && handbook.committees[chapter.owner]?.name) || (hasBoard(handbook.organization) ? boardName(handbook.organization) : handbook.organization.executive)
  const adoptedByBoard = chapter.adoptedBy === 'board' && hasBoard(handbook.organization)
  return (
    <section id={anchor('chapter', chapter.id)} className={styles.part}>
      {alone ? null : (
        <h2 className={type.typeH2}>
          <span className={styles.number}>
            <Locale.ChapterNumber number={number} />
          </span>{' '}
          {chapter.title}
        </h2>
      )}
      <From handbook={handbook} id={chapter.from} />
      {hrefOf ? <Kept handbook={handbook} kind="chapters" id={chapter.id} /> : null}
      {/* A parent's chapter is looked after there. */}
      <p hidden={Boolean(chapter.from) && handbook.origins[chapter.from!]?.kind === 'parent'} className={`${type.typeSmall} ${styles.owner}`}>
        {chapter.program ? <Locale.IsProgram /> : null}{' '}
        {chapter.adoptedBy === 'membership' ? <Locale.AdoptedByVoters voters={votersOf(handbook.organization).many} /> : adoptedByBoard ? <Locale.AdoptedByBoard board={boardName(handbook.organization)} /> : null}{' '}
        {(chapter.adoptedBy === 'membership' || adoptedByBoard) && !chapter.owner ? null : looksAfter ? <Locale.LookedAfterBy committee={looksAfter} /> : <Locale.NobodyLooksAfter />}
      </p>
      {printOf ? (
        <p className={`${type.typeSmall} ${styles.owner}`}>
          <Link href={printOf(chapter.id)}>
            <Locale.PrintChapter />
          </Link>
        </p>
      ) : null}
      <Words passages={chapter.passages} handbook={handbook} hrefOf={hrefOf} theirs={theirs} anchor={`chapter-${chapter.id}`}>
        {chapter.intro}
      </Words>
      <Parts parts={chapter.parts ?? []} chapter={chapter.id} depth={alone ? 0 : 1} handbook={handbook} hrefOf={hrefOf} theirs={theirs} />
      <Words passages={chapter.passages} handbook={handbook} hrefOf={hrefOf} theirs={theirs} anchor={`chapter-${chapter.id}`}>
        {chapter.closing}
      </Words>
      {chapter.procedures.map((id, p) =>
        handbook.procedures[id] ? (
          <section key={id} id={anchor('procedure', id)} className={styles.item}>
            <Heading className={type.typeSubhead}>
              <span className={styles.number}>
                <Locale.ProcedureNumber chapter={number} number={p + 1} />
              </span>{' '}
              <Titled href={hrefOf?.('procedures', id)}>{handbook.procedures[id].title}</Titled>
            </Heading>
            <ProcedureSteps handbook={handbook} id={id} homes={homes} hrefOf={hrefOf} theirs={theirs} />
          </section>
        ) : null
      )}
      {chapter.policies.map((id, p) =>
        handbook.policies[id] ? (
          <section key={id} id={anchor('policy', id)} className={styles.item}>
            <Heading className={type.typeSubhead}>
              <span className={styles.number}>
                <Locale.PolicyNumber chapter={number} number={p + 1} />
              </span>{' '}
              <Titled href={hrefOf?.('policies', id)}>{handbook.policies[id].title}</Titled>
            </Heading>
            <PolicyText policy={handbook.policies[id]} currency={currency} />
          </section>
        ) : null
      )}
    </section>
  )
}

export function ProceduresDocument({ handbook, hrefOf, printOf, theirs }: DocumentProps) {
  const homes = homesOf(handbook)
  const { chapters, changes } = handbook.pnp
  const [positions, committees] = [Object.values(handbook.positions), Object.values(handbook.committees)]
  return (
    <div className={styles.document}>
      {positions.length + committees.length > 0 ? (
        <section id="who-does-what" className={styles.part}>
          <h2 className={type.typeH2}>
            <Locale.WhoDoesWhat />
          </h2>
          <Positions positions={positions} />
          {committees.map((committee) => (
            <section key={committee.id} className={styles.item}>
              <h3 className={type.typeSubhead}>
                {committee.name} <CommitteeKind organization={handbook.organization} committee={committee} />
              </h3>
              <Prose>{committee.purpose}</Prose>
              <Handles committee={committee} />
            </section>
          ))}
        </section>
      ) : null}
      {hasAffiliates(handbook) ? (
        <section id="affiliates" className={styles.part}>
          <h2 className={type.typeH2}>
            <Locale.Affiliates />
          </h2>
          <Affiliates handbook={handbook} />
        </section>
      ) : null}
      {chapters.map((chapter, c) => (
        <ChapterDocument key={chapter.id} handbook={handbook} hrefOf={hrefOf} printOf={printOf} theirs={theirs} chapter={chapter} number={c + 1} homes={homes} />
      ))}
      <section id="pnp-change" className={styles.part}>
        <h2 className={type.typeH2}>
          <Locale.HowPnpChanges />
        </h2>
        <p className={styles.prose}>
          <Locale.PnpChangeApprovals count={changes.approvals} /> {boardAdopts(handbook) ? <Locale.PnpChangeVotedBoard voters={votersOf(handbook.organization).many} board={boardName(handbook.organization)} /> : <Locale.PnpChangeVoted voters={votersOf(handbook.organization).many} />} <Locale.PnpUnderBylaws />
          {changes.referredDecide ? (
            <>
              {' '}
              <Locale.PnpReferredDecide />
            </>
          ) : null}
          {changes.affiliatesWithin ? (
            <>
              {' '}
              <Locale.PnpAffiliatesWithin days={changes.affiliatesWithin} />
            </>
          ) : null}
        </p>
      </section>
    </div>
  )
}

/**
 * A document's parts, as it prints them: each heading, number and all, and its
 * words, which are binding. The policies read from them are a link away.
 */
function Parts({ parts, chapter, depth, handbook, hrefOf, theirs }: { parts: readonly Part[]; chapter: Id; depth: number; handbook: Handbook; hrefOf?: DocumentProps['hrefOf']; theirs?: string }) {
  return parts.map((part) => {
    const Heading = (['h2', 'h3', 'h4', 'h5'] as const)[depth] ?? 'h6'
    return (
      <section key={part.id} id={anchor(`chapter-${chapter}`, part.id)} className={styles.item}>
        <Heading className={type.typeSubhead}>
          <Titled href={part.policy && Object.hasOwn(handbook.policies, part.policy) ? hrefOf?.('policies', part.policy) : undefined}>{part.title}</Titled>
        </Heading>
        <Words passages={part.passages} handbook={handbook} hrefOf={hrefOf} theirs={theirs} anchor={anchor(`chapter-${chapter}`, part.id)}>
          {part.text}
        </Words>
        <Parts parts={part.parts ?? []} chapter={`${chapter}-${part.id}`} depth={depth + 1} handbook={handbook} hrefOf={hrefOf} theirs={theirs} />
        <Words>{part.closing}</Words>
      </section>
    )
  })
}
