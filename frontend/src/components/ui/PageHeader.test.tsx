import { render } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { PageHeader } from './PageHeader'

describe('PageHeader', () => {
  it('shows the page name in the browser tab title', () => {
    render(<PageHeader title="My fines" />)
    expect(document.title).toBe('My fines · ChapelBook')
  })

  it('follows a changed title and restores the app name on unmount', () => {
    const { rerender, unmount } = render(<PageHeader title="Catalogue" />)
    rerender(<PageHeader title="Loans" />)
    expect(document.title).toBe('Loans · ChapelBook')
    unmount()
    expect(document.title).toBe('ChapelBook')
  })
})
