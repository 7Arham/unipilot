import React, { useEffect, useState } from 'react';
import { Check, Minus, Plus, RotateCcw, Sliders } from 'lucide-react';
import { computeAttendanceMetrics, simulateAttendance } from '../shared/engine.ts';
import type { AttendanceEvent, Course } from '../shared/types.ts';
import { EmptyState, StatusLabel } from './ui.tsx';

export function AttendanceView({
  courses,
  attendanceEvents,
  selectedCourseId,
  onSelectCourse,
  onRecordAttendance,
  onUpdateCourseThreshold,
  onGoToSetup,
}: {
  courses: Course[];
  attendanceEvents: AttendanceEvent[];
  selectedCourseId: string | null;
  onSelectCourse: (id: string) => void;
  onRecordAttendance: (
    courseId: string,
    payload: { type: 'attend' | 'miss' | 'undo' | 'set'; held?: number; attended?: number; note?: string }
  ) => Promise<void>;
  onUpdateCourseThreshold: (courseId: string, threshold: number) => Promise<void>;
  onGoToSetup: () => void;
}) {
  const activeCourse =
    courses.find((c) => c.id === selectedCourseId) ?? courses[0] ?? null;

  const [simAttend, setSimAttend] = useState(0);
  const [simMiss, setSimMiss] = useState(0);
  const [editMode, setEditMode] = useState(false);
  const [editHeld, setEditHeld] = useState(0);
  const [editAttended, setEditAttended] = useState(0);
  const [editThresholdPct, setEditThresholdPct] = useState(75);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (activeCourse) {
      setSimAttend(0);
      setSimMiss(0);
      setEditMode(false);
      setEditHeld(activeCourse.held);
      setEditAttended(activeCourse.attended);
      setEditThresholdPct(Math.round(activeCourse.threshold * 100));
    }
  }, [activeCourse?.id, activeCourse?.held, activeCourse?.attended, activeCourse?.threshold]);

  if (!activeCourse) {
    return (
      <EmptyState
        title="No courses to track attendance"
        description="Add courses with held and attended counts in Semester Setup to calculate attendance buffers and recovery plans."
        actionLabel="Add Courses"
        onAction={onGoToSetup}
      />
    );
  }

  const realMetrics = computeAttendanceMetrics(
    activeCourse.held,
    activeCourse.attended,
    activeCourse.threshold,
    activeCourse.remaining_classes
  );

  const simMetrics = simulateAttendance(
    activeCourse.held,
    activeCourse.attended,
    activeCourse.threshold,
    simAttend,
    simMiss,
    activeCourse.remaining_classes
  );

  const courseEvents = attendanceEvents.filter((e) => e.course_id === activeCourse.id);

  const handleAction = async (
    payload: { type: 'attend' | 'miss' | 'undo' | 'set'; held?: number; attended?: number; note?: string }
  ) => {
    setBusy(true);
    try {
      await onRecordAttendance(activeCourse.id, payload);
    } finally {
      setBusy(false);
    }
  };

  const handleSaveCounts = async (e: React.FormEvent) => {
    e.preventDefault();
    if (editAttended > editHeld || editHeld < 0 || editAttended < 0) return;
    setBusy(true);
    try {
      await onRecordAttendance(activeCourse.id, {
        type: 'set',
        held: editHeld,
        attended: editAttended,
      });
      if (Math.abs(editThresholdPct / 100 - activeCourse.threshold) > 0.001) {
        await onUpdateCourseThreshold(activeCourse.id, editThresholdPct / 100);
      }
      setEditMode(false);
    } finally {
      setBusy(false);
    }
  };

  const statusTone = (status: typeof realMetrics.status) =>
    status === 'safe'
      ? 'safe'
      : status === 'borderline'
        ? 'warning'
        : status === 'at_risk'
          ? 'danger'
          : 'neutral';

  const statusText = (m: typeof realMetrics) =>
    m.notStarted
      ? 'Not started'
      : m.status === 'safe'
        ? `Safe (${m.safeAbsences} skips left)`
        : m.status === 'borderline'
          ? `Borderline (${m.safeAbsences} skips left)`
          : m.recoveryPossible
            ? `Below threshold (need ${m.recoveryNeeded})`
            : '100% policy unreachable';

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-[#172033] dark:text-slate-100">
            Attendance Intelligence
          </h1>
          <p className="text-sm text-[#64748B] dark:text-slate-400">
            Track exact thresholds, safe consecutive skips, recovery plans, and hypothetical absences
          </p>
        </div>
      </div>

      {/* Course Selector Grid */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {courses.map((c) => {
          const m = computeAttendanceMetrics(c.held, c.attended, c.threshold, c.remaining_classes);
          const isSelected = c.id === activeCourse.id;
          return (
            <button
              key={c.id}
              type="button"
              onClick={() => onSelectCourse(c.id)}
              className={`rounded-2xl border p-4 text-left transition-colors ${
                isSelected
                  ? 'border-[#6155F5] bg-white ring-1 ring-[#6155F5] dark:border-indigo-500 dark:bg-slate-900'
                  : 'border-slate-200 bg-white hover:border-slate-300 dark:border-slate-800 dark:bg-slate-900 dark:hover:border-slate-700'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="font-mono-nums text-xs font-semibold text-[#6155F5] dark:text-indigo-400">
                  {c.code} · Target {Math.round(c.threshold * 100)}%
                </span>
                <StatusLabel
                  tone={statusTone(m.status)}
                  label={m.notStarted ? 'Not started' : `${m.currentPercentage}%`}
                />
              </div>
              <div className="mt-1 truncate text-sm font-semibold text-[#172033] dark:text-slate-100">
                {c.name}
              </div>
              {/* Progress Bar with Threshold Marker */}
              <div className="relative mt-3 h-2 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
                <div
                  className={`h-full transition-all ${
                    m.status === 'at_risk'
                      ? 'bg-[#B91C1C]'
                      : m.status === 'borderline'
                        ? 'bg-[#B45309]'
                        : 'bg-[#13835B]'
                  }`}
                  style={{ width: `${m.currentPercentage ?? 0}%` }}
                />
                <div
                  className="absolute top-0 bottom-0 w-0.5 bg-[#172033] dark:bg-white"
                  style={{ left: `${Math.round(c.threshold * 100)}%` }}
                  title={`Threshold ${Math.round(c.threshold * 100)}%`}
                />
              </div>
              <div className="mt-2 flex items-center justify-between font-mono-nums text-xs text-[#64748B] dark:text-slate-400">
                <span>
                  {c.attended}/{c.held} attended
                </span>
                <span>
                  {m.status === 'at_risk'
                    ? m.recoveryPossible
                      ? `Recover: +${m.recoveryNeeded}`
                      : 'Impossible'
                    : `${m.safeAbsences} safe skips`}
                </span>
              </div>
            </button>
          );
        })}
      </div>

      {/* Active Course Inspector + What-If Simulator */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Real Record Controls */}
        <section className="rounded-2xl border border-slate-200 bg-white p-6 lg:col-span-6 dark:border-slate-800 dark:bg-slate-900">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <div className="font-mono-nums text-xs text-[#64748B] dark:text-slate-400">
                {activeCourse.code} · {activeCourse.instructor} · {activeCourse.remaining_classes} scheduled classes left
              </div>
              <h2 className="mt-1 text-xl font-bold text-[#172033] dark:text-slate-100">
                {activeCourse.name}
              </h2>
            </div>
            <StatusLabel tone={statusTone(realMetrics.status)} label={statusText(realMetrics)} />
          </div>

          <div className="mt-5 grid grid-cols-3 gap-3 border-y border-slate-100 py-4 dark:border-slate-800">
            <div>
              <div className="text-xs text-[#64748B] dark:text-slate-400">Current Rate</div>
              <div className="mt-1 font-mono-nums text-2xl font-bold text-[#172033] dark:text-slate-100">
                {realMetrics.notStarted ? 'N/A' : `${realMetrics.currentPercentage}%`}
              </div>
            </div>
            <div>
              <div className="text-xs text-[#64748B] dark:text-slate-400">Safe Skips</div>
              <div className="mt-1 font-mono-nums text-2xl font-bold text-[#13835B] dark:text-emerald-400">
                {realMetrics.safeAbsences}
              </div>
            </div>
            <div>
              <div className="text-xs text-[#64748B] dark:text-slate-400">Recovery Needed</div>
              <div className="mt-1 font-mono-nums text-2xl font-bold text-[#172033] dark:text-slate-100">
                {realMetrics.recoveryPossible ? realMetrics.recoveryNeeded : 'Impossible'}
              </div>
            </div>
          </div>

          <p className="mt-4 text-sm text-[#172033] dark:text-slate-200">
            {realMetrics.recommendation}
          </p>

          <div className="mt-5 flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              disabled={busy}
              onClick={() => handleAction({ type: 'attend' })}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#13835B] px-4 py-2 text-sm font-medium text-white hover:bg-emerald-800 disabled:opacity-50 whitespace-nowrap shrink-0"
            >
              <Plus className="h-4 w-4" />
              Log Attended
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() => handleAction({ type: 'miss' })}
              className="inline-flex items-center gap-1.5 rounded-xl border border-red-200 bg-white px-4 py-2 text-sm font-medium text-[#B91C1C] hover:bg-red-50 disabled:opacity-50 dark:border-red-900 dark:bg-slate-800 dark:text-red-400 whitespace-nowrap shrink-0"
            >
              <Minus className="h-4 w-4" />
              Log Missed
            </button>
            <button
              type="button"
              disabled={busy || courseEvents.length === 0}
              onClick={() => handleAction({ type: 'undo' })}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-sm font-medium text-[#172033] hover:bg-slate-50 disabled:opacity-40 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 whitespace-nowrap shrink-0"
            >
              <RotateCcw className="h-4 w-4" />
              Undo Last
            </button>
            <button
              type="button"
              onClick={() => setEditMode((v) => !v)}
              className="rounded-xl border border-slate-200 px-3.5 py-2 text-sm font-medium text-[#64748B] hover:text-[#172033] dark:border-slate-700 dark:text-slate-300 whitespace-nowrap shrink-0"
            >
              {editMode ? 'Close Editor' : 'Edit Counts'}
            </button>
          </div>

          {editMode && (
            <form
              onSubmit={handleSaveCounts}
              className="mt-4 grid grid-cols-1 gap-3 rounded-xl border border-slate-200 bg-slate-50/70 p-4 sm:grid-cols-3 dark:border-slate-800 dark:bg-slate-800/50"
            >
              <label className="text-xs">
                <span className="font-medium text-[#64748B] dark:text-slate-300">Attended</span>
                <input
                  type="number"
                  min={0}
                  max={editHeld}
                  value={editAttended}
                  onChange={(e) => setEditAttended(Number(e.target.value))}
                  className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 font-mono-nums text-sm dark:border-slate-700 dark:bg-slate-900"
                />
              </label>
              <label className="text-xs">
                <span className="font-medium text-[#64748B] dark:text-slate-300">Held</span>
                <input
                  type="number"
                  min={0}
                  value={editHeld}
                  onChange={(e) => setEditHeld(Number(e.target.value))}
                  className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 font-mono-nums text-sm dark:border-slate-700 dark:bg-slate-900"
                />
              </label>
              <label className="text-xs">
                <span className="font-medium text-[#64748B] dark:text-slate-300">Threshold (%)</span>
                <input
                  type="number"
                  min={1}
                  max={100}
                  value={editThresholdPct}
                  onChange={(e) => setEditThresholdPct(Number(e.target.value))}
                  className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 font-mono-nums text-sm dark:border-slate-700 dark:bg-slate-900"
                />
              </label>
              {editAttended > editHeld && (
                <p className="sm:col-span-3 text-xs text-[#B91C1C]">
                  Attended count cannot exceed held classes.
                </p>
              )}
              <div className="sm:col-span-3 flex justify-end">
                <button
                  type="submit"
                  disabled={busy || editAttended > editHeld || editThresholdPct < 1 || editThresholdPct > 100}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-[#6155F5] px-4 py-1.5 text-xs font-medium text-white disabled:opacity-50"
                >
                  <Check className="h-3.5 w-3.5" />
                  Save Real Record
                </button>
              </div>
            </form>
          )}
        </section>

        {/* Course What-If Simulator */}
        <section className="rounded-2xl border border-slate-200 bg-white p-6 lg:col-span-6 dark:border-slate-800 dark:bg-slate-900">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <Sliders className="h-4 w-4 text-[#6155F5]" />
              <h3 className="text-base font-semibold text-[#172033] dark:text-slate-100">
                What-If Absence & Recovery Simulator
              </h3>
            </div>
            {(simAttend > 0 || simMiss > 0) && (
              <button
                type="button"
                onClick={() => {
                  setSimAttend(0);
                  setSimMiss(0);
                }}
                className="text-xs font-medium text-[#6155F5] hover:underline"
              >
                Reset simulation
              </button>
            )}
          </div>
          <p className="mt-1 text-xs text-[#64748B] dark:text-slate-400">
            Hypothetical preview only — does not change your saved attendance record ({activeCourse.attended}/{activeCourse.held}).
          </p>

          <div className="mt-5 space-y-4">
            <div>
              <div className="flex justify-between text-xs font-medium">
                <span className="text-[#172033] dark:text-slate-200">
                  Simulate future missed classes
                </span>
                <span className="font-mono-nums text-[#B91C1C]">+{simMiss} missed</span>
              </div>
              <input
                type="range"
                min={0}
                max={30}
                value={simMiss}
                onChange={(e) => setSimMiss(Number(e.target.value))}
                className="mt-1.5 w-full accent-[#B91C1C]"
              />
            </div>

            <div>
              <div className="flex justify-between text-xs font-medium">
                <span className="text-[#172033] dark:text-slate-200">
                  Simulate future attended classes
                </span>
                <span className="font-mono-nums text-[#13835B]">+{simAttend} attended</span>
              </div>
              <input
                type="range"
                min={0}
                max={30}
                value={simAttend}
                onChange={(e) => setSimAttend(Number(e.target.value))}
                className="mt-1.5 w-full accent-[#13835B]"
              />
            </div>
          </div>

          <div className="mt-5 rounded-xl border border-slate-200 bg-slate-50/70 p-4 dark:border-slate-800 dark:bg-slate-800/50">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="font-mono-nums text-sm font-semibold text-[#172033] dark:text-slate-100">
                Simulated: {simMetrics.attended}/{simMetrics.held} (
                {simMetrics.notStarted ? 'Not started' : `${simMetrics.currentPercentage}%`})
              </div>
              <StatusLabel tone={statusTone(simMetrics.status)} label={statusText(simMetrics)} />
            </div>
            <p className="mt-2 text-xs text-[#64748B] dark:text-slate-300">
              {simMetrics.recommendation}
            </p>
          </div>

          {/* Attendance Event Log */}
          <div className="mt-5 border-t border-slate-100 pt-4 dark:border-slate-800">
            <h4 className="text-xs font-semibold text-[#64748B] dark:text-slate-400">
              Recent Attendance Log
            </h4>
            {courseEvents.length === 0 ? (
              <p className="mt-2 text-xs text-[#64748B] dark:text-slate-400">
                No session updates logged yet for {activeCourse.code}.
              </p>
            ) : (
              <ul className="mt-2 space-y-1.5 text-xs text-[#64748B] dark:text-slate-300">
                {courseEvents.slice(0, 4).map((ev) => (
                  <li key={ev.id} className="flex items-center justify-between gap-2 font-mono-nums">
                    <span className="truncate">{ev.note}</span>
                    <span>
                      {ev.delta_attended >= 0 ? `+${ev.delta_attended}` : ev.delta_attended}/
                      {ev.delta_held >= 0 ? `+${ev.delta_held}` : ev.delta_held}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </section>
      </div>
    </div>
  );
}
