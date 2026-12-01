export type UserRole = 'student' | 'faculty';

export interface User {
  id: string;
  name: string;
  role: UserRole;
  department: string;
  created_at: string;
}

export interface GradeScaleEntry {
  letter: string;
  minPercentage: number;
  points: number;
}

export interface Semester {
  id: string;
  user_id: string;
  name: string;
  current_date_iso: string;
  prior_cgpa: number;
  prior_credits: number;
  daily_study_minutes: number;
  grade_scale_json: GradeScaleEntry[];
  created_at: string;
}

export interface Course {
  id: string;
  semester_id: string;
  code: string;
  name: string;
  credits: number;
  is_pass_fail: boolean;
  held: number;
  attended: number;
  threshold: number; // 0 < threshold <= 1
  mastery: number; // 0..100
  target_score: number; // 0..100
  remaining_classes: number;
  next_class_at: string | null;
  instructor: string;
}

export interface AttendanceEvent {
  id: string;
  course_id: string;
  delta_held: number;
  delta_attended: number;
  note: string;
  created_at: string;
}

export interface Assessment {
  id: string;
  course_id: string;
  title: string;
  max_score: number;
  weight: number; // fraction 0 < weight <= 1
  actual_score: number | null;
  predicted_score: number | null;
  due_at: string;
}

export type TaskStatus = 'todo' | 'in_progress' | 'completed';
export type TaskSource = 'personal' | 'faculty';

export interface Task {
  id: string;
  user_id: string;
  semester_id: string;
  course_id: string | null;
  title: string;
  description: string;
  due_at: string;
  estimated_minutes: number;
  remaining_minutes: number;
  importance: number; // 1..5
  status: TaskStatus;
  source: TaskSource;
  created_at: string;
}

export type StudySessionStatus = 'scheduled' | 'completed' | 'skipped';

export interface StudySession {
  id: string;
  user_id: string;
  semester_id: string;
  task_id: string;
  start_at: string;
  end_at: string;
  status: StudySessionStatus;
  pinned: boolean;
  late_warning: boolean;
}

export type ResourceType = 'notes' | 'video' | 'practice' | 'documentation' | 'paper';

export interface Resource {
  id: string;
  semester_id: string;
  course_id: string | null;
  title: string;
  url: string;
  type: ResourceType;
  description: string;
  created_at: string;
}

export interface Bookmark {
  user_id: string;
  resource_id: string;
}

export type TicketCategory = 'attendance' | 'grading' | 'assignment' | 'concept' | 'other';
export type TicketStatus = 'open' | 'in_progress' | 'resolved';

export interface SupportTicket {
  id: string;
  user_id: string;
  semester_id: string;
  course_id: string;
  title: string;
  description: string;
  category: TicketCategory;
  status: TicketStatus;
  reply: string;
  updated_at: string;
  created_at: string;
}

export interface DigitalTwinCourseDelta {
  addAttend: number;
  addMiss: number;
}

export interface DigitalTwinPayload {
  courseDeltas: Record<string, DigitalTwinCourseDelta>;
  assessmentPredictions: Record<string, number | null>;
  dailyStudyMinutes: number | null;
}

export interface Scenario {
  id: string;
  user_id: string;
  semester_id: string;
  name: string;
  payload_json: DigitalTwinPayload;
  created_at: string;
}

export interface AttendanceMetrics {
  held: number;
  attended: number;
  threshold: number;
  notStarted: boolean;
  currentPercentage: number | null;
  status: 'safe' | 'borderline' | 'at_risk' | 'not_started';
  safeAbsences: number;
  recoveryNeeded: number | null; // null means impossible (e.g. 100% target after absence)
  recoveryPossible: boolean;
  feasibleWithinRemaining: boolean | null;
  recommendation: string;
}

export type RequiredRemainingStatus =
  | 'already_reached'
  | 'feasible'
  | 'impossible'
  | 'no_remaining_assessment';

export interface CourseGradeSummary {
  courseId: string;
  earnedWeightedPercentage: number; // points earned out of 100 total course points
  completedWeight: number; // 0..1
  earnedOnCompletedPercentage: number | null; // score% across completed assessments
  remainingWeight: number;
  projectedFinalPercentage: number | null; // null if ungraded assessments lack predicted scores
  projectedLetter: string | null;
  projectedPoints: number | null;
  requiredAverageRemaining: number | null;
  requiredStatus: RequiredRemainingStatus;
  weightSum: number;
  weightValid: boolean;
}

export interface CourseHealthSummary {
  course: Course;
  attendance: AttendanceMetrics;
  grade: CourseGradeSummary;
  riskReasons: string[];
  healthState: 'on_track' | 'watch' | 'at_risk';
}

export interface PriorityActionItem {
  id: string;
  category: 'overdue' | 'attendance_recovery' | 'imminent_assessment' | 'task';
  title: string;
  subtitle: string;
  courseCode?: string;
  urgencyLabel: string;
  severity: 'danger' | 'warning' | 'neutral';
  targetTab: 'attendance' | 'grades' | 'planner' | 'assignments';
  targetCourseId?: string;
}

export interface SemesterSnapshot {
  semester: Semester;
  courses: Course[];
  attendanceEvents: AttendanceEvent[];
  assessments: Assessment[];
  tasks: Task[];
  sessions: StudySession[];
  resources: Resource[];
  bookmarkedResourceIds: string[];
  tickets: SupportTicket[];
  scenarios: Scenario[];
}
