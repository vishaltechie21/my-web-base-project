#!/usr/bin/env node

/**
 * Comment Cleanup Script
 * 
 * Removes unnecessary multi-line block comments (/* ... *\/) from the codebase.
 * It is specifically designed to remove:
 * 1. Top-of-file comments / headers
 * 2. Large blocks of commented-out code
 * 3. General block comments that aren't JSDoc
 * 
 * It will PRESERVE:
 * 1. JSDoc comments (/** ... *\/) as they are useful for IDEs and TypeScript
 * 2. Single-line comments (// ...)
 * 
 * Usage: node Scripts/cleanup-comments.mjs [--dry-run]
 */

import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.resolve(__dirname, '..');

const DRY_RUN = process.argv.includes('--dry-run');

// Stats
let filesModified = 0;
let totalRemoved = 0;

/**
 * Recursively find all .ts/.tsx/.js/.jsx files
 */
function findFiles(dir, exts = ['.ts', '.tsx', '.js', '.jsx']) {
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
 * Process a single file - remove unnecessary block comments.
 */
function processFile(filePath) {
    const content = fs.readFileSync(filePath, 'utf-8');

    // Regular expression to match block comments
    // Matches /* followed by anything (non-greedy) followed by */
    // Using positive lookahead (?!\*) to explicitly exclude JSDoc comments (/** ...)
    // Note: We also remove any preceding or trailing empty lines associated with the comment

    const blockCommentRegex = /\/\*(?!\*)[\s\S]*?\*\/\n?/g;

    // Specifically looking for top of file comments (first thing in the file)
    // Sometimes they are JSDoc formatted even if they aren't real JSDoc
    // If a comment is the very first thing in the file, we'll be more aggressive
    // and remove it even if it starts with /**
    const topOfFileRegex = /^\s*\/\*\*?[\s\S]*?\*\/\s*\n+/;

    let removedInFile = 0;

    let newContent = content;

    // 1. First remove Top-of-file comments (even if they look like JSDoc)
    if (topOfFileRegex.test(newContent)) {
        newContent = newContent.replace(topOfFileRegex, '');
        removedInFile++;
    }

    // 2. Remove standard multi-line comments (/* ... */) but strictly preserve JSDoc (/** ... */)
    const matches = newContent.match(blockCommentRegex);
    if (matches) {
        removedInFile += matches.length;
        newContent = newContent.replace(blockCommentRegex, '');
    }

    // Optional: Clean up multiple consecutive empty lines that might be left behind
    newContent = newContent.replace(/\n{3,}/g, '\n\n');

    if (newContent !== content) {
        if (!DRY_RUN) {
            fs.writeFileSync(filePath, newContent, 'utf-8');
        }

        const rel = path.relative(ROOT, filePath);
        console.log(`  ${rel}: removed ${removedInFile} block comment(s)`);

        filesModified++;
        totalRemoved += removedInFile;
    }
}

// ============================================================
// Main
// ============================================================

console.log(DRY_RUN ? '🔍 DRY RUN MODE (no files will be modified)\n' : '🧹 CLEANING MULTI-LINE COMMENTS\n');

// Target directories
const targets = [
    path.join(ROOT, 'Client', 'src'),
    path.join(ROOT, 'Server', 'src')
];

for (const target of targets) {
    if (fs.existsSync(target)) {
        console.log(`📦 Processing ${path.relative(ROOT, target)}/...`);
        const files = findFiles(target);
        for (const file of files) {
            processFile(file);
        }
    }
}

const serverEntry = path.join(ROOT, 'Server', 'server.ts');
if (fs.existsSync(serverEntry)) {
    processFile(serverEntry);
}

console.log('\n' + '='.repeat(50));
console.log(`✅ Total comments removed: ${totalRemoved}`);
console.log(`📝 Files modified:         ${filesModified}`);

if (DRY_RUN) {
    console.log('\n⚠️  This was a dry run. Run without --dry-run to apply changes.');
}
