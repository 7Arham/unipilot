import React, { useMemo, useState } from 'react';
import {
  Calendar,
  Database,
  Download,
  FileArchive,
  Moon,
  Plus,
  RotateCcw,
  Sun,
  Trash2,
  Upload,
} from 'lucide-react';
import {
  CSV_TEMPLATE_CONTENT,
  DEFAULT_10_POINT_SCALE,
  parseCourseCsv,
} from '../shared/engine.ts';
import type { Course, GradeScaleEntry, Semester } from '../shared/types.ts';
import { ConfirmModal, ModalDialog, StatusLabel } from './ui.tsx';

export function SettingsView({
  semesters,
  activeSemester,
  courses,
  persistence,
  darkMode,
  onToggleTheme,
  onSelectSemester,
  onCreateSemester,
  onUpdateSemester,
  onDeleteSemester,
  onCreateCourse,
  onUpdateCourse,
  onDeleteCourse,
  onImportCsv,
  onResetDemo,
}: {
  semesters: Semester[];
  activeSemester: Semester;
  courses: Course[];
  persistence: { mode: 'supabase' | 'local_fallback'; reason: string };
  darkMode: boolean;
  onToggleTheme: () => void;
  onSelectSemester: (id: string) => void;
  onCreateSemester: (body: {
    name: string;
    prior_cgpa: number;
    prior_credits: number;
    daily_study_minutes: number;
    grade_scale_json?: GradeScaleEntry[];
  }) => Promise<void>;
  onUpdateSemester: (
    id: string,
    patch: Partial<{
      name: string;
      prior_cgpa: number;
      prior_credits: number;
      daily_study_minutes: number;
      grade_scale_json: GradeScaleEntry[];
    }>
  ) => Promise<void>;
  onDeleteSemester: (id: string) => Promise<void>;
  onCreateCourse: (body: Omit<Course, 'id'>) => Promise<void>;
  onUpdateCourse: (id: string, patch: Partial<Omit<Course, 'id' | 'semester_id'>>) => Promise<void>;
  onDeleteCourse: (id: string) => Promise<void>;
  onImportCsv: (semesterId: string, csv: string) => Promise<void>;
  onResetDemo: () => Promise<void>;
}) {
  // Edit active semester
  const [semName, setSemName] = useState(activeSemester.name);
  const [priorCgpa, setPriorCgpa] = useState(activeSemester.prior_cgpa);
  const [priorCredits, setPriorCredits] = useState(activeSemester.prior_credits);
  const [dailyMins, setDailyMins] = useState(activeSemester.daily_study_minutes);
  const [scaleDraft, setScaleDraft] = useState<GradeScaleEntry[]>(activeSemester.grade_scale_json);

  // Create blank semester modal
  const [newSemOpen, setNewSemOpen] = useState(false);
  const [newSemName, setNewSemName] = useState('');
  const [newSemPriorCgpa, setNewSemPriorCgpa] = useState(0);
  const [newSemPriorCredits, setNewSemPriorCredits] = useState(0);

  // Add / Edit course modal
  const [courseModalOpen, setCourseModalOpen] = useState(false);
  const [editingCourse, setEditingCourse] = useState<Course | null>(null);
  const [cCode, setCCode] = useState('');
  const [cName, setCName] = useState('');
  const [cCredits, setCCredits] = useState(4);
  const [cPassFail, setCPassFail] = useState(false);
  const [cHeld, setCHeld] = useState(0);
  const [cAttended, setCAttended] = useState(0);
  const [cThresholdPct, setCThresholdPct] = useState(75);
  const [cMastery, setCMastery] = useState(70);

  // CSV Import
  const [csvText, setCsvText] = useState('');
  const [importing, setImporting] = useState(false);

  // Confirmations
  const [confirmResetOpen, setConfirmResetOpen] = useState(false);
  const [confirmDeleteCourse, setConfirmDeleteCourse] = useState<Course | null>(null);
  const [confirmDeleteSem, setConfirmDeleteSem] = useState(false);
  const [busy, setBusy] = useState(false);

  const csvPreview = useMemo(() => {
    if (!csvText.trim()) return null;
    return parseCourseCsv(
      csvText,
      courses.map((c) => c.code)
    );
  }, [csvText, courses]);

  const openAddCourse = () => {
    setEditingCourse(null);
    setCCode('');
    setCName('');
    setCCredits(4);
    setCPassFail(false);
    setCHeld(0);
    setCAttended(0);
    setCThresholdPct(75);
    setCMastery(70);
    setCourseModalOpen(true);
  };

  const openEditCourse = (c: Course) => {
    setEditingCourse(c);
    setCCode(c.code);
    setCName(c.name);
    setCCredits(c.credits);
    setCPassFail(c.is_pass_fail);
    setCHeld(c.held);
    setCAttended(c.attended);
    setCThresholdPct(Math.round(c.threshold * 100));
    setCMastery(c.mastery);
    setCourseModalOpen(true);
  };

  const handleSaveCourse = async (e: React.FormEvent) => {
    e.preventDefault();
    if (cAttended > cHeld || cCredits <= 0 || cThresholdPct <= 0 || cThresholdPct > 100) return;
    setBusy(true);
    try {
      if (editingCourse) {
        await onUpdateCourse(editingCourse.id, {
          code: cCode.trim().toUpperCase(),
          name: cName.trim(),
          credits: cCredits,
          is_pass_fail: cPassFail,
          held: cHeld,
          attended: cAttended,
          threshold: cThresholdPct / 100,
          mastery: cMastery,
        });
      } else {
        await onCreateCourse({
          semester_id: activeSemester.id,
          code: cCode.trim().toUpperCase(),
          name: cName.trim(),
          credits: cCredits,
          is_pass_fail: cPassFail,
          held: cHeld,
          attended: cAttended,
          threshold: cThresholdPct / 100,
          mastery: cMastery,
          target_score: 80,
          remaining_classes: 12,
          next_class_at: null,
          instructor: 'Dr. Elena Vance',
        });
      }
      setCourseModalOpen(false);
    } finally {
      setBusy(false);
    }
  };

  const handleCsvFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const text = await file.text();
    setCsvText(text);
  };

  const handleImportSubmit = async () => {
    if (!csvPreview?.valid) return;
    setImporting(true);
    try {
      await onImportCsv(activeSemester.id, csvText);
      setCsvText('');
    } finally {
      setImporting(false);
    }
  };

  const downloadFile = (filename: string, content: string, mime = 'text/plain') => {
    const blob = new Blob([content], { type: mime });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-[#172033] dark:text-slate-100">
            Semester Setup & Settings
          </h1>
          <p className="text-sm text-[#64748B] dark:text-slate-400">
            Configure custom semesters, courses, CSV bulk import, grading scale, database, and exports
          </p>
        </div>

        <button
          type="button"
          onClick={onToggleTheme}
          className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2 text-sm font-medium text-[#172033] hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 whitespace-nowrap shrink-0"
        >
          {darkMode ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
          {darkMode ? 'Light Mode' : 'Dark Mode'}
        </button>
      </div>

      {/* Semester Manager */}
      <section className="rounded-2xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-4 dark:border-slate-800">
          <div>
            <h2 className="text-base font-semibold text-[#172033] dark:text-slate-100">
              Active Semester Configuration
            </h2>
            <p className="text-xs text-[#64748B] dark:text-slate-400">
              Switch semesters or create a blank semester to enter custom data
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <select
              aria-label="Active semester"
              value={activeSemester.id}
              onChange={(e) => onSelectSemester(e.target.value)}
              className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-sm dark:border-slate-700 dark:bg-slate-800"
            >
              {semesters.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </select>
            <button
              type="button"
              onClick={() => setNewSemOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#6155F5] px-3 py-1.5 text-xs font-medium text-white whitespace-nowrap shrink-0"
            >
              <Plus className="h-3.5 w-3.5" />
              New Blank Semester
            </button>
            {semesters.length > 1 && (
              <button
                type="button"
                onClick={() => setConfirmDeleteSem(true)}
                className="rounded-lg border border-red-200 px-3 py-1.5 text-xs font-medium text-[#B91C1C] hover:bg-red-50 dark:border-red-900"
              >
                Delete
              </button>
            )}
          </div>
        </div>

        <form
          onSubmit={async (e) => {
            e.preventDefault();
            await onUpdateSemester(activeSemester.id, {
              name: semName,
              prior_cgpa: priorCgpa,
              prior_credits: priorCredits,
              daily_study_minutes: dailyMins,
              grade_scale_json: scaleDraft,
            });
          }}
          className="mt-4 space-y-5"
        >
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <label className="text-xs font-medium">
              Semester Name
              <input
                type="text"
                required
                value={semName}
                onChange={(e) => setSemName(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
              />
            </label>
            <label className="text-xs font-medium">
              Prior CGPA
              <input
                type="number"
                step={0.01}
                min={0}
                max={10}
                value={priorCgpa}
                onChange={(e) => setPriorCgpa(Number(e.target.value))}
                className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 font-mono-nums text-sm dark:border-slate-700 dark:bg-slate-800"
              />
            </label>
            <label className="text-xs font-medium">
              Prior Completed Credits
              <input
                type="number"
                min={0}
                value={priorCredits}
                onChange={(e) => setPriorCredits(Number(e.target.value))}
                className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 font-mono-nums text-sm dark:border-slate-700 dark:bg-slate-800"
              />
            </label>
            <label className="text-xs font-medium">
              Daily Study Budget (min)
              <input
                type="number"
                min={30}
                max={720}
                value={dailyMins}
                onChange={(e) => setDailyMins(Number(e.target.value))}
                className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 font-mono-nums text-sm dark:border-slate-700 dark:bg-slate-800"
              />
            </label>
          </div>

          {/* Configurable Grade Scale */}
          <div>
            <div className="mb-2 text-xs font-semibold text-[#64748B] dark:text-slate-400">
              Semester Grading Scale (10-Point Demo Scale)
            </div>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4 lg:grid-cols-8">
              {scaleDraft.map((entry, idx) => (
                <div
                  key={entry.letter}
                  className="rounded-lg border border-slate-200 p-2 text-xs dark:border-slate-800"
                >
                  <div className="font-semibold text-[#172033] dark:text-slate-100">
                    {entry.letter} ({entry.points} pt)
                  </div>
                  <label className="mt-1 flex items-center gap-1 text-[11px] text-[#64748B]">
                    Min %
                    <input
                      type="number"
                      min={0}
                      max={100}
                      value={entry.minPercentage}
                      onChange={(e) => {
                        const next = [...scaleDraft];
                        next[idx] = { ...entry, minPercentage: Number(e.target.value) };
                        setScaleDraft(next);
                      }}
                      className="w-12 rounded border border-slate-200 px-1 py-0.5 font-mono-nums text-right dark:border-slate-700 dark:bg-slate-800"
                    />
                  </label>
                </div>
              ))}
            </div>
          </div>

          <div className="flex justify-end">
            <button
              type="submit"
              className="rounded-xl bg-[#6155F5] px-4 py-2 text-sm font-medium text-white hover:bg-[#5044E5]"
            >
              Save Semester Settings
            </button>
          </div>
        </form>
      </section>

      {/* Course Roster */}
      <section className="rounded-2xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-4 dark:border-slate-800">
          <div>
            <h2 className="text-base font-semibold text-[#172033] dark:text-slate-100">
              Courses ({courses.length})
            </h2>
            <p className="text-xs text-[#64748B] dark:text-slate-400">
              Manage course credits, thresholds, and attendance counts
            </p>
          </div>
          <button
            type="button"
            onClick={openAddCourse}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#6155F5] px-3.5 py-2 text-xs font-medium text-white whitespace-nowrap shrink-0"
          >
            <Plus className="h-3.5 w-3.5" />
            Add Course
          </button>
        </div>

        {courses.length === 0 ? (
          <p className="py-6 text-center text-sm text-[#64748B] dark:text-slate-400">
            No courses added to {activeSemester.name} yet.
          </p>
        ) : (
          <div className="mt-3 overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-slate-200 text-xs text-[#64748B] dark:border-slate-800">
                  <th className="py-2 pr-3 font-medium">Code</th>
                  <th className="py-2 px-2 font-medium">Name</th>
                  <th className="py-2 px-2 text-right font-medium">Credits</th>
                  <th className="py-2 px-2 text-right font-medium">Attendance</th>
                  <th className="py-2 px-2 text-right font-medium">Threshold</th>
                  <th className="py-2 pl-2 text-right font-medium">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {courses.map((c) => (
                  <tr key={c.id} className="h-11">
                    <td className="py-2 pr-3 font-mono-nums font-semibold text-[#6155F5] dark:text-indigo-400">
                      {c.code}
                    </td>
                    <td className="py-2 px-2 font-medium text-[#172033] dark:text-slate-100">
                      {c.name} {c.is_pass_fail ? '(P/F)' : ''}
                    </td>
                    <td className="py-2 px-2 text-right font-mono-nums">{c.credits}</td>
                    <td className="py-2 px-2 text-right font-mono-nums">
                      {c.attended}/{c.held}
                    </td>
                    <td className="py-2 px-2 text-right font-mono-nums">
                      {Math.round(c.threshold * 100)}%
                    </td>
                    <td className="py-2 pl-2 text-right">
                      <div className="inline-flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => openEditCourse(c)}
                          className="text-xs font-medium text-[#6155F5] hover:underline"
                        >
                          Edit
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteCourse(c)}
                          aria-label={`Delete ${c.code}`}
                          className="text-slate-400 hover:text-[#B91C1C]"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* CSV Bulk Import */}
      <section className="rounded-2xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-semibold text-[#172033] dark:text-slate-100">
              CSV Bulk Course Import
            </h2>
            <p className="text-xs text-[#64748B] dark:text-slate-400">
              Headers: code,name,credits,classes_held,classes_attended,attendance_threshold (threshold in %)
            </p>
          </div>
          <button
            type="button"
            onClick={() => downloadFile('unipilot-courses-template.csv', CSV_TEMPLATE_CONTENT, 'text/csv')}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium hover:bg-slate-50 dark:border-slate-700 whitespace-nowrap shrink-0"
          >
            <Download className="h-3.5 w-3.5" />
            Download CSV Template
          </button>
        </div>

        <div className="mt-4 space-y-3">
          <div className="flex flex-wrap items-center gap-3">
            <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium hover:bg-slate-50 dark:border-slate-700">
              <Upload className="h-3.5 w-3.5" />
              Upload .csv File
              <input type="file" accept=".csv,text/csv" onChange={handleCsvFile} className="hidden" />
            </label>
            <button
              type="button"
              onClick={() => setCsvText(CSV_TEMPLATE_CONTENT)}
              className="text-xs font-medium text-[#6155F5] hover:underline"
            >
              Load sample CSV into preview
            </button>
          </div>

          <textarea
            rows={4}
            value={csvText}
            onChange={(e) => setCsvText(e.target.value)}
            placeholder="Paste CSV rows here..."
            className="w-full rounded-xl border border-slate-200 bg-transparent p-3 font-mono-nums text-xs outline-none focus:border-[#6155F5] dark:border-slate-700"
          />

          {csvPreview && (
            <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 text-xs dark:border-slate-800 dark:bg-slate-800/40">
              {csvPreview.errors.length > 0 ? (
                <div className="space-y-1 text-[#B91C1C] dark:text-red-400">
                  <div className="font-semibold">Validation errors found (atomic import blocked):</div>
                  {csvPreview.errors.map((err, i) => (
                    <div key={i} className="font-mono-nums">
                      Row {err.rowNumber}: {err.message}
                    </div>
                  ))}
                </div>
              ) : (
                <div className="space-y-2">
                  <div className="font-semibold text-[#13835B] dark:text-emerald-400">
                    Ready to import {csvPreview.rows.length} valid courses:
                  </div>
                  <div className="flex flex-wrap gap-3 font-mono-nums text-[#172033] dark:text-slate-200">
                    {csvPreview.rows.map((r) => (
                      <span key={r.code}>
                        {r.code} ({r.credits}cr, {r.attended}/{r.held})
                      </span>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}

          <div className="flex justify-end">
            <button
              type="button"
              disabled={!csvPreview?.valid || importing}
              onClick={handleImportSubmit}
              className="rounded-xl bg-[#6155F5] px-4 py-2 text-sm font-medium text-white hover:bg-[#5044E5] disabled:opacity-40"
            >
              {importing ? 'Importing...' : 'Import Validated Courses'}
            </button>
          </div>
        </div>
      </section>

      {/* Supabase Persistence, Exports & Demo Reset */}
      <section className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <div className="rounded-2xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <Database className="h-4 w-4 text-[#6155F5]" />
              <h2 className="text-base font-semibold text-[#172033] dark:text-slate-100">
                Supabase Database Status
              </h2>
            </div>
            <StatusLabel
              tone={persistence.mode === 'supabase' ? 'safe' : 'warning'}
              label={persistence.mode === 'supabase' ? 'Supabase Connected' : 'Local Fallback Active'}
            />
          </div>
          <p className="mt-2 text-xs text-[#64748B] dark:text-slate-400">{persistence.reason}</p>
          <div className="mt-4 flex flex-wrap gap-2.5">
            <a
              href="/api/export/schema.sql"
              download="unipilot-supabase-schema.sql"
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-2 text-xs font-medium text-[#172033] hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200"
            >
              <Download className="h-3.5 w-3.5" />
              Download Supabase schema.sql
            </a>
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900">
          <h2 className="text-base font-semibold text-[#172033] dark:text-slate-100">
            Exports & Demo Controls
          </h2>
          <p className="mt-1 text-xs text-[#64748B] dark:text-slate-400">
            Export your study schedule, download the complete project zip archive, or restore seeded data.
          </p>
          <div className="mt-4 flex flex-wrap gap-2.5">
            <a
              href={`/api/export/ics?semesterId=${encodeURIComponent(activeSemester.id)}`}
              download="unipilot-schedule.ics"
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-2 text-xs font-medium text-[#172033] hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 whitespace-nowrap shrink-0"
            >
              <Calendar className="h-3.5 w-3.5" />
              Export Calendar (.ics)
            </a>
            <a
              href="/api/export/project.zip"
              download="unipilot-project.zip"
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#6155F5]/40 bg-[#6155F5]/10 px-3 py-2 text-xs font-medium text-[#6155F5] hover:bg-[#6155F5]/15 dark:text-indigo-300 whitespace-nowrap shrink-0"
            >
              <FileArchive className="h-3.5 w-3.5" />
              Download Project (.zip)
            </a>
            <button
              type="button"
              onClick={() => setConfirmResetOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-red-200 px-3 py-2 text-xs font-medium text-[#B91C1C] hover:bg-red-50 dark:border-red-900 dark:text-red-400 whitespace-nowrap shrink-0"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Reset Demo Data
            </button>
          </div>
        </div>
      </section>

      {/* New Blank Semester Modal */}
      <ModalDialog
        open={newSemOpen}
        title="Create Blank Semester"
        onClose={() => setNewSemOpen(false)}
        maxWidth="max-w-md"
      >
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            if (!newSemName.trim()) return;
            await onCreateSemester({
              name: newSemName.trim(),
              prior_cgpa: newSemPriorCgpa,
              prior_credits: newSemPriorCredits,
              daily_study_minutes: 180,
              grade_scale_json: DEFAULT_10_POINT_SCALE,
            });
            setNewSemName('');
            setNewSemOpen(false);
          }}
          className="space-y-4"
        >
          <label className="block text-xs font-medium">
            Semester Name
            <input
              type="text"
              required
              value={newSemName}
              onChange={(e) => setNewSemName(e.target.value)}
              placeholder="e.g. Spring 2027"
              className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
            />
          </label>
          <div className="grid grid-cols-2 gap-3">
            <label className="block text-xs font-medium">
              Prior CGPA
              <input
                type="number"
                step={0.01}
                min={0}
                max={10}
                value={newSemPriorCgpa}
                onChange={(e) => setNewSemPriorCgpa(Number(e.target.value))}
                className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 font-mono-nums text-sm dark:border-slate-700 dark:bg-slate-800"
              />
            </label>
            <label className="block text-xs font-medium">
              Prior Credits
              <input
                type="number"
                min={0}
                value={newSemPriorCredits}
                onChange={(e) => setNewSemPriorCredits(Number(e.target.value))}
                className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 font-mono-nums text-sm dark:border-slate-700 dark:bg-slate-800"
              />
            </label>
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setNewSemOpen(false)}
              className="rounded-lg border border-slate-200 px-4 py-2 text-sm font-medium dark:border-slate-700"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="rounded-lg bg-[#6155F5] px-4 py-2 text-sm font-medium text-white"
            >
              Create Semester
            </button>
          </div>
        </form>
      </ModalDialog>

      {/* Add / Edit Course Modal */}
      <ModalDialog
        open={courseModalOpen}
        title={editingCourse ? `Edit ${editingCourse.code}` : 'Add Course'}
        onClose={() => setCourseModalOpen(false)}
      >
        <form onSubmit={handleSaveCourse} className="space-y-4">
          <div className="grid grid-cols-3 gap-3">
            <label className="block text-xs font-medium">
              Code
              <input
                type="text"
                required
                value={cCode}
                onChange={(e) => setCCode(e.target.value)}
                placeholder="CS401"
                className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 font-mono-nums text-sm uppercase dark:border-slate-700 dark:bg-slate-800"
              />
            </label>
            <label className="col-span-2 block text-xs font-medium">
              Course Name
              <input
                type="text"
                required
                value={cName}
                onChange={(e) => setCName(e.target.value)}
                placeholder="Distributed Systems"
                className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
              />
            </label>
          </div>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <label className="block text-xs font-medium">
              Credits
              <input
                type="number"
                required
                min={0.5}
                max={20}
                step={0.5}
                value={cCredits}
                onChange={(e) => setCCredits(Number(e.target.value))}
                className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 font-mono-nums text-sm dark:border-slate-700 dark:bg-slate-800"
              />
            </label>
            <label className="block text-xs font-medium">
              Held
              <input
                type="number"
                required
                min={0}
                value={cHeld}
                onChange={(e) => setCHeld(Number(e.target.value))}
                className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 font-mono-nums text-sm dark:border-slate-700 dark:bg-slate-800"
              />
            </label>
            <label className="block text-xs font-medium">
              Attended
              <input
                type="number"
                required
                min={0}
                max={cHeld}
                value={cAttended}
                onChange={(e) => setCAttended(Number(e.target.value))}
                className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 font-mono-nums text-sm dark:border-slate-700 dark:bg-slate-800"
              />
            </label>
            <label className="block text-xs font-medium">
              Threshold (%)
              <input
                type="number"
                required
                min={1}
                max={100}
                value={cThresholdPct}
                onChange={(e) => setCThresholdPct(Number(e.target.value))}
                className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 font-mono-nums text-sm dark:border-slate-700 dark:bg-slate-800"
              />
            </label>
          </div>
          <div className="flex flex-wrap items-center justify-between gap-4">
            <label className="flex items-center gap-2 text-xs font-medium">
              <input
                type="checkbox"
                checked={cPassFail}
                onChange={(e) => setCPassFail(e.target.checked)}
                className="h-4 w-4 rounded accent-[#6155F5]"
              />
              Pass / Fail course (excluded from GPA)
            </label>
            <label className="flex items-center gap-2 text-xs font-medium">
              Subject Mastery ({cMastery}%)
              <input
                type="range"
                min={0}
                max={100}
                value={cMastery}
                onChange={(e) => setCMastery(Number(e.target.value))}
                className="accent-[#6155F5]"
              />
            </label>
          </div>
          {cAttended > cHeld && (
            <p className="text-xs text-[#B91C1C]">Attended classes cannot exceed held classes.</p>
          )}
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setCourseModalOpen(false)}
              className="rounded-lg border border-slate-200 px-4 py-2 text-sm font-medium dark:border-slate-700"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={busy || cAttended > cHeld}
              className="rounded-lg bg-[#6155F5] px-4 py-2 text-sm font-medium text-white disabled:opacity-50"
            >
              {busy ? 'Saving...' : 'Save Course'}
            </button>
          </div>
        </form>
      </ModalDialog>

      {/* Confirmations */}
      <ConfirmModal
        open={confirmResetOpen}
        title="Reset Demo Data?"
        message="This restores the original 6-course seeded semester and overwrites all edits made to the demo records."
        confirmLabel="Reset Demo"
        destructive
        onCancel={() => setConfirmResetOpen(false)}
        onConfirm={async () => {
          setConfirmResetOpen(false);
          await onResetDemo();
        }}
      />

      <ConfirmModal
        open={confirmDeleteCourse !== null}
        title={`Delete ${confirmDeleteCourse?.code}?`}
        message="Removing this course will also remove its attendance logs and assessments."
        confirmLabel="Delete Course"
        destructive
        onCancel={() => setConfirmDeleteCourse(null)}
        onConfirm={async () => {
          if (confirmDeleteCourse) {
            await onDeleteCourse(confirmDeleteCourse.id);
          }
          setConfirmDeleteCourse(null);
        }}
      />

      <ConfirmModal
        open={confirmDeleteSem}
        title={`Delete ${activeSemester.name}?`}
        message="Deleting this semester permanently removes all associated courses, assessments, tasks, and sessions."
        confirmLabel="Delete Semester"
        destructive
        onCancel={() => setConfirmDeleteSem(false)}
        onConfirm={async () => {
          setConfirmDeleteSem(false);
          await onDeleteSemester(activeSemester.id);
        }}
      />
    </div>
  );
}
