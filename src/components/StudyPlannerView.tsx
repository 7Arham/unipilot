import React, { useMemo, useState } from 'react';
import { AlertTriangle, CheckCircle2, Clock, Pin, RefreshCw } from 'lucide-react';
import { computeTaskPriority } from '../shared/engine.ts';
import type { Course, Semester, StudySession, Task } from '../shared/types.ts';
import { EmptyState, ModalDialog, StatusLabel } from './ui.tsx';

export function StudyPlannerView({
  semester,
  courses,
  tasks,
  sessions,
  unscheduledTasks,
  onGenerateSchedule,
  onUpdateSession,
  onGoToAssignments,
}: {
  semester: Semester;
  courses: Course[];
  tasks: Task[];
  sessions: StudySession[];
  unscheduledTasks: Array<{ taskId: string; title: string; unscheduledMinutes: number; reason: string }>;
  onGenerateSchedule: (dailyStudyMinutes: number) => Promise<void>;
  onUpdateSession: (
    sessionId: string,
    patch: Partial<Pick<StudySession, 'start_at' | 'end_at' | 'status' | 'pinned'>>
  ) => Promise<void>;
  onGoToAssignments: () => void;
}) {
  const [dailyMinutes, setDailyMinutes] = useState(semester.daily_study_minutes);
  const [generating, setGenerating] = useState(false);
  const [editingSession, setEditingSession] = useState<StudySession | null>(null);
  const [editStart, setEditStart] = useState('');
  const [editDuration, setEditDuration] = useState(50);

  const courseMap = new Map(courses.map((c) => [c.id, c]));
  const taskMap = new Map(tasks.map((t) => [t.id, t]));

  const prioritized = useMemo(() => {
    return tasks
      .filter((t) => t.status !== 'completed' && t.remaining_minutes > 0)
      .map((t) => {
        const mastery = t.course_id ? (courseMap.get(t.course_id)?.mastery ?? 70) : 70;
        return computeTaskPriority(t, mastery, semester.current_date_iso);
      })
      .sort((a, b) => b.priority - a.priority);
  }, [tasks, courses, semester.current_date_iso]);

  const handleGenerate = async () => {
    setGenerating(true);
    try {
      await onGenerateSchedule(dailyMinutes);
    } finally {
      setGenerating(false);
    }
  };

  const openReschedule = (ses: StudySession) => {
    setEditingSession(ses);
    const dt = new Date(ses.start_at);
    const localIso = new Date(dt.getTime() - dt.getTimezoneOffset() * 60000)
      .toISOString()
      .slice(0, 16);
    setEditStart(localIso);
    setEditDuration(
      Math.max(
        15,
        Math.round((new Date(ses.end_at).getTime() - new Date(ses.start_at).getTime()) / 60000)
      )
    );
  };

  const handleSaveReschedule = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingSession || !editStart) return;
    const startMs = new Date(editStart).getTime();
    const endMs = startMs + editDuration * 60000;
    await onUpdateSession(editingSession.id, {
      start_at: new Date(startMs).toISOString(),
      end_at: new Date(endMs).toISOString(),
      pinned: true,
    });
    setEditingSession(null);
  };

  const totalCompletedMins = sessions
    .filter((s) => s.status === 'completed')
    .reduce(
      (sum, s) =>
        sum +
        Math.max(
          0,
          Math.round((new Date(s.end_at).getTime() - new Date(s.start_at).getTime()) / 60000)
        ),
      0
    );

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-[#172033] dark:text-slate-100">
            Adaptive Study Planner
          </h1>
          <p className="text-sm text-[#64748B] dark:text-slate-400">
            Priority = 40% urgency + 30% weakness + 20% importance + 10% workload · Completed & pinned blocks are preserved
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <label className="flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs dark:border-slate-800 dark:bg-slate-900">
            <span className="font-medium text-[#64748B] dark:text-slate-400">Daily Budget:</span>
            <input
              type="number"
              min={30}
              max={720}
              step={15}
              value={dailyMinutes}
              onChange={(e) => setDailyMinutes(Number(e.target.value))}
              className="w-16 bg-transparent text-right font-mono-nums font-semibold text-[#172033] outline-none dark:text-slate-100"
            />
            <span className="text-[#64748B]">min</span>
          </label>
          <button
            type="button"
            disabled={generating}
            onClick={handleGenerate}
            className="inline-flex items-center gap-2 rounded-xl bg-[#6155F5] px-4 py-2 text-sm font-medium text-white hover:bg-[#5044E5] disabled:opacity-50 whitespace-nowrap shrink-0"
          >
            <RefreshCw className={`h-4 w-4 ${generating ? 'animate-spin' : ''}`} />
            {generating ? 'Scheduling...' : 'Regenerate Schedule'}
          </button>
        </div>
      </div>

      {/* Unscheduled Overflow Warning */}
      {unscheduledTasks.length > 0 && (
        <div
          role="status"
          className="rounded-xl border border-amber-200 bg-amber-50/70 p-4 text-sm text-[#B45309] dark:border-amber-900/50 dark:bg-amber-950/30 dark:text-amber-300"
        >
          <div className="flex items-center gap-2 font-semibold">
            <AlertTriangle className="h-4 w-4 shrink-0" />
            Insufficient study capacity for all remaining work
          </div>
          <ul className="mt-2 space-y-1 text-xs">
            {unscheduledTasks.map((u) => (
              <li key={u.taskId} className="font-mono-nums">
                • {u.title}: {u.unscheduledMinutes}m unscheduled ({u.reason})
              </li>
            ))}
          </ul>
        </div>
      )}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Scheduled Sessions */}
        <section className="rounded-2xl border border-slate-200 bg-white p-5 lg:col-span-7 dark:border-slate-800 dark:bg-slate-900">
          <div className="flex items-center justify-between border-b border-slate-100 pb-3 dark:border-slate-800">
            <div>
              <h2 className="text-base font-semibold text-[#172033] dark:text-slate-100">
                Scheduled 25–50m Study Blocks
              </h2>
              <p className="font-mono-nums text-xs text-[#64748B] dark:text-slate-400">
                {sessions.length} blocks · {totalCompletedMins}m completed
              </p>
            </div>
          </div>

          {sessions.length === 0 ? (
            <div className="py-6">
              <EmptyState
                title="No scheduled study sessions"
                description="Add tasks in Assignments or click Regenerate Schedule to allocate study blocks within your daily budget."
                actionLabel={tasks.length === 0 ? 'Add Tasks' : 'Generate Schedule'}
                onAction={tasks.length === 0 ? onGoToAssignments : handleGenerate}
              />
            </div>
          ) : (
            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {sessions.map((ses) => {
                const task = taskMap.get(ses.task_id);
                const course = task?.course_id ? courseMap.get(task.course_id) : null;
                const mins = Math.round(
                  (new Date(ses.end_at).getTime() - new Date(ses.start_at).getTime()) / 60000
                );
                const isCompleted = ses.status === 'completed';
                return (
                  <div
                    key={ses.id}
                    className="flex flex-wrap items-center justify-between gap-3 py-3.5 first:pt-3 last:pb-0"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span
                          className={`text-sm font-semibold ${
                            isCompleted
                              ? 'text-slate-400 line-through'
                              : 'text-[#172033] dark:text-slate-100'
                          }`}
                        >
                          {course ? `${course.code} · ` : ''}
                          {task?.title ?? 'Study Task'}
                        </span>
                        {ses.late_warning && <StatusLabel tone="warning" label="Late warning" />}
                        {ses.pinned && <StatusLabel tone="neutral" label="Pinned" />}
                      </div>
                      <div className="mt-1 flex flex-wrap items-center gap-2 font-mono-nums text-xs text-[#64748B] dark:text-slate-400">
                        <Clock className="h-3.5 w-3.5" />
                        <span>
                          {new Date(ses.start_at).toLocaleString([], {
                            weekday: 'short',
                            month: 'short',
                            day: 'numeric',
                            hour: '2-digit',
                            minute: '2-digit',
                          })}
                        </span>
                        <span>·</span>
                        <span>{mins}m</span>
                        <span>·</span>
                        <span>Remaining task work: {task?.remaining_minutes ?? 0}m</span>
                      </div>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => onUpdateSession(ses.id, { pinned: !ses.pinned })}
                        aria-label={ses.pinned ? 'Unpin session' : 'Pin session'}
                        className={`rounded-lg border p-1.5 text-xs ${
                          ses.pinned
                            ? 'border-[#6155F5] bg-[#6155F5]/10 text-[#6155F5]'
                            : 'border-slate-200 text-slate-500 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-400'
                        }`}
                      >
                        <Pin className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => openReschedule(ses)}
                        className="rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-medium text-[#172033] hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 whitespace-nowrap shrink-0"
                      >
                        Edit Time
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          onUpdateSession(ses.id, {
                            status: isCompleted ? 'scheduled' : 'completed',
                          })
                        }
                        className={`inline-flex items-center gap-1 rounded-lg border px-3 py-1.5 text-xs font-medium whitespace-nowrap shrink-0 ${
                          isCompleted
                            ? 'border-emerald-200 bg-emerald-50 text-[#13835B] dark:border-emerald-900 dark:bg-emerald-950/40 dark:text-emerald-400'
                            : 'border-slate-200 text-[#172033] hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200'
                        }`}
                      >
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        {isCompleted ? 'Completed' : 'Mark Complete'}
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>

        {/* Priority Factors Breakdown */}
        <section className="rounded-2xl border border-slate-200 bg-white p-5 lg:col-span-5 dark:border-slate-800 dark:bg-slate-900">
          <h2 className="text-base font-semibold text-[#172033] dark:text-slate-100">
            Task Priority Ranking
          </h2>
          <p className="mt-0.5 text-xs text-[#64748B] dark:text-slate-400">
            Deterministic factor explanation for open tasks
          </p>

          {prioritized.length === 0 ? (
            <p className="py-8 text-center text-sm text-[#64748B] dark:text-slate-400">
              All tasks completed.
            </p>
          ) : (
            <div className="mt-4 divide-y divide-slate-100 dark:divide-slate-800">
              {prioritized.map((item, idx) => (
                <div key={item.task.id} className="py-3 first:pt-0 last:pb-0">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sm font-medium text-[#172033] dark:text-slate-100">
                      {idx + 1}. {item.task.title}
                    </span>
                    <span className="font-mono-nums text-xs font-semibold text-[#6155F5] dark:text-indigo-400">
                      Score {item.priority.toFixed(1)}
                    </span>
                  </div>
                  <p className="mt-1 text-xs text-[#64748B] dark:text-slate-400">
                    Why: {item.explanation}
                  </p>
                  <div className="mt-1.5 font-mono-nums text-[11px] text-[#64748B] dark:text-slate-400">
                    Urgency {item.urgency} · Weakness {item.weakness} · Importance {item.importance} ·
                    Workload {item.workload}
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>

      {/* Reschedule Modal */}
      <ModalDialog
        open={editingSession !== null}
        title="Reschedule Study Block"
        onClose={() => setEditingSession(null)}
        maxWidth="max-w-md"
      >
        <form onSubmit={handleSaveReschedule} className="space-y-4">
          <label className="block text-xs font-medium">
            Start Time
            <input
              type="datetime-local"
              required
              value={editStart}
              onChange={(e) => setEditStart(e.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 font-mono-nums text-sm dark:border-slate-700 dark:bg-slate-800"
            />
          </label>
          <label className="block text-xs font-medium">
            Duration (minutes)
            <input
              type="number"
              required
              min={15}
              max={120}
              step={5}
              value={editDuration}
              onChange={(e) => setEditDuration(Number(e.target.value))}
              className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 font-mono-nums text-sm dark:border-slate-700 dark:bg-slate-800"
            />
          </label>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setEditingSession(null)}
              className="rounded-lg border border-slate-200 px-4 py-2 text-sm font-medium dark:border-slate-700"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="rounded-lg bg-[#6155F5] px-4 py-2 text-sm font-medium text-white"
            >
              Save & Pin Block
            </button>
          </div>
        </form>
      </ModalDialog>
    </div>
  );
}
