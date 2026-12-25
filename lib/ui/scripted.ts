'use client'

import { useSyncExternalStore } from 'react'

const never = () => () => {}

/** Whether a page's JavaScript is there: not in what the server sent, nor as it is first drawn again, which has to be the same. */
export const useScripted = (): boolean => useSyncExternalStore(never, () => true, () => false)
