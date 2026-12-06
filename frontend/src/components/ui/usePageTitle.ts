import { useEffect } from 'react'

export const APP_NAME = 'ChapelBook'

/** Puts the page name in the browser tab and history, e.g. "My fines · ChapelBook"; restores the plain name on leaving. */
export function usePageTitle(title: string) {
  useEffect(() => {
    document.title = title ? `${title} · ${APP_NAME}` : APP_NAME
    return () => {
      document.title = APP_NAME
    }
  }, [title])
}
