import React, { useCallback, useEffect, useState } from 'react';
import {
  BookOpen,
  CalendarCheck2,
  ClipboardList,
  Clock,
  GraduationCap,
  LayoutDashboard,
  MessageSquare,
  MoreHorizontal,
  Moon,
  Search,
  Settings,
  Sliders,
  Sun,
} from 'lucide-react';
import { api, ApiError, type DashboardResponse } from './client/api.ts';
import { CommandPalette, type NavTab } from './components/CommandPalette.tsx';
import { DigitalTwinDrawer } from './components/DigitalTwinDrawer.tsx';
import { OverviewView } from './components/OverviewView.tsx';
import { AttendanceView } from './components/AttendanceView.tsx';
import { GradeLabView } from './components/GradeLabView.tsx';
import { StudyPlannerView } from './components/StudyPlannerView.tsx';
import { AssignmentsView } from './components/AssignmentsView.tsx';
import { ResourcesView } from './components/ResourcesView.tsx';
import { FacultyBridgeView } from './components/FacultyBridgeView.tsx';
import { SettingsView } from './components/SettingsView.tsx';
import { ErrorBanner, ToastContainer, type ToastMessage } from './components/ui.tsx';
import type { DigitalTwinPayload, UserRole } from './shared/types.ts';

const EMPTY_TWIN: DigitalTwinPayload = {
  courseDeltas: {},
  assessmentPredictions: {},
  dailyStudyMinutes: null,
};

const NAV_ITEMS: Array<{ id: NavTab; label: string; icon: React.ComponentType<{ className?: string }> }> = [
  { id: 'overview', label: 'Overview', icon: LayoutDashboard },
  { id: 'attendance', label: 'Attendance', icon: CalendarCheck2 },
  { id: 'grades', label: 'Grade Lab', icon: GraduationCap },
  { id: 'planner', label: 'Study Planner', icon: Clock },
  { id: 'assignments', label: 'Assignments', icon: ClipboardList },
  { id: 'resources', label: 'Resources', icon: BookOpen },
  { id: 'faculty', label: 'Faculty Bridge', icon: MessageSquare },
  { id: 'settings', label: 'Settings', icon: Settings },
];

export default function App() {
  const [data, setData] = useState<DashboardResponse | null>(null);
  const [activeSemesterId, setActiveSemesterId] = useState<string | undefined>(undefined);
  const [activeTab, setActiveTab] = useState<NavTab>('overview');
  const [selectedCourseId, setSelectedCourseId] = useState<string | null>(null);
  const [demoRole, setDemoRole] = useState<UserRole>('student');
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [twinOpen, setTwinOpen] = useState(false);
  const [twin, setTwin] = useState<DigitalTwinPayload>(EMPTY_TWIN);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [mobileMoreOpen, setMobileMoreOpen] = useState(false);
  const [unscheduledTasks, setUnscheduledTasks] = useState<
    Array<{ taskId: string; title: string; unscheduledMinutes: number; reason: string }>
  >([]);

  const [darkMode, setDarkMode] = useState(() => {
    if (typeof window === 'undefined') return false;
    return localStorage.getItem('unipilot_theme') === 'dark';
  });

  const [toasts, setToasts] = useState<ToastMessage[]>([]);

  const pushToast = useCallback((type: ToastMessage['type'], message: string) => {
    const id = `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    setToasts((prev) => [...prev, { id, type, message }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 4000);
  }, []);

  useEffect(() => {
    const root = document.documentElement;
    if (darkMode) {
      root.classList.add('dark');
      localStorage.setItem('unipilot_theme', 'dark');
    } else {
      root.classList.remove('dark');
      localStorage.setItem('unipilot_theme', 'light');
    }
  }, [darkMode]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setPaletteOpen((v) => !v);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const refresh = useCallback(
    async (semId?: string) => {
      try {
        setLoadError(null);
        const res = await api.getDashboard(semId ?? activeSemesterId);
        setData(res);
        if (res.snapshot?.semester.id) {
          setActiveSemesterId(res.snapshot.semester.id);
        }
      } catch (err) {
        const msg = err instanceof ApiError ? err.message : 'Unable to reach UniPilot backend.';
        setLoadError(msg);
      } finally {
        setLoading(false);
      }
    },
    [activeSemesterId]
  );

  useEffect(() => {
    refresh();
  }, [refresh]);

  const handleNavigate = (tab: NavTab, courseId?: string) => {
    setActiveTab(tab);
    if (courseId) setSelectedCourseId(courseId);
    setMobileMoreOpen(false);
  };

  async function runMutation<T>(
    fn: () => Promise<T>,
    successMsg: string,
    semIdOverride?: string
  ): Promise<T | null> {
    try {
      const result = await fn();
      await refresh(semIdOverride);
      pushToast('success', successMsg);
      return result;
    } catch (err) {
      const msg = err instanceof ApiError ? err.message : 'Operation failed. Please retry.';
      pushToast('error', msg);
      return null;
    }
  }

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#F7F8FC] dark:bg-[#0B1120]">
        <div className="w-full max-w-md space-y-3 rounded-2xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900">
          <div className="h-5 w-40 animate-pulse rounded bg-slate-200 dark:bg-slate-800" />
          <div className="h-4 w-64 animate-pulse rounded bg-slate-100 dark:bg-slate-800/70" />
          <div className="h-24 w-full animate-pulse rounded-xl bg-slate-100 dark:bg-slate-800/70" />
        </div>
      </div>
    );
  }

  if (loadError || !data || !data.snapshot || !data.insights) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#F7F8FC] p-6 dark:bg-[#0B1120]">
        <div className="w-full max-w-lg space-y-4">
          <ErrorBanner
            message={loadError ?? 'No semester snapshot available.'}
            onRetry={() => {
              setLoading(true);
              refresh();
            }}
          />
        </div>
      </div>
    );
  }

  const { snapshot, insights, semesters, persistence, users } = data;
  const studentUser = users.find((u) => u.role === 'student') ?? users[0];
  const activeTabMeta = NAV_ITEMS.find((n) => n.id === activeTab) ?? NAV_ITEMS[0];

  return (
    <div className="min-h-screen bg-[#F7F8FC] text-[#172033] dark:bg-[#0B1120] dark:text-slate-100">
      <div className="flex min-h-screen">
        {/* Desktop Sidebar */}
        <aside className="hidden w-60 shrink-0 flex-col border-r border-slate-200 bg-white lg:flex dark:border-slate-800 dark:bg-slate-900">
          <div className="border-b border-slate-200 px-5 py-4 dark:border-slate-800">
            <div className="font-display text-lg font-bold tracking-tight text-[#172033] dark:text-slate-100">
              UniPilot
            </div>
            <div className="mt-0.5 text-xs text-[#64748B] dark:text-slate-400">
              Academic Intelligence
            </div>
          </div>

          <nav aria-label="Primary navigation" className="flex-1 space-y-1 p-3">
            {NAV_ITEMS.map((item) => {
              const Icon = item.icon;
              const isActive = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => handleNavigate(item.id)}
                  className={`flex w-full items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-medium transition-colors whitespace-nowrap shrink-0 ${
                    isActive
                      ? 'bg-[#6155F5]/10 text-[#6155F5] dark:bg-[#6155F5]/20 dark:text-indigo-300'
                      : 'text-[#64748B] hover:bg-slate-50 hover:text-[#172033] dark:text-slate-400 dark:hover:bg-slate-800/60 dark:hover:text-slate-100'
                  }`}
                >
                  <Icon className="h-4 w-4 shrink-0" />
                  <span>{item.label}</span>
                </button>
              );
            })}
          </nav>

          <div className="border-t border-slate-200 p-4 text-xs text-[#64748B] dark:border-slate-800 dark:text-slate-400">
            <div className="font-medium text-[#172033] dark:text-slate-200">
              {demoRole === 'faculty' ? 'Dr. Elena Vance (Demo Faculty)' : studentUser?.name ?? 'Aarav Mehta'}
            </div>
            <div className="mt-0.5">
              Demo Workspace · {persistence.mode === 'supabase' ? 'Supabase' : 'Local Store'}
            </div>
          </div>
        </aside>

        {/* Main Workspace */}
        <div className="flex min-w-0 flex-1 flex-col pb-20 lg:pb-0">
          {/* 3-Zone Top Bar */}
          <header className="sticky top-0 z-30 flex items-center justify-between gap-4 border-b border-slate-200 bg-white/95 px-4 py-3 backdrop-blur-xs sm:px-6 dark:border-slate-800 dark:bg-slate-900/95">
            {/* Zone 1: Context / Semester Switcher */}
            <div className="flex min-w-0 items-center gap-3">
              <span className="font-display text-base font-bold text-[#172033] lg:hidden dark:text-slate-100 whitespace-nowrap shrink-0">
                UniPilot
              </span>
              <span className="hidden text-sm font-medium text-[#64748B] lg:inline dark:text-slate-400 whitespace-nowrap shrink-0">
                {activeTabMeta.label}
              </span>
              <span className="hidden text-slate-300 lg:inline dark:text-slate-700">/</span>
              <select
                aria-label="Switch semester"
                value={snapshot.semester.id}
                onChange={(e) => {
                  const id = e.target.value;
                  setActiveSemesterId(id);
                  setTwin(EMPTY_TWIN);
                  refresh(id);
                }}
                className="max-w-[180px] truncate rounded-lg border border-slate-200 bg-transparent px-2.5 py-1 text-xs font-medium text-[#172033] dark:border-slate-700 dark:text-slate-200"
              >
                {semesters.map((s) => (
                  <option key={s.id} value={s.id} className="dark:bg-slate-900">
                    {s.name}
                  </option>
                ))}
              </select>
            </div>

            {/* Zone 2: Quick Search & Theme */}
            <div className="hidden items-center gap-3 md:flex">
              <button
                type="button"
                onClick={() => setPaletteOpen(true)}
                className="inline-flex items-center gap-2 rounded-lg border border-slate-200 px-3 py-1.5 text-xs text-[#64748B] hover:border-slate-300 hover:text-[#172033] dark:border-slate-700 dark:text-slate-400 dark:hover:text-slate-200 whitespace-nowrap shrink-0"
              >
                <Search className="h-3.5 w-3.5" />
                <span>Quick Jump</span>
                <kbd className="font-mono-nums text-[11px] opacity-75">⌘K</kbd>
              </button>
              <button
                type="button"
                onClick={() => setDarkMode((d) => !d)}
                aria-label="Toggle color theme"
                className="rounded-lg border border-slate-200 p-1.5 text-[#64748B] hover:text-[#172033] dark:border-slate-700 dark:text-slate-400 dark:hover:text-slate-100"
              >
                {darkMode ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
              </button>
            </div>

            {/* Zone 3: Single Primary Action */}
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => setTwinOpen(true)}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#6155F5] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#5044E5] whitespace-nowrap shrink-0"
              >
                <Sliders className="h-3.5 w-3.5" />
                <span>Digital Twin</span>
              </button>
            </div>
          </header>

          {/* Main Viewport */}
          <main className="mx-auto w-full max-w-[1280px] flex-1 p-4 sm:p-6">
            {activeTab === 'overview' && (
              <OverviewView
                snapshot={snapshot}
                insights={insights}
                userName={studentUser?.name ?? 'Student'}
                onNavigate={handleNavigate}
                onOpenTwin={() => setTwinOpen(true)}
                onToggleSessionComplete={async (sessionId, nextCompleted) => {
                  await runMutation(
                    () =>
                      api.updateSession(sessionId, {
                        status: nextCompleted ? 'completed' : 'scheduled',
                      }),
                    nextCompleted ? 'Study block marked complete.' : 'Study block reopened.'
                  );
                }}
              />
            )}

            {activeTab === 'attendance' && (
              <AttendanceView
                courses={snapshot.courses}
                attendanceEvents={snapshot.attendanceEvents}
                selectedCourseId={selectedCourseId}
                onSelectCourse={(id) => setSelectedCourseId(id)}
                onRecordAttendance={async (courseId, payload) => {
                  await runMutation(
                    () => api.recordAttendance(courseId, payload),
                    payload.type === 'undo'
                      ? 'Reverted last attendance entry.'
                      : 'Attendance record saved.'
                  );
                }}
                onUpdateCourseThreshold={async (courseId, threshold) => {
                  await runMutation(
                    () => api.updateCourse(courseId, { threshold }),
                    'Attendance threshold updated.'
                  );
                }}
                onGoToSetup={() => handleNavigate('settings')}
              />
            )}

            {activeTab === 'grades' && (
              <GradeLabView
                semester={snapshot.semester}
                courses={snapshot.courses}
                assessments={snapshot.assessments}
                selectedCourseId={selectedCourseId}
                onSelectCourse={(id) => setSelectedCourseId(id)}
                onCreateAssessment={async (body) => {
                  await runMutation(() => api.createAssessment(body), 'Assessment added.');
                }}
                onUpdateAssessment={async (id, patch) => {
                  await runMutation(() => api.updateAssessment(id, patch), 'Score saved.');
                }}
                onDeleteAssessment={async (id) => {
                  await runMutation(() => api.deleteAssessment(id), 'Assessment removed.');
                }}
                onUpdateCourseTarget={async (courseId, targetScore) => {
                  await runMutation(
                    () => api.updateCourse(courseId, { target_score: targetScore }),
                    'Course target updated.'
                  );
                }}
                onGoToSetup={() => handleNavigate('settings')}
              />
            )}

            {activeTab === 'planner' && (
              <StudyPlannerView
                semester={snapshot.semester}
                courses={snapshot.courses}
                tasks={snapshot.tasks}
                sessions={snapshot.sessions}
                unscheduledTasks={unscheduledTasks}
                onGenerateSchedule={async (dailyStudyMinutes) => {
                  const res = await runMutation(
                    () =>
                      api.generatePlanner({
                        semester_id: snapshot.semester.id,
                        daily_study_minutes: dailyStudyMinutes,
                      }),
                    'Study schedule updated.'
                  );
                  if (res) setUnscheduledTasks(res.unscheduledTasks);
                }}
                onUpdateSession={async (sessionId, patch) => {
                  await runMutation(
                    () => api.updateSession(sessionId, patch),
                    'Study session updated.'
                  );
                }}
                onGoToAssignments={() => handleNavigate('assignments')}
              />
            )}

            {activeTab === 'assignments' && (
              <AssignmentsView
                semester={snapshot.semester}
                courses={snapshot.courses}
                tasks={snapshot.tasks}
                onCreateTask={async (body) => {
                  await runMutation(
                    () => api.createTask({ ...body, demo_role: demoRole }),
                    'Task added.'
                  );
                }}
                onUpdateTask={async (id, patch) => {
                  await runMutation(() => api.updateTask(id, patch), 'Task updated.');
                }}
                onDeleteTask={async (id) => {
                  await runMutation(() => api.deleteTask(id), 'Task deleted.');
                }}
                onRegenerateAfterAdd={() => handleNavigate('planner')}
              />
            )}

            {activeTab === 'resources' && (
              <ResourcesView
                semester={snapshot.semester}
                courses={snapshot.courses}
                resources={snapshot.resources}
                bookmarkedIds={snapshot.bookmarkedResourceIds}
                onCreateResource={async (body) => {
                  await runMutation(() => api.createResource(body), 'Resource saved.');
                }}
                onDeleteResource={async (id) => {
                  await runMutation(() => api.deleteResource(id), 'Resource deleted.');
                }}
                onToggleBookmark={async (resourceId) => {
                  await runMutation(() => api.toggleBookmark(resourceId), 'Bookmark updated.');
                }}
              />
            )}

            {activeTab === 'faculty' && (
              <FacultyBridgeView
                semester={snapshot.semester}
                courses={snapshot.courses}
                tickets={snapshot.tickets}
                demoRole={demoRole}
                onChangeDemoRole={setDemoRole}
                onCreateTicket={async (body) => {
                  await runMutation(() => api.createTicket(body), 'Support request submitted.');
                }}
                onUpdateTicket={async (id, patch) => {
                  await runMutation(
                    () => api.updateTicket(id, { ...patch, demo_role: demoRole }),
                    'Support ticket updated.'
                  );
                }}
                onPublishAssignment={async (body) => {
                  await runMutation(
                    () => api.createTask({ ...body, demo_role: demoRole }),
                    'Assignment published to course.'
                  );
                }}
              />
            )}

            {activeTab === 'settings' && (
              <SettingsView
                semesters={semesters}
                activeSemester={snapshot.semester}
                courses={snapshot.courses}
                persistence={persistence}
                darkMode={darkMode}
                onToggleTheme={() => setDarkMode((d) => !d)}
                onSelectSemester={(id) => {
                  setActiveSemesterId(id);
                  setTwin(EMPTY_TWIN);
                  refresh(id);
                }}
                onCreateSemester={async (body) => {
                  const res = await runMutation(
                    () => api.createSemester(body),
                    'Blank semester created.'
                  );
                  if (res?.semester.id) {
                    setActiveSemesterId(res.semester.id);
                    await refresh(res.semester.id);
                  }
                }}
                onUpdateSemester={async (id, patch) => {
                  await runMutation(() => api.updateSemester(id, patch), 'Semester updated.');
                }}
                onDeleteSemester={async (id) => {
                  const remaining = semesters.find((s) => s.id !== id);
                  await runMutation(
                    () => api.deleteSemester(id),
                    'Semester deleted.',
                    remaining?.id
                  );
                }}
                onCreateCourse={async (body) => {
                  await runMutation(() => api.createCourse(body), 'Course added.');
                }}
                onUpdateCourse={async (id, patch) => {
                  await runMutation(() => api.updateCourse(id, patch), 'Course updated.');
                }}
                onDeleteCourse={async (id) => {
                  await runMutation(() => api.deleteCourse(id), 'Course deleted.');
                }}
                onImportCsv={async (semesterId, csv) => {
                  const res = await runMutation(
                    () => api.importCoursesCsv(semesterId, csv),
                    'CSV courses imported.'
                  );
                  if (res) {
                    pushToast('info', `Imported ${res.importedCount} courses.`);
                  }
                }}
                onResetDemo={async () => {
                  const res = await runMutation(() => api.resetDemo(), 'Demo workspace restored.');
                  if (res?.snapshot.semester.id) {
                    setActiveSemesterId(res.snapshot.semester.id);
                    setTwin(EMPTY_TWIN);
                    await refresh(res.snapshot.semester.id);
                  }
                }}
              />
            )}
          </main>
        </div>
      </div>

      {/* Mobile Bottom Navigation (<= 15% height) */}
      <nav
        aria-label="Mobile navigation"
        className="fixed inset-x-0 bottom-0 z-40 flex items-center justify-around border-t border-slate-200 bg-white py-1.5 lg:hidden dark:border-slate-800 dark:bg-slate-900"
      >
        {NAV_ITEMS.slice(0, 4).map((item) => {
          const Icon = item.icon;
          const isActive = activeTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => handleNavigate(item.id)}
              className={`flex min-h-[44px] flex-col items-center justify-center gap-0.5 px-2 text-[11px] font-medium ${
                isActive ? 'text-[#6155F5]' : 'text-[#64748B] dark:text-slate-400'
              }`}
            >
              <Icon className="h-4 w-4" />
              <span>{item.label.split(' ')[0]}</span>
            </button>
          );
        })}
        <button
          type="button"
          onClick={() => setMobileMoreOpen((v) => !v)}
          className={`flex min-h-[44px] flex-col items-center justify-center gap-0.5 px-2 text-[11px] font-medium ${
            ['assignments', 'resources', 'faculty', 'settings'].includes(activeTab)
              ? 'text-[#6155F5]'
              : 'text-[#64748B] dark:text-slate-400'
          }`}
        >
          <MoreHorizontal className="h-4 w-4" />
          <span>More</span>
        </button>
      </nav>

      {/* Mobile More Menu */}
      {mobileMoreOpen && (
        <div className="fixed inset-x-0 bottom-14 z-40 border-t border-slate-200 bg-white p-3 shadow-lg lg:hidden dark:border-slate-800 dark:bg-slate-900">
          <div className="grid grid-cols-2 gap-2">
            {NAV_ITEMS.slice(4).map((item) => {
              const Icon = item.icon;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => handleNavigate(item.id)}
                  className="flex items-center gap-2 rounded-xl border border-slate-200 px-3 py-2.5 text-xs font-medium text-[#172033] dark:border-slate-800 dark:text-slate-100"
                >
                  <Icon className="h-4 w-4 text-[#6155F5]" />
                  <span>{item.label}</span>
                </button>
              );
            })}
            <button
              type="button"
              onClick={() => {
                setMobileMoreOpen(false);
                setPaletteOpen(true);
              }}
              className="flex items-center gap-2 rounded-xl border border-slate-200 px-3 py-2.5 text-xs font-medium dark:border-slate-800"
            >
              <Search className="h-4 w-4 text-[#6155F5]" />
              <span>Quick Search</span>
            </button>
            <button
              type="button"
              onClick={() => setDarkMode((d) => !d)}
              className="flex items-center gap-2 rounded-xl border border-slate-200 px-3 py-2.5 text-xs font-medium dark:border-slate-800"
            >
              {darkMode ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
              <span>{darkMode ? 'Light Mode' : 'Dark Mode'}</span>
            </button>
          </div>
        </div>
      )}

      {/* Global Digital Twin Drawer */}
      <DigitalTwinDrawer
        open={twinOpen}
        onClose={() => setTwinOpen(false)}
        semester={snapshot.semester}
        courses={snapshot.courses}
        assessments={snapshot.assessments}
        tasks={snapshot.tasks}
        sessions={snapshot.sessions}
        scenarios={snapshot.scenarios}
        twin={twin}
        onChangeTwin={setTwin}
        onResetTwin={() => setTwin(EMPTY_TWIN)}
        onSaveScenario={async (name) => {
          await runMutation(
            () =>
              api.createScenario({
                semester_id: snapshot.semester.id,
                name,
                payload_json: twin,
              }),
            `Scenario "${name}" saved.`
          );
        }}
        onLoadScenario={(scenario) => {
          setTwin(scenario.payload_json);
          pushToast('info', `Loaded scenario "${scenario.name}".`);
        }}
        onDeleteScenario={async (id) => {
          await runMutation(() => api.deleteScenario(id), 'Scenario deleted.');
        }}
      />

      {/* Command Palette */}
      <CommandPalette
        open={paletteOpen}
        onClose={() => setPaletteOpen(false)}
        courses={snapshot.courses}
        tasks={snapshot.tasks}
        onNavigate={handleNavigate}
        onOpenTwin={() => setTwinOpen(true)}
        onToggleTheme={() => setDarkMode((d) => !d)}
      />

      {/* Toasts */}
      <ToastContainer
        toasts={toasts}
        onDismiss={(id) => setToasts((prev) => prev.filter((t) => t.id !== id))}
      />
    </div>
  );
}
