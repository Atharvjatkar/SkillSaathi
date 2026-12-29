import React, { useState } from 'react';
import {
  LogIn,
  UserPlus,
  UserCheck,
  Download,
  Trash2,
  LogOut,
  ShieldCheck,
  Loader2,
  ArrowRight,
  AlertTriangle,
} from 'lucide-react';
import { api } from '../api/client.js';

function triggerJsonDownload(data, filename = 'skillsaathi-export.json') {
  const json = JSON.stringify(data, null, 2);
  const blob = new Blob([json], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function formatJoinedDate(createdAt) {
  if (!createdAt) return null;
  const date = new Date(createdAt);
  if (Number.isNaN(date.getTime())) return null;
  return date.toLocaleDateString(undefined, {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  });
}

export default function AuthView({ user, stats, onAuthSuccess, onContinueGuest }) {
  const [tab, setTab] = useState('login'); // 'login' | 'signup'
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [deleteConfirm, setDeleteConfirm] = useState('');
  const [guestResetArmed, setGuestResetArmed] = useState(false);

  const [busyAction, setBusyAction] = useState(null); // 'login' | 'signup' | 'logout' | 'export' | 'delete' | null
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const isBusy = Boolean(busyAction);
  const hasGuestProgress =
    (stats?.totalCourses || 0) > 0 || (stats?.completedLessons || 0) > 0;

  function switchTab(nextTab) {
    setTab(nextTab);
    setError('');
    setNotice('');
  }

  async function handleLogin(e) {
    e.preventDefault();
    setError('');
    setNotice('');
    const trimmedEmail = email.trim();
    if (!trimmedEmail || !password) {
      setError('Please enter both your email and password.');
      return;
    }

    setBusyAction('login');
    try {
      const res = await api.login({ email: trimmedEmail, password });
      setPassword('');
      await onAuthSuccess?.(res);
    } catch (err) {
      setError(err.message || 'Could not log in. Please check your credentials.');
    } finally {
      setBusyAction(null);
    }
  }

  async function handleSignup(e) {
    e.preventDefault();
    setError('');
    setNotice('');
    const trimmedName = name.trim();
    const trimmedEmail = email.trim();

    if (!trimmedName) {
      setError('Please enter your name.');
      return;
    }
    if (!trimmedEmail) {
      setError('Please enter a valid email address.');
      return;
    }
    if (password.length < 8) {
      setError('Password must be at least 8 characters long.');
      return;
    }

    setBusyAction('signup');
    try {
      const res = await api.signup({
        name: trimmedName,
        email: trimmedEmail,
        password,
      });
      setPassword('');
      await onAuthSuccess?.(res);
    } catch (err) {
      setError(err.message || 'Could not create your account.');
    } finally {
      setBusyAction(null);
    }
  }

  async function handleLogout() {
    setError('');
    setNotice('');
    setBusyAction('logout');
    try {
      const res = await api.logout();
      setDeleteConfirm('');
      await onAuthSuccess?.(res);
    } catch (err) {
      setError(err.message || 'Could not log out right now.');
    } finally {
      setBusyAction(null);
    }
  }

  async function handleExportData() {
    setError('');
    setNotice('');
    setBusyAction('export');
    try {
      const data = await api.exportAccountData();
      triggerJsonDownload(data, 'skillsaathi-export.json');
      setNotice('Downloaded skillsaathi-export.json with your learning data.');
    } catch (err) {
      setError(err.message || 'Could not export your data right now.');
    } finally {
      setBusyAction(null);
    }
  }

  async function handleDeleteAccount() {
    if (user && deleteConfirm.trim() !== 'DELETE') {
      setError('Please type DELETE to confirm account deletion.');
      return;
    }
    setError('');
    setNotice('');
    setBusyAction('delete');
    try {
      const res = await api.deleteAccount('DELETE');
      setDeleteConfirm('');
      setGuestResetArmed(false);
      await onAuthSuccess?.(res);
      if (!user) {
        setNotice('Guest session data has been cleared.');
      }
    } catch (err) {
      setError(err.message || 'Could not delete data right now.');
    } finally {
      setBusyAction(null);
    }
  }

  const joinedLabel = formatJoinedDate(user?.createdAt);

  return (
    <div className="max-w-2xl mx-auto space-y-6 pb-10">
      {/* Header */}
      <div className="text-center space-y-2">
        <div className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full bg-yellow border-3 border-ink shadow-[0_3px_0_#17123A] text-xs font-extrabold text-ink">
          <ShieldCheck className="w-4 h-4" />
          <span>{user ? 'Your SkillSaathi Account' : 'Save Your Learning Progress'}</span>
        </div>
        <h1 className="text-3xl sm:text-4xl font-extrabold text-white">
          {user ? `Welcome, ${user.name || 'Learner'}` : 'Log in or Sign up'}
        </h1>
        <p className="text-sm sm:text-base font-semibold text-white/90">
          {user
            ? 'Manage your session, export all learning records, or delete your account.'
            : 'Sync your quests across sessions, or jump straight back in as a guest.'}
        </p>
      </div>

      {/* Inline error / success notices */}
      {error && (
        <div
          role="alert"
          className="tactile-card bg-pink text-white px-4 py-3 text-sm font-extrabold flex items-start gap-2.5"
        >
          <AlertTriangle className="w-5 h-5 shrink-0 mt-0.5" />
          <span>{error}</span>
        </div>
      )}

      {notice && (
        <div
          role="status"
          className="tactile-card bg-green text-ink px-4 py-3 text-sm font-extrabold flex items-start gap-2.5"
        >
          <UserCheck className="w-5 h-5 shrink-0 mt-0.5" />
          <span>{notice}</span>
        </div>
      )}

      {!user ? (
        /* ---------------- GUEST MODE ---------------- */
        <>
          {hasGuestProgress && (
            <div className="tactile-card-lg bg-yellow p-4 sm:p-5 flex items-start gap-3">
              <div className="w-10 h-10 rounded-xl bg-surface border-3 border-ink flex items-center justify-center shrink-0">
                <UserPlus className="w-5 h-5 text-ink" />
              </div>
              <div className="space-y-1">
                <p className="text-sm sm:text-base font-extrabold text-ink">
                  Keep your guest progress!
                </p>
                <p className="text-xs sm:text-sm font-bold text-ink/90">
                  {`You currently have ${stats?.totalCourses || 0} quest(s) and ${
                    stats?.completedLessons || 0
                  } completed lesson(s) in this guest session — signing up keeps all your progress!`}
                </p>
              </div>
            </div>
          )}

          {/* Tabbed Log in / Sign up card */}
          <div className="tactile-card-lg bg-surface p-6 sm:p-8 space-y-6">
            <div className="grid grid-cols-2 gap-3">
              <button
                type="button"
                onClick={() => switchTab('login')}
                disabled={isBusy}
                className={`tactile-btn py-2.5 px-4 text-sm font-extrabold inline-flex items-center justify-center gap-2 cursor-pointer ${
                  tab === 'login' ? 'bg-yellow text-ink' : 'bg-[#F6F7FC] text-muted'
                }`}
              >
                <LogIn className="w-4 h-4" />
                <span>Log in</span>
              </button>
              <button
                type="button"
                onClick={() => switchTab('signup')}
                disabled={isBusy}
                className={`tactile-btn py-2.5 px-4 text-sm font-extrabold inline-flex items-center justify-center gap-2 cursor-pointer ${
                  tab === 'signup' ? 'bg-green text-ink' : 'bg-[#F6F7FC] text-muted'
                }`}
              >
                <UserPlus className="w-4 h-4" />
                <span>Sign up</span>
              </button>
            </div>

            {tab === 'login' ? (
              <form onSubmit={handleLogin} className="space-y-4">
                <div className="space-y-1.5">
                  <label htmlFor="auth-login-email" className="block text-xs font-extrabold uppercase tracking-wide text-muted">
                    Email
                  </label>
                  <input
                    id="auth-login-email"
                    type="email"
                    autoComplete="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="you@example.com"
                    disabled={isBusy}
                    className="tactile-input w-full px-4 py-3 text-sm sm:text-base font-bold text-ink bg-[#F6F7FC] focus:outline-none"
                  />
                </div>

                <div className="space-y-1.5">
                  <label htmlFor="auth-login-password" className="block text-xs font-extrabold uppercase tracking-wide text-muted">
                    Password
                  </label>
                  <input
                    id="auth-login-password"
                    type="password"
                    autoComplete="current-password"
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Enter your password"
                    disabled={isBusy}
                    className="tactile-input w-full px-4 py-3 text-sm sm:text-base font-bold text-ink bg-[#F6F7FC] focus:outline-none"
                  />
                </div>

                <button
                  type="submit"
                  disabled={isBusy}
                  className="tactile-btn w-full py-3 px-5 bg-yellow text-ink text-base font-extrabold inline-flex items-center justify-center gap-2 cursor-pointer"
                >
                  {busyAction === 'login' ? (
                    <>
                      <Loader2 className="w-5 h-5 animate-spin" />
                      <span>Logging in...</span>
                    </>
                  ) : (
                    <>
                      <LogIn className="w-5 h-5" />
                      <span>Log in</span>
                    </>
                  )}
                </button>
              </form>
            ) : (
              <form onSubmit={handleSignup} className="space-y-4">
                <div className="space-y-1.5">
                  <label htmlFor="auth-signup-name" className="block text-xs font-extrabold uppercase tracking-wide text-muted">
                    Name
                  </label>
                  <input
                    id="auth-signup-name"
                    type="text"
                    autoComplete="name"
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="Your full name"
                    disabled={isBusy}
                    className="tactile-input w-full px-4 py-3 text-sm sm:text-base font-bold text-ink bg-[#F6F7FC] focus:outline-none"
                  />
                </div>

                <div className="space-y-1.5">
                  <label htmlFor="auth-signup-email" className="block text-xs font-extrabold uppercase tracking-wide text-muted">
                    Email
                  </label>
                  <input
                    id="auth-signup-email"
                    type="email"
                    autoComplete="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="you@example.com"
                    disabled={isBusy}
                    className="tactile-input w-full px-4 py-3 text-sm sm:text-base font-bold text-ink bg-[#F6F7FC] focus:outline-none"
                  />
                </div>

                <div className="space-y-1.5">
                  <label htmlFor="auth-signup-password" className="block text-xs font-extrabold uppercase tracking-wide text-muted">
                    Password (min 8 characters)
                  </label>
                  <input
                    id="auth-signup-password"
                    type="password"
                    autoComplete="new-password"
                    required
                    minLength={8}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="At least 8 characters"
                    disabled={isBusy}
                    className="tactile-input w-full px-4 py-3 text-sm sm:text-base font-bold text-ink bg-[#F6F7FC] focus:outline-none"
                  />
                </div>

                <button
                  type="submit"
                  disabled={isBusy}
                  className="tactile-btn w-full py-3 px-5 bg-green text-ink text-base font-extrabold inline-flex items-center justify-center gap-2 cursor-pointer"
                >
                  {busyAction === 'signup' ? (
                    <>
                      <Loader2 className="w-5 h-5 animate-spin" />
                      <span>Creating account...</span>
                    </>
                  ) : (
                    <>
                      <UserPlus className="w-5 h-5" />
                      <span>Create account &amp; keep progress</span>
                    </>
                  )}
                </button>
              </form>
            )}
          </div>

          {/* Continue as guest */}
          <div className="flex justify-center">
            <button
              type="button"
              onClick={() => onContinueGuest?.()}
              disabled={isBusy}
              className="tactile-btn bg-sky text-ink px-6 py-3 text-sm sm:text-base font-extrabold inline-flex items-center gap-2 cursor-pointer"
            >
              <span>Continue as guest</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>

          {/* Compact Data & Privacy card for guests */}
          <div className="tactile-card-lg bg-surface p-5 sm:p-6 space-y-4">
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 rounded-xl bg-sky border-3 border-ink flex items-center justify-center shrink-0">
                <ShieldCheck className="w-5 h-5 text-ink" />
              </div>
              <div>
                <h2 className="text-lg font-extrabold text-ink">Data &amp; Privacy</h2>
                <p className="text-xs sm:text-sm font-semibold text-muted">
                  Export your guest session progress as JSON or reset your local session data anytime.
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={handleExportData}
                disabled={isBusy}
                className="tactile-btn bg-sky text-ink px-4 py-2 text-xs sm:text-sm font-extrabold inline-flex items-center gap-2 cursor-pointer"
              >
                {busyAction === 'export' ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <Download className="w-4 h-4" />
                )}
                <span>Export session data</span>
              </button>

              {!guestResetArmed ? (
                <button
                  type="button"
                  onClick={() => setGuestResetArmed(true)}
                  disabled={isBusy}
                  className="tactile-btn bg-pink text-white px-4 py-2 text-xs sm:text-sm font-extrabold inline-flex items-center gap-2 cursor-pointer"
                >
                  <Trash2 className="w-4 h-4" />
                  <span>Reset session data</span>
                </button>
              ) : (
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={handleDeleteAccount}
                    disabled={isBusy}
                    className="tactile-btn bg-pink text-white px-4 py-2 text-xs sm:text-sm font-extrabold inline-flex items-center gap-2 cursor-pointer"
                  >
                    {busyAction === 'delete' ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : (
                      <Trash2 className="w-4 h-4" />
                    )}
                    <span>Confirm reset</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setGuestResetArmed(false)}
                    disabled={isBusy}
                    className="tactile-btn bg-[#F6F7FC] text-ink px-3 py-2 text-xs font-extrabold cursor-pointer"
                  >
                    Cancel
                  </button>
                </div>
              )}
            </div>
          </div>
        </>
      ) : (
        /* ---------------- LOGGED IN MODE ---------------- */
        <>
          {/* Account Hero Card */}
          <div className="tactile-card-lg bg-surface p-6 sm:p-8 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
            <div className="flex items-start gap-4">
              <div className="w-12 h-12 rounded-2xl bg-yellow border-3 border-ink shadow-[0_3px_0_#17123A] flex items-center justify-center shrink-0">
                <UserCheck className="w-6 h-6 text-ink" />
              </div>
              <div className="space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="text-xl sm:text-2xl font-extrabold text-ink">
                    {user.name || 'SkillSaathi Learner'}
                  </h2>
                  <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-green border-2 border-ink text-xs font-extrabold text-ink">
                    Signed in
                  </span>
                </div>
                <p className="text-sm font-bold text-muted">{user.email}</p>
                {joinedLabel && (
                  <p className="text-xs font-semibold text-muted">
                    Member since {joinedLabel}
                  </p>
                )}
              </div>
            </div>

            <button
              type="button"
              onClick={handleLogout}
              disabled={isBusy}
              className="tactile-btn bg-sky text-ink px-4 py-2.5 text-sm font-extrabold inline-flex items-center justify-center gap-2 cursor-pointer shrink-0"
            >
              {busyAction === 'logout' ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>Logging out...</span>
                </>
              ) : (
                <>
                  <LogOut className="w-4 h-4" />
                  <span>Log out</span>
                </>
              )}
            </button>
          </div>

          {/* Export My Data Card */}
          <div className="tactile-card-lg bg-surface p-6 sm:p-7 space-y-4">
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 rounded-xl bg-sky border-3 border-ink flex items-center justify-center shrink-0">
                <Download className="w-5 h-5 text-ink" />
              </div>
              <div className="space-y-1">
                <h2 className="text-lg sm:text-xl font-extrabold text-ink">Export My Data</h2>
                <p className="text-xs sm:text-sm font-semibold text-muted">
                  Download a complete JSON backup including your courses, lessons, quiz history,
                  flashcards, coding submissions, and mock interviews.
                </p>
              </div>
            </div>

            <div>
              <button
                type="button"
                onClick={handleExportData}
                disabled={isBusy}
                className="tactile-btn bg-sky text-ink px-5 py-2.5 text-sm font-extrabold inline-flex items-center gap-2 cursor-pointer"
              >
                {busyAction === 'export' ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>Preparing export...</span>
                  </>
                ) : (
                  <>
                    <Download className="w-4 h-4" />
                    <span>Download skillsaathi-export.json</span>
                  </>
                )}
              </button>
            </div>
          </div>

          {/* Delete Account Danger Zone */}
          <div className="tactile-card-lg bg-surface p-6 sm:p-7 space-y-4 border-ink">
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 rounded-xl bg-pink border-3 border-ink flex items-center justify-center shrink-0">
                <AlertTriangle className="w-5 h-5 text-white" />
              </div>
              <div className="space-y-1">
                <h2 className="text-lg sm:text-xl font-extrabold text-ink">Delete Account</h2>
                <p className="text-xs sm:text-sm font-semibold text-muted">
                  Permanently remove your account and all saved quests, quiz history, flashcards,
                  coding submissions, and mock interviews. This cannot be undone.
                </p>
              </div>
            </div>

            <div className="space-y-3 pt-1">
              <label
                htmlFor="auth-delete-confirm"
                className="block text-xs font-extrabold uppercase tracking-wide text-muted"
              >
                Type <span className="text-ink">DELETE</span> to confirm
              </label>
              <div className="flex flex-col sm:flex-row gap-3">
                <input
                  id="auth-delete-confirm"
                  type="text"
                  value={deleteConfirm}
                  onChange={(e) => setDeleteConfirm(e.target.value)}
                  placeholder="Type DELETE"
                  disabled={isBusy}
                  className="tactile-input flex-1 px-4 py-2.5 text-sm font-extrabold text-ink bg-[#F6F7FC] focus:outline-none"
                />
                <button
                  type="button"
                  onClick={handleDeleteAccount}
                  disabled={isBusy || deleteConfirm.trim() !== 'DELETE'}
                  className="tactile-btn bg-pink text-white px-5 py-2.5 text-sm font-extrabold inline-flex items-center justify-center gap-2 cursor-pointer"
                >
                  {busyAction === 'delete' ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      <span>Deleting...</span>
                    </>
                  ) : (
                    <>
                      <Trash2 className="w-4 h-4" />
                      <span>Delete Account</span>
                    </>
                  )}
                </button>
              </div>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
