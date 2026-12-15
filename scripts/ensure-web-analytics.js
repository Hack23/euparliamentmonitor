// SPDX-FileCopyrightText: 2024-2026 Hack23 AB
// SPDX-License-Identifier: Apache-2.0
/**
 * @module EnsureWebAnalytics
 * @description Ensures all published static HTML pages include Cloudflare Web Analytics.
 */
import { readdir, readFile, writeFile } from 'node:fs/promises';
import { log } from 'node:console';
import { dirname, extname, join, resolve } from 'node:path';
import { argv } from 'node:process';
import { fileURLToPath, pathToFileURL } from 'node:url';

export const CLOUDFLARE_WEB_ANALYTICS_SCRIPT =
  `<!-- Cloudflare Web Analytics --><script type="module" src="https://static.cloudflareinsights.com/beacon.min.js" data-cf-beacon="{&quot;token&quot;: &quot;1dcf2c7e998744d0a9aa5bdda9f62cd8&quot;}"></script><!-- End Cloudflare Web Analytics -->`;
const CLOUDFLARE_START_MARKER = '<!-- Cloudflare Web Analytics -->';
const CLOUDFLARE_END_MARKER = '<!-- End Cloudflare Web Analytics -->';
const CLOUDFLARE_BEACON_URL = 'https://static.cloudflareinsights.com/beacon.min.js';

const PROJECT_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const HTML_ROOTS = [
  { path: PROJECT_ROOT, recursive: false },
  { path: join(PROJECT_ROOT, 'news'), recursive: true },
  { path: join(PROJECT_ROOT, 'docs'), recursive: true },
];

/**
 * Add the analytics beacon immediately before the document body closes.
 *
 * @param {string} html - HTML document content.
 * @returns {string} HTML with the analytics beacon, unchanged when already present.
 */
export function addCloudflareAnalytics(html) {
  if (html.includes(CLOUDFLARE_WEB_ANALYTICS_SCRIPT)) {
    return html;
  }

  const markerStart = html.indexOf(CLOUDFLARE_START_MARKER);
  const markerEnd = html.indexOf(CLOUDFLARE_END_MARKER, markerStart);
  if (markerStart >= 0 && markerEnd >= 0) {
    return (
      html.slice(0, markerStart) +
      CLOUDFLARE_WEB_ANALYTICS_SCRIPT +
      html.slice(markerEnd + CLOUDFLARE_END_MARKER.length)
    );
  }
  if (html.includes(CLOUDFLARE_BEACON_URL)) {
    return html;
  }

  const bodyClose = /<\/body\s*>/i;
  if (!bodyClose.test(html)) {
    throw new Error('Cannot add Cloudflare Web Analytics: HTML document has no closing body tag.');
  }

  return html.replace(bodyClose, (closingTag) => `${CLOUDFLARE_WEB_ANALYTICS_SCRIPT}${closingTag}`);
}

/**
 * Find HTML files in a directory, optionally including nested directories.
 *
 * @param {string} directory - Directory to search.
 * @param {boolean} recursive - Whether to include nested directories.
 * @returns {Promise<string[]>} HTML file paths.
 */
async function findHtmlFiles(directory, recursive) {
  const entries = await readdir(directory, { withFileTypes: true });
  const files = [];

  for (const entry of entries) {
    const path = join(directory, entry.name);
    if (entry.isFile() && extname(entry.name).toLowerCase() === '.html') {
      files.push(path);
    } else if (recursive && entry.isDirectory()) {
      files.push(...(await findHtmlFiles(path, true)));
    }
  }

  return files;
}

/**
 * Add the beacon to every root, news, and documentation HTML page.
 *
 * @returns {Promise<{updated: number, unchanged: number}>} Number of updated and unchanged files.
 */
export async function ensureCloudflareAnalytics() {
  const files = [];
  for (const root of HTML_ROOTS) {
    files.push(...(await findHtmlFiles(root.path, root.recursive)));
  }

  let updated = 0;
  const batchSize = 32;
  for (let index = 0; index < files.length; index += batchSize) {
    const batch = files.slice(index, index + batchSize);
    const results = await Promise.all(
      batch.map(async (path) => {
        const html = await readFile(path, 'utf8');
        const updatedHtml = addCloudflareAnalytics(html);
        if (updatedHtml === html) {
          return false;
        }
        await writeFile(path, updatedHtml, 'utf8');
        return true;
      })
    );
    updated += results.filter(Boolean).length;
  }

  return { updated, unchanged: files.length - updated };
}

const isMain =
  argv[1] !== undefined && pathToFileURL(resolve(argv[1])).href === import.meta.url;

if (isMain) {
  const { updated, unchanged } = await ensureCloudflareAnalytics();
  log(`Cloudflare Web Analytics: updated ${updated} HTML files; ${unchanged} already current.`);
}
