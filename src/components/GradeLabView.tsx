import React, { useMemo, useState } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  computeCourseGrade,
  computeSemesterGPA,
  solveTargetGPA,
} from '../shared/engine.ts';
import type { Assessment, Course, Semester } from '../shared/types.ts';
import { EmptyState, ModalDialog, StatusLabel } from './ui.tsx';

export function GradeLabView({
  semester,
  courses,
  assessments,
  selectedCourseId,
  onSelectCourse,
  onCreateAssessment,
  onUpdateAssessment,
  onDeleteAssessment,
  onUpdateCourseTarget,
  onGoToSetup,
}: {
  semester: Semester;
  courses: Course[];
  assessments: Assessment[];
  selectedCourseId: string | null;
  onSelectCourse: (id: string) => void;
  onCreateAssessment: (body: Omit<Assessment, 'id'>) => Promise<void>;
  onUpdateAssessment: (id: string, patch: Partial<Omit<Assessment, 'id' | 'course_id'>>) => Promise<void>;
  onDeleteAssessment: (id: string) => Promise<void>;
  onUpdateCourseTarget: (courseId: string, targetScore: number) => Promise<void>;
  onGoToSetup: () => void;
}) {
  const activeCourse = courses.find((c) => c.id === selectedCourseId) ?? courses[0] ?? null;
  const [targetSgpa, setTargetSgpa] = useState(8.5);
  const [addModalOpen, setAddModalOpen] = useState(false);

  // Add assessment form state
  const [newTitle, setNewTitle] = useState('');
  const [newMax, setNewMax] = useState(100);
  const [newWeightPct, setNewWeightPct] = useState(20);
  const [newActual, setNewActual] = useState<string>('');
  const [newPredicted, setNewPredicted] = useState<string>('80');
  const [newDue, setNewDue] = useState('2026-12-15');
  const [saving, setSaving] = useState(false);

  const gradeSummaries = useMemo(() => {
    const map: Record<string, ReturnType<typeof computeCourseGrade>> = {};
    for (const c of courses) {
      map[c.id] = computeCourseGrade(c, assessments, semester.grade_scale_json);
    }
    return map;
  }, [courses, assessments, semester.grade_scale_json]);

  const gpa = useMemo(
    () =>
      computeSemesterGPA(
        courses,
        gradeSummaries,
        semester.prior_cgpa,
        semester.prior_credits
      ),
    [courses, gradeSummaries, semester.prior_cgpa, semester.prior_credits]
  );

  const solver = useMemo(
    () => solveTargetGPA(courses, gradeSummaries, targetSgpa, semester.grade_scale_json),
    [courses, gradeSummaries, targetSgpa, semester.grade_scale_json]
  );

  if (!activeCourse) {
    return (
      <EmptyState
        title="No courses in this semester"
        description="Add courses first to track assessment weights, projected SGPA, and target GPA combinations."
        actionLabel="Configure Courses"
        onAction={onGoToSetup}
      />
    );
  }

  const activeSummary = gradeSummaries[activeCourse.id];
  const courseAssessments = assessments.filter((a) => a.course_id === activeCourse.id);

  const chartData = courses
    .filter((c) => !c.is_pass_fail)
    .map((c) => {
      const g = gradeSummaries[c.id];
      return {
        code: c.code,
        earned: g.earnedWeightedPercentage,
        projected: g.projectedFinalPercentage ?? g.earnedWeightedPercentage,
        target: c.target_score,
      };
    });

  const handleAddAssessment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTitle.trim() || newMax <= 0 || newWeightPct <= 0 || newWeightPct > 100) return;
    setSaving(true);
    try {
      await onCreateAssessment({
        course_id: activeCourse.id,
        title: newTitle.trim(),
        max_score: newMax,
        weight: newWeightPct / 100,
        actual_score: newActual === '' ? null : Number(newActual),
        predicted_score: newPredicted === '' ? null : Number(newPredicted),
        due_at: new Date(newDue).toISOString(),
      });
      setNewTitle('');
      setNewActual('');
      setAddModalOpen(false);
    } finally {
      setSaving(false);
    }
  };

  const reqLabel = (() => {
    if (activeSummary.requiredStatus === 'already_reached') return 'Target already secured';
    if (activeSummary.requiredStatus === 'no_remaining_assessment') return 'No remaining work';
    if (activeSummary.requiredStatus === 'impossible')
      return `Impossible (${activeSummary.requiredAverageRemaining}% needed)`;
    return `Need ${activeSummary.requiredAverageRemaining}% avg on remaining`;
  })();

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-[#172033] dark:text-slate-100">
            Grade Lab & Target GPA Solver
          </h1>
          <p className="text-sm text-[#64748B] dark:text-slate-400">
            Demo 10-point grading scale · Unrecorded assessments remain unknown until you enter a prediction
          </p>
        </div>
      </div>

      {/* Semester GPA & CGPA Summary */}
      <section className="grid grid-cols-1 gap-4 md:grid-cols-3">
        <div className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
          <div className="text-xs font-medium text-[#64748B] dark:text-slate-400">
            Projected Semester GPA (SGPA)
          </div>
          <div className="mt-2 font-mono-nums text-3xl font-bold text-[#6155F5] dark:text-indigo-400">
            {gpa.sgpa !== null ? gpa.sgpa.toFixed(2) : 'Incomplete'}
          </div>
          <div className="mt-1 font-mono-nums text-xs text-[#64748B] dark:text-slate-400">
            {gpa.includedCredits} graded credits included
            {gpa.excludedPassFailCredits > 0 ? ` · ${gpa.excludedPassFailCredits} P/F excluded` : ''}
            {gpa.excludedIncompleteCredits > 0
              ? ` · ${gpa.excludedIncompleteCredits} incomplete excluded`
              : ''}
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
          <div className="text-xs font-medium text-[#64748B] dark:text-slate-400">
            Projected Cumulative CGPA
          </div>
          <div className="mt-2 font-mono-nums text-3xl font-bold text-[#172033] dark:text-slate-100">
            {gpa.cgpa !== null ? gpa.cgpa.toFixed(2) : 'N/A'}
          </div>
          <div className="mt-1 font-mono-nums text-xs text-[#64748B] dark:text-slate-400">
            Prior {semester.prior_cgpa.toFixed(2)} across {semester.prior_credits} completed credits
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-[#64748B] dark:text-slate-400">
              Target SGPA Solver
            </span>
            <input
              type="number"
              min={1}
              max={10}
              step={0.1}
              aria-label="Target SGPA"
              value={targetSgpa}
              onChange={(e) => setTargetSgpa(Number(e.target.value))}
              className="w-20 rounded-lg border border-slate-200 px-2 py-1 text-right font-mono-nums text-sm font-semibold text-[#172033] dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
            />
          </div>
          <p className="mt-2 text-xs text-[#172033] dark:text-slate-200">{solver.necessarySummary}</p>
          {solver.sampleCombination && (
            <div className="mt-2 flex flex-wrap gap-x-3 gap-y-1 font-mono-nums text-xs text-[#6155F5] dark:text-indigo-400">
              {solver.sampleCombination.map((item) => (
                <span key={item.courseCode}>
                  {item.courseCode}: {item.letter} ({item.points})
                </span>
              ))}
            </div>
          )}
        </div>
      </section>

      {/* Course Selector Tabs */}
      <div className="flex flex-wrap gap-2">
        {courses.map((c) => (
          <button
            key={c.id}
            type="button"
            onClick={() => onSelectCourse(c.id)}
            className={`rounded-xl border px-3.5 py-2 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
              c.id === activeCourse.id
                ? 'border-[#6155F5] bg-[#6155F5] text-white'
                : 'border-slate-200 bg-white text-[#172033] hover:bg-slate-50 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-200'
            }`}
          >
            {c.code} · {c.credits}cr{c.is_pass_fail ? ' (P/F)' : ''}
          </button>
        ))}
      </div>

      {/* Course Grade Breakdown + Chart */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <section className="rounded-2xl border border-slate-200 bg-white p-6 lg:col-span-7 dark:border-slate-800 dark:bg-slate-900">
          <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-100 pb-4 dark:border-slate-800">
            <div>
              <h2 className="text-lg font-bold text-[#172033] dark:text-slate-100">
                {activeCourse.code} · {activeCourse.name}
              </h2>
              <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-[#64748B] dark:text-slate-400">
                <span className="font-mono-nums">
                  Earned: {activeSummary.earnedWeightedPercentage}% of 100
                </span>
                <span aria-hidden="true">·</span>
                <span className="font-mono-nums">
                  Projected:{' '}
                  {activeSummary.projectedFinalPercentage !== null
                    ? `${activeSummary.projectedFinalPercentage}% (${activeSummary.projectedLetter})`
                    : 'Prediction needed for ungraded items'}
                </span>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setAddModalOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#6155F5] px-3 py-1.5 text-xs font-medium text-white hover:bg-[#5044E5] whitespace-nowrap shrink-0"
            >
              <Plus className="h-3.5 w-3.5" />
              Add Assessment
            </button>
          </div>

          <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50/70 px-4 py-3 dark:border-slate-800 dark:bg-slate-800/50">
            <div className="flex items-center gap-2 text-xs">
              <span className="font-medium text-[#64748B] dark:text-slate-300">Course Target (%):</span>
              <input
                type="number"
                min={0}
                max={100}
                value={activeCourse.target_score}
                onChange={(e) => onUpdateCourseTarget(activeCourse.id, Number(e.target.value))}
                className="w-16 rounded border border-slate-200 bg-white px-2 py-1 font-mono-nums text-xs font-semibold dark:border-slate-700 dark:bg-slate-900"
              />
            </div>
            <StatusLabel
              tone={
                activeSummary.requiredStatus === 'impossible'
                  ? 'danger'
                  : activeSummary.requiredStatus === 'already_reached'
                    ? 'safe'
                    : 'neutral'
              }
              label={reqLabel}
            />
          </div>

          {!activeSummary.weightValid && courseAssessments.length > 0 && (
            <p className="mt-3 text-xs text-[#B45309] dark:text-amber-400">
              Assessment weights currently sum to {Math.round(activeSummary.weightSum * 100)}%
              (recommended: 100%).
            </p>
          )}

          {/* Assessments Table */}
          {courseAssessments.length === 0 ? (
            <p className="py-8 text-center text-sm text-[#64748B] dark:text-slate-400">
              No assessments added for {activeCourse.code} yet.
            </p>
          ) : (
            <div className="mt-4 overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="border-b border-slate-200 text-xs text-[#64748B] dark:border-slate-800 dark:text-slate-400">
                    <th className="py-2 pr-3 font-medium">Assessment</th>
                    <th className="py-2 px-2 text-right font-medium">Weight</th>
                    <th className="py-2 px-2 text-right font-medium">Actual</th>
                    <th className="py-2 px-2 text-right font-medium">Predicted</th>
                    <th className="py-2 pl-2 text-right font-medium">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {courseAssessments.map((a) => (
                    <tr key={a.id} className="h-11">
                      <td className="py-2 pr-3 font-medium text-[#172033] dark:text-slate-100">
                        <div>{a.title}</div>
                        <div className="font-mono-nums text-xs text-[#64748B] dark:text-slate-400">
                          Max {a.max_score} · Due {new Date(a.due_at).toLocaleDateString()}
                        </div>
                      </td>
                      <td className="py-2 px-2 text-right font-mono-nums text-xs">
                        {Math.round(a.weight * 100)}%
                      </td>
                      <td className="py-2 px-2 text-right">
                        <input
                          type="number"
                          min={0}
                          max={a.max_score}
                          placeholder="—"
                          value={a.actual_score ?? ''}
                          onChange={(e) => {
                            const raw = e.target.value;
                            const val = raw === '' ? null : Number(raw);
                            if (val !== null && (val < 0 || val > a.max_score)) return;
                            onUpdateAssessment(a.id, { actual_score: val });
                          }}
                          className="w-20 rounded-lg border border-slate-200 bg-transparent px-2 py-1 text-right font-mono-nums text-xs dark:border-slate-700"
                        />
                      </td>
                      <td className="py-2 px-2 text-right">
                        <input
                          type="number"
                          min={0}
                          max={a.max_score}
                          disabled={a.actual_score !== null}
                          placeholder="Unknown"
                          value={a.actual_score !== null ? a.actual_score : (a.predicted_score ?? '')}
                          onChange={(e) => {
                            const raw = e.target.value;
                            const val = raw === '' ? null : Number(raw);
                            if (val !== null && (val < 0 || val > a.max_score)) return;
                            onUpdateAssessment(a.id, { predicted_score: val });
                          }}
                          className="w-20 rounded-lg border border-slate-200 bg-transparent px-2 py-1 text-right font-mono-nums text-xs disabled:opacity-45 dark:border-slate-700"
                        />
                      </td>
                      <td className="py-2 pl-2 text-right">
                        <button
                          type="button"
                          onClick={() => onDeleteAssessment(a.id)}
                          aria-label={`Delete ${a.title}`}
                          className="rounded p-1 text-slate-400 hover:text-[#B91C1C]"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>

        {/* Chart */}
        <section className="rounded-2xl border border-slate-200 bg-white p-6 lg:col-span-5 dark:border-slate-800 dark:bg-slate-900">
          <h3 className="text-base font-semibold text-[#172033] dark:text-slate-100">
            Earned vs. Projected Course Scores
          </h3>
          <p className="mt-0.5 text-xs text-[#64748B] dark:text-slate-400">
            Graded points secured vs. projected final score across credit courses
          </p>
          <div className="mt-4 h-72 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={chartData} margin={{ top: 10, right: 12, left: -16, bottom: 4 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                <XAxis dataKey="code" tick={{ fontSize: 12, fill: '#64748B' }} />
                <YAxis domain={[0, 100]} tick={{ fontSize: 12, fill: '#64748B' }} unit="%" />
                <Tooltip contentStyle={{ borderRadius: '10px', fontSize: '12px' }} />
                <Bar dataKey="earned" name="Earned %" fill="#13835B" radius={[4, 4, 0, 0]} />
                <Bar dataKey="projected" name="Projected %" fill="#6155F5" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
          <p className="sr-only">
            Grade comparison: {chartData.map((d) => `${d.code} earned ${d.earned}% projected ${d.projected}%`).join(', ')}.
          </p>
        </section>
      </div>

      {/* Add Assessment Modal */}
      <ModalDialog
        open={addModalOpen}
        title={`Add Assessment to ${activeCourse.code}`}
        onClose={() => setAddModalOpen(false)}
      >
        <form onSubmit={handleAddAssessment} className="space-y-4">
          <label className="block text-xs font-medium">
            Title
            <input
              type="text"
              required
              value={newTitle}
              onChange={(e) => setNewTitle(e.target.value)}
              placeholder="e.g. Quiz 2"
              className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
            />
          </label>
          <div className="grid grid-cols-2 gap-3">
            <label className="block text-xs font-medium">
              Max Score
              <input
                type="number"
                required
                min={1}
                value={newMax}
                onChange={(e) => setNewMax(Number(e.target.value))}
                className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 font-mono-nums text-sm dark:border-slate-700 dark:bg-slate-800"
              />
            </label>
            <label className="block text-xs font-medium">
              Weight (%)
              <input
                type="number"
                required
                min={1}
                max={100}
                value={newWeightPct}
                onChange={(e) => setNewWeightPct(Number(e.target.value))}
                className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 font-mono-nums text-sm dark:border-slate-700 dark:bg-slate-800"
              />
            </label>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <label className="block text-xs font-medium">
              Actual Score (optional)
              <input
                type="number"
                min={0}
                max={newMax}
                value={newActual}
                onChange={(e) => setNewActual(e.target.value)}
                placeholder="Leave blank if ungraded"
                className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 font-mono-nums text-sm dark:border-slate-700 dark:bg-slate-800"
              />
            </label>
            <label className="block text-xs font-medium">
              Predicted Score (optional)
              <input
                type="number"
                min={0}
                max={newMax}
                value={newPredicted}
                onChange={(e) => setNewPredicted(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 font-mono-nums text-sm dark:border-slate-700 dark:bg-slate-800"
              />
            </label>
          </div>
          <label className="block text-xs font-medium">
            Due Date
            <input
              type="date"
              required
              value={newDue}
              onChange={(e) => setNewDue(e.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
            />
          </label>
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setAddModalOpen(false)}
              className="rounded-lg border border-slate-200 px-4 py-2 text-sm font-medium dark:border-slate-700"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="rounded-lg bg-[#6155F5] px-4 py-2 text-sm font-medium text-white disabled:opacity-50"
            >
              {saving ? 'Saving...' : 'Save Assessment'}
            </button>
          </div>
        </form>
      </ModalDialog>
    </div>
  );
}
