// Determines the percentage of a daily budget's usage
export function percentUsed(day) {
  // Calculates the daily budget including the adjustments
  const budget = Number(day.daily_amount) + Number(day.adjustment_total);
  // Return null if the budget is 0 or lower
  if (budget <= 0) {
    return null;
  }
  // Return a percentage value by dividing the day's expenses over the daily budget and x100
  return Math.round((Number(day.spent_total) / budget) * 100);
}

// Returns a CSS class depending on the remaining budget for the day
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

// Predicts how the month ends if the user keeps spending at the same pace
export function forecast(days, today) {
  // Only keep this month's days, e.g. dates starting with "2026-12"
  const thisMonth = days.filter((day) => day.date.slice(0, 7) === today.slice(0, 7));
  if (thisMonth.length === 0) {
    return null;
  }

  let moneyLeft = 0;
  let spentSoFar = 0;
  let daysSoFar = 0;
  let daysAfterToday = 0;

  for (const day of thisMonth) {
    // Money left = what's remaining today + every day after it
    if (day.date >= today) {
      moneyLeft += Number(day.remaining);
    }
    // Add up the spending from the 1st to today
    if (day.date <= today) {
      spentSoFar += Number(day.spent_total);
      daysSoFar += 1;
    }
    // Count the days still to come
    if (day.date > today) {
      daysAfterToday += 1;
    }
  }

  // The average spent per day so far
  let pace = 0;
  if (daysSoFar > 0) {
    pace = spentSoFar / daysSoFar;
  }

  // What's left at the end of the month if every day after today costs the same as the pace
  const leftover = moneyLeft - pace * daysAfterToday;

  // If the leftover is below 0, work out the day the money runs out
  let runOutDate = null;
  if (moneyLeft > 0 && leftover < 0) {
    // How many more days the money left can pay for, e.g. RM50 at RM20 a day lasts 2 days
    const daysItLasts = Math.floor(moneyLeft / pace);
    // The money runs out on the day after the last day it can pay for
    const runOutDay = Number(today.slice(8, 10)) + daysItLasts + 1;
    // Build the date back up, e.g. "2026-12-" and "07"
    runOutDate = today.slice(0, 8) + String(runOutDay).padStart(2, '0');
  }

  return { pace: pace, moneyLeft: moneyLeft, leftover: leftover, runOutDate: runOutDate };
}
