#!/usr/bin/env node

/**
 * Console Log Cleanup Script
 * 
 * Removes unnecessary console.log/warn/info/debug statements from the codebase
 * while preserving essential console.error statements in catch blocks and
 * critical server startup messages.
 * 
 * Usage: node Scripts/cleanup-console-logs.mjs [--dry-run]
 */

import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.resolve(__dirname, '..');

const DRY_RUN = process.argv.includes('--dry-run');

// Stats
let totalRemoved = 0;
let totalKept = 0;
let filesModified = 0;

/**
 * Recursively find all .ts/.tsx files
 */
function findFiles(dir, exts = ['.ts', '.tsx']) {
    const results = [];
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
        const fullPath = path.join(dir, entry.name);
        if (entry.isDirectory()) {
            if (entry.name === 'node_modules' || entry.name === 'dist' || entry.name === '.git') continue;
            results.push(...findFiles(fullPath, exts));
        } else if (exts.some(ext => entry.name.endsWith(ext))) {
            results.push(fullPath);
        }
    }
    return results;
}

/**
 * Determines if a console statement should be KEPT.
 * Returns true if the line should stay, false if it should be removed.
 */
function shouldKeepConsoleLine(line, lineIndex, allLines, filePath, isServer) {
    const trimmed = line.trim();

    // Always keep console.error - these are for real error handling
    if (trimmed.includes('console.error')) {
        return true;
    }

    // Remove console.debug and console.info always
    if (trimmed.includes('console.debug') || trimmed.includes('console.info')) {
        return false;
    }

    // ---- CLIENT RULES ----
    if (!isServer) {
        // Remove ALL console.log from client - it's a frontend React app
        if (trimmed.includes('console.log')) {
            return false;
        }
        // Remove most console.warn from client
        if (trimmed.includes('console.warn')) {
            // Keep auth/security warnings
            if (trimmed.includes('Missing') && (trimmed.includes('SUPABASE') || trimmed.includes('API') || trimmed.includes('KEY'))) {
                return true;
            }
            return false;
        }
        return true;
    }

    // ---- SERVER RULES ----
    // For server, be more selective

    // Keep critical startup/config validation messages
    const isStartupFile = filePath.includes('server.ts') || filePath.includes('config/');
    if (isStartupFile) {
        // Keep server startup messages (listening, config loaded, etc.)
        if (trimmed.includes('listening') || trimmed.includes('Server') || trimmed.includes('PORT')) {
            return true;
        }
        // Keep env validation
        if (trimmed.includes('Missing') || trimmed.includes('missing') || trimmed.includes('not found')) {
            return true;
        }
        // Keep the ✅ config loaded lines in config files
        if (filePath.includes('config/') && (trimmed.includes('✅') || trimmed.includes('❌'))) {
            return true;
        }
    }

    // Keep console.warn on server (they indicate potential issues)
    if (trimmed.includes('console.warn')) {
        return true;
    }

    // Remove ALL console.log from server
    if (trimmed.includes('console.log')) {
        return false;
    }

    return true;
}

/**
 * Check if a console statement spans multiple lines and find the full range.
 * Returns [startLine, endLine] (0-indexed, inclusive).
 */
function findConsoleStatementRange(lines, startIdx) {
    let depth = 0;
    let foundOpen = false;

    for (let i = startIdx; i < lines.length; i++) {
        const line = lines[i];
        for (let c = 0; c < line.length; c++) {
            if (line[c] === '(') {
                depth++;
                foundOpen = true;
            } else if (line[c] === ')') {
                depth--;
                if (foundOpen && depth === 0) {
                    // Check for semicolon on same line or next
                    const remaining = line.substring(c + 1).trim();
                    if (remaining === '' || remaining === ';' || remaining === ');') {
                        return i;
                    }
                    // Semicolon might be right after )
                    return i;
                }
            }
        }
    }

    return startIdx; // fallback - just the single line
}

/**
 * Process a single file - remove unnecessary console statements.
 */
function processFile(filePath, isServer) {
    const content = fs.readFileSync(filePath, 'utf-8');
    const lines = content.split('\n');
    const newLines = [];
    let removed = 0;
    let kept = 0;
    let skipUntilLine = -1;

    for (let i = 0; i < lines.length; i++) {
        // Skip lines that are part of a multi-line console statement we're removing
        if (i <= skipUntilLine) {
            continue;
        }

        const line = lines[i];
        const trimmed = line.trim();

        // Check if this line contains a console statement
        const consoleMatch = trimmed.match(/console\.(log|warn|error|info|debug)\s*\(/);

        if (consoleMatch) {
            if (shouldKeepConsoleLine(line, i, lines, filePath, isServer)) {
                newLines.push(line);
                kept++;
                // If it's multi-line, we need to keep all lines
                if (!isStatementComplete(line)) {
                    const endLine = findConsoleStatementRange(lines, i);
                    for (let j = i + 1; j <= endLine; j++) {
                        newLines.push(lines[j]);
                    }
                    i = endLine;
                }
            } else {
                removed++;
                // Find the end of this console statement (could be multi-line)
                if (!isStatementComplete(line)) {
                    const endLine = findConsoleStatementRange(lines, i);
                    removed += (endLine - i); // count extra lines
                    skipUntilLine = endLine;
                }

                // If the line before is empty and the line after would also be empty,
                // don't leave double blank lines
                // (we'll handle this in a cleanup pass)
            }
        } else {
            newLines.push(line);
        }
    }

    // Clean up consecutive blank lines (more than 2 in a row -> 1)
    const cleanedLines = [];
    let consecutiveBlanks = 0;
    for (const line of newLines) {
        if (line.trim() === '') {
            consecutiveBlanks++;
            if (consecutiveBlanks <= 2) {
                cleanedLines.push(line);
            }
        } else {
            consecutiveBlanks = 0;
            cleanedLines.push(line);
        }
    }

    if (removed > 0) {
        const newContent = cleanedLines.join('\n');
        if (!DRY_RUN) {
            fs.writeFileSync(filePath, newContent, 'utf-8');
        }
        filesModified++;
        totalRemoved += removed;
        totalKept += kept;
        const rel = path.relative(ROOT, filePath);
        console.log(`  ${rel}: removed ${removed}, kept ${kept}`);
    } else {
        totalKept += kept;
    }
}

/**
 * Check if a console statement is complete on a single line
 */
function isStatementComplete(line) {
    let depth = 0;
    let foundConsole = false;
    for (let i = 0; i < line.length; i++) {
        if (line.substring(i).startsWith('console.')) {
            foundConsole = true;
        }
        if (foundConsole) {
            if (line[i] === '(') depth++;
            else if (line[i] === ')') {
                depth--;
                if (depth === 0) return true;
            }
        }
    }
    return depth === 0 && foundConsole;
}

// ============================================================
// Main
// ============================================================

console.log(DRY_RUN ? '🔍 DRY RUN MODE (no files will be modified)\n' : '🧹 CLEANING CONSOLE LOGS\n');

// Process Client
console.log('📦 Processing Client/src/...');
const clientFiles = findFiles(path.join(ROOT, 'Client', 'src'));
for (const file of clientFiles) {
    processFile(file, false);
}

// Process Client supabase
const clientSupabase = path.join(ROOT, 'Client', 'supabase');
if (fs.existsSync(clientSupabase)) {
    const supabaseFiles = findFiles(clientSupabase);
    for (const file of supabaseFiles) {
        processFile(file, false);
    }
}

console.log('\n📦 Processing Server/src/ and server.ts...');
const serverFiles = findFiles(path.join(ROOT, 'Server', 'src'));
const serverEntry = path.join(ROOT, 'Server', 'server.ts');
if (fs.existsSync(serverEntry)) {
    serverFiles.push(serverEntry);
}
for (const file of serverFiles) {
    processFile(file, true);
}

console.log('\n' + '='.repeat(50));
console.log(`✅ Total console statements removed: ${totalRemoved}`);
console.log(`📌 Total console statements kept:    ${totalKept}`);
console.log(`📝 Files modified:                   ${filesModified}`);
if (DRY_RUN) {
    console.log('\n⚠️  This was a dry run. Run without --dry-run to apply changes.');
}
