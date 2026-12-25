#!/usr/bin/env node
/**
 * Duplicate-safe Supabase migration helper for Vishray monorepo.
 *
 * Usage:
 *   node scripts/new-migration.mjs <name>                  Create next sequential migration (e.g. 099_<name>.sql)
 *   node scripts/new-migration.mjs <name> --from <file>    Import SQL into next unique migration (skips duplicate hash)
 *   node scripts/new-migration.mjs <name> --timestamp      Create UTC timestamped migration (zero branch collisions)
 *   node scripts/new-migration.mjs --next                  Print next available sequential number
 *   node scripts/new-migration.mjs --check                 Fail if duplicate prefixes, slugs, or content hashes exist
 *   node scripts/new-migration.mjs --check --allow-legacy  Same as --check, ignoring historical 085/086/087 prefixes
 *   node scripts/new-migration.mjs --push [--dry-run]      Verify duplicates, then push unapplied migrations via Supabase CLI
 *
 * Options:
 *   --dry-run   Preview what would be created or pushed without making changes.
 */

import fs from 'node:fs'
import path from 'node:path'
import crypto from 'node:crypto'
import { spawnSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'

const __filename = fileURLToPath(import.meta.url)
const __dirname = path.dirname(__filename)
const ROOT_DIR = path.resolve(__dirname, '..')
const SERVER_DIR = path.join(ROOT_DIR, 'Server')
const MIGRATIONS_DIR = path.join(SERVER_DIR, 'supabase', 'migrations')

// Pre-existing historical duplicate prefixes kept for reference (never renumber applied migrations).
const LEGACY_DUPLICATE_PREFIXES = new Set(['085', '086', '087'])

function toSnakeSlug(raw) {
  return String(raw)
    .trim()
    .replace(/\.sql$/i, '')
    .replace(/^\d+[_-]?/, '')
    .replace(/[^a-zA-Z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .toLowerCase()
}

function sha256(content) {
  return crypto.createHash('sha256').update(content.replace(/\r\n/g, '\n').trim()).digest('hex')
}

function parseMigrationFile(fileName) {
  const fullPath = path.join(MIGRATIONS_DIR, fileName)
  const content = fs.readFileSync(fullPath, 'utf8')
  const normalized = content.replace(/\r\n/g, '\n').trim()
  const match = fileName.match(/^(\d+)_(.+)\.sql$/i)
  const prefix = match ? match[1] : null
  const isSequential = prefix !== null && prefix.length <= 4
  const slug = match ? toSnakeSlug(match[2]) : toSnakeSlug(fileName)

  return {
    fileName,
    fullPath,
    prefix,
    isSequential,
    seqNumber: isSequential ? Number.parseInt(prefix, 10) : null,
    slug,
    isEmpty: normalized.length === 0,
    hash: sha256(normalized),
  }
}

function loadMigrations() {
  if (!fs.existsSync(MIGRATIONS_DIR)) {
    throw new Error(`Migrations directory not found: ${MIGRATIONS_DIR}`)
  }
  return fs
    .readdirSync(MIGRATIONS_DIR)
    .filter((name) => name.toLowerCase().endsWith('.sql'))
    .sort()
    .map(parseMigrationFile)
}

function nextSequentialNumber(migrations) {
  let maxSeq = 0
  for (const m of migrations) {
    if (m.isSequential && m.seqNumber !== null && m.seqNumber > maxSeq) {
      maxSeq = m.seqNumber
    }
  }
  const next = maxSeq + 1
  return String(next).padStart(Math.max(3, String(next).length), '0')
}

function utcTimestamp() {
  const d = new Date()
  const pad = (n) => String(n).padStart(2, '0')
  return (
    d.getUTCFullYear().toString() +
    pad(d.getUTCMonth() + 1) +
    pad(d.getUTCDate()) +
    pad(d.getUTCHours()) +
    pad(d.getUTCMinutes()) +
    pad(d.getUTCSeconds())
  )
}

function auditMigrations(migrations, allowLegacy = false) {
  const byPrefix = new Map()
  const bySlug = new Map()
  const byHash = new Map()

  for (const m of migrations) {
    if (m.prefix) {
      const list = byPrefix.get(m.prefix) ?? []
      list.push(m.fileName)
      byPrefix.set(m.prefix, list)
    }
    if (m.slug) {
      const list = bySlug.get(m.slug) ?? []
      list.push(m.fileName)
      bySlug.set(m.slug, list)
    }
    if (m.isEmpty) continue
    const hashList = byHash.get(m.hash) ?? []
    hashList.push(m.fileName)
    byHash.set(m.hash, hashList)
  }

  const dupPrefixes = []
  const legacyWarnings = []
  for (const [prefix, files] of byPrefix.entries()) {
    if (files.length > 1) {
      if (allowLegacy && LEGACY_DUPLICATE_PREFIXES.has(prefix)) {
        legacyWarnings.push({ prefix, files })
      } else {
        dupPrefixes.push({ prefix, files })
      }
    }
  }

  const dupSlugs = []
  for (const [slug, files] of bySlug.entries()) {
    if (files.length > 1) dupSlugs.push({ slug, files })
  }

  const dupHashes = []
  for (const [hash, files] of byHash.entries()) {
    if (files.length > 1) dupHashes.push({ hash: hash.slice(0, 12), files })
  }

  return { dupPrefixes, dupSlugs, dupHashes, legacyWarnings }
}

function printAudit(audit) {
  if (audit.legacyWarnings.length > 0) {
    console.warn('Legacy duplicate prefixes ignored (--allow-legacy):')
    for (const item of audit.legacyWarnings) {
      console.warn(`  - ${item.prefix}: ${item.files.join(', ')}`)
    }
  }
  if (audit.dupPrefixes.length > 0) {
    console.error('Duplicate migration prefixes found:')
    for (const item of audit.dupPrefixes) {
      console.error(`  - ${item.prefix}: ${item.files.join(', ')}`)
    }
  }
  if (audit.dupSlugs.length > 0) {
    console.error('Duplicate migration names (slugs) found:')
    for (const item of audit.dupSlugs) {
      console.error(`  - ${item.slug}: ${item.files.join(', ')}`)
    }
  }
  if (audit.dupHashes.length > 0) {
    console.error('Duplicate SQL content (identical SHA-256) found:')
    for (const item of audit.dupHashes) {
      console.error(`  - ${item.hash}: ${item.files.join(', ')}`)
    }
  }

  return (
    audit.dupPrefixes.length === 0 &&
    audit.dupSlugs.length === 0 &&
    audit.dupHashes.length === 0
  )
}

function buildTemplate(fileName) {
  return `-- ============================================================================
-- Migration: ${fileName}
-- Created:   ${new Date().toISOString()}
--
-- Keep statements idempotent (IF NOT EXISTS / CREATE OR REPLACE / DO $$ ... $$)
-- so re-running or reviewing this migration is safe.
-- ============================================================================

BEGIN;

-- TODO: Add SQL statements here

COMMIT;
`
}

function parseArgs(argv) {
  const flags = {
    check: false,
    allowLegacy: false,
    next: false,
    push: false,
    dryRun: false,
    timestamp: false,
    from: null,
    name: null,
  }

  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i]
    if (arg === '--check') flags.check = true
    else if (arg === '--allow-legacy') flags.allowLegacy = true
    else if (arg === '--next') flags.next = true
    else if (arg === '--push') flags.push = true
    else if (arg === '--dry-run') flags.dryRun = true
    else if (arg === '--timestamp') flags.timestamp = true
    else if (arg === '--from') {
      flags.from = argv[i + 1] ?? null
      i += 1
    } else if (arg.startsWith('--from=')) {
      flags.from = arg.slice('--from='.length)
    } else if (!arg.startsWith('--') && !flags.name) {
      flags.name = arg
    } else {
      throw new Error(`Unknown argument: ${arg}`)
    }
  }

  return flags
}

function main() {
  const flags = parseArgs(process.argv.slice(2))
  const migrations = loadMigrations()

  if (flags.next) {
    console.log(nextSequentialNumber(migrations))
    return
  }

  if (flags.check) {
    const ok = printAudit(auditMigrations(migrations, flags.allowLegacy))
    if (ok) {
      console.log(`OK: Checked ${migrations.length} migrations; no duplicates found.`)
      return
    }
    process.exit(1)
  }

  if (flags.push) {
    const ok = printAudit(auditMigrations(migrations, true))
    if (!ok) {
      console.error('Aborting push: fix duplicate migrations above first.')
      process.exit(1)
    }
    const cliArgs = ['supabase', 'db', 'push', '--workdir', SERVER_DIR, '--include-all']
    if (flags.dryRun) cliArgs.push('--dry-run')
    console.log(`Running: npx ${cliArgs.join(' ')}`)
    const result = spawnSync('npx', cliArgs, {
      cwd: ROOT_DIR,
      stdio: 'inherit',
      shell: process.platform === 'win32',
    })
    process.exit(result.status ?? 1)
  }

  if (!flags.name) {
    console.error(
      'Usage:\n' +
        '  node scripts/new-migration.mjs <name> [--from <file.sql>] [--timestamp] [--dry-run]\n' +
        '  node scripts/new-migration.mjs --next\n' +
        '  node scripts/new-migration.mjs --check [--allow-legacy]\n' +
        '  node scripts/new-migration.mjs --push [--dry-run]'
    )
    process.exit(1)
  }

  const slug = toSnakeSlug(flags.name)
  if (!slug) {
    console.error(`Invalid migration name: "${flags.name}"`)
    process.exit(1)
  }

  const existingBySlug = migrations.find((m) => m.slug === slug)
  if (existingBySlug) {
    console.error(`Duplicate migration name "${slug}" already exists: ${existingBySlug.fileName}`)
    process.exit(1)
  }

  const prefix = flags.timestamp ? utcTimestamp() : nextSequentialNumber(migrations)
  const fileName = `${prefix}_${slug}.sql`
  const targetPath = path.join(MIGRATIONS_DIR, fileName)

  if (fs.existsSync(targetPath)) {
    console.error(`Target migration file already exists: ${fileName}`)
    process.exit(1)
  }

  let sqlContent = buildTemplate(fileName)
  if (flags.from) {
    const sourcePath = path.resolve(process.cwd(), flags.from)
    if (!fs.existsSync(sourcePath)) {
      console.error(`Source SQL file not found: ${sourcePath}`)
      process.exit(1)
    }
    const rawSource = fs.readFileSync(sourcePath, 'utf8')
    const sourceHash = sha256(rawSource)
    const existingByHash = migrations.find((m) => m.hash === sourceHash)
    if (existingByHash) {
      console.error(
        `Duplicate SQL content detected: identical to existing migration ${existingByHash.fileName}`
      )
      process.exit(1)
    }
    sqlContent = rawSource
  }

  // Surface any existing legacy collisions as a non-blocking warning
  const legacyAudit = auditMigrations(migrations, true)
  if (legacyAudit.legacyWarnings.length > 0) {
    console.warn(
      `Note: ${legacyAudit.legacyWarnings.length} legacy duplicate prefix(es) exist (${legacyAudit.legacyWarnings
        .map((w) => w.prefix)
        .join(', ')}). New migration avoids all existing prefixes.`
    )
  }

  if (flags.dryRun) {
    console.log(`[dry-run] Would create: Server/supabase/migrations/${fileName}`)
    return
  }

  fs.writeFileSync(targetPath, sqlContent, 'utf8')
  console.log(`Created migration: Server/supabase/migrations/${fileName}`)
}

main()
