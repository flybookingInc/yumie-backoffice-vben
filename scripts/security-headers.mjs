/**
 * 後台安全標頭（Firebase Hosting 的 firebase.json `headers`）。
 *
 * - CSP 為強制（Content-Security-Policy）：違規會被擋，並回報到
 *   /v2/csp-report?app=yumie-backoffice（yumie_backend api）。
 *   要退回只回報，把 firebase.json 的 key 改成 Content-Security-Policy-Report-Only 再部署。
 *   staging 與正式站共用這份標頭，frame-src 兩個 Firebase authDomain 都要放行。
 * - index.html 有一段 vben 注入的 inline script（讀主題色），CSP 用 sha256 放行。
 *   這段文字含版本號與 build mode，改版後雜湊會變：
 *   deploy-prod-hosting.mjs 部署前用 checkInlineScriptHashes() 比對，對不上就中止。
 *
 * `node scripts/security-headers.mjs` 印出目前 dist/index.html 需要的雜湊。
 */
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');

export const CSP_HEADER_REPORT_ONLY = 'Content-Security-Policy-Report-Only';
export const CSP_HEADER_ENFORCE = 'Content-Security-Policy';

/** 必備的非 CSP 標頭（值要完全相同）。 */
export const REQUIRED_HEADERS = {
  'Permissions-Policy': 'camera=(), microphone=(), geolocation=(), payment=()',
  'Referrer-Policy': 'strict-origin-when-cross-origin',
  'Strict-Transport-Security': 'max-age=31536000',
  'X-Content-Type-Options': 'nosniff',
  'X-Frame-Options': 'DENY',
};

/** CSP 必須包含的指令（防嵌入、防注入 <base>/<object>、表單只送自己）。 */
export const REQUIRED_CSP_DIRECTIVES = {
  'base-uri': "'self'",
  'frame-ancestors': "'none'",
  'object-src': "'none'",
  'report-uri': '/v2/csp-report?app=yumie-backoffice',
};

/**
 * 把 CSP 字串拆成 { 指令: 值 }。
 * @param {string} csp
 * @returns {Record<string, string>}
 */
export function parseCsp(csp) {
  /** @type {Record<string, string>} */
  const out = {};
  for (const part of String(csp).split(';')) {
    const trimmed = part.trim();
    if (!trimmed) continue;
    const [name, ...values] = trimmed.split(/\s+/);
    out[name.toLowerCase()] = values.join(' ');
  }
  return out;
}

/**
 * 讀 firebase.json，回傳 source 為 "**" 那組標頭 { 名稱: 值 }。
 * @param {string} firebaseJsonText
 * @returns {Record<string, string>}
 */
export function readHostingHeaders(firebaseJsonText) {
  const config = JSON.parse(firebaseJsonText);
  const groups = config?.hosting?.headers ?? [];
  const all = groups.find((g) => g.source === '**');
  /** @type {Record<string, string>} */
  const out = {};
  for (const h of all?.headers ?? []) out[h.key] = h.value;
  return out;
}

/** index.html 裡每段 inline <script>（沒有 src）內容的 'sha256-…'。 */
export function inlineScriptHashes(html) {
  const hashes = [];
  const re = /<script\b(?![^>]*\bsrc=)[^>]*>([\s\S]*?)<\/script>/gi;
  for (const m of html.matchAll(re)) {
    const body = m[1];
    if (!body.trim()) continue;
    const digest = createHash('sha256').update(body, 'utf8').digest('base64');
    hashes.push(`'sha256-${digest}'`);
  }
  return hashes;
}

/** 回傳缺少的雜湊（空陣列＝都在 CSP script-src 裡）。 */
export function missingInlineScriptHashes(html, csp) {
  const scriptSrc = parseCsp(csp)['script-src'] ?? '';
  const allowed = new Set(scriptSrc.split(/\s+/));
  return inlineScriptHashes(html).filter((h) => !allowed.has(h));
}

/** 部署前檢查：dist/index.html 的 inline script 雜湊要在 firebase.json 的 CSP 裡。 */
export function checkInlineScriptHashes({
  distIndex = resolve(ROOT, 'apps/web-ele/dist/index.html'),
  firebaseJson = resolve(ROOT, 'firebase.json'),
} = {}) {
  const headers = readHostingHeaders(readFileSync(firebaseJson, 'utf8'));
  const csp = headers[CSP_HEADER_ENFORCE] ?? headers[CSP_HEADER_REPORT_ONLY];
  if (!csp) return { ok: false, missing: [], reason: 'firebase.json 沒有 CSP' };
  const missing = missingInlineScriptHashes(
    readFileSync(distIndex, 'utf8'),
    csp,
  );
  return { ok: missing.length === 0, missing, reason: '' };
}

if (
  process.argv[1] &&
  resolve(process.argv[1]) === fileURLToPath(import.meta.url)
) {
  const html = readFileSync(
    resolve(ROOT, 'apps/web-ele/dist/index.html'),
    'utf8',
  );
  console.log(inlineScriptHashes(html).join('\n'));
  const result = checkInlineScriptHashes();
  console.log(
    result.ok
      ? '✓ firebase.json CSP 已含全部雜湊'
      : `✗ 缺少：${result.missing.join(' ') || result.reason}`,
  );
}
