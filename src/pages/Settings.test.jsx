import { test, expect, vi, beforeEach } from 'vitest'
import { render, screen, fireEvent, waitFor } from '@testing-library/react'
import { MemoryRouter, Routes, Route } from 'react-router-dom'
import Settings from './Settings.jsx'
import { apiFetch } from '../services/helpers'

// Mock the logged in user and the backend
vi.mock('../context/AuthContext', () => ({ useAuth: () => ({ session: { access_token: 'fake-token' } }) }))
vi.mock('../services/helpers', () => ({ apiFetch: vi.fn() }))

beforeEach(() => {
  vi.clearAllMocks()
  apiFetch.mockImplementation(async (path) => {
    if (path === '/settings') return { default_currency: 'SGD', rate: '0.31444' }
    return {}
  })
})

// Open the Settings page, with a fake dashboard to land on after a reset
function renderSettings() {
  render(
    <MemoryRouter initialEntries={['/settings']}>
      <Routes>
        <Route path="/settings" element={<Settings />} />
        <Route path="/" element={<p>Dashboard page</p>} />
      </Routes>
    </MemoryRouter>
  )
}

test("shows the user's saved currency", async () => {
  renderSettings()
  const select = await screen.findByLabelText('Currency')
  expect(select.value).toBe('SGD')
})

test('saves a new currency', async () => {
  renderSettings()
  const select = await screen.findByLabelText('Currency')

  fireEvent.change(select, { target: { value: 'USD' } })
  fireEvent.click(screen.getByText('Save'))

  expect(await screen.findByText('Currency updated')).toBeTruthy()
  expect(apiFetch).toHaveBeenCalledWith('/settings', { method: 'PATCH', token: 'fake-token', body: { default_currency: 'USD' } })
})

test('resets the account after confirming, then goes to the dashboard', async () => {
  renderSettings()
  fireEvent.click(await screen.findByText('Reset account', { selector: 'button' }))

  // Nothing is deleted until the user confirms
  expect(apiFetch).not.toHaveBeenCalledWith('/reset', { method: 'POST', token: 'fake-token' })
  fireEvent.click(screen.getByText('Yes, reset'))

  expect(await screen.findByText('Dashboard page')).toBeTruthy()
  expect(apiFetch).toHaveBeenCalledWith('/reset', { method: 'POST', token: 'fake-token' })
})

test('shows the error if the reset fails', async () => {
  apiFetch.mockImplementation(async (path) => {
    if (path === '/settings') return { default_currency: 'SGD', rate: '0.31444' }
    throw new Error('Something went wrong')
  })
  renderSettings()
  fireEvent.click(await screen.findByText('Reset account', { selector: 'button' }))
  fireEvent.click(screen.getByText('Yes, reset'))

  await waitFor(() => expect(screen.getByText('Something went wrong')).toBeTruthy())
  expect(screen.queryByText('Dashboard page')).toBeNull()
})
