import crypto from 'crypto';
import fs from 'fs';
import os from 'os';
import path from 'path';
import { spawn, spawnSync } from 'child_process';
import { Router } from 'express';
import { transform as sucraseTransform } from 'sucrase';
import Snippet from '../models/Snippet.js';
import { getDbStatus } from '../config/db.js';
import { requireAuth } from '../middleware/authMiddleware.js';

const router = Router();

const MAX_CODE_BYTES = 64 * 1024;
const MAX_STDIN_BYTES = 16 * 1024;
const MAX_OUTPUT_CHARS = 120 * 1024;
const LOCAL_TIMEOUT_MS = 7000;
const CLOUD_TIMEOUT_MS = 24000;

// Sliding-window rate limit: 35 runs / 60s per user
const runRateBuckets = new Map();
function checkRunRateLimit(userId) {
  const now = Date.now();
  const windowMs = 60 * 1000;
  const maxReq = 35;
  const list = (runRateBuckets.get(userId) || []).filter((ts) => now - ts < windowMs);
  if (list.length >= maxReq) {
    runRateBuckets.set(userId, list);
    return false;
  }
  list.push(now);
  runRateBuckets.set(userId, list);
  return true;
}

function commandExists(cmd, args = ['--version']) {
  try {
    const res = spawnSync(cmd, args, {
      stdio: 'ignore',
      timeout: 2500,
      windowsHide: true,
    });
    return !res.error && res.status === 0;
  } catch {
    return false;
  }
}

function detectLocalRuntimes() {
  const pythonCmd = commandExists('python', ['--version'])
    ? 'python'
    : commandExists('python3', ['--version'])
    ? 'python3'
    : commandExists('py', ['-3', '--version'])
    ? 'py'
    : null;

  const hasJava =
    commandExists('javac', ['-version']) && commandExists('java', ['-version']);

  const cCompiler = commandExists('gcc', ['--version'])
    ? 'gcc'
    : commandExists('clang', ['--version'])
    ? 'clang'
    : null;

  const cppCompiler = commandExists('g++', ['--version'])
    ? 'g++'
    : commandExists('clang++', ['--version'])
    ? 'clang++'
    : null;

  return {
    node: process.execPath,
    python: pythonCmd,
    java: hasJava,
    c: cCompiler,
    cpp: cppCompiler,
    dotnet: commandExists('dotnet', ['--version']),
    go: commandExists('go', ['version']),
    rust: commandExists('rustc', ['--version']),
    php: commandExists('php', ['--version']),
    ruby: commandExists('ruby', ['--version']),
    lua: commandExists('lua', ['-v']),
    perl: commandExists('perl', ['-v']),
  };
}

const LOCAL = detectLocalRuntimes();

function sanitizedEnv(tmpDir) {
  return {
    PATH: process.env.PATH || '',
    PATHEXT: process.env.PATHEXT || '.COM;.EXE;.BAT;.CMD',
    SystemRoot: process.env.SystemRoot || 'C:\\Windows',
    WINDIR: process.env.WINDIR || 'C:\\Windows',
    TEMP: tmpDir,
    TMP: tmpDir,
    HOME: tmpDir,
    USERPROFILE: tmpDir,
    PYTHONIOENCODING: 'utf-8',
    DOTNET_CLI_TELEMETRY_OPTOUT: '1',
    DOTNET_NOLOGO: '1',
    DOTNET_SKIP_FIRST_TIME_EXPERIENCE: '1',
  };
}

function runProcess(cmd, args, { cwd, stdin = '', timeoutMs = LOCAL_TIMEOUT_MS, env }) {
  return new Promise((resolve) => {
    const t0 = Date.now();
    let stdout = '';
    let stderr = '';
    let timedOut = false;
    let settled = false;

    const child = spawn(cmd, args, {
      cwd,
      env: env || sanitizedEnv(cwd),
      windowsHide: true,
    });

    const timer = setTimeout(() => {
      timedOut = true;
      try {
        child.kill('SIGKILL');
      } catch {
        try {
          child.kill();
        } catch {
          // ignore
        }
      }
    }, timeoutMs);

    child.stdout.on('data', (chunk) => {
      if (stdout.length < MAX_OUTPUT_CHARS) {
        stdout += chunk.toString('utf8');
      }
    });

    child.stderr.on('data', (chunk) => {
      if (stderr.length < MAX_OUTPUT_CHARS) {
        stderr += chunk.toString('utf8');
      }
    });

    child.on('error', (err) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      resolve({
        stdout,
        stderr: stderr || err.message,
        exitCode: 1,
        timedOut: false,
        durationMs: Date.now() - t0,
      });
    });

    child.on('close', (code) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      resolve({
        stdout: stdout.slice(0, MAX_OUTPUT_CHARS),
        stderr: timedOut
          ? `${stderr}\n[Timed out after ${(timeoutMs / 1000).toFixed(0)}s — check for infinite loops or missing stdin input.]`.trim()
          : stderr.slice(0, MAX_OUTPUT_CHARS),
        exitCode: timedOut ? 124 : code ?? 0,
        timedOut,
        durationMs: Date.now() - t0,
      });
    });

    try {
      if (stdin) {
        child.stdin.write(stdin);
      }
      child.stdin.end();
    } catch {
      // ignore EPIPE
    }
  });
}

function withTempDir(fn) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'devtracker-run-'));
  return Promise.resolve()
    .then(() => fn(dir))
    .finally(() => {
      try {
        fs.rmSync(dir, { recursive: true, force: true });
      } catch {
        // ignore cleanup race on Windows file locks
      }
    });
}

// =========================================================================
// Wandbox Cloud Compiler Auto-Discovery & Execution (Free, No API Key)
// Supports 30 real compiled & interpreted languages
// =========================================================================
let wandboxCache = { fetchedAt: 0, byLang: null };

const WANDBOX_PREFS = {
  javascript: { wandboxLang: 'JavaScript', prefer: ['nodejs-20.17.0', 'nodejs-18.20.4'] },
  typescript: { wandboxLang: 'TypeScript', prefer: ['typescript-5.6.2'] },
  python: {
    wandboxLang: 'Python',
    prefer: ['cpython-3.14.10', 'cpython-3.13.8', 'cpython-3.12.7', 'cpython-head'],
  },
  java: { wandboxLang: 'Java', prefer: ['openjdk-jdk-22+36', 'openjdk-jdk-21+35'] },
  c: { wandboxLang: 'C', prefer: ['gcc-13.2.0-c', 'gcc-head-c', 'gcc-12.3.0-c'] },
  cpp: { wandboxLang: 'C++', prefer: ['gcc-13.2.0', 'gcc-head', 'gcc-12.3.0'] },
  csharp: {
    wandboxLang: 'C#',
    prefer: ['dotnetcore-8.0.402', 'mono-6.12.0.199', 'mono-5.20.1.34'],
  },
  go: { wandboxLang: 'Go', prefer: ['go-1.27.4', 'go-1.26.11', 'go-1.25.14'] },
  rust: { wandboxLang: 'Rust', prefer: ['rust-1.100.0', 'rust-1.99.1', 'rust-1.98.1'] },
  php: { wandboxLang: 'PHP', prefer: ['php-8.3.12', 'php-8.2.24'] },
  sql: { wandboxLang: 'SQL', prefer: ['sqlite-3.46.1', 'sqlite-3.35.5'] },
  ruby: { wandboxLang: 'Ruby', prefer: ['ruby-4.0.2', 'ruby-3.4.9', 'ruby-3.3.11'] },
  swift: { wandboxLang: 'Swift', prefer: ['swift-6.0.1', 'swift-5.10.1'] },
  scala: { wandboxLang: 'Scala', prefer: ['scala-3.5.1', 'scala-3.3.4', 'scala-2.13.15'] },
  bash: { wandboxLang: 'Bash script', prefer: ['bash'] },
  lua: { wandboxLang: 'Lua', prefer: ['lua-5.4.7', 'lua-5.3.6'] },
  perl: { wandboxLang: 'Perl', prefer: ['perl-5.44.0', 'perl-5.42.0'] },
  r: { wandboxLang: 'R', prefer: ['r-4.4.1'] },
  julia: { wandboxLang: 'Julia', prefer: ['julia-1.10.5', 'julia-1.6.1'] },
  haskell: { wandboxLang: 'Haskell', prefer: ['ghc-9.10.1', 'ghc-9.0.1'] },
  elixir: { wandboxLang: 'Elixir', prefer: ['elixir-1.17.3', 'elixir-1.16.3'] },
  zig: { wandboxLang: 'Zig', prefer: ['zig-0.17.1', 'zig-head', 'zig-0.16.0'] },
  nim: { wandboxLang: 'Nim', prefer: ['nim-2.4.2', 'nim-2.2.12'] },
  pascal: { wandboxLang: 'Pascal', prefer: ['fpc-3.2.2'] },
  groovy: { wandboxLang: 'Groovy', prefer: ['groovy-4.0.23'] },
  ocaml: { wandboxLang: 'OCaml', prefer: ['ocaml-5.2.0', 'ocaml-4.14.2'] },
  erlang: { wandboxLang: 'Erlang', prefer: ['erlang-27.1', 'erlang-26.2.5.3'] },
  d: { wandboxLang: 'D', prefer: ['dmd-2.109.1', 'ldc-1.39.0'] },
  crystal: { wandboxLang: 'Crystal', prefer: ['crystal-1.13.3'] },
  lisp: { wandboxLang: 'Lisp', prefer: ['sbcl-2.4.9', 'clisp-2.49'] },
};

async function resolveWandboxCompiler(langId) {
  const pref = WANDBOX_PREFS[langId];
  if (!pref) return null;

  const now = Date.now();
  if (!wandboxCache.byLang || now - wandboxCache.fetchedAt > 12 * 60 * 60 * 1000) {
    try {
      const resp = await fetch('https://wandbox.org/api/list.json', {
        signal: AbortSignal.timeout(8000),
      });
      if (resp.ok) {
        const list = await resp.json();
        const byLang = {};
        for (const item of list) {
          if (!byLang[item.language]) byLang[item.language] = [];
          byLang[item.language].push(item.name);
        }
        wandboxCache = { fetchedAt: now, byLang };
      }
    } catch {
      // fall through to preferred defaults
    }
  }

  const available = wandboxCache.byLang?.[pref.wandboxLang] || [];
  if (available.length > 0) {
    for (const candidate of pref.prefer) {
      if (available.includes(candidate)) return candidate;
    }
    return available[0];
  }
  return pref.prefer[0];
}

async function runOnWandbox(langId, code, stdin = '') {
  const compiler = await resolveWandboxCompiler(langId);
  if (!compiler) {
    throw new Error(`No cloud compiler configured for "${langId}".`);
  }

  let preparedCode = code;
  if (langId === 'java') {
    preparedCode = code.replace(/\bpublic\s+class\s+/g, 'class ');
  }

  const t0 = Date.now();
  const resp = await fetch('https://wandbox.org/api/compile.json', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      code: preparedCode,
      compiler,
      stdin: stdin || '',
    }),
    signal: AbortSignal.timeout(CLOUD_TIMEOUT_MS),
  });

  if (!resp.ok) {
    const errText = await resp.text().catch(() => '');
    throw new Error(errText || `Cloud compiler returned HTTP ${resp.status}`);
  }

  const data = await resp.json();
  const exitCode = Number(data.status ?? 0);
  const compileError = String(data.compiler_error || '').trim();
  const programOut = String(data.program_output || '');
  const programErr = String(data.program_error || '').trim();

  return {
    stdout: programOut.slice(0, MAX_OUTPUT_CHARS),
    stderr: programErr.slice(0, MAX_OUTPUT_CHARS),
    compileError: compileError.slice(0, MAX_OUTPUT_CHARS),
    exitCode: Number.isFinite(exitCode) ? exitCode : compileError ? 1 : 0,
    durationMs: Date.now() - t0,
    engine: `Cloud (${compiler})`,
  };
}

// =========================================================================
// Fast Local Native Runners (Node.js, TypeScript, Python, Java, C, C++, C#)
// =========================================================================
async function runLocalJavaScript(code, stdin) {
  return withTempDir(async (dir) => {
    const file = path.join(dir, 'main.mjs');
    fs.writeFileSync(file, code, 'utf8');
    const res = await runProcess(LOCAL.node, ['--max-old-space-size=128', file], {
      cwd: dir,
      stdin,
    });
    return { ...res, compileError: '', engine: 'Local Node.js' };
  });
}

async function runLocalTypeScript(code, stdin) {
  let compiled;
  try {
    compiled = sucraseTransform(code, { transforms: ['typescript'] }).code;
  } catch (err) {
    return {
      stdout: '',
      stderr: '',
      compileError: err.message || 'TypeScript syntax error',
      exitCode: 1,
      durationMs: 2,
      engine: 'Local TypeScript',
    };
  }
  const out = await runLocalJavaScript(compiled, stdin);
  return { ...out, engine: 'Local TypeScript + Node' };
}

async function runLocalPython(code, stdin) {
  return withTempDir(async (dir) => {
    const file = path.join(dir, 'main.py');
    fs.writeFileSync(file, code, 'utf8');
    const args = LOCAL.python === 'py' ? ['-3', '-I', file] : ['-I', file];
    const res = await runProcess(LOCAL.python, args, { cwd: dir, stdin });
    return { ...res, compileError: '', engine: 'Local Python 3' };
  });
}

async function runLocalJava(code, stdin) {
  return withTempDir(async (dir) => {
    const pubMatch = code.match(/(?:^|\s)public\s+(?:final\s+|abstract\s+)?class\s+([A-Za-z_]\w*)/);
    const anyMatch = code.match(/(?:^|\s)class\s+([A-Za-z_]\w*)/);
    const className = pubMatch?.[1] || anyMatch?.[1] || 'Main';
    const file = path.join(dir, `${className}.java`);
    fs.writeFileSync(file, code, 'utf8');

    const t0 = Date.now();
    const compile = await runProcess('javac', ['-encoding', 'UTF-8', file], {
      cwd: dir,
      timeoutMs: 10000,
    });
    if (compile.exitCode !== 0) {
      return {
        stdout: '',
        stderr: '',
        compileError: compile.stderr || compile.stdout || 'Java compilation failed',
        exitCode: compile.exitCode,
        durationMs: Date.now() - t0,
        engine: 'Local JDK',
      };
    }

    const exec = await runProcess('java', ['-Xmx128m', '-cp', dir, className], {
      cwd: dir,
      stdin,
    });
    return {
      ...exec,
      compileError: '',
      durationMs: Date.now() - t0,
      engine: 'Local JDK',
    };
  });
}

async function runLocalCOrCpp(langId, code, stdin) {
  const compiler = langId === 'c' ? LOCAL.c : LOCAL.cpp;
  return withTempDir(async (dir) => {
    const ext = langId === 'c' ? 'c' : 'cpp';
    const src = path.join(dir, `main.${ext}`);
    const outBin = path.join(dir, process.platform === 'win32' ? 'main.exe' : 'main');
    fs.writeFileSync(src, code, 'utf8');

    const t0 = Date.now();
    const flags =
      langId === 'c'
        ? ['-O2', '-std=c17', src, '-o', outBin, '-lm']
        : ['-O2', '-std=c++20', src, '-o', outBin];
    const compile = await runProcess(compiler, flags, { cwd: dir, timeoutMs: 10000 });
    if (compile.exitCode !== 0) {
      return {
        stdout: '',
        stderr: '',
        compileError: compile.stderr || compile.stdout || 'Compilation failed',
        exitCode: compile.exitCode,
        durationMs: Date.now() - t0,
        engine: `Local ${compiler.toUpperCase()}`,
      };
    }

    const exec = await runProcess(outBin, [], { cwd: dir, stdin });
    return {
      ...exec,
      compileError: '',
      durationMs: Date.now() - t0,
      engine: `Local ${compiler.toUpperCase()}`,
    };
  });
}

let dotnetWarmReady = false;
let dotnetChain = Promise.resolve();
const DOTNET_CACHE_DIR = path.join(os.tmpdir(), 'devtracker-dotnet8-runner');
const DOTNET_CSPROJ = `<Project Sdk="Microsoft.NET.Sdk">
  <PropertyGroup>
    <OutputType>Exe</OutputType>
    <TargetFramework>net8.0</TargetFramework>
    <ImplicitUsings>enable</ImplicitUsings>
    <Nullable>disable</Nullable>
  </PropertyGroup>
</Project>`;

function runLocalCSharp(code, stdin) {
  const task = async () => {
    const t0 = Date.now();
    fs.mkdirSync(DOTNET_CACHE_DIR, { recursive: true });
    const csprojPath = path.join(DOTNET_CACHE_DIR, 'Runner.csproj');
    const progPath = path.join(DOTNET_CACHE_DIR, 'Program.cs');

    if (!fs.existsSync(csprojPath)) {
      fs.writeFileSync(csprojPath, DOTNET_CSPROJ, 'utf8');
      dotnetWarmReady = false;
    }

    const env = {
      ...process.env,
      DOTNET_CLI_TELEMETRY_OPTOUT: '1',
      DOTNET_NOLOGO: '1',
      DOTNET_SKIP_FIRST_TIME_EXPERIENCE: '1',
    };
    delete env.MONGO_URI;
    delete env.JWT_SECRET;
    delete env.GEMINI_API_KEY;
    delete env.SMTP_PASS;
    delete env.SMTP_USER;
    delete env.VAPID_PRIVATE_KEY;

    fs.writeFileSync(progPath, code, 'utf8');

    const buildArgs = dotnetWarmReady
      ? ['build', '--no-restore', '--nologo', '-v', 'q', '-c', 'Release']
      : ['build', '--nologo', '-v', 'q', '-c', 'Release'];

    const build = await runProcess('dotnet', buildArgs, {
      cwd: DOTNET_CACHE_DIR,
      timeoutMs: 18000,
      env,
    });

    if (build.exitCode !== 0) {
      return {
        stdout: '',
        stderr: '',
        compileError: (build.stderr || build.stdout || 'C# compilation failed').trim(),
        exitCode: build.exitCode,
        durationMs: Date.now() - t0,
        engine: 'Local .NET 8',
      };
    }

    dotnetWarmReady = true;
    const dllPath = path.join(DOTNET_CACHE_DIR, 'bin', 'Release', 'net8.0', 'Runner.dll');
    const exec = await runProcess('dotnet', [dllPath], {
      cwd: DOTNET_CACHE_DIR,
      stdin,
      timeoutMs: LOCAL_TIMEOUT_MS,
      env,
    });
    return {
      ...exec,
      compileError: '',
      durationMs: Date.now() - t0,
      engine: 'Local .NET 8',
    };
  };

  const result = dotnetChain.then(task, task);
  dotnetChain = result.catch(() => {});
  return result;
}

// =========================================================================
// React JSX & Angular 18 TypeScript Compilers (~1-3ms via Sucrase)
// =========================================================================
function preprocessReactSource(rawCode = '') {
  let code = String(rawCode || '');

  code = code.replace(
    /^\s*import\s+React\s*,\s*\{([^}]+)\}\s+from\s+['"]react['"]\s*;?\s*$/gm,
    (_, named) => `const {${named}} = React;`
  );
  code = code.replace(
    /^\s*import\s+\{([^}]+)\}\s+from\s+['"]react['"]\s*;?\s*$/gm,
    (_, named) => `const {${named}} = React;`
  );
  code = code.replace(
    /^\s*import\s+(?:\*\s+as\s+)?React\s+from\s+['"]react['"]\s*;?\s*$/gm,
    ''
  );
  code = code.replace(
    /^\s*import\s+.*from\s+['"]react-dom(?:\/client)?['"]\s*;?\s*$/gm,
    ''
  );

  let hasExplicitDefault = false;
  code = code.replace(
    /^\s*export\s+default\s+function\s+([A-Za-z_$][\w$]*)/m,
    (_, fnName) => {
      hasExplicitDefault = true;
      return `window.__DEVTRACKER_APP__ = function ${fnName}`;
    }
  );
  if (!hasExplicitDefault) {
    code = code.replace(/^\s*export\s+default\s+/m, () => {
      hasExplicitDefault = true;
      return 'window.__DEVTRACKER_APP__ = ';
    });
  }
  code = code.replace(/^\s*export\s+(?=(?:const|let|var|function|class)\b)/gm, '');

  if (!hasExplicitDefault) {
    code += '\nif (typeof App !== "undefined") window.__DEVTRACKER_APP__ = App;';
  }

  return code;
}

/**
 * Balanced-delimiter scanner so `@Component({ template: `...`, styles: [...] })`
 * transforms accurately even when templates contain nested quotes, braces, or parentheses.
 */
function findMatchingDelimiter(src, openIdx, openChar, closeChar) {
  let depth = 0;
  let inSingle = false;
  let inDouble = false;
  let inBacktick = false;
  let inLineComment = false;
  let inBlockComment = false;

  for (let i = openIdx; i < src.length; i += 1) {
    const ch = src[i];
    const next = src[i + 1];

    if (inLineComment) {
      if (ch === '\n') inLineComment = false;
      continue;
    }
    if (inBlockComment) {
      if (ch === '*' && next === '/') {
        inBlockComment = false;
        i += 1;
      }
      continue;
    }
    if (inSingle) {
      if (ch === '\\') {
        i += 1;
        continue;
      }
      if (ch === "'") inSingle = false;
      continue;
    }
    if (inDouble) {
      if (ch === '\\') {
        i += 1;
        continue;
      }
      if (ch === '"') inDouble = false;
      continue;
    }
    if (inBacktick) {
      if (ch === '\\') {
        i += 1;
        continue;
      }
      if (ch === '`') inBacktick = false;
      continue;
    }

    if (ch === '/' && next === '/') {
      inLineComment = true;
      i += 1;
      continue;
    }
    if (ch === '/' && next === '*') {
      inBlockComment = true;
      i += 1;
      continue;
    }
    if (ch === "'") {
      inSingle = true;
      continue;
    }
    if (ch === '"') {
      inDouble = true;
      continue;
    }
    if (ch === '`') {
      inBacktick = true;
      continue;
    }

    if (ch === openChar) depth += 1;
    else if (ch === closeChar) {
      depth -= 1;
      if (depth === 0) return i;
    }
  }
  return -1;
}

/**
 * Compiles Angular 18 TypeScript standalone components (`@Component`, `@Directive`, `@Pipe`,
 * `@Injectable`) into clean ES module JavaScript that runs with Angular's official JIT compiler.
 */
function compileAngularSource(rawCode = '') {
  let src = String(rawCode || '');
  const appliedDecorators = [];
  let rootClass = '';
  let rootSelector = 'app-root';

  const decoratorRe = /@(Component|Directive|Pipe|Injectable|NgModule)\s*\(/g;
  let match;
  const removals = [];

  while ((match = decoratorRe.exec(src)) !== null) {
    const decName = match[1];
    const openParen = match.index + match[0].length - 1;
    const closeParen = findMatchingDelimiter(src, openParen, '(', ')');
    if (closeParen === -1) continue;

    const metaExpr = src.slice(openParen + 1, closeParen).trim();
    const after = src.slice(closeParen + 1);
    const classMatch = after.match(/^\s*(?:export\s+(?:default\s+)?)?class\s+([A-Za-z_$][\w$]*)/);
    if (!classMatch) continue;

    const className = classMatch[1];
    removals.push({ start: match.index, end: closeParen + 1 });
    appliedDecorators.push({ decName, metaExpr, className });

    if (decName === 'Component') {
      const selMatch = metaExpr.match(/selector\s*:\s*['"`]([^'"`]+)['"`]/);
      const sel = selMatch?.[1]?.trim() || '';
      if (!rootClass || sel === 'app-root') {
        rootClass = className;
        if (sel) rootSelector = sel;
      }
    }

    decoratorRe.lastIndex = closeParen + 1;
  }

  // Strip decorators from class prefixes (reverse order to preserve indices)
  for (let i = removals.length - 1; i >= 0; i -= 1) {
    const r = removals[i];
    src = src.slice(0, r.start) + src.slice(r.end);
  }

  // Strip `export` keywords so module runs cleanly and binds root component globally
  src = src.replace(/^\s*export\s+default\s+/gm, '');
  src = src.replace(/^\s*export\s+(?=(?:class|function|const|let|var|interface|type|enum)\b)/gm, '');

  // Strip TypeScript types cleanly via Sucrase
  let js = sucraseTransform(src, { transforms: ['typescript'] }).code;

  // Apply Angular JIT decorators right after class declarations
  const decLines = appliedDecorators.map(({ decName, metaExpr, className }) => {
    const cleanMeta = sucraseTransform(`(${metaExpr || '{}'})`, {
      transforms: ['typescript'],
    })
      .code.trim()
      .replace(/;$/, '');
    return `${decName}(${cleanMeta})(${className});`;
  });

  if (decLines.length > 0) {
    js += `\n\n// Apply Angular JIT component metadata\n${decLines.join('\n')}\n`;
  }

  const targetClass = rootClass || 'AppComponent';
  js += `\nif (typeof ${targetClass} !== 'undefined') {\n  window.__DEVTRACKER_NG_ROOT__ = ${targetClass};\n}\n`;

  return { compiled: js, selector: rootSelector };
}

// =========================================================================
// ROUTES
// =========================================================================
router.get('/languages', (_req, res) => {
  res.json({
    languages: [
      { id: 'web', label: 'HTML / CSS / JS', mode: 'browser', engine: 'Browser Instant' },
      { id: 'html', label: 'HTML', mode: 'browser', engine: 'Browser Instant' },
      { id: 'css', label: 'CSS', mode: 'browser', engine: 'Browser Instant' },
      { id: 'react', label: 'React (JSX)', mode: 'react', engine: 'Sucrase + React 18' },
      { id: 'angular', label: 'Angular', mode: 'angular', engine: 'Angular 18 JIT' },
      { id: 'vue', label: 'Vue 3', mode: 'browser', engine: 'Vue 3 Live' },
      { id: 'tailwind', label: 'Tailwind CSS', mode: 'browser', engine: 'Tailwind Play CDN' },
      { id: 'markdown', label: 'Markdown', mode: 'browser', engine: 'Instant Markdown' },
      { id: 'javascript', label: 'JavaScript', mode: 'server', engine: 'Local Node.js' },
      { id: 'typescript', label: 'TypeScript', mode: 'server', engine: 'Local TS + Node' },
      {
        id: 'python',
        label: 'Python 3',
        mode: 'server',
        engine: LOCAL.python ? 'Local Python 3' : 'Cloud Python',
      },
      {
        id: 'java',
        label: 'Java',
        mode: 'server',
        engine: LOCAL.java ? 'Local JDK' : 'Cloud OpenJDK',
      },
      {
        id: 'c',
        label: 'C',
        mode: 'server',
        engine: LOCAL.c ? `Local ${LOCAL.c.toUpperCase()}` : 'Cloud GCC',
      },
      {
        id: 'cpp',
        label: 'C++',
        mode: 'server',
        engine: LOCAL.cpp ? `Local ${LOCAL.cpp.toUpperCase()}` : 'Cloud G++',
      },
      {
        id: 'csharp',
        label: 'C#',
        mode: 'server',
        engine: LOCAL.dotnet ? 'Local .NET 8' : 'Cloud Mono/.NET',
      },
      { id: 'go', label: 'Go', mode: 'server', engine: LOCAL.go ? 'Local Go' : 'Cloud Go' },
      { id: 'rust', label: 'Rust', mode: 'server', engine: LOCAL.rust ? 'Local Rust' : 'Cloud Rust' },
      { id: 'php', label: 'PHP', mode: 'server', engine: LOCAL.php ? 'Local PHP' : 'Cloud PHP' },
      { id: 'sql', label: 'SQL (SQLite)', mode: 'server', engine: 'Cloud SQLite' },
      { id: 'ruby', label: 'Ruby', mode: 'server', engine: LOCAL.ruby ? 'Local Ruby' : 'Cloud Ruby' },
      { id: 'swift', label: 'Swift', mode: 'server', engine: 'Cloud Swift 6' },
      { id: 'scala', label: 'Scala', mode: 'server', engine: 'Cloud Scala 3' },
      { id: 'bash', label: 'Bash', mode: 'server', engine: 'Cloud Bash' },
      { id: 'lua', label: 'Lua', mode: 'server', engine: LOCAL.lua ? 'Local Lua' : 'Cloud Lua' },
      { id: 'perl', label: 'Perl', mode: 'server', engine: LOCAL.perl ? 'Local Perl' : 'Cloud Perl' },
      { id: 'r', label: 'R', mode: 'server', engine: 'Cloud R 4.4' },
      { id: 'julia', label: 'Julia', mode: 'server', engine: 'Cloud Julia' },
      { id: 'haskell', label: 'Haskell', mode: 'server', engine: 'Cloud GHC' },
      { id: 'elixir', label: 'Elixir', mode: 'server', engine: 'Cloud Elixir' },
      { id: 'zig', label: 'Zig', mode: 'server', engine: 'Cloud Zig' },
      { id: 'nim', label: 'Nim', mode: 'server', engine: 'Cloud Nim' },
      { id: 'pascal', label: 'Pascal', mode: 'server', engine: 'Cloud FreePascal' },
      { id: 'groovy', label: 'Groovy', mode: 'server', engine: 'Cloud Groovy' },
      { id: 'ocaml', label: 'OCaml', mode: 'server', engine: 'Cloud OCaml' },
      { id: 'erlang', label: 'Erlang', mode: 'server', engine: 'Cloud Erlang' },
      { id: 'd', label: 'D', mode: 'server', engine: 'Cloud DMD' },
      { id: 'crystal', label: 'Crystal', mode: 'server', engine: 'Cloud Crystal' },
      { id: 'lisp', label: 'Common Lisp', mode: 'server', engine: 'Cloud SBCL' },
    ],
  });
});

router.post('/transform', (req, res) => {
  const { code = '', language = 'react' } = req.body || {};
  const src = String(code || '');
  if (Buffer.byteLength(src, 'utf8') > MAX_CODE_BYTES) {
    return res.status(413).json({ message: 'Code exceeds 64 KB limit.' });
  }

  const t0 = Date.now();
  try {
    if (language === 'react') {
      const prepared = preprocessReactSource(src);
      const out = sucraseTransform(prepared, {
        transforms: ['jsx', 'typescript'],
        jsxRuntime: 'classic',
      });
      return res.json({
        compiled: out.code,
        durationMs: Date.now() - t0,
        engine: 'Sucrase JSX',
      });
    }

    if (language === 'angular') {
      const out = compileAngularSource(src);
      return res.json({
        compiled: out.compiled,
        selector: out.selector,
        durationMs: Date.now() - t0,
        engine: 'Angular 18 JIT',
      });
    }

    const out = sucraseTransform(src, { transforms: ['typescript'] });
    return res.json({
      compiled: out.code,
      durationMs: Date.now() - t0,
      engine: 'Sucrase TS',
    });
  } catch (err) {
    return res.status(400).json({
      message: err.message || 'Syntax compilation error',
      durationMs: Date.now() - t0,
    });
  }
});

router.post('/run', async (req, res, next) => {
  try {
    const rateKey = req.user?.id || req.ip || 'guest';
    if (!checkRunRateLimit(rateKey)) {
      return res.status(429).json({
        message: 'Rate limit reached (35 runs per minute). Please wait a few seconds.',
      });
    }

    const language = String(req.body?.language || '').trim().toLowerCase();
    const code = String(req.body?.code ?? '');
    const stdin = String(req.body?.stdin ?? '');

    if (!language || !WANDBOX_PREFS[language]) {
      return res.status(400).json({ message: `Unsupported compiler language: "${language}".` });
    }
    if (!code.trim()) {
      return res.status(400).json({ message: 'Please enter some code to run.' });
    }
    if (Buffer.byteLength(code, 'utf8') > MAX_CODE_BYTES) {
      return res.status(413).json({ message: 'Source code exceeds the 64 KB size limit.' });
    }
    if (Buffer.byteLength(stdin, 'utf8') > MAX_STDIN_BYTES) {
      return res.status(413).json({ message: 'Standard input exceeds the 16 KB size limit.' });
    }

    let result;
    if (language === 'javascript') {
      result = await runLocalJavaScript(code, stdin);
    } else if (language === 'typescript') {
      result = await runLocalTypeScript(code, stdin);
    } else if (language === 'python' && LOCAL.python) {
      result = await runLocalPython(code, stdin);
    } else if (language === 'java' && LOCAL.java) {
      result = await runLocalJava(code, stdin);
    } else if ((language === 'c' && LOCAL.c) || (language === 'cpp' && LOCAL.cpp)) {
      result = await runLocalCOrCpp(language, code, stdin);
    } else if (language === 'csharp' && LOCAL.dotnet) {
      try {
        result = await runLocalCSharp(code, stdin);
      } catch {
        result = await runOnWandbox('csharp', code, stdin);
      }
    } else {
      result = await runOnWandbox(language, code, stdin);
    }

    res.json({
      language,
      ...result,
    });
  } catch (err) {
    if (err.name === 'TimeoutError' || err.name === 'AbortError') {
      return res.status(504).json({
        message: 'Cloud compiler timed out. Please try running your code again.',
      });
    }
    next(err);
  }
});

// =========================================================================
// Saved Code Snippets CRUD (Persisted in MongoDB Atlas per user)
// =========================================================================
const memorySnippets = [];

export async function deleteAllSnippetsForUser(userId) {
  if (getDbStatus() === 'mongodb') {
    await Snippet.deleteMany({ userId });
    return;
  }
  for (let i = memorySnippets.length - 1; i >= 0; i -= 1) {
    if (memorySnippets[i].userId === userId) memorySnippets.splice(i, 1);
  }
}

router.get('/snippets', requireAuth, async (req, res, next) => {
  try {
    const userId = req.user.id;
    if (getDbStatus() === 'mongodb') {
      const snippets = await Snippet.find({ userId })
        .sort({ updatedAt: -1 })
        .limit(80)
        .lean();
      return res.json({ snippets });
    }
    const snippets = memorySnippets
      .filter((s) => s.userId === userId)
      .sort((a, b) => new Date(b.updatedAt) - new Date(a.updatedAt));
    return res.json({ snippets });
  } catch (err) {
    next(err);
  }
});

router.post('/snippets', requireAuth, async (req, res, next) => {
  try {
    const userId = req.user.id;
    const title = String(req.body?.title || '').trim().slice(0, 100);
    const language = String(req.body?.language || 'javascript').trim().toLowerCase().slice(0, 32);
    const code = String(req.body?.code ?? '');
    const stdin = String(req.body?.stdin ?? '').slice(0, MAX_STDIN_BYTES);
    const webFiles = req.body?.webFiles && typeof req.body.webFiles === 'object'
      ? {
          html: String(req.body.webFiles.html ?? '').slice(0, MAX_CODE_BYTES),
          css: String(req.body.webFiles.css ?? '').slice(0, MAX_CODE_BYTES),
          js: String(req.body.webFiles.js ?? '').slice(0, MAX_CODE_BYTES),
        }
      : { html: '', css: '', js: '' };

    if (!title) {
      return res.status(400).json({ message: 'Snippet title is required.' });
    }
    if (Buffer.byteLength(code, 'utf8') > MAX_CODE_BYTES) {
      return res.status(413).json({ message: 'Code exceeds 64 KB limit.' });
    }

    if (getDbStatus() === 'mongodb') {
      const created = await Snippet.create({ userId, title, language, code, webFiles, stdin });
      return res.status(201).json({ snippet: created });
    }

    const now = new Date().toISOString();
    const created = {
      _id: `snp_${crypto.randomBytes(10).toString('hex')}`,
      userId,
      title,
      language,
      code,
      webFiles,
      stdin,
      createdAt: now,
      updatedAt: now,
    };
    memorySnippets.unshift(created);
    return res.status(201).json({ snippet: created });
  } catch (err) {
    next(err);
  }
});

router.patch('/snippets/:id', requireAuth, async (req, res, next) => {
  try {
    const userId = req.user.id;
    const { id } = req.params;
    const updates = {};
    if (req.body?.title !== undefined) {
      const t = String(req.body.title || '').trim().slice(0, 100);
      if (!t) return res.status(400).json({ message: 'Snippet title cannot be empty.' });
      updates.title = t;
    }
    if (req.body?.language !== undefined) {
      updates.language = String(req.body.language || '').trim().toLowerCase().slice(0, 32);
    }
    if (req.body?.code !== undefined) {
      const c = String(req.body.code ?? '');
      if (Buffer.byteLength(c, 'utf8') > MAX_CODE_BYTES) {
        return res.status(413).json({ message: 'Code exceeds 64 KB limit.' });
      }
      updates.code = c;
    }
    if (req.body?.webFiles && typeof req.body.webFiles === 'object') {
      updates.webFiles = {
        html: String(req.body.webFiles.html ?? '').slice(0, MAX_CODE_BYTES),
        css: String(req.body.webFiles.css ?? '').slice(0, MAX_CODE_BYTES),
        js: String(req.body.webFiles.js ?? '').slice(0, MAX_CODE_BYTES),
      };
    }
    if (req.body?.stdin !== undefined) {
      updates.stdin = String(req.body.stdin ?? '').slice(0, MAX_STDIN_BYTES);
    }

    if (getDbStatus() === 'mongodb') {
      const updated = await Snippet.findOneAndUpdate(
        { _id: id, userId },
        { $set: updates },
        { new: true }
      ).lean();
      if (!updated) return res.status(404).json({ message: 'Snippet not found.' });
      return res.json({ snippet: updated });
    }

    const idx = memorySnippets.findIndex((s) => String(s._id) === id && s.userId === userId);
    if (idx === -1) return res.status(404).json({ message: 'Snippet not found.' });
    memorySnippets[idx] = { ...memorySnippets[idx], ...updates, updatedAt: new Date().toISOString() };
    return res.json({ snippet: memorySnippets[idx] });
  } catch (err) {
    next(err);
  }
});

router.delete('/snippets/:id', requireAuth, async (req, res, next) => {
  try {
    const userId = req.user.id;
    const { id } = req.params;
    if (getDbStatus() === 'mongodb') {
      const deleted = await Snippet.findOneAndDelete({ _id: id, userId });
      if (!deleted) return res.status(404).json({ message: 'Snippet not found.' });
      return res.json({ message: 'Snippet deleted.' });
    }
    const idx = memorySnippets.findIndex((s) => String(s._id) === id && s.userId === userId);
    if (idx === -1) return res.status(404).json({ message: 'Snippet not found.' });
    memorySnippets.splice(idx, 1);
    return res.json({ message: 'Snippet deleted.' });
  } catch (err) {
    next(err);
  }
});

export default router;
