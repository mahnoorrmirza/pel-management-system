# Pak Euro Links Backend

NestJS REST API foundation for the existing React frontend. The backend uses MySQL/MariaDB through Prisma and is intentionally separate from the frontend.

## Requirements

- Node.js `^20.19.0`, `^22.12.0`, or `>=24.0.0` and npm
- A running MySQL or MariaDB instance
- Docker is optional; the application does not depend on it

MySQL/MariaDB is required for runtime and bootstrap operations. Docker is optional; the project does not silently substitute another database.

## Local setup

From this directory:

1. Install dependencies:

   ```powershell
   npm install
   ```

2. Create an ignored `.env.development` file with `DATABASE_URL` set to a local MySQL/MariaDB URL and `JWT_ACCESS_SECRET` set to a private key. Do not commit environment files. Generate a key with:

   ```powershell
   node -e "console.log(require('node:crypto').randomBytes(48).toString('base64url'))"
   ```

   Put the generated value in `JWT_ACCESS_SECRET`. Generate a distinct value for each environment; the API rejects secrets shorter than 32 characters.

3. Generate the Prisma client and validate the schema:

   ```powershell
   npm run prisma:generate
   npm run prisma:validate
   ```

4. Review and apply the checked-in MySQL migrations:

   ```powershell
   npm run prisma:migrate
   ```

5. Start the API:

   ```powershell
   npm run start:dev
   ```

### Provision the first administrator

The bootstrap command is CLI-only, not an HTTP endpoint. Make sure MySQL/MariaDB is running and migrations are applied. From an interactive terminal, run:

```powershell
npm run bootstrap:admin
```

The CLI prompts for the organization name and slug, administrator email and name, then prompts for the password with terminal echo disabled. Nothing is printed for the password.

For automation, provide `BOOTSTRAP_ORGANIZATION_NAME`, `BOOTSTRAP_ORGANIZATION_SLUG`, `BOOTSTRAP_ADMIN_EMAIL`, `BOOTSTRAP_ADMIN_FIRST_NAME`, and `BOOTSTRAP_ADMIN_LAST_NAME` as environment variables, and supply `BOOTSTRAP_ADMIN_PASSWORD` through a protected secret manager. The password must be 12–128 characters. Do not pass passwords as command-line arguments or commit them to files. For local setup, `.env.bootstrap.example` can be copied to the ignored `.env.bootstrap`; set only the non-secret fields and leave the password blank to use the hidden prompt. Load both local files with:

```powershell
npx dotenv run -f .env.development,.env.bootstrap -- tsx src/bootstrap/bootstrap-admin.cli.ts
```

The first run creates or verifies the organization, creates an active administrator with an Argon2id password hash, creates the organization-local `admin` role, ensures the `employees.view`, `employees.manage`, `students.view`, and `students.manage` permissions and assignments, and writes an audit event. Passwords and hashes are never output. Re-running with matching organization and account details/password is a no-op and never changes the existing password. If the configured email already belongs to an account with different credentials, name, or status, the transaction aborts without changing that account. Password changes require a separate, explicitly authorized reset process.

The operation relies on database transactions and uniqueness constraints, retrying up to three times when a concurrent bootstrap wins a unique-key race. It does not create seed users or public registration. Protect the terminal and environment variables; environment-provided passwords may be visible to process inspection depending on how they are set.

### Diagnose an administrator login (temporary local CLI)

This local-only diagnostic checks organization and account status, confirms whether the user has the organization-scoped `admin` role, and optionally verifies a password in-process. It uses read-only Prisma queries, does not call the login endpoint, and never creates, updates, deletes, or resets records. Its standard diagnostic output contains only boolean status lines; it does not print the provided email or organization slug, passwords, password hashes, or database error details.

Run from the backend directory in an interactive PowerShell terminal:

```powershell
npm run diagnose:admin-login
```

Enter the administrator email and organization slug when prompted. To also compare a password with the stored hash, use:

```powershell
npm run diagnose:admin-login -- --check-password
```

The password prompt disables terminal echo. Do not pass the password as an argument or set it in an environment variable. The optional result is printed only as `PASSWORD_MATCH=true` or `PASSWORD_MATCH=false`. Run this tool only on a trusted local machine with access to the intended database.

To locate registered administrator emails for the `pak-euro-links` organization, run:

```powershell
npm run diagnose:admin-login -- --find-admin
```

This mode lists each organization-scoped `admin` account with an index, registered email, and account status. If no matching administrator exists, it prints `No administrator account was found.` The results are displayed only in the local terminal; use this mode only on a trusted device.

This utility is temporary. After diagnosis, remove `src/diagnostics/admin-login-diagnostic.cli.ts`, `src/diagnostics/admin-login-diagnostic.service.ts`, and `test/admin-login-diagnostic.spec.ts`; remove the `diagnose:admin-login` entry from `package.json`; and remove this README section. The hidden-prompt and Prisma logging options are shared by existing code and should remain.

### Recover the existing administrator account (local CLI)

Use this only when authorized to administer the local MySQL/MariaDB database. The command operates only on the existing administrator account(s) in the `pak-euro-links` organization. It does not create an account, change roles or account status, send email, or expose an HTTP endpoint.

From an interactive terminal in the backend directory, run:

```powershell
npm run recover:admin
```

The CLI lists the organization-scoped administrator accounts; if there is more than one, select the intended account by number. Enter its replacement email (normalized by trimming and lowercasing, as in login) and a new password twice using hidden prompts. Passwords must meet the existing 12–128 character policy. After reviewing the selected account, type `RECOVER ADMIN` exactly to authorize the transaction.

The command refuses an email already assigned to another account in the organization. On confirmation, it updates only that account's email and Argon2id password hash, revokes its active sessions, and writes an audit event without credentials or hashes. These database changes commit together or roll back together. No email verification is available; confirm the replacement address is correct and controlled by the administrator before proceeding. Never put the new password in command arguments, environment variables, or files.

The API listens on port `3000` by default. The existing Vite origin `http://localhost:5173` is allowed by the development configuration.

- Health check: `http://localhost:3000/api/v1/health`
- Swagger UI: `http://localhost:3000/api/v1/docs`

The health endpoint performs `SELECT 1` against MySQL/MariaDB. It returns HTTP 503 when database connectivity cannot be established; a successful API startup alone does not mean the database is connected.

## Development and production configuration

- Development: set `DATABASE_URL` in the ignored `.env.development` file to a local MySQL/MariaDB database. The `start:dev` script sets `NODE_ENV=development`.
- Production: provide `NODE_ENV=production`, `PORT`, `FRONTEND_ORIGIN`, `DATABASE_URL`, and `JWT_ACCESS_SECRET` through the deployment platform's environment/secret manager. Production validation requires an HTTPS frontend origin and MySQL TLS with `sslaccept=strict`.
- `JWT_ACCESS_TTL_SECONDS` defaults to 900 seconds and is restricted to 60–3600 seconds.
- Local Prisma development migration and validation commands load `.env.development`. Production migration deployment reads `DATABASE_URL` directly from the process environment and does not require `.env.production`.

Never put real database credentials in source control. Use a least-privilege MySQL/MariaDB account and TLS for remote database connections. Percent-encode reserved characters in credentials embedded in `DATABASE_URL`.

### PostgreSQL development data

The existing PostgreSQL migrations under `prisma/migrations/` are retained as historical files and are not used by the MySQL Prisma configuration. The active MySQL migration history is under `prisma/migrations-mysql/`. Changing the provider does not migrate, delete, or connect to the existing PostgreSQL database. The current backend and generated Prisma Client require a MySQL/MariaDB `DATABASE_URL`; local development must use a separate MySQL/MariaDB database. Do not point the MySQL build at the existing PostgreSQL URL. To continue operating against PostgreSQL, use the pre-change code/schema in a separate checkout.

### Deployment commands

The following assumes a Linux-based deployment runner. Set environment variables in the hosting platform; do not create or upload a production `.env` file.

**Frontend build** (run from `frontend/`):

```sh
npm ci
npm run build
```

Set `VITE_API_BASE_URL` in the build environment to the public backend base URL, including `/api/v1` (for example, `https://api.example.com/api/v1`). Vite embeds this public URL into the static build; never put credentials or secrets in a `VITE_*` variable. The generated static site is in `frontend/dist/`.

**Backend build** (run from `backend/` with development dependencies available):

```sh
npm ci
npm run build
```

`npm run build` first runs Prisma Client generation and then NestJS compilation. Prisma Client generation does not connect to a database.

**Release/migration step** (run from `backend/`):

```sh
npm run prisma:deploy
```

Inject `DATABASE_URL` into this release process. The command applies the checked-in MySQL migrations only; review them and rehearse against a disposable MySQL/MariaDB database before production. Run this as a controlled release step with a migration-capable database role, not on every application startup.

**Application start** (run from `backend/`):

```sh
NODE_ENV=production npm run start:prod
```

Also inject `PORT`, `FRONTEND_ORIGIN` (the exact HTTPS frontend origin), `DATABASE_URL`, and `JWT_ACCESS_SECRET`; optionally set `JWT_ACCESS_TTL_SECONDS`. `start:prod` executes the already-compiled `dist/main.js` and expects the hosting platform to set `NODE_ENV=production`.

## Useful commands

| Command | Purpose |
| --- | --- |
| `npm run build` | Compile the NestJS application |
| `npm test` | Run unit tests without a database |
| `npm run prisma:generate` | Generate Prisma Client without connecting to the database |
| `npm run prisma:validate` | Validate the MySQL schema |
| `npm run prisma:migrate -- --name <name>` | Create/apply a MySQL development migration |
| `npm run prisma:deploy` | Apply committed migrations in production |
| `npm run start:prod` | Run the compiled application in production mode |

## Authentication and employee accounts

Every endpoint uses the `/api/v1` prefix.

| Method | Endpoint | Access |
| --- | --- | --- |
| `POST` | `/auth/login` | Public; limited to 5 attempts per minute per IP |
| `POST` | `/auth/logout` | Authenticated employee |
| `GET` | `/auth/me` | Authenticated employee |
| `GET` | `/employees` | Requires `employees.view` |
| `GET` | `/employees/:employeeId` | Requires `employees.view`; organization-scoped |
| `POST` | `/employees` | Requires `employees.manage`; creates an invited account |
| `PATCH` | `/employees/:employeeId/status` | Requires `employees.manage`; activate/deactivate |
| `GET` | `/students` | Requires `students.view`; paginated and searchable |
| `GET` | `/students/:studentId` | Requires `students.view`; organization-scoped |
| `POST` | `/students` | Requires `students.manage` |
| `PATCH` | `/students/:studentId` | Requires `students.manage` |

Login JSON:

```json
{
  "organizationSlug": "your-organization",
  "email": "employee@example.com",
  "password": "your-password"
}
```

Send the returned `accessToken` as `Authorization: Bearer <token>`. Logout revokes its server-side session immediately. Protected requests re-check session, user, and organization status in the database. Profile and employee responses never include the password hash.

Employee creation accepts `email`, `password` (at least 12 characters), `firstName`, and `lastName`; `phone` and organization-local `roleIds` are optional. New accounts start as `INVITED` and cannot log in until activated by an authorized employee. Status updates accept only `ACTIVE` or `DEACTIVATED`. Deactivation revokes all of the employee's sessions. An employee cannot deactivate their own account.

## Student management

The student API is organization-scoped and requires a bearer token. Read operations require `students.view`; create and update operations require `students.manage`.

| Method | Endpoint | Access |
| --- | --- | --- |
| `GET` | `/students` | Requires `students.view`; paginated, searchable, filterable |
| `GET` | `/students/:studentId` | Requires `students.view`; organization-scoped |
| `POST` | `/students` | Requires `students.manage`; creates a student |
| `PATCH` | `/students/:studentId` | Requires `students.manage`; updates a student |

`GET /students` accepts `page` (default `1`), `pageSize` (default `20`, maximum `100`), `search`, `status`, `intendedDestination`, `educationLevel`, `assignedEmployeeId`, `sortBy` (`createdAt` or `fullName`), and `sortOrder` (`asc` or `desc`). It returns `{ data, pagination }`. Search includes the student reference, personal/contact fields, destination and study preferences, qualifications, academic score, and academic-history text.

Create and update bodies support `fullName`, `email`, `phone`, `dateOfBirth` (`YYYY-MM-DD`), `city`, `educationLevel`, `previousQualification`, `academicScore`, `intendedDestination`, `intendedDegree`, `preferredSubject`, optional `assignedEmployeeId`, optional `notes`, and optional `academicHistory`. Each academic-history item accepts `qualification`, `result`, and optional `institution`, `fieldOfStudy`, and `completedAt`. The update body also accepts `status` using `New enquiry`, `In progress`, `Offer received`, `Visa approved`, or `On hold`; sending `academicHistory` replaces the history in the same transaction. Student references are generated as `PEL-<year>-<sequence>` and are serialized per organization, with a unique database constraint as a final safeguard. Assigned employees must be active users in the same organization.

The current frontend student form has city but no nationality or street-address fields; the backend does not invent or store those unavailable fields. Its single prior-qualification and score fields map to the student summary, while `academicHistory` supports additional structured qualifications. Employee assignments use user UUIDs, not employee names. Student create/update audit events record the actor and changed-field/reference metadata without logging authentication secrets.

Apply the additive student migration after reviewing its SQL:

For development, review the MySQL baseline and run:

```powershell
npm run prisma:migrate
```

For production, apply reviewed migrations using:

```powershell
npm run prisma:deploy
```

The MySQL baseline creates the current schema, including student and academic-history tables, foreign keys, and indexes, in a new empty database. It does not import or alter PostgreSQL records. The initial administrator bootstrap creates the required employee and student permissions and assigns them to the new organization administrator. Other roles must be granted permissions through the existing role/permission administration process before they can use the corresponding endpoints.

### Security behavior

- Passwords use Argon2id with explicit memory and time costs. Only the derived hash is stored.
- Access JWTs use HS256, a required random secret, fixed issuer/audience, configurable short expiry, and a session ID (`jti`). The server-side session makes logout and deactivation effective before token expiry.
- Login uses the same `401 Invalid email or password` response for unknown organizations, unknown employees, inactive accounts, and wrong passwords. Unknown identities perform a dummy Argon2 verification.
- Login is throttled to five attempts per minute per IP. The default throttler uses process-local memory; deployments with multiple API replicas should configure a shared throttling store.
- Permission checks use the existing `Role`, `Permission`, `UserRole`, and `RolePermission` tables and permission keys such as `employees.view`, `employees.manage`, `students.view`, and `students.manage`.
- Employee reads, role assignments, and account updates are constrained to the authenticated user's organization. Cross-organization IDs are treated as not found or unavailable.
- Never transmit employee passwords over an untrusted connection. Use HTTPS outside local development.

### First administrator

There is deliberately no public registration endpoint or seeded administrator. Use the CLI procedure above to provision the first organization administrator; it creates no fake accounts and is not exposed over HTTP.

## Database foundation

The schema contains organizations, users, roles, permissions, role assignments, role-permission assignments, audit logs, revocable authentication sessions, students, and student academic records. Tables use `utf8mb4` and `utf8mb4_unicode_ci`; email values are normalized to lowercase by the API and user email is unique per organization. User records store a `passwordHash` only.

The MySQL migration history is under `prisma/migrations-mysql/`. The PostgreSQL migration history under `prisma/migrations/` is retained but is not selected by `prisma.config.ts`.

There are no fake employee accounts or localStorage migrations. Do not store plaintext passwords. Leads, applications, and documents remain future work.

## Security and prototype boundaries

- CORS allows only the configured frontend origin.
- Helmet security headers and a global validation pipe are enabled.
- Production environment validation requires HTTPS and MySQL TLS with `sslaccept=strict`.
- Exception responses use a consistent JSON shape and avoid returning unknown internal error details.
- Authentication, employee-account, and foundational student endpoints are implemented. Leads, applications, and document APIs remain future work. Complete security review, operational backup/monitoring setup, and the initial administrator provisioning procedure before production use.
