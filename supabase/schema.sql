-- UniPilot Supabase PostgreSQL Schema
-- Run this in your Supabase SQL Editor when connecting a live Supabase project.

CREATE TABLE IF NOT EXISTS app_users (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  role TEXT NOT NULL CHECK (role IN ('student', 'faculty')),
  department TEXT NOT NULL DEFAULT 'Computer Science',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS semesters (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES app_users(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  current_date_iso TEXT NOT NULL,
  prior_cgpa DOUBLE PRECISION NOT NULL DEFAULT 0 CHECK (prior_cgpa >= 0 AND prior_cgpa <= 10),
  prior_credits INTEGER NOT NULL DEFAULT 0 CHECK (prior_credits >= 0),
  daily_study_minutes INTEGER NOT NULL DEFAULT 180 CHECK (daily_study_minutes >= 30 AND daily_study_minutes <= 720),
  grade_scale_json JSONB NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS courses (
  id TEXT PRIMARY KEY,
  semester_id TEXT NOT NULL REFERENCES semesters(id) ON DELETE CASCADE,
  code TEXT NOT NULL,
  name TEXT NOT NULL,
  credits DOUBLE PRECISION NOT NULL CHECK (credits > 0),
  is_pass_fail BOOLEAN NOT NULL DEFAULT FALSE,
  held INTEGER NOT NULL DEFAULT 0 CHECK (held >= 0),
  attended INTEGER NOT NULL DEFAULT 0 CHECK (attended >= 0 AND attended <= held),
  threshold DOUBLE PRECISION NOT NULL DEFAULT 0.75 CHECK (threshold > 0 AND threshold <= 1),
  mastery INTEGER NOT NULL DEFAULT 70 CHECK (mastery >= 0 AND mastery <= 100),
  target_score DOUBLE PRECISION NOT NULL DEFAULT 80 CHECK (target_score >= 0 AND target_score <= 100),
  remaining_classes INTEGER NOT NULL DEFAULT 12 CHECK (remaining_classes >= 0),
  next_class_at TEXT,
  instructor TEXT NOT NULL DEFAULT 'Dr. Elena Vance',
  UNIQUE (semester_id, code)
);

CREATE TABLE IF NOT EXISTS attendance_events (
  id TEXT PRIMARY KEY,
  course_id TEXT NOT NULL REFERENCES courses(id) ON DELETE CASCADE,
  delta_held INTEGER NOT NULL,
  delta_attended INTEGER NOT NULL,
  note TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS assessments (
  id TEXT PRIMARY KEY,
  course_id TEXT NOT NULL REFERENCES courses(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  max_score DOUBLE PRECISION NOT NULL CHECK (max_score > 0),
  weight DOUBLE PRECISION NOT NULL CHECK (weight > 0 AND weight <= 1),
  actual_score DOUBLE PRECISION CHECK (actual_score IS NULL OR (actual_score >= 0 AND actual_score <= max_score)),
  predicted_score DOUBLE PRECISION CHECK (predicted_score IS NULL OR (predicted_score >= 0 AND predicted_score <= max_score)),
  due_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS tasks (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES app_users(id) ON DELETE CASCADE,
  semester_id TEXT NOT NULL REFERENCES semesters(id) ON DELETE CASCADE,
  course_id TEXT REFERENCES courses(id) ON DELETE SET NULL,
  title TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  due_at TEXT NOT NULL,
  estimated_minutes INTEGER NOT NULL CHECK (estimated_minutes > 0),
  remaining_minutes INTEGER NOT NULL CHECK (remaining_minutes >= 0),
  importance INTEGER NOT NULL DEFAULT 3 CHECK (importance >= 1 AND importance <= 5),
  status TEXT NOT NULL CHECK (status IN ('todo', 'in_progress', 'completed')),
  source TEXT NOT NULL DEFAULT 'personal' CHECK (source IN ('personal', 'faculty')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS study_sessions (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES app_users(id) ON DELETE CASCADE,
  semester_id TEXT NOT NULL REFERENCES semesters(id) ON DELETE CASCADE,
  task_id TEXT NOT NULL REFERENCES tasks(id) ON DELETE CASCADE,
  start_at TEXT NOT NULL,
  end_at TEXT NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('scheduled', 'completed', 'skipped')),
  pinned BOOLEAN NOT NULL DEFAULT FALSE,
  late_warning BOOLEAN NOT NULL DEFAULT FALSE
);

CREATE TABLE IF NOT EXISTS resources (
  id TEXT PRIMARY KEY,
  semester_id TEXT NOT NULL REFERENCES semesters(id) ON DELETE CASCADE,
  course_id TEXT REFERENCES courses(id) ON DELETE SET NULL,
  title TEXT NOT NULL,
  url TEXT NOT NULL,
  type TEXT NOT NULL CHECK (type IN ('notes', 'video', 'practice', 'documentation', 'paper')),
  description TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS bookmarks (
  user_id TEXT NOT NULL REFERENCES app_users(id) ON DELETE CASCADE,
  resource_id TEXT NOT NULL REFERENCES resources(id) ON DELETE CASCADE,
  PRIMARY KEY (user_id, resource_id)
);

CREATE TABLE IF NOT EXISTS support_tickets (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES app_users(id) ON DELETE CASCADE,
  semester_id TEXT NOT NULL REFERENCES semesters(id) ON DELETE CASCADE,
  course_id TEXT NOT NULL REFERENCES courses(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  description TEXT NOT NULL,
  category TEXT NOT NULL CHECK (category IN ('attendance', 'grading', 'assignment', 'concept', 'other')),
  status TEXT NOT NULL CHECK (status IN ('open', 'in_progress', 'resolved')),
  reply TEXT NOT NULL DEFAULT '',
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS scenarios (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES app_users(id) ON DELETE CASCADE,
  semester_id TEXT NOT NULL REFERENCES semesters(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  payload_json JSONB NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_courses_semester ON courses(semester_id);
CREATE INDEX IF NOT EXISTS idx_assessments_course ON assessments(course_id);
CREATE INDEX IF NOT EXISTS idx_tasks_semester ON tasks(semester_id);
CREATE INDEX IF NOT EXISTS idx_sessions_semester ON study_sessions(semester_id);
CREATE INDEX IF NOT EXISTS idx_resources_semester ON resources(semester_id);
CREATE INDEX IF NOT EXISTS idx_tickets_semester ON support_tickets(semester_id);
