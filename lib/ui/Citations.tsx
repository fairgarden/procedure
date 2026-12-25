'use client'

import { useEffect, useRef, type ReactNode } from 'react'
import { PreviewCard, PreviewCardDescription, PreviewCardDomain, PreviewCardPopup, PreviewCardTitle, type PreviewCardProps } from '@fairgarden/design/overlays/preview-card'

/** What a card says of what is cited. */
export interface Cited {
  /** Its number and its title: "Section 2.3 · Dues". */
  title: ReactNode
  /** The first of its own words. */
  words: string
  /** Which document it is in, or whose. */
  place: ReactNode
}

/**
 * The one card for every `Citation` in it: a page can hold dozens, and only
 * one is ever open. Closed as soon as somebody follows a link, since the page
 * the card is about is on its way.
 */
export function Citations({ leaving, children }: { leaving: boolean; children: ReactNode }) {
  const card: NonNullable<PreviewCardProps['actionsRef']> = useRef(null)
  useEffect(() => {
    if (leaving) card.current?.close()
  }, [leaving])
  return (
    <PreviewCard<Cited> actionsRef={card}>
      {({ payload }) => (
        <>
          {children}
          <PreviewCardPopup>
            {payload ? (
              <>
                <PreviewCardTitle>{payload.title}</PreviewCardTitle>
                <PreviewCardDescription>{payload.words}</PreviewCardDescription>
                <PreviewCardDomain>{payload.place}</PreviewCardDomain>
              </>
            ) : null}
          </PreviewCardPopup>
        </>
      )}
    </PreviewCard>
  )
}
