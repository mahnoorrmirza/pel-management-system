# Phase 1 RBAC migration recovery

MySQL DDL is non-transactional. The migration is therefore intentionally
forward-only and must be applied once. Do not rerun it after a partial failure.

## Required pre-migration backup

Stop application writes, then create and verify a logical backup:

```powershell
mysqldump --host=<host> --port=<port> --user=<user> --password `
  --lock-all-tables --routines --triggers --events `
  --set-gtid-purged=OFF --no-create-db --databases <database> `
  > pre-phase1-rbac.sql
```

Verify that `pre-phase1-rbac.sql` contains the expected table definitions,
row counts and application data. Keep the backup outside the database.

## Recovery after any migration failure

1. Stop application writes immediately.
2. Do not run the migration again.
3. Do not manually delete seed rows or drop columns. The migration does not
   record which role or permission rows it created, so manual deletion can
   remove pre-existing custom configuration.
4. Restore the verified pre-migration backup to a fresh database, or restore
   the original database during an approved maintenance window:

```powershell
mysql --host=<host> --port=<port> --user=<user> --password `
  --database=<database> < pre-phase1-rbac.sql
```

The dump is created with `--no-create-db --databases`, so it restores to the
original database name. If an operator needs a separate recovery database,
create a new dump with the database name explicitly replaced in the
`USE` statement and validate it before import. Do not use an unreviewed
text replacement as a production recovery procedure.

5. Validate the restored schema, row counts, users, students, organizations,
   roles, permissions, role-permission assignments and administrator account.
6. Point the application to the validated database only after an authorized
   operator approves the recovery.

Restoring the backup restores every seeded permission, role and
role-permission assignment exactly to its pre-migration state, as well as all
user, student and organization data. A manual rollback SQL file is not
provided because it cannot safely distinguish migration-created rows from
pre-existing custom rows.

## Required preflight

Before applying the migration, verify:

- The database is based on the checked-in MySQL baseline.
- `User`, `Organization`, `Student`, `Role`, `Permission`, `UserRole`,
  `RolePermission`, and `AuditLog` exist with the baseline columns.
- `User_id_organizationId_key` exists.
- The migration has not already been applied.
- The current database role is migration-capable.
- A verified backup exists and application writes are stopped.

Do not apply the migration to production until these checks have been
completed against the actual database.
