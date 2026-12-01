import type {
  Assessment,
  Course,
  DigitalTwinPayload,
  GradeScaleEntry,
  Resource,
  ResourceType,
  Scenario,
  Semester,
  SemesterSnapshot,
  StudySession,
  SupportTicket,
  Task,
  TicketCategory,
  TicketStatus,
  User,
  UserRole,
} from '../shared/types.ts';
import type { evaluateSemesterInsights } from '../shared/engine.ts';

export interface DashboardResponse {
  persistence: { mode: 'supabase' | 'local_fallback'; reason: string };
  users: User[];
  semesters: Semester[];
  snapshot: SemesterSnapshot | null;
  insights: ReturnType<typeof evaluateSemesterInsights> | null;
}

export class ApiError extends Error {
  status: number;
  details?: unknown;
  constructor(message: string, status: number, details?: unknown) {
    super(message);
    this.status = status;
    this.details = details;
  }
}

async function request<T>(url: string, options?: RequestInit): Promise<T> {
  const res = await fetch(url, {
    headers: { 'Content-Type': 'application/json', ...(options?.headers ?? {}) },
    ...options,
  });
  const text = await res.text();
  let json: Record<string, unknown> = {};
  if (text) {
    try {
      json = JSON.parse(text) as Record<string, unknown>;
    } catch {
      json = { error: text };
    }
  }
  if (!res.ok) {
    const msg =
      typeof json.error === 'string' && json.error
        ? json.error
        : `Request failed with status ${res.status}`;
    throw new ApiError(msg, res.status, json);
  }
  return json as T;
}

export const api = {
  getDashboard(semesterId?: string) {
    const q = semesterId ? `?semesterId=${encodeURIComponent(semesterId)}` : '';
    return request<DashboardResponse>(`/api/dashboard${q}`);
  },

  createSemester(body: {
    name: string;
    current_date_iso?: string;
    prior_cgpa: number;
    prior_credits: number;
    daily_study_minutes: number;
    grade_scale_json?: GradeScaleEntry[];
  }) {
    return request<{ semester: Semester }>('/api/semesters', {
      method: 'POST',
      body: JSON.stringify(body),
    });
  },

  updateSemester(
    id: string,
    body: Partial<{
      name: string;
      current_date_iso: string;
      prior_cgpa: number;
      prior_credits: number;
      daily_study_minutes: number;
      grade_scale_json: GradeScaleEntry[];
    }>
  ) {
    return request<{ semester: Semester }>(`/api/semesters/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      body: JSON.stringify(body),
    });
  },

  deleteSemester(id: string) {
    return request<{ ok: boolean }>(`/api/semesters/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    });
  },

  createCourse(body: Omit<Course, 'id'>) {
    return request<{ course: Course }>('/api/courses', {
      method: 'POST',
      body: JSON.stringify(body),
    });
  },

  updateCourse(id: string, body: Partial<Omit<Course, 'id' | 'semester_id'>>) {
    return request<{ course: Course }>(`/api/courses/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      body: JSON.stringify(body),
    });
  },

  deleteCourse(id: string) {
    return request<{ ok: boolean }>(`/api/courses/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    });
  },

  importCoursesCsv(semester_id: string, csv: string) {
    return request<{ importedCount: number; courses: Course[] }>('/api/courses/import', {
      method: 'POST',
      body: JSON.stringify({ semester_id, csv }),
    });
  },

  recordAttendance(
    courseId: string,
    body: { type: 'attend' | 'miss' | 'undo' | 'set'; held?: number; attended?: number; note?: string }
  ) {
    return request<{ course: Course }>(`/api/courses/${encodeURIComponent(courseId)}/attendance`, {
      method: 'POST',
      body: JSON.stringify(body),
    });
  },

  createAssessment(body: Omit<Assessment, 'id'>) {
    return request<{ assessment: Assessment }>('/api/assessments', {
      method: 'POST',
      body: JSON.stringify(body),
    });
  },

  updateAssessment(id: string, body: Partial<Omit<Assessment, 'id' | 'course_id'>>) {
    return request<{ assessment: Assessment }>(`/api/assessments/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      body: JSON.stringify(body),
    });
  },

  deleteAssessment(id: string) {
    return request<{ ok: boolean }>(`/api/assessments/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    });
  },

  createTask(body: {
    semester_id: string;
    course_id?: string | null;
    title: string;
    description: string;
    due_at: string;
    estimated_minutes: number;
    importance: number;
    source: 'personal' | 'faculty';
    demo_role: UserRole;
  }) {
    return request<{ task: Task }>('/api/tasks', {
      method: 'POST',
      body: JSON.stringify(body),
    });
  },

  updateTask(id: string, body: Partial<Omit<Task, 'id' | 'user_id' | 'semester_id' | 'created_at'>>) {
    return request<{ task: Task }>(`/api/tasks/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      body: JSON.stringify(body),
    });
  },

  deleteTask(id: string) {
    return request<{ ok: boolean }>(`/api/tasks/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    });
  },

  generatePlanner(body: { semester_id: string; daily_study_minutes?: number }) {
    return request<{
      sessions: StudySession[];
      unscheduledTasks: Array<{ taskId: string; title: string; unscheduledMinutes: number; reason: string }>;
      totalUnscheduledMinutes: number;
    }>('/api/planner/generate', {
      method: 'POST',
      body: JSON.stringify(body),
    });
  },

  updateSession(id: string, body: Partial<Pick<StudySession, 'start_at' | 'end_at' | 'status' | 'pinned'>>) {
    return request<{ session: StudySession; task?: Task }>(`/api/sessions/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      body: JSON.stringify(body),
    });
  },

  createResource(body: {
    semester_id: string;
    course_id?: string | null;
    title: string;
    url: string;
    type: ResourceType;
    description: string;
  }) {
    return request<{ resource: Resource }>('/api/resources', {
      method: 'POST',
      body: JSON.stringify(body),
    });
  },

  deleteResource(id: string) {
    return request<{ ok: boolean }>(`/api/resources/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    });
  },

  toggleBookmark(resource_id: string) {
    return request<{ bookmarked: boolean; resource_id: string }>('/api/bookmarks', {
      method: 'POST',
      body: JSON.stringify({ resource_id }),
    });
  },

  createTicket(body: {
    semester_id: string;
    course_id: string;
    title: string;
    description: string;
    category: TicketCategory;
  }) {
    return request<{ ticket: SupportTicket }>('/api/tickets', {
      method: 'POST',
      body: JSON.stringify(body),
    });
  },

  updateTicket(
    id: string,
    body: { status?: TicketStatus; reply?: string; demo_role: UserRole }
  ) {
    return request<{ ticket: SupportTicket }>(`/api/tickets/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      body: JSON.stringify(body),
    });
  },

  createScenario(body: { semester_id: string; name: string; payload_json: DigitalTwinPayload }) {
    return request<{ scenario: Scenario }>('/api/scenarios', {
      method: 'POST',
      body: JSON.stringify(body),
    });
  },

  deleteScenario(id: string) {
    return request<{ ok: boolean }>(`/api/scenarios/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    });
  },

  resetDemo() {
    return request<{ ok: boolean; snapshot: SemesterSnapshot }>('/api/demo/reset', {
      method: 'POST',
      body: JSON.stringify({}),
    });
  },
};
