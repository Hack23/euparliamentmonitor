// SPDX-FileCopyrightText: 2024-2026 Hack23 AB
// SPDX-License-Identifier: Apache-2.0
import { describe, expect, it } from 'vitest';
import { Window } from 'happy-dom';
import {
  addCloudflareAnalytics,
  CLOUDFLARE_WEB_ANALYTICS_SCRIPT,
} from '../../scripts/ensure-web-analytics.js';
import { buildSiteFooter } from '../../scripts/templates/section-builders.js';

describe('ensure-web-analytics', () => {
  it('adds the beacon before the closing body tag and is idempotent', () => {
    const html = '<html><body><main>Page</main></body></html>';
    const updated = addCloudflareAnalytics(html);

    expect(updated).toBe(
      `<html><body><main>Page</main>${CLOUDFLARE_WEB_ANALYTICS_SCRIPT}</body></html>`
    );
    expect(addCloudflareAnalytics(updated)).toBe(updated);
  });

  it('does not duplicate the beacon when a minifier removed its comments', () => {
    const minified = `<body>${CLOUDFLARE_WEB_ANALYTICS_SCRIPT.replace(/<!--.*?-->/g, '')}</body>`;

    expect(addCloudflareAnalytics(minified)).toBe(minified);
  });

  it('normalizes the beacon to HTMLHint-compatible quoting', () => {
    const oldScript = `<!-- Cloudflare Web Analytics --><script type='module' src='https://static.cloudflareinsights.com/beacon.min.js' data-cf-beacon='{"token": "1dcf2c7e998744d0a9aa5bdda9f62cd8"}'></script><!-- End Cloudflare Web Analytics -->`;

    expect(addCloudflareAnalytics(`<body>${oldScript}</body>`)).toBe(
      `<body>${CLOUDFLARE_WEB_ANALYTICS_SCRIPT}</body>`
    );
  });

  it('keeps the beacon configuration valid JSON after HTML parsing', () => {
    const window = new Window();
    window.document.body.innerHTML = CLOUDFLARE_WEB_ANALYTICS_SCRIPT;
    const beacon = window.document.querySelector('script[data-cf-beacon]');

    expect(JSON.parse(beacon?.getAttribute('data-cf-beacon') ?? '')).toEqual({
      token: '1dcf2c7e998744d0a9aa5bdda9f62cd8',
    });
  });

  it('preserves the original closing body tag casing', () => {
    const html = '<HTML><BODY>Page</BODY></HTML>';

    expect(addCloudflareAnalytics(html)).toContain(`${CLOUDFLARE_WEB_ANALYTICS_SCRIPT}</BODY>`);
  });

  it('rejects malformed HTML without a closing body tag', () => {
    expect(() => addCloudflareAnalytics('<html><head></head></html>')).toThrow(
      'HTML document has no closing body tag'
    );
  });

  it('includes the same beacon in the shared footer used by generated pages', () => {
    expect(buildSiteFooter({ lang: 'en', pathPrefix: '' })).toContain(
      CLOUDFLARE_WEB_ANALYTICS_SCRIPT
    );
  });
});
