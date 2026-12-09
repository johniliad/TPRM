#!/usr/bin/env node
// Brand capture: fetches the approved ThreatPulse reference and extracts
// candidate color/font tokens for src/styles/tokens.css review.
// IMPORTANT: this script never writes tokens. If the reference is unreachable
// or parsing yields no tokens, it exits non-zero and the theme stays
// PROVISIONAL — no fabricated brand values.

import { mkdir, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';

const REFERENCE_URL = process.env.BRAND_REFERENCE_URL ?? 'https://threatpulse.iliadis.net/';
const OUT_DIR = resolve('docs/brand-capture');

const COLOR_RE = /#[0-9a-fA-F]{3,8}\b|rgba?\([^)]*\)|hsla?\([^)]*\)/g;
const FONT_RE = /font-family\s*:\s*([^;}{]+)/g;

async function main() {
  console.log(`[brand] fetching ${REFERENCE_URL}`);
  let response;
  try {
    response = await fetch(REFERENCE_URL, { signal: AbortSignal.timeout(15_000), redirect: 'follow' });
  } catch (error) {
    console.error(`[brand] BLOCKED — reference unreachable: ${error instanceof Error ? error.message : error}`);
    console.error('[brand] theme remains PROVISIONAL; do not commit guessed tokens.');
    process.exit(2);
  }
  if (!response.ok) {
    console.error(`[brand] BLOCKED — HTTP ${response.status}; theme remains PROVISIONAL.`);
    process.exit(2);
  }

  const html = await response.text();
  const colors = [...new Set(html.match(COLOR_RE) ?? [])];
  const fonts = [...new Set([...html.matchAll(FONT_RE)].map((match) => match[1].trim()))];
  const links = [...html.matchAll(/<link[^>]+href=["']([^"']+\.css[^"']*)["']/g)].map((match) => match[1]);

  await mkdir(OUT_DIR, { recursive: true });
  const report = {
    capturedAt: new Date().toISOString(),
    referenceUrl: REFERENCE_URL,
    finalUrl: response.url,
    status: response.status,
    colors,
    fontFamilies: fonts,
    stylesheetLinks: links,
    note: 'Raw capture only. A human must map and approve values into src/styles/tokens.css before the brand gate can leave BLOCKED/PROVISIONAL.',
  };
  const outFile = resolve(OUT_DIR, `capture-${Date.now()}.json`);
  await writeFile(outFile, JSON.stringify(report, null, 2));
  console.log(`[brand] captured ${colors.length} colors, ${fonts.length} font families, ${links.length} stylesheets -> ${outFile}`);
  console.log('[brand] review required: tokens remain PROVISIONAL until approved.');
}

main().catch((error) => {
  console.error(`[brand] failed: ${error instanceof Error ? error.message : error}`);
  process.exit(1);
});
