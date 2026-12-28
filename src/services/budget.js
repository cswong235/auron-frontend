export function percentUsed(day) {
  const budget = Number(day.daily_amount) + Number(day.adjustment_total);
  if (budget <= 0) {
    return null;
  }
  return Math.round((Number(day.spent_total) / budget) * 100);
}

export function budgetLevel(day) {
  if (Number(day.remaining) < 0) {
    return 'negative';
  }

  const percent = percentUsed(day);
  if (percent === null) {
    return '';
  }
  if (percent >= 90) {
    return 'warn-90';
  }
  if (percent >= 75) {
    return 'warn-75';
  }
  return '';
}
