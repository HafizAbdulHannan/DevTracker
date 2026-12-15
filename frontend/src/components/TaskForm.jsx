import { useState } from 'react';
import { Plus } from 'lucide-react';

const CATEGORIES = ['Coding', 'Study', 'Habit', 'Work', 'Personal'];

export function TaskForm({ onAddTask, submitting }) {
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState('Coding');
  const [targetMinutes, setTargetMinutes] = useState(30);

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!title.trim()) return;
    await onAddTask({
      title: title.trim(),
      category,
      targetMinutes: Math.max(1, Number(targetMinutes) || 30),
    });
    setTitle('');
  };

  return (
    <form onSubmit={handleSubmit} className="rounded-2xl card-clean p-5 space-y-3.5">
      <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
        <input
          type="text"
          required
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          placeholder="What are you tracking today? (e.g. Build Express auth routes)"
          className="sm:col-span-6 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-500 focus:bg-white focus:outline-none"
        />

        <select
          value={category}
          onChange={(e) => setCategory(e.target.value)}
          className="sm:col-span-2 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-sm text-slate-800 focus:border-blue-500 focus:bg-white focus:outline-none"
        >
          {CATEGORIES.map((c) => (
            <option key={c} value={c}>
              {c}
            </option>
          ))}
        </select>

        <div className="sm:col-span-2 relative">
          <input
            type="number"
            min={1}
            max={600}
            value={targetMinutes}
            onChange={(e) => setTargetMinutes(e.target.value)}
            aria-label="Target minutes"
            className="w-full rounded-xl border border-slate-200 bg-slate-50 pl-3.5 pr-11 py-2.5 text-sm font-mono-code text-slate-900 focus:border-blue-500 focus:bg-white focus:outline-none"
          />
          <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-xs text-slate-400">
            min
          </span>
        </div>

        <button
          type="submit"
          disabled={submitting}
          className="sm:col-span-2 inline-flex items-center justify-center gap-1.5 rounded-xl bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-60 transition-colors cursor-pointer"
        >
          <Plus className="h-4 w-4" />
          <span>Add</span>
        </button>
      </div>
    </form>
  );
}
