import { test, expect } from 'vitest'
import { budgetLevel, percentUsed } from './budget'

function makeDay(dailyAmount, adjustment, spent) {
  return {
    daily_amount: String(dailyAmount),
    adjustment_total: String(adjustment),
    spent_total: String(spent),
    remaining: String(dailyAmount + adjustment - spent),
  }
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
