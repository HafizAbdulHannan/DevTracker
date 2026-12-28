import { useEffect, useState } from 'react';
import { Code2, Lightbulb, Newspaper, Wrench } from 'lucide-react';
import { CompilerWorkspace } from './CompilerWorkspace.jsx';
import { DeveloperTools } from './DeveloperTools.jsx';
import { DeveloperTips } from './DeveloperTips.jsx';
import { DeveloperNews } from './DeveloperNews.jsx';

const DEV_MODULES = [
  { id: 'compiler', label: 'Code Compiler', icon: Code2 },
  { id: 'tools', label: 'Developer Tools', icon: Wrench },
  { id: 'tips', label: 'Tips & Tricks', icon: Lightbulb },
  { id: 'news', label: 'Developer News', icon: Newspaper },
];

export function DeveloperHub({
  initialTab = 'compiler',
  initialLanguage = '',
  isAuthenticated = true,
  rememberDrafts = true,
  onRequestAuth,
}) {
  const [activeTab, setActiveTab] = useState(() =>
    DEV_MODULES.some((m) => m.id === initialTab) ? initialTab : 'compiler'
  );

  useEffect(() => {
    if (DEV_MODULES.some((m) => m.id === initialTab)) {
      setActiveTab(initialTab);
    }
  }, [initialTab]);

  return (
    <div className="space-y-6 dt-reveal">
      {/* 4-Module Role Switcher */}
      <div
        role="tablist"
        aria-label="Developer workspace modules"
        className="grid grid-cols-2 sm:inline-flex items-center gap-1.5 rounded-2xl border border-slate-200 bg-white p-1.5 w-full sm:w-auto"
      >
        {DEV_MODULES.map((mod) => {
          const Icon = mod.icon;
          const active = activeTab === mod.id;
          return (
            <button
              key={mod.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setActiveTab(mod.id)}
              className={`inline-flex items-center justify-center gap-2 rounded-xl px-3.5 sm:px-4 py-2 sm:py-2.5 text-xs sm:text-sm font-semibold cursor-pointer transition-all ${
                active
                  ? 'bg-blue-600 text-white shadow-sm shadow-blue-600/20'
                  : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'
              }`}
            >
              <Icon className="h-4 w-4 shrink-0" />
              <span className="truncate">{mod.label}</span>
            </button>
          );
        })}
      </div>

      {activeTab === 'compiler' ? (
        <CompilerWorkspace
          initialLanguage={initialLanguage}
          isAuthenticated={isAuthenticated}
          rememberDrafts={rememberDrafts}
          onRequestAuth={onRequestAuth}
        />
      ) : activeTab === 'tools' ? (
        <DeveloperTools />
      ) : activeTab === 'tips' ? (
        <DeveloperTips />
      ) : (
        <DeveloperNews />
      )}
    </div>
  );
}
