import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  CheckCircle2,
  Circle,
  Flame,
  Plus,
  Trash2,
  LogOut,
  BookOpen,
  ListTodo,
  LayoutDashboard,
  Clock,
  Lock,
  Unlock,
  UserCheck,
  Sparkles,
  FileText,
  ChevronRight,
  RefreshCw,
} from 'lucide-react';

const SUPABASE_URL = 'https://vawxhvhynjhkpaqlsfpv.supabase.co';
const SUPABASE_ANON_KEY = 'sb_publishable_LGIYido_7c6TTG7b-v-CRw_XhHie6dE';

const USER_ACCOUNTS = {
  kartick: {
    key: 'kartick',
    displayName: 'Kartick',
    email: 'kartickdas0311@gmail.com',
  },
  tisha: {
    key: 'tisha',
    displayName: 'Tisha',
    email: 'tishakahar03@gmail.com',
  },
};

const DEFAULT_HABITS = [
  { id: 'h-1', title: 'Morning Focus & Routine', category: 'Discipline' },
  { id: 'h-2', title: 'Deep Study / Skill Practice', category: 'Growth' },
  { id: 'h-3', title: 'Physical Movement / Walk', category: 'Health' },
  { id: 'h-4', title: 'Night Reflection & Next-Day Plan', category: 'Mindset' },
];

function getTodayString() {
  const now = new Date();
  const offset = now.getTimezoneOffset() * 60000;
  return new Date(now.getTime() - offset).toISOString().slice(0, 10);
}

async function supabaseAuthSignIn(email, password) {
  const res = await fetch(`${SUPABASE_URL}/auth/v1/token?grant_type=password`, {
    method: 'POST',
    headers: {
      apikey: SUPABASE_ANON_KEY,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ email, password }),
  });
  const data = await res.json();
  if (!res.ok) {
    throw new Error(data.error_description || data.msg || 'Invalid email or password');
  }
  return data;
}

async function supabaseRestRequest(path, accessToken, options = {}) {
  const res = await fetch(`${SUPABASE_URL}/rest/v1/${path}`, {
    ...options,
    headers: {
      apikey: SUPABASE_ANON_KEY,
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json',
      Prefer: 'return=representation',
      ...(options.headers || {}),
    },
  });
  const text = await res.text();
  if (!res.ok) {
    let message = text || `HTTP ${res.status}`;
    try {
      const parsed = JSON.parse(text);
      message = parsed.message || parsed.error || message;
    } catch {
      // keep raw text
    }
    throw new Error(message);
  }
  return text ? JSON.parse(text) : null;
}

function resolveUserRole(email) {
  const normalized = (email || '').trim().toLowerCase();
  if (normalized === USER_ACCOUNTS.kartick.email.toLowerCase()) return 'kartick';
  if (normalized === USER_ACCOUNTS.tisha.email.toLowerCase()) return 'tisha';
  return null;
}

export default function App() {
  const [session, setSession] = useState(() => {
    try {
      const saved = localStorage.getItem('dp_os_session_v2');
      return saved ? JSON.parse(saved) : null;
    } catch {
      return null;
    }
  });

  const [emailInput, setEmailInput] = useState('kartickdas0311@gmail.com');
  const [passwordInput, setPasswordInput] = useState('');
  const [authLoading, setAuthLoading] = useState(false);
  const [authError, setAuthError] = useState('');

  const [activeTab, setActiveTab] = useState('dashboard');
  const [syncStatus, setSyncStatus] = useState('Connecting...');
  const [syncError, setSyncError] = useState('');

  const [habits, setHabits] = useState([]);
  const [tasks, setTasks] = useState([]);
  const [studyLogs, setStudyLogs] = useState([]);

  const [newHabitTitle, setNewHabitTitle] = useState('');
  const [newHabitCategory, setNewHabitCategory] = useState('Routine');

  const [newTaskTitle, setNewTaskTitle] = useState('');
  const [newTaskNotes, setNewTaskNotes] = useState('');
  const [taskFilter, setTaskFilter] = useState('all');

  const [studySubject, setStudySubject] = useState('');
  const [studyTopic, setStudyTopic] = useState('');
  const [studyMinutes, setStudyMinutes] = useState('45');

  const activeRole = useMemo(() => {
    if (!session?.user?.email) return null;
    return resolveUserRole(session.user.email);
  }, [session]);

  const currentUser = activeRole ? USER_ACCOUNTS[activeRole] : null;
  const partnerUser =
    activeRole === 'kartick' ? USER_ACCOUNTS.tisha : USER_ACCOUNTS.kartick;

  const loadCloudData = useCallback(
    async (silent = false) => {
      if (!session?.access_token) return;
      if (!silent) setSyncStatus('Syncing...');

      try {
        let habitRows = await supabaseRestRequest(
          'habits?select=*&order=created_at.asc',
          session.access_token
        );

        // Seed default habits into Supabase once if table is empty
        if (Array.isArray(habitRows) && habitRows.length === 0) {
          await supabaseRestRequest('habits?on_conflict=id', session.access_token, {
            method: 'POST',
            headers: {
              Prefer: 'resolution=ignore-duplicates,return=representation',
            },
            body: JSON.stringify(
              DEFAULT_HABITS.map((h) => ({
                id: h.id,
                title: h.title,
                category: h.category,
                created_by: session.user?.id || null,
              }))
            ),
          });
          habitRows = await supabaseRestRequest(
            'habits?select=*&order=created_at.asc',
            session.access_token
          );
        }

        const today = getTodayString();
        const [logRows, taskRows, studyRows] = await Promise.all([
          supabaseRestRequest(
            `habit_logs?select=*&log_date=eq.${today}`,
            session.access_token
          ),
          supabaseRestRequest(
            'daily_tasks?select=*&order=created_at.desc',
            session.access_token
          ),
          supabaseRestRequest(
            'study_logs?select=*&order=created_at.desc',
            session.access_token
          ),
        ]);

        const logsByHabit = new Map();
        if (Array.isArray(logRows)) {
          for (const item of logRows) {
            logsByHabit.set(item.habit_id, item);
          }
        }

        setHabits(
          (habitRows || []).map((h) => {
            const log = logsByHabit.get(h.id);
            return {
              id: h.id,
              title: h.title,
              category: h.category || 'Routine',
              kartickDone: Boolean(log?.kartick_done),
              tishaDone: Boolean(log?.tisha_done),
              kartickNote: log?.kartick_note || '',
              tishaNote: log?.tisha_note || '',
            };
          })
        );

        setTasks(
          (taskRows || []).map((t) => ({
            id: t.id,
            title: t.title,
            owner: t.owner_role === 'tisha' ? 'tisha' : 'kartick',
            completed: Boolean(t.is_completed),
            notes: t.notes || '',
          }))
        );

        setStudyLogs(
          (studyRows || []).map((s) => ({
            id: s.id,
            owner: s.owner_role === 'tisha' ? 'tisha' : 'kartick',
            subject: s.subject || 'Study',
            topic: s.topic || '',
            minutes: Number(s.minutes) || 0,
            date: s.study_date || today,
          }))
        );

        setSyncStatus('Synced with Supabase');
        setSyncError('');
      } catch (err) {
        const msg = err.message || 'Sync error';
        setSyncStatus('Sync Error');
        setSyncError(msg);
        if (msg.toLowerCase().includes('jwt')) {
          localStorage.removeItem('dp_os_session_v2');
          setSession(null);
          setAuthError('Session expired. Please sign in again.');
        }
      }
    },
    [session]
  );

  useEffect(() => {
    if (!session?.access_token) return;
    loadCloudData(false);

    // Poll every 5 seconds for live updates across devices
    const interval = setInterval(() => {
      loadCloudData(true);
    }, 5000);

    return () => clearInterval(interval);
  }, [session, loadCloudData]);

  async function handleLogin(e) {
    e.preventDefault();
    setAuthError('');
    setAuthLoading(true);
    try {
      const role = resolveUserRole(emailInput);
      if (!role) {
        throw new Error(
          'Use Kartick (kartickdas0311@gmail.com) or Tisha (tishakahar03@gmail.com).'
        );
      }
      const authData = await supabaseAuthSignIn(emailInput.trim(), passwordInput);
      localStorage.setItem('dp_os_session_v2', JSON.stringify(authData));
      setSession(authData);
      setPasswordInput('');
    } catch (err) {
      setAuthError(err.message || 'Sign in failed');
    } finally {
      setAuthLoading(false);
    }
  }

  function handleLogout() {
    localStorage.removeItem('dp_os_session_v2');
    setSession(null);
    setActiveTab('dashboard');
  }

  async function persistHabitLog(habit) {
    if (!session?.access_token) return;
    setSyncStatus('Saving...');
    try {
      const today = getTodayString();
      const existing = await supabaseRestRequest(
        `habit_logs?select=id&habit_id=eq.${encodeURIComponent(habit.id)}&log_date=eq.${today}`,
        session.access_token
      );

      if (Array.isArray(existing) && existing.length > 0) {
        await supabaseRestRequest(
          `habit_logs?habit_id=eq.${encodeURIComponent(habit.id)}&log_date=eq.${today}`,
          session.access_token,
          {
            method: 'PATCH',
            body: JSON.stringify({
              kartick_done: habit.kartickDone,
              tisha_done: habit.tishaDone,
              kartick_note: habit.kartickNote,
              tisha_note: habit.tishaNote,
              updated_at: new Date().toISOString(),
            }),
          }
        );
      } else {
        await supabaseRestRequest('habit_logs', session.access_token, {
          method: 'POST',
          body: JSON.stringify({
            habit_id: habit.id,
            log_date: today,
            kartick_done: habit.kartickDone,
            tisha_done: habit.tishaDone,
            kartick_note: habit.kartickNote,
            tisha_note: habit.tishaNote,
          }),
        });
      }

      setSyncStatus('Synced with Supabase');
      setSyncError('');
    } catch (err) {
      setSyncStatus('Save Failed');
      setSyncError(err.message || 'Could not save habit');
    }
  }

  async function toggleHabit(habitId) {
    if (!activeRole) return;
    let updatedHabit = null;
    setHabits((prev) =>
      prev.map((h) => {
        if (h.id !== habitId) return h;
        const next = {
          ...h,
          kartickDone: activeRole === 'kartick' ? !h.kartickDone : h.kartickDone,
          tishaDone: activeRole === 'tisha' ? !h.tishaDone : h.tishaDone,
        };
        updatedHabit = next;
        return next;
      })
    );
    if (updatedHabit) {
      await persistHabitLog(updatedHabit);
    }
  }

  function handleNoteChange(habitId, value) {
    if (!activeRole) return;
    setHabits((prev) =>
      prev.map((h) => {
        if (h.id !== habitId) return h;
        return {
          ...h,
          kartickNote: activeRole === 'kartick' ? value : h.kartickNote,
          tishaNote: activeRole === 'tisha' ? value : h.tishaNote,
        };
      })
    );
  }

  async function saveHabitNoteOnBlur(habitId) {
    const target = habits.find((h) => h.id === habitId);
    if (target) {
      await persistHabitLog(target);
    }
  }

  async function addHabit(e) {
    e.preventDefault();
    if (!activeRole || !newHabitTitle.trim()) return;
    const created = {
      id: `h-${Date.now()}`,
      title: newHabitTitle.trim(),
      category: newHabitCategory.trim() || 'Routine',
      kartickDone: false,
      tishaDone: false,
      kartickNote: '',
      tishaNote: '',
    };
    setHabits((prev) => [...prev, created]);
    setNewHabitTitle('');
    setSyncStatus('Saving...');

    try {
      await supabaseRestRequest('habits', session.access_token, {
        method: 'POST',
        body: JSON.stringify({
          id: created.id,
          title: created.title,
          category: created.category,
          created_by: session.user?.id || null,
        }),
      });
      setSyncStatus('Synced with Supabase');
      setSyncError('');
    } catch (err) {
      setSyncStatus('Save Failed');
      setSyncError(err.message || 'Could not add habit');
    }
  }

  async function addTask(e) {
    e.preventDefault();
    if (!activeRole || !newTaskTitle.trim()) return;
    const item = {
      id: `t-${Date.now()}`,
      title: newTaskTitle.trim(),
      owner: activeRole,
      completed: false,
      notes: newTaskNotes.trim(),
    };
    setTasks((prev) => [item, ...prev]);
    setNewTaskTitle('');
    setNewTaskNotes('');
    setSyncStatus('Saving...');

    try {
      await supabaseRestRequest('daily_tasks', session.access_token, {
        method: 'POST',
        body: JSON.stringify({
          id: item.id,
          title: item.title,
          owner_role: item.owner,
          is_completed: false,
          notes: item.notes,
          user_id: session.user?.id || null,
        }),
      });
      setSyncStatus('Synced with Supabase');
      setSyncError('');
    } catch (err) {
      setSyncStatus('Save Failed');
      setSyncError(err.message || 'Could not add task');
    }
  }

  async function toggleTask(taskId) {
    if (!activeRole) return;
    const target = tasks.find((t) => t.id === taskId);
    if (!target || target.owner !== activeRole) return;

    const nextCompleted = !target.completed;
    setTasks((prev) =>
      prev.map((t) => (t.id === taskId ? { ...t, completed: nextCompleted } : t))
    );
    setSyncStatus('Saving...');

    try {
      await supabaseRestRequest(
        `daily_tasks?id=eq.${encodeURIComponent(taskId)}`,
        session.access_token,
        {
          method: 'PATCH',
          body: JSON.stringify({ is_completed: nextCompleted }),
        }
      );
      setSyncStatus('Synced with Supabase');
      setSyncError('');
    } catch (err) {
      setSyncStatus('Save Failed');
      setSyncError(err.message || 'Could not update task');
    }
  }

  async function deleteTask(taskId) {
    if (!activeRole) return;
    const target = tasks.find((t) => t.id === taskId);
    if (!target || target.owner !== activeRole) return;

    setTasks((prev) => prev.filter((t) => t.id !== taskId));
    setSyncStatus('Saving...');

    try {
      await supabaseRestRequest(
        `daily_tasks?id=eq.${encodeURIComponent(taskId)}`,
        session.access_token,
        {
          method: 'DELETE',
        }
      );
      setSyncStatus('Synced with Supabase');
      setSyncError('');
    } catch (err) {
      setSyncStatus('Save Failed');
      setSyncError(err.message || 'Could not delete task');
    }
  }

  async function addStudyLog(e) {
    e.preventDefault();
    if (!activeRole || !studySubject.trim()) return;
    const mins = Math.max(1, parseInt(studyMinutes, 10) || 30);
    const entry = {
      id: `s-${Date.now()}`,
      owner: activeRole,
      subject: studySubject.trim(),
      topic: studyTopic.trim() || 'Focused study session',
      minutes: mins,
      date: getTodayString(),
    };
    setStudyLogs((prev) => [entry, ...prev]);
    setStudySubject('');
    setStudyTopic('');
    setStudyMinutes('45');
    setSyncStatus('Saving...');

    try {
      await supabaseRestRequest('study_logs', session.access_token, {
        method: 'POST',
        body: JSON.stringify({
          id: entry.id,
          owner_role: entry.owner,
          subject: entry.subject,
          topic: entry.topic,
          minutes: entry.minutes,
          study_date: entry.date,
          user_id: session.user?.id || null,
        }),
      });
      setSyncStatus('Synced with Supabase');
      setSyncError('');
    } catch (err) {
      setSyncStatus('Save Failed');
      setSyncError(err.message || 'Could not save study log');
    }
  }

  const stats = useMemo(() => {
    const totalHabits = habits.length || 1;
    const kartickHabitsDone = habits.filter((h) => h.kartickDone).length;
    const tishaHabitsDone = habits.filter((h) => h.tishaDone).length;

    const kartickPct = Math.round((kartickHabitsDone / totalHabits) * 100);
    const tishaPct = Math.round((tishaHabitsDone / totalHabits) * 100);
    const combinedPct = Math.round((kartickPct + tishaPct) / 2);

    const kartickStudyMins = studyLogs
      .filter((s) => s.owner === 'kartick')
      .reduce((acc, s) => acc + Number(s.minutes || 0), 0);
    const tishaStudyMins = studyLogs
      .filter((s) => s.owner === 'tisha')
      .reduce((acc, s) => acc + Number(s.minutes || 0), 0);

    const kartickTasksDone = tasks.filter((t) => t.owner === 'kartick' && t.completed).length;
    const kartickTasksTotal = tasks.filter((t) => t.owner === 'kartick').length;
    const tishaTasksDone = tasks.filter((t) => t.owner === 'tisha' && t.completed).length;
    const tishaTasksTotal = tasks.filter((t) => t.owner === 'tisha').length;

    return {
      kartickHabitsDone,
      tishaHabitsDone,
      totalHabits: habits.length,
      kartickPct,
      tishaPct,
      combinedPct,
      kartickStudyMins,
      tishaStudyMins,
      kartickTasksDone,
      kartickTasksTotal,
      tishaTasksDone,
      tishaTasksTotal,
    };
  }, [habits, tasks, studyLogs]);

  const visibleTasks = useMemo(() => {
    if (taskFilter === 'kartick') return tasks.filter((t) => t.owner === 'kartick');
    if (taskFilter === 'tisha') return tasks.filter((t) => t.owner === 'tisha');
    return tasks;
  }, [tasks, taskFilter]);

  if (!session || !activeRole || !currentUser) {
    return (
      <div className="min-h-screen bg-zinc-950 text-zinc-100 flex items-center justify-center p-4">
        <div className="w-full max-w-md border border-zinc-800 bg-zinc-900/70 rounded-2xl p-6 sm:p-8 shadow-2xl">
          <div className="flex items-center justify-between mb-6">
            <span className="text-[11px] uppercase tracking-[0.22em] text-zinc-400">
              Daily Progress OS
            </span>
            <span className="text-xs px-2.5 py-1 rounded-full border border-zinc-700 text-zinc-300">
              Kartick & Tisha
            </span>
          </div>

          <h1 className="text-2xl font-semibold tracking-tight text-white mb-2">
            Sign in to your workspace
          </h1>
          <p className="text-sm text-zinc-400 mb-6">
            Each person edits their own checks, notes, tasks, and study logs while sharing daily progress.
          </p>

          <div className="grid grid-cols-2 gap-2 mb-5">
            <button
              type="button"
              onClick={() => {
                setEmailInput(USER_ACCOUNTS.kartick.email);
                setAuthError('');
              }}
              className={`py-2 px-3 rounded-xl text-xs font-medium border transition ${
                emailInput.toLowerCase() === USER_ACCOUNTS.kartick.email.toLowerCase()
                  ? 'bg-white text-zinc-950 border-white'
                  : 'bg-zinc-950 text-zinc-300 border-zinc-800 hover:border-zinc-600'
              }`}
            >
              Kartick Account
            </button>
            <button
              type="button"
              onClick={() => {
                setEmailInput(USER_ACCOUNTS.tisha.email);
                setAuthError('');
              }}
              className={`py-2 px-3 rounded-xl text-xs font-medium border transition ${
                emailInput.toLowerCase() === USER_ACCOUNTS.tisha.email.toLowerCase()
                  ? 'bg-white text-zinc-950 border-white'
                  : 'bg-zinc-950 text-zinc-300 border-zinc-800 hover:border-zinc-600'
              }`}
            >
              Tisha Account
            </button>
          </div>

          <form onSubmit={handleLogin} className="space-y-4">
            <div>
              <label className="block text-xs uppercase tracking-wider text-zinc-400 mb-1.5">
                Email Address
              </label>
              <input
                type="email"
                required
                value={emailInput}
                onChange={(e) => setEmailInput(e.target.value)}
                placeholder="name@example.com"
                className="w-full rounded-xl bg-zinc-950 border border-zinc-800 px-3.5 py-2.5 text-sm text-white focus:outline-none focus:border-white"
              />
            </div>

            <div>
              <label className="block text-xs uppercase tracking-wider text-zinc-400 mb-1.5">
                Password
              </label>
              <input
                type="password"
                required
                value={passwordInput}
                onChange={(e) => setPasswordInput(e.target.value)}
                placeholder="Enter your password"
                className="w-full rounded-xl bg-zinc-950 border border-zinc-800 px-3.5 py-2.5 text-sm text-white focus:outline-none focus:border-white"
              />
            </div>

            {authError && (
              <div className="rounded-xl border border-zinc-700 bg-zinc-950 px-3.5 py-2.5 text-xs text-zinc-200">
                {authError}
              </div>
            )}

            <button
              type="submit"
              disabled={authLoading}
              className="w-full py-3 rounded-xl bg-white text-zinc-950 font-semibold text-sm hover:bg-zinc-200 transition disabled:opacity-60"
            >
              {authLoading ? 'Signing in...' : 'Enter Progress OS'}
            </button>
          </form>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-zinc-950 text-zinc-100 pb-24 sm:pb-10">
      <header className="sticky top-0 z-30 border-b border-zinc-800/90 bg-zinc-950/95 backdrop-blur">
        <div className="max-w-5xl mx-auto px-4 py-3.5 flex items-center justify-between gap-3">
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <span className="text-[11px] uppercase tracking-[0.2em] text-zinc-400">
                Our Daily Progress OS
              </span>
              <span
                className={`text-[11px] px-2 py-0.5 rounded-full border ${
                  syncError
                    ? 'border-red-500/60 text-red-300'
                    : 'border-zinc-800 text-zinc-400'
                }`}
              >
                {syncStatus}
              </span>
            </div>
            <p className="text-sm font-medium text-white mt-0.5">
              Logged in as <span className="underline decoration-zinc-500">{currentUser.displayName}</span>
              <span className="text-zinc-500"> · {getTodayString()}</span>
            </p>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => loadCloudData(false)}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-zinc-800 text-xs text-zinc-300 hover:bg-zinc-900 hover:text-white transition"
              title="Sync now"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Sync</span>
            </button>
            <button
              type="button"
              onClick={handleLogout}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-zinc-800 text-xs text-zinc-300 hover:bg-zinc-900 hover:text-white transition"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span>Sign out</span>
            </button>
          </div>
        </div>

        <div className="hidden sm:block border-t border-zinc-900">
          <div className="max-w-5xl mx-auto px-4 flex gap-2 py-2">
            {[
              { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
              { id: 'habits', label: 'Shared Habits', icon: Flame },
              { id: 'tasks', label: 'Daily Tasks', icon: ListTodo },
              { id: 'study', label: 'Study Log', icon: BookOpen },
            ].map((tab) => {
              const Icon = tab.icon;
              const active = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveTab(tab.id)}
                  className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-medium transition ${
                    active
                      ? 'bg-white text-zinc-950'
                      : 'text-zinc-400 hover:text-white hover:bg-zinc-900'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  <span>{tab.label}</span>
                </button>
              );
            })}
          </div>
        </div>
      </header>

      {syncError && (
        <div className="max-w-5xl mx-auto px-4 pt-4">
          <div className="rounded-xl border border-red-500/40 bg-zinc-900 px-4 py-2.5 text-xs text-red-200">
            Database Error: {syncError}
          </div>
        </div>
      )}

      <main className="max-w-5xl mx-auto px-4 pt-6 space-y-6">
        {activeTab === 'dashboard' && (
          <>
            <section className="rounded-2xl border border-zinc-800 bg-zinc-900/60 p-5 sm:p-6">
              <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
                <div>
                  <div className="inline-flex items-center gap-1.5 text-xs uppercase tracking-widest text-zinc-400 mb-1.5">
                    <Sparkles className="w-3.5 h-3.5" />
                    <span>Consistency Over Perfection</span>
                  </div>
                  <h2 className="text-xl sm:text-2xl font-semibold text-white">
                    Together at {stats.combinedPct}% today — keep showing up, {currentUser.displayName}.
                  </h2>
                  <p className="text-sm text-zinc-400 mt-1">
                    Only <strong className="text-zinc-200">{currentUser.displayName}</strong>’s controls are unlocked for your account;{' '}
                    <strong className="text-zinc-200">{partnerUser.displayName}</strong>’s progress is read-only here.
                  </p>
                </div>

                <div className="shrink-0 rounded-2xl border border-zinc-700 bg-zinc-950 px-5 py-3.5 text-center">
                  <div className="text-3xl font-bold text-white">{stats.combinedPct}%</div>
                  <div className="text-[11px] uppercase tracking-wider text-zinc-400">Team Score</div>
                </div>
              </div>
            </section>

            <section className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="rounded-2xl border border-zinc-800 bg-zinc-900/50 p-5 space-y-4">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2.5">
                    <div className="w-9 h-9 rounded-full bg-white text-zinc-950 font-bold flex items-center justify-center text-sm">
                      K
                    </div>
                    <div>
                      <h3 className="font-semibold text-white flex items-center gap-1.5">
                        <span>Kartick</span>
                        {activeRole === 'kartick' && (
                          <span className="text-[10px] px-2 py-0.5 rounded-full bg-white text-zinc-950 font-semibold">
                            YOU
                          </span>
                        )}
                      </h3>
                      <p className="text-xs text-zinc-400">
                        Habits: {stats.kartickHabitsDone}/{stats.totalHabits} ({stats.kartickPct}%)
                      </p>
                    </div>
                  </div>
                  <span className="text-xl font-bold text-white">{stats.kartickPct}%</span>
                </div>

                <div className="w-full h-2 rounded-full bg-zinc-800 overflow-hidden">
                  <div
                    className="h-full bg-white transition-all duration-300"
                    style={{ width: `${stats.kartickPct}%` }}
                  />
                </div>

                <div className="grid grid-cols-2 gap-3 pt-1">
                  <div className="rounded-xl border border-zinc-800 bg-zinc-950 p-3">
                    <div className="text-[11px] text-zinc-400 uppercase">Tasks Done</div>
                    <div className="text-lg font-semibold text-white mt-0.5">
                      {stats.kartickTasksDone}/{stats.kartickTasksTotal}
                    </div>
                  </div>
                  <div className="rounded-xl border border-zinc-800 bg-zinc-950 p-3">
                    <div className="text-[11px] text-zinc-400 uppercase">Study Time</div>
                    <div className="text-lg font-semibold text-white mt-0.5">
                      {stats.kartickStudyMins} min
                    </div>
                  </div>
                </div>
              </div>

              <div className="rounded-2xl border border-zinc-800 bg-zinc-900/50 p-5 space-y-4">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2.5">
                    <div className="w-9 h-9 rounded-full border border-zinc-500 text-white font-bold flex items-center justify-center text-sm">
                      T
                    </div>
                    <div>
                      <h3 className="font-semibold text-white flex items-center gap-1.5">
                        <span>Tisha</span>
                        {activeRole === 'tisha' && (
                          <span className="text-[10px] px-2 py-0.5 rounded-full bg-white text-zinc-950 font-semibold">
                            YOU
                          </span>
                        )}
                      </h3>
                      <p className="text-xs text-zinc-400">
                        Habits: {stats.tishaHabitsDone}/{stats.totalHabits} ({stats.tishaPct}%)
                      </p>
                    </div>
                  </div>
                  <span className="text-xl font-bold text-white">{stats.tishaPct}%</span>
                </div>

                <div className="w-full h-2 rounded-full bg-zinc-800 overflow-hidden">
                  <div
                    className="h-full bg-zinc-300 transition-all duration-300"
                    style={{ width: `${stats.tishaPct}%` }}
                  />
                </div>

                <div className="grid grid-cols-2 gap-3 pt-1">
                  <div className="rounded-xl border border-zinc-800 bg-zinc-950 p-3">
                    <div className="text-[11px] text-zinc-400 uppercase">Tasks Done</div>
                    <div className="text-lg font-semibold text-white mt-0.5">
                      {stats.tishaTasksDone}/{stats.tishaTasksTotal}
                    </div>
                  </div>
                  <div className="rounded-xl border border-zinc-800 bg-zinc-950 p-3">
                    <div className="text-[11px] text-zinc-400 uppercase">Study Time</div>
                    <div className="text-lg font-semibold text-white mt-0.5">
                      {stats.tishaStudyMins} min
                    </div>
                  </div>
                </div>
              </div>
            </section>

            <section className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <button
                type="button"
                onClick={() => setActiveTab('habits')}
                className="flex items-center justify-between p-4 rounded-2xl border border-zinc-800 bg-zinc-900/40 hover:bg-zinc-900 transition text-left"
              >
                <div>
                  <div className="text-sm font-semibold text-white">Shared Habits & Notes</div>
                  <div className="text-xs text-zinc-400 mt-0.5">Check off & write what you learned</div>
                </div>
                <ChevronRight className="w-4 h-4 text-zinc-400" />
              </button>

              <button
                type="button"
                onClick={() => setActiveTab('tasks')}
                className="flex items-center justify-between p-4 rounded-2xl border border-zinc-800 bg-zinc-900/40 hover:bg-zinc-900 transition text-left"
              >
                <div>
                  <div className="text-sm font-semibold text-white">Daily Tasks</div>
                  <div className="text-xs text-zinc-400 mt-0.5">Manage today’s personal to-dos</div>
                </div>
                <ChevronRight className="w-4 h-4 text-zinc-400" />
              </button>

              <button
                type="button"
                onClick={() => setActiveTab('study')}
                className="flex items-center justify-between p-4 rounded-2xl border border-zinc-800 bg-zinc-900/40 hover:bg-zinc-900 transition text-left"
              >
                <div>
                  <div className="text-sm font-semibold text-white">Study Log</div>
                  <div className="text-xs text-zinc-400 mt-0.5">Record topics covered & minutes</div>
                </div>
                <ChevronRight className="w-4 h-4 text-zinc-400" />
              </button>
            </section>
          </>
        )}

        {activeTab === 'habits' && (
          <section className="space-y-5">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
              <div>
                <h2 className="text-xl font-semibold text-white">Shared Daily Habits</h2>
                <p className="text-xs text-zinc-400 mt-0.5">
                  Both Kartick and Tisha share the habit list. Each person can only toggle their own check and edit their own topic/description note.
                </p>
              </div>
              <div className="inline-flex items-center gap-1.5 text-xs text-zinc-300 border border-zinc-800 bg-zinc-900 px-3 py-1.5 rounded-full">
                <UserCheck className="w-3.5 h-3.5" />
                <span>Editing as {currentUser.displayName}</span>
              </div>
            </div>

            <form
              onSubmit={addHabit}
              className="rounded-2xl border border-zinc-800 bg-zinc-900/60 p-4 flex flex-col sm:flex-row gap-3"
            >
              <input
                type="text"
                value={newHabitTitle}
                onChange={(e) => setNewHabitTitle(e.target.value)}
                placeholder="Add a shared habit (e.g., 30 min English reading)"
                className="flex-1 rounded-xl bg-zinc-950 border border-zinc-800 px-3.5 py-2.5 text-sm text-white focus:outline-none focus:border-white"
              />
              <input
                type="text"
                value={newHabitCategory}
                onChange={(e) => setNewHabitCategory(e.target.value)}
                placeholder="Category"
                className="sm:w-36 rounded-xl bg-zinc-950 border border-zinc-800 px-3.5 py-2.5 text-sm text-white focus:outline-none focus:border-white"
              />
              <button
                type="submit"
                className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl bg-white text-zinc-950 text-sm font-semibold hover:bg-zinc-200 transition"
              >
                <Plus className="w-4 h-4" />
                <span>Add Habit</span>
              </button>
            </form>

            <div className="space-y-4">
              {habits.map((habit) => {
                const canEditKartick = activeRole === 'kartick';
                const canEditTisha = activeRole === 'tisha';

                return (
                  <div
                    key={habit.id}
                    className="rounded-2xl border border-zinc-800 bg-zinc-900/50 p-4 sm:p-5 space-y-4"
                  >
                    <div>
                      <span className="text-[11px] uppercase tracking-wider text-zinc-400">
                        {habit.category}
                      </span>
                      <h3 className="text-base font-semibold text-white">{habit.title}</h3>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                      <div
                        className={`rounded-xl border p-3.5 space-y-2.5 ${
                          canEditKartick
                            ? 'border-zinc-700 bg-zinc-950'
                            : 'border-zinc-800/80 bg-zinc-950/50 opacity-85'
                        }`}
                      >
                        <div className="flex items-center justify-between">
                          <button
                            type="button"
                            disabled={!canEditKartick}
                            onClick={() => toggleHabit(habit.id)}
                            className={`inline-flex items-center gap-2 text-sm font-medium ${
                              canEditKartick ? 'cursor-pointer text-white' : 'cursor-not-allowed text-zinc-400'
                            }`}
                          >
                            {habit.kartickDone ? (
                              <CheckCircle2 className="w-5 h-5 text-white" />
                            ) : (
                              <Circle className="w-5 h-5 text-zinc-500" />
                            )}
                            <span>Kartick: {habit.kartickDone ? 'Completed' : 'Pending'}</span>
                          </button>

                          {canEditKartick ? (
                            <span className="inline-flex items-center gap-1 text-[11px] text-zinc-300">
                              <Unlock className="w-3 h-3" /> Yours
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 text-[11px] text-zinc-500">
                              <Lock className="w-3 h-3" /> Locked
                            </span>
                          )}
                        </div>

                        <div>
                          <label className="block text-[11px] uppercase tracking-wider text-zinc-500 mb-1">
                            Topic / What Kartick Learned Today
                          </label>
                          <textarea
                            rows={2}
                            disabled={!canEditKartick}
                            value={habit.kartickNote}
                            onChange={(e) => handleNoteChange(habit.id, e.target.value)}
                            onBlur={() => saveHabitNoteOnBlur(habit.id)}
                            placeholder="Write topic or key takeaway..."
                            className="w-full rounded-lg bg-zinc-900 border border-zinc-800 px-3 py-2 text-xs text-zinc-100 placeholder:text-zinc-600 focus:outline-none focus:border-zinc-500 disabled:cursor-not-allowed"
                          />
                        </div>
                      </div>

                      <div
                        className={`rounded-xl border p-3.5 space-y-2.5 ${
                          canEditTisha
                            ? 'border-zinc-700 bg-zinc-950'
                            : 'border-zinc-800/80 bg-zinc-950/50 opacity-85'
                        }`}
                      >
                        <div className="flex items-center justify-between">
                          <button
                            type="button"
                            disabled={!canEditTisha}
                            onClick={() => toggleHabit(habit.id)}
                            className={`inline-flex items-center gap-2 text-sm font-medium ${
                              canEditTisha ? 'cursor-pointer text-white' : 'cursor-not-allowed text-zinc-400'
                            }`}
                          >
                            {habit.tishaDone ? (
                              <CheckCircle2 className="w-5 h-5 text-white" />
                            ) : (
                              <Circle className="w-5 h-5 text-zinc-500" />
                            )}
                            <span>Tisha: {habit.tishaDone ? 'Completed' : 'Pending'}</span>
                          </button>

                          {canEditTisha ? (
                            <span className="inline-flex items-center gap-1 text-[11px] text-zinc-300">
                              <Unlock className="w-3 h-3" /> Yours
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 text-[11px] text-zinc-500">
                              <Lock className="w-3 h-3" /> Locked
                            </span>
                          )}
                        </div>

                        <div>
                          <label className="block text-[11px] uppercase tracking-wider text-zinc-500 mb-1">
                            Topic / What Tisha Learned Today
                          </label>
                          <textarea
                            rows={2}
                            disabled={!canEditTisha}
                            value={habit.tishaNote}
                            onChange={(e) => handleNoteChange(habit.id, e.target.value)}
                            onBlur={() => saveHabitNoteOnBlur(habit.id)}
                            placeholder="Write topic or key takeaway..."
                            className="w-full rounded-lg bg-zinc-900 border border-zinc-800 px-3 py-2 text-xs text-zinc-100 placeholder:text-zinc-600 focus:outline-none focus:border-zinc-500 disabled:cursor-not-allowed"
                          />
                        </div>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </section>
        )}

        {activeTab === 'tasks' && (
          <section className="space-y-5">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
              <div>
                <h2 className="text-xl font-semibold text-white">Daily Tasks</h2>
                <p className="text-xs text-zinc-400 mt-0.5">
                  Tasks you add belong to your account ({currentUser.displayName}). You can view both lists and only modify your own tasks.
                </p>
              </div>

              <div className="inline-flex rounded-xl border border-zinc-800 bg-zinc-900 p-1 text-xs">
                {[
                  { id: 'all', label: 'All' },
                  { id: 'kartick', label: 'Kartick' },
                  { id: 'tisha', label: 'Tisha' },
                ].map((f) => (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => setTaskFilter(f.id)}
                    className={`px-3 py-1.5 rounded-lg font-medium transition ${
                      taskFilter === f.id ? 'bg-white text-zinc-950' : 'text-zinc-400 hover:text-white'
                    }`}
                  >
                    {f.label}
                  </button>
                ))}
              </div>
            </div>

            <form
              onSubmit={addTask}
              className="rounded-2xl border border-zinc-800 bg-zinc-900/60 p-4 space-y-3"
            >
              <div className="flex flex-col sm:flex-row gap-3">
                <input
                  type="text"
                  value={newTaskTitle}
                  onChange={(e) => setNewTaskTitle(e.target.value)}
                  placeholder={`New task for ${currentUser.displayName}...`}
                  className="flex-1 rounded-xl bg-zinc-950 border border-zinc-800 px-3.5 py-2.5 text-sm text-white focus:outline-none focus:border-white"
                />
                <button
                  type="submit"
                  className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl bg-white text-zinc-950 text-sm font-semibold hover:bg-zinc-200 transition"
                >
                  <Plus className="w-4 h-4" />
                  <span>Add Task</span>
                </button>
              </div>

              <input
                type="text"
                value={newTaskNotes}
                onChange={(e) => setNewTaskNotes(e.target.value)}
                placeholder="Optional note or detail..."
                className="w-full rounded-xl bg-zinc-950 border border-zinc-800 px-3.5 py-2 text-xs text-zinc-200 focus:outline-none focus:border-zinc-600"
              />
            </form>

            <div className="space-y-2.5">
              {visibleTasks.length === 0 && (
                <div className="rounded-2xl border border-zinc-800 bg-zinc-900/40 p-6 text-center text-xs text-zinc-400">
                  No tasks yet. Add your first task above.
                </div>
              )}

              {visibleTasks.map((task) => {
                const isOwner = task.owner === activeRole;
                const ownerLabel = USER_ACCOUNTS[task.owner]?.displayName || task.owner;

                return (
                  <div
                    key={task.id}
                    className="rounded-2xl border border-zinc-800 bg-zinc-900/50 p-4 flex items-start justify-between gap-3"
                  >
                    <div className="flex items-start gap-3">
                      <button
                        type="button"
                        disabled={!isOwner}
                        onClick={() => toggleTask(task.id)}
                        className={`mt-0.5 ${isOwner ? 'cursor-pointer' : 'cursor-not-allowed opacity-60'}`}
                      >
                        {task.completed ? (
                          <CheckCircle2 className="w-5 h-5 text-white" />
                        ) : (
                          <Circle className="w-5 h-5 text-zinc-500" />
                        )}
                      </button>

                      <div>
                        <div className="flex items-center gap-2 flex-wrap">
                          <span
                            className={`text-sm font-medium ${
                              task.completed ? 'line-through text-zinc-500' : 'text-white'
                            }`}
                          >
                            {task.title}
                          </span>
                          <span className="text-[10px] uppercase tracking-wider px-2 py-0.5 rounded-full border border-zinc-700 text-zinc-300">
                            {ownerLabel}
                          </span>
                        </div>
                        {task.notes && (
                          <p className="text-xs text-zinc-400 mt-1 flex items-center gap-1">
                            <FileText className="w-3 h-3 shrink-0" />
                            <span>{task.notes}</span>
                          </p>
                        )}
                      </div>
                    </div>

                    {isOwner && (
                      <button
                        type="button"
                        onClick={() => deleteTask(task.id)}
                        className="p-2 rounded-lg text-zinc-400 hover:text-white hover:bg-zinc-800 transition"
                        title="Delete task"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          </section>
        )}

        {activeTab === 'study' && (
          <section className="space-y-5">
            <div>
              <h2 className="text-xl font-semibold text-white">Study Log — What & How Long</h2>
              <p className="text-xs text-zinc-400 mt-0.5">
                Track subjects studied, specific topics covered, and minutes spent.
              </p>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="rounded-2xl border border-zinc-800 bg-zinc-900/50 p-4">
                <div className="text-xs text-zinc-400">Kartick Study Time</div>
                <div className="text-2xl font-bold text-white mt-1">{stats.kartickStudyMins} min</div>
              </div>
              <div className="rounded-2xl border border-zinc-800 bg-zinc-900/50 p-4">
                <div className="text-xs text-zinc-400">Tisha Study Time</div>
                <div className="text-2xl font-bold text-white mt-1">{stats.tishaStudyMins} min</div>
              </div>
            </div>

            <form
              onSubmit={addStudyLog}
              className="rounded-2xl border border-zinc-800 bg-zinc-900/60 p-4 space-y-3"
            >
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <input
                  type="text"
                  required
                  value={studySubject}
                  onChange={(e) => setStudySubject(e.target.value)}
                  placeholder="Subject (e.g., English, Physics)"
                  className="rounded-xl bg-zinc-950 border border-zinc-800 px-3.5 py-2.5 text-sm text-white focus:outline-none focus:border-white"
                />
                <input
                  type="text"
                  value={studyTopic}
                  onChange={(e) => setStudyTopic(e.target.value)}
                  placeholder="Topic studied today"
                  className="sm:col-span-2 rounded-xl bg-zinc-950 border border-zinc-800 px-3.5 py-2.5 text-sm text-white focus:outline-none focus:border-white"
                />
              </div>

              <div className="flex flex-col sm:flex-row gap-3 sm:items-center sm:justify-between">
                <div className="flex items-center gap-2">
                  <Clock className="w-4 h-4 text-zinc-400" />
                  <label className="text-xs text-zinc-400">Duration (minutes):</label>
                  <input
                    type="number"
                    min="1"
                    max="900"
                    value={studyMinutes}
                    onChange={(e) => setStudyMinutes(e.target.value)}
                    className="w-24 rounded-xl bg-zinc-950 border border-zinc-800 px-3 py-1.5 text-sm text-white focus:outline-none focus:border-white"
                  />
                </div>

                <button
                  type="submit"
                  className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl bg-white text-zinc-950 text-sm font-semibold hover:bg-zinc-200 transition"
                >
                  <Plus className="w-4 h-4" />
                  <span>Log Study Session</span>
                </button>
              </div>
            </form>

            <div className="space-y-2.5">
              {studyLogs.length === 0 && (
                <div className="rounded-2xl border border-zinc-800 bg-zinc-900/40 p-6 text-center text-xs text-zinc-400">
                  No study sessions logged yet. Add your first session above.
                </div>
              )}

              {studyLogs.map((log) => {
                const ownerLabel = USER_ACCOUNTS[log.owner]?.displayName || log.owner;
                return (
                  <div
                    key={log.id}
                    className="rounded-2xl border border-zinc-800 bg-zinc-900/50 p-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2"
                  >
                    <div>
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="text-xs uppercase tracking-wider px-2 py-0.5 rounded-full border border-zinc-700 text-zinc-200">
                          {ownerLabel}
                        </span>
                        <span className="text-sm font-semibold text-white">{log.subject}</span>
                        <span className="text-xs text-zinc-500">· {log.date}</span>
                      </div>
                      <p className="text-xs text-zinc-300 mt-1">{log.topic}</p>
                    </div>

                    <div className="shrink-0 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-zinc-800 bg-zinc-950 text-xs font-semibold text-white">
                      <Clock className="w-3.5 h-3.5 text-zinc-400" />
                      <span>{log.minutes} min</span>
                    </div>
                  </div>
                );
              })}
            </div>
          </section>
        )}
      </main>

      <nav className="sm:hidden fixed bottom-0 inset-x-0 z-30 border-t border-zinc-800 bg-zinc-950/95 backdrop-blur">
        <div className="grid grid-cols-4 py-1.5">
          {[
            { id: 'dashboard', label: 'Home', icon: LayoutDashboard },
            { id: 'habits', label: 'Habits', icon: Flame },
            { id: 'tasks', label: 'Tasks', icon: ListTodo },
            { id: 'study', label: 'Study', icon: BookOpen },
          ].map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`flex flex-col items-center justify-center py-1 text-[11px] font-medium ${
                  active ? 'text-white' : 'text-zinc-500'
                }`}
              >
                <Icon className="w-4 h-4 mb-0.5" />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>
      </nav>
    </div>
  );
}
