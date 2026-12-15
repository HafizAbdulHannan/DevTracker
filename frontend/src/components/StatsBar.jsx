function formatMins(mins) {
  if (mins < 60) return `${mins}m`;
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  return m === 0 ? `${h}h` : `${h}h ${m}m`;
}

export function StatsBar({ summary }) {
  const cards = [
    {
      label: 'Consistency',
      value: `${summary.consistencyScore}%`,
      accent: 'text-blue-600',
    },
    {
      label: 'Completed',
      value: `${summary.completedTasks} / ${summary.totalTasks}`,
      accent: 'text-slate-900',
    },
    {
      label: 'Time Logged',
      value: formatMins(summary.totalMinutesSpent),
      accent: 'text-slate-900',
    },
    {
      label: 'Planned Target',
      value: formatMins(summary.totalMinutesTarget),
      accent: 'text-slate-600',
    },
  ];

  return (
    <section className="grid grid-cols-2 sm:grid-cols-4 gap-3.5">
      {cards.map((card) => (
        <div key={card.label} className="rounded-2xl card-clean p-4 sm:p-5">
          <p className="text-xs font-medium text-slate-500">{card.label}</p>
          <p className={`mt-1.5 font-mono-code text-2xl font-bold ${card.accent}`}>
            {card.value}
          </p>
        </div>
      ))}
    </section>
  );
}
