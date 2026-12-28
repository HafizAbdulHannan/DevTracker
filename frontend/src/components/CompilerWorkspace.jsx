import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Bookmark,
  Check,
  ChevronDown,
  Code2,
  Copy,
  Download,
  FolderOpen,
  Loader2,
  Monitor,
  Play,
  RotateCcw,
  Save,
  Search,
  Smartphone,
  Terminal,
  Trash2,
  X,
} from 'lucide-react';
import {
  createSnippet,
  deleteSnippet,
  fetchCompilerLanguages,
  fetchSnippets,
  runCompilerCode,
  transformCompilerCode,
  updateSnippet,
} from '../services/api.js';
import { COMPILER_LANGUAGES, LANGUAGE_MAP } from '../data/compilerTemplates.js';

const DRAFTS_STORAGE_KEY = 'devtracker_compiler_drafts_v1';

function loadSavedDrafts() {
  try {
    const raw = window.localStorage.getItem(DRAFTS_STORAGE_KEY);
    return raw ? JSON.parse(raw) : {};
  } catch {
    return {};
  }
}

function saveDrafts(drafts) {
  try {
    window.localStorage.setItem(DRAFTS_STORAGE_KEY, JSON.stringify(drafts));
  } catch {
    // ignore quota errors
  }
}

function escapeCloseScript(str = '') {
  return String(str || '').replace(/<\/script>/gi, '<\\/script>');
}

function escapeHtml(str = '') {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

const CONSOLE_BRIDGE_SCRIPT = `
<script>
(function () {
  function serialize(arg) {
    if (arg === null) return 'null';
    if (arg === undefined) return 'undefined';
    if (typeof arg === 'string') return arg;
    if (arg instanceof Error) return arg.stack || arg.message;
    try { return JSON.stringify(arg, null, 2); } catch { return String(arg); }
  }
  function emit(level, args) {
    try {
      window.parent.postMessage({
        __devtrackerSandbox: true,
        level: level,
        text: Array.prototype.slice.call(args).map(serialize).join(' ')
      }, '*');
    } catch {}
  }
  ['log', 'info', 'warn', 'error'].forEach(function (fn) {
    var orig = console[fn];
    console[fn] = function () {
      emit(fn, arguments);
      if (orig) orig.apply(console, arguments);
    };
  });
  window.addEventListener('error', function (e) {
    emit('error', [e.message + (e.lineno ? ' (line ' + e.lineno + ')' : '')]);
  });
  window.addEventListener('unhandledrejection', function (e) {
    emit('error', ['Unhandled Promise Rejection: ' + serialize(e.reason)]);
  });
})();
</script>`;

function buildWebSrcDoc({ html, css, js }) {
  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8" />
<meta name="viewport" content="width=device-width, initial-scale=1.0" />
<style>${css || ''}</style>
${CONSOLE_BRIDGE_SCRIPT}
</head>
<body>
${html || ''}
<script>
try {
${escapeCloseScript(js || '')}
} catch (err) {
  console.error(err);
}
</script>
</body>
</html>`;
}

function buildHtmlSrcDoc(htmlCode) {
  const src = String(htmlCode || '');
  if (/<head[^>]*>/i.test(src)) {
    return src.replace(/<head[^>]*>/i, (m) => `${m}\n${CONSOLE_BRIDGE_SCRIPT}`);
  }
  return `<!DOCTYPE html><html><head><meta charset="UTF-8" />${CONSOLE_BRIDGE_SCRIPT}</head><body>${src}</body></html>`;
}

function buildCssSrcDoc(cssCode) {
  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8" />
<style>${cssCode || ''}</style>
${CONSOLE_BRIDGE_SCRIPT}
</head>
<body>
  <div class="demo-card">
    <h2 class="demo-title">CSS Live Preview</h2>
    <p class="demo-text">Edit selectors (.demo-card, .demo-title, .demo-text, .demo-pill) or body rules on the left.</p>
    <span class="demo-pill">DevTracker CSS</span>
  </div>
</body>
</html>`;
}

function buildTailwindSrcDoc(markup) {
  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8" />
<meta name="viewport" content="width=device-width, initial-scale=1.0" />
<script src="https://cdn.tailwindcss.com"></script>
${CONSOLE_BRIDGE_SCRIPT}
</head>
<body class="m-0">
${markup || ''}
</body>
</html>`;
}

function renderLightweightMarkdown(md = '') {
  const lines = String(md || '').replace(/\r\n/g, '\n').split('\n');
  const out = [];
  let inCode = false;
  let codeBuf = [];
  let inList = false;

  const formatInline = (text) =>
    escapeHtml(text)
      .replace(/`([^`]+)`/g, '<code>$1</code>')
      .replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')
      .replace(/\*([^*]+)\*/g, '<em>$1</em>')
      .replace(
        /\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)/g,
        '<a href="$2" target="_blank" rel="noreferrer">$1</a>'
      );

  const closeList = () => {
    if (inList) {
      out.push('</ul>');
      inList = false;
    }
  };

  for (const line of lines) {
    if (/^```/.test(line.trim())) {
      closeList();
      if (!inCode) {
        inCode = true;
        codeBuf = [];
      } else {
        out.push(`<pre><code>${escapeHtml(codeBuf.join('\n'))}</code></pre>`);
        inCode = false;
      }
      continue;
    }
    if (inCode) {
      codeBuf.push(line);
      continue;
    }
    if (!line.trim()) {
      closeList();
      continue;
    }
    const hMatch = line.match(/^(#{1,4})\s+(.*)$/);
    if (hMatch) {
      closeList();
      const lvl = hMatch[1].length;
      out.push(`<h${lvl}>${formatInline(hMatch[2])}</h${lvl}>`);
      continue;
    }
    if (/^>\s?/.test(line)) {
      closeList();
      out.push(`<blockquote>${formatInline(line.replace(/^>\s?/, ''))}</blockquote>`);
      continue;
    }
    if (/^[-*+]\s+/.test(line.trim())) {
      if (!inList) {
        out.push('<ul>');
        inList = true;
      }
      out.push(`<li>${formatInline(line.trim().replace(/^[-*+]\s+/, ''))}</li>`);
      continue;
    }
    if (/^---+$/.test(line.trim())) {
      closeList();
      out.push('<hr />');
      continue;
    }
    closeList();
    out.push(`<p>${formatInline(line)}</p>`);
  }
  closeList();
  if (inCode) out.push(`<pre><code>${escapeHtml(codeBuf.join('\n'))}</code></pre>`);
  return out.join('\n');
}

function buildMarkdownSrcDoc(mdCode) {
  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8" />
<style>
  body { margin: 0; padding: 24px 28px; font-family: system-ui, -apple-system, sans-serif; color: #0f172a; line-height: 1.65; background: #ffffff; }
  h1 { font-size: 24px; margin: 0 0 12px; border-bottom: 1px solid #e2e8f0; padding-bottom: 8px; }
  h2 { font-size: 18px; margin: 20px 0 8px; color: #1e3a8a; }
  h3 { font-size: 15px; margin: 16px 0 6px; }
  p { margin: 0 0 12px; font-size: 14px; }
  ul { margin: 0 0 14px; padding-left: 20px; font-size: 14px; }
  li { margin: 4px 0; }
  code { background: #eff6ff; color: #1d4ed8; padding: 2px 6px; border-radius: 6px; font-family: ui-monospace, monospace; font-size: 12.5px; }
  pre { background: #0f172a; color: #e2e8f0; padding: 14px 16px; border-radius: 12px; overflow-x: auto; margin: 14px 0; }
  pre code { background: transparent; color: inherit; padding: 0; }
  blockquote { margin: 14px 0; padding: 10px 14px; border-left: 3px solid #2563eb; background: #f8fafc; color: #334155; border-radius: 0 8px 8px 0; }
  a { color: #2563eb; text-decoration: underline; }
  hr { border: none; border-top: 1px solid #e2e8f0; margin: 18px 0; }
</style>
</head>
<body>${renderLightweightMarkdown(mdCode)}</body>
</html>`;
}

function buildVueSrcDoc(vueCode) {
  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8" />
<meta name="viewport" content="width=device-width, initial-scale=1.0" />
<style>
  html, body { margin: 0; padding: 0; background: #f8fafc; color: #0f172a; font-family: system-ui, sans-serif; }
  .dt-err { margin: 16px; padding: 14px 16px; border-radius: 12px; background: #fff1f2; border: 1px solid #fecdd3; color: #be123c; font-family: ui-monospace, monospace; font-size: 12px; white-space: pre-wrap; }
</style>
${CONSOLE_BRIDGE_SCRIPT}
<script crossorigin src="https://cdn.jsdelivr.net/npm/vue@3.5.13/dist/vue.global.prod.js" onerror="this.onerror=null;this.src='https://unpkg.com/vue@3.5.13/dist/vue.global.prod.js'"></script>
</head>
<body>
<div id="app"></div>
<script>
(function () {
  var appEl = document.getElementById('app');
  function showErr(err) {
    var msg = (err && (err.stack || err.message)) ? (err.stack || err.message) : String(err);
    console.error(msg);
    appEl.innerHTML = '<div class="dt-err"><strong>Vue 3 Runtime Error</strong>\\n\\n' + msg.replace(/</g, '&lt;') + '</div>';
  }
  function boot() {
    if (!window.Vue) {
      showErr('Could not load Vue 3 runtime. Please check your internet connection.');
      return;
    }
    try {
      ${escapeCloseScript(vueCode || '')}
    } catch (err) {
      showErr(err);
    }
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})();
</script>
</body>
</html>`;
}

function buildReactSrcDoc(compiledJs) {
  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8" />
<meta name="viewport" content="width=device-width, initial-scale=1.0" />
<style>
  html, body { margin: 0; padding: 0; background: #ffffff; color: #0f172a; font-family: system-ui, -apple-system, sans-serif; }
  .dt-err { margin: 16px; padding: 14px 16px; border-radius: 12px; background: #fff1f2; border: 1px solid #fecdd3; color: #be123c; font-family: ui-monospace, monospace; font-size: 12px; white-space: pre-wrap; }
</style>
${CONSOLE_BRIDGE_SCRIPT}
<script crossorigin src="https://cdn.jsdelivr.net/npm/react@18.3.1/umd/react.production.min.js" onerror="this.onerror=null;this.src='https://unpkg.com/react@18.3.1/umd/react.production.min.js'"></script>
<script crossorigin src="https://cdn.jsdelivr.net/npm/react-dom@18.3.1/umd/react-dom.production.min.js" onerror="this.onerror=null;this.src='https://unpkg.com/react-dom@18.3.1/umd/react-dom.production.min.js'"></script>
</head>
<body>
<div id="root"></div>
<script>
(function () {
  var rootEl = document.getElementById('root');
  function showErr(err) {
    var msg = (err && (err.stack || err.message)) ? (err.stack || err.message) : String(err);
    console.error(msg);
    rootEl.innerHTML = '<div class="dt-err"><strong>React Runtime Error</strong>\\n\\n' + msg.replace(/</g, '&lt;') + '</div>';
  }
  function boot() {
    if (!window.React || !window.ReactDOM) {
      showErr('Could not load React runtime. Please check your internet connection.');
      return;
    }
    try {
      ${escapeCloseScript(compiledJs)}
      var AppComp = window.__DEVTRACKER_APP__;
      if (typeof AppComp !== 'function') {
        showErr('No default React component exported. Export a component via "export default function App() { ... }".');
        return;
      }
      var ErrorBoundary = (function () {
        function EB(props) { React.Component.call(this, props); this.state = { error: null }; }
        EB.prototype = Object.create(React.Component.prototype);
        EB.prototype.constructor = EB;
        EB.getDerivedStateFromError = function (error) { return { error: error }; };
        EB.prototype.componentDidCatch = function (error) { console.error(error); };
        EB.prototype.render = function () {
          if (this.state.error) {
            return React.createElement('div', { className: 'dt-err' }, 'React Render Error:\\n' + (this.state.error.message || String(this.state.error)));
          }
          return this.props.children;
        };
        return EB;
      })();
      ReactDOM.createRoot(rootEl).render(
        React.createElement(ErrorBoundary, null, React.createElement(AppComp))
      );
    } catch (err) {
      showErr(err);
    }
  }
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot);
  } else {
    boot();
  }
})();
</script>
</body>
</html>`;
}

function buildAngularSrcDoc(compiledJs, selector = 'app-root') {
  const safeTag = /^[a-z][a-z0-9-]*$/i.test(selector) ? selector : 'app-root';
  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8" />
<meta name="viewport" content="width=device-width, initial-scale=1.0" />
<style>
  html, body { margin: 0; padding: 0; background: #f8fafc; color: #0f172a; font-family: system-ui, -apple-system, sans-serif; }
  .dt-ng-load { padding: 28px; text-align: center; font-size: 13px; color: #64748b; }
  .dt-err { margin: 16px; padding: 14px 16px; border-radius: 12px; background: #fff1f2; border: 1px solid #fecdd3; color: #be123c; font-family: ui-monospace, monospace; font-size: 12px; white-space: pre-wrap; }
</style>
${CONSOLE_BRIDGE_SCRIPT}
<script src="https://cdn.jsdelivr.net/npm/zone.js@0.14.10/bundles/zone.umd.min.js" onerror="this.onerror=null;this.src='https://unpkg.com/zone.js@0.14.10/bundles/zone.umd.min.js'"></script>
<script type="importmap">
{
  "imports": {
    "@angular/compiler": "https://esm.sh/@angular/compiler@18.2.13?bundle-deps",
    "@angular/core": "https://esm.sh/@angular/core@18.2.13?external=rxjs",
    "@angular/common": "https://esm.sh/@angular/common@18.2.13?external=@angular/core,rxjs",
    "@angular/forms": "https://esm.sh/@angular/forms@18.2.13?external=@angular/core,@angular/common,rxjs",
    "@angular/platform-browser": "https://esm.sh/@angular/platform-browser@18.2.13?external=@angular/core,@angular/common,rxjs",
    "rxjs": "https://esm.sh/rxjs@7.8.1?bundle",
    "rxjs/operators": "https://esm.sh/rxjs@7.8.1/operators?bundle"
  }
}
</script>
</head>
<body>
<${safeTag}><div class="dt-ng-load">Booting Angular 18 runtime...</div></${safeTag}>
<div id="dt-ng-err"></div>
<script type="module">
import '@angular/compiler';
import { bootstrapApplication as __dtBootstrapApp } from '@angular/platform-browser';

function __dtShowErr(err) {
  const msg = err && (err.stack || err.message) ? (err.stack || err.message) : String(err);
  console.error(msg);
  const el = document.getElementById('dt-ng-err');
  if (el) {
    el.innerHTML = '<div class="dt-err"><strong>Angular Runtime Error</strong>\\n\\n' + msg.replace(/</g, '&lt;') + '</div>';
  }
}

window.addEventListener('error', (e) => __dtShowErr(e.error || e.message));
window.addEventListener('unhandledrejection', (e) => __dtShowErr(e.reason));

${escapeCloseScript(compiledJs)}

if (typeof window.__DEVTRACKER_NG_ROOT__ === 'function') {
  __dtBootstrapApp(window.__DEVTRACKER_NG_ROOT__).catch(__dtShowErr);
} else {
  __dtShowErr('No @Component class found. Define an @Component({ selector: "app-root", standalone: true, template: "..." }) class.');
}
</script>
</body>
</html>`;
}

export function CompilerWorkspace({
  initialLanguage = '',
  isAuthenticated = true,
  rememberDrafts = true,
  onRequestAuth,
}) {
  const [langId, setLangId] = useState(() =>
    initialLanguage && LANGUAGE_MAP[initialLanguage] ? initialLanguage : 'web'
  );
  const [webTab, setWebTab] = useState('html');
  const [drafts, setDrafts] = useState(() => (rememberDrafts ? loadSavedDrafts() : {}));
  const [engineMap, setEngineMap] = useState({});
  const [fontSize, setFontSize] = useState(13);
  const [autoRunWeb, setAutoRunWeb] = useState(true);
  const [previewWidth, setPreviewWidth] = useState('desktop');
  const [showStdin, setShowStdin] = useState(false);
  const [stdin, setStdin] = useState('');

  // Cloud Saved Snippets (MongoDB Atlas)
  const [snippets, setSnippets] = useState([]);
  const [snippetsOpen, setSnippetsOpen] = useState(false);
  const [snippetsLoading, setSnippetsLoading] = useState(false);
  const [saveDialogOpen, setSaveDialogOpen] = useState(false);
  const [snippetTitle, setSnippetTitle] = useState('');
  const [activeSnippetId, setActiveSnippetId] = useState(null);
  const [savingSnippet, setSavingSnippet] = useState(false);
  const [snippetNotice, setSnippetNotice] = useState('');
  const snippetsMenuRef = useRef(null);

  useEffect(() => {
    if (initialLanguage && LANGUAGE_MAP[initialLanguage]) {
      setLangId(initialLanguage);
    }
  }, [initialLanguage]);

  // Clean "+ More" searchable dropdown for the 19 extra languages
  const [moreMenuOpen, setMoreMenuOpen] = useState(false);
  const [moreSearch, setMoreSearch] = useState('');
  const moreMenuRef = useRef(null);

  const [running, setRunning] = useState(false);
  const [copied, setCopied] = useState(false);
  const [copiedOut, setCopiedOut] = useState(false);

  const [previewDoc, setPreviewDoc] = useState('');
  const [previewNonce, setPreviewNonce] = useState(0);
  const [consoleLogs, setConsoleLogs] = useState([]);
  const [compileErrBox, setCompileErrBox] = useState('');
  const [compileMs, setCompileMs] = useState(null);

  const [runResult, setRunResult] = useState(null);
  const [runError, setRunError] = useState('');

  const textareaRef = useRef(null);
  const gutterRef = useRef(null);

  const langMeta = LANGUAGE_MAP[langId] || COMPILER_LANGUAGES[0];
  const isWeb = langMeta.mode === 'web';
  const isInstantBrowserMode =
    langMeta.mode === 'web' ||
    langMeta.mode === 'html' ||
    langMeta.mode === 'css' ||
    langMeta.mode === 'vue' ||
    langMeta.mode === 'tailwind' ||
    langMeta.mode === 'markdown';
  const isBrowserPreview =
    isInstantBrowserMode || langMeta.mode === 'react' || langMeta.mode === 'angular';

  useEffect(() => {
    let active = true;
    fetchCompilerLanguages()
      .then((res) => {
        if (!active || !Array.isArray(res?.languages)) return;
        const map = {};
        for (const item of res.languages) {
          map[item.id] = item.engine;
        }
        setEngineMap(map);
      })
      .catch(() => {});

    if (!isAuthenticated) {
      setSnippets([]);
      setSnippetsLoading(false);
      return () => {
        active = false;
      };
    }

    setSnippetsLoading(true);
    fetchSnippets()
      .then((res) => {
        if (active && Array.isArray(res?.snippets)) {
          setSnippets(res.snippets);
        }
      })
      .catch(() => {})
      .finally(() => {
        if (active) setSnippetsLoading(false);
      });

    return () => {
      active = false;
    };
  }, [isAuthenticated]);

  useEffect(() => {
    if (!snippetsOpen) return undefined;
    const onOut = (e) => {
      if (snippetsMenuRef.current && !snippetsMenuRef.current.contains(e.target)) {
        setSnippetsOpen(false);
      }
    };
    const onEsc = (e) => {
      if (e.key === 'Escape') setSnippetsOpen(false);
    };
    document.addEventListener('mousedown', onOut);
    window.addEventListener('keydown', onEsc);
    return () => {
      document.removeEventListener('mousedown', onOut);
      window.removeEventListener('keydown', onEsc);
    };
  }, [snippetsOpen]);

  useEffect(() => {
    if (!moreMenuOpen) return undefined;
    const handleOutside = (e) => {
      if (moreMenuRef.current && !moreMenuRef.current.contains(e.target)) {
        setMoreMenuOpen(false);
      }
    };
    const handleEsc = (e) => {
      if (e.key === 'Escape') setMoreMenuOpen(false);
    };
    document.addEventListener('mousedown', handleOutside);
    window.addEventListener('keydown', handleEsc);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      window.removeEventListener('keydown', handleEsc);
    };
  }, [moreMenuOpen]);

  useEffect(() => {
    const onMsg = (event) => {
      const payload = event.data;
      if (!payload || !payload.__devtrackerSandbox) return;
      setConsoleLogs((prev) => [
        ...prev.slice(-80),
        {
          id: `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          level: payload.level || 'log',
          text: String(payload.text || ''),
        },
      ]);
    };
    window.addEventListener('message', onMsg);
    return () => window.removeEventListener('message', onMsg);
  }, []);

  const currentWebFiles = useMemo(() => {
    const saved = drafts.web || {};
    return {
      html: saved.html ?? LANGUAGE_MAP.web.webFiles.html,
      css: saved.css ?? LANGUAGE_MAP.web.webFiles.css,
      js: saved.js ?? LANGUAGE_MAP.web.webFiles.js,
    };
  }, [drafts]);

  const currentCode = useMemo(() => {
    if (isWeb) return currentWebFiles[webTab] ?? '';
    return drafts[langId] ?? langMeta.starter ?? '';
  }, [isWeb, currentWebFiles, webTab, drafts, langId, langMeta]);

  const updateCurrentCode = useCallback(
    (nextValue) => {
      setDrafts((prev) => {
        const updated = isWeb
          ? {
              ...prev,
              web: {
                ...(prev.web || LANGUAGE_MAP.web.webFiles),
                [webTab]: nextValue,
              },
            }
          : { ...prev, [langId]: nextValue };
        if (rememberDrafts) saveDrafts(updated);
        return updated;
      });
    },
    [isWeb, webTab, langId, rememberDrafts]
  );

  const lineCount = useMemo(() => Math.max(1, currentCode.split('\n').length), [currentCode]);

  const renderInstantPreview = useCallback(
    (mode, webFiles, code) => {
      setConsoleLogs([]);
      if (mode === 'web') setPreviewDoc(buildWebSrcDoc(webFiles));
      else if (mode === 'html') setPreviewDoc(buildHtmlSrcDoc(code));
      else if (mode === 'css') setPreviewDoc(buildCssSrcDoc(code));
      else if (mode === 'vue') setPreviewDoc(buildVueSrcDoc(code));
      else if (mode === 'tailwind') setPreviewDoc(buildTailwindSrcDoc(code));
      else if (mode === 'markdown') setPreviewDoc(buildMarkdownSrcDoc(code));
    },
    []
  );

  const handleRun = useCallback(async () => {
    if (running) return;
    setRunError('');
    setCompileErrBox('');

    if (isInstantBrowserMode) {
      renderInstantPreview(langMeta.mode, currentWebFiles, currentCode);
      setPreviewNonce((n) => n + 1);
      return;
    }

    if (langMeta.mode === 'react' || langMeta.mode === 'angular') {
      setRunning(true);
      setConsoleLogs([]);
      try {
        const res = await transformCompilerCode({
          language: langMeta.mode,
          code: currentCode,
        });
        setCompileMs(res.durationMs ?? 2);
        if (langMeta.mode === 'react') {
          setPreviewDoc(buildReactSrcDoc(res.compiled));
        } else {
          setPreviewDoc(buildAngularSrcDoc(res.compiled, res.selector || 'app-root'));
        }
        setPreviewNonce((n) => n + 1);
      } catch (err) {
        setCompileErrBox(err.message || `${langMeta.label} compilation failed.`);
      } finally {
        setRunning(false);
      }
      return;
    }

    setRunning(true);
    try {
      const res = await runCompilerCode({
        language: langId,
        code: currentCode,
        stdin,
      });
      setRunResult(res);
    } catch (err) {
      setRunError(err.message || 'Execution failed. Please try again.');
    } finally {
      setRunning(false);
    }
  }, [
    running,
    isInstantBrowserMode,
    renderInstantPreview,
    langMeta.mode,
    langMeta.label,
    currentWebFiles,
    currentCode,
    langId,
    stdin,
  ]);

  // Debounced auto-preview for instant browser modes (Web, HTML, CSS, Vue, Tailwind, Markdown)
  useEffect(() => {
    if (!autoRunWeb || !isInstantBrowserMode) return undefined;
    const timer = window.setTimeout(() => {
      renderInstantPreview(langMeta.mode, currentWebFiles, currentCode);
    }, 350);
    return () => window.clearTimeout(timer);
  }, [autoRunWeb, isInstantBrowserMode, renderInstantPreview, langMeta.mode, currentWebFiles, currentCode]);

  // Auto-boot React & Angular when selected so preview renders right away
  useEffect(() => {
    setCompileErrBox('');
    setCompileMs(null);
    if (langMeta.mode === 'react' || langMeta.mode === 'angular') {
      void handleRun();
    } else if (!isBrowserPreview) {
      setRunError('');
      setRunResult(null);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [langId]);

  const handleEditorKeyDown = (e) => {
    if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
      e.preventDefault();
      void handleRun();
      return;
    }

    const el = e.target;
    const start = el.selectionStart;
    const end = el.selectionEnd;

    if (e.key === 'Tab') {
      e.preventDefault();
      if (e.shiftKey) {
        const lineStart = currentCode.lastIndexOf('\n', start - 1) + 1;
        if (currentCode.slice(lineStart, lineStart + 2) === '  ') {
          const next = currentCode.slice(0, lineStart) + currentCode.slice(lineStart + 2);
          updateCurrentCode(next);
          window.requestAnimationFrame(() => {
            el.selectionStart = Math.max(lineStart, start - 2);
            el.selectionEnd = Math.max(lineStart, end - 2);
          });
        }
      } else {
        const next = `${currentCode.slice(0, start)}  ${currentCode.slice(end)}`;
        updateCurrentCode(next);
        window.requestAnimationFrame(() => {
          el.selectionStart = el.selectionEnd = start + 2;
        });
      }
      return;
    }

    if (e.key === 'Enter') {
      const lineStart = currentCode.lastIndexOf('\n', start - 1) + 1;
      const lineText = currentCode.slice(lineStart, start);
      const indentMatch = lineText.match(/^\s*/);
      const indent = indentMatch ? indentMatch[0] : '';
      const extraIndent = /[{:(]\s*$/.test(lineText) ? '  ' : '';
      if (indent || extraIndent) {
        e.preventDefault();
        const insertion = `\n${indent}${extraIndent}`;
        const next = `${currentCode.slice(0, start)}${insertion}${currentCode.slice(end)}`;
        updateCurrentCode(next);
        window.requestAnimationFrame(() => {
          el.selectionStart = el.selectionEnd = start + insertion.length;
        });
      }
    }
  };

  const handleResetStarter = () => {
    setDrafts((prev) => {
      const next = { ...prev };
      delete next[langId];
      if (rememberDrafts) saveDrafts(next);
      return next;
    });
    setRunResult(null);
    setRunError('');
    setCompileErrBox('');
  };

  const handleCopyCode = async () => {
    try {
      await navigator.clipboard.writeText(currentCode);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1500);
    } catch {
      // ignore
    }
  };

  const handleDownloadCode = () => {
    const ext = isWeb ? webTab : langMeta.ext;
    const filename = isWeb ? `index.${ext}` : `devtracker-sample.${ext}`;
    const blob = new Blob([currentCode], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleCopyOutput = async () => {
    const combined = [runResult?.compileError, runResult?.stdout, runResult?.stderr]
      .filter(Boolean)
      .join('\n');
    if (!combined) return;
    try {
      await navigator.clipboard.writeText(combined);
      setCopiedOut(true);
      window.setTimeout(() => setCopiedOut(false), 1500);
    } catch {
      // ignore
    }
  };

  const handleSaveSnippet = async (e) => {
    e.preventDefault();
    const cleanTitle = snippetTitle.trim();
    if (!cleanTitle || savingSnippet) return;
    setSavingSnippet(true);
    setSnippetNotice('');
    try {
      const payload = {
        title: cleanTitle,
        language: langId,
        code: isWeb ? '' : currentCode,
        webFiles: isWeb ? currentWebFiles : { html: '', css: '', js: '' },
        stdin,
      };
      const existing = activeSnippetId
        ? snippets.find((s) => s._id === activeSnippetId && s.language === langId)
        : null;
      if (existing) {
        const res = await updateSnippet(existing._id, payload);
        if (res?.snippet) {
          setSnippets((prev) => [
            res.snippet,
            ...prev.filter((s) => s._id !== res.snippet._id),
          ]);
          setSnippetNotice(`Updated "${res.snippet.title}"`);
        }
      } else {
        const res = await createSnippet(payload);
        if (res?.snippet) {
          setSnippets((prev) => [res.snippet, ...prev]);
          setActiveSnippetId(res.snippet._id);
          setSnippetNotice(`Saved "${res.snippet.title}"`);
        }
      }
      setSaveDialogOpen(false);
      window.setTimeout(() => setSnippetNotice(''), 2500);
    } catch (err) {
      setRunError(err.message || 'Could not save snippet.');
    } finally {
      setSavingSnippet(false);
    }
  };

  const handleLoadSnippet = (snp) => {
    if (!snp) return;
    const targetLang = LANGUAGE_MAP[snp.language] ? snp.language : 'javascript';
    setLangId(targetLang);
    setActiveSnippetId(snp._id);
    setSnippetTitle(snp.title || '');
    setStdin(snp.stdin || '');
    setDrafts((prev) => {
      const next =
        targetLang === 'web'
          ? {
              ...prev,
              web: {
                html: snp.webFiles?.html || '',
                css: snp.webFiles?.css || '',
                js: snp.webFiles?.js || '',
              },
            }
          : { ...prev, [targetLang]: snp.code || '' };
      if (rememberDrafts) saveDrafts(next);
      return next;
    });
    setSnippetsOpen(false);
    setSnippetNotice(`Loaded "${snp.title}"`);
    window.setTimeout(() => setSnippetNotice(''), 2200);
  };

  const handleDeleteSnippet = async (id, e) => {
    e.stopPropagation();
    try {
      await deleteSnippet(id);
      setSnippets((prev) => prev.filter((s) => s._id !== id));
      if (activeSnippetId === id) {
        setActiveSnippetId(null);
        setSnippetTitle('');
      }
    } catch {
      // ignore
    }
  };

  const activeEngineLabel = engineMap[langId] || langMeta.defaultEngine;
  const webGroup = useMemo(() => COMPILER_LANGUAGES.filter((l) => l.group === 'Web & UI'), []);
  const primaryGroup = useMemo(() => COMPILER_LANGUAGES.filter((l) => l.group === 'Languages'), []);
  const moreGroup = useMemo(() => COMPILER_LANGUAGES.filter((l) => l.group === 'More'), []);

  const filteredMore = useMemo(() => {
    const q = moreSearch.trim().toLowerCase();
    if (!q) return moreGroup;
    return moreGroup.filter((l) => l.label.toLowerCase().includes(q) || l.id.includes(q));
  }, [moreGroup, moreSearch]);

  const activeMoreLang = moreGroup.find((l) => l.id === langId) || null;

  return (
    <div className="space-y-5 sm:space-y-6 dt-reveal">
      {/* Compact, Clean Language Selector Ribbon — Horizontally scrollable on mobile, wrapping neatly on sm+ */}
      <div className="rounded-2xl card-clean p-3.5 sm:p-4 space-y-3">
        <div className="flex items-center gap-1.5 flex-nowrap overflow-x-auto no-scrollbar sm:flex-wrap">
          <span className="text-[11px] font-semibold text-slate-500 mr-1.5 shrink-0 whitespace-nowrap">
            Web &amp; UI
          </span>
          {webGroup.map((lang) => {
            const active = langId === lang.id;
            return (
              <button
                key={lang.id}
                type="button"
                onClick={() => setLangId(lang.id)}
                className={`shrink-0 whitespace-nowrap rounded-xl px-2.5 sm:px-3 py-1.5 text-xs font-semibold cursor-pointer transition-all ${
                  active
                    ? 'bg-blue-600 text-white shadow-xs shadow-blue-600/20'
                    : 'border border-slate-200 bg-slate-50/80 text-slate-700 hover:border-blue-300 hover:text-blue-600'
                }`}
              >
                {lang.label}
              </button>
            );
          })}
        </div>

        <div className="flex items-center gap-2 pt-2.5 border-t border-slate-100">
          <div className="flex items-center gap-1.5 flex-nowrap overflow-x-auto no-scrollbar sm:flex-wrap flex-1 min-w-0">
            <span className="text-[11px] font-semibold text-slate-500 mr-1.5 shrink-0 whitespace-nowrap">
              Languages
            </span>
            {primaryGroup.map((lang) => {
              const active = langId === lang.id;
              return (
                <button
                  key={lang.id}
                  type="button"
                  onClick={() => setLangId(lang.id)}
                  className={`shrink-0 whitespace-nowrap rounded-xl px-2.5 sm:px-3 py-1.5 text-xs font-semibold cursor-pointer transition-all ${
                    active
                      ? 'bg-blue-600 text-white shadow-xs shadow-blue-600/20'
                      : 'border border-slate-200 bg-slate-50/80 text-slate-700 hover:border-blue-300 hover:text-blue-600'
                  }`}
                >
                  {lang.label}
                </button>
              );
            })}

            {/* Active pill if a "+ More" language is selected */}
            {activeMoreLang ? (
              <span className="shrink-0 whitespace-nowrap rounded-xl bg-blue-600 px-2.5 py-1.5 text-xs font-semibold text-white shadow-xs shadow-blue-600/20">
                {activeMoreLang.label}
              </span>
            ) : null}
          </div>

          {/* Searchable "+ More" Languages Popover (kept outside overflow-x-auto so dropdown never clips!) */}
          <div className="relative shrink-0" ref={moreMenuRef}>
            <button
              type="button"
              onClick={() => {
                setMoreMenuOpen((v) => !v);
                setMoreSearch('');
              }}
              className={`inline-flex items-center gap-1 rounded-xl border px-2.5 py-1.5 text-xs font-semibold cursor-pointer transition-colors whitespace-nowrap ${
                moreMenuOpen
                  ? 'border-blue-400 bg-blue-50 text-blue-700'
                  : 'border-dashed border-slate-300 bg-white text-slate-600 hover:border-blue-400 hover:text-blue-600'
              }`}
            >
              <span>+ More ({moreGroup.length})</span>
              <ChevronDown
                className={`h-3.5 w-3.5 transition-transform ${moreMenuOpen ? 'rotate-180' : ''}`}
              />
            </button>

            {moreMenuOpen ? (
              <div className="absolute right-0 top-10 z-40 w-[min(18rem,calc(100vw-2rem))] rounded-2xl border border-slate-200 bg-white p-2.5 shadow-xl space-y-2">
                <div className="relative">
                  <Search className="h-3.5 w-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    autoFocus
                    value={moreSearch}
                    onChange={(e) => setMoreSearch(e.target.value)}
                    placeholder="Search Ruby, Swift, Bash, Zig, R..."
                    className="w-full rounded-xl input-clean pl-8 pr-3 py-1.5 text-xs"
                  />
                </div>

                <div className="grid grid-cols-2 gap-1 max-h-60 overflow-y-auto pr-0.5">
                  {filteredMore.length === 0 ? (
                    <p className="col-span-2 py-4 text-center text-xs text-slate-400">
                      No matching language
                    </p>
                  ) : (
                    filteredMore.map((lang) => {
                      const active = langId === lang.id;
                      return (
                        <button
                          key={lang.id}
                          type="button"
                          onClick={() => {
                            setLangId(lang.id);
                            setMoreMenuOpen(false);
                          }}
                          className={`rounded-lg px-2.5 py-1.5 text-left text-xs font-semibold cursor-pointer transition-colors flex items-center justify-between gap-1 ${
                            active
                              ? 'bg-blue-600 text-white'
                              : 'text-slate-700 hover:bg-blue-50 hover:text-blue-700'
                          }`}
                        >
                          <span className="truncate">{lang.label}</span>
                          {active ? <Check className="h-3 w-3 shrink-0" /> : null}
                        </button>
                      );
                    })
                  )}
                </div>
              </div>
            ) : null}
          </div>
        </div>
      </div>

      {/* Main Split-Pane Lightweight IDE — Adapts to both screen height & width */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 sm:gap-5 items-stretch">
        {/* LEFT PANE: Lightweight Code Editor */}
        <div className="lg:col-span-6 rounded-2xl card-clean overflow-hidden flex flex-col min-h-[360px] lg:h-[clamp(440px,64dvh,740px)] min-w-0">
          <div className="px-3 sm:px-3.5 py-2.5 border-b border-slate-200 bg-slate-50/80 flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              {isWeb ? (
                <div className="inline-flex rounded-lg border border-slate-200 bg-white p-0.5 text-[11px]">
                  {[
                    { id: 'html', label: 'index.html' },
                    { id: 'css', label: 'style.css' },
                    { id: 'js', label: 'script.js' },
                  ].map((tab) => (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => setWebTab(tab.id)}
                      className={`rounded-md px-2.5 py-1 font-mono-code font-semibold cursor-pointer transition-colors ${
                        webTab === tab.id
                          ? 'bg-blue-600 text-white'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      {tab.label}
                    </button>
                  ))}
                </div>
              ) : (
                <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-800">
                  <Code2 className="h-4 w-4 text-blue-600" />
                  <span className="font-mono-code">
                    {langMeta.mode === 'angular' ? 'app.component.ts' : `main.${langMeta.ext}`}
                  </span>
                  <span className="text-[10px] font-normal text-slate-400">
                    ({lineCount} lines)
                  </span>
                </div>
              )}
            </div>

            <div className="flex items-center gap-1.5">
              <div className="hidden sm:inline-flex items-center rounded-lg border border-slate-200 bg-white text-[11px] font-semibold">
                <button
                  type="button"
                  onClick={() => setFontSize((s) => Math.max(11, s - 1))}
                  title="Decrease font size"
                  className="px-2 py-1 text-slate-600 hover:text-blue-600 cursor-pointer"
                >
                  A-
                </button>
                <button
                  type="button"
                  onClick={() => setFontSize((s) => Math.min(18, s + 1))}
                  title="Increase font size"
                  className="px-2 py-1 border-l border-slate-200 text-slate-600 hover:text-blue-600 cursor-pointer"
                >
                  A+
                </button>
              </div>

              <button
                type="button"
                onClick={handleCopyCode}
                title="Copy code"
                className="rounded-lg border border-slate-200 bg-white p-1.5 text-slate-500 hover:border-blue-300 hover:text-blue-600 cursor-pointer transition-colors"
              >
                {copied ? (
                  <Check className="h-3.5 w-3.5 text-emerald-600" />
                ) : (
                  <Copy className="h-3.5 w-3.5" />
                )}
              </button>

              <button
                type="button"
                onClick={handleDownloadCode}
                title="Download file"
                className="rounded-lg border border-slate-200 bg-white p-1.5 text-slate-500 hover:border-blue-300 hover:text-blue-600 cursor-pointer transition-colors"
              >
                <Download className="h-3.5 w-3.5" />
              </button>

              <button
                type="button"
                onClick={handleResetStarter}
                title="Reset to starter code"
                className="rounded-lg border border-slate-200 bg-white p-1.5 text-slate-500 hover:border-blue-300 hover:text-blue-600 cursor-pointer transition-colors"
              >
                <RotateCcw className="h-3.5 w-3.5" />
              </button>

              {/* Save Snippet to MongoDB (or Sign in prompt for guests) */}
              {isAuthenticated ? (
                <button
                  type="button"
                  onClick={() => {
                    setSaveDialogOpen((v) => !v);
                    if (!snippetTitle) {
                      setSnippetTitle(`${langMeta.label} Sample`);
                    }
                  }}
                  title="Save snippet to your cloud account"
                  className={`rounded-lg border p-1.5 cursor-pointer transition-colors ${
                    saveDialogOpen
                      ? 'border-blue-300 bg-blue-50 text-blue-600'
                      : 'border-slate-200 bg-white text-slate-500 hover:border-blue-300 hover:text-blue-600'
                  }`}
                >
                  <Save className="h-3.5 w-3.5" />
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => onRequestAuth?.('signup')}
                  title="Sign in to save snippets to the cloud"
                  className="inline-flex items-center gap-1 rounded-lg border border-blue-200 bg-blue-50 px-2 py-1 text-[11px] font-semibold text-blue-700 hover:bg-blue-100 cursor-pointer"
                >
                  <Save className="h-3 w-3" />
                  <span className="hidden sm:inline">Save</span>
                </button>
              )}

              {/* Cloud Saved Snippets Drawer Popover */}
              {isAuthenticated ? (
              <div className="relative" ref={snippetsMenuRef}>
                <button
                  type="button"
                  onClick={() => setSnippetsOpen((v) => !v)}
                  title="Open saved cloud snippets"
                  className={`inline-flex items-center gap-1 rounded-lg border px-2 py-1.5 text-[11px] font-semibold cursor-pointer transition-colors ${
                    snippetsOpen
                      ? 'border-blue-300 bg-blue-50 text-blue-700'
                      : 'border-slate-200 bg-white text-slate-600 hover:border-blue-300 hover:text-blue-600'
                  }`}
                >
                  <FolderOpen className="h-3.5 w-3.5" />
                  {snippets.length > 0 ? (
                    <span className="font-mono-code text-[10px]">{snippets.length}</span>
                  ) : null}
                </button>

                {snippetsOpen ? (
                  <div className="absolute right-0 top-9 z-40 w-[min(18rem,calc(100vw-2rem))] rounded-2xl border border-slate-200 bg-white p-2.5 shadow-xl space-y-2 dt-reveal">
                    <div className="flex items-center justify-between px-1">
                      <span className="text-xs font-bold text-slate-900 flex items-center gap-1.5">
                        <Bookmark className="h-3.5 w-3.5 text-blue-600" />
                        Saved Snippets
                      </span>
                      <button
                        type="button"
                        onClick={() => setSnippetsOpen(false)}
                        className="rounded p-0.5 text-slate-400 hover:text-slate-700 cursor-pointer"
                      >
                        <X className="h-3.5 w-3.5" />
                      </button>
                    </div>

                    {snippetsLoading ? (
                      <div className="space-y-1.5 p-1">
                        <div className="h-8 rounded-lg dt-skeleton" />
                        <div className="h-8 rounded-lg dt-skeleton" />
                      </div>
                    ) : snippets.length === 0 ? (
                      <p className="py-5 text-center text-xs text-slate-500">
                        No saved snippets yet. Click Save to sync code to your account.
                      </p>
                    ) : (
                      <div className="space-y-1 max-h-60 overflow-y-auto pr-0.5">
                        {snippets.map((snp) => (
                          <div
                            key={snp._id}
                            onClick={() => handleLoadSnippet(snp)}
                            role="button"
                            tabIndex={0}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter') handleLoadSnippet(snp);
                            }}
                            className={`rounded-xl border px-2.5 py-2 flex items-center justify-between gap-2 cursor-pointer transition-colors ${
                              activeSnippetId === snp._id
                                ? 'border-blue-300 bg-blue-50/70'
                                : 'border-slate-100 hover:border-blue-200 hover:bg-slate-50'
                            }`}
                          >
                            <div className="min-w-0">
                              <p className="text-xs font-semibold text-slate-900 truncate">
                                {snp.title}
                              </p>
                              <p className="text-[10px] text-slate-500">
                                {LANGUAGE_MAP[snp.language]?.label || snp.language}
                              </p>
                            </div>
                            <button
                              type="button"
                              onClick={(e) => void handleDeleteSnippet(snp._id, e)}
                              title="Delete snippet"
                              className="rounded-lg p-1 text-slate-400 hover:bg-rose-50 hover:text-rose-600 cursor-pointer shrink-0"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                ) : null}
              </div>
              ) : null}

              <button
                type="button"
                disabled={running}
                onClick={() => void handleRun()}
                title="Run Code (Ctrl + Enter)"
                className="inline-flex items-center gap-1.5 rounded-xl bg-blue-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-blue-700 disabled:opacity-60 shadow-xs shadow-blue-600/25 cursor-pointer transition-colors"
              >
                {running ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Play className="h-3.5 w-3.5 fill-current" />
                )}
                <span>{running ? 'Running...' : 'Run'}</span>
              </button>
            </div>
          </div>

          {/* Inline Cloud Save Bar */}
          {saveDialogOpen ? (
            <form
              onSubmit={handleSaveSnippet}
              className="px-3.5 py-2.5 border-b border-slate-200 bg-blue-50/50 flex flex-wrap items-center gap-2 dt-reveal"
            >
              <input
                type="text"
                required
                maxLength={100}
                autoFocus
                value={snippetTitle}
                onChange={(e) => setSnippetTitle(e.target.value)}
                placeholder="Snippet title (e.g. Angular Signals Demo, Binary Search)"
                className="flex-1 min-w-0 w-full sm:w-auto sm:min-w-[180px] rounded-lg input-clean px-3 py-1.5 text-xs"
              />
              <button
                type="submit"
                disabled={savingSnippet}
                className="inline-flex items-center gap-1 rounded-lg bg-blue-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-blue-700 disabled:opacity-60 cursor-pointer"
              >
                {savingSnippet ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Save className="h-3.5 w-3.5" />
                )}
                <span>{activeSnippetId ? 'Update' : 'Save'}</span>
              </button>
              <button
                type="button"
                onClick={() => setSaveDialogOpen(false)}
                className="rounded-lg px-2 py-1.5 text-xs font-medium text-slate-600 hover:text-slate-900 cursor-pointer"
              >
                Cancel
              </button>
            </form>
          ) : snippetNotice ? (
            <div className="px-3.5 py-1.5 border-b border-slate-200 bg-emerald-50 text-xs font-medium text-emerald-700 dt-reveal">
              {snippetNotice}
            </div>
          ) : null}

          <div className="relative flex-1 flex bg-[#0f172a] text-slate-100 overflow-hidden min-h-[260px]">
            <div
              ref={gutterRef}
              aria-hidden="true"
              style={{ fontSize: `${fontSize}px`, lineHeight: 1.6 }}
              className="select-none py-3.5 px-2.5 text-right font-mono-code text-slate-500 bg-[#0b1120] border-r border-slate-800 overflow-hidden min-w-[42px]"
            >
              {Array.from({ length: lineCount }, (_, idx) => (
                <div key={idx}>{idx + 1}</div>
              ))}
            </div>

            <textarea
              ref={textareaRef}
              value={currentCode}
              onChange={(e) => updateCurrentCode(e.target.value)}
              onKeyDown={handleEditorKeyDown}
              onScroll={(e) => {
                if (gutterRef.current) gutterRef.current.scrollTop = e.target.scrollTop;
              }}
              spellCheck={false}
              autoCapitalize="off"
              autoCorrect="off"
              aria-label={`${langMeta.label} code editor`}
              style={{ fontSize: `${fontSize}px`, lineHeight: 1.6, tabSize: 2 }}
              className="flex-1 w-full resize-none bg-transparent py-3.5 px-3.5 font-mono-code text-slate-100 placeholder:text-slate-500 focus:outline-none whitespace-pre overflow-auto"
              placeholder={`Write ${langMeta.label} code here... (Press Ctrl+Enter to run)`}
            />
          </div>

          <div className="px-3.5 py-2 border-t border-slate-200 bg-slate-50/80 flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500">
            <span>
              Tip: Press{' '}
              <kbd className="rounded border border-slate-300 bg-white px-1.5 py-0.5 font-mono-code text-[10px] text-slate-700">
                Ctrl
              </kbd>{' '}
              +{' '}
              <kbd className="rounded border border-slate-300 bg-white px-1.5 py-0.5 font-mono-code text-[10px] text-slate-700">
                Enter
              </kbd>{' '}
              to run
            </span>

            {langMeta.mode === 'server' ? (
              <button
                type="button"
                onClick={() => setShowStdin((v) => !v)}
                className={`rounded-lg border px-2.5 py-1 font-semibold cursor-pointer transition-colors ${
                  showStdin || stdin
                    ? 'border-blue-200 bg-blue-50 text-blue-700'
                    : 'border-slate-200 bg-white text-slate-600 hover:border-blue-300'
                }`}
              >
                {showStdin ? 'Hide Input (stdin)' : stdin ? 'Input (stdin) ✓' : '+ Input (stdin)'}
              </button>
            ) : isInstantBrowserMode ? (
              <label className="inline-flex items-center gap-1.5 cursor-pointer select-none font-medium text-slate-600">
                <input
                  type="checkbox"
                  checked={autoRunWeb}
                  onChange={(e) => setAutoRunWeb(e.target.checked)}
                  className="rounded border-slate-300 text-blue-600"
                />
                Live Auto-Preview
              </label>
            ) : (
              <span className="font-mono-code text-[10px] text-blue-600">
                {compileMs !== null
                  ? `Compiled in ${compileMs} ms`
                  : langMeta.mode === 'angular'
                  ? 'Angular 18 Standalone + Signals'
                  : 'JSX + Hooks Ready'}
              </span>
            )}
          </div>

          {langMeta.mode === 'server' && showStdin ? (
            <div className="p-3 border-t border-slate-200 bg-white space-y-1.5">
              <label className="block text-[11px] font-semibold text-slate-600">
                Standard Input (stdin) — passed directly to Scanner / cin / input() / ReadLine()
              </label>
              <textarea
                rows={3}
                value={stdin}
                onChange={(e) => setStdin(e.target.value)}
                placeholder="Type program input lines here..."
                className="w-full rounded-xl input-clean px-3 py-2 font-mono-code text-xs resize-y"
              />
            </div>
          ) : null}
        </div>

        {/* RIGHT PANE: Live Preview (Web/React/Angular/Vue/Tailwind/MD) OR Fast Terminal Output */}
        <div className="lg:col-span-6 rounded-2xl card-clean overflow-hidden flex flex-col min-h-[360px] lg:h-[clamp(440px,64dvh,740px)] min-w-0">
          {isBrowserPreview ? (
            <>
              <div className="px-4 py-2.5 border-b border-slate-200 bg-slate-50/80 flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-xs font-semibold text-slate-800">
                  <span>Preview</span>
                  <span className="font-normal text-slate-500">· {activeEngineLabel}</span>
                  {compileMs !== null &&
                  (langMeta.mode === 'react' || langMeta.mode === 'angular') ? (
                    <span className="font-mono-code text-[11px] text-blue-600">{compileMs}ms</span>
                  ) : null}
                </div>

                <div className="inline-flex rounded-lg border border-slate-200 bg-white p-0.5">
                  <button
                    type="button"
                    onClick={() => setPreviewWidth('desktop')}
                    title="Desktop preview"
                    className={`rounded-md p-1 cursor-pointer ${
                      previewWidth === 'desktop'
                        ? 'bg-blue-600 text-white'
                        : 'text-slate-500 hover:text-slate-900'
                    }`}
                  >
                    <Monitor className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setPreviewWidth('mobile')}
                    title="Mobile viewport (375px)"
                    className={`rounded-md p-1 cursor-pointer ${
                      previewWidth === 'mobile'
                        ? 'bg-blue-600 text-white'
                        : 'text-slate-500 hover:text-slate-900'
                    }`}
                  >
                    <Smartphone className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>

              <div className="flex-1 bg-slate-100/80 flex justify-center overflow-auto min-h-[240px]">
                {compileErrBox ? (
                  <div className="w-full p-4">
                    <div className="rounded-xl border border-rose-200 bg-rose-50 p-4 font-mono-code text-xs text-rose-700 whitespace-pre-wrap">
                      <p className="font-bold mb-1">{langMeta.label} Compilation Error</p>
                      {compileErrBox}
                    </div>
                  </div>
                ) : (
                  <iframe
                    key={`${langId}-${previewNonce}`}
                    title="DevTracker Live Sandbox Preview"
                    sandbox="allow-scripts"
                    srcDoc={previewDoc}
                    className={`bg-white border-0 transition-all min-h-[240px] ${
                      previewWidth === 'mobile'
                        ? 'w-[375px] max-w-full my-3 rounded-2xl shadow-lg border border-slate-200'
                        : 'w-full h-full'
                    }`}
                  />
                )}
              </div>

              <div className="border-t border-slate-200 bg-[#0b1120] text-slate-200">
                <div className="px-3.5 py-1.5 border-b border-slate-800 flex items-center justify-between text-[11px]">
                  <span className="inline-flex items-center gap-1.5 font-mono-code font-semibold text-slate-300">
                    <Terminal className="h-3 w-3 text-blue-400" />
                    Console ({consoleLogs.length})
                  </span>
                  {consoleLogs.length > 0 ? (
                    <button
                      type="button"
                      onClick={() => setConsoleLogs([])}
                      className="text-slate-400 hover:text-white cursor-pointer"
                    >
                      Clear
                    </button>
                  ) : null}
                </div>
                <div className="max-h-32 overflow-y-auto px-3.5 py-2 space-y-1 font-mono-code text-[11px]">
                  {consoleLogs.length === 0 ? (
                    <p className="text-slate-500">Console output will appear here...</p>
                  ) : (
                    consoleLogs.map((entry) => (
                      <div
                        key={entry.id}
                        className={`whitespace-pre-wrap break-words ${
                          entry.level === 'error'
                            ? 'text-rose-400'
                            : entry.level === 'warn'
                            ? 'text-amber-300'
                            : 'text-emerald-300'
                        }`}
                      >
                        <span className="text-slate-500 mr-1.5">&gt;</span>
                        {entry.text}
                      </div>
                    ))
                  )}
                </div>
              </div>
            </>
          ) : (
            <>
              <div className="px-3.5 py-2.5 border-b border-slate-200 bg-slate-50/80 flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-xs font-semibold text-slate-800">
                  <Terminal className="h-4 w-4 text-blue-600" />
                  <span>Output Terminal</span>
                  {runResult ? (
                    <span
                      className={`rounded-md px-2 py-0.5 font-mono-code text-[10px] font-bold ${
                        runResult.exitCode === 0 && !runResult.compileError
                          ? 'bg-emerald-50 border border-emerald-200 text-emerald-700'
                          : 'bg-rose-50 border border-rose-200 text-rose-700'
                      }`}
                    >
                      {runResult.compileError
                        ? 'Compile Error'
                        : `Exit ${runResult.exitCode}`}
                    </span>
                  ) : null}
                  {runResult?.durationMs !== undefined ? (
                    <span className="font-mono-code text-[10px] text-slate-400">
                      {runResult.durationMs} ms · {runResult.engine}
                    </span>
                  ) : null}
                </div>

                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    disabled={!runResult}
                    onClick={handleCopyOutput}
                    title="Copy output"
                    className="rounded-lg border border-slate-200 bg-white p-1.5 text-slate-500 hover:border-blue-300 hover:text-blue-600 disabled:opacity-40 cursor-pointer"
                  >
                    {copiedOut ? (
                      <Check className="h-3.5 w-3.5 text-emerald-600" />
                    ) : (
                      <Copy className="h-3.5 w-3.5" />
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setRunResult(null);
                      setRunError('');
                    }}
                    title="Clear terminal"
                    className="rounded-lg border border-slate-200 bg-white p-1.5 text-slate-500 hover:border-rose-300 hover:text-rose-600 cursor-pointer"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>

              {/* Terminal Body */}
              <div className="flex-1 bg-[#0b1120] p-5 font-mono-code text-xs text-slate-100 overflow-auto space-y-3">
                {running ? (
                  <div className="space-y-3 dt-reveal" aria-label="Executing code">
                    <div className="flex items-center gap-2 text-blue-400">
                      <Loader2 className="h-4 w-4 animate-spin" />
                      <span>
                        Running {langMeta.label} ({activeEngineLabel})...
                      </span>
                    </div>
                    <div className="space-y-2 pt-1">
                      <div className="h-3 w-2/3 rounded dt-skeleton opacity-50" />
                      <div className="h-3 w-1/2 rounded dt-skeleton opacity-40" />
                    </div>
                  </div>
                ) : runError ? (
                  <div className="rounded-xl border border-rose-500/40 bg-rose-950/50 p-3.5 text-rose-300 whitespace-pre-wrap dt-reveal">
                    {runError}
                  </div>
                ) : !runResult ? (
                  <div className="text-slate-400 space-y-1.5">
                    <p>
                      Ready — <strong className="text-slate-200">{langMeta.label}</strong> (
                      {activeEngineLabel}).
                    </p>
                    <p>
                      Press <strong className="text-blue-400">Run</strong> or{' '}
                      <strong className="text-slate-200">Ctrl + Enter</strong>.
                    </p>
                  </div>
                ) : (
                  <div className="space-y-3 dt-reveal">
                    {runResult.compileError ? (
                      <div className="rounded-xl border border-rose-500/40 bg-rose-950/40 p-3.5 text-rose-300 whitespace-pre-wrap break-words">
                        <p className="text-[10px] font-bold uppercase tracking-wider text-rose-400 mb-1">
                          Compiler Diagnostics
                        </p>
                        {runResult.compileError}
                      </div>
                    ) : null}

                    {runResult.stdout ? (
                      <pre className="whitespace-pre-wrap break-words text-emerald-300 leading-relaxed m-0">
                        {runResult.stdout}
                      </pre>
                    ) : !runResult.compileError && !runResult.stderr ? (
                      <p className="text-slate-400">
                        Program finished with no output (exit code {runResult.exitCode}).
                      </p>
                    ) : null}

                    {runResult.stderr ? (
                      <div className="rounded-xl border border-rose-500/35 bg-rose-950/35 p-3.5 text-rose-200 whitespace-pre-wrap break-words">
                        <p className="text-[10px] font-bold uppercase tracking-wider text-rose-400 mb-1">
                          stderr
                        </p>
                        {runResult.stderr}
                      </div>
                    ) : null}
                  </div>
                )}
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
