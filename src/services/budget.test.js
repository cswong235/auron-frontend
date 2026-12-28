import { test, expect } from 'vitest'
import { budgetLevel, percentUsed, forecast } from './budget'

function makeDay(dailyAmount, adjustment, spent) {
  return {
    daily_amount: String(dailyAmount),
    adjustment_total: String(adjustment),
    spent_total: String(spent),
    remaining: String(dailyAmount + adjustment - spent),
  }
}

// Builds December days with a RM20 budget each, starting from the 1st
function makeMonth(spentByDay) {
  const month = []
  for (let i = 0; i < spentByDay.length; i++) {
    const day = makeDay(20, 0, spentByDay[i])
    day.date = '2026-12-' + String(i + 1).padStart(2, '0')
    month.push(day)
  }
  return month
}

test('works out how much of the budget is used, counting adjustments', () => {
  expect(percentUsed(makeDay(40, 0, 10))).toBe(25)
  expect(percentUsed(makeDay(30, 10, 30))).toBe(75)
})

test('has no percentage when the budget is 0 or less', () => {
  expect(percentUsed(makeDay(20, -20, 0))).toBeNull()
  expect(budgetLevel(makeDay(20, -20, 0))).toBe('')
})

test('gives no warning under 75%', () => {
  expect(budgetLevel(makeDay(40, 0, 29))).toBe('')
})

test('warns at 75% used', () => {
  expect(budgetLevel(makeDay(40, 0, 30))).toBe('warn-75')
})

test('warns harder at 90% used', () => {
  expect(budgetLevel(makeDay(40, 0, 36))).toBe('warn-90')
  expect(budgetLevel(makeDay(40, 0, 40))).toBe('warn-90')
})

test('shows red once the day goes over budget', () => {
  expect(budgetLevel(makeDay(40, 0, 45))).toBe('negative')
})

test('forecasts money left over when spending under budget', () => {
  // RM10 a day for the first 3 days
  const result = forecast(makeMonth([10, 10, 10, 0, 0, 0, 0, 0, 0, 0]), '2026-12-03')

  expect(result.pace).toBe(10)
  // RM10 left today + RM20 on each of the 7 days after = RM150, minus RM10 a day for 7 days
  expect(result.leftover).toBe(80)
  expect(result.runOutDate).toBeNull()
})

test('forecasts the day the money runs out when spending over budget', () => {
  // RM40 a day on a RM20 budget
  const result = forecast(makeMonth([40, 40, 0, 0, 0, 0]), '2026-12-02')

  // -RM20 today + RM20 on each of the 4 days after = RM60, which pays for 1 more day at RM40
  expect(result.moneyLeft).toBe(60)
  expect(result.runOutDate).toBe('2026-12-04')
})

test('keeps all the money left when nothing has been spent', () => {
  const result = forecast(makeMonth([0, 0, 0, 0]), '2026-12-02')

  expect(result.pace).toBe(0)
  expect(result.leftover).toBe(60)
  expect(result.runOutDate).toBeNull()
})

test('has no run out date once the money is already gone', () => {
  const result = forecast(makeMonth([100, 0, 0]), '2026-12-01')

  expect(result.moneyLeft).toBe(-40)
  expect(result.runOutDate).toBeNull()
})

test('only counts days in the current month', () => {
  const lastMonth = { date: '2026-11-30', daily_amount: '20', adjustment_total: '0', spent_total: '500', remaining: '-480' }
  const result = forecast(makeMonth([10, 0]).concat([lastMonth]), '2026-12-01')

  expect(result.pace).toBe(10)
  expect(result.moneyLeft).toBe(30)
})

test('has no forecast when the month has no days', () => {
  expect(forecast([], '2026-12-01')).toBeNull()
})
