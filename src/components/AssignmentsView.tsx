import React, { useMemo, useState } from 'react';
import { CheckCircle2, Plus, Trash2 } from 'lucide-react';
import type { Course, Semester, Task, TaskStatus } from '../shared/types.ts';
import { EmptyState, ModalDialog, StatusLabel } from './ui.tsx';

export function AssignmentsView({
  semester,
  courses,
  tasks,
  onCreateTask,
  onUpdateTask,
  onDeleteTask,
  onRegenerateAfterAdd,
}: {
  semester: Semester;
  courses: Course[];
  tasks: Task[];
  onCreateTask: (body: {
    semester_id: string;
    course_id?: string | null;
    title: string;
    description: string;
    due_at: string;
    estimated_minutes: number;
    importance: number;
    source: 'personal' | 'faculty';
  }) => Promise<void>;
  onUpdateTask: (id: string, patch: Partial<Task>) => Promise<void>;
  onDeleteTask: (id: string) => Promise<void>;
  onRegenerateAfterAdd: () => void;
}) {
  const [courseFilter, setCourseFilter] = useState<string>('all');
  const [statusFilter, setStatusFilter] = useState<'all' | TaskStatus | 'overdue'>('all');
  const [addOpen, setAddOpen] = useState(false);

  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [courseId, setCourseId] = useState<string>(courses[0]?.id ?? '');
  const [dueDate, setDueDate] = useState('2026-12-02T23:59');
  const [estMins, setEstMins] = useState(90);
  const [importance, setImportance] = useState(4);
  const [saving, setSaving] = useState(false);

  const courseMap = new Map(courses.map((c) => [c.id, c]));
  const refMs = new Date(semester.current_date_iso).getTime();

  const filteredTasks = useMemo(() => {
    return tasks.filter((t) => {
      if (courseFilter !== 'all' && t.course_id !== courseFilter) return false;
      const isOverdue = t.status !== 'completed' && new Date(t.due_at).getTime() < refMs;
      if (statusFilter === 'overdue') return isOverdue;
      if (statusFilter !== 'all' && t.status !== statusFilter) return false;
      return true;
    });
  }, [tasks, courseFilter, statusFilter, refMs]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    setSaving(true);
    try {
      await onCreateTask({
        semester_id: semester.id,
        course_id: courseId || null,
        title: title.trim(),
        description: description.trim(),
        due_at: new Date(dueDate).toISOString(),
        estimated_minutes: estMins,
        importance,
        source: 'personal',
      });
      setTitle('');
      setDescription('');
      setAddOpen(false);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-[#172033] dark:text-slate-100">
            Assignments & Personal Tasks
          </h1>
          <p className="text-sm text-[#64748B] dark:text-slate-400">
            Track faculty-published coursework and personal study deliverables
          </p>
        </div>

        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={onRegenerateAfterAdd}
            className="rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-medium text-[#172033] hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 whitespace-nowrap shrink-0"
          >
            Open Study Planner
          </button>
          <button
            type="button"
            onClick={() => setAddOpen(true)}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#6155F5] px-4 py-2 text-sm font-medium text-white hover:bg-[#5044E5] whitespace-nowrap shrink-0"
          >
            <Plus className="h-4 w-4" />
            Add Assignment / Task
          </button>
        </div>
      </div>

      {/* Filters */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
        <div className="flex flex-wrap items-center gap-1.5 rounded-lg bg-slate-100 p-1 dark:bg-slate-800">
          {(['all', 'todo', 'in_progress', 'overdue', 'completed'] as const).map((st) => (
            <button
              key={st}
              type="button"
              onClick={() => setStatusFilter(st)}
              className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                statusFilter === st
                  ? 'bg-white text-[#172033] shadow-xs dark:bg-slate-900 dark:text-slate-100'
                  : 'text-[#64748B] hover:text-[#172033] dark:text-slate-400 dark:hover:text-slate-200'
              }`}
            >
              {st === 'all'
                ? 'All'
                : st === 'in_progress'
                  ? 'In Progress'
                  : st.charAt(0).toUpperCase() + st.slice(1)}
            </button>
          ))}
        </div>

        <select
          aria-label="Filter by course"
          value={courseFilter}
          onChange={(e) => setCourseFilter(e.target.value)}
          className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-[#172033] dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
        >
          <option value="all">All Courses</option>
          {courses.map((c) => (
            <option key={c.id} value={c.id}>
              {c.code} · {c.name}
            </option>
          ))}
        </select>
      </div>

      {/* Task List */}
      {filteredTasks.length === 0 ? (
        <EmptyState
          title="No matching assignments or tasks"
          description="Adjust your filters or add a new personal task or assignment deadline."
          actionLabel="Add Task"
          onAction={() => setAddOpen(true)}
        />
      ) : (
        <div className="divide-y divide-slate-100 rounded-2xl border border-slate-200 bg-white dark:divide-slate-800 dark:border-slate-800 dark:bg-slate-900">
          {filteredTasks.map((task) => {
            const course = task.course_id ? courseMap.get(task.course_id) : null;
            const isOverdue = task.status !== 'completed' && new Date(task.due_at).getTime() < refMs;
            const isDone = task.status === 'completed';
            return (
              <div
                key={task.id}
                className="flex flex-wrap items-center justify-between gap-4 p-4 sm:px-6"
              >
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span
                      className={`text-sm font-semibold ${
                        isDone
                          ? 'text-slate-400 line-through'
                          : 'text-[#172033] dark:text-slate-100'
                      }`}
                    >
                      {task.title}
                    </span>
                    {isOverdue && <StatusLabel tone="danger" label="Overdue" />}
                    {isDone && <StatusLabel tone="safe" label="Completed" />}
                  </div>
                  {task.description && (
                    <p className="mt-0.5 text-xs text-[#64748B] dark:text-slate-400">
                      {task.description}
                    </p>
                  )}
                  <div className="mt-1.5 flex flex-wrap items-center gap-2 font-mono-nums text-xs text-[#64748B] dark:text-slate-400">
                    <span>{course ? `${course.code}` : 'General'}</span>
                    <span aria-hidden="true">·</span>
                    <span>{task.source === 'faculty' ? 'Faculty assignment' : 'Personal task'}</span>
                    <span aria-hidden="true">·</span>
                    <span>Due {new Date(task.due_at).toLocaleString()}</span>
                    <span aria-hidden="true">·</span>
                    <span>
                      {task.remaining_minutes}/{task.estimated_minutes}m left
                    </span>
                    <span aria-hidden="true">·</span>
                    <span>Importance {task.importance}/5</span>
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() =>
                      onUpdateTask(task.id, {
                        status: isDone ? 'todo' : 'completed',
                        remaining_minutes: isDone ? task.estimated_minutes : 0,
                      })
                    }
                    className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium whitespace-nowrap shrink-0 ${
                      isDone
                        ? 'border-emerald-200 bg-emerald-50 text-[#13835B] dark:border-emerald-900 dark:bg-emerald-950/40 dark:text-emerald-400'
                        : 'border-slate-200 text-[#172033] hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200'
                    }`}
                  >
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    {isDone ? 'Reopen' : 'Complete'}
                  </button>
                  <button
                    type="button"
                    onClick={() => onDeleteTask(task.id)}
                    aria-label={`Delete ${task.title}`}
                    className="rounded-lg p-1.5 text-slate-400 hover:text-[#B91C1C]"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Create Task Modal */}
      <ModalDialog open={addOpen} title="Add Assignment or Task" onClose={() => setAddOpen(false)}>
        <form onSubmit={handleSubmit} className="space-y-4">
          <label className="block text-xs font-medium">
            Title
            <input
              type="text"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g. Lab 4 Deadlock Analysis"
              className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
            />
          </label>
          <label className="block text-xs font-medium">
            Course
            <select
              value={courseId}
              onChange={(e) => setCourseId(e.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
            >
              <option value="">General (No specific course)</option>
              {courses.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.code} · {c.name}
                </option>
              ))}
            </select>
          </label>
          <label className="block text-xs font-medium">
            Description
            <textarea
              rows={2}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
            />
          </label>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <label className="block text-xs font-medium">
              Due Date & Time
              <input
                type="datetime-local"
                required
                value={dueDate}
                onChange={(e) => setDueDate(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-200 px-2.5 py-2 font-mono-nums text-xs dark:border-slate-700 dark:bg-slate-800"
              />
            </label>
            <label className="block text-xs font-medium">
              Estimated (min)
              <input
                type="number"
                required
                min={10}
                max={1200}
                value={estMins}
                onChange={(e) => setEstMins(Number(e.target.value))}
                className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 font-mono-nums text-sm dark:border-slate-700 dark:bg-slate-800"
              />
            </label>
            <label className="block text-xs font-medium">
              Importance (1–5)
              <input
                type="number"
                required
                min={1}
                max={5}
                value={importance}
                onChange={(e) => setImportance(Number(e.target.value))}
                className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 font-mono-nums text-sm dark:border-slate-700 dark:bg-slate-800"
              />
            </label>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setAddOpen(false)}
              className="rounded-lg border border-slate-200 px-4 py-2 text-sm font-medium dark:border-slate-700"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="rounded-lg bg-[#6155F5] px-4 py-2 text-sm font-medium text-white disabled:opacity-50"
            >
              {saving ? 'Saving...' : 'Create Task'}
            </button>
          </div>
        </form>
      </ModalDialog>
    </div>
  );
}
