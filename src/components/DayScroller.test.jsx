import { test, expect, vi, beforeEach } from 'vitest'
import { render, screen, fireEvent, waitFor } from '@testing-library/react'
import DayScroller from './DayScroller.jsx'
import { apiFetch } from '../services/helpers'

// Mock the backend
vi.mock('../services/helpers', () => ({ apiFetch: vi.fn(), todayString: () => '2026-11-03' }))

// The test browser can't scroll, so moving a day to the middle does nothing
Element.prototype.scrollIntoView = vi.fn()

// Newest first, the same way the backend sends them
const days = [
  { id: 5, date: '2026-11-05', daily_amount: '50.00', adjustment_total: '0.00', spent_total: '0.00', remaining: '50.00' },
  { id: 4, date: '2026-11-04', daily_amount: '50.00', adjustment_total: '0.00', spent_total: '10.00', remaining: '40.00' },
  { id: 3, date: '2026-11-03', daily_amount: '50.00', adjustment_total: '0.00', spent_total: '20.00', remaining: '30.00' },
  { id: 2, date: '2026-11-02', daily_amount: '50.00', adjustment_total: '0.00', spent_total: '55.00', remaining: '-5.00' },
  { id: 1, date: '2026-11-01', daily_amount: '50.00', adjustment_total: '0.00', spent_total: '46.00', remaining: '4.00' },
]
const todaysExpenses = [
  { id: 14, name: 'Noodles', category_name: 'Food', amount_myr: '4.00' },
  { id: 13, name: 'Bus fare', category_name: 'Transportation', amount_myr: '3.00' },
  { id: 12, name: 'Phone bill', category_name: 'Bills', amount_myr: '2.00' },
  { id: 11, name: 'Socks', category_name: 'Shopping', amount_myr: '1.00' },
]

beforeEach(() => {
  vi.clearAllMocks()
  apiFetch.mockImplementation(async (path) => {
    if (path === '/daily-budgets?month=2026-11-01') return days
    if (path === '/expenses?day_id=3') return todaysExpenses
    return []
  })
})

// The day's box shows its date number, and the column around it gets the "selected" class
function columnOf(dayNumber) {
  return screen.getByRole('button', { name: dayNumber }).closest('.day-column')
}

test('shows each day, with today selected', async () => {
  render(<DayScroller token="fake-token" currency="MYR" rate={1} />)
  await screen.findByText('Today')

  expect(columnOf('3').className).toContain('selected')
  expect(columnOf('4').className).not.toContain('selected')
  expect(screen.getByRole('button', { name: '5' })).toBeTruthy()
  expect(screen.getByRole('button', { name: '2' })).toBeTruthy()
})

test('shows a day that went over budget in red', async () => {
  render(<DayScroller token="fake-token" currency="MYR" rate={1} />)
  const overspent = await screen.findByText('-RM5.00')
  expect(overspent.className).toContain('negative')
})

test('shows a day that used 90% of its budget in orange', async () => {
  render(<DayScroller token="fake-token" currency="MYR" rate={1} />)
  const almostGone = await screen.findByText('RM4.00')
  expect(almostGone.className).toContain('warn-90')
})

test("shows every amount in the user's currency", async () => {
  apiFetch.mockImplementation(async (path) => {
    if (path === '/daily-budgets?month=2026-11-01') return days
    if (path === '/expenses?day_id=3') {
      return [
        // Typed in USD, so it shows exactly what was typed
        { id: 14, name: 'Noodles', category_name: 'Food', input_amount: '1.10', input_currency: 'USD', amount_myr: '4.47' },
        // Typed in MYR, so RM3.00 is converted at 1 MYR = $0.25
        { id: 13, name: 'Bus fare', category_name: 'Transportation', input_amount: '3.00', input_currency: 'MYR', amount_myr: '3.00' },
      ]
    }
    return []
  })
  render(<DayScroller token="fake-token" currency="USD" rate={0.25} />)

  // -RM5.00 becomes -$1.25
  expect(await screen.findByText('-$1.25')).toBeTruthy()
  // Shown twice: in the selected column for desktop, and under the strip for mobile
  expect(await screen.findAllByText('-$1.10')).toHaveLength(2)
  expect(screen.getAllByText('-$0.75')).toHaveLength(2)
})

test("shows how much of today's budget is used", async () => {
  render(<DayScroller token="fake-token" currency="MYR" rate={1} />)
  // Shown twice: in the selected column for desktop, and under the strip for mobile
  expect(await screen.findAllByText('40% used')).toHaveLength(2)
})

test('shows the forecast for the rest of the month', async () => {
  render(<DayScroller token="fake-token" currency="MYR" rate={1} />)

  // RM121 spent over the first 3 days, and RM120 left for today and the 2 days after
  expect(await screen.findByText("At RM40.33 a day, you'll have RM39.33 left at the end of the month.")).toBeTruthy()
})

test("shows only today's 3 newest expenses", async () => {
  render(<DayScroller token="fake-token" currency="MYR" rate={1} />)

  // Each one shows up twice: in the selected column for desktop, and under the strip for mobile
  expect(await screen.findAllByText('Food')).toHaveLength(2)
  expect(screen.getAllByText('Transportation')).toHaveLength(2)
  expect(screen.getAllByText('Bills')).toHaveLength(2)
  expect(screen.getAllByText('Noodles')).toHaveLength(2)
  expect(screen.queryByText('Shopping')).toBeNull()
})

test('cuts long expense names off after 50 characters', async () => {
  const longName = 'Dinner with the whole team after the quarterly planning meeting'
  apiFetch.mockImplementation(async (path) => {
    if (path === '/daily-budgets?month=2026-11-01') return days
    if (path === '/expenses?day_id=3') return [{ id: 1, name: longName, category_name: 'Food', amount_myr: '40.00' }]
    return []
  })
  render(<DayScroller token="fake-token" currency="MYR" rate={1} />)

  expect(await screen.findAllByText(longName.slice(0, 50) + '...')).toHaveLength(2)
  expect(screen.queryByText(longName)).toBeNull()
})

test('picking another day selects it and loads its expenses', async () => {
  render(<DayScroller token="fake-token" currency="MYR" rate={1} />)
  await screen.findByText('Today')
  fireEvent.click(screen.getByRole('button', { name: '2' }))

  expect(columnOf('2').className).toContain('selected')
  expect(columnOf('3').className).toContain('today')
  expect(columnOf('3').className).not.toContain('selected')
  await waitFor(() => expect(apiFetch).toHaveBeenCalledWith('/expenses?day_id=2', { token: 'fake-token' }))
  // Expenses can only be added on today
  expect(screen.queryByText('Expense')).toBeNull()
})
