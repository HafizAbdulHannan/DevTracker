export const COMPILER_LANGUAGES = [
  // =========================================================================
  // WEB & UI FRAMEWORKS (Instant Live Browser Preview + Console)
  // =========================================================================
  {
    id: 'web',
    label: 'HTML / CSS / JS',
    shortLabel: 'Web',
    group: 'Web & UI',
    mode: 'web',
    ext: 'html',
    defaultEngine: 'Browser Instant',
    webFiles: {
      html: `<div class="card">
  <span class="badge">DevTracker Sandbox</span>
  <h1>Live Web Playground</h1>
  <p>Edit HTML, CSS, and JavaScript — preview updates instantly.</p>
  <button id="btn">Clicked 0 times</button>
</div>`,
      css: `body {
  margin: 0;
  min-height: 100vh;
  display: grid;
  place-items: center;
  font-family: system-ui, -apple-system, sans-serif;
  background: linear-gradient(135deg, #eff6ff, #dbeafe);
  color: #0f172a;
}

.card {
  background: #ffffff;
  border: 1px solid #bfdbfe;
  border-radius: 16px;
  padding: 24px 28px;
  max-width: 360px;
  box-shadow: 0 12px 30px -14px rgba(37, 99, 235, 0.35);
}

.badge {
  display: inline-block;
  font-size: 11px;
  font-weight: 700;
  color: #1d4ed8;
  background: #eff6ff;
  border: 1px solid #bfdbfe;
  padding: 4px 10px;
  border-radius: 999px;
}

h1 {
  margin: 12px 0 8px;
  font-size: 20px;
}

p {
  margin: 0 0 16px;
  font-size: 13px;
  color: #475569;
  line-height: 1.5;
}

button {
  background: #2563eb;
  color: #fff;
  border: none;
  border-radius: 10px;
  padding: 10px 16px;
  font-weight: 600;
  cursor: pointer;
}

button:hover {
  background: #1d4ed8;
}`,
      js: `let count = 0;
const btn = document.getElementById('btn');

btn.addEventListener('click', () => {
  count += 1;
  btn.textContent = \`Clicked \${count} time\${count === 1 ? '' : 's'}\`;
  console.log('Button clicked:', count);
});

console.log('Web Sandbox Ready!');`,
    },
  },
  {
    id: 'html',
    label: 'HTML',
    shortLabel: 'HTML',
    group: 'Web & UI',
    mode: 'html',
    ext: 'html',
    defaultEngine: 'Browser Instant',
    starter: `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <style>
    body { font-family: system-ui, sans-serif; padding: 28px; background: #f8fafc; color: #0f172a; }
    .box { background: #fff; border: 1px solid #cbd5e1; border-radius: 14px; padding: 20px; max-width: 440px; }
    h2 { margin: 0 0 8px; color: #2563eb; }
    code { background: #eff6ff; padding: 2px 6px; border-radius: 6px; color: #1d4ed8; }
  </style>
</head>
<body>
  <div class="box">
    <h2>Hello from HTML5</h2>
    <p>Write any <code>HTML</code> markup and run it live in milliseconds.</p>
  </div>
</body>
</html>`,
  },
  {
    id: 'css',
    label: 'CSS',
    shortLabel: 'CSS',
    group: 'Web & UI',
    mode: 'css',
    ext: 'css',
    defaultEngine: 'Browser Instant',
    starter: `/* Live CSS Playground — styles the demo card below */
body {
  margin: 0;
  min-height: 100vh;
  display: grid;
  place-items: center;
  background: radial-gradient(circle at top, #dbeafe, #f8fafc);
  font-family: system-ui, sans-serif;
}

.demo-card {
  width: 300px;
  padding: 24px;
  border-radius: 20px;
  background: #ffffff;
  border: 2px solid #2563eb;
  box-shadow: 0 20px 35px -20px rgba(37, 99, 235, 0.45);
  transition: transform 200ms ease;
}

.demo-card:hover {
  transform: translateY(-4px);
}

.demo-title {
  margin: 0 0 8px;
  color: #1e3a8a;
  font-size: 20px;
}

.demo-text {
  margin: 0 0 16px;
  font-size: 13px;
  color: #475569;
}

.demo-pill {
  display: inline-block;
  padding: 6px 12px;
  border-radius: 999px;
  background: #2563eb;
  color: #ffffff;
  font-size: 12px;
  font-weight: 600;
}`,
  },
  {
    id: 'react',
    label: 'React',
    shortLabel: 'React',
    group: 'Web & UI',
    mode: 'react',
    ext: 'jsx',
    defaultEngine: 'Sucrase + React 18',
    starter: `import React, { useState } from 'react';

export default function App() {
  const [tasks, setTasks] = useState([
    { id: 1, title: 'Ship React Component', done: true },
    { id: 2, title: 'Practice DSA for 30 mins', done: false },
  ]);
  const [text, setText] = useState('');

  const addTask = (e) => {
    e.preventDefault();
    if (!text.trim()) return;
    setTasks([...tasks, { id: Date.now(), title: text.trim(), done: false }]);
    setText('');
  };

  const toggle = (id) =>
    setTasks(tasks.map((t) => (t.id === id ? { ...t, done: !t.done } : t)));

  return (
    <div style={{ fontFamily: 'system-ui, sans-serif', padding: 24, maxWidth: 420, margin: '0 auto' }}>
      <h2 style={{ margin: '0 0 12px', color: '#1d4ed8' }}>React Mini Tracker</h2>

      <form onSubmit={addTask} style={{ display: 'flex', gap: 8, marginBottom: 14 }}>
        <input
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder="Add a quick item..."
          style={{ flex: 1, padding: '8px 12px', borderRadius: 10, border: '1px solid #cbd5e1' }}
        />
        <button
          type="submit"
          style={{ background: '#2563eb', color: '#fff', border: 'none', borderRadius: 10, padding: '8px 14px', fontWeight: 600, cursor: 'pointer' }}
        >
          Add
        </button>
      </form>

      <div style={{ display: 'grid', gap: 8 }}>
        {tasks.map((t) => (
          <label
            key={t.id}
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: 10,
              padding: '10px 12px',
              borderRadius: 10,
              border: '1px solid #e2e8f0',
              background: t.done ? '#eff6ff' : '#fff',
              cursor: 'pointer',
            }}
          >
            <input type="checkbox" checked={t.done} onChange={() => toggle(t.id)} />
            <span style={{ textDecoration: t.done ? 'line-through' : 'none', color: t.done ? '#64748b' : '#0f172a' }}>
              {t.title}
            </span>
          </label>
        ))}
      </div>
    </div>
  );
}`,
  },
  {
    id: 'angular',
    label: 'Angular',
    shortLabel: 'Angular',
    group: 'Web & UI',
    mode: 'angular',
    ext: 'ts',
    defaultEngine: 'Angular 18 JIT',
    starter: `import { Component, signal, computed } from '@angular/core';
import { CommonModule } from '@angular/common';

@Component({
  selector: 'app-root',
  standalone: true,
  imports: [CommonModule],
  template: \`
    <div class="ng-shell">
      <span class="badge">Angular 18 · Signals</span>
      <h2>{{ title }}</h2>
      <p class="sub">
        Completed <strong>{{ doneCount() }}</strong> of <strong>{{ items().length }}</strong> sprints
      </p>

      <div class="list">
        <button
          *ngFor="let item of items(); let i = index"
          type="button"
          class="row"
          [class.done]="item.done"
          (click)="toggle(i)"
        >
          <span>{{ item.done ? '✓' : '○' }}</span>
          <span>{{ item.label }}</span>
        </button>
      </div>

      <div class="actions">
        <button type="button" class="primary" (click)="addSprint()">+ Add Sprint</button>
        <button type="button" class="ghost" (click)="reset()">Reset</button>
      </div>
    </div>
  \`,
  styles: [\`
    .ng-shell { font-family: system-ui, sans-serif; max-width: 390px; margin: 24px auto; padding: 22px; border-radius: 16px; border: 1px solid #e2e8f0; background: #fff; box-shadow: 0 14px 28px -18px rgba(37,99,235,0.35); }
    .badge { display: inline-block; font-size: 11px; font-weight: 700; color: #dc2626; background: #fef2f2; border: 1px solid #fecaca; padding: 3px 10px; border-radius: 999px; }
    h2 { margin: 10px 0 4px; color: #0f172a; font-size: 19px; }
    .sub { margin: 0 0 14px; font-size: 12px; color: #475569; }
    .list { display: grid; gap: 8px; margin-bottom: 14px; }
    .row { display: flex; align-items: center; gap: 8px; width: 100%; text-align: left; padding: 10px 12px; border-radius: 10px; border: 1px solid #e2e8f0; background: #f8fafc; color: #0f172a; font-size: 13px; cursor: pointer; }
    .row.done { background: #eff6ff; border-color: #93c5fd; color: #1d4ed8; text-decoration: line-through; }
    .actions { display: flex; gap: 8px; }
    .primary { flex: 1; background: #2563eb; color: #fff; border: none; border-radius: 10px; padding: 9px 12px; font-weight: 600; cursor: pointer; }
    .ghost { background: #fff; color: #475569; border: 1px solid #cbd5e1; border-radius: 10px; padding: 9px 12px; font-weight: 600; cursor: pointer; }
  \`]
})
export class AppComponent {
  title = 'Angular Live Sandbox';
  items = signal([
    { label: 'Build Standalone Component', done: true },
    { label: 'Wire Reactive Signals', done: false },
    { label: 'Ship Production Build', done: false },
  ]);

  doneCount = computed(() => this.items().filter((x) => x.done).length);

  toggle(index: number) {
    this.items.update((list) =>
      list.map((item, idx) => (idx === index ? { ...item, done: !item.done } : item))
    );
    console.log('Toggled Angular item:', index);
  }

  addSprint() {
    const num = this.items().length + 1;
    this.items.update((list) => [...list, { label: \`Focus Sprint #\${num}\`, done: false }]);
  }

  reset() {
    this.items.update((list) => list.map((item) => ({ ...item, done: false })));
  }
}
`,
  },
  {
    id: 'vue',
    label: 'Vue 3',
    shortLabel: 'Vue 3',
    group: 'Web & UI',
    mode: 'vue',
    ext: 'js',
    defaultEngine: 'Vue 3 Live',
    starter: `// Vue 3 Composition API (Vue.createApp, ref, computed available globally)
const { createApp, ref, computed } = Vue;

createApp({
  setup() {
    const streak = ref(7);
    const goal = ref(21);
    const pct = computed(() => Math.min(100, Math.round((streak.value / goal.value) * 100)));

    const logDay = () => {
      streak.value += 1;
      console.log('Vue 3 streak updated:', streak.value);
    };

    return { streak, goal, pct, logDay };
  },
  template: \`
    <div style="font-family: system-ui, sans-serif; max-width: 360px; margin: 28px auto; padding: 22px; border-radius: 16px; border: 1px solid #bbf7d0; background: #fff; box-shadow: 0 12px 26px -16px rgba(16,185,129,0.4);">
      <span style="font-size: 11px; font-weight: 700; color: #047857; background: #ecfdf5; border: 1px solid #a7f3d0; padding: 3px 10px; border-radius: 999px;">
        Vue 3 · Composition API
      </span>
      <h2 style="margin: 12px 0 6px; font-size: 20px; color: #0f172a;">Streak: {{ streak }} / {{ goal }} days</h2>
      <div style="height: 10px; border-radius: 999px; background: #e2e8f0; overflow: hidden; margin-bottom: 14px;">
        <div :style="{ width: pct + '%', height: '100%', background: '#10b981', transition: 'width 200ms' }"></div>
      </div>
      <button @click="logDay" style="background: #10b981; color: #fff; border: none; border-radius: 10px; padding: 10px 16px; font-weight: 600; cursor: pointer;">
        + Log Clean Day ({{ pct }}%)
      </button>
    </div>
  \`
}).mount('#app');
`,
  },
  {
    id: 'tailwind',
    label: 'Tailwind',
    shortLabel: 'Tailwind',
    group: 'Web & UI',
    mode: 'tailwind',
    ext: 'html',
    defaultEngine: 'Tailwind Play CDN',
    starter: `<div class="min-h-screen bg-slate-950 flex items-center justify-center p-6">
  <div class="w-full max-w-sm rounded-2xl border border-slate-800 bg-slate-900 p-6 shadow-2xl space-y-4">
    <div class="flex items-center justify-between">
      <span class="rounded-full bg-blue-500/15 border border-blue-500/30 px-3 py-1 text-xs font-semibold text-blue-300">
        Tailwind CSS Live
      </span>
      <span class="text-xs font-mono text-emerald-400">98% Ready</span>
    </div>
    <h1 class="text-xl font-bold text-white">Rapid UI Prototyping</h1>
    <p class="text-sm text-slate-400 leading-relaxed">
      Test utility classes, gradients, responsive grids, and hover transitions live.
    </p>
    <button
      onclick="console.log('Tailwind button clicked!')"
      class="w-full rounded-xl bg-blue-600 py-2.5 text-sm font-semibold text-white hover:bg-blue-500 transition cursor-pointer"
    >
      Launch Prototype
    </button>
  </div>
</div>`,
  },
  {
    id: 'markdown',
    label: 'Markdown',
    shortLabel: 'MD',
    group: 'Web & UI',
    mode: 'markdown',
    ext: 'md',
    defaultEngine: 'Instant Markdown',
    starter: `# DevTracker Notes

Write **clean Markdown** with *instant* live preview.

## Daily Checklist
- Ship Angular & Vue sandboxes
- Practice **Dynamic Programming**
- Review \`REST API\` security headers

> Consistency beats intensity when intensity isn't consistent.

\`\`\`js
const consistency = (done, total) => Math.round((done / total) * 100);
console.log(consistency(9, 10) + '%');
\`\`\`
`,
  },

  // =========================================================================
  // PRIMARY COMPILERS & INTERPRETERS (Always visible in main ribbon)
  // =========================================================================
  {
    id: 'javascript',
    label: 'JavaScript',
    shortLabel: 'JS',
    group: 'Languages',
    mode: 'server',
    ext: 'js',
    defaultEngine: 'Local Node.js',
    starter: `// JavaScript (Node.js)
function fibonacci(n) {
  const seq = [0, 1];
  for (let i = 2; i < n; i++) {
    seq.push(seq[i - 1] + seq[i - 2]);
  }
  return seq.slice(0, n);
}

console.log('DevTracker JS Runtime Ready!');
console.log('Fibonacci(10):', fibonacci(10).join(', '));
`,
  },
  {
    id: 'typescript',
    label: 'TypeScript',
    shortLabel: 'TS',
    group: 'Languages',
    mode: 'server',
    ext: 'ts',
    defaultEngine: 'Local TS + Node',
    starter: `// TypeScript
interface Developer {
  name: string;
  streakDays: number;
  skills: string[];
}

const dev: Developer = {
  name: 'DevTracker User',
  streakDays: 14,
  skills: ['MERN', 'Angular', 'TypeScript'],
};

console.log(\`\${dev.name} — \${dev.streakDays}d streak\`);
console.log('Skills:', dev.skills.join(' · '));
`,
  },
  {
    id: 'python',
    label: 'Python 3',
    shortLabel: 'Python',
    group: 'Languages',
    mode: 'server',
    ext: 'py',
    defaultEngine: 'Local Python 3',
    starter: `# Python 3
def is_prime(n: int) -> bool:
    if n < 2:
        return False
    for i in range(2, int(n ** 0.5) + 1):
        if n % i == 0:
            return False
    return True

primes = [x for x in range(2, 50) if is_prime(x)]
print("DevTracker Python 3 Ready!")
print("Primes under 50:", primes)
`,
  },
  {
    id: 'java',
    label: 'Java',
    shortLabel: 'Java',
    group: 'Languages',
    mode: 'server',
    ext: 'java',
    defaultEngine: 'Local JDK',
    starter: `import java.util.Arrays;

public class Main {
    public static void main(String[] args) {
        int[] scores = {78, 85, 92, 88, 96};
        double avg = Arrays.stream(scores).average().orElse(0);

        System.out.println("DevTracker Java Compiler Ready!");
        System.out.printf("Scores: %s | Average: %.2f%%%n", Arrays.toString(scores), avg);
    }
}
`,
  },
  {
    id: 'c',
    label: 'C',
    shortLabel: 'C',
    group: 'Languages',
    mode: 'server',
    ext: 'c',
    defaultEngine: 'Cloud GCC',
    starter: `#include <stdio.h>

int factorial(int n) {
    return (n <= 1) ? 1 : n * factorial(n - 1);
}

int main(void) {
    printf("DevTracker C Compiler Ready!\\n");
    for (int i = 1; i <= 6; i++) {
        printf("%d! = %d\\n", i, factorial(i));
    }
    return 0;
}
`,
  },
  {
    id: 'cpp',
    label: 'C++',
    shortLabel: 'C++',
    group: 'Languages',
    mode: 'server',
    ext: 'cpp',
    defaultEngine: 'Cloud G++',
    starter: `#include <iostream>
#include <vector>
#include <algorithm>

int main() {
    std::vector<int> nums = {42, 7, 19, 3, 25, 11};
    std::sort(nums.begin(), nums.end());

    std::cout << "DevTracker C++20 Compiler Ready!\\nSorted: ";
    for (int n : nums) std::cout << n << " ";
    std::cout << "\\n";
    return 0;
}
`,
  },
  {
    id: 'csharp',
    label: 'C#',
    shortLabel: 'C#',
    group: 'Languages',
    mode: 'server',
    ext: 'cs',
    defaultEngine: 'Local .NET 8',
    starter: `using System;
using System.Linq;

class Program
{
    static void Main()
    {
        int[] streaks = { 5, 12, 21, 9, 30 };
        Console.WriteLine("DevTracker C# Compiler Ready!");
        Console.WriteLine($"Best Streak: {streaks.Max()} days | Avg: {streaks.Average():F1} days");
    }
}
`,
  },
  {
    id: 'go',
    label: 'Go',
    shortLabel: 'Go',
    group: 'Languages',
    mode: 'server',
    ext: 'go',
    defaultEngine: 'Cloud Go',
    starter: `package main

import "fmt"

func main() {
    fmt.Println("DevTracker Go Compiler Ready!")
    sum := 0
    for i := 1; i <= 10; i++ {
        sum += i
    }
    fmt.Printf("Sum of 1..10 = %d\\n", sum)
}
`,
  },
  {
    id: 'rust',
    label: 'Rust',
    shortLabel: 'Rust',
    group: 'Languages',
    mode: 'server',
    ext: 'rs',
    defaultEngine: 'Cloud Rust',
    starter: `fn main() {
    let nums = [2, 4, 6, 8, 10];
    let squares: Vec<i32> = nums.iter().map(|x| x * x).collect();
    println!("DevTracker Rust Compiler Ready!");
    println!("Squares: {:?}", squares);
}
`,
  },
  {
    id: 'php',
    label: 'PHP',
    shortLabel: 'PHP',
    group: 'Languages',
    mode: 'server',
    ext: 'php',
    defaultEngine: 'Cloud PHP',
    starter: `<?php
$stack = ["MongoDB", "Express", "React", "Node.js"];
echo "DevTracker PHP Runner Ready!\\n";
echo "Stack: " . implode(" + ", $stack) . "\\n";
?>
`,
  },
  {
    id: 'sql',
    label: 'SQL',
    shortLabel: 'SQL',
    group: 'Languages',
    mode: 'server',
    ext: 'sql',
    defaultEngine: 'Cloud SQLite',
    starter: `CREATE TABLE tasks (
  id INTEGER PRIMARY KEY,
  title TEXT NOT NULL,
  status TEXT NOT NULL,
  minutes INTEGER
);

INSERT INTO tasks (title, status, minutes) VALUES
  ('Build Compiler Sandbox', 'completed', 45),
  ('Solve 3 Graph Problems', 'completed', 60),
  ('Review System Design', 'active', 30);

SELECT status, COUNT(*) AS count, SUM(minutes) AS total_mins
FROM tasks
GROUP BY status;
`,
  },

  // =========================================================================
  // MORE REAL COMPILERS (Searchable "+ More" Menu — Zero UI Clutter!)
  // =========================================================================
  {
    id: 'ruby',
    label: 'Ruby',
    shortLabel: 'Ruby',
    group: 'More',
    mode: 'server',
    ext: 'rb',
    defaultEngine: 'Cloud Ruby',
    starter: `# Ruby
scores = [80, 92, 87, 95, 90]
avg = scores.sum.to_f / scores.length
puts "DevTracker Ruby Ready!"
puts "Average consistency: #{avg.round(1)}%"
`,
  },
  {
    id: 'swift',
    label: 'Swift',
    shortLabel: 'Swift',
    group: 'More',
    mode: 'server',
    ext: 'swift',
    defaultEngine: 'Cloud Swift 6',
    starter: `// Swift 6
let tasks = ["Algorithms", "System Design", "Angular Lab"]
print("DevTracker Swift Compiler Ready!")
for (index, task) in tasks.enumerated() {
    print("\\(index + 1). \\(task)")
}
`,
  },
  {
    id: 'scala',
    label: 'Scala',
    shortLabel: 'Scala',
    group: 'More',
    mode: 'server',
    ext: 'scala',
    defaultEngine: 'Cloud Scala 3',
    starter: `// Scala 3
@main def run(): Unit =
  val nums = List(1, 2, 3, 4, 5)
  println("DevTracker Scala 3 Ready!")
  println(s"Doubled: \${nums.map(_ * 2).mkString(", ")}")
`,
  },
  {
    id: 'bash',
    label: 'Bash',
    shortLabel: 'Bash',
    group: 'More',
    mode: 'server',
    ext: 'sh',
    defaultEngine: 'Cloud Bash',
    starter: `#!/usr/bin/env bash
echo "DevTracker Bash Shell Ready!"
for i in 1 2 3 4 5; do
  echo "Sprint #$i -> locked in"
done
`,
  },
  {
    id: 'lua',
    label: 'Lua',
    shortLabel: 'Lua',
    group: 'More',
    mode: 'server',
    ext: 'lua',
    defaultEngine: 'Cloud Lua',
    starter: `-- Lua 5.4
local function fib(n)
  local a, b = 0, 1
  for _ = 1, n do a, b = b, a + b end
  return a
end

print("DevTracker Lua Ready!")
for i = 1, 8 do
  io.write(fib(i) .. (i < 8 and ", " or "\\n"))
end
`,
  },
  {
    id: 'perl',
    label: 'Perl',
    shortLabel: 'Perl',
    group: 'More',
    mode: 'server',
    ext: 'pl',
    defaultEngine: 'Cloud Perl',
    starter: `use strict;
use warnings;

my @langs = qw(Angular React Python Rust Go);
print "DevTracker Perl Ready!\\n";
print "Languages: " . join(" · ", @langs) . "\\n";
`,
  },
  {
    id: 'r',
    label: 'R',
    shortLabel: 'R',
    group: 'More',
    mode: 'server',
    ext: 'r',
    defaultEngine: 'Cloud R 4.4',
    starter: `# R Statistics Runtime
scores <- c(72, 85, 90, 94, 88, 96)
cat("DevTracker R Ready!\\n")
cat(sprintf("Mean: %.2f | Max: %d | SD: %.2f\\n", mean(scores), max(scores), sd(scores)))
`,
  },
  {
    id: 'julia',
    label: 'Julia',
    shortLabel: 'Julia',
    group: 'More',
    mode: 'server',
    ext: 'jl',
    defaultEngine: 'Cloud Julia',
    starter: `# Julia
squares = [x^2 for x in 1:8]
println("DevTracker Julia Ready!")
println("Squares 1..8: ", squares)
`,
  },
  {
    id: 'haskell',
    label: 'Haskell',
    shortLabel: 'Haskell',
    group: 'More',
    mode: 'server',
    ext: 'hs',
    defaultEngine: 'Cloud GHC',
    starter: `-- Haskell
fibs :: [Integer]
fibs = 0 : 1 : zipWith (+) fibs (tail fibs)

main :: IO ()
main = do
  putStrLn "DevTracker Haskell Ready!"
  print (take 10 fibs)
`,
  },
  {
    id: 'elixir',
    label: 'Elixir',
    shortLabel: 'Elixir',
    group: 'More',
    mode: 'server',
    ext: 'exs',
    defaultEngine: 'Cloud Elixir',
    starter: `# Elixir
IO.puts("DevTracker Elixir Ready!")
result = 1..6 |> Enum.map(&(&1 * &1)) |> Enum.join(", ")
IO.puts("Squares: #{result}")
`,
  },
  {
    id: 'zig',
    label: 'Zig',
    shortLabel: 'Zig',
    group: 'More',
    mode: 'server',
    ext: 'zig',
    defaultEngine: 'Cloud Zig',
    starter: `const std = @import("std");

pub fn main() !void {
    var sum: u32 = 0;
    var i: u32 = 1;
    while (i <= 10) : (i += 1) {
        sum += i;
    }
    std.debug.print("DevTracker Zig Ready! Sum 1..10 = {d}\\n", .{sum});
}
`,
  },
  {
    id: 'nim',
    label: 'Nim',
    shortLabel: 'Nim',
    group: 'More',
    mode: 'server',
    ext: 'nim',
    defaultEngine: 'Cloud Nim',
    starter: `# Nim
echo "DevTracker Nim Compiler Ready!"
var total = 0
for i in 1..10:
  total += i
echo "Sum 1..10 = ", total
`,
  },
  {
    id: 'pascal',
    label: 'Pascal',
    shortLabel: 'Pascal',
    group: 'More',
    mode: 'server',
    ext: 'pas',
    defaultEngine: 'Cloud FreePascal',
    starter: `program DevTrackerDemo;
var
  i, sum: integer;
begin
  sum := 0;
  for i := 1 to 10 do
    sum := sum + i;
  writeln('DevTracker Pascal Compiler Ready!');
  writeln('Sum 1..10 = ', sum);
end.
`,
  },
  {
    id: 'groovy',
    label: 'Groovy',
    shortLabel: 'Groovy',
    group: 'More',
    mode: 'server',
    ext: 'groovy',
    defaultEngine: 'Cloud Groovy',
    starter: `// Groovy
def tasks = ['Build API', 'Test Compiler', 'Deploy App']
println "DevTracker Groovy Ready!"
tasks.eachWithIndex { t, i -> println "\${i + 1}. $t" }
`,
  },
  {
    id: 'ocaml',
    label: 'OCaml',
    shortLabel: 'OCaml',
    group: 'More',
    mode: 'server',
    ext: 'ml',
    defaultEngine: 'Cloud OCaml',
    starter: `(* OCaml *)
let rec fact n = if n <= 1 then 1 else n * fact (n - 1)
let () =
  print_endline "DevTracker OCaml Ready!";
  Printf.printf "6! = %d\\n" (fact 6)
`,
  },
  {
    id: 'erlang',
    label: 'Erlang',
    shortLabel: 'Erlang',
    group: 'More',
    mode: 'server',
    ext: 'erl',
    defaultEngine: 'Cloud Erlang',
    starter: `-module(prog).
-export([main/0]).

main() ->
    io:format("DevTracker Erlang Ready!~n"),
    Squares = [X * X || X <- lists:seq(1, 6)],
    io:format("Squares: ~p~n", [Squares]).
`,
  },
  {
    id: 'd',
    label: 'D',
    shortLabel: 'D',
    group: 'More',
    mode: 'server',
    ext: 'd',
    defaultEngine: 'Cloud DMD',
    starter: `import std.stdio;
import std.algorithm;
import std.range;

void main() {
    writeln("DevTracker D Compiler Ready!");
    auto squares = iota(1, 7).map!(x => x * x);
    writeln("Squares: ", squares);
}
`,
  },
  {
    id: 'crystal',
    label: 'Crystal',
    shortLabel: 'Crystal',
    group: 'More',
    mode: 'server',
    ext: 'cr',
    defaultEngine: 'Cloud Crystal',
    starter: `# Crystal
puts "DevTracker Crystal Compiler Ready!"
squares = (1..6).map { |x| x * x }
puts "Squares: #{squares.join(", ")}"
`,
  },
  {
    id: 'lisp',
    label: 'Common Lisp',
    shortLabel: 'Lisp',
    group: 'More',
    mode: 'server',
    ext: 'lisp',
    defaultEngine: 'Cloud SBCL',
    starter: `;; Common Lisp
(defun factorial (n)
  (if (<= n 1) 1 (* n (factorial (- n 1)))))

(format t "DevTracker Common Lisp Ready!~%")
(format t "7! = ~D~%" (factorial 7))
`,
  },
];

export const LANGUAGE_MAP = Object.fromEntries(COMPILER_LANGUAGES.map((l) => [l.id, l]));
