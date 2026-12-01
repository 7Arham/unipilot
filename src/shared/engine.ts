import type {
  Assessment,
  AttendanceMetrics,
  Course,
  CourseGradeSummary,
  CourseHealthSummary,
  DigitalTwinPayload,
  GradeScaleEntry,
  PriorityActionItem,
  RequiredRemainingStatus,
  Semester,
  StudySession,
  Task,
} from './types.ts';

const EPS = 1e-9;

export const DEFAULT_10_POINT_SCALE: GradeScaleEntry[] = [
  { letter: 'O', minPercentage: 90, points: 10 },
  { letter: 'A+', minPercentage: 80, points: 9 },
  { letter: 'A', minPercentage: 70, points: 8 },
  { letter: 'B+', minPercentage: 60, points: 7 },
  { letter: 'B', minPercentage: 55, points: 6 },
  { letter: 'C', minPercentage: 50, points: 5 },
  { letter: 'P', minPercentage: 40, points: 4 },
  { letter: 'F', minPercentage: 0, points: 0 },
];

export function clamp(val: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, val));
}

export function roundTo(val: number, decimals = 2): number {
  const factor = Math.pow(10, decimals);
  return Math.round((val + Number.EPSILON) * factor) / factor;
}

/**
 * Attendance Intelligence Engine
 * Enforces integer counts 0 <= A <= H and 0 < r <= 1.
 */
export function computeAttendanceMetrics(
  held: number,
  attended: number,
  threshold: number,
  remainingClasses?: number
): AttendanceMetrics {
  const safeHeld = Math.max(0, Math.floor(held));
  const safeAttended = clamp(Math.floor(attended), 0, safeHeld);
  const r = clamp(threshold, 0.01, 1);

  if (safeHeld === 0) {
    return {
      held: 0,
      attended: 0,
      threshold: r,
      notStarted: true,
      currentPercentage: null,
      status: 'not_started',
      safeAbsences: 0,
      recoveryNeeded: 0,
      recoveryPossible: true,
      feasibleWithinRemaining: remainingClasses !== undefined ? true : null,
      recommendation: 'Classes have not started yet. Attendance tracking begins with the first held session.',
    };
  }

  const ratio = safeAttended / safeHeld;
  const currentPercentage = roundTo(ratio * 100, 2);

  if (r >= 1 - EPS) {
    if (safeAttended < safeHeld) {
      return {
        held: safeHeld,
        attended: safeAttended,
        threshold: 1,
        notStarted: false,
        currentPercentage,
        status: 'at_risk',
        safeAbsences: 0,
        recoveryNeeded: null,
        recoveryPossible: false,
        feasibleWithinRemaining: remainingClasses !== undefined ? false : null,
        recommendation:
          'A 100% target cannot be recovered mathematically after any prior absence.',
      };
    }
    return {
      held: safeHeld,
      attended: safeAttended,
      threshold: 1,
      notStarted: false,
      currentPercentage: 100,
      status: 'safe',
      safeAbsences: 0,
      recoveryNeeded: 0,
      recoveryPossible: true,
      feasibleWithinRemaining: remainingClasses !== undefined ? true : null,
      recommendation: 'Perfect attendance maintained. Zero absences permitted under a 100% policy.',
    };
  }

  const isBelow = ratio + EPS < r;
  const safeAbsences = isBelow ? 0 : Math.max(0, Math.floor(safeAttended / r - safeHeld + EPS));
  const recoveryNeeded = isBelow
    ? Math.max(0, Math.ceil((r * safeHeld - safeAttended) / (1 - r) - EPS))
    : 0;

  const feasibleWithinRemaining =
    remainingClasses !== undefined ? recoveryNeeded <= remainingClasses : null;

  let status: AttendanceMetrics['status'] = 'safe';
  if (isBelow) {
    status = 'at_risk';
  } else if (safeAbsences <= 1) {
    status = 'borderline';
  }

  let recommendation = '';
  if (isBelow) {
    recommendation = `Attend the next ${recoveryNeeded} consecutive class${recoveryNeeded === 1 ? '' : 'es'} to reach ${Math.round(r * 100)}%.`;
    if (remainingClasses !== undefined && recoveryNeeded > remainingClasses) {
      recommendation += ` Warning: only ${remainingClasses} scheduled class${remainingClasses === 1 ? '' : 'es'} remain.`;
    }
  } else if (safeAbsences === 0) {
    recommendation = `Right on the ${Math.round(r * 100)}% threshold. Do not miss the next class.`;
  } else {
    recommendation = `Safe buffer: you can miss up to ${safeAbsences} consecutive class${safeAbsences === 1 ? '' : 'es'} and stay at or above ${Math.round(r * 100)}%.`;
  }

  return {
    held: safeHeld,
    attended: safeAttended,
    threshold: r,
    notStarted: false,
    currentPercentage,
    status,
    safeAbsences,
    recoveryNeeded,
    recoveryPossible: true,
    feasibleWithinRemaining,
    recommendation,
  };
}

export function simulateAttendance(
  held: number,
  attended: number,
  threshold: number,
  addAttend: number,
  addMiss: number,
  remainingClasses?: number
): AttendanceMetrics {
  const deltaAttend = Math.max(0, Math.floor(addAttend));
  const deltaMiss = Math.max(0, Math.floor(addMiss));
  const simHeld = held + deltaAttend + deltaMiss;
  const simAttended = attended + deltaAttend;
  const adjustedRemaining =
    remainingClasses !== undefined ? Math.max(0, remainingClasses - deltaAttend - deltaMiss) : undefined;
  return computeAttendanceMetrics(simHeld, simAttended, threshold, adjustedRemaining);
}

/**
 * Grade Lab Engine
 * Unrecorded assessments are treated as unknown, never zero.
 */
export function percentageToGrade(
  percentage: number,
  scale: GradeScaleEntry[]
): { letter: string; points: number } {
  const sorted = [...scale].sort((a, b) => b.minPercentage - a.minPercentage);
  for (const entry of sorted) {
    if (percentage + EPS >= entry.minPercentage) {
      return { letter: entry.letter, points: entry.points };
    }
  }
  const fallback = sorted[sorted.length - 1] ?? { letter: 'F', points: 0 };
  return { letter: fallback.letter, points: fallback.points };
}

export function computeCourseGrade(
  course: Course,
  assessments: Assessment[],
  scale: GradeScaleEntry[],
  predictedOverrides?: Record<string, number | null>
): CourseGradeSummary {
  const courseAssessments = assessments.filter((a) => a.course_id === course.id);
  const weightSum = courseAssessments.reduce((acc, a) => acc + a.weight, 0);
  const weightValid = courseAssessments.length > 0 && Math.abs(weightSum - 1) <= 0.02;

  let earnedWeightedFraction = 0;
  let completedWeight = 0;
  let remainingWeight = 0;
  let projectedWeightedFraction = 0;
  let allRemainingHavePredictions = true;

  for (const a of courseAssessments) {
    if (a.actual_score !== null && a.actual_score !== undefined) {
      const frac = clamp(a.actual_score / a.max_score, 0, 1);
      earnedWeightedFraction += a.weight * frac;
      projectedWeightedFraction += a.weight * frac;
      completedWeight += a.weight;
    } else {
      remainingWeight += a.weight;
      const overrideVal =
        predictedOverrides && Object.prototype.hasOwnProperty.call(predictedOverrides, a.id)
          ? predictedOverrides[a.id]
          : a.predicted_score;

      if (overrideVal !== null && overrideVal !== undefined) {
        const frac = clamp(overrideVal / a.max_score, 0, 1);
        projectedWeightedFraction += a.weight * frac;
      } else {
        allRemainingHavePredictions = false;
      }
    }
  }

  const earnedWeightedPercentage = roundTo(earnedWeightedFraction * 100, 2);
  const earnedOnCompletedPercentage =
    completedWeight > EPS ? roundTo((earnedWeightedFraction / completedWeight) * 100, 2) : null;

  const projectedFinalPercentage =
    courseAssessments.length > 0 && allRemainingHavePredictions
      ? roundTo(projectedWeightedFraction * 100, 2)
      : null;

  const gradeInfo =
    projectedFinalPercentage !== null ? percentageToGrade(projectedFinalPercentage, scale) : null;

  // Required average percentage on remaining assessments to hit course.target_score
  const targetFraction = clamp(course.target_score, 0, 100) / 100;
  let requiredAverageRemaining: number | null = null;
  let requiredStatus: RequiredRemainingStatus = 'feasible';

  if (remainingWeight <= EPS) {
    requiredAverageRemaining = null;
    requiredStatus =
      earnedWeightedFraction + EPS >= targetFraction ? 'already_reached' : 'no_remaining_assessment';
  } else {
    const reqFrac = (targetFraction - earnedWeightedFraction) / remainingWeight;
    const reqPct = roundTo(reqFrac * 100, 2);
    requiredAverageRemaining = reqPct;
    if (reqPct <= 0 + EPS) {
      requiredAverageRemaining = 0;
      requiredStatus = 'already_reached';
    } else if (reqPct > 100 + EPS) {
      requiredStatus = 'impossible';
    } else {
      requiredStatus = 'feasible';
    }
  }

  return {
    courseId: course.id,
    earnedWeightedPercentage,
    completedWeight: roundTo(completedWeight, 4),
    earnedOnCompletedPercentage,
    remainingWeight: roundTo(remainingWeight, 4),
    projectedFinalPercentage,
    projectedLetter: gradeInfo ? gradeInfo.letter : null,
    projectedPoints: gradeInfo ? gradeInfo.points : null,
    requiredAverageRemaining,
    requiredStatus,
    weightSum: roundTo(weightSum, 4),
    weightValid,
  };
}

export interface SemesterGPAResult {
  sgpa: number | null;
  cgpa: number | null;
  includedCredits: number;
  excludedPassFailCredits: number;
  excludedIncompleteCredits: number;
  totalQualityPoints: number;
}

export function computeSemesterGPA(
  courses: Course[],
  gradeSummaries: Record<string, CourseGradeSummary>,
  priorCgpa: number,
  priorCredits: number
): SemesterGPAResult {
  let includedCredits = 0;
  let totalQualityPoints = 0;
  let excludedPassFailCredits = 0;
  let excludedIncompleteCredits = 0;

  for (const c of courses) {
    if (c.is_pass_fail) {
      excludedPassFailCredits += c.credits;
      continue;
    }
    const summary = gradeSummaries[c.id];
    if (!summary || summary.projectedPoints === null) {
      excludedIncompleteCredits += c.credits;
      continue;
    }
    includedCredits += c.credits;
    totalQualityPoints += c.credits * summary.projectedPoints;
  }

  const sgpa = includedCredits > 0 ? totalQualityPoints / includedCredits : null;
  const totalCreditsWithPrior = priorCredits + includedCredits;
  const cgpa =
    totalCreditsWithPrior > 0
      ? (priorCgpa * priorCredits + totalQualityPoints) / totalCreditsWithPrior
      : null;

  return {
    sgpa: sgpa !== null ? roundTo(sgpa, 4) : null,
    cgpa: cgpa !== null ? roundTo(cgpa, 4) : null,
    includedCredits,
    excludedPassFailCredits,
    excludedIncompleteCredits,
    totalQualityPoints: roundTo(totalQualityPoints, 4),
  };
}

export interface TargetGPASolution {
  feasible: boolean;
  requiredAveragePoints: number | null;
  maxAchievableSgpa: number | null;
  necessarySummary: string;
  sampleCombination: Array<{ courseCode: string; courseName: string; credits: number; letter: string; points: number }> | null;
}

export function solveTargetGPA(
  courses: Course[],
  gradeSummaries: Record<string, CourseGradeSummary>,
  targetSgpa: number,
  scale: GradeScaleEntry[]
): TargetGPASolution {
  const gradedCourses = courses.filter((c) => !c.is_pass_fail);
  if (gradedCourses.length === 0) {
    return {
      feasible: false,
      requiredAveragePoints: null,
      maxAchievableSgpa: null,
      necessarySummary: 'No credit-bearing graded courses found in this semester.',
      sampleCombination: null,
    };
  }

  const maxPoints = Math.max(...scale.map((s) => s.points));
  const totalCredits = gradedCourses.reduce((sum, c) => sum + c.credits, 0);

  // Separate courses whose assessments are 100% finalized vs still have remaining weight
  const lockedCourses = gradedCourses.filter((c) => {
    const g = gradeSummaries[c.id];
    return g && g.remainingWeight <= EPS && g.projectedPoints !== null;
  });
  const flexibleCourses = gradedCourses.filter((c) => !lockedCourses.includes(c));

  const lockedQualityPoints = lockedCourses.reduce(
    (sum, c) => sum + c.credits * (gradeSummaries[c.id]?.projectedPoints ?? 0),
    0
  );
  const flexibleCredits = flexibleCourses.reduce((sum, c) => sum + c.credits, 0);
  const maxQualityPoints = lockedQualityPoints + flexibleCredits * maxPoints;
  const maxAchievableSgpa = roundTo(maxQualityPoints / totalCredits, 2);

  if (flexibleCredits <= EPS) {
    const finalSgpa = roundTo(lockedQualityPoints / totalCredits, 2);
    return {
      feasible: finalSgpa + EPS >= targetSgpa,
      requiredAveragePoints: null,
      maxAchievableSgpa,
      necessarySummary:
        finalSgpa + EPS >= targetSgpa
          ? `All assessments are finalized. Achieved SGPA ${finalSgpa} meets target ${targetSgpa}.`
          : `All assessments are finalized at SGPA ${finalSgpa}; target ${targetSgpa} cannot be reached.`,
      sampleCombination: null,
    };
  }

  const targetTotalPoints = targetSgpa * totalCredits;
  const neededFlexiblePoints = targetTotalPoints - lockedQualityPoints;
  const requiredAveragePoints = roundTo(neededFlexiblePoints / flexibleCredits, 2);

  if (requiredAveragePoints > maxPoints + EPS) {
    return {
      feasible: false,
      requiredAveragePoints,
      maxAchievableSgpa,
      necessarySummary: `Impossible: requires ${requiredAveragePoints} average grade points across remaining ${flexibleCredits} credits (maximum possible SGPA is ${maxAchievableSgpa}).`,
      sampleCombination: null,
    };
  }

  if (requiredAveragePoints <= 0) {
    return {
      feasible: true,
      requiredAveragePoints: 0,
      maxAchievableSgpa,
      necessarySummary: `Already achieved from finalized courses alone.`,
      sampleCombination: flexibleCourses.map((c) => ({
        courseCode: c.code,
        courseName: c.name,
        credits: c.credits,
        letter: scale[scale.length - 1]?.letter ?? 'P',
        points: scale[scale.length - 1]?.points ?? 0,
      })),
    };
  }

  // Search for a balanced feasible grade-point combination for <= 6 flexible courses
  const ascendingScale = [...scale].sort((a, b) => a.points - b.points);
  let sampleCombination: TargetGPASolution['sampleCombination'] = null;

  if (flexibleCourses.length <= 6) {
    // Pick lowest scale entries >= requiredAveragePoints as starting baseline, then adjust minimally
    const assignments = flexibleCourses.map((c) => {
      const match = ascendingScale.find((s) => s.points + EPS >= requiredAveragePoints) ?? ascendingScale[ascendingScale.length - 1];
      return { course: c, entry: match };
    });

    // Try stepping down courses gently while staying >= targetTotalPoints for minimal realistic combination
    let currentPts = lockedQualityPoints + assignments.reduce((s, a) => s + a.course.credits * a.entry.points, 0);
    for (let i = 0; i < assignments.length; i++) {
      const idx = ascendingScale.findIndex((s) => s.letter === assignments[i].entry.letter);
      if (idx > 0) {
        const lower = ascendingScale[idx - 1];
        const diff = assignments[i].course.credits * (assignments[i].entry.points - lower.points);
        if (currentPts - diff + EPS >= targetTotalPoints) {
          assignments[i].entry = lower;
          currentPts -= diff;
        }
      }
    }

    if (currentPts + EPS >= targetTotalPoints) {
      sampleCombination = assignments.map((a) => ({
        courseCode: a.course.code,
        courseName: a.course.name,
        credits: a.course.credits,
        letter: a.entry.letter,
        points: a.entry.points,
      }));
    }
  }

  return {
    feasible: true,
    requiredAveragePoints,
    maxAchievableSgpa,
    necessarySummary: `Requires a necessary average of ${requiredAveragePoints} grade points across ${flexibleCredits} unfinalized credits.`,
    sampleCombination,
  };
}

/**
 * Adaptive Study Planner Engine
 * priority = 0.4*urgency + 0.3*weakness + 0.2*importance + 0.1*workload
 */
export interface TaskPriorityResult {
  task: Task;
  priority: number;
  urgency: number;
  weakness: number;
  importance: number;
  workload: number;
  isOverdue: boolean;
  daysUntilDue: number;
  explanation: string;
}

export function computeTaskPriority(
  task: Task,
  courseMastery: number,
  referenceISO: string
): TaskPriorityResult {
  const refMs = new Date(referenceISO).getTime();
  const dueMs = new Date(task.due_at).getTime();
  const daysUntilDue = (dueMs - refMs) / (1000 * 60 * 60 * 24);
  const isOverdue = daysUntilDue < 0;

  const urgency = isOverdue ? 100 : clamp(100 * (1 - daysUntilDue / 14), 0, 100);
  const weakness = clamp(100 - clamp(courseMastery, 0, 100), 0, 100);
  const importance = clamp(task.importance, 1, 5) * 20;
  const workload = Math.min(100, (Math.max(0, task.remaining_minutes) / 180) * 100);

  const priority = roundTo(0.4 * urgency + 0.3 * weakness + 0.2 * importance + 0.1 * workload, 2);

  const factors: string[] = [];
  if (isOverdue) {
    factors.push('overdue deadline (urgency 100)');
  } else if (daysUntilDue <= 3) {
    factors.push(`due in ${Math.max(0, Math.ceil(daysUntilDue))}d (urgency ${Math.round(urgency)})`);
  }
  if (weakness >= 40) {
    factors.push(`low subject mastery (${Math.round(courseMastery)}%)`);
  }
  if (task.importance >= 4) {
    factors.push(`high importance (${task.importance}/5)`);
  }
  if (task.remaining_minutes >= 120) {
    factors.push(`${task.remaining_minutes}m workload`);
  }

  return {
    task,
    priority,
    urgency: roundTo(urgency, 1),
    weakness: roundTo(weakness, 1),
    importance: roundTo(importance, 1),
    workload: roundTo(workload, 1),
    isOverdue,
    daysUntilDue: roundTo(daysUntilDue, 2),
    explanation: factors.length > 0 ? factors.join(' · ') : 'balanced schedule priority',
  };
}

export interface PlannerGenerationResult {
  preservedSessions: StudySession[];
  generatedSessions: StudySession[];
  allSessions: StudySession[];
  prioritizedTasks: TaskPriorityResult[];
  unscheduledTasks: Array<{ taskId: string; title: string; unscheduledMinutes: number; reason: string }>;
  totalUnscheduledMinutes: number;
}

export function generateStudySchedule(params: {
  userId: string;
  semesterId: string;
  tasks: Task[];
  courses: Course[];
  existingSessions: StudySession[];
  dailyStudyMinutes: number;
  referenceISO: string;
  daysHorizon?: number;
}): PlannerGenerationResult {
  const {
    userId,
    semesterId,
    tasks,
    courses,
    existingSessions,
    dailyStudyMinutes,
    referenceISO,
    daysHorizon = 7,
  } = params;

  const courseMap = new Map(courses.map((c) => [c.id, c]));

  // Keep completed and pinned sessions untouched
  const preservedSessions = existingSessions.filter(
    (s) => s.status === 'completed' || s.pinned
  );

  // Track already-allocated minutes per task from pinned (not yet completed) sessions
  const pinnedMinutesByTask = new Map<string, number>();
  for (const s of preservedSessions) {
    if (s.status === 'scheduled' && s.pinned) {
      const mins = Math.max(
        0,
        Math.round((new Date(s.end_at).getTime() - new Date(s.start_at).getTime()) / 60000)
      );
      pinnedMinutesByTask.set(s.task_id, (pinnedMinutesByTask.get(s.task_id) ?? 0) + mins);
    }
  }

  const activeTasks = tasks.filter((t) => t.status !== 'completed' && t.remaining_minutes > 0);
  const prioritizedTasks = activeTasks
    .map((task) => {
      const mastery = task.course_id ? (courseMap.get(task.course_id)?.mastery ?? 70) : 70;
      return computeTaskPriority(task, mastery, referenceISO);
    })
    .sort((a, b) => b.priority - a.priority);

  const refDate = new Date(referenceISO);

  // Build daily slot windows from 17:00 onward (or after reference time if today)
  interface DaySlot {
    dateKey: string;
    availableMinutes: number;
    occupiedIntervals: Array<{ startMs: number; endMs: number }>;
    dayStartMs: number;
    dayEndMs: number;
  }

  const daySlots: DaySlot[] = [];
  for (let d = 0; d < daysHorizon; d++) {
    const dayDate = new Date(refDate);
    dayDate.setDate(dayDate.getDate() + d);
    const yyyy = dayDate.getFullYear();
    const mm = String(dayDate.getMonth() + 1).padStart(2, '0');
    const dd = String(dayDate.getDate()).padStart(2, '0');
    const dateKey = `${yyyy}-${mm}-${dd}`;

    // Evening study block starting 17:00 local-ish or next hour if reference is later on day 0
    const windowStart = new Date(dayDate);
    windowStart.setHours(16, 0, 0, 0);
    if (d === 0 && refDate.getTime() > windowStart.getTime()) {
      const nextSlot = new Date(refDate.getTime() + 15 * 60000);
      nextSlot.setSeconds(0, 0);
      windowStart.setTime(nextSlot.getTime());
    }
    const windowEnd = new Date(dayDate);
    windowEnd.setHours(23, 30, 0, 0);

    const occupiedIntervals: Array<{ startMs: number; endMs: number }> = [];
    let usedMinutes = 0;

    for (const s of preservedSessions) {
      const sDate = new Date(s.start_at);
      const sKey = `${sDate.getFullYear()}-${String(sDate.getMonth() + 1).padStart(2, '0')}-${String(sDate.getDate()).padStart(2, '0')}`;
      if (sKey === dateKey) {
        const sMs = sDate.getTime();
        const eMs = new Date(s.end_at).getTime();
        occupiedIntervals.push({ startMs: sMs, endMs: eMs });
        usedMinutes += Math.max(0, Math.round((eMs - sMs) / 60000));
      }
    }

    const availableMinutes = Math.max(0, dailyStudyMinutes - usedMinutes);
    daySlots.push({
      dateKey,
      availableMinutes,
      occupiedIntervals,
      dayStartMs: windowStart.getTime(),
      dayEndMs: Math.min(windowEnd.getTime(), windowStart.getTime() + 7.5 * 3600000),
    });
  }

  function findNextFreeStart(slot: DaySlot, durationMin: number): number | null {
    const durationMs = durationMin * 60000;
    const sorted = [...slot.occupiedIntervals].sort((a, b) => a.startMs - b.startMs);
    let cursor = slot.dayStartMs;

    for (const interval of sorted) {
      if (cursor + durationMs <= interval.startMs) {
        return cursor;
      }
      if (cursor < interval.endMs + 10 * 60000) {
        cursor = Math.max(cursor, interval.endMs + 10 * 60000);
      }
    }

    if (cursor + durationMs <= slot.dayEndMs) {
      return cursor;
    }
    return null;
  }

  const generatedSessions: StudySession[] = [];
  const unscheduledTasks: PlannerGenerationResult['unscheduledTasks'] = [];
  let sessionSeq = 1;

  for (const item of prioritizedTasks) {
    const pinnedMins = pinnedMinutesByTask.get(item.task.id) ?? 0;
    let remainingToSchedule = Math.max(0, item.task.remaining_minutes - pinnedMins);
    const dueMs = new Date(item.task.due_at).getTime();

    for (const slot of daySlots) {
      if (remainingToSchedule <= 0) break;
      if (slot.availableMinutes <= 0) continue;

      // Respect deadline for non-overdue tasks if possible
      if (!item.isOverdue && slot.dayStartMs > dueMs) {
        continue;
      }

      while (remainingToSchedule > 0 && slot.availableMinutes >= Math.min(25, remainingToSchedule)) {
        // Choose block length between 25 and 50 minutes (or final remainder if < 25)
        let blockMin: number;
        if (remainingToSchedule >= 50) {
          blockMin = Math.min(50, slot.availableMinutes);
        } else if (remainingToSchedule >= 25) {
          blockMin = Math.min(remainingToSchedule, slot.availableMinutes);
        } else {
          blockMin = Math.min(remainingToSchedule, slot.availableMinutes);
        }

        if (blockMin < 25 && remainingToSchedule >= 25) {
          break;
        }

        const startMs = findNextFreeStart(slot, blockMin);
        if (startMs === null) {
          break;
        }

        // Do not schedule past task deadline unless overdue
        if (!item.isOverdue && startMs > dueMs) {
          break;
        }

        const endMs = startMs + blockMin * 60000;
        slot.occupiedIntervals.push({ startMs, endMs });
        slot.availableMinutes -= blockMin;
        remainingToSchedule -= blockMin;

        generatedSessions.push({
          id: `ses-gen-${Date.now()}-${sessionSeq++}`,
          user_id: userId,
          semester_id: semesterId,
          task_id: item.task.id,
          start_at: new Date(startMs).toISOString(),
          end_at: new Date(endMs).toISOString(),
          status: 'scheduled',
          pinned: false,
          late_warning: item.isOverdue || endMs > dueMs,
        });
      }
    }

    if (remainingToSchedule > 0) {
      unscheduledTasks.push({
        taskId: item.task.id,
        title: item.task.title,
        unscheduledMinutes: remainingToSchedule,
        reason: item.isOverdue
          ? 'Daily study capacity exceeded in the 7-day window.'
          : 'Insufficient daily study minutes available before deadline.',
      });
    }
  }

  const allSessions = [...preservedSessions, ...generatedSessions].sort(
    (a, b) => new Date(a.start_at).getTime() - new Date(b.start_at).getTime()
  );

  const totalUnscheduledMinutes = unscheduledTasks.reduce((s, u) => s + u.unscheduledMinutes, 0);

  return {
    preservedSessions,
    generatedSessions,
    allSessions,
    prioritizedTasks,
    unscheduledTasks,
    totalUnscheduledMinutes,
  };
}

/**
 * Course Health & Priority Action Feed Engine
 */
export function evaluateSemesterInsights(params: {
  semester: Semester;
  courses: Course[];
  assessments: Assessment[];
  tasks: Task[];
  sessions: StudySession[];
  predictedOverrides?: Record<string, number | null>;
}): {
  courseHealth: CourseHealthSummary[];
  gradeSummaries: Record<string, CourseGradeSummary>;
  gpa: SemesterGPAResult;
  overallAttendancePct: number | null;
  totalHeld: number;
  totalAttended: number;
  upcomingDeadlinesCount: number;
  completedStudyMinutes: number;
  actionFeed: PriorityActionItem[];
} {
  const { semester, courses, assessments, tasks, sessions, predictedOverrides } = params;

  const gradeSummaries: Record<string, CourseGradeSummary> = {};
  const courseHealth: CourseHealthSummary[] = [];
  const actionFeed: PriorityActionItem[] = [];

  const refMs = new Date(semester.current_date_iso).getTime();

  let totalHeld = 0;
  let totalAttended = 0;

  for (const course of courses) {
    totalHeld += course.held;
    totalAttended += course.attended;

    const attendance = computeAttendanceMetrics(
      course.held,
      course.attended,
      course.threshold,
      course.remaining_classes
    );
    const grade = computeCourseGrade(
      course,
      assessments,
      semester.grade_scale_json,
      predictedOverrides
    );
    gradeSummaries[course.id] = grade;

    const riskReasons: string[] = [];
    if (attendance.status === 'at_risk') {
      riskReasons.push(
        attendance.recoveryPossible
          ? `Attendance at ${attendance.currentPercentage}% (below ${Math.round(course.threshold * 100)}%, needs ${attendance.recoveryNeeded} consecutive)`
          : `Attendance at ${attendance.currentPercentage}% — 100% policy unreachable`
      );
      actionFeed.push({
        id: `act-att-${course.id}`,
        category: 'attendance_recovery',
        title: `Recover ${course.code} attendance`,
        subtitle: attendance.recommendation,
        courseCode: course.code,
        urgencyLabel: `${attendance.currentPercentage}%`,
        severity: 'danger',
        targetTab: 'attendance',
        targetCourseId: course.id,
      });
    } else if (attendance.status === 'borderline') {
      riskReasons.push(`Tight attendance buffer (${attendance.safeAbsences} safe absence left)`);
    }

    const courseTasks = tasks.filter((t) => t.course_id === course.id && t.status !== 'completed');
    const overdueCourseTasks = courseTasks.filter((t) => new Date(t.due_at).getTime() < refMs);
    if (overdueCourseTasks.length > 0) {
      riskReasons.push(`${overdueCourseTasks.length} overdue deadline`);
    }

    if (
      !course.is_pass_fail &&
      grade.projectedFinalPercentage !== null &&
      grade.projectedFinalPercentage + EPS < course.target_score
    ) {
      riskReasons.push(
        `Projected ${grade.projectedFinalPercentage}% is below ${course.target_score}% target`
      );
    } else if (!course.is_pass_fail && grade.requiredStatus === 'impossible') {
      riskReasons.push(`Target ${course.target_score}% requires >100% on remaining work`);
    }

    // Imminent assessments (within 5 days and ungraded)
    const imminentAssessments = assessments.filter(
      (a) =>
        a.course_id === course.id &&
        a.actual_score === null &&
        (new Date(a.due_at).getTime() - refMs) / 86400000 <= 5 &&
        new Date(a.due_at).getTime() >= refMs
    );
    for (const a of imminentAssessments) {
      const days = Math.max(0, Math.ceil((new Date(a.due_at).getTime() - refMs) / 86400000));
      actionFeed.push({
        id: `act-ass-${a.id}`,
        category: 'imminent_assessment',
        title: `${course.code}: ${a.title}`,
        subtitle: `Worth ${Math.round(a.weight * 100)}% of final grade · max ${a.max_score} pts`,
        courseCode: course.code,
        urgencyLabel: days === 0 ? 'Due today' : `In ${days}d`,
        severity: days <= 2 ? 'warning' : 'neutral',
        targetTab: 'grades',
        targetCourseId: course.id,
      });
    }

    let healthState: CourseHealthSummary['healthState'] = 'on_track';
    if (
      attendance.status === 'at_risk' ||
      overdueCourseTasks.length > 0 ||
      grade.requiredStatus === 'impossible'
    ) {
      healthState = 'at_risk';
    } else if (riskReasons.length > 0) {
      healthState = 'watch';
    }

    courseHealth.push({
      course,
      attendance,
      grade,
      riskReasons,
      healthState,
    });
  }

  // Add tasks to action feed
  const courseCodeById = new Map(courses.map((c) => [c.id, c.code]));
  for (const t of tasks.filter((x) => x.status !== 'completed')) {
    const days = (new Date(t.due_at).getTime() - refMs) / 86400000;
    const code = t.course_id ? courseCodeById.get(t.course_id) : undefined;
    if (days < 0) {
      actionFeed.push({
        id: `act-task-${t.id}`,
        category: 'overdue',
        title: t.title,
        subtitle: `${t.remaining_minutes}m remaining · overdue by ${Math.max(1, Math.ceil(Math.abs(days)))}d`,
        courseCode: code,
        urgencyLabel: 'Overdue',
        severity: 'danger',
        targetTab: 'planner',
        targetCourseId: t.course_id ?? undefined,
      });
    } else {
      actionFeed.push({
        id: `act-task-${t.id}`,
        category: 'task',
        title: t.title,
        subtitle: `${t.remaining_minutes}m remaining · importance ${t.importance}/5`,
        courseCode: code,
        urgencyLabel: days <= 1 ? 'Due soon' : `In ${Math.ceil(days)}d`,
        severity: days <= 2 ? 'warning' : 'neutral',
        targetTab: 'assignments',
        targetCourseId: t.course_id ?? undefined,
      });
    }
  }

  const priorityOrder: Record<PriorityActionItem['category'], number> = {
    overdue: 0,
    attendance_recovery: 1,
    imminent_assessment: 2,
    task: 3,
  };
  actionFeed.sort((a, b) => priorityOrder[a.category] - priorityOrder[b.category]);

  const gpa = computeSemesterGPA(courses, gradeSummaries, semester.prior_cgpa, semester.prior_credits);
  const overallAttendancePct = totalHeld > 0 ? roundTo((totalAttended / totalHeld) * 100, 2) : null;

  const upcomingDeadlinesCount = tasks.filter((t) => {
    if (t.status === 'completed') return false;
    const days = (new Date(t.due_at).getTime() - refMs) / 86400000;
    return days <= 7;
  }).length;

  const completedStudyMinutes = sessions
    .filter((s) => s.status === 'completed')
    .reduce((sum, s) => {
      const mins = Math.max(
        0,
        Math.round((new Date(s.end_at).getTime() - new Date(s.start_at).getTime()) / 60000)
      );
      return sum + mins;
    }, 0);

  return {
    courseHealth,
    gradeSummaries,
    gpa,
    overallAttendancePct,
    totalHeld,
    totalAttended,
    upcomingDeadlinesCount,
    completedStudyMinutes,
    actionFeed,
  };
}

/**
 * Academic Digital Twin Simulation (Pure, Read-Only over Baseline)
 */
export interface DigitalTwinComparison {
  baseline: ReturnType<typeof evaluateSemesterInsights>;
  scenario: ReturnType<typeof evaluateSemesterInsights>;
  explanations: string[];
  hasChanges: boolean;
}

export function applyDigitalTwin(params: {
  semester: Semester;
  courses: Course[];
  assessments: Assessment[];
  tasks: Task[];
  sessions: StudySession[];
  twin: DigitalTwinPayload;
}): DigitalTwinComparison {
  const { semester, courses, assessments, tasks, sessions, twin } = params;

  const baseline = evaluateSemesterInsights({
    semester,
    courses,
    assessments,
    tasks,
    sessions,
  });

  const simCourses = courses.map((c) => {
    const delta = twin.courseDeltas[c.id];
    if (!delta) return c;
    const addAttend = Math.max(0, Math.floor(delta.addAttend));
    const addMiss = Math.max(0, Math.floor(delta.addMiss));
    return {
      ...c,
      held: c.held + addAttend + addMiss,
      attended: c.attended + addAttend,
      remaining_classes: Math.max(0, c.remaining_classes - addAttend - addMiss),
    };
  });

  const simDailyMinutes =
    twin.dailyStudyMinutes !== null ? twin.dailyStudyMinutes : semester.daily_study_minutes;
  const simSemester: Semester = {
    ...semester,
    daily_study_minutes: simDailyMinutes,
  };

  const scenario = evaluateSemesterInsights({
    semester: simSemester,
    courses: simCourses,
    assessments,
    tasks,
    sessions,
    predictedOverrides: twin.assessmentPredictions,
  });

  const explanations: string[] = [];

  for (let i = 0; i < courses.length; i++) {
    const baseH = baseline.courseHealth[i];
    const simH = scenario.courseHealth[i];
    if (baseH.attendance.currentPercentage !== simH.attendance.currentPercentage) {
      const crossed =
        baseH.attendance.status !== simH.attendance.status
          ? ` (status shifted from ${baseH.attendance.status.replace('_', ' ')} to ${simH.attendance.status.replace('_', ' ')})`
          : '';
      explanations.push(
        `${baseH.course.code} attendance: ${baseH.attendance.currentPercentage ?? 0}% -> ${simH.attendance.currentPercentage ?? 0}%${crossed}.`
      );
    }
    if (baseH.grade.projectedFinalPercentage !== simH.grade.projectedFinalPercentage) {
      explanations.push(
        `${baseH.course.code} projected score: ${baseH.grade.projectedFinalPercentage ?? 'N/A'}% -> ${simH.grade.projectedFinalPercentage ?? 'N/A'}% (${simH.grade.projectedLetter ?? 'ungraded'}).`
      );
    }
  }

  if (baseline.gpa.sgpa !== scenario.gpa.sgpa) {
    explanations.push(
      `Hypothetical SGPA shifts from ${baseline.gpa.sgpa ?? 'N/A'} to ${scenario.gpa.sgpa ?? 'N/A'}.`
    );
  }
  if (baseline.gpa.cgpa !== scenario.gpa.cgpa) {
    explanations.push(
      `Hypothetical CGPA shifts from ${baseline.gpa.cgpa ?? 'N/A'} to ${scenario.gpa.cgpa ?? 'N/A'}.`
    );
  }
  if (simDailyMinutes !== semester.daily_study_minutes) {
    const weeklyDiff = (simDailyMinutes - semester.daily_study_minutes) * 7;
    explanations.push(
      `Daily study budget changed to ${simDailyMinutes}m/day (${weeklyDiff >= 0 ? '+' : ''}${weeklyDiff}m/week capacity).`
    );
  }

  return {
    baseline,
    scenario,
    explanations,
    hasChanges: explanations.length > 0,
  };
}

/**
 * CSV Bulk Import Parser & Validator
 * Expected header: code,name,credits,classes_held,classes_attended,attendance_threshold
 */
export interface ParsedCourseRow {
  rowNumber: number;
  code: string;
  name: string;
  credits: number;
  held: number;
  attended: number;
  threshold: number;
}

export interface CsvParseResult {
  valid: boolean;
  rows: ParsedCourseRow[];
  errors: Array<{ rowNumber: number; message: string }>;
}

export const CSV_TEMPLATE_CONTENT = [
  'code,name,credits,classes_held,classes_attended,attendance_threshold',
  'CS401,Distributed Systems,4,20,18,75',
  'CS402,Machine Learning,4,24,17,75',
  'MA301,Discrete Mathematics,3,15,14,80',
].join('\n');

export function parseCourseCsv(csvText: string, existingCodes: string[] = []): CsvParseResult {
  const lines = csvText
    .replace(/\r\n/g, '\n')
    .replace(/\r/g, '\n')
    .split('\n')
    .map((l) => l.trim())
    .filter((l) => l.length > 0);

  if (lines.length < 2) {
    return {
      valid: false,
      rows: [],
      errors: [{ rowNumber: 1, message: 'CSV must include header row and at least one course row.' }],
    };
  }

  const expectedHeaders = [
    'code',
    'name',
    'credits',
    'classes_held',
    'classes_attended',
    'attendance_threshold',
  ];
  const actualHeaders = lines[0].split(',').map((h) => h.trim().toLowerCase());
  const headersMatch =
    actualHeaders.length === expectedHeaders.length &&
    expectedHeaders.every((h, idx) => actualHeaders[idx] === h);

  if (!headersMatch) {
    return {
      valid: false,
      rows: [],
      errors: [
        {
          rowNumber: 1,
          message: `Invalid header row. Expected: ${expectedHeaders.join(',')}`,
        },
      ],
    };
  }

  const seenCodes = new Set(existingCodes.map((c) => c.trim().toUpperCase()));
  const rows: ParsedCourseRow[] = [];
  const errors: Array<{ rowNumber: number; message: string }> = [];

  for (let i = 1; i < lines.length; i++) {
    const rowNumber = i + 1;
    const cols = lines[i].split(',').map((c) => c.trim());
    if (cols.length !== 6) {
      errors.push({ rowNumber, message: `Expected 6 columns, found ${cols.length}.` });
      continue;
    }

    const [rawCode, name, rawCredits, rawHeld, rawAttended, rawThreshold] = cols;
    const code = rawCode.toUpperCase();

    if (!code || code.length > 20) {
      errors.push({ rowNumber, message: 'Course code is required (max 20 chars).' });
      continue;
    }
    if (!name || name.length > 120) {
      errors.push({ rowNumber, message: 'Course name is required.' });
      continue;
    }
    if (seenCodes.has(code)) {
      errors.push({ rowNumber, message: `Duplicate course code "${code}".` });
      continue;
    }

    const credits = Number(rawCredits);
    const held = Number(rawHeld);
    const attended = Number(rawAttended);
    const thresholdPct = Number(rawThreshold);

    if (!Number.isFinite(credits) || credits <= 0 || credits > 20) {
      errors.push({ rowNumber, message: 'Credits must be a positive number (<= 20).' });
      continue;
    }
    if (!Number.isInteger(held) || held < 0) {
      errors.push({ rowNumber, message: 'classes_held must be a non-negative integer.' });
      continue;
    }
    if (!Number.isInteger(attended) || attended < 0 || attended > held) {
      errors.push({
        rowNumber,
        message: 'classes_attended must be an integer between 0 and classes_held.',
      });
      continue;
    }
    if (!Number.isFinite(thresholdPct) || thresholdPct <= 0 || thresholdPct > 100) {
      errors.push({
        rowNumber,
        message: 'attendance_threshold must be a percentage > 0 and <= 100.',
      });
      continue;
    }

    seenCodes.add(code);
    rows.push({
      rowNumber,
      code,
      name,
      credits,
      held,
      attended,
      threshold: roundTo(thresholdPct / 100, 4),
    });
  }

  return {
    valid: errors.length === 0 && rows.length > 0,
    rows,
    errors,
  };
}

export function isValidHttpUrl(urlString: string): boolean {
  try {
    const parsed = new URL(urlString);
    return parsed.protocol === 'http:' || parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

export function buildIcsCalendar(
  semesterName: string,
  sessions: StudySession[],
  tasks: Task[],
  courses: Course[]
): string {
  const courseMap = new Map(courses.map((c) => [c.id, c.code]));
  const taskMap = new Map(tasks.map((t) => [t.id, t]));

  const formatIcsDate = (iso: string) => {
    const d = new Date(iso);
    return d.toISOString().replace(/[-:]/g, '').split('.')[0] + 'Z';
  };

  const escapeIcs = (str: string) =>
    str.replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\n/g, '\\n');

  const lines: string[] = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//UniPilot//Academic Intelligence//EN',
    `X-WR-CALNAME:${escapeIcs(`UniPilot - ${semesterName}`)}`,
  ];

  for (const s of sessions) {
    if (s.status === 'skipped') continue;
    const task = taskMap.get(s.task_id);
    const code = task?.course_id ? courseMap.get(task.course_id) : undefined;
    const summary = `${code ? `[${code}] ` : ''}Study: ${task?.title ?? 'Session'}`;
    lines.push(
      'BEGIN:VEVENT',
      `UID:${s.id}@unipilot.local`,
      `DTSTAMP:${formatIcsDate(new Date().toISOString())}`,
      `DTSTART:${formatIcsDate(s.start_at)}`,
      `DTEND:${formatIcsDate(s.end_at)}`,
      `SUMMARY:${escapeIcs(summary)}`,
      `DESCRIPTION:${escapeIcs(`Status: ${s.status}${s.pinned ? ' (Pinned)' : ''}`)}`,
      'END:VEVENT'
    );
  }

  for (const t of tasks) {
    if (t.status === 'completed') continue;
    const code = t.course_id ? courseMap.get(t.course_id) : undefined;
    const startIso = new Date(new Date(t.due_at).getTime() - 30 * 60000).toISOString();
    lines.push(
      'BEGIN:VEVENT',
      `UID:due-${t.id}@unipilot.local`,
      `DTSTAMP:${formatIcsDate(new Date().toISOString())}`,
      `DTSTART:${formatIcsDate(startIso)}`,
      `DTEND:${formatIcsDate(t.due_at)}`,
      `SUMMARY:${escapeIcs(`Due: ${code ? `[${code}] ` : ''}${t.title}`)}`,
      `DESCRIPTION:${escapeIcs(t.description || `Remaining: ${t.remaining_minutes}m`)}`,
      'END:VEVENT'
    );
  }

  lines.push('END:VCALENDAR');
  return lines.join('\r\n');
}
