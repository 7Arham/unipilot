# UniPilot

> **Don't just survive college. Navigate it.**

UniPilot is a full-stack academic intelligence platform that turns raw attendance counts, partial assessment scores, assignment deadlines, and daily study capacity into clear, actionable decisions. Its signature **Academic Digital Twin** provides a live what-if simulation sandbox that lets students test skipped classes, predicted exam marks, and study budgets side-by-side against real records without ever mutating baseline data.

---

## Core Capabilities

| Module | What It Does |
| :--- | :--- |
| **Overview Dashboard** | Displays a top-priority decision hero, four live metrics (weighted overall attendance, projected SGPA/CGPA, 7-day deadlines, completed study minutes), a prioritized action feed, upcoming study blocks, and an attendance-vs-threshold chart. |
| **Academic Digital Twin** | Global slide-over simulation drawer accessible from any screen. Adjust future attended/skipped classes, predicted assessment scores, and daily study budgets with real-time baseline vs. scenario comparisons, plain-English explanations, and named scenario saving. |
| **Attendance Intelligence** | Tracks held and attended classes per course against custom policy thresholds, computes safe skips or consecutive classes required to recover, detects mathematical impossibility (`100%` target after an absence), supports `+ Attended` / `+ Missed` / `Undo`, and provides a live what-if slider. |
| **Grade Lab & Target Solver** | Separates earned weighted percentage from projected final percentage (keeping ungraded assessments unknown, never zero), computes the required average on remaining work, calculates credit-weighted SGPA and cumulative CGPA (excluding pass/fail courses), and solves feasible grade combinations on a customizable 10-point scale. |
| **Adaptive Study Planner** | Ranks open tasks deterministically, schedules non-overlapping 25–50 minute study blocks within daily capacity, preserves completed and pinned sessions during regeneration, prevents double-counting on completion, and surfaces any unscheduled overflow minutes. |
| **Assignments** | Combines personal tasks and faculty-published course assignments with filters by course, status, and overdue deadlines. |
| **Resources** | Course-tagged academic reference library (`http://` / `https://` validated) with search, type filtering, and personal bookmarks. |
| **Faculty Bridge** | Includes a clearly labeled demo role switcher (`Student` / `Faculty Simulation`) allowing students to submit course support tickets and faculty to publish course assignments or resolve tickets with reply and timestamp tracking. |
| **Settings & Exports** | Switch or create blank semesters, edit courses and grading scales, bulk-import courses via validated CSV with row-level error preview, monitor Supabase persistence status, toggle Light/Dark mode, reset demo data, and export `.ics` calendars, `supabase/schema.sql`, or the complete project `.zip`. |

---

## Deterministic Decision Formulas

UniPilot avoids black-box predictions—every calculation is transparent and deterministic:

- **Attendance Safety & Recovery**:
  - **Safe consecutive absences**: $\max\left(0, \left\lfloor \frac{A}{r} - H \right\rfloor\right)$
  - **Minimum consecutive classes to recover** ($r < 1$): $\max\left(0, \left\lceil \frac{rH - A}{1 - r} \right\rceil\right)$
  - **100% policy ($r = 1$)**: Any prior absence ($A < H$) marks recovery mathematically impossible.
- **Grade Lab & Cumulative GPA**:
  - **Required average on remaining assessments**: $\frac{\text{Target Fraction} - \text{Earned Weighted Fraction}}{\text{Remaining Weight}}$
  - **Credit-weighted SGPA**: $\frac{\sum (\text{Credits}_i \times \text{GradePoints}_i)}{\sum \text{Credits}_i}$ (Pass/Fail and incomplete courses excluded and disclosed)
  - **Cumulative CGPA**: $\frac{(\text{Prior CGPA} \times \text{Prior Credits}) + \text{Projected Semester Quality Points}}{\text{Prior Credits} + \text{Included Semester Credits}}$
- **Study Planner Priority Score** (0–100):
  - $\text{Priority} = 0.40 \times \text{Urgency} + 0.30 \times \text{Weakness} + 0.20 \times \text{Importance} + 0.10 \times \text{Workload}$

---

## Tech Stack

- **Frontend**: React 19, TypeScript, Vite, Tailwind CSS v4, Recharts, Lucide Icons
- **Backend**: Node.js, Express, Zod validation, JSZip
- **Database**: Supabase PostgreSQL (`@supabase/supabase-js`) with automatic atomic local JSON fallback
- **Testing**: Node built-in test runner via `tsx --test`

---

## Quick Start

### Prerequisites
- Node.js 20+ and npm

### 1. Install dependencies
```bash
npm install
```

### 2. Run unit & acceptance tests
```bash
npm test
```

### 3. Start the application (development)
```bash
npm run dev
```
The unified Express API and Vite frontend run together on `http://localhost:3000`.

### 4. Type check, build, and run in production
```bash
npm run lint
npm run build
npm start
```

---

## Connecting Supabase PostgreSQL

Out of the box, UniPilot runs with an **atomic local JSON persistence store** (`data/unipilot-store.json`) seeded with a 6-course mixed-risk demo semester so every workflow works immediately without external setup.

To connect a live Supabase PostgreSQL database:

1. Open your Supabase project's **SQL Editor** and execute `supabase/schema.sql` (also downloadable inside the app under **Settings → Supabase Database Status**).
2. Configure the following server-side environment variables (see `.env.example` — never expose `SUPABASE_SERVICE_ROLE_KEY` in client `VITE_` variables):
   ```env
   SUPABASE_URL="https://your-project-id.supabase.co"
   SUPABASE_SERVICE_ROLE_KEY="your-supabase-service-role-key"
   ```
3. Restart the server (`npm run dev` or `npm start`). UniPilot automatically connects to Supabase, seeds the demo semester if tables are empty, and persists all mutations to PostgreSQL.

---

## CSV Bulk Import Format

To bulk-import courses in **Settings → CSV Bulk Course Import**, use the following headers (`attendance_threshold` in percent):

```csv
code,name,credits,classes_held,classes_attended,attendance_threshold
CS401,Distributed Systems,4,20,18,75
CS402,Machine Learning,4,24,17,75
MA301,Discrete Mathematics,3,15,14,80
```

Imports are validated atomically on both client preview and server: duplicate codes, non-integer counts, `classes_attended > classes_held`, or out-of-range thresholds reject cleanly with row-by-row error details.

---

## Keyboard Shortcuts & Exports

- **`Cmd + K` / `Ctrl + K`**: Open the Command Palette to jump between views, courses, tasks, Digital Twin, or Light/Dark mode.
- **Calendar Export**: `GET /api/export/ics?semesterId=...` downloads scheduled study blocks and deadlines as an RFC 5545 `.ics` file.
- **Project Archive**: `GET /api/export/project.zip` (or **Settings → Download Project (.zip)**) packages the clean source repository.

---

## Prototype Scope & Notes

- Demo data is fictional and designed to demonstrate mixed attendance, grading, and deadline scenarios.
- Role switching in **Faculty Bridge** is a simulated demo workflow and not a replacement for institutional SSO or production authentication.
- Calculations reflect user-configured thresholds and grading scales and do not constitute official university grade guarantees.

---

## Prompts Used to Create This Project

Below are the prompts and requirements provided during the creation of UniPilot:

1. **Initial Specification & PRD Prompt**:
   > *"Follow all the instructions of PRD and build accordingly, the complete project, in a format that it wont take any extra prompts or effort to do anything else. Also use Supabase for database instead of SQL Lite."*
   - Paired with the attached **UniPilot PRD (`UniPilot_PRD_1__a3257911.md`)** specifying the Academic Digital Twin, Attendance Intelligence, Grade Lab, Adaptive Study Planner, Assignments, Faculty Bridge, Resources, Semester Setup/CSV Import, UI/UX tokens, and mathematical acceptance tests.

2. **Clarifying Configuration Decisions**:
   - **Database Persistence**: *"Supabase with local fallback until keys added"*
   - **Feature Scope**: *"Full P0 and P1 scope"*
   - **Default Grading Scale**: *"10-point CGPA scale matching PRD tests"*

3. **Execution & Packaging Prompt**:
   > *"proceed with the implementation and give the complete zip file of the project"*

4. **Presentation, Documentation & Environment Follow-Ups**:
   > *"tell me what each of that tb does for brief presentation"*
   > *"create a professional read me file for this(kudos the project was good)"*
   > *"how do download this zip file"*
   > *"int the code, where are theACTUAL ENV FILE AND KEYS"*
   > *"Update the readme file by including the prompts I used to create this project"*

