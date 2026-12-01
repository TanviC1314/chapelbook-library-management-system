import { renderHook } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'
import { useFocusShortcut } from './useFocusShortcut'

describe('useFocusShortcut', () => {
  afterEach(() => {
    document.body.innerHTML = ''
  })

  it('focuses the ref when the key is pressed and no input is active', () => {
    const el = document.createElement('input')
    document.body.appendChild(el)
    const mockRef = { current: el }

    renderHook(() => useFocusShortcut(mockRef, '/'))

    document.dispatchEvent(new KeyboardEvent('keydown', { key: '/', bubbles: true }))

    expect(document.activeElement).toBe(el)
  })

  it('does not focus when the active element is an input', () => {
    const target = document.createElement('input')
    document.body.appendChild(target)
    const source = document.createElement('input')
    document.body.appendChild(source)
    const mockRef = { current: target }

    renderHook(() => useFocusShortcut(mockRef, '/'))

    source.focus()
    source.dispatchEvent(new KeyboardEvent('keydown', { key: '/', bubbles: true }))

    expect(document.activeElement).toBe(source)
  })

  it('does not focus when a different key is pressed', () => {
    const el = document.createElement('input')
    document.body.appendChild(el)
    const mockRef = { current: el }

    renderHook(() => useFocusShortcut(mockRef, '/'))

    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'a', bubbles: true }))

    expect(document.activeElement).not.toBe(el)
  })

  it('does not focus when ctrl is held', () => {
    const el = document.createElement('input')
    document.body.appendChild(el)
    const mockRef = { current: el }

    renderHook(() => useFocusShortcut(mockRef, '/'))

    document.dispatchEvent(new KeyboardEvent('keydown', { key: '/', ctrlKey: true, bubbles: true }))

    expect(document.activeElement).not.toBe(el)
  })

  it('removes the listener on unmount', () => {
    const el = document.createElement('input')
    document.body.appendChild(el)
    const mockRef = { current: el }

    const { unmount } = renderHook(() => useFocusShortcut(mockRef, '/'))
    unmount()

    document.dispatchEvent(new KeyboardEvent('keydown', { key: '/', bubbles: true }))

    expect(document.activeElement).not.toBe(el)
  })
})
