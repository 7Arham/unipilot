# UniPilot — Product Requirements Document & AI Coding Specification
**Don't just survive college. Navigate it.**

Version 1.0 | 60-minute hackathon MVP | Academic intelligence platform

## 1. Product vision
UniPilot transforms attendance, grades, deadlines and available study time into actionable academic decisions. Traditional portals report what happened; UniPilot explains what to do next. The signature feature is an Academic Digital Twin: an editable what-if simulation that never modifies actual records unless the student explicitly saves a real update.

## 2. Users and outcomes
- Student: know whether attendance is safe, what grades are needed, what to study today, and which deadline matters most.
- Faculty: publish assignments and respond to student support requests for assigned courses.
- Administrator (stretch): manage courses, grading scales and attendance policies. Do not build an entire ERP.
- Success: a judge can import or enter a custom semester, simulate a missed class, see a recovery plan, simulate a grade, complete a task, and refresh without losing data.

## 3. Scope and priority
| Priority | Feature | Definition of done |
|---|---|---|
| P0 | Personalized dashboard | Live derived metrics, actionable cards and navigation |
| P0 | Attendance intelligence | Per-course records, threshold, absence and recovery simulation |
| P0 | Grade lab | Credit-weighted GPA, target feasibility and scenario comparison |
| P0 | Study planner | Deadline-aware scheduling, editable sessions, completion persistence |
| P0 | Semester setup | Custom courses, credits, attendance, assessment weights, optional CSV import |
| P0 | Backend | Persistent database, validated APIs, seeded demo, error handling |
| P1 | Faculty bridge | Publish assignment, student support ticket, faculty status update |
| P1 | Academic resources | Search/filter links and bookmarks, course association |
| P1 | Command palette, theme | Keyboard navigation, light/dark toggle |
| P2 | Calendar export, authentication provider, notifications, PDF parsing | Only after core acceptance tests pass |

## 4. Experience architecture
Sidebar: Overview / Attendance / Grade Lab / Study Planner / Assignments / Resources / Faculty Bridge / Settings. Only expose routes that work. Responsive bottom navigation for core pages on mobile; additional pages in More. Topbar: semester switcher, search, demo indicator, profile. Dashboard includes greeting, next class (if timetable data exists), four KPI cards, priority action feed, weekly calendar, course health cards and a prominent Open Digital Twin action. Every card leads to a useful drilldown. Provide a seeded demo and a blank-semester setup flow.

## 5. Functional requirements
### 5.1 Academic Digital Twin (P0)
A global scenario drawer or dedicated page with controls for skipped/attended future classes, predicted assessment scores and weekly study availability. Compare baseline vs scenario in real time. Show attendance threshold crossings, predicted GPA when enough scores are available, and revised study workload. Explain each changed metric. Reset scenario restores baseline. Save named scenario if time allows; never mutate actual attendance/grades from simulation. Label all forecasts as hypothetical, not guarantees.

### 5.2 Attendance intelligence (P0)
For each course store held H, attended A, required fraction r (0 < r <= 1). Enforce integer counts and 0 <= A <= H. Current attendance is A/H; H=0 displays Not started. If r < 1, minimum consecutive attended classes to reach threshold = max(0, ceil((rH-A)/(1-r))). At r=1 any prior absence makes perfect attendance unreachable; if no absences, already safe once classes have started. Safe additional consecutive absences = max(0, floor(A/r-H)). Use tolerance for floating-point rounding or integer arithmetic; when already below threshold show zero safe absences and a recovery warning. Scenario attendance = (A+x)/(H+x+y) for future attended x and missed y. If remaining scheduled classes are known, show whether recovery is feasible within that limit. Never imply a policy applies to all institutions. Allow per-course threshold, record actual attended/missed session, undo via transaction or edit counts. Show progress bars, threshold line, what-if slider, and concrete recommendation.

### 5.3 Grade Lab (P0)
Course score = sum(weight_i * score_i/max_i), with weights expressed as fractions summing to 1. Unrecorded assessments are unknown, not zero. Show earned weighted percentage separately from projected final percentage. Require explicit predicted values for ungraded components to project a final grade. Required average percentage on remaining assessments = (target fraction - earned weighted fraction)/remaining weight; show already reached, feasible, impossible, or no remaining assessment accordingly. GPA = sum(credits * grade points)/sum(credits), using configurable percentage-to-grade-point mapping (demo scale only). CGPA = (prior CGPA * prior completed credits + projected semester quality points)/(prior credits + semester credits). Validate scale, score bounds and credits; do not apply GPA to pass/fail courses. For incomplete courses label projected GPA, and disclose excluded credits when appropriate. Target GPA solver: search grade-point combinations for small course counts or calculate required average grade points across remaining credits; clearly label necessary average vs guaranteed feasible combination. Provide comparison of baseline and scenario, course sliders, and achievable target warnings. No claims of exact institutional grades unless policy configured.

### 5.4 Adaptive study planner (P0)
Inputs: deadlines, estimated remaining minutes, subject mastery self-rating (0–100), importance (1–5), available daily study minutes. Rule-based priority = 0.4 urgency + 0.3 weakness + 0.2 importance + 0.1 workload, each normalized 0–100. Urgency = 100 if overdue, else clamp(100*(1-days_until_due/14),0,100); weakness = 100-mastery; importance = importance*20; workload = min(100,remaining_minutes/180*100). Sort by priority, schedule 25–50 minute blocks into available daily slots, respect deadlines, avoid overlaps and past time. Explicitly show unscheduled minutes if capacity insufficient; overdue tasks can be scheduled with late warning. Regenerate future uncompleted blocks only, preserving completed and pinned sessions. Users can edit, reschedule, mark complete; update remaining work once only. Explain recommendation with factors. No API key needed. Store dates in ISO format and use local timezone for display.

### 5.5 Assignments and faculty bridge
Student can create personal tasks and view course assignments; filter by course, status and deadline. Faculty demo role can publish assignment for assigned course; enrolled students see it. Student requests help on a course with title, description and category; faculty updates Open -> In progress -> Resolved with optional reply. Persist audit events. Avoid exposing student data across accounts. If using demo role switching, visibly label it as simulation and do not claim production authentication.

### 5.6 Resources
Course-tagged links with title, type, description and bookmark. Search/filter. Validate HTTP(S) URLs; no fabricated live content or file parsing. Seed sample links clearly; allow user-added resources. Optional calendar export as ICS.

### 5.7 Semester setup and custom data
Create semester, name, current date, previous CGPA and credits, grade scale. Add/edit/delete courses with code, name, credits, attendance threshold and counts. Include template CSV with headers code,name,credits,classes_held,classes_attended,attendance_threshold (threshold in percent). Preview valid rows, identify errors by row, reject invalid import atomically, detect duplicate course codes. Use server validation. Seed 5–6 fictional subjects with plausible mixed risk. All analytics must respond to custom data, not hard-coded chart values. Provide reset demo with confirmation.

## 6. Dashboard and decision engine
KPIs: overall attendance (sum attended/sum held; label weighted by class counts), projected SGPA (or not enough data), upcoming deadlines, completed study minutes. Academic health: transparent heuristic, not predictive ML. Course risk labels: Attendance at risk if below threshold; deadline at risk if overdue or workload exceeds time available; assessment concern if projected score below user target. Display reasons rather than inventing probabilities. Action feed sorts overdue work, attendance recovery, imminent assessments and ordinary tasks; each item has a direct action. Empty data states guide setup. Do not show invented trends; use actual logs or label seeded history as demo.

## 7. UI/UX design system
Visual direction: premium editorial SaaS, calm academic command center, light-first with optional dark mode. Canvas #F7F8FC; cards #FFFFFF; primary #6155F5; ink #172033; secondary #64748B; success #13835B; warning #B45309; danger #B91C1C. Use Inter or system sans, 8px spacing grid, 12–18px card radii, subtle shadows and 1px borders. Avoid excessive gradients, glassmorphism, neon, tiny text and dashboard clutter. Use a single large hero decision card, four compact metrics, balanced bento sections. Charts have axes, tooltips, accessible text equivalents. Use sparklines only when historical data exists. Motion 150–250ms, respect reduced motion. Buttons have hover/focus/disabled/loading states. Forms have inline validation. Toasts after successful writes, error retry, confirmation before destructive actions. Responsive at 360/768/1440px. Keyboard navigable, visible focus, labeled inputs, adequate contrast, status not conveyed by color alone. No broken links, fake buttons, placeholder lorem ipsum, or meaningless charts.

## 8. Stack and architecture
Default: React + TypeScript + Vite, Tailwind CSS, Lucide icons, Recharts, Express + SQLite (using available SQLite driver). One repository and one development command if practical. Use existing installed stack if it saves time. Build shared pure functions for calculations with tests; server validates all writes and returns canonical values. Use REST JSON APIs, parameterized SQL, database transactions and schema initialization. Development proxy /api to backend. Serve built frontend from backend for deployment if feasible. No paid APIs or secrets required for MVP. If SQLite driver installation fails, use an atomic local JSON file with serialized writes as a disclosed prototype fallback; never pretend it is SQLite.

## 9. Data model
- users(id, name, role, created_at); demo identities seeded.
- semesters(id, user_id, name, prior_cgpa, prior_credits, grade_scale_json).
- courses(id, semester_id, code, name, credits, held, attended, threshold, mastery, target_score); unique semester/code.
- assessments(id, course_id, title, max_score, weight, actual_score nullable, predicted_score nullable, due_at).
- tasks(id, user_id, course_id, title, due_at, estimated_minutes, remaining_minutes, importance, status).
- study_sessions(id, user_id, task_id, start_at, end_at, status, pinned).
- resources(id, course_id, title, url, type, description); bookmarks(user_id, resource_id).
- support_tickets(id, user_id, course_id, title, description, status, reply, updated_at).
- faculty_assignments and enrollments if faculty bridge implemented; attendance_events if undo/log implemented.
- scenarios(id, user_id, semester_id, name, payload_json) optional.
Use foreign keys and cascade only with explicit delete confirmation. Scope reads/writes to user and allowed courses.

## 10. API contract
GET /api/dashboard?semesterId=...; GET/POST /api/semesters; PATCH/DELETE /api/semesters/:id; GET/POST /api/courses; PATCH/DELETE /api/courses/:id; POST /api/courses/import; POST /api/courses/:id/attendance; GET/POST /api/assessments; PATCH /api/assessments/:id; GET/POST /api/tasks; PATCH/DELETE /api/tasks/:id; POST /api/planner/generate; GET /api/sessions; PATCH /api/sessions/:id; GET/POST /api/resources; POST /api/bookmarks; GET/POST /api/tickets; PATCH /api/tickets/:id; POST /api/demo/reset. Implement only endpoints for shipped features. Return 400 validation details, 404 missing, 403 unauthorized where relevant, 409 conflict, 500 generic error. Never expose stack traces. Do not store passwords in plaintext. Real auth is optional only for local demo; public deployment requires proper authentication and authorization, session protections and privacy review.

## 11. 60-minute execution plan
0–5: scaffold, database schema, seed, design tokens, app shell.
5–18: dashboard, course setup, attendance engine and UI.
18–30: grade lab and global scenario state.
30–42: tasks and study planner, persistent API integration.
42–49: CSV import, empty/error states, mobile layout.
49–55: test core flow, polish; faculty bridge only if core is stable.
55–60: verify clean startup, rehearse demo, remove unfinished routes.
If behind schedule cut resources, faculty bridge, dark mode, saved scenarios before any P0 feature. Never trade persistence or correct calculations for cosmetic extras.

## 12. Acceptance tests
- 32/40 at 75% -> 80%, 2 safe absences; skip 2 -> 76.19%, skip 3 -> 74.42%; actual record unchanged during simulation.
- 24/40 at 75% -> 24 consecutive attended classes to reach 75% (48/64). At 100% target after an absence -> impossible.
- 3 credits at grade point 9 and 4 credits at 8 -> GPA 59/7 = 8.42857.
- Prior CGPA 8 over 60 credits plus 20 credits at 9 -> CGPA 8.25.
- 40% completed weight at 75% score, target 80% -> required remaining average 83.33%.
- Invalid attendance A>H, negative credits, out-of-range scores and malformed CSV rejected.
- Planner cannot exceed availability; unscheduled tasks are visible. Completing a session twice does not double count.
- Custom course edits update charts and KPI cards; reload persists records; empty semester does not crash; mobile has no horizontal overflow.
- All visible buttons work; scenario reset does not reset actual records; failed API calls do not display success.

## 13. Demo script (2–3 minutes)
1. Open seeded dashboard: show actionable academic risk rather than a generic chart.
2. Open attendance course, simulate missing 3 classes; demonstrate threshold warning and unchanged actual record.
3. Use Grade Lab: change predicted assessment score and show required marks for target GPA; explain grade scale.
4. Add an assignment due tomorrow; regenerate planner; show changed priority and available time constraints.
5. Mark a study session complete; refresh to prove persistence.
6. If implemented, switch demo faculty role and respond to a support ticket. Finish with custom semester setup to prove this is not a static dashboard.
Pitch: UniPilot turns college data into decisions. Every metric tells the student what action to take next.

## 14. Production roadmap and limits
Prototype is not an official ERP integration, grade guarantee, or validated academic prediction model. Demo data is fictional. Future: institution SSO, authorized ERP integration, institution-specific policies, notification delivery, privacy controls, backups, audit logs and accessibility testing. Do not scrape protected student portals or use real student data without authorization.

## 15. Master instruction for coding agent
Build the runnable full-stack application now, not a mockup or a planning response. Implement P0 first in the above time order. Use the supplied formulas, dynamic data, server persistence and polished responsive design. Make reasonable defaults without stopping for nonessential questions. Do not require API keys. Do not add dead navigation, fake AI, hard-coded chart metrics or external integrations that cannot be demonstrated. Provide seed data, CSV template, README with exact startup commands, environment example if needed, and calculation tests. Run available tests and build, fix errors, and report what actually works and what was omitted. Prefer one complete end-to-end workflow over ten unfinished features. Do not claim production readiness or successful tests unless verified.
