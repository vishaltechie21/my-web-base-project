/**
 * Phase 3 codemod: replace RoleGuard + FeatureGuard nests with AuthorizedRoute in App.tsx.
 * Run: node scripts/migrateRouteGuards.mjs
 */
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const appPath = path.join(__dirname, '..', 'src', 'App.tsx');

function extractTagBlock(content, startIndex, tagName) {
  const openPattern = new RegExp(`<${tagName}(\\s[^>]*)?>`, 's');
  const slice = content.slice(startIndex);
  const openMatch = slice.match(openPattern);
  if (!openMatch) {
    return null;
  }

  const fullOpen = openMatch[0];
  const attrs = openMatch[1] ?? '';
  const openEnd = startIndex + openMatch.index + fullOpen.length;
  const closeTag = `</${tagName}>`;
  let depth = 1;
  let cursor = openEnd;
  const nestedOpen = new RegExp(`<${tagName}(?:\\s[^>]*)?>`, 'g');
  const nestedClose = new RegExp(`</${tagName}>`, 'g');

  while (depth > 0 && cursor < content.length) {
    nestedOpen.lastIndex = cursor;
    nestedClose.lastIndex = cursor;
    const nextOpen = nestedOpen.exec(content);
    const nextClose = nestedClose.exec(content);

    if (!nextClose) {
      return null;
    }

    if (nextOpen && nextOpen.index < nextClose.index) {
      depth += 1;
      cursor = nextOpen.index + nextOpen[0].length;
    } else {
      depth -= 1;
      if (depth === 0) {
        const inner = content.slice(openEnd, nextClose.index).trim();
        const endIndex = nextClose.index + closeTag.length;
        return {
          attrs: attrs.trim(),
          inner,
          start: startIndex + openMatch.index,
          end: endIndex,
        };
      }
      cursor = nextClose.index + closeTag.length;
    }
  }

  return null;
}

function parseAllowedRoles(attrs) {
  const match = attrs.match(/allowedRoles=\{(\[[\s\S]*?\])\}/);
  return match ? match[1] : null;
}

function parseFeature(attrs) {
  const match = attrs.match(/feature="([^"]+)"/);
  return match ? match[1] : null;
}

function parsePermissionBypass(attrs) {
  const match = attrs.match(/permissionBypass=\{(\[[\s\S]*?\])\}/);
  return match ? match[1] : null;
}

function parsePermission(attrs) {
  const match = attrs.match(/permission="([^"]+)"/);
  return match ? match[1] : null;
}

function buildAuthorizedRoute({
  roles,
  feature,
  permissionBypass,
  permissions,
  permissionExemptRoles,
  inner,
}) {
  const lines = ['<AuthorizedRoute'];
  if (roles) {
    lines.push(`  allowedRoles={${roles}}`);
  }
  if (feature) {
    lines.push(`  feature="${feature}"`);
  }
  if (permissionBypass) {
    lines.push(`  permissionBypass={${permissionBypass}}`);
  }
  if (permissions) {
    lines.push(`  permissions="${permissions}"`);
  }
  if (permissionExemptRoles) {
    lines.push(`  permissionExemptRoles={${permissionExemptRoles}}`);
  }
  lines.push('>');
  lines.push(inner);
  lines.push('</AuthorizedRoute>');
  return lines.join('\n');
}

function transformContent(content) {
  let result = content;
  let changed = true;
  let iterations = 0;

  while (changed && iterations < 500) {
    changed = false;
    iterations += 1;

    // Pattern: RoleGuard > FeatureGuard > PermissionGuard > child
    const roleIdx = result.indexOf('<RoleGuard');
    if (roleIdx === -1) {
      break;
    }

    const roleBlock = extractTagBlock(result, roleIdx, 'RoleGuard');
    if (!roleBlock) {
      break;
    }

    if (!roleBlock.inner.startsWith('<FeatureGuard')) {
      // RoleGuard only
      const roles = parseAllowedRoles(roleBlock.attrs);
      if (roles) {
        const replacement = buildAuthorizedRoute({
          roles,
          inner: roleBlock.inner,
        });
        result =
          result.slice(0, roleBlock.start) +
          replacement +
          result.slice(roleBlock.end);
        changed = true;
        continue;
      }
      break;
    }

    const featBlock = extractTagBlock(roleBlock.inner, 0, 'FeatureGuard');
    if (!featBlock) {
      break;
    }

    const roles = parseAllowedRoles(roleBlock.attrs);
    const feature = parseFeature(featBlock.attrs);
    const permissionBypass = parsePermissionBypass(featBlock.attrs);

    if (featBlock.inner.startsWith('<PermissionGuard')) {
      const permBlock = extractTagBlock(featBlock.inner, 0, 'PermissionGuard');
      if (!permBlock) {
        break;
      }
      const permission = parsePermission(permBlock.attrs);
      const replacement = buildAuthorizedRoute({
        roles,
        feature,
        permissions: permission,
        permissionExemptRoles: '["organization"]',
        inner: permBlock.inner,
      });
      result =
        result.slice(0, roleBlock.start) +
        replacement +
        result.slice(roleBlock.end);
      changed = true;
      continue;
    }

    const replacement = buildAuthorizedRoute({
      roles,
      feature,
      permissionBypass,
      inner: featBlock.inner,
    });
    result =
      result.slice(0, roleBlock.start) + replacement + result.slice(roleBlock.end);
    changed = true;
  }

  // FeatureGuard > RoleGuard (HRMS pattern)
  changed = true;
  iterations = 0;
  while (changed && iterations < 500) {
    changed = false;
    iterations += 1;
    const featIdx = result.indexOf('<FeatureGuard');
    if (featIdx === -1) {
      break;
    }

    const featBlock = extractTagBlock(result, featIdx, 'FeatureGuard');
    if (!featBlock || !featBlock.inner.startsWith('<RoleGuard')) {
      break;
    }

    const roleBlock = extractTagBlock(featBlock.inner, 0, 'RoleGuard');
    if (!roleBlock) {
      break;
    }

    const feature = parseFeature(featBlock.attrs);
    const roles = parseAllowedRoles(roleBlock.attrs);
    const replacement = buildAuthorizedRoute({
      roles,
      feature,
      inner: roleBlock.inner,
    });
    result =
      result.slice(0, featBlock.start) + replacement + result.slice(featBlock.end);
    changed = true;
  }

  return result;
}

const original = fs.readFileSync(appPath, 'utf8');
const transformed = transformContent(original);

if (transformed === original) {
  console.log('No changes made.');
} else {
  const roleGuardCountBefore = (original.match(/<RoleGuard/g) || []).length;
  const roleGuardCountAfter = (transformed.match(/<RoleGuard/g) || []).length;
  const authRouteCountAfter = (transformed.match(/<AuthorizedRoute/g) || []).length;
  fs.writeFileSync(appPath, transformed, 'utf8');
  console.log(
    `Migrated App.tsx: RoleGuard ${roleGuardCountBefore} -> ${roleGuardCountAfter}, AuthorizedRoute count: ${authRouteCountAfter}`
  );
}
