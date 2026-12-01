import React, { useMemo, useState } from 'react';
import { BookmarkPlus, Info, RotateCcw, Trash2, X } from 'lucide-react';
import { applyDigitalTwin } from '../shared/engine.ts';
import type {
  Assessment,
  Course,
  DigitalTwinPayload,
  Scenario,
  Semester,
  StudySession,
  Task,
} from '../shared/types.ts';
import { StatusLabel } from './ui.tsx';

export function DigitalTwinDrawer({
  open,
  onClose,
  semester,
  courses,
  assessments,
  tasks,
  sessions,
  scenarios,
  twin,
  onChangeTwin,
  onResetTwin,
  onSaveScenario,
  onLoadScenario,
  onDeleteScenario,
}: {
  open: boolean;
  onClose: () => void;
  semester: Semester;
  courses: Course[];
  assessments: Assessment[];
  tasks: Task[];
  sessions: StudySession[];
  scenarios: Scenario[];
  twin: DigitalTwinPayload;
  onChangeTwin: (next: DigitalTwinPayload) => void;
  onResetTwin: () => void;
  onSaveScenario: (name: string) => Promise<void>;
  onLoadScenario: (scenario: Scenario) => void;
  onDeleteScenario: (id: string) => Promise<void>;
}) {
  const [scenarioName, setScenarioName] = useState('');
  const [saving, setSaving] = useState(false);

  const comparison = useMemo(
    () =>
      applyDigitalTwin({
        semester,
        courses,
        assessments,
        tasks,
        sessions,
        twin,
      }),
    [semester, courses, assessments, tasks, sessions, twin]
  );

  if (!open) return null;

  const ungradedAssessments = assessments.filter((a) => a.actual_score === null);
  const courseMap = new Map(courses.map((c) => [c.id, c]));

  const updateCourseDelta = (courseId: string, field: 'addAttend' | 'addMiss', val: number) => {
    const prev = twin.courseDeltas[courseId] ?? { addAttend: 0, addMiss: 0 };
    onChangeTwin({
      ...twin,
      courseDeltas: {
        ...twin.courseDeltas,
        [courseId]: {
          ...prev,
          [field]: Math.max(0, Math.min(60, Math.floor(val))),
        },
      },
    });
  };

  const updatePrediction = (assessmentId: string, val: number | null) => {
    onChangeTwin({
      ...twin,
      assessmentPredictions: {
        ...twin.assessmentPredictions,
        [assessmentId]: val,
      },
    });
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!scenarioName.trim()) return;
    setSaving(true);
    try {
      await onSaveScenario(scenarioName.trim());
      setScenarioName('');
    } finally {
      setSaving(false);
    }
  };

  const baseSgpa = comparison.baseline.gpa.sgpa;
  const simSgpa = comparison.scenario.gpa.sgpa;
  const baseAtt = comparison.baseline.overallAttendancePct;
  const simAtt = comparison.scenario.overallAttendancePct;
  const effectiveDaily = twin.dailyStudyMinutes ?? semester.daily_study_minutes;

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-slate-950/45"
      role="dialog"
      aria-modal="true"
      aria-label="Academic Digital Twin"
    >
      <div className="flex h-full w-full max-w-2xl flex-col border-l border-slate-200 bg-[#F7F8FC] shadow-2xl dark:border-slate-800 dark:bg-[#0B1120]">
        {/* Header */}
        <div className="flex items-center justify-between gap-4 border-b border-slate-200 bg-white px-6 py-4 dark:border-slate-800 dark:bg-slate-900">
          <div>
            <h2 className="text-lg font-bold text-[#172033] dark:text-slate-100">
              Academic Digital Twin
            </h2>
            <p className="text-xs text-[#64748B] dark:text-slate-400">
              Hypothetical sandbox · Real attendance and grades are never modified
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onResetTwin}
              disabled={!comparison.hasChanges}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-[#172033] hover:bg-slate-50 disabled:opacity-40 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 whitespace-nowrap shrink-0"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Reset
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close Digital Twin"
              className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>

        <div className="flex-1 space-y-6 overflow-y-auto p-6">
          {/* Disclaimer Banner */}
          <div className="flex items-start gap-2.5 rounded-xl border border-indigo-200 bg-indigo-50/70 px-4 py-3 text-xs text-indigo-950 dark:border-indigo-900/60 dark:bg-indigo-950/30 dark:text-indigo-200">
            <Info className="mt-0.5 h-4 w-4 shrink-0 text-[#6155F5]" />
            <span>
              All numbers shown here are hypothetical simulations based on your current rules and
              inputs—not official institutional guarantees.
            </span>
          </div>

          {/* Baseline vs Scenario Side-by-Side Comparison */}
          <section className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
              <div className="text-xs font-medium text-[#64748B] dark:text-slate-400">
                Overall Attendance
              </div>
              <div className="mt-2 flex items-baseline gap-2 font-mono-nums">
                <span className="text-sm text-slate-400 line-through">
                  {baseAtt !== null ? `${baseAtt}%` : '—'}
                </span>
                <span className="text-xl font-bold text-[#172033] dark:text-slate-100">
                  {simAtt !== null ? `${simAtt}%` : 'N/A'}
                </span>
              </div>
            </div>

            <div className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
              <div className="text-xs font-medium text-[#64748B] dark:text-slate-400">
                Hypothetical SGPA
              </div>
              <div className="mt-2 flex items-baseline gap-2 font-mono-nums">
                <span className="text-sm text-slate-400 line-through">
                  {baseSgpa !== null ? baseSgpa.toFixed(2) : '—'}
                </span>
                <span className="text-xl font-bold text-[#6155F5] dark:text-indigo-400">
                  {simSgpa !== null ? simSgpa.toFixed(2) : 'Incomplete'}
                </span>
              </div>
            </div>

            <div className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
              <div className="text-xs font-medium text-[#64748B] dark:text-slate-400">
                Weekly Study Budget
              </div>
              <div className="mt-2 flex items-baseline gap-2 font-mono-nums">
                <span className="text-sm text-slate-400 line-through">
                  {((semester.daily_study_minutes * 7) / 60).toFixed(1)}h
                </span>
                <span className="text-xl font-bold text-[#172033] dark:text-slate-100">
                  {((effectiveDaily * 7) / 60).toFixed(1)}h
                </span>
              </div>
            </div>
          </section>

          {/* Explanations */}
          {comparison.explanations.length > 0 && (
            <section className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
              <h3 className="text-sm font-semibold text-[#172033] dark:text-slate-100">
                What Changed in This Scenario
              </h3>
              <ul className="mt-2.5 space-y-1.5 text-xs text-[#64748B] dark:text-slate-300">
                {comparison.explanations.map((line, idx) => (
                  <li key={idx} className="font-mono-nums">
                    • {line}
                  </li>
                ))}
              </ul>
            </section>
          )}

          {/* Future Attendance Controls */}
          <section className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
            <h3 className="text-sm font-semibold text-[#172033] dark:text-slate-100">
              1. Simulate Future Classes
            </h3>
            <p className="mt-0.5 text-xs text-[#64748B] dark:text-slate-400">
              Add hypothetical attended or skipped lectures per course to inspect threshold crossings.
            </p>
            <div className="mt-4 divide-y divide-slate-100 dark:divide-slate-800">
              {courses.map((course, idx) => {
                const delta = twin.courseDeltas[course.id] ?? { addAttend: 0, addMiss: 0 };
                const simH = comparison.scenario.courseHealth[idx];
                const tone =
                  simH.attendance.status === 'safe'
                    ? 'safe'
                    : simH.attendance.status === 'borderline'
                      ? 'warning'
                      : simH.attendance.status === 'at_risk'
                        ? 'danger'
                        : 'neutral';
                return (
                  <div key={course.id} className="py-3 first:pt-0 last:pb-0">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <span className="text-sm font-medium text-[#172033] dark:text-slate-100">
                          {course.code} · {course.name}
                        </span>
                        <div className="text-xs text-[#64748B] font-mono-nums dark:text-slate-400">
                          Simulated: {simH.attendance.attended}/{simH.attendance.held} (
                          {simH.attendance.currentPercentage !== null
                            ? `${simH.attendance.currentPercentage}%`
                            : 'Not started'}
                          ) · Target {Math.round(course.threshold * 100)}%
                        </div>
                      </div>
                      <StatusLabel
                        tone={tone}
                        label={
                          simH.attendance.status === 'safe'
                            ? `${simH.attendance.safeAbsences} safe skips`
                            : simH.attendance.status === 'borderline'
                              ? 'Borderline'
                              : simH.attendance.recoveryPossible
                                ? `Need ${simH.attendance.recoveryNeeded} more`
                                : 'Impossible'
                        }
                      />
                    </div>
                    <div className="mt-2.5 grid grid-cols-2 gap-3">
                      <label className="flex items-center justify-between rounded-lg border border-slate-200 px-3 py-1.5 text-xs dark:border-slate-700">
                        <span className="text-[#64748B] dark:text-slate-400">+ Attend</span>
                        <input
                          type="number"
                          min={0}
                          max={60}
                          value={delta.addAttend}
                          onChange={(e) =>
                            updateCourseDelta(course.id, 'addAttend', Number(e.target.value))
                          }
                          className="w-14 bg-transparent text-right font-mono-nums font-medium text-[#172033] outline-none dark:text-slate-100"
                        />
                      </label>
                      <label className="flex items-center justify-between rounded-lg border border-slate-200 px-3 py-1.5 text-xs dark:border-slate-700">
                        <span className="text-[#64748B] dark:text-slate-400">+ Skip</span>
                        <input
                          type="number"
                          min={0}
                          max={60}
                          value={delta.addMiss}
                          onChange={(e) =>
                            updateCourseDelta(course.id, 'addMiss', Number(e.target.value))
                          }
                          className="w-14 bg-transparent text-right font-mono-nums font-medium text-[#172033] outline-none dark:text-slate-100"
                        />
                      </label>
                    </div>
                  </div>
                );
              })}
            </div>
          </section>

          {/* Predicted Assessment Scores */}
          <section className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
            <h3 className="text-sm font-semibold text-[#172033] dark:text-slate-100">
              2. Predict Upcoming Assessment Scores
            </h3>
            <p className="mt-0.5 text-xs text-[#64748B] dark:text-slate-400">
              Adjust hypothetical marks on ungraded components to test SGPA/CGPA sensitivity.
            </p>
            {ungradedAssessments.length === 0 ? (
              <p className="mt-3 text-xs text-[#64748B] dark:text-slate-400">
                All assessments have recorded actual scores.
              </p>
            ) : (
              <div className="mt-4 space-y-3">
                {ungradedAssessments.map((a) => {
                  const course = courseMap.get(a.course_id);
                  const currentVal = Object.prototype.hasOwnProperty.call(
                    twin.assessmentPredictions,
                    a.id
                  )
                    ? twin.assessmentPredictions[a.id]
                    : a.predicted_score;
                  return (
                    <div key={a.id} className="space-y-1">
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-medium text-[#172033] dark:text-slate-100">
                          {course?.code ?? ''} · {a.title} ({Math.round(a.weight * 100)}%)
                        </span>
                        <span className="font-mono-nums text-[#6155F5] dark:text-indigo-400">
                          {currentVal !== null ? `${currentVal} / ${a.max_score}` : 'Unset'}
                        </span>
                      </div>
                      <input
                        type="range"
                        min={0}
                        max={a.max_score}
                        step={1}
                        value={currentVal ?? 0}
                        onChange={(e) => updatePrediction(a.id, Number(e.target.value))}
                        className="w-full accent-[#6155F5]"
                      />
                    </div>
                  );
                })}
              </div>
            )}
          </section>

          {/* Study Availability */}
          <section className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold text-[#172033] dark:text-slate-100">
                3. Daily Study Availability
              </h3>
              <span className="font-mono-nums text-sm font-semibold text-[#172033] dark:text-slate-100">
                {effectiveDaily} min/day
              </span>
            </div>
            <input
              type="range"
              min={30}
              max={480}
              step={15}
              value={effectiveDaily}
              onChange={(e) =>
                onChangeTwin({ ...twin, dailyStudyMinutes: Number(e.target.value) })
              }
              className="mt-3 w-full accent-[#6155F5]"
            />
          </section>

          {/* Save & Load Named Scenarios */}
          <section className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
            <h3 className="text-sm font-semibold text-[#172033] dark:text-slate-100">
              Saved Scenarios
            </h3>
            <form onSubmit={handleSave} className="mt-3 flex gap-2">
              <input
                type="text"
                value={scenarioName}
                onChange={(e) => setScenarioName(e.target.value)}
                placeholder="Name this simulation (e.g. Skip Friday Lab)..."
                className="flex-1 rounded-lg border border-slate-200 bg-transparent px-3 py-2 text-sm text-[#172033] outline-none focus:border-[#6155F5] dark:border-slate-700 dark:text-slate-100"
              />
              <button
                type="submit"
                disabled={saving || !scenarioName.trim()}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#6155F5] px-4 py-2 text-sm font-medium text-white hover:bg-[#5044E5] disabled:opacity-50 whitespace-nowrap shrink-0"
              >
                <BookmarkPlus className="h-4 w-4" />
                Save
              </button>
            </form>

            {scenarios.length > 0 && (
              <div className="mt-4 divide-y divide-slate-100 dark:divide-slate-800">
                {scenarios.map((s) => (
                  <div key={s.id} className="flex items-center justify-between gap-3 py-2.5">
                    <button
                      type="button"
                      onClick={() => onLoadScenario(s)}
                      className="text-left text-sm font-medium text-[#6155F5] hover:underline dark:text-indigo-400"
                    >
                      {s.name}
                    </button>
                    <button
                      type="button"
                      onClick={() => onDeleteScenario(s.id)}
                      aria-label={`Delete scenario ${s.name}`}
                      className="rounded p-1 text-slate-400 hover:text-[#B91C1C]"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      </div>
    </div>
  );
}
