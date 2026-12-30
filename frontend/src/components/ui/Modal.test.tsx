import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useState } from 'react'
import { describe, expect, it, vi } from 'vitest'
import { Modal } from './Modal'

/**
 * A dialog whose parent re-renders while it is open — the everyday case of a background query
 * resolving — and whose onClose is a fresh function on every render, as callers write it.
 */
function Host({ onClose = () => {} }: { onClose?: () => void }) {
  const [ticks, setTicks] = useState(0)
  const bump = () => setTicks((t) => t + 1)
  return (
    <>
      <button type="button" onClick={bump}>
        Re-render the parent
      </button>
      <Modal title="Categories" onClose={() => onClose()}>
        <p>Renders: {ticks}</p>
        <button type="button">Rename History</button>
        {/* typing re-renders the parent, the way a background query resolving would */}
        <input aria-label="Name" onChange={bump} />
      </Modal>
    </>
  )
}

describe('Modal', () => {
  it('moves focus into the dialog when it opens', async () => {
    render(<Host />)

    expect(await screen.findByRole('button', { name: 'Rename History' })).toHaveFocus()
  })

  it('keeps the caret in the field while the dialog re-renders around it', async () => {
    render(<Host />)
    const field = screen.getByLabelText('Name')

    // every keystroke re-renders the dialog; none of them may pull focus back to the first control
    await userEvent.type(field, 'Poetry')

    expect(field).toHaveFocus()
    expect(field).toHaveValue('Poetry')
  })

  it('still closes on Escape after a re-render', async () => {
    const onClose = vi.fn()
    render(<Host onClose={onClose} />)

    await userEvent.click(screen.getByRole('button', { name: 'Re-render the parent' }))
    await userEvent.keyboard('{Escape}')

    expect(onClose).toHaveBeenCalledOnce()
  })
})
