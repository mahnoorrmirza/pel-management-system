# Disposable MySQL test procedure

This procedure uses a disposable MySQL 8.4 container and the checked-in
baseline. It does not connect to production.

## 1. Start a disposable database

```powershell
docker run --detach --rm --name pel-rbac-test `
  --env MYSQL_ROOT_PASSWORD=test `
  --env MYSQL_DATABASE=pel_rbac_test `
  --publish 3307:3306 `
  mysql:8.4
```

Wait until this succeeds:

```powershell
docker exec pel-rbac-test mysqladmin ping -uroot -ptest
```

## 2. Create the baseline and representative data

```powershell
Get-Content .\backend\prisma\migrations-mysql\20261208155000_mysql_baseline\migration.sql -Raw |
  docker exec -i pel-rbac-test mysql -uroot -ptest pel_rbac_test

Get-Content .\backend\prisma\migrations-mysql\20261217153000_rbac_team_hierarchy\TEST_DATA.sql -Raw |
  docker exec -i pel-rbac-test mysql -uroot -ptest pel_rbac_test
```

The test data covers:

- Existing organizations, users and students.
- Existing system administrator accounts.
- Existing custom roles with keys `admin`, `manager`, `employee`, and
  `custom`.
- Existing system manager and employee roles.
- Existing custom permissions and role-permission assignments.

## 3. Take a pre-migration snapshot

```powershell
docker exec pel-rbac-test mysqldump `
  -uroot -ptest --lock-all-tables --routines --triggers --events `
  --set-gtid-purged=OFF --no-create-db --databases pel_rbac_test `
  > pre-phase1-rbac.sql
```

## 4. Apply the migration once

```powershell
Get-Content .\backend\prisma\migrations-mysql\20261217153000_rbac_team_hierarchy\migration.sql -Raw |
  docker exec -i pel-rbac-test mysql -uroot -ptest pel_rbac_test
```

The command is expected to succeed once. Do not rerun it on the same database.

## 5. Verify preservation and permission boundaries

```powershell
Get-Content .\backend\prisma\migrations-mysql\20261217153000_rbac_team_hierarchy\VERIFY.sql -Raw |
  docker exec -i pel-rbac-test mysql -uroot -ptest pel_rbac_test
```

Every assertion result must be `PASS`.

The verification checks:

- Existing organizations, users and students remain present.
- Existing custom permission metadata remains unchanged.
- Custom roles with reserved keys receive no migration-added permissions.
- Existing system administrator roles receive all 46 catalog permissions.
- Existing system manager and employee roles receive only their catalog
  defaults.
- The new `User` columns, index and foreign key match the Prisma schema.
- Existing `mustChangePassword` values remain `false`.

## 6. Test recovery

After a successful migration, drop and recreate only the disposable database,
then restore the snapshot:

```powershell
docker exec pel-rbac-test mysql -uroot -ptest `
  --execute="DROP DATABASE pel_rbac_test; CREATE DATABASE pel_rbac_test CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;"
Get-Content .\pre-phase1-rbac.sql -Raw |
  docker exec -i pel-rbac-test mysql -uroot -ptest pel_rbac_test
```

Run `VERIFY_RECOVERY.sql` after restoring the baseline and test data. A restored
database should contain the original test rows and no Phase 1 columns, index,
foreign key or seeded role-permission assignments.

## 7. Cleanup

```powershell
docker stop pel-rbac-test
Remove-Item .\pre-phase1-rbac.sql
```
