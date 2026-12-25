'use client'

import { createContext, useCallback, useContext, useEffect, useRef, useState, type MouseEvent, type ReactNode, type RefObject } from 'react'
import { flushSync } from 'react-dom'
import { Tabs, TabsList, TabsPanel, TabsTab } from '@fairgarden/design/navigation/tabs'
import type from '@fairgarden/design/utils/type.module.css'
import { useText } from '@fairgarden/localization/locale'
import { LocaleDrafts } from '@fairgarden/procedure/app/[tenant]/[locale]/[prefs]/[flags]/drafts/[draft]/_locales'
import { forgetLeft, keepLeft, leftHere } from '@fairgarden/procedure/lib/ui/kept-places'
import { useScripted } from '@fairgarden/procedure/lib/ui/scripted'
import styles from './draft-tabs.module.css'

/** Which part is open. */
const OpenContext = createContext<string | undefined>(undefined)

/** Whether the part something is in is the one that is open, or there are none: for what is about something in it, and is drawn over all of the page. */
export const InViewContext = createContext(true)

export interface DraftTab {
  value: string
  label: ReactNode
}

/** Whether a link takes whoever presses it off this page, or to another place on it: not one that opens in a tab of its own, or that something on the page answers itself. */
const isLeaving = (event: globalThis.MouseEvent): boolean => {
  const link = event.target instanceof Element ? event.target.closest<HTMLAnchorElement>('a[href]') : null
  if (!link || link.closest('[data-stays]') || link.target === '_blank') return false
  if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return false
  // To where they are already, nothing is left.
  return link.href !== window.location.href
}

/** Whether the browser has only just asked for this page, and not by Back or Forward: again, or for the first time. */
const isAskedFor = (): boolean => {
  const [asked] = performance.getEntriesByType('navigation') as PerformanceNavigationTiming[]
  return asked?.type !== 'back_forward'
}

/**
 * A draft's page in parts, around all of it: the list of them is in its
 * header, and each part is a `DraftPanel`. Which one is open is nobody's but
 * whoever is looking, for as long as they are: it is not in the address, and
 * it is not remembered.
 *
 * A link to a place in a part that is not open opens it, whether it is on this
 * page or brought somebody to it. Back, from another page or from such a place,
 * is to the part they went from, whatever place the address has. Without JavaScript every part is in view,
 * one after the other, and such a link is an ordinary one.
 *
 * Where a draft has got to, which is `at`, is another page of it: it opens on
 * the first part again, whichever part it was moved on from, and whatever place
 * the address still has in it from before.
 */
export function DraftTabs({ at, ...parts }: { at: string; tabs: readonly DraftTab[]; children: ReactNode }) {
  const arrivedRef = useRef(false)
  return <Parts key={at} arrivedRef={arrivedRef} {...parts} />
}

function Parts({ tabs, arrivedRef, children }: { tabs: readonly DraftTab[]; /** Whether they have been brought to the place in the address, which is done once. */ arrivedRef: RefObject<boolean>; children: ReactNode }) {
  const first = tabs[0].value
  const [picked, setPicked] = useState(first)
  // One that is there no more, as what a draft changes once all of it is put back, falls back to the first.
  const open = tabs.some(({ value }) => value === picked) ? picked : first
  const root = useRef<HTMLDivElement>(null)
  // The part they are in, for when they leave it.
  const now = useRef(open)
  // As the server's page is first drawn again, and not as somebody comes to it from another.
  const loading = useRef(!useScripted())
  useEffect(() => {
    now.current = open
  }, [open])

  const arrive = useCallback((hash: string) => {
    const place = hash.length > 1 ? document.getElementById(decodeURIComponent(hash.slice(1))) : null
    const panel = place && root.current?.contains(place) ? place.closest<HTMLElement>('[data-part]') : null
    if (!place || !panel) return
    // It is nowhere until the part it is in is in view.
    flushSync(() => setPicked(panel.dataset.part!))
    // What it is folded away in is opened, as the browser does for a place it goes to itself.
    for (let shut = place.closest('[hidden]'); shut; shut = shut.parentElement?.closest('[hidden]') ?? null) shut.dispatchEvent(new Event('beforematch'))
    // And what it has folded away in it itself, under the line that is there of it.
    place.querySelector(':scope > [data-own-fold] > [hidden]')?.dispatchEvent(new Event('beforematch'))
    // The part that was open goes a frame or two later, and what is under it moves up as it does; and a fold is as long in opening.
    const others = [...root.current!.querySelectorAll<HTMLElement>('[data-part]')].filter((part) => part !== panel)
    const go = (frames: number) => {
      place.scrollIntoView()
      if (frames > 0 && (others.some((part) => part.offsetParent !== null) || place.closest('[hidden]'))) requestAnimationFrame(() => go(frames - 1))
    }
    go(30)
    // As the browser does with a place it can see: the next Tab goes on from there.
    if (!place.hasAttribute('tabindex')) place.tabIndex = -1
    place.focus({ preventScroll: true })
    // Until a fold it is in is open, it takes none.
    if (document.activeElement !== place) requestAnimationFrame(() => place.focus({ preventScroll: true }))
  }, [])

  useEffect(() => {
    const here = window.location.pathname
    const there = () => {
      // Back at a place they have left since: that is by the part they left it from, which `back` has opened.
      if (leftHere() === undefined) arrive(window.location.hash)
    }
    // Before the browser puts the page back where it was scrolled to, which was in that part.
    const back = () => {
      const { hash, pathname } = window.location
      const left = leftHere()
      if (pathname === here && (left !== undefined || hash === '')) flushSync(() => setPicked(left ?? first))
    }
    // By any link on the page, in it or beside it.
    const leaving = (event: globalThis.MouseEvent) => {
      if (isLeaving(event)) keepLeft(now.current)
    }
    if (!arrivedRef.current) {
      if (loading.current && isAskedFor()) forgetLeft()
      const [left, { hash }] = [leftHere(), window.location]
      const place = hash.length > 1 ? document.getElementById(decodeURIComponent(hash.slice(1))) : null
      if (left !== undefined && place?.closest<HTMLElement>('[data-part]')?.dataset.part !== left) flushSync(() => setPicked(left))
      else arrive(hash)
    }
    arrivedRef.current = true
    window.addEventListener('click', leaving, true)
    window.addEventListener('hashchange', there)
    window.addEventListener('popstate', back)
    return () => {
      window.removeEventListener('click', leaving, true)
      window.removeEventListener('hashchange', there)
      window.removeEventListener('popstate', back)
    }
  }, [arrive, arrivedRef, first])

  // Pressed a second time, the address is the same as it was, and nothing says that it was pressed but this.
  const pressed = (event: MouseEvent) => {
    const link = event.target instanceof Element ? event.target.closest<HTMLAnchorElement>('a[href^="#"]') : null
    if (link && link.hash === window.location.hash) arrive(link.hash)
  }

  return (
    <Tabs
      ref={root}
      value={open}
      onValueChange={(value) => {
        setPicked(String(value))
        // They have chosen another since they left it from that one.
        forgetLeft()
      }}
      onClick={pressed}
    >
      <OpenContext value={open}>{children}</OpenContext>
    </Tabs>
  )
}

/** The names of the parts, for the page's header. */
export function DraftTabList({ tabs }: { tabs: readonly DraftTab[] }) {
  return (
    <TabsList aria-label={useText(LocaleDrafts.TabsLabel)} overflowLabel={<LocaleDrafts.TabsMore />}>
      {tabs.map(({ value, label }) => (
        <TabsTab key={value} value={value}>
          {label}
        </TabsTab>
      ))}
    </TabsList>
  )
}

/** One part, which a link can go to by its name. Where there are no tabs, for there being one part and no more, it is what is in it. */
export function DraftPanel({ value, label, children }: DraftTab & { children: ReactNode }) {
  const open = useContext(OpenContext)
  return (
    <TabsPanel value={value} label={label} id={value} data-part={value} className={styles.panel}>
      {/* Only where nothing can be picked: every part is in view then, and has to say which it is. */}
      <h2 className={`${type.typeItemhead} ${styles.name}`}>{label}</h2>
      <div className={styles.inside}>
        <InViewContext value={open === undefined || open === value}>{children}</InViewContext>
      </div>
    </TabsPanel>
  )
}
