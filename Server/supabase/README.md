# Database files

| Folder or file | What it is for |
| --- | --- |
| `migrations/` | **One file per table**, with all its columns, rules, indexes and triggers. The last files hold the shared functions. Use it for a **new** database. |
| `migrations_old/` | The step-by-step files from before. Use them only to bring a database that is **already in use** up to date. |
| `check_migrations.sql` | Shows which old files a database in use has not seen yet. |

## A new database

Run every file of `migrations/` in order, 001 to the last one (`npm run migration:push` does it for a linked project).

## A database that is already in use

1. Run `check_migrations.sql` in the Supabase SQL editor. It only reads.
2. Run each file marked MISSING from `migrations_old/`, from top to bottom.

Do not use `migrations/` or `npm run migration:push` for this. Those files leave a table that exists as it is, so they do not add its missing columns.

## Changing a table later

- **New table:** `npm run migration:new -- table_name`, then write it in the new file.
- **New column in an existing table:** open the file of that table and write the column twice:
  in `CREATE TABLE` for new databases, and below it as
  `ALTER TABLE public.table_name ADD COLUMN IF NOT EXISTS ...;` for databases in use. Then run that one file in the SQL editor.
- Every file can be run twice without harm. Keep it that way.
- `npm run test:factory-db` builds a new database from all files and checks it.
