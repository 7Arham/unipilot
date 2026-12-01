import express, { type Request, type Response, type NextFunction } from 'express';
import fs from 'node:fs/promises';
import path from 'node:path';
import JSZip from 'jszip';
import { z } from 'zod';
import {
  buildIcsCalendar,
  DEFAULT_10_POINT_SCALE,
  evaluateSemesterInsights,
  generateStudySchedule,
  isValidHttpUrl,
  parseCourseCsv,
} from '../shared/engine.ts';
import type { Course } from '../shared/types.ts';
import * as db from './db.ts';

function uid(prefix: string): string {
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
}

const gradeScaleItemSchema = z.object({
  letter: z.string().min(1).max(6),
  minPercentage: z.number().min(0).max(100),
  points: z.number().min(0).max(10),
});

const createSemesterSchema = z.object({
  name: z.string().trim().min(1, 'Semester name is required').max(100),
  current_date_iso: z.string().datetime().optional(),
  prior_cgpa: z.number().min(0).max(10).default(0),
  prior_credits: z.number().int().min(0).max(500).default(0),
  daily_study_minutes: z.number().int().min(30).max(720).default(180),
  grade_scale_json: z.array(gradeScaleItemSchema).min(2).optional(),
});

const updateSemesterSchema = createSemesterSchema.partial();

const courseBodySchema = z
  .object({
    semester_id: z.string().min(1),
    code: z.string().trim().min(1, 'Course code is required').max(20),
    name: z.string().trim().min(1, 'Course name is required').max(120),
    credits: z.number().positive('Credits must be positive').max(20),
    is_pass_fail: z.boolean().default(false),
    held: z.number().int().min(0),
    attended: z.number().int().min(0),
    threshold: z.number().gt(0).lte(1).default(0.75),
    mastery: z.number().int().min(0).max(100).default(70),
    target_score: z.number().min(0).max(100).default(80),
    remaining_classes: z.number().int().min(0).max(200).default(12),
    next_class_at: z.string().nullable().optional(),
    instructor: z.string().trim().min(1).max(80).default('Dr. Elena Vance'),
  })
  .refine((d) => d.attended <= d.held, {
    message: 'Attended classes cannot exceed held classes.',
    path: ['attended'],
  });

const updateCourseSchema = z
  .object({
    code: z.string().trim().min(1).max(20).optional(),
    name: z.string().trim().min(1).max(120).optional(),
    credits: z.number().positive().max(20).optional(),
    is_pass_fail: z.boolean().optional(),
    held: z.number().int().min(0).optional(),
    attended: z.number().int().min(0).optional(),
    threshold: z.number().gt(0).lte(1).optional(),
    mastery: z.number().int().min(0).max(100).optional(),
    target_score: z.number().min(0).max(100).optional(),
    remaining_classes: z.number().int().min(0).max(200).optional(),
    next_class_at: z.string().nullable().optional(),
    instructor: z.string().trim().min(1).max(80).optional(),
  })
  .refine(
    (d) => (d.held !== undefined && d.attended !== undefined ? d.attended <= d.held : true),
    { message: 'Attended classes cannot exceed held classes.', path: ['attended'] }
  );

const attendanceActionSchema = z.object({
  type: z.enum(['attend', 'miss', 'undo', 'set']),
  held: z.number().int().min(0).optional(),
  attended: z.number().int().min(0).optional(),
  note: z.string().max(200).optional(),
});

const createAssessmentSchema = z
  .object({
    course_id: z.string().min(1),
    title: z.string().trim().min(1).max(120),
    max_score: z.number().positive().max(1000),
    weight: z.number().gt(0).lte(1),
    actual_score: z.number().min(0).nullable().optional(),
    predicted_score: z.number().min(0).nullable().optional(),
    due_at: z.string().min(1),
  })
  .refine((d) => (d.actual_score == null ? true : d.actual_score <= d.max_score), {
    message: 'Actual score cannot exceed max score.',
    path: ['actual_score'],
  })
  .refine((d) => (d.predicted_score == null ? true : d.predicted_score <= d.max_score), {
    message: 'Predicted score cannot exceed max score.',
    path: ['predicted_score'],
  });

const updateAssessmentSchema = z.object({
  title: z.string().trim().min(1).max(120).optional(),
  max_score: z.number().positive().max(1000).optional(),
  weight: z.number().gt(0).lte(1).optional(),
  actual_score: z.number().min(0).nullable().optional(),
  predicted_score: z.number().min(0).nullable().optional(),
  due_at: z.string().min(1).optional(),
});

const createTaskSchema = z.object({
  semester_id: z.string().min(1),
  course_id: z.string().nullable().optional(),
  title: z.string().trim().min(1).max(140),
  description: z.string().max(600).default(''),
  due_at: z.string().min(1),
  estimated_minutes: z.number().int().min(10).max(1200),
  remaining_minutes: z.number().int().min(0).max(1200).optional(),
  importance: z.number().int().min(1).max(5).default(3),
  source: z.enum(['personal', 'faculty']).default('personal'),
  demo_role: z.enum(['student', 'faculty']).optional(),
});

const updateTaskSchema = z.object({
  title: z.string().trim().min(1).max(140).optional(),
  description: z.string().max(600).optional(),
  course_id: z.string().nullable().optional(),
  due_at: z.string().min(1).optional(),
  estimated_minutes: z.number().int().min(10).max(1200).optional(),
  remaining_minutes: z.number().int().min(0).max(1200).optional(),
  importance: z.number().int().min(1).max(5).optional(),
  status: z.enum(['todo', 'in_progress', 'completed']).optional(),
});

const updateSessionSchema = z.object({
  start_at: z.string().min(1).optional(),
  end_at: z.string().min(1).optional(),
  status: z.enum(['scheduled', 'completed', 'skipped']).optional(),
  pinned: z.boolean().optional(),
});

const createResourceSchema = z.object({
  semester_id: z.string().min(1),
  course_id: z.string().nullable().optional(),
  title: z.string().trim().min(1).max(140),
  url: z
    .string()
    .trim()
    .refine(isValidHttpUrl, 'URL must use http:// or https:// protocol.'),
  type: z.enum(['notes', 'video', 'practice', 'documentation', 'paper']),
  description: z.string().max(400).default(''),
});

const createTicketSchema = z.object({
  semester_id: z.string().min(1),
  course_id: z.string().min(1),
  title: z.string().trim().min(1).max(140),
  description: z.string().trim().min(1).max(1000),
  category: z.enum(['attendance', 'grading', 'assignment', 'concept', 'other']),
});

const updateTicketSchema = z.object({
  status: z.enum(['open', 'in_progress', 'resolved']).optional(),
  reply: z.string().max(1000).optional(),
  demo_role: z.enum(['student', 'faculty']).optional(),
});

const createScenarioSchema = z.object({
  semester_id: z.string().min(1),
  name: z.string().trim().min(1).max(80),
  payload_json: z.object({
    courseDeltas: z.record(
      z.string(),
      z.object({
        addAttend: z.number().int().min(0).max(100),
        addMiss: z.number().int().min(0).max(100),
      })
    ),
    assessmentPredictions: z.record(z.string(), z.number().min(0).nullable()),
    dailyStudyMinutes: z.number().int().min(30).max(720).nullable(),
  }),
});

function asyncRoute(
  fn: (req: Request, res: Response, next: NextFunction) => Promise<void>
) {
  return (req: Request, res: Response, next: NextFunction) => {
    fn(req, res, next).catch(next);
  };
}

export function createApiRouter() {
  const router = express.Router();
  router.use(express.json({ limit: '1mb' }));

  router.get(
    '/health',
    asyncRoute(async (_req, res) => {
      const persistence = await db.initializePersistence();
      res.json({ ok: true, persistence });
    })
  );

  router.get(
    '/dashboard',
    asyncRoute(async (req, res) => {
      const persistence = await db.initializePersistence();
      const users = await db.getUsers();
      const semesters = await db.getSemesters('user-student-1');
      const requestedId =
        typeof req.query.semesterId === 'string' ? req.query.semesterId : semesters[0]?.id;

      let snapshot = requestedId
        ? await db.getSemesterSnapshot(requestedId, 'user-student-1')
        : null;
      if (!snapshot && semesters.length > 0) {
        snapshot = await db.getSemesterSnapshot(semesters[0].id, 'user-student-1');
      }

      if (!snapshot) {
        res.json({
          persistence,
          users,
          semesters,
          snapshot: null,
          insights: null,
        });
        return;
      }

      const insights = evaluateSemesterInsights({
        semester: snapshot.semester,
        courses: snapshot.courses,
        assessments: snapshot.assessments,
        tasks: snapshot.tasks,
        sessions: snapshot.sessions,
      });

      res.json({
        persistence,
        users,
        semesters,
        snapshot,
        insights,
      });
    })
  );

  // Semesters
  router.get(
    '/semesters',
    asyncRoute(async (_req, res) => {
      const semesters = await db.getSemesters('user-student-1');
      res.json({ semesters });
    })
  );

  router.post(
    '/semesters',
    asyncRoute(async (req, res) => {
      const parsed = createSemesterSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: 'Validation failed', details: parsed.error.flatten() });
        return;
      }
      const sem = await db.createSemester({
        id: uid('sem'),
        user_id: 'user-student-1',
        name: parsed.data.name,
        current_date_iso: parsed.data.current_date_iso ?? new Date().toISOString(),
        prior_cgpa: parsed.data.prior_cgpa,
        prior_credits: parsed.data.prior_credits,
        daily_study_minutes: parsed.data.daily_study_minutes,
        grade_scale_json: parsed.data.grade_scale_json ?? DEFAULT_10_POINT_SCALE,
        created_at: new Date().toISOString(),
      });
      res.status(201).json({ semester: sem });
    })
  );

  router.patch(
    '/semesters/:id',
    asyncRoute(async (req, res) => {
      const parsed = updateSemesterSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: 'Validation failed', details: parsed.error.flatten() });
        return;
      }
      const updated = await db.updateSemester(String(req.params.id), parsed.data);
      if (!updated) {
        res.status(404).json({ error: 'Semester not found.' });
        return;
      }
      res.json({ semester: updated });
    })
  );

  router.delete(
    '/semesters/:id',
    asyncRoute(async (req, res) => {
      const deleted = await db.deleteSemester(String(req.params.id));
      if (!deleted) {
        res.status(404).json({ error: 'Semester not found.' });
        return;
      }
      res.json({ ok: true });
    })
  );

  // Courses
  router.get(
    '/courses',
    asyncRoute(async (req, res) => {
      const semesterId = typeof req.query.semesterId === 'string' ? req.query.semesterId : '';
      if (!semesterId) {
        res.status(400).json({ error: 'semesterId query parameter is required.' });
        return;
      }
      const courses = await db.getCoursesBySemester(semesterId);
      res.json({ courses });
    })
  );

  router.post(
    '/courses',
    asyncRoute(async (req, res) => {
      const parsed = courseBodySchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: 'Validation failed', details: parsed.error.flatten() });
        return;
      }
      const course: Course = {
        id: uid('crs'),
        semester_id: parsed.data.semester_id,
        code: parsed.data.code.toUpperCase(),
        name: parsed.data.name,
        credits: parsed.data.credits,
        is_pass_fail: parsed.data.is_pass_fail,
        held: parsed.data.held,
        attended: parsed.data.attended,
        threshold: parsed.data.threshold,
        mastery: parsed.data.mastery,
        target_score: parsed.data.target_score,
        remaining_classes: parsed.data.remaining_classes,
        next_class_at: parsed.data.next_class_at ?? null,
        instructor: parsed.data.instructor,
      };
      const created = await db.createCoursesBatch([course]);
      res.status(201).json({ course: created[0] });
    })
  );

  router.post(
    '/courses/import',
    asyncRoute(async (req, res) => {
      const schema = z.object({
        semester_id: z.string().min(1),
        csv: z.string().min(1),
      });
      const parsed = schema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: 'semester_id and csv text are required.' });
        return;
      }
      const existing = await db.getCoursesBySemester(parsed.data.semester_id);
      const csvResult = parseCourseCsv(
        parsed.data.csv,
        existing.map((c) => c.code)
      );

      if (!csvResult.valid) {
        res.status(400).json({
          error: 'CSV validation failed. No courses were imported.',
          errors: csvResult.errors,
        });
        return;
      }

      const toInsert: Course[] = csvResult.rows.map((r) => ({
        id: uid('crs'),
        semester_id: parsed.data.semester_id,
        code: r.code,
        name: r.name,
        credits: r.credits,
        is_pass_fail: false,
        held: r.held,
        attended: r.attended,
        threshold: r.threshold,
        mastery: 70,
        target_score: 80,
        remaining_classes: 12,
        next_class_at: null,
        instructor: 'Dr. Elena Vance',
      }));

      const created = await db.createCoursesBatch(toInsert);
      res.status(201).json({ importedCount: created.length, courses: created });
    })
  );

  router.patch(
    '/courses/:id',
    asyncRoute(async (req, res) => {
      const parsed = updateCourseSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: 'Validation failed', details: parsed.error.flatten() });
        return;
      }
      const updated = await db.updateCourse(String(req.params.id), {
        ...parsed.data,
        ...(parsed.data.code ? { code: parsed.data.code.toUpperCase() } : {}),
      });
      if (!updated) {
        res.status(404).json({ error: 'Course not found.' });
        return;
      }
      res.json({ course: updated });
    })
  );

  router.delete(
    '/courses/:id',
    asyncRoute(async (req, res) => {
      const deleted = await db.deleteCourse(String(req.params.id));
      if (!deleted) {
        res.status(404).json({ error: 'Course not found.' });
        return;
      }
      res.json({ ok: true });
    })
  );

  router.post(
    '/courses/:id/attendance',
    asyncRoute(async (req, res) => {
      const parsed = attendanceActionSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: 'Invalid attendance payload.', details: parsed.error.flatten() });
        return;
      }
      const result = await db.recordAttendanceAction(String(req.params.id), parsed.data);
      if (!result) {
        res.status(404).json({ error: 'Course not found.' });
        return;
      }
      res.json(result);
    })
  );

  // Assessments
  router.get(
    '/assessments',
    asyncRoute(async (req, res) => {
      const semesterId = typeof req.query.semesterId === 'string' ? req.query.semesterId : '';
      if (!semesterId) {
        res.status(400).json({ error: 'semesterId query parameter is required.' });
        return;
      }
      const snap = await db.getSemesterSnapshot(semesterId);
      res.json({ assessments: snap?.assessments ?? [] });
    })
  );

  router.post(
    '/assessments',
    asyncRoute(async (req, res) => {
      const parsed = createAssessmentSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: 'Validation failed', details: parsed.error.flatten() });
        return;
      }
      const created = await db.createAssessment({
        id: uid('ass'),
        course_id: parsed.data.course_id,
        title: parsed.data.title,
        max_score: parsed.data.max_score,
        weight: parsed.data.weight,
        actual_score: parsed.data.actual_score ?? null,
        predicted_score: parsed.data.predicted_score ?? null,
        due_at: parsed.data.due_at,
      });
      res.status(201).json({ assessment: created });
    })
  );

  router.patch(
    '/assessments/:id',
    asyncRoute(async (req, res) => {
      const parsed = updateAssessmentSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: 'Validation failed', details: parsed.error.flatten() });
        return;
      }
      const updated = await db.updateAssessment(String(req.params.id), parsed.data);
      if (!updated) {
        res.status(404).json({ error: 'Assessment not found.' });
        return;
      }
      res.json({ assessment: updated });
    })
  );

  router.delete(
    '/assessments/:id',
    asyncRoute(async (req, res) => {
      const ok = await db.deleteAssessment(String(req.params.id));
      if (!ok) {
        res.status(404).json({ error: 'Assessment not found.' });
        return;
      }
      res.json({ ok: true });
    })
  );

  // Tasks & Faculty Assignment Publishing
  router.get(
    '/tasks',
    asyncRoute(async (req, res) => {
      const semesterId = typeof req.query.semesterId === 'string' ? req.query.semesterId : '';
      if (!semesterId) {
        res.status(400).json({ error: 'semesterId query parameter is required.' });
        return;
      }
      const snap = await db.getSemesterSnapshot(semesterId);
      res.json({ tasks: snap?.tasks ?? [] });
    })
  );

  router.post(
    '/tasks',
    asyncRoute(async (req, res) => {
      const parsed = createTaskSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: 'Validation failed', details: parsed.error.flatten() });
        return;
      }
      if (parsed.data.source === 'faculty' && parsed.data.demo_role !== 'faculty') {
        res.status(403).json({ error: 'Switch to Demo Faculty role to publish course assignments.' });
        return;
      }
      const created = await db.createTask({
        id: uid('tsk'),
        user_id: 'user-student-1',
        semester_id: parsed.data.semester_id,
        course_id: parsed.data.course_id ?? null,
        title: parsed.data.title,
        description: parsed.data.description,
        due_at: parsed.data.due_at,
        estimated_minutes: parsed.data.estimated_minutes,
        remaining_minutes: parsed.data.remaining_minutes ?? parsed.data.estimated_minutes,
        importance: parsed.data.importance,
        status: 'todo',
        source: parsed.data.source,
        created_at: new Date().toISOString(),
      });
      res.status(201).json({ task: created });
    })
  );

  router.patch(
    '/tasks/:id',
    asyncRoute(async (req, res) => {
      const parsed = updateTaskSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: 'Validation failed', details: parsed.error.flatten() });
        return;
      }
      const patch = { ...parsed.data };
      if (patch.status === 'completed' && patch.remaining_minutes === undefined) {
        patch.remaining_minutes = 0;
      }
      const updated = await db.updateTask(String(req.params.id), patch);
      if (!updated) {
        res.status(404).json({ error: 'Task not found.' });
        return;
      }
      res.json({ task: updated });
    })
  );

  router.delete(
    '/tasks/:id',
    asyncRoute(async (req, res) => {
      const ok = await db.deleteTask(String(req.params.id));
      if (!ok) {
        res.status(404).json({ error: 'Task not found.' });
        return;
      }
      res.json({ ok: true });
    })
  );

  // Study Planner
  router.post(
    '/planner/generate',
    asyncRoute(async (req, res) => {
      const schema = z.object({
        semester_id: z.string().min(1),
        daily_study_minutes: z.number().int().min(30).max(720).optional(),
        reference_iso: z.string().optional(),
      });
      const parsed = schema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: 'Invalid planner parameters.' });
        return;
      }
      const snap = await db.getSemesterSnapshot(parsed.data.semester_id);
      if (!snap) {
        res.status(404).json({ error: 'Semester not found.' });
        return;
      }
      const dailyMins = parsed.data.daily_study_minutes ?? snap.semester.daily_study_minutes;
      if (parsed.data.daily_study_minutes !== undefined) {
        await db.updateSemester(snap.semester.id, { daily_study_minutes: dailyMins });
      }

      const plan = generateStudySchedule({
        userId: 'user-student-1',
        semesterId: snap.semester.id,
        tasks: snap.tasks,
        courses: snap.courses,
        existingSessions: snap.sessions,
        dailyStudyMinutes: dailyMins,
        referenceISO: parsed.data.reference_iso ?? snap.semester.current_date_iso,
        daysHorizon: 7,
      });

      const savedSessions = await db.replaceUnpinnedSessionsForSemester(
        snap.semester.id,
        plan.generatedSessions
      );

      res.json({
        sessions: savedSessions,
        prioritizedTasks: plan.prioritizedTasks,
        unscheduledTasks: plan.unscheduledTasks,
        totalUnscheduledMinutes: plan.totalUnscheduledMinutes,
      });
    })
  );

  router.get(
    '/sessions',
    asyncRoute(async (req, res) => {
      const semesterId = typeof req.query.semesterId === 'string' ? req.query.semesterId : '';
      if (!semesterId) {
        res.status(400).json({ error: 'semesterId query parameter is required.' });
        return;
      }
      const snap = await db.getSemesterSnapshot(semesterId);
      res.json({ sessions: snap?.sessions ?? [] });
    })
  );

  router.patch(
    '/sessions/:id',
    asyncRoute(async (req, res) => {
      const parsed = updateSessionSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: 'Invalid session update.', details: parsed.error.flatten() });
        return;
      }
      const result = await db.updateStudySession(String(req.params.id), parsed.data);
      if (!result) {
        res.status(404).json({ error: 'Study session not found.' });
        return;
      }
      res.json(result);
    })
  );

  // Resources & Bookmarks
  router.get(
    '/resources',
    asyncRoute(async (req, res) => {
      const semesterId = typeof req.query.semesterId === 'string' ? req.query.semesterId : '';
      if (!semesterId) {
        res.status(400).json({ error: 'semesterId query parameter is required.' });
        return;
      }
      const snap = await db.getSemesterSnapshot(semesterId);
      res.json({
        resources: snap?.resources ?? [],
        bookmarkedResourceIds: snap?.bookmarkedResourceIds ?? [],
      });
    })
  );

  router.post(
    '/resources',
    asyncRoute(async (req, res) => {
      const parsed = createResourceSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: 'Validation failed', details: parsed.error.flatten() });
        return;
      }
      const resource = await db.createResource({
        id: uid('res'),
        semester_id: parsed.data.semester_id,
        course_id: parsed.data.course_id ?? null,
        title: parsed.data.title,
        url: parsed.data.url,
        type: parsed.data.type,
        description: parsed.data.description,
        created_at: new Date().toISOString(),
      });
      res.status(201).json({ resource });
    })
  );

  router.delete(
    '/resources/:id',
    asyncRoute(async (req, res) => {
      const ok = await db.deleteResource(String(req.params.id));
      if (!ok) {
        res.status(404).json({ error: 'Resource not found.' });
        return;
      }
      res.json({ ok: true });
    })
  );

  router.post(
    '/bookmarks',
    asyncRoute(async (req, res) => {
      const schema = z.object({ resource_id: z.string().min(1) });
      const parsed = schema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: 'resource_id is required.' });
        return;
      }
      const bookmarked = await db.toggleBookmark('user-student-1', parsed.data.resource_id);
      res.json({ bookmarked, resource_id: parsed.data.resource_id });
    })
  );

  // Support Tickets (Faculty Bridge)
  router.get(
    '/tickets',
    asyncRoute(async (req, res) => {
      const semesterId = typeof req.query.semesterId === 'string' ? req.query.semesterId : '';
      if (!semesterId) {
        res.status(400).json({ error: 'semesterId query parameter is required.' });
        return;
      }
      const snap = await db.getSemesterSnapshot(semesterId);
      res.json({ tickets: snap?.tickets ?? [] });
    })
  );

  router.post(
    '/tickets',
    asyncRoute(async (req, res) => {
      const parsed = createTicketSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: 'Validation failed', details: parsed.error.flatten() });
        return;
      }
      const now = new Date().toISOString();
      const ticket = await db.createTicket({
        id: uid('tkt'),
        user_id: 'user-student-1',
        semester_id: parsed.data.semester_id,
        course_id: parsed.data.course_id,
        title: parsed.data.title,
        description: parsed.data.description,
        category: parsed.data.category,
        status: 'open',
        reply: '',
        created_at: now,
        updated_at: now,
      });
      res.status(201).json({ ticket });
    })
  );

  router.patch(
    '/tickets/:id',
    asyncRoute(async (req, res) => {
      const parsed = updateTicketSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: 'Validation failed', details: parsed.error.flatten() });
        return;
      }
      if (parsed.data.demo_role !== 'faculty') {
        res.status(403).json({ error: 'Switch to Demo Faculty role to update ticket status or reply.' });
        return;
      }
      const updated = await db.updateTicket(String(req.params.id), {
        status: parsed.data.status,
        reply: parsed.data.reply,
      });
      if (!updated) {
        res.status(404).json({ error: 'Ticket not found.' });
        return;
      }
      res.json({ ticket: updated });
    })
  );

  // Saved Scenarios
  router.get(
    '/scenarios',
    asyncRoute(async (req, res) => {
      const semesterId = typeof req.query.semesterId === 'string' ? req.query.semesterId : '';
      if (!semesterId) {
        res.status(400).json({ error: 'semesterId query parameter is required.' });
        return;
      }
      const snap = await db.getSemesterSnapshot(semesterId);
      res.json({ scenarios: snap?.scenarios ?? [] });
    })
  );

  router.post(
    '/scenarios',
    asyncRoute(async (req, res) => {
      const parsed = createScenarioSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: 'Validation failed', details: parsed.error.flatten() });
        return;
      }
      const scenario = await db.createScenario({
        id: uid('scn'),
        user_id: 'user-student-1',
        semester_id: parsed.data.semester_id,
        name: parsed.data.name,
        payload_json: parsed.data.payload_json,
        created_at: new Date().toISOString(),
      });
      res.status(201).json({ scenario });
    })
  );

  router.delete(
    '/scenarios/:id',
    asyncRoute(async (req, res) => {
      const ok = await db.deleteScenario(String(req.params.id));
      if (!ok) {
        res.status(404).json({ error: 'Scenario not found.' });
        return;
      }
      res.json({ ok: true });
    })
  );

  // Reset Demo
  router.post(
    '/demo/reset',
    asyncRoute(async (_req, res) => {
      const snapshot = await db.resetDemoData();
      res.json({ ok: true, snapshot });
    })
  );

  // Exports: ICS Calendar, Supabase Schema SQL, Complete Project Zip
  router.get(
    '/export/ics',
    asyncRoute(async (req, res) => {
      const semesterId = typeof req.query.semesterId === 'string' ? req.query.semesterId : '';
      if (!semesterId) {
        res.status(400).json({ error: 'semesterId is required.' });
        return;
      }
      const snap = await db.getSemesterSnapshot(semesterId);
      if (!snap) {
        res.status(404).json({ error: 'Semester not found.' });
        return;
      }
      const ics = buildIcsCalendar(snap.semester.name, snap.sessions, snap.tasks, snap.courses);
      res.setHeader('Content-Type', 'text/calendar; charset=utf-8');
      res.setHeader('Content-Disposition', 'attachment; filename="unipilot-schedule.ics"');
      res.send(ics);
    })
  );

  router.get(
    '/export/schema.sql',
    asyncRoute(async (_req, res) => {
      const schemaPath = path.resolve(process.cwd(), 'supabase', 'schema.sql');
      const content = await fs.readFile(schemaPath, 'utf-8');
      res.setHeader('Content-Type', 'application/sql; charset=utf-8');
      res.setHeader('Content-Disposition', 'attachment; filename="unipilot-supabase-schema.sql"');
      res.send(content);
    })
  );

  router.get(
    '/export/project.zip',
    asyncRoute(async (_req, res) => {
      const rootDir = path.resolve(process.cwd());
      const zip = new JSZip();
      const skipNames = new Set([
        'node_modules',
        'dist',
        '.git',
        'data',
        '.env',
        '.env.local',
        'unipilot-project.zip',
      ]);

      async function addDir(dir: string, relBase: string) {
        const entries = await fs.readdir(dir, { withFileTypes: true });
        for (const entry of entries) {
          if (skipNames.has(entry.name) || entry.name.endsWith('.zip')) continue;
          const full = path.resolve(dir, entry.name);
          if (!full.startsWith(rootDir + path.sep)) continue;
          const rel = relBase ? `${relBase}/${entry.name}` : entry.name;
          if (entry.isDirectory()) {
            await addDir(full, rel);
          } else if (entry.isFile()) {
            const buf = await fs.readFile(full);
            zip.file(rel, buf);
          }
        }
      }

      await addDir(rootDir, '');
      const zipBuffer = await zip.generateAsync({ type: 'nodebuffer', compression: 'DEFLATE' });
      res.setHeader('Content-Type', 'application/zip');
      res.setHeader('Content-Disposition', 'attachment; filename="unipilot-project.zip"');
      res.send(zipBuffer);
    })
  );

  // Error handler (never leak stack traces)
  router.use((err: unknown, _req: Request, res: Response, _next: NextFunction) => {
    const status =
      typeof err === 'object' &&
      err !== null &&
      'statusCode' in err &&
      typeof (err as { statusCode: unknown }).statusCode === 'number'
        ? (err as { statusCode: number }).statusCode
        : 500;
    const message =
      status < 500 && err instanceof Error
        ? err.message
        : 'An unexpected server error occurred.';
    res.status(status).json({ error: message });
  });

  return router;
}
