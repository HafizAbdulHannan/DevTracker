import { useCallback, useEffect, useState } from 'react';
import {
  Check,
  MessageSquare,
  RefreshCw,
  ShieldCheck,
  Star,
  Trash2,
  Users,
} from 'lucide-react';
import {
  deleteAdminSubmission,
  fetchAdminOverview,
  fetchAdminSubmissions,
  fetchAdminUsers,
  updateAdminSubmission,
  updateAdminUser,
} from '../services/api.js';

const SUB_TYPES = ['all', 'report', 'contact', 'feedback', 'review', 'question', 'suggestion'];
const SUB_STATUSES = ['all', 'open', 'reviewed', 'planned', 'answered'];

export function AdminWorkspace({ currentUser }) {
  const [tab, setTab] = useState('overview'); // 'overview' | 'inbox' | 'users'
  const [overview, setOverview] = useState(null);
  const [submissions, setSubmissions] = useState([]);
  const [users, setUsers] = useState([]);
  const [typeFilter, setTypeFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState('all');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [replyDrafts, setReplyDrafts] = useState({});
  const [savingId, setSavingId] = useState('');

  const loadData = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      if (tab === 'overview') {
        const res = await fetchAdminOverview();
        setOverview(res);
      } else if (tab === 'inbox') {
        const res = await fetchAdminSubmissions({ type: typeFilter, status: statusFilter });
        const list = Array.isArray(res.items) ? res.items : [];
        setSubmissions(list);
        const drafts = {};
        for (const item of list) drafts[item.id] = item.adminReply || '';
        setReplyDrafts(drafts);
      } else {
        const res = await fetchAdminUsers();
        setUsers(Array.isArray(res.users) ? res.users : []);
      }
    } catch (err) {
      setError(err.message || 'Could not load admin data.');
    } finally {
      setLoading(false);
    }
  }, [tab, typeFilter, statusFilter]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const handleSaveSubmission = async (id, patch) => {
    setSavingId(id);
    setError('');
    setNotice('');
    try {
      await updateAdminSubmission(id, patch);
      setNotice('Submission updated.');
      await loadData();
    } catch (err) {
      setError(err.message || 'Could not update submission.');
    } finally {
      setSavingId('');
    }
  };

  const handleDeleteSubmission = async (id) => {
    setSavingId(id);
    setError('');
    try {
      await deleteAdminSubmission(id);
      setSubmissions((prev) => prev.filter((s) => s.id !== id));
      setNotice('Submission removed.');
    } catch (err) {
      setError(err.message || 'Could not delete submission.');
    } finally {
      setSavingId('');
    }
  };

  const handleUpdateUser = async (id, patch) => {
    setSavingId(id);
    setError('');
    setNotice('');
    try {
      const res = await updateAdminUser(id, patch);
      setUsers((prev) =>
        prev.map((u) =>
          u.id === id
            ? {
                ...u,
                plan: res.user.plan,
                lifetimePro: res.user.lifetimePro,
                isAdmin: res.user.isAdmin,
              }
            : u
        )
      );
      setNotice(`Updated ${res.user.email}.`);
    } catch (err) {
      setError(err.message || 'Could not update user.');
    } finally {
      setSavingId('');
    }
  };

  return (
    <div className="space-y-5 dt-reveal">
      {/* Admin Tabs */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex items-center gap-1 rounded-2xl border border-slate-200 bg-white p-1.5">
          {[
            { id: 'overview', label: 'Overview', icon: ShieldCheck },
            { id: 'inbox', label: 'Inbox & Reports', icon: MessageSquare },
            { id: 'users', label: 'Users & Plans', icon: Users },
          ].map((t) => {
            const Icon = t.icon;
            const active = tab === t.id;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => {
                  setTab(t.id);
                  setNotice('');
                }}
                className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold cursor-pointer transition-colors ${
                  active ? 'bg-blue-600 text-white' : 'text-slate-600 hover:bg-slate-50'
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                <span>{t.label}</span>
              </button>
            );
          })}
        </div>

        <button
          type="button"
          disabled={loading}
          onClick={() => void loadData()}
          className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:border-blue-300 cursor-pointer"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
          Refresh
        </button>
      </div>

      {error ? (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs text-rose-700">
          {error}
        </div>
      ) : null}

      {notice ? (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-xs font-medium text-emerald-700 flex items-center gap-2">
          <Check className="h-4 w-4 shrink-0" />
          <span>{notice}</span>
        </div>
      ) : null}

      {/* 1. OVERVIEW */}
      {tab === 'overview' && overview ? (
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          {[
            { label: 'Total Users', value: overview.users, sub: `${overview.proUsers} Pro accounts` },
            { label: 'Tasks & Habits', value: overview.tasks + overview.habits, sub: `${overview.tasks} tasks · ${overview.habits} habits` },
            { label: 'Open Bug Reports', value: overview.openReports, sub: `${overview.totalSubmissions} total submissions` },
            { label: 'Average Rating', value: overview.averageRating > 0 ? `${overview.averageRating}/5` : '—', sub: `${overview.submissionsByType?.review || 0} reviews` },
            { label: 'Saved Snippets', value: overview.snippets, sub: 'MongoDB cloud code' },
            { label: 'AI Chats Today', value: overview.todayAiChats, sub: 'UTC daily counter' },
            { label: 'Live Voice Today', value: `${Math.round((overview.todayLiveSeconds || 0) / 60)}m`, sub: `${overview.todayLiveSeconds || 0}s total audio` },
            { label: 'Suggestions', value: overview.submissionsByType?.suggestion || 0, sub: `${overview.submissionsByType?.question || 0} questions` },
          ].map((stat) => (
            <div key={stat.label} className="rounded-2xl card-clean p-4 sm:p-5 space-y-1.5">
              <p className="text-xs font-semibold text-slate-500">{stat.label}</p>
              <p className="font-mono-code text-2xl sm:text-3xl font-bold text-slate-900">
                {stat.value}
              </p>
              <p className="text-[11px] text-slate-500">{stat.sub}</p>
            </div>
          ))}
        </div>
      ) : null}

      {/* 2. INBOX & MODERATION */}
      {tab === 'inbox' ? (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <select
              value={typeFilter}
              onChange={(e) => setTypeFilter(e.target.value)}
              className="rounded-xl input-clean px-3 py-2 font-semibold capitalize"
            >
              {SUB_TYPES.map((t) => (
                <option key={t} value={t}>
                  {t === 'all' ? 'All Types' : t}
                </option>
              ))}
            </select>

            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="rounded-xl input-clean px-3 py-2 font-semibold capitalize"
            >
              {SUB_STATUSES.map((s) => (
                <option key={s} value={s}>
                  {s === 'all' ? 'All Statuses' : s}
                </option>
              ))}
            </select>
          </div>

          {submissions.length === 0 ? (
            <div className="rounded-2xl card-clean p-8 text-center text-xs text-slate-500">
              No submissions match this filter.
            </div>
          ) : (
            <div className="space-y-3">
              {submissions.map((item) => (
                <div key={item.id} className="rounded-2xl card-clean p-4 sm:p-5 space-y-3">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="space-y-1 min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                        <span className="rounded-md bg-blue-50 border border-blue-200 px-2 py-0.5 font-semibold text-blue-700 uppercase">
                          {item.type}
                        </span>
                        {item.severity ? (
                          <span className="rounded-md bg-rose-50 border border-rose-200 px-2 py-0.5 font-semibold text-rose-700 capitalize">
                            {item.severity}
                          </span>
                        ) : null}
                        {item.rating ? (
                          <span className="inline-flex items-center gap-0.5 font-mono-code text-amber-500 font-semibold">
                            <Star className="h-3 w-3 fill-amber-400 text-amber-400" />
                            {item.rating}/5
                          </span>
                        ) : null}
                        <span className="text-slate-500">
                          {item.authorName} ({item.authorEmail || 'hidden'})
                        </span>
                      </div>
                      {item.subject ? (
                        <p className="text-sm font-bold text-slate-900">{item.subject}</p>
                      ) : null}
                      <p className="text-xs text-slate-600 leading-relaxed whitespace-pre-line">
                        {item.message}
                      </p>
                      {item.diagnostics ? (
                        <p className="text-[11px] font-mono-code text-slate-400">
                          Device: {item.diagnostics}
                        </p>
                      ) : null}
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <select
                        value={item.status}
                        disabled={savingId === item.id}
                        onChange={(e) =>
                          void handleSaveSubmission(item.id, { status: e.target.value })
                        }
                        className="rounded-lg input-clean px-2.5 py-1 text-xs font-semibold capitalize"
                      >
                        <option value="open">open</option>
                        <option value="reviewed">reviewed</option>
                        <option value="planned">planned</option>
                        <option value="answered">answered</option>
                      </select>

                      <button
                        type="button"
                        disabled={savingId === item.id}
                        onClick={() => void handleDeleteSubmission(item.id)}
                        className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600 cursor-pointer"
                        aria-label="Delete submission"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  </div>

                  <div className="flex flex-col sm:flex-row gap-2 pt-2 border-t border-slate-100">
                    <input
                      type="text"
                      value={replyDrafts[item.id] ?? ''}
                      onChange={(e) =>
                        setReplyDrafts((prev) => ({ ...prev, [item.id]: e.target.value }))
                      }
                      placeholder="Write official reply shown to the user..."
                      className="flex-1 rounded-xl input-clean px-3 py-2 text-xs"
                    />
                    <button
                      type="button"
                      disabled={savingId === item.id}
                      onClick={() =>
                        void handleSaveSubmission(item.id, {
                          adminReply: replyDrafts[item.id] ?? '',
                        })
                      }
                      className="rounded-xl bg-blue-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-700 cursor-pointer shrink-0"
                    >
                      Save Reply
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      ) : null}

      {/* 3. USERS & PLANS */}
      {tab === 'users' ? (
        <div className="rounded-2xl card-clean overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[640px] text-left border-collapse text-xs">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-slate-600">
                  <th className="px-4 py-3 font-semibold">User</th>
                  <th className="px-4 py-3 font-semibold">Role</th>
                  <th className="px-4 py-3 font-semibold">AI Today</th>
                  <th className="px-4 py-3 font-semibold">Plan</th>
                  <th className="px-4 py-3 font-semibold">Admin</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {users.map((u) => (
                  <tr key={u.id} className="hover:bg-slate-50/60">
                    <td className="px-4 py-3">
                      <p className="font-semibold text-slate-900">{u.name}</p>
                      <p className="text-[11px] text-slate-500">{u.email}</p>
                    </td>
                    <td className="px-4 py-3 text-slate-600">{u.role}</td>
                    <td className="px-4 py-3 font-mono-code text-slate-600">
                      {u.aiUsage?.chatCount || 0}c · {Math.round((u.aiUsage?.liveSeconds || 0) / 60)}m
                    </td>
                    <td className="px-4 py-3">
                      {u.lifetimePro && String(u.id) === String(currentUser?.id) ? (
                        <span className="inline-flex items-center rounded-lg border border-blue-200 bg-blue-50 px-2.5 py-1 text-[11px] font-semibold text-blue-700">
                          Pro · Lifetime
                        </span>
                      ) : (
                        <select
                          value={u.lifetimePro ? 'lifetime' : u.plan}
                          disabled={savingId === u.id}
                          onChange={(e) => {
                            const val = e.target.value;
                            if (val === 'lifetime') {
                              void handleUpdateUser(u.id, { plan: 'pro', lifetimePro: true });
                            } else {
                              void handleUpdateUser(u.id, { plan: val, lifetimePro: false });
                            }
                          }}
                          className="rounded-lg input-clean px-2 py-1 text-xs font-semibold uppercase"
                        >
                          <option value="free">Free</option>
                          <option value="pro">Pro</option>
                          <option value="lifetime">Pro · Lifetime</option>
                        </select>
                      )}
                    </td>
                    <td className="px-4 py-3">
                      <button
                        type="button"
                        disabled={savingId === u.id || String(u.id) === String(currentUser?.id)}
                        onClick={() => void handleUpdateUser(u.id, { isAdmin: !u.isAdmin })}
                        className={`rounded-lg px-2.5 py-1 text-[11px] font-semibold border cursor-pointer disabled:opacity-50 ${
                          u.isAdmin
                            ? 'border-blue-300 bg-blue-50 text-blue-700'
                            : 'border-slate-200 bg-white text-slate-600'
                        }`}
                      >
                        {u.isAdmin ? 'Admin' : 'Member'}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      ) : null}
    </div>
  );
}
