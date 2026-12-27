import assert from 'node:assert/strict';
import test from 'node:test';
import { cleanPrintSettings } from './printFormatSettings.js';

test('keeps valid settings, including text cleared on purpose', () => {
  assert.deepEqual(
    cleanPrintSettings({ name: ' City Hospital ', tagline: '', paper: 'A5', accentColor: '#0d9488', showLogo: false, hiddenSections: ['advice'] }),
    { name: 'City Hospital', tagline: '', paper: 'A5', accentColor: '#0d9488', showLogo: false, hiddenSections: ['advice'] }
  );
});

test('drops anything that could reach the stylesheet or page unchecked', () => {
  assert.deepEqual(
    cleanPrintSettings({ accentColor: 'red;} body{', paper: 'A0', logoUrl: 'javascript:alert(1)', extra: 1, showLogo: 'yes', hiddenSections: ['a"b', 4] }),
    { hiddenSections: [] }
  );
  assert.deepEqual(cleanPrintSettings({ logoUrl: '//evil.test/x.png' }), {});
  assert.deepEqual(cleanPrintSettings(null), {});
});

test('holds sizes inside the page', () => {
  assert.deepEqual(cleanPrintSettings({ marginMm: 500, fontSizePt: 1, headerSpaceMm: NaN }), { marginMm: 40, fontSizePt: 7 });
});
