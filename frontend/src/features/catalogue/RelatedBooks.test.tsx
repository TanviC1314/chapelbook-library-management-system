import { screen, waitFor } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { makeBook } from '../../test/fixtures'
import { json, mockApi, page, problem, renderApp } from '../../test/utils'
import { RelatedBooks } from './RelatedBooks'

describe('RelatedBooks', () => {
  afterEach(() => vi.unstubAllGlobals())

  it('asks for the same category and lists other titles, leaving out the book on screen', async () => {
    let query = ''
    mockApi({
      'GET /books': (url) => {
        query = url.search
        return json(page([makeBook(), makeBook({ id: 11, title: 'Refactoring', author: 'Martin Fowler' })]))
      },
    })

    renderApp(<RelatedBooks book={makeBook()} />)

    expect(await screen.findByRole('link', { name: 'Refactoring' })).toHaveAttribute('href', '/catalogue/11')
    expect(screen.getByRole('heading', { name: 'More in Computing' })).toBeInTheDocument()
    expect(screen.queryByRole('link', { name: 'Clean Code' })).not.toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'See all' })).toHaveAttribute('href', '/catalogue?categoryId=1')
    expect(query).toContain('categoryId=1')
    expect(query).toContain('size=5')
  })

  it('shows at most four titles', async () => {
    mockApi({
      'GET /books': json(page([11, 12, 13, 14, 15].map((id) => makeBook({ id, title: `Book ${id}` })))),
    })

    renderApp(<RelatedBooks book={makeBook()} />)

    await screen.findByRole('link', { name: 'Book 11' })
    expect(screen.getAllByRole('listitem')).toHaveLength(4)
  })

  it.each([
    ['the category holds nothing else', json(page([makeBook()]))],
    ['the request fails', problem(500, 'Server error', 'Something went wrong.')],
  ])('shows nothing when %s', async (_, response) => {
    const api = mockApi({ 'GET /books': response })

    renderApp(<RelatedBooks book={makeBook()} />)

    await waitFor(() => expect(api.callsTo('GET', '/books')).toHaveLength(1))
    expect(screen.queryByRole('heading')).not.toBeInTheDocument()
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  })
})
