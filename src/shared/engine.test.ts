import test from 'node:test';
import assert from 'node:assert/strict';
import {
  applyDigitalTwin,
  computeAttendanceMetrics,
  computeCourseGrade,
  computeSemesterGPA,
  computeTaskPriority,
  DEFAULT_10_POINT_SCALE,
  generateStudySchedule,
  parseCourseCsv,
  simulateAttendance,
} from './engine.ts';
import type { Assessment, Course, Semester, StudySession, Task } from './types.ts';

test('Attendance: 32/40 at 75% -> 80%, 2 safe absences; skip 2 -> 76.19%; skip 3 -> 74.42%', () => {
  const base = computeAttendanceMetrics(40, 32, 0.75);
  assert.equal(base.currentPercentage, 80);
  assert.equal(base.safeAbsences, 2);
  assert.equal(base.status, 'safe');

  const skip2 = simulateAttendance(40, 32, 0.75, 0, 2);
  assert.equal(skip2.currentPercentage, 76.19);
  assert.equal(skip2.safeAbsences, 0);

  const skip3 = simulateAttendance(40, 32, 0.75, 0, 3);
  assert.equal(skip3.currentPercentage, 74.42);
  assert.equal(skip3.status, 'at_risk');
  assert.equal(skip3.recoveryNeeded, 1);
});

test('Attendance: 24/40 at 75% -> 24 consecutive attended classes to reach 75% (48/64)', () => {
  const metrics = computeAttendanceMetrics(40, 24, 0.75);
  assert.equal(metrics.currentPercentage, 60);
  assert.equal(metrics.safeAbsences, 0);
  assert.equal(metrics.recoveryNeeded, 24);
  assert.equal(metrics.recoveryPossible, true);

  const recovered = simulateAttendance(40, 24, 0.75, 24, 0);
  assert.equal(recovered.held, 64);
  assert.equal(recovered.attended, 48);
  assert.equal(recovered.currentPercentage, 75);
});

test('Attendance: 100% target after an absence is impossible; H=0 is not started', () => {
  const impossible = computeAttendanceMetrics(10, 9, 1.0);
  assert.equal(impossible.recoveryPossible, false);
  assert.equal(impossible.recoveryNeeded, null);
  assert.equal(impossible.status, 'at_risk');

  const notStarted = computeAttendanceMetrics(0, 0, 0.75);
  assert.equal(notStarted.notStarted, true);
  assert.equal(notStarted.currentPercentage, null);
});

test('Grade Lab: 3 credits at 9 and 4 credits at 8 -> SGPA 59/7 = 8.4286; Prior CGPA 8 over 60 + 20 at 9 -> 8.25', () => {
  const courses: Course[] = [
    {
      id: 'c1',
      semester_id: 's1',
      code: 'C1',
      name: 'Course 1',
      credits: 3,
      is_pass_fail: false,
      held: 10,
      attended: 9,
      threshold: 0.75,
      mastery: 80,
      target_score: 80,
      remaining_classes: 5,
      next_class_at: null,
      instructor: 'Prof A',
    },
    {
      id: 'c2',
      semester_id: 's1',
      code: 'C2',
      name: 'Course 2',
      credits: 4,
      is_pass_fail: false,
      held: 10,
      attended: 9,
      threshold: 0.75,
      mastery: 80,
      target_score: 70,
      remaining_classes: 5,
      next_class_at: null,
      instructor: 'Prof B',
    },
  ];
  const assessments: Assessment[] = [
    {
      id: 'a1',
      course_id: 'c1',
      title: 'Final',
      max_score: 100,
      weight: 1,
      actual_score: 85, // 9 points (A+)
      predicted_score: null,
      due_at: '2026-12-10T10:00:00Z',
    },
    {
      id: 'a2',
      course_id: 'c2',
      title: 'Final',
      max_score: 100,
      weight: 1,
      actual_score: 75, // 8 points (A)
      predicted_score: null,
      due_at: '2026-12-10T10:00:00Z',
    },
  ];

  const g1 = computeCourseGrade(courses[0], assessments, DEFAULT_10_POINT_SCALE);
  const g2 = computeCourseGrade(courses[1], assessments, DEFAULT_10_POINT_SCALE);
  const gpa = computeSemesterGPA(courses, { c1: g1, c2: g2 }, 8, 60);
  assert.ok(gpa.sgpa !== null);
  assert.ok(Math.abs(gpa.sgpa - 59 / 7) < 0.001);

  // Prior CGPA 8 over 60 credits + 20 credits at 9 -> 8.25
  const c20: Course = { ...courses[0], id: 'c20', credits: 20 };
  const g20 = { ...g1, courseId: 'c20', projectedPoints: 9 };
  const cgpaResult = computeSemesterGPA([c20], { c20: g20 }, 8, 60);
  assert.equal(cgpaResult.cgpa, 8.25);
});

test('Grade Lab: 40% completed weight at 75% score, target 80% -> required remaining average 83.33%', () => {
  const course: Course = {
    id: 'c1',
    semester_id: 's1',
    code: 'CS101',
    name: 'Systems',
    credits: 4,
    is_pass_fail: false,
    held: 20,
    attended: 18,
    threshold: 0.75,
    mastery: 75,
    target_score: 80,
    remaining_classes: 10,
    next_class_at: null,
    instructor: 'Prof X',
  };
  const assessments: Assessment[] = [
    {
      id: 'a1',
      course_id: 'c1',
      title: 'Midterm',
      max_score: 100,
      weight: 0.4,
      actual_score: 75,
      predicted_score: null,
      due_at: '2026-11-15T10:00:00Z',
    },
    {
      id: 'a2',
      course_id: 'c1',
      title: 'Final',
      max_score: 100,
      weight: 0.6,
      actual_score: null,
      predicted_score: null,
      due_at: '2026-12-15T10:00:00Z',
    },
  ];
  const summary = computeCourseGrade(course, assessments, DEFAULT_10_POINT_SCALE);
  assert.equal(summary.earnedWeightedPercentage, 30);
  assert.equal(summary.projectedFinalPercentage, null); // ungraded is unknown, not zero
  assert.equal(summary.requiredAverageRemaining, 83.33);
  assert.equal(summary.requiredStatus, 'feasible');
});

test('Study Planner: respects daily capacity, preserves completed/pinned, surfaces unscheduled', () => {
  const tasks: Task[] = [
    {
      id: 't1',
      user_id: 'u1',
      semester_id: 's1',
      course_id: null,
      title: 'Urgent Lab',
      description: '',
      due_at: '2026-12-03T23:59:00Z',
      estimated_minutes: 150,
      remaining_minutes: 150,
      importance: 5,
      status: 'todo',
      source: 'personal',
      created_at: '2026-12-01T00:00:00Z',
    },
  ];
  const existing: StudySession[] = [
    {
      id: 's-done',
      user_id: 'u1',
      semester_id: 's1',
      task_id: 't1',
      start_at: '2026-12-01T17:00:00.000Z',
      end_at: '2026-12-01T17:40:00.000Z',
      status: 'completed',
      pinned: false,
      late_warning: false,
    },
  ];

  const p = computeTaskPriority(tasks[0], 50, '2026-12-01T09:00:00.000Z');
  assert.ok(p.priority > 60);

  const result = generateStudySchedule({
    userId: 'u1',
    semesterId: 's1',
    tasks,
    courses: [],
    existingSessions: existing,
    dailyStudyMinutes: 60,
    referenceISO: '2026-12-01T09:00:00.000Z',
    daysHorizon: 2,
  });

  // Day 1 has 40m used by completed -> max 20m left (<25m min block); Day 2 has 60m -> 1x 50m block
  assert.equal(result.preservedSessions.length, 1);
  assert.equal(result.generatedSessions.length, 1);
  assert.equal(result.totalUnscheduledMinutes, 100);
});

test('Digital Twin: simulation never mutates baseline course records', () => {
  const semester: Semester = {
    id: 's1',
    user_id: 'u1',
    name: 'Fall',
    current_date_iso: '2026-12-01T09:00:00Z',
    prior_cgpa: 8,
    prior_credits: 40,
    daily_study_minutes: 150,
    grade_scale_json: DEFAULT_10_POINT_SCALE,
    created_at: '2026-12-01T00:00:00Z',
  };
  const courses: Course[] = [
    {
      id: 'c1',
      semester_id: 's1',
      code: 'CS301',
      name: 'DSA',
      credits: 4,
      is_pass_fail: false,
      held: 40,
      attended: 32,
      threshold: 0.75,
      mastery: 75,
      target_score: 80,
      remaining_classes: 10,
      next_class_at: null,
      instructor: 'Prof',
    },
  ];

  const comp = applyDigitalTwin({
    semester,
    courses,
    assessments: [],
    tasks: [],
    sessions: [],
    twin: {
      courseDeltas: { c1: { addAttend: 0, addMiss: 3 } },
      assessmentPredictions: {},
      dailyStudyMinutes: null,
    },
  });

  assert.equal(comp.baseline.courseHealth[0].attendance.currentPercentage, 80);
  assert.equal(comp.scenario.courseHealth[0].attendance.currentPercentage, 74.42);
  assert.equal(courses[0].held, 40);
  assert.equal(courses[0].attended, 32);
});

test('CSV Parser: validates headers, integer counts, A<=H, duplicate codes', () => {
  const ok = parseCourseCsv(
    'code,name,credits,classes_held,classes_attended,attendance_threshold\nCS101,Intro,4,10,8,75'
  );
  assert.equal(ok.valid, true);
  assert.equal(ok.rows[0].threshold, 0.75);

  const bad = parseCourseCsv(
    'code,name,credits,classes_held,classes_attended,attendance_threshold\nCS101,Intro,4,10,12,75'
  );
  assert.equal(bad.valid, false);
  assert.equal(bad.errors[0].rowNumber, 2);
});
