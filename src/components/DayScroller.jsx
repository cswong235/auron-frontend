import { useEffect, useState } from 'react';
import { Alert } from 'react-bootstrap';
import InfiniteScroll from 'react-infinite-scroll-component';
import { HugeiconsIcon } from '@hugeicons/react';
import { ArrowDown01Icon, MoneyReceiveSquareIcon, MoneySendSquareIcon } from '@hugeicons/core-free-icons';
import { apiFetch, todayString } from '../services/helpers';
import { currencySymbol, formatMoney, fromMyr, expenseAmount } from '../services/currencies';
import { budgetLevel, percentUsed, forecast } from '../services/budget';
import ExpenseFormModal from './ExpenseFormModal';
import ExpenseListModal from './ExpenseListModal';
import IncomeFormModal from './IncomeFormModal';
import LoadingCard from './LoadingCard';
import './DayScroller.css';
function BigRemaining({ day, symbol, rate }) {
  // The day's remaining is stored in MYR, so convert it to the user's currency
  const amount = fromMyr(day.remaining, rate);
  // e.g. 30.5 becomes "30" and "50"
  const [whole, cents] = Math.abs(amount).toFixed(2).split('.');
  const level = budgetLevel(day);
  const percent = percentUsed(day);

  return (
    <div className={'big-remaining ' + level}>
      <span className="big-remaining-currency">{symbol}</span>
      <span className="big-remaining-whole">{amount < 0 ? '-' : ''}{whole}</span>
      <span className="big-remaining-cents">.{cents}</span>
      <span className="big-remaining-label">remaining</span>
      {percent !== null && <span className="big-remaining-used">{percent}% used</span>}
    </div>
  );
}

// The spending forecast
function ForecastBox({ days, today, symbol, rate }) {
  const result = forecast(days, today);
  // Nothing to show if this month has no days
  if (!result) {
    return null;
  }

  // The forecast is worked out in MYR, so convert the pace to the user's currency, e.g. 18.2 becomes "RM18.20"
  const pace = formatMoney(fromMyr(result.pace, rate), symbol);

  let text;
  if (result.moneyLeft <= 0) {
    // Today and the rest of the month have nothing left
    text = "You've used up this month's budget.";
  } else if (result.runOutDate) {
    // Turn "2026-12-28" into "28 December"
    // Displays how much money is left to spend for the month if the pace keeps up
    const [year, month, date] = result.runOutDate.split('-').map(Number);
    const runOutLabel = new Date(year, month - 1, date).toLocaleDateString('en-MY', { day: 'numeric', month: 'long' });
    text = `At ${pace} a day, you'll run out on ${runOutLabel}.`;
  } else {
    // The remaining money still lasts for the whole month
    text = `At ${pace} a day, you'll have ${formatMoney(fromMyr(result.leftover, rate), symbol)} left at the end of the month.`;
  }

  return (
    <div className="day-forecast">
      <span className="day-forecast-title">Forecast</span>
      <p className="day-forecast-text">{text}</p>
    </div>
  );
}

// The selected day's latest 3 expenses, with a button to open all of them
// expenses is undefined until they've loaded
function DayExpenses({ expenses, symbol, currency, rate, isToday, onAddExpense, onAddIncome, onOpenList }) {
  const latestExpenses = expenses ? expenses.slice(0, 3) : [];

  return (
    <div className="day-actions">
      {/* The user can only add expenses for today */}
      {isToday && (
        <div className="day-action-buttons">
          <button type="button" className="day-action day-action-expense" onClick={onAddExpense}>
            <HugeiconsIcon icon={MoneySendSquareIcon} size={26} />
            <span>Expense</span>
          </button>
          <button type="button" className="day-action day-action-income" onClick={onAddIncome}>
            <HugeiconsIcon icon={MoneyReceiveSquareIcon} size={26} />
            <span>Income</span>
          </button>
        </div>
      )}

      {expenses && expenses.length === 0 && (
        <p className="day-muted mt-2">{isToday ? 'No expenses yet' : 'No expenses'}</p>
      )}

      {latestExpenses.map((expense) => (
        <div key={expense.id} className="day-expense-row">
          <span className="day-expense-title">
            <span>{expense.name.length > 50 ? expense.name.slice(0, 50) + '...' : expense.name}</span>
            <span className="day-expense-tag">{expense.category_name}</span>
          </span>
          <span className="day-expense-amount">{formatMoney(-expenseAmount(expense, currency, rate), symbol)}</span>
        </div>
      ))}

      {latestExpenses.length > 0 && (
        <button type="button" className="day-expand" onClick={onOpenList} aria-label="See all expenses">
          <HugeiconsIcon icon={ArrowDown01Icon} size={20} />
        </button>
      )}
    </div>
  );
}

// currency is the user's currency, and rate is how much of it 1 MYR buys
export default function DayScroller({ token, currency, rate }) {
  const [days, setDays] = useState([]);
  // The oldest month loaded so far, e.g. "2026-10-01"
  const [oldestMonth, setOldestMonth] = useState('');
  const [hasMore, setHasMore] = useState(true);
  const [selectedDate, setSelectedDate] = useState(todayString());
  // Each day's expenses, stored under the day's id, e.g. { 12: [...], 13: [...] }
  const [expensesByDay, setExpensesByDay] = useState({});
  // The date of the day whose expense list is open, if any
  const [listDate, setListDate] = useState(null);
  const [showForm, setShowForm] = useState(false);
  // The expense being edited. It stays null when adding a new one
  const [editingExpense, setEditingExpense] = useState(null);
  const [showIncomeForm, setShowIncomeForm] = useState(false);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);

  const symbol = currencySymbol(currency);
  const today = todayString();

  // Load this month's days, newest first
  function fetchDays() {
    const month = today.slice(0, 8) + '01';
    return apiFetch(`/daily-budgets?month=${month}`, { token })
      .then((data) => {
        setDays(data);
        setOldestMonth(month);
      })
      .catch((err) => setError(err.message))
      .finally(() => setLoading(false));
  }

  // When the user scrolls to the left end, add the latest month with a plan before the oldest one loaded.
  // The backend skips any months the user didn't set up
  function loadOlderDays() {
    return apiFetch(`/daily-budgets/older?before=${oldestMonth}`, { token })
      .then((data) => {
        // Append the older days to the list of fetched days
        setDays([...days, ...data]);
        if (data.length > 0) {
          // The last day in the list is the oldest, e.g. "2026-08-01" is in "2026-08-01"
          setOldestMonth(data[data.length - 1].date.slice(0, 8) + '01');
        } else {
          // Nothing older means there's nothing left to load
          setHasMore(false);
        }
      })
      .catch((err) => setError(err.message));
  }

  // Load one day's expenses
  function fetchExpenses(dayId) {
    return apiFetch(`/expenses?day_id=${dayId}`, { token })
      .then((data) => setExpensesByDay((current) => ({ ...current, [dayId]: data })))
      .catch((err) => setError(err.message));
  }

  // After an expense changes or an income is added, reload today's expenses and this month's days
  // Older months can't have changed, so they stay as they are
  function refreshAfterChange() {
    fetchExpenses(todayRow.id);

    const month = today.slice(0, 8) + '01';
    return apiFetch(`/daily-budgets?month=${month}`, { token })
      .then((data) => {
        const olderDays = days.filter((day) => day.date < month);
        setDays([...data, ...olderDays]);
      })
      .catch((err) => setError(err.message));
  }

  function openAddForm() {
    setEditingExpense(null);
    setShowForm(true);
  }

  function openEditForm(expense) {
    setEditingExpense(expense);
    setShowForm(true);
  }

  function closeForm() {
    setShowForm(false);
    setEditingExpense(null);
  }

  function handleFormSaved() {
    closeForm();
    refreshAfterChange();
  }

  function handleIncomeSaved() {
    setShowIncomeForm(false);
    refreshAfterChange();
  }

  // Scroll the strip so this day sits in the middle
  function scrollToDay(date, behavior) {
    const element = document.getElementById(`day-${date}`);
    if (element) {
      element.scrollIntoView({ behavior, inline: 'center', block: 'nearest' });
    }
  }

  function selectDay(date) {
    setSelectedDate(date);
    scrollToDay(date, 'smooth');
  }

  useEffect(() => {
    fetchDays();
  }, []);

  // Once the days are on screen, put today in the middle
  useEffect(() => {
    if (!loading) {
      scrollToDay(selectedDate, 'auto');
    }
  }, [loading]);

  const selectedDay = days.find((day) => day.date === selectedDate);
  const selectedDayId = selectedDay ? selectedDay.id : null;
  const todayRow = days.find((day) => day.date === today);
  const listDay = days.find((day) => day.date === listDate);

  // Load the selected day's expenses whenever a different day is picked
  useEffect(() => {
    if (selectedDayId) {
      fetchExpenses(selectedDayId);
    }
  }, [selectedDayId]);

  if (loading) {
    return (
      <div className="dashboard-message">
        <LoadingCard text="Loading days..." />
      </div>
    );
  }

  // Shown in the selected column on desktop, and in the panel under the strip on mobile
  const selectedExpenses = selectedDay && (
    <DayExpenses
      expenses={expensesByDay[selectedDay.id]}
      symbol={symbol}
      currency={currency}
      rate={rate}
      isToday={selectedDay.date === today}
      onAddExpense={openAddForm}
      onAddIncome={() => setShowIncomeForm(true)}
      onOpenList={() => setListDate(selectedDay.date)}
    />
  );

  return (
    <>
      {error && <Alert variant="danger" className="dashboard-message">{error}</Alert>}

      {/* The row is reversed so the newest day is on the right
      and older months load in on the left when the user scrolls there */}
      <InfiniteScroll
        dataLength={days.length}
        next={loadOlderDays}
        hasMore={hasMore}
        loader={<div className="day-loading">Loading...</div>}
        endMessage={<div className="day-spacer"></div>}
        className="day-scroller"
      >
        <div className="day-spacer"></div>

        {/* Map out each day fetched from the database */}
        {days.map((day) => {
          // Destructure each day's date into year, month and date
          const [year, month, date] = day.date.split('-').map(Number);
          // Get the month's full name (ex: November)
          const monthName = new Date(year, month - 1, date).toLocaleDateString('en-MY', { month: 'long' });
          // If a day is selected, set isSelected to true
          const isSelected = day.date === selectedDate;
          // Set to true for today
          const isToday = day.date === today;

          let columnClass = 'day-column';
          if (isSelected) {
            columnClass += ' selected';
          }
          if (isToday) {
            columnClass += ' today';
          }

          return (
            <div key={day.id} id={`day-${day.date}`} className={columnClass}>
              {/* Draw out each day in a list, and for the selected day, show a differently styled card */}
              {/* If selected, show some extra layouts, like a remaining amount for the day */}
              <div className="day-top d-none d-md-flex">
                {isSelected && <BigRemaining day={day} symbol={symbol} rate={rate} />}
              </div>
              {/* Colour code the remaining amount, red for negative */}
              <div className={'day-amount ' + budgetLevel(day)}>
                {formatMoney(fromMyr(day.remaining, rate), symbol)}
              </div>

              <button type="button" className="day-box" onClick={() => selectDay(day.date)}>
                {date}
              </button>
              <div className={isToday ? 'day-month today-label' : 'day-month'}>{isToday ? 'Today' : monthName}</div>

              {isSelected && <div className="d-none d-md-block w-100">{selectedExpenses}</div>}

              {/* Desktop: other days up to today have a button to open their expenses.
              On mobile, tapping the day shows them in the panel instead */}
              {!isSelected && day.date <= today && (
                <button
                  type="button"
                  className="day-expand d-none d-md-block"
                  onClick={() => setListDate(day.date)}
                  aria-label={`See expenses for ${date} ${monthName}`}
                >
                  <HugeiconsIcon icon={ArrowDown01Icon} size={20} />
                </button>
              )}
            </div>
          );
        })}
      </InfiniteScroll>

      {selectedDay && (
        <div className="day-details-mobile d-md-none">
          <BigRemaining day={selectedDay} symbol={symbol} rate={rate} />
          {selectedExpenses}
        </div>
      )}

      <ForecastBox days={days} today={today} symbol={symbol} rate={rate} />

      {showForm && (
        <ExpenseFormModal
          token={token}
          day={todayRow}
          expense={editingExpense}
          displayCurrency={currency}
          rate={rate}
          symbol={symbol}
          onClose={closeForm}
          onSaved={handleFormSaved}
        />
      )}

      {showIncomeForm && (
        <IncomeFormModal
          token={token}
          day={todayRow}
          displayCurrency={currency}
          rate={rate}
          symbol={symbol}
          onClose={() => setShowIncomeForm(false)}
          onSaved={handleIncomeSaved}
        />
      )}

      {listDay && !showForm && (
        <ExpenseListModal
          token={token}
          day={listDay}
          isToday={listDay.date === today}
          currency={currency}
          rate={rate}
          symbol={symbol}
          onClose={() => setListDate(null)}
          onEdit={openEditForm}
          onChanged={refreshAfterChange}
        />
      )}
    </>
  );
}
