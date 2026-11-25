# University Management System

A full-stack academic management portal for three roles: **Admin**, **Faculty** and **Student**.

**Live site:** https://university-management-system-project-kartik-1036.vercel.app (use the demo cards on the login page to sign in as each role)

- **Admin:** manage departments, courses, semesters and users; approve leave requests; post notices; schedule exams, generate seating plans and review revaluation requests; manage the timetable.
- **Faculty:** mark attendance for their own courses, enter marks, see their timetable, review revaluation requests, submit leave requests.
- **Student:** view attendance (with shortage warnings), marks and results, timetable, hall tickets and notices; request revaluation; submit leave requests.

## Tech stack

| Layer | Technology |
|---|---|
| Frontend | React, Vite, shadcn/ui, Recharts, Wouter, TanStack Query |
| API | Node.js, Express 5, JWT auth (`jsonwebtoken` + `bcryptjs`), Zod validation |
| Database | **MongoDB** with Mongoose |
| API contract | OpenAPI spec (`lib/api-spec/openapi.yaml`); typed React Query hooks and Zod schemas are generated from it with Orval |
| Monorepo | pnpm workspaces, TypeScript, esbuild |

## Project layout

| Path | What it is |
|---|---|
| `artifacts/university-ms` | The React frontend |
| `artifacts/api-server` | The Express API (`build.mjs` builds it for running; `build-vercel.mjs` builds the Vercel deployment) |
| `lib/db` | Mongoose models, the integer-id counters, the seed script and the data-validation tests |
| `lib/api-spec`, `lib/api-zod`, `lib/api-client-react` | The OpenAPI spec and the code generated from it |

## Run it locally

You start three things: MongoDB, the API and the frontend. The commands are plain `node` commands, so they behave the same in Git Bash, PowerShell, cmd, macOS and Linux (except where noted).

### Prerequisites

- **Node.js 24** and **pnpm** (`npm install -g pnpm`)
- **Git**. On Windows, run the commands below in **Git Bash**.
- **MongoDB** (see step 3)

### 1. Install

```bash
pnpm install
```

> **Windows:** use Git Bash. The install's first step calls `sh`, which plain PowerShell doesn't have.
> pnpm 12 may also print an error about esbuild's build script and add an `allowBuilds:` entry to `pnpm-workspace.yaml`. The install itself still completes. Undo that edit with `git checkout pnpm-workspace.yaml`.

### 2. Create the two environment files

They hold local settings and secrets, so they are **not** in git (`.env*.local` is ignored). Create them in the project root.

`.env.api.local`:

```
PORT=8080
NODE_ENV=development
MONGODB_URI=mongodb://127.0.0.1:27017/university_ms
SESSION_SECRET=paste-a-long-random-string-here
```

Generate a random `SESSION_SECRET` with:

```bash
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
```

`.env.web.local`:

```
PORT=25717
BASE_PATH=/
```

### 3. Start MongoDB

Use any one of these.

- **Installed MongoDB Community Server.** It normally runs as a service on port 27017, so there is nothing to start.
- **Docker:**
  ```bash
  docker run -d --name university-mongo -p 27017:27017 -v university-mongo-data:/data/db mongo:8
  ```
- **MongoDB Atlas (cloud):** put your Atlas connection string in `MONGODB_URI`. Include the database name before the `?`, for example `...mongodb.net/university_ms?retryWrites=true&w=majority`. See the troubleshooting table if the connection fails with `querySrv ECONNREFUSED`.

### 4. Load the demo data (once)

```bash
node --env-file=.env.api.local lib/db/node_modules/tsx/dist/cli.mjs lib/db/src/seed.ts
```

It loads 1 admin, 10 faculty, 20 students, 5 departments, 12 courses, attendance, marks, notices, leave requests and a timetable. It refuses to run if the database already has data. Add `--reset` at the end to wipe the database and load it again.

### 5. Start the API

```bash
node artifacts/api-server/build.mjs
```

```bash
node --env-file=.env.api.local --enable-source-maps artifacts/api-server/dist/index.mjs
```

You should see "Connected to MongoDB" and "Server listening" on port 8080. Re-run the build after changing API code.

### 6. Start the frontend

```bash
node --env-file=.env.web.local artifacts/university-ms/node_modules/vite/bin/vite.js --config artifacts/university-ms/vite.config.ts
```

Open **http://localhost:25717**. The dev server forwards `/api` requests to `http://localhost:8080` (override with `API_PROXY_TARGET`). Press `Ctrl+C` in a terminal to stop that server.

### Demo logins

| Role | Email | Password |
|---|---|---|
| Admin | `admin@university.edu` | `Admin@123` |
| Faculty | `faculty@university.edu` | `Faculty@123` |
| Student | `student@university.edu` | `Student@123` |

### Troubleshooting

| Problem | Cause and fix |
|---|---|
| `pnpm install` says `sh` is not recognized | Plain PowerShell has no `sh`. Use Git Bash. |
| API exits with "Could not connect to MongoDB" | MongoDB isn't running, or `MONGODB_URI` is wrong. Start MongoDB (step 3) and check the URI. |
| API exits with "SESSION_SECRET must be set" or "MONGODB_URI must be set" | The API was started without `--env-file=.env.api.local`, or the file is missing a value. |
| Vite says "PORT environment variable is required" | The frontend was started without `--env-file=.env.web.local`. |
| Atlas fails with `querySrv ECONNREFUSED` | Node's DNS lookup is refusing the `mongodb+srv://` record on your network. Switch your PC's DNS to `8.8.8.8` and `1.1.1.1`, or use the non-SRV "standard connection string" that Atlas offers for Drivers. |
| Login says "Too many login attempts" | The login limit is 10 attempts per 15 minutes per client. Restart the API to reset it. |
| A port is already in use | Something else uses 8080, 25717 or 27017. Stop it, or change `PORT` in the env files (and `API_PROXY_TARGET` if you move the API). |
| A Delete button does nothing in an embedded browser | The delete buttons that ask "are you sure?" use the browser's own dialog (for example on the Departments page), which some embedded browsers block. Use a normal browser. |

## Tests

The data-validation tests cover required fields, enums, ranges, unique constraints, defaults and id allocation. They run against a throwaway in-memory MongoDB, so nothing needs to be installed or provisioned.

```bash
pnpm --filter @workspace/db run test
```

The first run downloads a MongoDB binary (about 800 MB), which is cached afterwards.

## Database design

Records are linked by small integer ids (for example `attendance.studentId` refers to `users.id`), not by MongoDB ObjectIds, so the REST API and the generated client stay simple. Each collection draws its ids from its own counter in the `counters` collection. The database does not join collections; the API looks related records up in batches when it builds a response.

| Collection | Holds | Notes |
|---|---|---|
| `users` | admins, faculty, students | unique `email`, `role`, `rollNumber`, bcrypt `passwordHash` |
| `departments` | departments | unique `code` |
| `semesters` | semesters | `isActive` |
| `courses` | courses | unique `code`; `departmentId`, `semesterId`, `facultyId` |
| `enrollments` | which student takes which course | unique (`studentId`, `courseId`) |
| `attendance` | one record per student, course and day | unique (`studentId`, `courseId`, `date`); `status` is `present`, `absent` or `late`; `markedBy` |
| `marks` | marks per student, course and exam type | `marksObtained`, `maxMarks`, `grade` |
| `notices` | announcements | `target` is `all`, `students`, `faculty` or `department` |
| `leave_requests` | leave requests | `status` is `pending`, `approved` or `rejected` |
| `timetable` | weekly class slots | the API rejects double-booked faculty or rooms |
| `exams` | exam schedule | the API rejects overlapping exams for one course |
| `exam_seating` | seat assignments | unique (`examId`, `studentId`) |
| `revaluation_requests` | revaluation requests | `status`, `originalMarks`, `updatedMarks` |
| `audit_logs` | append-only trail | logins, marks, attendance, notices and other actions |
| `counters` | the id sequences | one document per collection |

Validation happens at two levels: Zod checks every request body in the API, and the Mongoose schemas enforce required fields, enums, number ranges and the unique indexes above.

## Deploying to Vercel with MongoDB Atlas

1. Create an Atlas cluster and a database user. Under Network Access, allow connections from anywhere (`0.0.0.0/0`), because Vercel's addresses change.
2. In Vercel, import the repository. Use **Application Preset: Other** and leave the root directory as `./`. `vercel.json` supplies the install and build commands.
3. Add two environment variables: `MONGODB_URI` (the Atlas connection string, with the database name in it) and `SESSION_SECRET` (a new long random string, not the local one).
4. Load the demo data into Atlas once from your own computer, as in step 4 above, with `MONGODB_URI` pointing at Atlas.
5. If the site should be reachable by people without a Vercel account, turn off **Vercel Authentication** under Settings, then Deployment Protection.

How the build works: `vercel.json` runs the frontend build and then `artifacts/api-server/build-vercel.mjs`. That script bundles the API into a single JavaScript file and writes the folder Vercel deploys (`.vercel/output`, the Build Output API format). Vercel's own TypeScript compiler can't build this workspace, so it is never asked to. The API function runs in Mumbai (`bom1`) to sit next to an Atlas cluster in `ap-south-1`. Change `regions` in `vercel.json` and in `build-vercel.mjs` if your cluster is elsewhere.

## Security notes

- Never commit `.env*.local` or paste a connection string into an issue or chat. If a secret leaks, reset the database user's password in Atlas, update `MONGODB_URI` in Vercel, and generate a new `SESSION_SECRET`.
- The demo logins above are public. Change them, or remove the demo data, before putting real data in a deployment that other people can reach.
- The API rate-limits requests: 300 per 15 minutes overall and 10 login attempts per 15 minutes per client.
