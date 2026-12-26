import { useState, useEffect } from 'react';
import { Modal, Button, Form, Accordion, Row, Col, Alert } from 'react-bootstrap';
import InfiniteScroll from 'react-infinite-scroll-component';
import { useAuth } from '../context/AuthContext';
import { apiFetch } from '../services/helpers';
import LoadingCard from './LoadingCard';
import './InsightsModal.css';

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
// Controls how many logs at a time to display
const PAGE_SIZE = 4;

// Returns date as YYYY-MM-DD, e.g. (2026, 11, 5) gives "2026-12-05"
// Need to add 1 before each month since they start at 0 in javascript
function toDateString(year, month, day){
    const monthText = String(month + 1).padStart(2, '0');
    const dayText = String(day).padStart(2, '0');
    return `${year}-${monthText}-${dayText}`;
}

// Returns how many days a month has
// Day 0 of the next month is the last day of this month, e.g. (2026, 10) gives 30 for November
function daysInMonth(year, month){
    return new Date(year, month + 1, 0).getDate();
}

// Creates the log for one week of a month
function makeWeekLog(year, month, week){
    const lastDay = Math.min(week * 7, daysInMonth(year, month));
    return {
        year: year,
        month: month,
        week: week,
        label: `${MONTHS[month]} ${year} - Week ${week}`,
        start: toDateString(year, month, (week - 1) * 7 + 1),
        end: toDateString(year, month, lastDay)
    };
}

// Creates the log for a whole month
function makeMonthLog(year, month){
    return {
        year: year,
        month: month,
        week: null,
        label: `${MONTHS[month]} ${year}`,
        start: toDateString(year, month, 1),
        end: toDateString(year, month, daysInMonth(year, month))
    };
}

// Creates the newest log for today, can be either weekly or monthly depending on the required period
function firstLog(period){
    const today = new Date();
    const year = today.getFullYear();
    const month = today.getMonth();

    if (period === 'week'){
        return makeWeekLog(year, month, Math.ceil(today.getDate() / 7));
    }
    return makeMonthLog(year, month);
}

// Creates the log that comes right before the given one
// If it's Week 1, go back to the last week of the previous month, and go back a year when the month goes before January
function olderLog(period, log){
    if (period === 'week' && log.week > 1){
        return makeWeekLog(log.year, log.month, log.week - 1);
    }

    let year = log.year;
    let month = log.month - 1;
    if (month < 0){
        month = 11;
        year = year - 1;
    }

    if (period === 'week'){
        return makeWeekLog(year, month, Math.ceil(daysInMonth(year, month) / 7));
    }
    return makeMonthLog(year, month);
}

// Creates the next page of logs, going back in time from lastLog
// Starts from the current week or month when lastLog is null, and stops at any log that ended before the user signed up
function buildOlderLogs(period, lastLog, signupDate){
    const logs = [];
    let current = lastLog;

    for (let i = 0; i < PAGE_SIZE; i++){
        if (current === null){
            current = firstLog(period);
        } else {
            current = olderLog(period, current);
        }

        if (current.end < signupDate){
            break;
        }
        logs.push(current);
    }

    return logs;
}

// The box for showing "Good Progress", "Criticism" and "What to Improve" lists
function InsightBox({ title, items }){
    return(
        <div className="insight-box">
            <h3 className="insight-box-title">{title}</h3>
            {items.length === 0 && <p className="insight-empty">No insight yet</p>}
            {items.length > 0 && (
                <ul>
                    {items.map((item, index) => (
                        <li key={index}>{item}</li>
                    ))}
                </ul>
            )}
        </div>
    )
}

// Builds the URL to fetch the saved insights for a page of logs
function insightsPath(period, logs){
    const newest = logs[0].start;
    const oldest = logs[logs.length - 1].start;
    return `/ai-insights?period=${period}&from=${oldest}&to=${newest}`;
}

// Insight weekly/monthly log dropdown component
function InsightLog({ label, eventKey, insight, generating, disabled, error, onGenerate }){
    let goodProgress = [];
    let criticism = [];
    let toImprove = [];
    if (insight){
        goodProgress = insight.content.good_progress;
        criticism = insight.content.criticism;
        toImprove = insight.content.what_to_improve;
    }

    return(
        <Accordion.Item eventKey={eventKey}>
            <Accordion.Header>{label}</Accordion.Header>
            <Accordion.Body>
                <Row className="g-2">
                    <Col xs={12} md={4}>
                        <InsightBox title="Good Progress" items={goodProgress} />
                    </Col>
                    <Col xs={12} md={4}>
                        <InsightBox title="Criticism" items={criticism} />
                    </Col>
                    <Col xs={12} md={4}>
                        <InsightBox title="What to Improve" items={toImprove} />
                    </Col>
                </Row>
                {error && <Alert variant="danger" className="mt-3 mb-0">{error}</Alert>}
                <div className="d-flex justify-content-end mt-3">
                    <Button onClick={onGenerate} disabled={disabled}>
                        {generating ? 'Generating...' : 'Generate Insight'}
                    </Button>
                </div>
            </Accordion.Body>
        </Accordion.Item>
    )
}

// Asks the user to allow their spending to be sent to Groq before any insights are shown
function ConsentPrompt({ saving, onAgree, onDecline }){
    return(
        <div className="insight-consent">
            <h3 className="insight-box-title">Allow AI insights?</h3>
            <p>
                To write your insights, Auron sends your spending for the chosen week or month to Groq, which is an AI service.
                This includes amounts, categories and expense names. Your email and account details are not sent.
            </p>
            <p>You only need to agree once.</p>
            <div className="d-flex justify-content-end gap-2">
                <Button variant="secondary" onClick={onDecline}>Not now</Button>
                <Button onClick={onAgree} disabled={saving}>
                    {saving ? 'Saving...' : 'I agree'}
                </Button>
            </div>
        </div>
    )
}

export default function InsightsModal({show, onClose}){
    const { session, user } = useAuth();
    const token = session.access_token;
    const signupDate = user.created_at.slice(0, 10);

    const [loading, setLoading] = useState(true);
    const [consentedAt, setConsentedAt] = useState(null);
    const [savingConsent, setSavingConsent] = useState(false);
    const [error, setError] = useState('');

    const [period, setPeriod] = useState('week');
    const [logs, setLogs] = useState(buildOlderLogs('week', null, signupDate));
    const [hasMore, setHasMore] = useState(logs.length === PAGE_SIZE);
    const [insights, setInsights] = useState([]);
    const [loadingLogs, setLoadingLogs] = useState(false);
    const [generatingStart, setGeneratingStart] = useState('');
    const [generateErrorStart, setGenerateErrorStart] = useState('');
    const [generateError, setGenerateError] = useState('');

    // When the modal opens, check if the user has consented to AI insights
    // If they have, also fetch the saved insights for the first page of weekly logs
    useEffect(() => {
        const firstLogs = buildOlderLogs('week', null, signupDate);
        apiFetch('/ai-consent', { token: token })
            .then((data) => {
                setConsentedAt(data.ai_consent_at);
                if (data.ai_consent_at !== null){
                    return apiFetch(insightsPath('week', firstLogs), { token: token })
                        .then((rows) => setInsights(rows));
                }
            })
            .catch((err) => setError(err.message))
            .finally(() => setLoading(false));
    }, [token, signupDate]);

    // Save the user's consent, which swaps the consent prompt for the logs
    function handleAgree(){
        setSavingConsent(true);
        setError('');
        apiFetch('/ai-consent', { method: 'POST', token: token })
            .then((data) => setConsentedAt(data.ai_consent_at))
            .catch((err) => setError(err.message))
            .finally(() => setSavingConsent(false));
    }

    // Called by InfiniteScroll when the user scrolls near the bottom
    // Fetches the next page's insights first, then adds the logs and insights together
    function loadMoreLogs(){
        const lastLog = logs[logs.length - 1];
        const olderLogs = buildOlderLogs(period, lastLog, signupDate);
        if (olderLogs.length === 0){
            setHasMore(false);
            return;
        }

        apiFetch(insightsPath(period, olderLogs), { token: token })
            .then((rows) => {
                setLogs(logs.concat(olderLogs));
                setInsights(insights.concat(rows));
                if (olderLogs.length < PAGE_SIZE){
                    setHasMore(false);
                }
            })
            .catch((err) => setError(err.message));
    }

    // Switch between weekly and monthly logs when the toggle is flipped
    function handlePeriodChange(event){
        let newPeriod = 'week';
        if (event.target.checked){
            newPeriod = 'month';
        }

        const firstLogs = buildOlderLogs(newPeriod, null, signupDate);
        setPeriod(newPeriod);
        setLoadingLogs(true);
        setError('');

        apiFetch(insightsPath(newPeriod, firstLogs), { token: token })
            .then((rows) => {
                setLogs(firstLogs);
                setInsights(rows);
                setHasMore(firstLogs.length === PAGE_SIZE);
            })
            .catch((err) => setError(err.message))
            .finally(() => setLoadingLogs(false));
    }

    // Find the saved insight that belongs to a log by matching their start dates
    // Gives undefined if the log has no insight yet
    function findInsight(log){
        return insights.find((insight) => insight.period_start === log.start);
    }

    // Ask the backend to generate an insight for a log with Groq
    // The new insight replaces any old one for the same log
    function handleGenerate(log){
        setGeneratingStart(log.start);
        setGenerateErrorStart('');
        setGenerateError('');

        apiFetch('/ai-insights', {
            method: 'POST',
            token: token,
            body: { period: period, start: log.start, end: log.end }
        })
            .then((newInsight) => {
                setInsights((current) => current
                    .filter((insight) => insight.period_start !== newInsight.period_start)
                    .concat([newInsight]));
            })
            .catch((err) => {
                setGenerateErrorStart(log.start);
                setGenerateError(err.message);
            })
            .finally(() => setGeneratingStart(''));
    }

    return(
        <Modal show={show} onHide={onClose} centered backdrop="static" size="lg" scrollable data-bs-theme="dark">
            <Modal.Header closeButton>
                <Modal.Title className="expense-title">Spending Insights</Modal.Title>
            </Modal.Header>
            <Modal.Body id="insightsScrollArea">
                {error && <Alert variant="danger">{error}</Alert>}

                {loading && <LoadingCard text="Loading insights..." />}

                {!loading && consentedAt === null && (
                    <ConsentPrompt saving={savingConsent} onAgree={handleAgree} onDecline={onClose} />
                )}

                {!loading && consentedAt !== null && (
                    <>
                        <div className="insight-toggle">
                            <label htmlFor="insightPeriod">Weekly</label>
                            <Form.Check
                                type="switch"
                                id="insightPeriod"
                                aria-label="Show monthly insights"
                                checked={period === 'month'}
                                onChange={handlePeriodChange}
                            />
                            <label htmlFor="insightPeriod">Monthly</label>
                        </div>

                        {loadingLogs && <LoadingCard text="Loading logs..." />}

                        {!loadingLogs && (
                            <InfiniteScroll
                                dataLength={logs.length}
                                next={loadMoreLogs}
                                hasMore={hasMore}
                                loader={<p className="insight-empty mt-3">Loading...</p>}
                                scrollableTarget="insightsScrollArea"
                            >
                                <Accordion defaultActiveKey="0" className="insight-accordion">
                                    {logs.map((log, index) => (
                                        <InsightLog
                                            key={log.start}
                                            label={log.label}
                                            eventKey={String(index)}
                                            insight={findInsight(log)}
                                            generating={generatingStart === log.start}
                                            disabled={generatingStart !== ''}
                                            error={generateErrorStart === log.start ? generateError : ''}
                                            onGenerate={() => handleGenerate(log)}
                                        />
                                    ))}
                                </Accordion>
                            </InfiniteScroll>
                        )}
                    </>
                )}
            </Modal.Body>
        </Modal>
    )
}
