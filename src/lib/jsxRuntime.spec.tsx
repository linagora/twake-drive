import { render, screen } from '@testing-library/react'

it('renders TSX fragments in Jest without a React default import', () => {
  render(
    <>
      <h1>My Drive</h1>
      <a href="#/recent">Recent</a>
    </>
  )

  expect(screen.getByRole('heading', { name: 'My Drive' })).toBeInTheDocument()
  expect(screen.getByRole('link', { name: 'Recent' })).toBeInTheDocument()
})
