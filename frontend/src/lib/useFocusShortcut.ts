import { type RefObject, useEffect } from 'react'

/** Press `key` while no input, textarea or select is focused to focus `ref`. */
export function useFocusShortcut(ref: RefObject<HTMLElement | null>, key: string): void {
  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      if (event.key !== key || event.ctrlKey || event.metaKey || event.altKey) return
      const tag = (document.activeElement as Element | null)?.tagName ?? ''
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return
      event.preventDefault()
      ref.current?.focus()
    }
    document.addEventListener('keydown', onKeyDown)
    return () => document.removeEventListener('keydown', onKeyDown)
  }, [ref, key])
}
