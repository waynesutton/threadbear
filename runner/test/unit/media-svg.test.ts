// An SVG attached to a message: recognised by its text, drawn to a PNG
// preview the model can see, and refused when it isn't really an SVG.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { copyImageInto, importImageInto, isSvg, readImageInfo } from '../../src/media.ts';

const SVG = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><rect width="24" height="12" fill="#e33"/></svg>';
const tmpDir = () => fs.mkdtempSync(path.join(os.tmpdir(), 'tb-svg-test-'));
// Quick Look draws it on macOS; Linux needs rsvg-convert, Windows has neither.
const canDraw = process.platform === 'darwin';

test('isSvg reads the text, past declarations, comments and a DOCTYPE', () => {
  assert.ok(isSvg(Buffer.from(SVG)));
  assert.ok(isSvg(Buffer.from(`﻿<?xml version="1.0" encoding="UTF-8"?>\n<!-- Generator: Figma -->\n<!DOCTYPE svg PUBLIC "-//W3C//DTD SVG 1.1//EN" "http://www.w3.org/Graphics/SVG/1.1/DTD/svg11.dtd">\n${SVG}`)));
  assert.ok(isSvg(Buffer.from('<SVG>')));
  assert.equal(isSvg(Buffer.from('<html><svg></svg></html>')), false);
  assert.equal(isSvg(Buffer.from('<svgfoo>')), false);
  assert.equal(isSvg(Buffer.from('not a picture')), false);
});

test('a dropped SVG becomes a PNG preview', { skip: !canDraw }, async () => {
  const dir = tmpDir();
  // No .svg name: a paste or a promise can hand one over without it.
  const src = path.join(dir, 'logo.data');
  fs.writeFileSync(src, `<?xml version="1.0"?>\n${SVG}`);
  const ref = copyImageInto(path.join(dir, 'inbox'), src);
  assert.equal(ref.mediaType, 'image/png');
  assert.ok(ref.path.endsWith('.png'));
  assert.deepEqual(readImageInfo(ref.path), { mediaType: 'image/png', width: 1200, height: 1200 });
  const imported = await importImageInto(path.join(dir, 'inbox2'), src);
  assert.equal(imported.mediaType, 'image/png');
  assert.equal(imported.width, 1200);
  assert.deepEqual(fs.readdirSync(path.join(dir, 'inbox2')), [path.basename(imported.path)], 'no leftovers');
});

test('text that only looks like an SVG is refused', async () => {
  const dir = tmpDir();
  const src = path.join(dir, 'page.svg');
  fs.writeFileSync(src, '<html><body>hi</body></html>');
  assert.throws(() => copyImageInto(path.join(dir, 'inbox'), src), /Not a supported image/);
  await assert.rejects(importImageInto(path.join(dir, 'inbox'), src), /Not a supported image/);
});
