/**
 * Flattens FeatureGuard > AuthorizedRoute into a single AuthorizedRoute.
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

function parseFeature(attrs) {
  const match = attrs.match(/feature="([^"]+)"/);
  return match ? match[1] : null;
}

function mergeAuthorizedRoute(feature, authInner) {
  const authMatch = authInner.match(
    /^<AuthorizedRoute\s+([\s\S]*?)>\s*([\s\S]*?)\s*<\/AuthorizedRoute>$/
  );
  if (!authMatch) {
    return null;
  }

  const authAttrs = authMatch[1].trim();
  const child = authMatch[2].trim();

  if (authAttrs.includes('feature=')) {
    return `<AuthorizedRoute\n  ${authAttrs}\n>\n  ${child}\n</AuthorizedRoute>`;
  }

  return `<AuthorizedRoute\n  feature="${feature}"\n  ${authAttrs}\n>\n  ${child}\n</AuthorizedRoute>`;
}

let content = fs.readFileSync(appPath, 'utf8');
let changed = true;
let iterations = 0;

while (changed && iterations < 200) {
  changed = false;
  iterations += 1;

  const idx = content.indexOf('<FeatureGuard');
  if (idx === -1) {
    break;
  }

  const featBlock = extractTagBlock(content, idx, 'FeatureGuard');
  if (!featBlock || !featBlock.inner.startsWith('<AuthorizedRoute')) {
    break;
  }

  const feature = parseFeature(featBlock.attrs);
  const merged = mergeAuthorizedRoute(feature, featBlock.inner);
  if (!merged) {
    break;
  }

  content = content.slice(0, featBlock.start) + merged + content.slice(featBlock.end);
  changed = true;
}

fs.writeFileSync(appPath, content, 'utf8');
const remaining = (content.match(/<FeatureGuard/g) || []).length;
console.log(`Flattened FeatureGuard wrappers. Remaining FeatureGuard: ${remaining}`);
