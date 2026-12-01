import React, { useEffect, useMemo, useState } from 'react';
import { ArrowRight, Search, Sliders, X } from 'lucide-react';
import type { Course, Task } from '../shared/types.ts';

export type NavTab =
  | 'overview'
  | 'attendance'
  | 'grades'
  | 'planner'
  | 'assignments'
  | 'resources'
  | 'faculty'
  | 'settings';

interface PaletteItem {
  id: string;
  label: string;
  context: string;
  action: () => void;
}

export function CommandPalette({
  open,
  onClose,
  courses,
  tasks,
  onNavigate,
  onOpenTwin,
  onToggleTheme,
}: {
  open: boolean;
  onClose: () => void;
  courses: Course[];
  tasks: Task[];
  onNavigate: (tab: NavTab, courseId?: string) => void;
  onOpenTwin: () => void;
  onToggleTheme: () => void;
}) {
  const [query, setQuery] = useState('');
  const [selectedIndex, setSelectedIndex] = useState(0);

  useEffect(() => {
    if (open) {
      setQuery('');
      setSelectedIndex(0);
    }
  }, [open]);

  const items = useMemo<PaletteItem[]>(() => {
    const pages: Array<{ id: NavTab; label: string; context: string }> = [
      { id: 'overview', label: 'Overview Dashboard', context: 'Navigation' },
      { id: 'attendance', label: 'Attendance Intelligence', context: 'Navigation' },
      { id: 'grades', label: 'Grade Lab & Target GPA', context: 'Navigation' },
      { id: 'planner', label: 'Adaptive Study Planner', context: 'Navigation' },
      { id: 'assignments', label: 'Assignments & Tasks', context: 'Navigation' },
      { id: 'resources', label: 'Academic Resources', context: 'Navigation' },
      { id: 'faculty', label: 'Faculty Bridge', context: 'Navigation' },
      { id: 'settings', label: 'Semester Setup & Settings', context: 'Navigation' },
    ];

    const list: PaletteItem[] = [
      {
        id: 'act-twin',
        label: 'Open Academic Digital Twin',
        context: 'What-if simulation drawer',
        action: () => {
          onClose();
          onOpenTwin();
        },
      },
      {
        id: 'act-theme',
        label: 'Toggle Light / Dark Theme',
        context: 'Appearance',
        action: () => {
          onToggleTheme();
          onClose();
        },
      },
      ...pages.map((p) => ({
        id: `nav-${p.id}`,
        label: p.label,
        context: p.context,
        action: () => {
          onNavigate(p.id);
          onClose();
        },
      })),
      ...courses.map((c) => ({
        id: `crs-${c.id}`,
        label: `${c.code} · ${c.name}`,
        context: `${c.attended}/${c.held} attended · Open in Attendance`,
        action: () => {
          onNavigate('attendance', c.id);
          onClose();
        },
      })),
      ...tasks.slice(0, 8).map((t) => ({
        id: `tsk-${t.id}`,
        label: t.title,
        context: `Task (${t.status}) · ${t.remaining_minutes}m left`,
        action: () => {
          onNavigate('assignments');
          onClose();
        },
      })),
    ];

    const q = query.trim().toLowerCase();
    if (!q) return list.slice(0, 12);
    return list
      .filter(
        (item) =>
          item.label.toLowerCase().includes(q) || item.context.toLowerCase().includes(q)
      )
      .slice(0, 12);
  }, [query, courses, tasks, onClose, onOpenTwin, onToggleTheme, onNavigate]);

  useEffect(() => {
    setSelectedIndex(0);
  }, [query]);

  useEffect(() => {
    if (!open) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      } else if (e.key === 'ArrowDown') {
        e.preventDefault();
        setSelectedIndex((i) => Math.min(items.length - 1, i + 1));
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        setSelectedIndex((i) => Math.max(0, i - 1));
      } else if (e.key === 'Enter' && items[selectedIndex]) {
        e.preventDefault();
        items[selectedIndex].action();
      }
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [open, items, selectedIndex, onClose]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center bg-slate-950/45 px-4 pt-20"
      role="dialog"
      aria-modal="true"
      aria-label="Command palette"
    >
      <div className="w-full max-w-xl overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl dark:border-slate-800 dark:bg-slate-900">
        <div className="flex items-center gap-3 border-b border-slate-200 px-4 py-3 dark:border-slate-800">
          <Search className="h-4 w-4 text-slate-400" />
          <input
            type="text"
            autoFocus
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Jump to a course, page, task, or action..."
            className="w-full bg-transparent text-sm text-[#172033] outline-none placeholder:text-slate-400 dark:text-slate-100"
          />
          <button
            type="button"
            onClick={onClose}
            aria-label="Close command palette"
            className="rounded p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-600 dark:hover:bg-slate-800"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="max-h-80 overflow-y-auto p-2">
          {items.length === 0 ? (
            <p className="px-3 py-6 text-center text-sm text-[#64748B] dark:text-slate-400">
              No matching pages, courses, or tasks.
            </p>
          ) : (
            items.map((item, idx) => (
              <button
                key={item.id}
                type="button"
                onClick={item.action}
                onMouseEnter={() => setSelectedIndex(idx)}
                className={`flex w-full items-center justify-between gap-3 rounded-xl px-3 py-2.5 text-left transition-colors ${
                  idx === selectedIndex
                    ? 'bg-[#6155F5]/10 text-[#6155F5] dark:bg-[#6155F5]/20 dark:text-indigo-300'
                    : 'text-[#172033] hover:bg-slate-50 dark:text-slate-200 dark:hover:bg-slate-800/60'
                }`}
              >
                <div className="min-w-0">
                  <div className="truncate text-sm font-medium">{item.label}</div>
                  <div className="truncate text-xs text-[#64748B] dark:text-slate-400">
                    {item.context}
                  </div>
                </div>
                {item.id === 'act-twin' ? (
                  <Sliders className="h-4 w-4 shrink-0" />
                ) : (
                  <ArrowRight className="h-4 w-4 shrink-0 opacity-60" />
                )}
              </button>
            ))
          )}
        </div>

        <div className="flex items-center justify-between border-t border-slate-200 px-4 py-2 text-xs text-[#64748B] dark:border-slate-800 dark:text-slate-400">
          <span>Use Up/Down arrows and Enter to select</span>
          <span className="font-mono-nums">Esc to close</span>
        </div>
      </div>
    </div>
  );
}
