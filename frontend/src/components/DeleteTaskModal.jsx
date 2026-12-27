import { useEffect } from 'react';
import { AlertTriangle, Trash2, X } from 'lucide-react';

export function DeleteTaskModal({ task, deleting = false, onCancel, onConfirm }) {
  useEffect(() => {
    if (!task) return undefined;
    const onKey = (e) => {
      if (e.key === 'Escape' && !deleting) onCancel();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [task, deleting, onCancel]);

  if (!task) return null;

  return (
    <div
      className="dt-backdrop-in fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 backdrop-blur-xs p-3 sm:p-4 overflow-y-auto"
      onClick={(e) => {
        if (e.target === e.currentTarget && !deleting) onCancel();
      }}
      role="dialog"
      aria-modal="true"
      aria-labelledby="delete-task-modal-title"
    >
      <div className="dt-modal-in w-full max-w-md max-h-[92dvh] flex flex-col rounded-2xl bg-white border border-slate-200 shadow-2xl overflow-hidden my-auto">
        {/* Header */}
        <div className="flex items-start justify-between gap-3 px-4 sm:px-5 pt-4 sm:pt-5 pb-3 border-b border-slate-100 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-rose-50 border border-rose-200 text-rose-600 shrink-0">
              <AlertTriangle className="h-5 w-5" />
            </span>
            <div className="min-w-0">
              <h2
                id="delete-task-modal-title"
                className="font-display text-base font-bold text-slate-900"
              >
                Delete Task Warning
              </h2>
              <p className="text-xs text-slate-500 truncate">{task.title}</p>
            </div>
          </div>

          <button
            type="button"
            disabled={deleting}
            onClick={onCancel}
            aria-label="Cancel delete"
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 cursor-pointer disabled:opacity-50 shrink-0"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Warning Body */}
        <div className="flex-1 overflow-y-auto px-4 sm:px-5 py-4 space-y-3.5">
          <div className="rounded-xl border border-rose-200 bg-rose-50/70 px-3.5 py-3 text-xs text-rose-800 leading-relaxed">
            <strong>Warning:</strong> Your analytics data related with this task will also be
            deleted permanently (including completion history, streaks, and daily records).
          </div>

          <p className="text-sm font-semibold text-slate-800">
            Are you sure you want to delete this task?
          </p>
        </div>

        {/* Yes / No Actions */}
        <div className="px-4 sm:px-5 py-3.5 bg-slate-50/70 border-t border-slate-100 flex items-center justify-end gap-2 shrink-0">
          <button
            type="button"
            disabled={deleting}
            onClick={onCancel}
            className="rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100 cursor-pointer disabled:opacity-50 transition-colors"
          >
            No
          </button>
          <button
            type="button"
            disabled={deleting}
            onClick={onConfirm}
            className="inline-flex items-center gap-1.5 rounded-xl bg-rose-600 px-4 py-2 text-xs font-semibold text-white hover:bg-rose-700 cursor-pointer disabled:opacity-60 transition-colors shadow-xs shadow-rose-600/20"
          >
            <Trash2 className="h-3.5 w-3.5" />
            <span>{deleting ? 'Deleting...' : 'Yes'}</span>
          </button>
        </div>
      </div>
    </div>
  );
}
