import { useState } from 'react';
import { MessageSquarePlus, Star, ThumbsUp } from 'lucide-react';
import { useTracker } from '../context/TrackerContext';
import { useAuth } from '../context/AuthContext';
import { FeedbackSubmission } from '../types';

export function FeedbackPage() {
  const { feedbackList, submitFeedback, upvoteFeedback } = useTracker();
  const { currentUser } = useAuth();

  const [authorName, setAuthorName] = useState(currentUser?.name ?? '');
  const [category, setCategory] = useState<FeedbackSubmission['category']>('feature');
  const [rating, setRating] = useState(5);
  const [title, setTitle] = useState('');
  const [message, setMessage] = useState('');
  const [filterCat, setFilterCat] = useState<'all' | FeedbackSubmission['category']>('all');

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !message.trim()) return;
    submitFeedback({
      authorName: authorName.trim() || 'Anonymous Builder',
      category,
      rating,
      title: title.trim(),
      message: message.trim(),
    });
    setTitle('');
    setMessage('');
  };

  const visible =
    filterCat === 'all'
      ? feedbackList
      : feedbackList.filter((f) => f.category === filterCat);

  return (
    <div className="mx-auto max-w-6xl px-4 sm:px-6 py-14 space-y-10">
      <div className="max-w-2xl space-y-2">
        <h1 className="font-display text-4xl font-bold text-ink">Community Feedback &amp; Ideas</h1>
        <p className="text-sm sm:text-base text-ink-secondary">
          Upvote roadmap ideas, suggest new AI Roaster personas, or rate your experience on
          DevTracker.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        {/* Submit Form */}
        <form
          onSubmit={handleSubmit}
          className="lg:col-span-5 rounded-2xl card-clean p-6 space-y-4"
        >
          <h2 className="font-display text-lg font-bold text-ink flex items-center gap-2">
            <MessageSquarePlus className="h-5 w-5 text-sky-400" /> Share your feedback
          </h2>

          <div>
            <label className="block text-xs font-medium text-ink-secondary mb-1">Your Name</label>
            <input
              type="text"
              value={authorName}
              onChange={(e) => setAuthorName(e.target.value)}
              placeholder="e.g. Saad Malik"
              className="w-full rounded-xl border border-subtle bg-surface-raised px-3.5 py-2 text-sm text-ink"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-ink-secondary mb-1">Category</label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value as FeedbackSubmission['category'])}
                className="w-full rounded-xl border border-subtle bg-surface-raised px-3 py-2 text-sm text-ink"
              >
                <option value="feature">Feature Idea</option>
                <option value="ux">Design / UX</option>
                <option value="praise">Shoutout</option>
                <option value="bug">Bug Report</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-ink-secondary mb-1">Rating</label>
              <div className="flex items-center gap-1 pt-1.5">
                {[1, 2, 3, 4, 5].map((star) => (
                  <button
                    key={star}
                    type="button"
                    onClick={() => setRating(star)}
                    className="cursor-pointer"
                    aria-label={`Rate ${star} stars`}
                  >
                    <Star
                      className={`h-5 w-5 ${
                        star <= rating ? 'text-amber-400 fill-amber-400' : 'text-ink-muted'
                      }`}
                    />
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-ink-secondary mb-1">Headline</label>
            <input
              type="text"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Short summary of your idea or feedback"
              className="w-full rounded-xl border border-subtle bg-surface-raised px-3.5 py-2 text-sm text-ink"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-ink-secondary mb-1">Details</label>
            <textarea
              required
              rows={4}
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              placeholder="Tell us what would make DevTracker even sharper..."
              className="w-full rounded-xl border border-subtle bg-surface-raised px-3.5 py-2 text-sm text-ink resize-none"
            />
          </div>

          <button
            type="submit"
            className="w-full rounded-xl bg-blue-600 py-2.5 text-sm font-semibold text-white hover:bg-blue-700 cursor-pointer"
          >
            Publish feedback
          </button>
        </form>

        {/* Live Board */}
        <div className="lg:col-span-7 space-y-4">
          <div className="flex flex-wrap items-center gap-2">
            {(['all', 'feature', 'ux', 'praise', 'bug'] as const).map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => setFilterCat(cat)}
                className={`rounded-lg px-3 py-1.5 text-xs font-semibold capitalize cursor-pointer border ${
                  filterCat === cat
                    ? 'bg-blue-600 text-white border-blue-600'
                    : 'bg-surface border-subtle text-ink-secondary hover:text-ink'
                }`}
              >
                {cat}
              </button>
            ))}
          </div>

          <div className="space-y-3">
            {visible.map((item) => (
              <div
                key={item.id}
                className="flex items-start justify-between gap-4 rounded-2xl border border-subtle bg-surface p-5"
              >
                <div className="space-y-1.5 min-w-0">
                  <div className="flex flex-wrap items-center gap-2 text-xs">
                    <span className="rounded-md bg-surface-raised border border-subtle px-2 py-0.5 font-semibold text-sky-400 capitalize">
                      {item.category}
                    </span>
                    <span className="flex items-center gap-0.5 text-amber-400">
                      {Array.from({ length: item.rating }).map((_, idx) => (
                        <Star key={idx} className="h-3 w-3 fill-current" />
                      ))}
                    </span>
                    <span className="text-ink-muted">
                      by {item.authorName} • {item.createdAt}
                    </span>
                  </div>
                  <h3 className="font-display text-base font-bold text-ink">{item.title}</h3>
                  <p className="text-sm text-ink-secondary leading-relaxed">{item.message}</p>
                </div>

                <button
                  type="button"
                  onClick={() => upvoteFeedback(item.id)}
                  className="shrink-0 flex flex-col items-center justify-center rounded-xl border border-subtle bg-surface-raised px-3 py-2 hover:border-sky-500/50 hover:text-sky-400 transition-colors cursor-pointer"
                >
                  <ThumbsUp className="h-4 w-4" />
                  <span className="font-mono-code text-xs font-bold mt-1">{item.votes}</span>
                </button>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
