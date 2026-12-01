import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import fs from 'node:fs/promises';
import path from 'node:path';
import { createSeedData, type AppStoreData } from './seed.ts';
import type {
  Assessment,
  AttendanceEvent,
  Course,
  Resource,
  Scenario,
  Semester,
  SemesterSnapshot,
  StudySession,
  SupportTicket,
  Task,
  User,
} from '../shared/types.ts';

export type PersistenceMode = 'supabase' | 'local_fallback';

export interface PersistenceStatus {
  mode: PersistenceMode;
  reason: string;
}

const DATA_DIR = path.resolve(process.cwd(), 'data');
const STORE_PATH = path.join(DATA_DIR, 'unipilot-store.json');

let writeQueue: Promise<unknown> = Promise.resolve();
let memoryCache: AppStoreData | null = null;
let supabaseClient: SupabaseClient | null = null;
let resolvedMode: PersistenceMode = 'local_fallback';
let modeReason = 'Running on atomic local JSON persistence (add SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY to enable Supabase PostgreSQL).';

async function ensureLocalStore(): Promise<AppStoreData> {
  if (memoryCache) return memoryCache;
  await fs.mkdir(DATA_DIR, { recursive: true });
  try {
    const raw = await fs.readFile(STORE_PATH, 'utf-8');
    memoryCache = JSON.parse(raw) as AppStoreData;
    return memoryCache;
  } catch {
    const seed = createSeedData();
    await persistLocalStore(seed);
    return seed;
  }
}

async function persistLocalStore(data: AppStoreData): Promise<void> {
  await fs.mkdir(DATA_DIR, { recursive: true });
  const tmpPath = `${STORE_PATH}.${process.pid}.${Date.now()}.tmp`;
  await fs.writeFile(tmpPath, JSON.stringify(data, null, 2), 'utf-8');
  await fs.rename(tmpPath, STORE_PATH);
  memoryCache = data;
}

function enqueue<T>(fn: () => Promise<T>): Promise<T> {
  const next = writeQueue.then(fn, fn);
  writeQueue = next.catch(() => {});
  return next;
}

async function initSupabaseIfConfigured(): Promise<void> {
  const url = process.env.SUPABASE_URL?.trim();
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();

  if (!url || !key) {
    resolvedMode = 'local_fallback';
    modeReason =
      'Running on atomic local JSON persistence (add SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY in Secrets to connect Supabase PostgreSQL).';
    supabaseClient = null;
    return;
  }

  try {
    const client = createClient(url, key, {
      auth: { persistSession: false, autoRefreshToken: false },
    });

    // Verify schema exists by probing app_users
    const { data: existingUsers, error } = await client.from('app_users').select('id').limit(1);
    if (error) {
      resolvedMode = 'local_fallback';
      modeReason = `Supabase credentials found, but schema is not initialized yet (${error.message}). Run supabase/schema.sql in Supabase SQL Editor. Using local JSON persistence meanwhile.`;
      supabaseClient = null;
      return;
    }

    supabaseClient = client;
    resolvedMode = 'supabase';
    modeReason = 'Connected to Supabase PostgreSQL.';

    // Seed Supabase if empty
    if (!existingUsers || existingUsers.length === 0) {
      await seedSupabase(client);
    }
  } catch (err) {
    resolvedMode = 'local_fallback';
    modeReason = `Supabase connection unavailable (${err instanceof Error ? err.message : 'unknown error'}). Using local JSON persistence.`;
    supabaseClient = null;
  }
}

async function seedSupabase(client: SupabaseClient): Promise<void> {
  const seed = createSeedData();
  await client.from('app_users').upsert(seed.users);
  await client.from('semesters').upsert(seed.semesters);
  await client.from('courses').upsert(seed.courses);
  await client.from('attendance_events').upsert(seed.attendanceEvents);
  await client.from('assessments').upsert(seed.assessments);
  await client.from('tasks').upsert(seed.tasks);
  await client.from('study_sessions').upsert(seed.sessions);
  await client.from('resources').upsert(seed.resources);
  await client.from('bookmarks').upsert(seed.bookmarks);
  await client.from('support_tickets').upsert(seed.tickets);
  await client.from('scenarios').upsert(seed.scenarios);
}

let initPromise: Promise<void> | null = null;
export async function initializePersistence(): Promise<PersistenceStatus> {
  if (!initPromise) {
    initPromise = (async () => {
      await ensureLocalStore();
      await initSupabaseIfConfigured();
    })();
  }
  await initPromise;
  return { mode: resolvedMode, reason: modeReason };
}

export function getPersistenceStatus(): PersistenceStatus {
  return { mode: resolvedMode, reason: modeReason };
}

export async function getUsers(): Promise<User[]> {
  await initializePersistence();
  if (supabaseClient) {
    const { data, error } = await supabaseClient.from('app_users').select('*').order('created_at');
    if (error) throw new Error(error.message);
    return (data ?? []) as User[];
  }
  const store = await ensureLocalStore();
  return store.users;
}

export async function getSemesters(userId = 'user-student-1'): Promise<Semester[]> {
  await initializePersistence();
  if (supabaseClient) {
    const { data, error } = await supabaseClient
      .from('semesters')
      .select('*')
      .eq('user_id', userId)
      .order('created_at');
    if (error) throw new Error(error.message);
    return (data ?? []) as Semester[];
  }
  const store = await ensureLocalStore();
  return store.semesters.filter((s) => s.user_id === userId);
}

export async function getSemesterSnapshot(
  semesterId: string,
  userId = 'user-student-1'
): Promise<SemesterSnapshot | null> {
  await initializePersistence();
  if (supabaseClient) {
    const { data: sem, error: semErr } = await supabaseClient
      .from('semesters')
      .select('*')
      .eq('id', semesterId)
      .maybeSingle();
    if (semErr) throw new Error(semErr.message);
    if (!sem) return null;

    const [
      { data: courses },
      { data: tasks },
      { data: sessions },
      { data: resources },
      { data: bookmarks },
      { data: tickets },
      { data: scenarios },
    ] = await Promise.all([
      supabaseClient.from('courses').select('*').eq('semester_id', semesterId).order('code'),
      supabaseClient.from('tasks').select('*').eq('semester_id', semesterId).order('due_at'),
      supabaseClient.from('study_sessions').select('*').eq('semester_id', semesterId).order('start_at'),
      supabaseClient.from('resources').select('*').eq('semester_id', semesterId).order('created_at'),
      supabaseClient.from('bookmarks').select('*').eq('user_id', userId),
      supabaseClient.from('support_tickets').select('*').eq('semester_id', semesterId).order('updated_at', { ascending: false }),
      supabaseClient.from('scenarios').select('*').eq('semester_id', semesterId).order('created_at', { ascending: false }),
    ]);

    const courseIds = ((courses ?? []) as Course[]).map((c) => c.id);
    let assessments: Assessment[] = [];
    let attendanceEvents: AttendanceEvent[] = [];
    if (courseIds.length > 0) {
      const [{ data: assData }, { data: evData }] = await Promise.all([
        supabaseClient.from('assessments').select('*').in('course_id', courseIds).order('due_at'),
        supabaseClient.from('attendance_events').select('*').in('course_id', courseIds).order('created_at', { ascending: false }),
      ]);
      assessments = (assData ?? []) as Assessment[];
      attendanceEvents = (evData ?? []) as AttendanceEvent[];
    }

    return {
      semester: sem as Semester,
      courses: (courses ?? []) as Course[],
      attendanceEvents,
      assessments,
      tasks: (tasks ?? []) as Task[],
      sessions: (sessions ?? []) as StudySession[],
      resources: (resources ?? []) as Resource[],
      bookmarkedResourceIds: ((bookmarks ?? []) as Array<{ resource_id: string }>).map(
        (b) => b.resource_id
      ),
      tickets: (tickets ?? []) as SupportTicket[],
      scenarios: (scenarios ?? []) as Scenario[],
    };
  }

  const store = await ensureLocalStore();
  const semester = store.semesters.find((s) => s.id === semesterId);
  if (!semester) return null;

  const courses = store.courses.filter((c) => c.semester_id === semesterId);
  const courseIds = new Set(courses.map((c) => c.id));
  const attendanceEvents = store.attendanceEvents
    .filter((e) => courseIds.has(e.course_id))
    .sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime());
  const assessments = store.assessments
    .filter((a) => courseIds.has(a.course_id))
    .sort((a, b) => new Date(a.due_at).getTime() - new Date(b.due_at).getTime());
  const tasks = store.tasks
    .filter((t) => t.semester_id === semesterId)
    .sort((a, b) => new Date(a.due_at).getTime() - new Date(b.due_at).getTime());
  const sessions = store.sessions
    .filter((s) => s.semester_id === semesterId)
    .sort((a, b) => new Date(a.start_at).getTime() - new Date(b.start_at).getTime());
  const resources = store.resources.filter((r) => r.semester_id === semesterId);
  const bookmarkedResourceIds = store.bookmarks
    .filter((b) => b.user_id === userId)
    .map((b) => b.resource_id);
  const tickets = store.tickets
    .filter((t) => t.semester_id === semesterId)
    .sort((a, b) => new Date(b.updated_at).getTime() - new Date(a.updated_at).getTime());
  const scenarios = store.scenarios
    .filter((s) => s.semester_id === semesterId)
    .sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime());

  return {
    semester,
    courses,
    attendanceEvents,
    assessments,
    tasks,
    sessions,
    resources,
    bookmarkedResourceIds,
    tickets,
    scenarios,
  };
}

export async function createSemester(sem: Semester): Promise<Semester> {
  return enqueue(async () => {
    await initializePersistence();
    if (supabaseClient) {
      const { data, error } = await supabaseClient.from('semesters').insert(sem).select().single();
      if (error) throw new Error(error.message);
      return data as Semester;
    }
    const store = await ensureLocalStore();
    const updated: AppStoreData = { ...store, semesters: [...store.semesters, sem] };
    await persistLocalStore(updated);
    return sem;
  });
}

export async function updateSemester(
  id: string,
  patch: Partial<Omit<Semester, 'id' | 'user_id' | 'created_at'>>
): Promise<Semester | null> {
  return enqueue(async () => {
    await initializePersistence();
    if (supabaseClient) {
      const { data, error } = await supabaseClient
        .from('semesters')
        .update(patch)
        .eq('id', id)
        .select()
        .maybeSingle();
      if (error) throw new Error(error.message);
      return (data ?? null) as Semester | null;
    }
    const store = await ensureLocalStore();
    const idx = store.semesters.findIndex((s) => s.id === id);
    if (idx === -1) return null;
    const updatedSem = { ...store.semesters[idx], ...patch };
    const semesters = [...store.semesters];
    semesters[idx] = updatedSem;
    await persistLocalStore({ ...store, semesters });
    return updatedSem;
  });
}

export async function deleteSemester(id: string): Promise<boolean> {
  return enqueue(async () => {
    await initializePersistence();
    if (supabaseClient) {
      const { error, count } = await supabaseClient
        .from('semesters')
        .delete({ count: 'exact' })
        .eq('id', id);
      if (error) throw new Error(error.message);
      return (count ?? 0) > 0;
    }
    const store = await ensureLocalStore();
    if (!store.semesters.some((s) => s.id === id)) return false;
    const removedCourseIds = new Set(
      store.courses.filter((c) => c.semester_id === id).map((c) => c.id)
    );
    await persistLocalStore({
      ...store,
      semesters: store.semesters.filter((s) => s.id !== id),
      courses: store.courses.filter((c) => c.semester_id !== id),
      attendanceEvents: store.attendanceEvents.filter((e) => !removedCourseIds.has(e.course_id)),
      assessments: store.assessments.filter((a) => !removedCourseIds.has(a.course_id)),
      tasks: store.tasks.filter((t) => t.semester_id !== id),
      sessions: store.sessions.filter((s) => s.semester_id !== id),
      resources: store.resources.filter((r) => r.semester_id !== id),
      tickets: store.tickets.filter((t) => t.semester_id !== id),
      scenarios: store.scenarios.filter((s) => s.semester_id !== id),
    });
    return true;
  });
}

export async function getCoursesBySemester(semesterId: string): Promise<Course[]> {
  await initializePersistence();
  if (supabaseClient) {
    const { data, error } = await supabaseClient
      .from('courses')
      .select('*')
      .eq('semester_id', semesterId)
      .order('code');
    if (error) throw new Error(error.message);
    return (data ?? []) as Course[];
  }
  const store = await ensureLocalStore();
  return store.courses.filter((c) => c.semester_id === semesterId);
}

export async function createCoursesBatch(courses: Course[]): Promise<Course[]> {
  return enqueue(async () => {
    await initializePersistence();
    if (supabaseClient) {
      const { data, error } = await supabaseClient.from('courses').insert(courses).select();
      if (error) throw new Error(error.message);
      return (data ?? []) as Course[];
    }
    const store = await ensureLocalStore();
    for (const c of courses) {
      const conflict = store.courses.some(
        (x) => x.semester_id === c.semester_id && x.code.toUpperCase() === c.code.toUpperCase()
      );
      if (conflict) {
        const err = new Error(`Course code ${c.code} already exists in this semester.`);
        (err as Error & { statusCode?: number }).statusCode = 409;
        throw err;
      }
    }
    await persistLocalStore({ ...store, courses: [...store.courses, ...courses] });
    return courses;
  });
}

export async function updateCourse(
  id: string,
  patch: Partial<Omit<Course, 'id' | 'semester_id'>>
): Promise<Course | null> {
  return enqueue(async () => {
    await initializePersistence();
    if (supabaseClient) {
      const { data, error } = await supabaseClient
        .from('courses')
        .update(patch)
        .eq('id', id)
        .select()
        .maybeSingle();
      if (error) throw new Error(error.message);
      return (data ?? null) as Course | null;
    }
    const store = await ensureLocalStore();
    const idx = store.courses.findIndex((c) => c.id === id);
    if (idx === -1) return null;
    const current = store.courses[idx];
    const next = { ...current, ...patch };
    if (patch.code && patch.code.toUpperCase() !== current.code.toUpperCase()) {
      const conflict = store.courses.some(
        (x) => x.id !== id && x.semester_id === current.semester_id && x.code.toUpperCase() === patch.code!.toUpperCase()
      );
      if (conflict) {
        const err = new Error(`Course code ${patch.code} already exists in this semester.`);
        (err as Error & { statusCode?: number }).statusCode = 409;
        throw err;
      }
    }
    const courses = [...store.courses];
    courses[idx] = next;
    await persistLocalStore({ ...store, courses });
    return next;
  });
}

export async function deleteCourse(id: string): Promise<boolean> {
  return enqueue(async () => {
    await initializePersistence();
    if (supabaseClient) {
      const { error, count } = await supabaseClient
        .from('courses')
        .delete({ count: 'exact' })
        .eq('id', id);
      if (error) throw new Error(error.message);
      return (count ?? 0) > 0;
    }
    const store = await ensureLocalStore();
    if (!store.courses.some((c) => c.id === id)) return false;
    await persistLocalStore({
      ...store,
      courses: store.courses.filter((c) => c.id !== id),
      attendanceEvents: store.attendanceEvents.filter((e) => e.course_id !== id),
      assessments: store.assessments.filter((a) => a.course_id !== id),
      tasks: store.tasks.map((t) => (t.course_id === id ? { ...t, course_id: null } : t)),
      resources: store.resources.map((r) => (r.course_id === id ? { ...r, course_id: null } : r)),
      tickets: store.tickets.filter((t) => t.course_id !== id),
    });
    return true;
  });
}

export async function recordAttendanceAction(
  courseId: string,
  action: { type: 'attend' | 'miss' | 'undo' | 'set'; held?: number; attended?: number; note?: string }
): Promise<{ course: Course; event?: AttendanceEvent } | null> {
  return enqueue(async () => {
    await initializePersistence();
    const applyUpdate = (
      course: Course,
      latestEvent: AttendanceEvent | undefined
    ): {
      nextHeld: number;
      nextAttended: number;
      newEvent?: AttendanceEvent;
      undoEventId?: string;
    } => {
      if (action.type === 'attend') {
        const newEvent: AttendanceEvent = {
          id: `att-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          course_id: courseId,
          delta_held: 1,
          delta_attended: 1,
          note: action.note || 'Logged attended class',
          created_at: new Date().toISOString(),
        };
        return {
          nextHeld: course.held + 1,
          nextAttended: course.attended + 1,
          newEvent,
        };
      }
      if (action.type === 'miss') {
        const newEvent: AttendanceEvent = {
          id: `att-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          course_id: courseId,
          delta_held: 1,
          delta_attended: 0,
          note: action.note || 'Logged missed class',
          created_at: new Date().toISOString(),
        };
        return {
          nextHeld: course.held + 1,
          nextAttended: course.attended,
          newEvent,
        };
      }
      if (action.type === 'undo') {
        if (!latestEvent) {
          const err = new Error('No recent attendance event to undo.');
          (err as Error & { statusCode?: number }).statusCode = 400;
          throw err;
        }
        const nextHeld = course.held - latestEvent.delta_held;
        const nextAttended = course.attended - latestEvent.delta_attended;
        if (nextHeld < 0 || nextAttended < 0 || nextAttended > nextHeld) {
          const err = new Error('Cannot undo event because it would invalidate attendance bounds.');
          (err as Error & { statusCode?: number }).statusCode = 400;
          throw err;
        }
        return {
          nextHeld,
          nextAttended,
          undoEventId: latestEvent.id,
        };
      }
      // action.type === 'set'
      const h = action.held ?? course.held;
      const a = action.attended ?? course.attended;
      if (!Number.isInteger(h) || !Number.isInteger(a) || h < 0 || a < 0 || a > h) {
        const err = new Error('Invalid attendance counts: require integers with 0 <= attended <= held.');
        (err as Error & { statusCode?: number }).statusCode = 400;
        throw err;
      }
      const newEvent: AttendanceEvent = {
        id: `att-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        course_id: courseId,
        delta_held: h - course.held,
        delta_attended: a - course.attended,
        note: action.note || `Adjusted counts to ${a}/${h}`,
        created_at: new Date().toISOString(),
      };
      return { nextHeld: h, nextAttended: a, newEvent };
    };

    if (supabaseClient) {
      const { data: course } = await supabaseClient
        .from('courses')
        .select('*')
        .eq('id', courseId)
        .maybeSingle();
      if (!course) return null;

      const { data: events } = await supabaseClient
        .from('attendance_events')
        .select('*')
        .eq('course_id', courseId)
        .order('created_at', { ascending: false })
        .limit(1);

      const res = applyUpdate(course as Course, events?.[0] as AttendanceEvent | undefined);
      const { data: updatedCourse, error: upErr } = await supabaseClient
        .from('courses')
        .update({ held: res.nextHeld, attended: res.nextAttended })
        .eq('id', courseId)
        .select()
        .single();
      if (upErr) throw new Error(upErr.message);

      if (res.undoEventId) {
        await supabaseClient.from('attendance_events').delete().eq('id', res.undoEventId);
      } else if (res.newEvent) {
        await supabaseClient.from('attendance_events').insert(res.newEvent);
      }
      return { course: updatedCourse as Course, event: res.newEvent };
    }

    const store = await ensureLocalStore();
    const idx = store.courses.findIndex((c) => c.id === courseId);
    if (idx === -1) return null;

    const latestEvent = store.attendanceEvents
      .filter((e) => e.course_id === courseId)
      .sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime())[0];

    const res = applyUpdate(store.courses[idx], latestEvent);
    const updatedCourse: Course = {
      ...store.courses[idx],
      held: res.nextHeld,
      attended: res.nextAttended,
    };
    const courses = [...store.courses];
    courses[idx] = updatedCourse;

    let attendanceEvents = store.attendanceEvents;
    if (res.undoEventId) {
      attendanceEvents = attendanceEvents.filter((e) => e.id !== res.undoEventId);
    } else if (res.newEvent) {
      attendanceEvents = [res.newEvent, ...attendanceEvents];
    }

    await persistLocalStore({ ...store, courses, attendanceEvents });
    return { course: updatedCourse, event: res.newEvent };
  });
}

export async function createAssessment(ass: Assessment): Promise<Assessment> {
  return enqueue(async () => {
    await initializePersistence();
    if (supabaseClient) {
      const { data, error } = await supabaseClient.from('assessments').insert(ass).select().single();
      if (error) throw new Error(error.message);
      return data as Assessment;
    }
    const store = await ensureLocalStore();
    await persistLocalStore({ ...store, assessments: [...store.assessments, ass] });
    return ass;
  });
}

export async function updateAssessment(
  id: string,
  patch: Partial<Omit<Assessment, 'id' | 'course_id'>>
): Promise<Assessment | null> {
  return enqueue(async () => {
    await initializePersistence();
    if (supabaseClient) {
      const { data: existing } = await supabaseClient
        .from('assessments')
        .select('*')
        .eq('id', id)
        .maybeSingle();
      if (!existing) return null;
      const maxScore = patch.max_score ?? (existing as Assessment).max_score;
      if (patch.actual_score !== undefined && patch.actual_score !== null && (patch.actual_score < 0 || patch.actual_score > maxScore)) {
        const err = new Error(`Actual score must be between 0 and ${maxScore}.`);
        (err as Error & { statusCode?: number }).statusCode = 400;
        throw err;
      }
      if (patch.predicted_score !== undefined && patch.predicted_score !== null && (patch.predicted_score < 0 || patch.predicted_score > maxScore)) {
        const err = new Error(`Predicted score must be between 0 and ${maxScore}.`);
        (err as Error & { statusCode?: number }).statusCode = 400;
        throw err;
      }
      const { data, error } = await supabaseClient
        .from('assessments')
        .update(patch)
        .eq('id', id)
        .select()
        .single();
      if (error) throw new Error(error.message);
      return data as Assessment;
    }

    const store = await ensureLocalStore();
    const idx = store.assessments.findIndex((a) => a.id === id);
    if (idx === -1) return null;
    const next = { ...store.assessments[idx], ...patch };
    if (next.actual_score !== null && (next.actual_score < 0 || next.actual_score > next.max_score)) {
      const err = new Error(`Actual score must be between 0 and ${next.max_score}.`);
      (err as Error & { statusCode?: number }).statusCode = 400;
      throw err;
    }
    if (next.predicted_score !== null && (next.predicted_score < 0 || next.predicted_score > next.max_score)) {
      const err = new Error(`Predicted score must be between 0 and ${next.max_score}.`);
      (err as Error & { statusCode?: number }).statusCode = 400;
      throw err;
    }
    const assessments = [...store.assessments];
    assessments[idx] = next;
    await persistLocalStore({ ...store, assessments });
    return next;
  });
}

export async function deleteAssessment(id: string): Promise<boolean> {
  return enqueue(async () => {
    await initializePersistence();
    if (supabaseClient) {
      const { error, count } = await supabaseClient
        .from('assessments')
        .delete({ count: 'exact' })
        .eq('id', id);
      if (error) throw new Error(error.message);
      return (count ?? 0) > 0;
    }
    const store = await ensureLocalStore();
    if (!store.assessments.some((a) => a.id === id)) return false;
    await persistLocalStore({
      ...store,
      assessments: store.assessments.filter((a) => a.id !== id),
    });
    return true;
  });
}

export async function createTask(task: Task): Promise<Task> {
  return enqueue(async () => {
    await initializePersistence();
    if (supabaseClient) {
      const { data, error } = await supabaseClient.from('tasks').insert(task).select().single();
      if (error) throw new Error(error.message);
      return data as Task;
    }
    const store = await ensureLocalStore();
    await persistLocalStore({ ...store, tasks: [...store.tasks, task] });
    return task;
  });
}

export async function updateTask(
  id: string,
  patch: Partial<Omit<Task, 'id' | 'user_id' | 'semester_id' | 'created_at'>>
): Promise<Task | null> {
  return enqueue(async () => {
    await initializePersistence();
    if (supabaseClient) {
      const { data, error } = await supabaseClient
        .from('tasks')
        .update(patch)
        .eq('id', id)
        .select()
        .maybeSingle();
      if (error) throw new Error(error.message);
      return (data ?? null) as Task | null;
    }
    const store = await ensureLocalStore();
    const idx = store.tasks.findIndex((t) => t.id === id);
    if (idx === -1) return null;
    const next = { ...store.tasks[idx], ...patch };
    const tasks = [...store.tasks];
    tasks[idx] = next;
    await persistLocalStore({ ...store, tasks });
    return next;
  });
}

export async function deleteTask(id: string): Promise<boolean> {
  return enqueue(async () => {
    await initializePersistence();
    if (supabaseClient) {
      const { error, count } = await supabaseClient
        .from('tasks')
        .delete({ count: 'exact' })
        .eq('id', id);
      if (error) throw new Error(error.message);
      return (count ?? 0) > 0;
    }
    const store = await ensureLocalStore();
    if (!store.tasks.some((t) => t.id === id)) return false;
    await persistLocalStore({
      ...store,
      tasks: store.tasks.filter((t) => t.id !== id),
      sessions: store.sessions.filter((s) => s.task_id !== id),
    });
    return true;
  });
}

export async function replaceUnpinnedSessionsForSemester(
  semesterId: string,
  generatedSessions: StudySession[]
): Promise<StudySession[]> {
  return enqueue(async () => {
    await initializePersistence();
    if (supabaseClient) {
      await supabaseClient
        .from('study_sessions')
        .delete()
        .eq('semester_id', semesterId)
        .neq('status', 'completed')
        .eq('pinned', false);

      if (generatedSessions.length > 0) {
        const { error } = await supabaseClient.from('study_sessions').insert(generatedSessions);
        if (error) throw new Error(error.message);
      }

      const { data } = await supabaseClient
        .from('study_sessions')
        .select('*')
        .eq('semester_id', semesterId)
        .order('start_at');
      return (data ?? []) as StudySession[];
    }

    const store = await ensureLocalStore();
    const kept = store.sessions.filter(
      (s) => s.semester_id !== semesterId || s.status === 'completed' || s.pinned
    );
    const updatedSessions = [...kept, ...generatedSessions].sort(
      (a, b) => new Date(a.start_at).getTime() - new Date(b.start_at).getTime()
    );
    await persistLocalStore({ ...store, sessions: updatedSessions });
    return updatedSessions.filter((s) => s.semester_id === semesterId);
  });
}

export async function updateStudySession(
  id: string,
  patch: Partial<Omit<StudySession, 'id' | 'user_id' | 'semester_id'>>
): Promise<{ session: StudySession; task?: Task } | null> {
  return enqueue(async () => {
    await initializePersistence();

    const computeTaskDelta = (prev: StudySession, next: StudySession, task: Task | undefined) => {
      if (!task) return undefined;
      const durationMins = Math.max(
        0,
        Math.round((new Date(next.end_at).getTime() - new Date(next.start_at).getTime()) / 60000)
      );
      // Idempotent guard: only subtract once when transitioning into completed
      if (prev.status !== 'completed' && next.status === 'completed') {
        const nextRemaining = Math.max(0, task.remaining_minutes - durationMins);
        return {
          ...task,
          remaining_minutes: nextRemaining,
          status: nextRemaining === 0 ? ('completed' as const) : ('in_progress' as const),
        };
      }
      // If un-completing a session, restore its minutes cleanly
      if (prev.status === 'completed' && next.status !== 'completed') {
        const nextRemaining = Math.min(task.estimated_minutes, task.remaining_minutes + durationMins);
        return {
          ...task,
          remaining_minutes: nextRemaining,
          status: nextRemaining === 0 ? ('completed' as const) : ('in_progress' as const),
        };
      }
      return undefined;
    };

    if (supabaseClient) {
      const { data: prev } = await supabaseClient
        .from('study_sessions')
        .select('*')
        .eq('id', id)
        .maybeSingle();
      if (!prev) return null;

      const prevSession = prev as StudySession;
      const nextSession: StudySession = { ...prevSession, ...patch };
      const { data: updatedSession, error } = await supabaseClient
        .from('study_sessions')
        .update(patch)
        .eq('id', id)
        .select()
        .single();
      if (error) throw new Error(error.message);

      let updatedTask: Task | undefined;
      if (patch.status && patch.status !== prevSession.status) {
        const { data: taskRow } = await supabaseClient
          .from('tasks')
          .select('*')
          .eq('id', prevSession.task_id)
          .maybeSingle();
        if (taskRow) {
          const nextTask = computeTaskDelta(prevSession, nextSession, taskRow as Task);
          if (nextTask) {
            const { data: savedTask } = await supabaseClient
              .from('tasks')
              .update({
                remaining_minutes: nextTask.remaining_minutes,
                status: nextTask.status,
              })
              .eq('id', nextTask.id)
              .select()
              .single();
            updatedTask = (savedTask ?? nextTask) as Task;
          }
        }
      }
      return { session: updatedSession as StudySession, task: updatedTask };
    }

    const store = await ensureLocalStore();
    const idx = store.sessions.findIndex((s) => s.id === id);
    if (idx === -1) return null;

    const prevSession = store.sessions[idx];
    const nextSession: StudySession = { ...prevSession, ...patch };
    const sessions = [...store.sessions];
    sessions[idx] = nextSession;

    let tasks = store.tasks;
    let updatedTask: Task | undefined;
    const tIdx = store.tasks.findIndex((t) => t.id === prevSession.task_id);
    if (tIdx !== -1 && patch.status && patch.status !== prevSession.status) {
      const nextTask = computeTaskDelta(prevSession, nextSession, store.tasks[tIdx]);
      if (nextTask) {
        tasks = [...store.tasks];
        tasks[tIdx] = nextTask;
        updatedTask = nextTask;
      }
    }

    await persistLocalStore({ ...store, sessions, tasks });
    return { session: nextSession, task: updatedTask };
  });
}

export async function createResource(resource: Resource): Promise<Resource> {
  return enqueue(async () => {
    await initializePersistence();
    if (supabaseClient) {
      const { data, error } = await supabaseClient.from('resources').insert(resource).select().single();
      if (error) throw new Error(error.message);
      return data as Resource;
    }
    const store = await ensureLocalStore();
    await persistLocalStore({ ...store, resources: [...store.resources, resource] });
    return resource;
  });
}

export async function deleteResource(id: string): Promise<boolean> {
  return enqueue(async () => {
    await initializePersistence();
    if (supabaseClient) {
      const { error, count } = await supabaseClient
        .from('resources')
        .delete({ count: 'exact' })
        .eq('id', id);
      if (error) throw new Error(error.message);
      return (count ?? 0) > 0;
    }
    const store = await ensureLocalStore();
    if (!store.resources.some((r) => r.id === id)) return false;
    await persistLocalStore({
      ...store,
      resources: store.resources.filter((r) => r.id !== id),
      bookmarks: store.bookmarks.filter((b) => b.resource_id !== id),
    });
    return true;
  });
}

export async function toggleBookmark(userId: string, resourceId: string): Promise<boolean> {
  return enqueue(async () => {
    await initializePersistence();
    if (supabaseClient) {
      const { data: existing } = await supabaseClient
        .from('bookmarks')
        .select('*')
        .eq('user_id', userId)
        .eq('resource_id', resourceId)
        .maybeSingle();
      if (existing) {
        await supabaseClient
          .from('bookmarks')
          .delete()
          .eq('user_id', userId)
          .eq('resource_id', resourceId);
        return false;
      }
      await supabaseClient.from('bookmarks').insert({ user_id: userId, resource_id: resourceId });
      return true;
    }

    const store = await ensureLocalStore();
    const exists = store.bookmarks.some(
      (b) => b.user_id === userId && b.resource_id === resourceId
    );
    const bookmarks = exists
      ? store.bookmarks.filter((b) => !(b.user_id === userId && b.resource_id === resourceId))
      : [...store.bookmarks, { user_id: userId, resource_id: resourceId }];
    await persistLocalStore({ ...store, bookmarks });
    return !exists;
  });
}

export async function createTicket(ticket: SupportTicket): Promise<SupportTicket> {
  return enqueue(async () => {
    await initializePersistence();
    if (supabaseClient) {
      const { data, error } = await supabaseClient.from('support_tickets').insert(ticket).select().single();
      if (error) throw new Error(error.message);
      return data as SupportTicket;
    }
    const store = await ensureLocalStore();
    await persistLocalStore({ ...store, tickets: [ticket, ...store.tickets] });
    return ticket;
  });
}

export async function updateTicket(
  id: string,
  patch: Partial<Pick<SupportTicket, 'status' | 'reply' | 'updated_at'>>
): Promise<SupportTicket | null> {
  return enqueue(async () => {
    await initializePersistence();
    const nextPatch = { ...patch, updated_at: new Date().toISOString() };
    if (supabaseClient) {
      const { data, error } = await supabaseClient
        .from('support_tickets')
        .update(nextPatch)
        .eq('id', id)
        .select()
        .maybeSingle();
      if (error) throw new Error(error.message);
      return (data ?? null) as SupportTicket | null;
    }
    const store = await ensureLocalStore();
    const idx = store.tickets.findIndex((t) => t.id === id);
    if (idx === -1) return null;
    const next = { ...store.tickets[idx], ...nextPatch };
    const tickets = [...store.tickets];
    tickets[idx] = next;
    await persistLocalStore({ ...store, tickets });
    return next;
  });
}

export async function createScenario(scenario: Scenario): Promise<Scenario> {
  return enqueue(async () => {
    await initializePersistence();
    if (supabaseClient) {
      const { data, error } = await supabaseClient.from('scenarios').insert(scenario).select().single();
      if (error) throw new Error(error.message);
      return data as Scenario;
    }
    const store = await ensureLocalStore();
    await persistLocalStore({ ...store, scenarios: [scenario, ...store.scenarios] });
    return scenario;
  });
}

export async function deleteScenario(id: string): Promise<boolean> {
  return enqueue(async () => {
    await initializePersistence();
    if (supabaseClient) {
      const { error, count } = await supabaseClient
        .from('scenarios')
        .delete({ count: 'exact' })
        .eq('id', id);
      if (error) throw new Error(error.message);
      return (count ?? 0) > 0;
    }
    const store = await ensureLocalStore();
    if (!store.scenarios.some((s) => s.id === id)) return false;
    await persistLocalStore({
      ...store,
      scenarios: store.scenarios.filter((s) => s.id !== id),
    });
    return true;
  });
}

export async function resetDemoData(): Promise<SemesterSnapshot> {
  return enqueue(async () => {
    await initializePersistence();
    const seed = createSeedData();
    if (supabaseClient) {
      // Clear tables in reverse FK order and re-seed
      await supabaseClient.from('scenarios').delete().neq('id', '');
      await supabaseClient.from('support_tickets').delete().neq('id', '');
      await supabaseClient.from('bookmarks').delete().neq('user_id', '');
      await supabaseClient.from('resources').delete().neq('id', '');
      await supabaseClient.from('study_sessions').delete().neq('id', '');
      await supabaseClient.from('tasks').delete().neq('id', '');
      await supabaseClient.from('assessments').delete().neq('id', '');
      await supabaseClient.from('attendance_events').delete().neq('id', '');
      await supabaseClient.from('courses').delete().neq('id', '');
      await supabaseClient.from('semesters').delete().neq('id', '');
      await seedSupabase(supabaseClient);
    } else {
      await persistLocalStore(seed);
    }
    const snap = await getSemesterSnapshot(seed.semesters[0].id, seed.users[0].id);
    if (!snap) throw new Error('Failed to re-seed demo semester.');
    return snap;
  });
}
