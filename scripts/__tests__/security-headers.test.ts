// @vitest-environment node
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

import { describe, expect, it } from 'vitest';

import {
  CSP_HEADER_ENFORCE,
  CSP_HEADER_REPORT_ONLY,
  inlineScriptHashes,
  missingInlineScriptHashes,
  parseCsp,
  readHostingHeaders,
  REQUIRED_CSP_DIRECTIVES,
  REQUIRED_HEADERS,
} from '../security-headers.mjs';

const firebaseJson = readFileSync(
  fileURLToPath(new URL('../../firebase.json', import.meta.url)),
  'utf8',
);
const headers = readHostingHeaders(firebaseJson);
const csp = headers[CSP_HEADER_ENFORCE] ?? headers[CSP_HEADER_REPORT_ONLY];

describe('firebase.json 安全標頭', () => {
  it.each(Object.entries(REQUIRED_HEADERS))('%s', (key, value) => {
    expect(headers[key]).toBe(value);
  });

  it('有 CSP（report-only 或強制）', () => {
    expect(csp).toBeTruthy();
  });

  it.each(Object.entries(REQUIRED_CSP_DIRECTIVES))(
    '包含 %s 指令',
    (name, value) => {
      expect(parseCsp(csp)[name]).toBe(value);
    },
  );

  it("script-src 不放 'unsafe-inline'／'unsafe-eval'", () => {
    const scriptSrc = parseCsp(csp)['script-src'] ?? '';
    expect(scriptSrc).not.toContain("'unsafe-inline'");
    expect(scriptSrc).not.toContain("'unsafe-eval'");
  });

  it('正式版 index.html 的主題 inline script 雜湊在 script-src 裡', () => {
    // 跟 vben inject-app-loading 產生的內容一致（VITE_APP_NAMESPACE + 版本 + prod）
    const html =
      '<script data-app-loading="inject-js">var theme=localStorage.getItem("yumie-backoffice-5.7.0-prod-preferences-theme");document.documentElement.classList.toggle("dark",/dark/.test(theme))</script>';
    expect(missingInlineScriptHashes(html, csp)).toEqual([]);
  });
});

describe('inlineScriptHashes', () => {
  it('只算沒有 src 的 inline script', () => {
    const html =
      '<script src="/a.js"></script><script>alert(1)</script><script type="module" crossorigin src="/b.js"></script>';
    expect(inlineScriptHashes(html)).toEqual([
      "'sha256-bhHHL3z2vDgxUt0W3dWQOrprscmda2Y5pLsLg4GF+pI='",
    ]);
  });

  it('雜湊對不上會列出來', () => {
    expect(
      missingInlineScriptHashes('<script>x()</script>', "script-src 'self'"),
    ).toHaveLength(1);
  });
});
