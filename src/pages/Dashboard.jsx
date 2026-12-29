import { useState, useEffect } from 'react';
import { Alert } from 'react-bootstrap';
import { apiFetch, todayString } from '../services/helpers';
import { useAuth } from '../context/AuthContext';
import SetupModal from '../components/SetupModal';
import DayScroller from '../components/DayScroller';
import LoadingCard from '../components/LoadingCard';

export default function Dashboard() {
  const { session } = useAuth();
  const token = session.access_token;

  const [plan, setPlan] = useState(null);
  // The user's currency and its rate, e.g. { default_currency: 'USD', rate: '0.24606', ... }
  const [settings, setSettings] = useState(null);
  // The allowance from the user's last plan, or null for brand new users
  const [previous, setPrevious] = useState(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);

  // Get this month's plan. "2026-10-31" becomes "2026-10-01"
  function fetchPlan() {
    const month = todayString().slice(0, 8) + '01';
    return apiFetch(`/monthly-plans/current?month=${month}`, { token })
      .then((data) => {
        setPlan(data);
        // No plan this month, so check for an earlier one
        if (!data) {
          return apiFetch(`/monthly-plans/previous?month=${month}`, { token }).then(setPrevious);
        }
      })
      .catch((err) => setError(err.message));
  }

  // Get the user's currency and how much of it 1 MYR buys
  function fetchSettings() {
    return apiFetch('/settings', { token })
      .then(setSettings)
      .catch((err) => setError(err.message));
  }

  // Load the plan and the settings together, and stop loading once both are back
  function loadDashboard() {
    return Promise.all([fetchPlan(), fetchSettings()]);
  }

  useEffect(() => {
    loadDashboard().finally(() => setLoading(false));
  }, []);

  return (
    <>
      {loading && (
        <div className="dashboard-message">
          <LoadingCard text="Loading..." />
        </div>
      )}
      {error && <Alert variant="danger" className="dashboard-message">{error}</Alert>}
      {plan && settings && (
        <DayScroller token={token} currency={settings.default_currency} rate={Number(settings.rate)} />
      )}

      {/* If there's no plan for the month yet, show the setup.
          It's only added once loading is done, so it can start with the last allowance filled in.
          When it's done, reload the settings too, since a new user picks their currency during the setup */}
      {!loading && !error && !plan && (
        <SetupModal token={token} previous={previous} onDone={loadDashboard} />
      )}
    </>
  );
}
