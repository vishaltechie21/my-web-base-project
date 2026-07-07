/**
 * Remove deprecated allowedRoles props from App.tsx (Phase 3 cleanup).
 * Preserves indentation of following props (no trailing whitespace swallow).
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const appPath = join(__dirname, '..', 'App.tsx');
let content = readFileSync(appPath, 'utf8');

const before = (content.match(/allowedRoles/g) || []).length;
// Multiline allowedRoles arrays — do not eat whitespace before the next prop
content = content.replace(/\n[ \t]*allowedRoles=\{[\s\S]*?\}/g, '');
const after = (content.match(/allowedRoles/g) || []).length;

writeFileSync(appPath, content);
console.log(`Removed allowedRoles props: ${before} -> ${after}`);
