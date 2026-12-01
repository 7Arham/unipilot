import React, { useState } from 'react';
import { Info, Send, UserCheck } from 'lucide-react';
import type {
  Course,
  Semester,
  SupportTicket,
  TicketCategory,
  TicketStatus,
  UserRole,
} from '../shared/types.ts';
import { EmptyState, StatusLabel } from './ui.tsx';

export function FacultyBridgeView({
  semester,
  courses,
  tickets,
  demoRole,
  onChangeDemoRole,
  onCreateTicket,
  onUpdateTicket,
  onPublishAssignment,
}: {
  semester: Semester;
  courses: Course[];
  tickets: SupportTicket[];
  demoRole: UserRole;
  onChangeDemoRole: (role: UserRole) => void;
  onCreateTicket: (body: {
    semester_id: string;
    course_id: string;
    title: string;
    description: string;
    category: TicketCategory;
  }) => Promise<void>;
  onUpdateTicket: (
    id: string,
    patch: { status?: TicketStatus; reply?: string }
  ) => Promise<void>;
  onPublishAssignment: (body: {
    semester_id: string;
    course_id: string;
    title: string;
    description: string;
    due_at: string;
    estimated_minutes: number;
    importance: number;
    source: 'faculty';
  }) => Promise<void>;
}) {
  // Student Ticket Form
  const [ticketCourseId, setTicketCourseId] = useState(courses[0]?.id ?? '');
  const [ticketTitle, setTicketTitle] = useState('');
  const [ticketCategory, setTicketCategory] = useState<TicketCategory>('concept');
  const [ticketDesc, setTicketDesc] = useState('');
  const [submittingTicket, setSubmittingTicket] = useState(false);

  // Faculty Assignment Form
  const [assignCourseId, setAssignCourseId] = useState(courses[0]?.id ?? '');
  const [assignTitle, setAssignTitle] = useState('');
  const [assignDesc, setAssignDesc] = useState('');
  const [assignDue, setAssignDue] = useState('2026-12-07T23:59');
  const [assignMins, setAssignMins] = useState(120);
  const [publishing, setPublishing] = useState(false);

  // Faculty Ticket Reply Drafts
  const [replyDrafts, setReplyDrafts] = useState<Record<string, string>>({});

  const courseMap = new Map(courses.map((c) => [c.id, c]));

  const handleSubmitTicket = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!ticketCourseId || !ticketTitle.trim() || !ticketDesc.trim()) return;
    setSubmittingTicket(true);
    try {
      await onCreateTicket({
        semester_id: semester.id,
        course_id: ticketCourseId,
        title: ticketTitle.trim(),
        description: ticketDesc.trim(),
        category: ticketCategory,
      });
      setTicketTitle('');
      setTicketDesc('');
    } finally {
      setSubmittingTicket(false);
    }
  };

  const handlePublishAssignment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!assignCourseId || !assignTitle.trim()) return;
    setPublishing(true);
    try {
      await onPublishAssignment({
        semester_id: semester.id,
        course_id: assignCourseId,
        title: assignTitle.trim(),
        description: assignDesc.trim(),
        due_at: new Date(assignDue).toISOString(),
        estimated_minutes: assignMins,
        importance: 4,
        source: 'faculty',
      });
      setAssignTitle('');
      setAssignDesc('');
    } finally {
      setPublishing(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-[#172033] dark:text-slate-100">
            Faculty Bridge
          </h1>
          <p className="text-sm text-[#64748B] dark:text-slate-400">
            Student support tickets and faculty-published course assignments with audit timestamps
          </p>
        </div>

        {/* Clearly Labeled Demo Role Switcher */}
        <div className="flex items-center gap-2 rounded-xl border border-slate-200 bg-white p-1.5 dark:border-slate-800 dark:bg-slate-900">
          <span className="inline-flex items-center gap-1.5 px-2 text-xs text-[#64748B] dark:text-slate-400">
            <UserCheck className="h-3.5 w-3.5" />
            Demo Role Simulation:
          </span>
          <button
            type="button"
            onClick={() => onChangeDemoRole('student')}
            className={`rounded-lg px-3 py-1.5 text-xs font-medium whitespace-nowrap shrink-0 ${
              demoRole === 'student'
                ? 'bg-[#6155F5] text-white'
                : 'text-[#64748B] hover:text-[#172033] dark:text-slate-300'
            }`}
          >
            Student (Aarav)
          </button>
          <button
            type="button"
            onClick={() => onChangeDemoRole('faculty')}
            className={`rounded-lg px-3 py-1.5 text-xs font-medium whitespace-nowrap shrink-0 ${
              demoRole === 'faculty'
                ? 'bg-[#6155F5] text-white'
                : 'text-[#64748B] hover:text-[#172033] dark:text-slate-300'
            }`}
          >
            Faculty (Dr. Vance)
          </button>
        </div>
      </div>

      <div className="flex items-start gap-2.5 rounded-xl border border-slate-200 bg-white px-4 py-3 text-xs text-[#64748B] dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300">
        <Info className="mt-0.5 h-4 w-4 shrink-0 text-[#6155F5]" />
        <span>
          Role switching above is a demo workflow simulation (not production SSO authentication).
          Switch to <strong>Faculty (Dr. Vance)</strong> to publish course assignments or resolve
          student support tickets.
        </span>
      </div>

      {courses.length === 0 ? (
        <EmptyState
          title="No courses available"
          description="Add courses in Semester Setup to open support requests or publish faculty assignments."
        />
      ) : (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          {/* Left Column: Role-specific action form */}
          <section className="rounded-2xl border border-slate-200 bg-white p-6 lg:col-span-5 dark:border-slate-800 dark:bg-slate-900">
            {demoRole === 'student' ? (
              <form onSubmit={handleSubmitTicket} className="space-y-4">
                <div>
                  <h2 className="text-base font-semibold text-[#172033] dark:text-slate-100">
                    Request Academic Support
                  </h2>
                  <p className="text-xs text-[#64748B] dark:text-slate-400">
                    Send an attendance, grading, or concept question to course faculty
                  </p>
                </div>

                <label className="block text-xs font-medium">
                  Course
                  <select
                    value={ticketCourseId}
                    onChange={(e) => setTicketCourseId(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
                  >
                    {courses.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.code} · {c.name}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="block text-xs font-medium">
                  Category
                  <select
                    value={ticketCategory}
                    onChange={(e) => setTicketCategory(e.target.value as TicketCategory)}
                    className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
                  >
                    <option value="attendance">Attendance</option>
                    <option value="grading">Grading</option>
                    <option value="assignment">Assignment</option>
                    <option value="concept">Concept Clarification</option>
                    <option value="other">Other</option>
                  </select>
                </label>

                <label className="block text-xs font-medium">
                  Title
                  <input
                    type="text"
                    required
                    value={ticketTitle}
                    onChange={(e) => setTicketTitle(e.target.value)}
                    placeholder="e.g. Request makeup lab credit"
                    className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
                  />
                </label>

                <label className="block text-xs font-medium">
                  Description
                  <textarea
                    required
                    rows={3}
                    value={ticketDesc}
                    onChange={(e) => setTicketDesc(e.target.value)}
                    placeholder="Provide dates, context, or specific questions..."
                    className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
                  />
                </label>

                <button
                  type="submit"
                  disabled={submittingTicket}
                  className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-[#6155F5] px-4 py-2.5 text-sm font-medium text-white hover:bg-[#5044E5] disabled:opacity-50"
                >
                  <Send className="h-4 w-4" />
                  {submittingTicket ? 'Submitting...' : 'Submit Support Request'}
                </button>
              </form>
            ) : (
              <form onSubmit={handlePublishAssignment} className="space-y-4">
                <div>
                  <h2 className="text-base font-semibold text-[#172033] dark:text-slate-100">
                    Publish Course Assignment (Faculty Simulation)
                  </h2>
                  <p className="text-xs text-[#64748B] dark:text-slate-400">
                    Published assignments immediately appear in enrolled students&apos; task feed
                  </p>
                </div>

                <label className="block text-xs font-medium">
                  Assigned Course
                  <select
                    value={assignCourseId}
                    onChange={(e) => setAssignCourseId(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
                  >
                    {courses.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.code} · {c.name}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="block text-xs font-medium">
                  Assignment Title
                  <input
                    type="text"
                    required
                    value={assignTitle}
                    onChange={(e) => setAssignTitle(e.target.value)}
                    placeholder="e.g. Problem Set 5: Virtual Memory"
                    className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
                  />
                </label>

                <label className="block text-xs font-medium">
                  Instructions
                  <textarea
                    rows={2}
                    value={assignDesc}
                    onChange={(e) => setAssignDesc(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
                  />
                </label>

                <div className="grid grid-cols-2 gap-3">
                  <label className="block text-xs font-medium">
                    Due Date
                    <input
                      type="datetime-local"
                      required
                      value={assignDue}
                      onChange={(e) => setAssignDue(e.target.value)}
                      className="mt-1 w-full rounded-lg border border-slate-200 px-2.5 py-2 font-mono-nums text-xs dark:border-slate-700 dark:bg-slate-800"
                    />
                  </label>
                  <label className="block text-xs font-medium">
                    Est. Workload (min)
                    <input
                      type="number"
                      required
                      min={15}
                      max={600}
                      value={assignMins}
                      onChange={(e) => setAssignMins(Number(e.target.value))}
                      className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 font-mono-nums text-sm dark:border-slate-700 dark:bg-slate-800"
                    />
                  </label>
                </div>

                <button
                  type="submit"
                  disabled={publishing}
                  className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-[#6155F5] px-4 py-2.5 text-sm font-medium text-white hover:bg-[#5044E5] disabled:opacity-50"
                >
                  <Send className="h-4 w-4" />
                  {publishing ? 'Publishing...' : 'Publish to Course'}
                </button>
              </form>
            )}
          </section>

          {/* Right Column: Support Tickets Queue */}
          <section className="rounded-2xl border border-slate-200 bg-white p-6 lg:col-span-7 dark:border-slate-800 dark:bg-slate-900">
            <h2 className="text-base font-semibold text-[#172033] dark:text-slate-100">
              Course Support Requests ({tickets.length})
            </h2>
            {tickets.length === 0 ? (
              <p className="py-8 text-center text-sm text-[#64748B] dark:text-slate-400">
                No support tickets filed yet.
              </p>
            ) : (
              <div className="mt-4 divide-y divide-slate-100 dark:divide-slate-800">
                {tickets.map((tkt) => {
                  const course = courseMap.get(tkt.course_id);
                  const tone =
                    tkt.status === 'resolved'
                      ? 'safe'
                      : tkt.status === 'in_progress'
                        ? 'warning'
                        : 'danger';
                  const statusLabel =
                    tkt.status === 'resolved'
                      ? 'Resolved'
                      : tkt.status === 'in_progress'
                        ? 'In progress'
                        : 'Open';
                  const draft = replyDrafts[tkt.id] ?? tkt.reply;

                  return (
                    <div key={tkt.id} className="py-4 first:pt-0 last:pb-0">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="text-xs text-[#64748B] dark:text-slate-400">
                          <span className="font-mono-nums font-semibold text-[#6155F5] dark:text-indigo-400">
                            {course?.code ?? 'Course'}
                          </span>
                          <span className="mx-1.5" aria-hidden="true">
                            ·
                          </span>
                          <span className="capitalize">{tkt.category}</span>
                          <span className="mx-1.5" aria-hidden="true">
                            ·
                          </span>
                          <span className="font-mono-nums">
                            Updated {new Date(tkt.updated_at).toLocaleString()}
                          </span>
                        </div>
                        <StatusLabel tone={tone} label={statusLabel} />
                      </div>

                      <h3 className="mt-1 text-sm font-semibold text-[#172033] dark:text-slate-100">
                        {tkt.title}
                      </h3>
                      <p className="mt-1 text-xs text-[#64748B] dark:text-slate-300">
                        {tkt.description}
                      </p>

                      {tkt.reply && (
                        <div className="mt-2.5 rounded-lg bg-slate-50 px-3 py-2 text-xs text-[#172033] dark:bg-slate-800/70 dark:text-slate-200">
                          <span className="font-semibold">Faculty reply: </span>
                          {tkt.reply}
                        </div>
                      )}

                      {demoRole === 'faculty' && (
                        <div className="mt-3 space-y-2 rounded-xl border border-slate-200 bg-slate-50/70 p-3 dark:border-slate-800 dark:bg-slate-800/40">
                          <input
                            type="text"
                            value={draft}
                            onChange={(e) =>
                              setReplyDrafts((prev) => ({ ...prev, [tkt.id]: e.target.value }))
                            }
                            placeholder="Write faculty response..."
                            className="w-full rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-900"
                          />
                          <div className="flex flex-wrap items-center gap-2">
                            {(['open', 'in_progress', 'resolved'] as const).map((nextStatus) => (
                              <button
                                key={nextStatus}
                                type="button"
                                onClick={() =>
                                  onUpdateTicket(tkt.id, {
                                    status: nextStatus,
                                    reply: draft,
                                  })
                                }
                                className={`rounded-lg border px-2.5 py-1 text-xs font-medium whitespace-nowrap shrink-0 ${
                                  tkt.status === nextStatus
                                    ? 'border-[#6155F5] bg-[#6155F5] text-white'
                                    : 'border-slate-200 bg-white text-[#172033] hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200'
                                }`}
                              >
                                Set {nextStatus === 'in_progress' ? 'In progress' : nextStatus}
                              </button>
                            ))}
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        </div>
      )}
    </div>
  );
}
