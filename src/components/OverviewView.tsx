import React, { useMemo } from 'react';
import {
  ArrowRight,
  CalendarClock,
  CheckCircle2,
  Sliders,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { evaluateSemesterInsights } from '../shared/engine.ts';
import type { SemesterSnapshot } from '../shared/types.ts';
import type { NavTab } from './CommandPalette.tsx';
import { EmptyState, StatusLabel } from './ui.tsx';

export function OverviewView({
  snapshot,
  insights,
  userName,
  onNavigate,
  onOpenTwin,
  onToggleSessionComplete,
}: {
  snapshot: SemesterSnapshot;
  insights: ReturnType<typeof evaluateSemesterInsights>;
  userName: string;
  onNavigate: (tab: NavTab, courseId?: string) => void;
  onOpenTwin: () => void;
  onToggleSessionComplete: (sessionId: string, nextCompleted: boolean) => Promise<void>;
}) {
  const { semester, courses, sessions, tasks } = snapshot;
  const taskMap = new Map(tasks.map((t) => [t.id, t]));
  const courseMap = new Map(courses.map((c) => [c.id, c]));

  const nextClass = useMemo(() => {
    const refMs = new Date(semester.current_date_iso).getTime();
    const upcoming = courses
      .filter((c) => c.next_class_at && new Date(c.next_class_at).getTime() >= refMs)
      .sort(
        (a, b) =>
          new Date(a.next_class_at!).getTime() - new Date(b.next_class_at!).getTime()
      );
    return upcoming[0] ?? null;
  }, [courses, semester.current_date_iso]);

  const topAction = insights.actionFeed[0] ?? null;
  const atRiskCount = insights.courseHealth.filter((h) => h.healthState === 'at_risk').length;

  const chartData = insights.courseHealth.map((h) => ({
    code: h.course.code,
    name: h.course.name,
    attendance: h.attendance.currentPercentage ?? 0,
    threshold: Math.round(h.course.threshold * 100),
    status: h.attendance.status,
  }));

  const upcomingSessions = sessions.slice(0, 6);

  if (courses.length === 0) {
    return (
      <div className="space-y-6">
        <div className="rounded-2xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900">
          <h1 className="text-2xl font-bold tracking-tight text-[#172033] text-balance dark:text-slate-100">
            Welcome to {semester.name}, {userName.split(' ')[0]}
          </h1>
          <p className="mt-1.5 text-sm text-[#64748B] dark:text-slate-400">
            This semester has no courses yet. Add courses manually or import a CSV roster to unlock
            attendance intelligence, Grade Lab, and adaptive study planning.
          </p>
        </div>
        <EmptyState
          title="Set up your courses to begin"
          description="Create courses with credits and attendance thresholds, or upload a CSV in Settings."
          actionLabel="Go to Semester Setup"
          onAction={() => onNavigate('settings')}
        />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Hero Decision Card */}
      <section className="rounded-2xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900">
        <div className="flex flex-col justify-between gap-5 lg:flex-row lg:items-center">
          <div className="max-w-2xl space-y-2">
            <div className="flex flex-wrap items-center gap-2 text-xs text-[#64748B] dark:text-slate-400">
              <span>{semester.name}</span>
              {nextClass && nextClass.next_class_at && (
                <>
                  <span aria-hidden="true">·</span>
                  <span>
                    Next class: {nextClass.code} ({new Date(nextClass.next_class_at).toLocaleString([], {
                      weekday: 'short',
                      hour: '2-digit',
                      minute: '2-digit',
                    })})
                  </span>
                </>
              )}
            </div>
            <h1 className="text-2xl font-bold tracking-tight text-[#172033] text-balance sm:text-3xl dark:text-slate-100">
              {topAction
                ? `Priority focus: ${topAction.title}`
                : `All ${courses.length} courses are currently on track`}
            </h1>
            <p className="text-sm text-[#64748B] dark:text-slate-300">
              {topAction
                ? `${topAction.subtitle}. ${atRiskCount} course${atRiskCount === 1 ? '' : 's'} flagged at risk based on current attendance, deadlines, or target scores.`
                : 'No overdue tasks or threshold breaches detected. Use the Digital Twin to test upcoming skips or target grades.'}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3 shrink-0">
            {topAction && (
              <button
                type="button"
                onClick={() => onNavigate(topAction.targetTab, topAction.targetCourseId)}
                className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-medium text-[#172033] hover:bg-slate-50 focus-visible:outline-2 focus-visible:outline-[#6155F5] dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:hover:bg-slate-700 whitespace-nowrap shrink-0"
              >
                Resolve Top Risk
                <ArrowRight className="h-4 w-4" />
              </button>
            )}
            <button
              type="button"
              onClick={onOpenTwin}
              className="inline-flex items-center gap-2 rounded-xl bg-[#6155F5] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#5044E5] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#6155F5] whitespace-nowrap shrink-0"
            >
              <Sliders className="h-4 w-4" />
              Open Digital Twin
            </button>
          </div>
        </div>
      </section>

      {/* Four Compact KPI Cards */}
      <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <button
          type="button"
          onClick={() => onNavigate('attendance')}
          className="rounded-2xl border border-slate-200 bg-white p-5 text-left transition-colors hover:border-[#6155F5]/50 dark:border-slate-800 dark:bg-slate-900"
        >
          <div className="text-xs font-medium text-[#64748B] dark:text-slate-400">
            Overall Attendance (weighted by classes)
          </div>
          <div className="mt-2 font-mono-nums text-2xl font-bold text-[#172033] dark:text-slate-100">
            {insights.overallAttendancePct !== null ? `${insights.overallAttendancePct}%` : 'Not started'}
          </div>
          <div className="mt-1 font-mono-nums text-xs text-[#64748B] dark:text-slate-400">
            {insights.totalAttended}/{insights.totalHeld} classes attended
          </div>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('grades')}
          className="rounded-2xl border border-slate-200 bg-white p-5 text-left transition-colors hover:border-[#6155F5]/50 dark:border-slate-800 dark:bg-slate-900"
        >
          <div className="text-xs font-medium text-[#64748B] dark:text-slate-400">
            Projected SGPA (10-pt scale)
          </div>
          <div className="mt-2 font-mono-nums text-2xl font-bold text-[#172033] dark:text-slate-100">
            {insights.gpa.sgpa !== null ? insights.gpa.sgpa.toFixed(2) : 'Not enough data'}
          </div>
          <div className="mt-1 font-mono-nums text-xs text-[#64748B] dark:text-slate-400">
            {insights.gpa.cgpa !== null
              ? `Cumulative CGPA ${insights.gpa.cgpa.toFixed(2)} · ${insights.gpa.includedCredits} cr`
              : 'Enter assessment predictions in Grade Lab'}
          </div>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('assignments')}
          className="rounded-2xl border border-slate-200 bg-white p-5 text-left transition-colors hover:border-[#6155F5]/50 dark:border-slate-800 dark:bg-slate-900"
        >
          <div className="text-xs font-medium text-[#64748B] dark:text-slate-400">
            Upcoming Deadlines (7 days)
          </div>
          <div className="mt-2 font-mono-nums text-2xl font-bold text-[#172033] dark:text-slate-100">
            {insights.upcomingDeadlinesCount}
          </div>
          <div className="mt-1 text-xs text-[#64748B] dark:text-slate-400">
            {tasks.filter((t) => t.status !== 'completed').length} open tasks total
          </div>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('planner')}
          className="rounded-2xl border border-slate-200 bg-white p-5 text-left transition-colors hover:border-[#6155F5]/50 dark:border-slate-800 dark:bg-slate-900"
        >
          <div className="text-xs font-medium text-[#64748B] dark:text-slate-400">
            Completed Study Time
          </div>
          <div className="mt-2 font-mono-nums text-2xl font-bold text-[#172033] dark:text-slate-100">
            {insights.completedStudyMinutes}m
          </div>
          <div className="mt-1 font-mono-nums text-xs text-[#64748B] dark:text-slate-400">
            Budget {semester.daily_study_minutes}m / day
          </div>
        </button>
      </section>

      {/* Bento Row: Priority Action Feed + Study Schedule */}
      <section className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="rounded-2xl border border-slate-200 bg-white p-5 lg:col-span-7 dark:border-slate-800 dark:bg-slate-900">
          <div className="flex items-center justify-between gap-4 border-b border-slate-100 pb-3 dark:border-slate-800">
            <div>
              <h2 className="text-base font-semibold text-[#172033] dark:text-slate-100">
                Priority Action Feed
              </h2>
              <p className="text-xs text-[#64748B] dark:text-slate-400">
                Sorted by overdue work, attendance recovery, imminent exams, and task urgency
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('assignments')}
              className="text-xs font-medium text-[#6155F5] hover:underline whitespace-nowrap shrink-0"
            >
              View all tasks
            </button>
          </div>

          {insights.actionFeed.length === 0 ? (
            <p className="py-8 text-center text-sm text-[#64748B] dark:text-slate-400">
              No urgent actions pending.
            </p>
          ) : (
            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {insights.actionFeed.slice(0, 6).map((item) => (
                <div
                  key={item.id}
                  className="flex flex-wrap items-center justify-between gap-3 py-3 first:pt-3 last:pb-0"
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-sm font-medium text-[#172033] dark:text-slate-100">
                        {item.title}
                      </span>
                      <StatusLabel
                        tone={item.severity === 'danger' ? 'danger' : item.severity === 'warning' ? 'warning' : 'neutral'}
                        label={item.urgencyLabel}
                      />
                    </div>
                    <p className="mt-0.5 text-xs text-[#64748B] dark:text-slate-400">
                      {item.subtitle}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => onNavigate(item.targetTab, item.targetCourseId)}
                    className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-[#172033] hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800 whitespace-nowrap shrink-0"
                  >
                    Open
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5 lg:col-span-5 dark:border-slate-800 dark:bg-slate-900">
          <div className="flex items-center justify-between gap-4 border-b border-slate-100 pb-3 dark:border-slate-800">
            <div>
              <h2 className="text-base font-semibold text-[#172033] dark:text-slate-100">
                Upcoming Study Blocks
              </h2>
              <p className="text-xs text-[#64748B] dark:text-slate-400">
                25–50m adaptive sessions fitted to daily capacity
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('planner')}
              className="text-xs font-medium text-[#6155F5] hover:underline whitespace-nowrap shrink-0"
            >
              Open Planner
            </button>
          </div>

          {upcomingSessions.length === 0 ? (
            <div className="py-8 text-center">
              <CalendarClock className="mx-auto h-6 w-6 text-slate-400" />
              <p className="mt-2 text-sm text-[#64748B] dark:text-slate-400">
                No study blocks scheduled yet.
              </p>
              <button
                type="button"
                onClick={() => onNavigate('planner')}
                className="mt-3 rounded-lg bg-[#6155F5] px-3 py-1.5 text-xs font-medium text-white"
              >
                Generate Schedule
              </button>
            </div>
          ) : (
            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {upcomingSessions.map((ses) => {
                const task = taskMap.get(ses.task_id);
                const course = task?.course_id ? courseMap.get(task.course_id) : null;
                const mins = Math.round(
                  (new Date(ses.end_at).getTime() - new Date(ses.start_at).getTime()) / 60000
                );
                const isDone = ses.status === 'completed';
                return (
                  <div
                    key={ses.id}
                    className="flex items-center justify-between gap-3 py-3 first:pt-3 last:pb-0"
                  >
                    <div className="min-w-0 flex-1">
                      <div
                        className={`truncate text-sm font-medium ${
                          isDone
                            ? 'text-slate-400 line-through'
                            : 'text-[#172033] dark:text-slate-100'
                        }`}
                      >
                        {course ? `${course.code} · ` : ''}
                        {task?.title ?? 'Study Session'}
                      </div>
                      <div className="mt-0.5 font-mono-nums text-xs text-[#64748B] dark:text-slate-400">
                        {new Date(ses.start_at).toLocaleString([], {
                          weekday: 'short',
                          hour: '2-digit',
                          minute: '2-digit',
                        })}{' '}
                        · {mins}m {ses.pinned ? '· Pinned' : ''}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => onToggleSessionComplete(ses.id, !isDone)}
                      aria-label={isDone ? 'Mark session incomplete' : 'Mark session complete'}
                      className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-xs font-medium whitespace-nowrap shrink-0 ${
                        isDone
                          ? 'border-emerald-200 bg-emerald-50 text-[#13835B] dark:border-emerald-900 dark:bg-emerald-950/40 dark:text-emerald-400'
                          : 'border-slate-200 text-[#172033] hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800'
                      }`}
                    >
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      {isDone ? 'Done' : 'Complete'}
                    </button>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </section>

      {/* Attendance Chart + Course Health Cards */}
      <section className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="rounded-2xl border border-slate-200 bg-white p-5 lg:col-span-5 dark:border-slate-800 dark:bg-slate-900">
          <div className="mb-3 flex items-center justify-between">
            <div>
              <h2 className="text-base font-semibold text-[#172033] dark:text-slate-100">
                Attendance vs. Policy Threshold
              </h2>
              <p className="text-xs text-[#64748B] dark:text-slate-400">
                Live percentage derived from held and attended counts
              </p>
            </div>
          </div>
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={chartData} margin={{ top: 10, right: 12, left: -16, bottom: 4 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                <XAxis dataKey="code" tick={{ fontSize: 12, fill: '#64748B' }} />
                <YAxis domain={[0, 100]} tick={{ fontSize: 12, fill: '#64748B' }} unit="%" />
                <Tooltip
                  formatter={(value: unknown, _name: unknown, item: { payload?: { threshold?: number } }) => [
                    `${value}% (Target ${item?.payload?.threshold ?? 75}%)`,
                    'Attendance',
                  ]}
                  contentStyle={{
                    borderRadius: '10px',
                    border: '1px solid #E2E8F0',
                    fontSize: '12px',
                  }}
                />
                <ReferenceLine y={75} stroke="#B45309" strokeDasharray="4 4" />
                <Bar dataKey="attendance" radius={[6, 6, 0, 0]}>
                  {chartData.map((entry, idx) => (
                    <Cell
                      key={idx}
                      fill={
                        entry.status === 'at_risk'
                          ? '#B91C1C'
                          : entry.status === 'borderline'
                            ? '#B45309'
                            : '#6155F5'
                      }
                    />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
          <p className="sr-only">
            Course attendance chart:{' '}
            {chartData.map((d) => `${d.code} ${d.attendance}% (target ${d.threshold}%)`).join(', ')}.
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5 lg:col-span-7 dark:border-slate-800 dark:bg-slate-900">
          <div className="mb-3 flex items-center justify-between">
            <div>
              <h2 className="text-base font-semibold text-[#172033] dark:text-slate-100">
                Course Health Matrix
              </h2>
              <p className="text-xs text-[#64748B] dark:text-slate-400">
                Explicit rule-based status per subject
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('grades')}
              className="text-xs font-medium text-[#6155F5] hover:underline whitespace-nowrap shrink-0"
            >
              Open Grade Lab
            </button>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            {insights.courseHealth.map((h) => {
              const tone =
                h.healthState === 'on_track'
                  ? 'safe'
                  : h.healthState === 'watch'
                    ? 'warning'
                    : 'danger';
              const label =
                h.healthState === 'on_track'
                  ? 'On track'
                  : h.healthState === 'watch'
                    ? 'Watch'
                    : 'At risk';
              return (
                <button
                  key={h.course.id}
                  type="button"
                  onClick={() => onNavigate('attendance', h.course.id)}
                  className="flex flex-col justify-between rounded-xl border border-slate-200 p-4 text-left transition-colors hover:border-[#6155F5]/60 dark:border-slate-800 dark:hover:border-indigo-500/60"
                >
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono-nums text-xs font-semibold text-[#6155F5] dark:text-indigo-400">
                        {h.course.code} · {h.course.credits} cr
                        {h.course.is_pass_fail ? ' · P/F' : ''}
                      </span>
                      <StatusLabel tone={tone} label={label} />
                    </div>
                    <div className="mt-1 truncate text-sm font-semibold text-[#172033] dark:text-slate-100">
                      {h.course.name}
                    </div>
                  </div>

                  <div className="mt-3 space-y-1 border-t border-slate-100 pt-2.5 text-xs dark:border-slate-800">
                    <div className="flex items-center justify-between font-mono-nums">
                      <span className="text-[#64748B] dark:text-slate-400">Attendance</span>
                      <span className="font-medium text-[#172033] dark:text-slate-200">
                        {h.attendance.notStarted
                          ? 'Not started'
                          : `${h.attendance.attended}/${h.attendance.held} (${h.attendance.currentPercentage}%)`}
                      </span>
                    </div>
                    <div className="flex items-center justify-between font-mono-nums">
                      <span className="text-[#64748B] dark:text-slate-400">Projected Score</span>
                      <span className="font-medium text-[#172033] dark:text-slate-200">
                        {h.grade.projectedFinalPercentage !== null
                          ? `${h.grade.projectedFinalPercentage}% (${h.grade.projectedLetter})`
                          : `${h.grade.earnedWeightedPercentage}% earned`}
                      </span>
                    </div>
                    {h.riskReasons.length > 0 && (
                      <p className="pt-1 text-[#B91C1C] dark:text-red-400">{h.riskReasons[0]}</p>
                    )}
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      </section>
    </div>
  );
}
