import { useState } from 'react';
import { CheckCircle2, Clock, Mail, MapPin, MessageSquare, Send } from 'lucide-react';
import { useTracker } from '../context/TrackerContext';

export function ContactPage() {
  const { pushToast } = useTracker();
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [topic, setTopic] = useState('General Inquiry');
  const [message, setMessage] = useState('');
  const [ticketId, setTicketId] = useState<string | null>(null);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const id = `DT-${Math.floor(100000 + Math.random() * 900000)}`;
    setTicketId(id);
    pushToast({
      title: 'Message received',
      description: `Reference ticket ${id} logged successfully.`,
      tone: 'success',
    });
    setName('');
    setEmail('');
    setMessage('');
  };

  return (
    <div className="mx-auto max-w-5xl px-4 sm:px-6 py-14 space-y-10">
      <div className="max-w-2xl space-y-3">
        <h1 className="font-display text-4xl font-bold text-ink">Contact DevTracker</h1>
        <p className="text-sm sm:text-base text-ink-secondary leading-relaxed">
          Have a partnership idea, team onboarding question, bug report, or MERN collaboration
          request? Drop a direct message below.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        {/* Direct Info */}
        <div className="lg:col-span-5 space-y-4">
          {[
            {
              icon: Mail,
              label: 'Direct Engineering Support',
              value: 'support@devtracker.pk',
              sub: 'Ideal for technical questions & security disclosures',
            },
            {
              icon: MapPin,
              label: 'Headquarters',
              value: 'Lahore & Islamabad, Pakistan',
              sub: 'Proudly Built in Pakistan for builders worldwide',
            },
            {
              icon: Clock,
              label: 'Response Window',
              value: 'Within 24 Business Hours',
              sub: 'Mon–Sat, 09:00–20:00 PKT (UTC+5)',
            },
            {
              icon: MessageSquare,
              label: 'Creator Direct',
              value: 'Hafiz Abdul Hannan',
              sub: 'Lead Architect & Full-Stack MERN Developer',
            },
          ].map((item) => {
            const Icon = item.icon;
            return (
              <div
                key={item.label}
                className="flex items-start gap-3.5 rounded-2xl border border-subtle bg-surface p-5"
              >
                <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-sky-500/15 text-sky-400 shrink-0">
                  <Icon className="h-5 w-5" />
                </span>
                <div>
                  <p className="text-xs text-ink-muted">{item.label}</p>
                  <p className="text-sm font-semibold text-ink mt-0.5">{item.value}</p>
                  <p className="text-xs text-ink-secondary mt-1">{item.sub}</p>
                </div>
              </div>
            );
          })}
        </div>

        {/* Form */}
        <div className="lg:col-span-7 rounded-2xl card-clean p-6 sm:p-8">
          {ticketId ? (
            <div className="rounded-2xl border border-brand bg-brand-soft p-6 space-y-3 text-center">
              <CheckCircle2 className="h-10 w-10 text-brand mx-auto" />
              <h2 className="font-display text-2xl font-bold text-ink">Message Sent!</h2>
              <p className="text-sm text-ink-secondary">
                Your inquiry has been queued under ticket{' '}
                <code className="font-mono-code font-bold text-brand">{ticketId}</code>.
              </p>
              <button
                type="button"
                onClick={() => setTicketId(null)}
                className="mt-2 rounded-xl bg-blue-600 px-5 py-2 text-xs font-semibold text-white cursor-pointer"
              >
                Send another message
              </button>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-4">
              <h2 className="font-display text-xl font-bold text-ink">Send a direct message</h2>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-ink-secondary mb-1">Your Name</label>
                  <input
                    type="text"
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="Full name"
                    className="w-full rounded-xl border border-subtle bg-surface-raised px-3.5 py-2.5 text-sm text-ink"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-ink-secondary mb-1">Email Address</label>
                  <input
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="you@example.com"
                    className="w-full rounded-xl border border-subtle bg-surface-raised px-3.5 py-2.5 text-sm text-ink"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-ink-secondary mb-1">Topic</label>
                <select
                  value={topic}
                  onChange={(e) => setTopic(e.target.value)}
                  className="w-full rounded-xl border border-subtle bg-surface-raised px-3.5 py-2.5 text-sm text-ink"
                >
                  <option>General Inquiry</option>
                  <option>Feature Collaboration</option>
                  <option>Bug Report / Technical Issue</option>
                  <option>Enterprise / Team Access</option>
                  <option>Privacy &amp; Account Support</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-medium text-ink-secondary mb-1">Message</label>
                <textarea
                  required
                  rows={5}
                  value={message}
                  onChange={(e) => setMessage(e.target.value)}
                  placeholder="Share context, goals, or screenshots/steps if reporting a bug..."
                  className="w-full rounded-xl border border-subtle bg-surface-raised px-3.5 py-2.5 text-sm text-ink resize-none"
                />
              </div>

              <button
                type="submit"
                className="inline-flex items-center gap-2 rounded-xl bg-blue-600 px-6 py-3 text-sm font-semibold text-white hover:bg-blue-700 cursor-pointer"
              >
                <Send className="h-4 w-4" /> Send message
              </button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
