import { useEffect, useState } from 'react';
import { parseApiError } from '../api/axios';
import { getSettings, runRemindersNow, sendTestEmail, updateReminders } from '../api/settings';
import Switch from '../components/Switch';
import Toast from '../components/Toast';
import { useAuth } from '../context/AuthContext';
import { useNotice } from '../hooks/useNotice';

const LEAD_OPTIONS = [2, 6, 12, 24, 48, 72];

const hourLabel = (h) => (h === 24 ? '1 day' : h === 48 ? '2 days' : h === 72 ? '3 days' : `${h} hours`);
const clock = (hour) => `${((hour + 11) % 12) + 1}:00 ${hour < 12 ? 'am' : 'pm'}`;

export default function Settings() {
  const { user } = useAuth();
  const [settings, setSettings] = useState(null);
  const [draft, setDraft] = useState(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState('');
  const [notice, notify] = useNotice(5000);

  useEffect(() => {
    const controller = new AbortController();
    getSettings(controller.signal)
      .then((data) => {
        setSettings(data);
        setDraft(data.reminders);
      })
      .catch((err) => {
        if (err.code !== 'ERR_CANCELED') setError(parseApiError(err).message);
      });
    return () => controller.abort();
  }, []);

  const dirty = settings && JSON.stringify(draft) !== JSON.stringify(settings.reminders);
  const change = (patch) => setDraft((d) => ({ ...d, ...patch }));

  const run = async (name, action, onDone) => {
    setBusy(name);
    try {
      onDone(await action());
    } catch (err) {
      notify(parseApiError(err).message, 'error');
    } finally {
      setBusy('');
    }
  };

  const save = () =>
    run('save', () => updateReminders(draft), (data) => {
      setSettings(data);
      setDraft(data.reminders);
      notify('Settings saved');
    });

  const sendTest = () => run('test', sendTestEmail, (data) => notify(`Test email sent to ${data.sentTo}`));

  const sendNow = () =>
    run('now', runRemindersNow, (data) => {
      if (data.emails === 0) notify('Nothing is due right now');
      else notify(`Email sent: ${data.interviews} interview${data.interviews === 1 ? '' : 's'}, ${data.followUps} follow-up${data.followUps === 1 ? '' : 's'}`);
    });

  return (
    <>
      <div className="flex flex-col gap-g-xs">
        <h1 className="text-headline-lg-m lg:text-headline-lg">Settings</h1>
        <p className="text-body-md text-ink-variant">Choose how Cadence reminds you about interviews and follow-ups.</p>
      </div>

      {error && (
        <div role="alert" className="card px-g-lg py-g-md text-body-md text-error">{error}</div>
      )}

      {!settings && !error && (
        <div className="card h-64 animate-pulse" aria-hidden="true" />
      )}

      {settings && draft && (
        <div className="grid items-start gap-g-lg xl:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
          <section className="card flex flex-col gap-g-lg p-g-lg" aria-labelledby="reminders-heading">
            <h2 id="reminders-heading" className="text-title-lg text-ink">Email reminders</h2>

            {!settings.emailConfigured && (
              <div role="note" className="flex items-start gap-g-sm rounded border border-warning/40 bg-warning-container/30 p-g-md text-body-md text-warning-on">
                <span className="icon" aria-hidden="true">info</span>
                <span>
                  Email is not set up on the server yet, so no reminders are sent. Add the SMTP settings to <code className="font-mono">server/.env</code> and restart the server. The README explains how.
                </span>
              </div>
            )}
            {settings.emailConfigured && !settings.remindersEnabledOnServer && (
              <div role="note" className="rounded border border-warning/40 bg-warning-container/30 p-g-md text-body-md text-warning-on">
                Scheduled reminders are switched off on the server (REMINDERS_ENABLED=false). You can still send them manually below.
              </div>
            )}

            <Switch
              label="Send me email reminders"
              description={`Sent to ${user?.email}`}
              checked={draft.enabled}
              onChange={(enabled) => change({ enabled })}
            />

            <div className="flex flex-col gap-g-lg border-t border-outline-variant/50 pt-g-lg">
              <Switch
                label="Interview reminders"
                description="An email shortly before each scheduled interview."
                checked={draft.interviews}
                disabled={!draft.enabled}
                onChange={(interviews) => change({ interviews })}
              />
              {draft.enabled && draft.interviews && (
                <label className="flex items-center gap-g-md text-body-md text-ink-variant">
                  Remind me
                  <select
                    value={draft.interviewLeadHours}
                    onChange={(e) => change({ interviewLeadHours: Number(e.target.value) })}
                    className="rounded border border-outline-variant bg-surface-low px-g-md py-2 text-body-md text-ink"
                  >
                    {LEAD_OPTIONS.map((h) => <option key={h} value={h}>{hourLabel(h)}</option>)}
                  </select>
                  before
                </label>
              )}

              <Switch
                label="Follow-up reminders"
                description={`When a follow-up date arrives, you get an email from ${clock(settings.followUpHour)} (${settings.timeZone}).`}
                checked={draft.followUps}
                disabled={!draft.enabled}
                onChange={(followUps) => change({ followUps })}
              />
            </div>

            <div className="flex flex-wrap items-center gap-g-sm border-t border-outline-variant/50 pt-g-lg">
              <button type="button" className="btn-primary" onClick={save} disabled={!dirty || busy === 'save'}>
                {busy === 'save' ? 'Saving' : 'Save changes'}
              </button>
              {dirty && (
                <button type="button" onClick={() => setDraft(settings.reminders)} className="rounded px-g-md py-3 text-label-lg text-ink-variant hover:bg-surface-container">
                  Discard
                </button>
              )}
            </div>
          </section>

          <div className="flex flex-col gap-g-lg">
            <section className="card flex flex-col gap-g-md p-g-lg" aria-labelledby="try-heading">
              <h2 id="try-heading" className="text-title-lg text-ink">Try it</h2>
              <p className="text-body-md text-ink-variant">Check that email works without waiting for the next reminder.</p>
              <div className="flex flex-col items-start gap-g-sm">
                <button
                  type="button"
                  onClick={sendTest}
                  disabled={!settings.emailConfigured || busy === 'test'}
                  className="rounded border border-outline-variant px-g-md py-3 text-label-lg text-ink transition-colors duration-state hover:bg-surface-container disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {busy === 'test' ? 'Sending' : 'Send a test email'}
                </button>
                <button
                  type="button"
                  onClick={sendNow}
                  disabled={!settings.emailConfigured || dirty || busy === 'now'}
                  className="rounded border border-outline-variant px-g-md py-3 text-label-lg text-ink transition-colors duration-state hover:bg-surface-container disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {busy === 'now' ? 'Checking' : 'Send my due reminders now'}
                </button>
                {dirty && <p className="text-body-sm text-outline">Save your changes first.</p>}
              </div>
            </section>

            <section className="card flex flex-col gap-g-md p-g-lg" aria-labelledby="account-heading">
              <h2 id="account-heading" className="text-title-lg text-ink">Account</h2>
              <dl className="flex flex-col gap-g-sm text-body-md">
                <div>
                  <dt className="text-body-sm text-outline">Name</dt>
                  <dd className="text-ink">{user?.name}</dd>
                </div>
                <div>
                  <dt className="text-body-sm text-outline">Email</dt>
                  <dd className="break-all text-ink">{user?.email}</dd>
                </div>
              </dl>
            </section>
          </div>
        </div>
      )}
      <Toast notice={notice} />
    </>
  );
}
