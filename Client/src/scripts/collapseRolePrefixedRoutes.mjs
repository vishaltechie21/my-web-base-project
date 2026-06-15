/**
 * Collapse duplicate agent/manager/other routes — block parser (Route → closing />).
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const appPath = join(__dirname, '..', 'App.tsx');
const lines = readFileSync(appPath, 'utf8').split(/\r?\n/);

const REMOVE_PREFIXES = ['/agent/', '/manager/', '/other/'];
const EARLY_EXACT = new Set([
  '/manager/my-team',
  '/manager/unit-release-requests',
  '/manager/manage-inventory',
]);

const DEAD_REDIRECT_ONLY = new Set([
  '/dashboard',
  '/leads',
  '/leads/create-leads',
  '/calls',
  '/activities',
  '/activities/closed',
  '/my-organization',
  '/projects',
  '/inventory/overdue-units',
  '/integrations/ad-platforms',
  '/integrations/calling',
  '/integrations/website',
  '/integrations/webhook',
  '/lead-management',
  '/organizations',
  '/organizations/new',
  '/organizations/create',
  '/organizations/tokens',
]);

function extractPath(block) {
  for (const line of block) {
    const m = line.match(/path="([^"]+)"/);
    if (m) return m[1];
  }
  return null;
}

function shouldRemove(path, block) {
  if (!path) return false;
  if (path === '/agent/*' || path === '/manager/*' || path === '/other/*') {
    return false;
  }
  if (EARLY_EXACT.has(path)) return true;
  if (REMOVE_PREFIXES.some((p) => path.startsWith(p))) return true;
  if (
    DEAD_REDIRECT_ONLY.has(path) &&
    block.some((l) => l.includes('element={<RoleBasedRedirect'))
  ) {
    return true;
  }
  return false;
}

function readRouteBlock(lines, startIdx) {
  const block = [lines[startIdx]];
  let i = startIdx + 1;
  let elementBraceDepth = 0;
  let inElement = false;

  while (i < lines.length) {
    const line = lines[i];
    block.push(line);

    if (line.includes('element={')) {
      inElement = true;
      const opens = (line.match(/\{/g) || []).length;
      const closes = (line.match(/\}/g) || []).length;
      elementBraceDepth = opens - closes;
      if (elementBraceDepth <= 0) {
        inElement = false;
        elementBraceDepth = 0;
      }
    } else if (inElement) {
      const opens = (line.match(/\{/g) || []).length;
      const closes = (line.match(/\}/g) || []).length;
      elementBraceDepth += opens - closes;
      if (elementBraceDepth <= 0) {
        inElement = false;
        elementBraceDepth = 0;
      }
    }

    if (!inElement && line.trim() === '/>') {
      i += 1;
      break;
    }
    i += 1;
  }

  return { block, nextIdx: i };
}

const out = [];
let i = 0;
while (i < lines.length) {
  const line = lines[i];
  if (!line.includes('<Route')) {
    out.push(line);
    i += 1;
    continue;
  }

  const { block, nextIdx } = readRouteBlock(lines, i);
  i = nextIdx;
  const path = extractPath(block);
  if (!shouldRemove(path, block)) {
    out.push(...block);
  }
}

let content = out.join('\n');
const wildcardBlock = `                            {/* Phase 3: legacy role-prefixed bookmarks → canonical tree */}
                            <Route path="/agent/*" element={<RoleBasedRedirect />} />
                            <Route path="/manager/*" element={<RoleBasedRedirect />} />
                            <Route path="/other/*" element={<RoleBasedRedirect />} />
`;

if (!content.includes('path="/agent/*"')) {
  content = content.replace(
    /(\s*)<Route\s*\n\s*path="\/organization\/dashboard"/,
    `\n${wildcardBlock}\n$1<Route\n                              path="/organization/dashboard"`
  );
}

writeFileSync(appPath, content);
console.log('App.tsx collapsed safely.');
