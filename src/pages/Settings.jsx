import { useState, useEffect } from 'react';
import { Alert, Button, Col, Form, Modal, Row } from 'react-bootstrap';
import { useNavigate } from 'react-router-dom';
import { apiFetch } from '../services/helpers';
import { useAuth } from '../context/AuthContext';
import { CURRENCIES } from '../services/currencies';
import LoadingCard from '../components/LoadingCard';
import './Settings.css';

// Asks the user to confirm before their account is reset
function ResetModal({ resetting, error, onCancel, onConfirm }) {
  return (
    <Modal show onHide={onCancel} backdrop="static" keyboard={false} centered data-bs-theme="dark">
      <Modal.Header closeButton={!resetting}>
        <Modal.Title>Reset your account?</Modal.Title>
      </Modal.Header>
      <Modal.Body>
        <p>WARNING: This will <b>permanently delete</b>:</p>
        <ul>
          <li>Every monthly plan and daily budget</li>
          <li>Every expense and income</li>
          <li>Every AI insight</li>
          <li>Your current and highest streaks</li>
        </ul>
        <p className="mb-3">This process cannot be undone. Once reset, you'll have to go through the initial setup to continue using Auron.</p>
        <p>Are you sure you still want to proceed?</p>
        {error && <Alert variant="danger" className="mt-3 mb-0 py-2">{error}</Alert>}
      </Modal.Body>
      <Modal.Footer>
        <Button variant="secondary" onClick={onCancel} disabled={resetting}>
          Cancel
        </Button>
        <Button variant="danger" onClick={onConfirm} disabled={resetting}>
          {resetting ? 'Resetting...' : 'Yes, reset'}
        </Button>
      </Modal.Footer>
    </Modal>
  );
}

export default function Settings() {
  const { session } = useAuth();
  const token = session.access_token;
  const navigate = useNavigate();

  const [currency, setCurrency] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [showReset, setShowReset] = useState(false);
  const [resetting, setResetting] = useState(false);
  const [resetError, setResetError] = useState('');

  // Load the user's current currency when the page opens
  useEffect(() => {
    apiFetch('/settings', { token })
      .then((data) => setCurrency(data.default_currency))
      .catch((err) => setError(err.message))
      .finally(() => setLoading(false));
  }, [token]);

  // Pick a different currency in the dropdown
  function handleCurrencyChange(e) {
    setCurrency(e.target.value);
    // Hide the old "updated" message until the new choice is saved
    setSaved(false);
  }

  // Save the picked currency
  function handleSave(e) {
    // Stop the form from reloading the page
    e.preventDefault();
    setError('');
    setSaving(true);

    apiFetch('/settings', { method: 'PATCH', token, body: { default_currency: currency } })
      .then(() => setSaved(true))
      .catch((err) => setError(err.message))
      .finally(() => setSaving(false));
  }

  // Close the reset modal and clear any error from a failed try
  function closeReset() {
    setShowReset(false);
    setResetError('');
  }

  // Reset the account, then go to the dashboard, where the new user setup opens
  function handleReset() {
    setResetError('');
    setResetting(true);

    apiFetch('/reset', { method: 'POST', token })
      .then(() => navigate('/'))
      .catch((err) => {
        setResetError(err.message);
        setResetting(false);
      });
  }

  return (
    <>
      <h1 className="settings-title">Settings</h1>
      {loading && <LoadingCard text="Loading settings..." />}

      {!loading && (
        <Row className="g-3">
          <Col xs={12} lg={6}>
            <Form className="settings-card" onSubmit={handleSave}>
              <h2 className="settings-card-title">Currency</h2>
              <p className="settings-card-text">Select the currency you prefer to use in Auron.</p>

              <Form.Group controlId="settingsCurrency">
                <Form.Label className="visually-hidden">Currency</Form.Label>
                <Form.Select value={currency} onChange={handleCurrencyChange}>
                  {CURRENCIES.map((c) => (
                    <option key={c.code} value={c.code}>
                      {c.code} - {c.name}
                    </option>
                  ))}
                </Form.Select>
              </Form.Group>

              {error && <Alert variant="danger" className="mt-3 mb-0 py-2">{error}</Alert>}
              {saved && <Alert variant="success" className="mt-3 mb-0 py-2">Currency updated</Alert>}

              <Button type="submit" className="mt-3" disabled={saving}>
                {saving ? 'Saving...' : 'Save'}
              </Button>
            </Form>
          </Col>

          <Col xs={12} lg={6}>
            <div className="settings-card settings-card-danger">
              <h2 className="settings-card-title">Reset account</h2>
              <p className="settings-card-text">
                WARNING: This will reset your account and restart setup.
              </p>
              <Button variant="btn btn-danger" onClick={() => setShowReset(true)}>
                Reset account
              </Button>
            </div>
          </Col>
        </Row>
      )}

      {showReset && (
        <ResetModal resetting={resetting} error={resetError} onCancel={closeReset} onConfirm={handleReset} />
      )}
    </>
  );
}
