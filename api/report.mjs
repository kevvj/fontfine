// Receives icon reports from the website and opens a GitHub issue.
// Visitors need no account: the issue is created with GITHUB_REPORT_TOKEN
// (fine-grained token, only this repo, only "Issues: write"), set in Vercel.
import metadata from '../metadata.json' with { type: 'json' };

const REPO = 'kevvj/fontfine';
const VARIANTS = ['all', 'thin', 'light', 'regular', 'bold', 'solid', 'duotone'];
const REASONS = ['', 'overflow', 'unclear', 'variant', 'other'];
const ORIGINS = ['https://fontfine.js.org', 'https://fontfine.vercel.app', 'https://fontfine.is-a.dev'];
const MAX_DETAILS = 1000;

// Best effort (per running instance): IPs stay in memory only and are never stored or published.
const WINDOW = 10 * 60_000, PER_IP = 5, TOTAL = 40;
let hits = [];
const limited = (ip) => {
  const now = Date.now();
  hits = hits.filter((h) => now - h.time < WINDOW);
  if (hits.length >= TOTAL || hits.filter((h) => h.ip === ip).length >= PER_IP) return true;
  hits.push({ ip, time: now });
  return false;
};

/** Plain text as an indented code block: no links, mentions, images or HTML. */
const asCode = (text) => text.split('\n').map((l) => '    ' + l).join('\n');

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  const fail = (status, error) => res.status(status).json({ error });
  if (req.method !== 'POST') { res.setHeader('Allow', 'POST'); return fail(405, 'method'); }
  const preview = process.env.VERCEL_URL ? `https://${process.env.VERCEL_URL}` : null;
  const origin = req.headers.origin;
  if (!ORIGINS.includes(origin) && !(preview && origin === preview)) return fail(403, 'origin');
  if (!String(req.headers['content-type'] ?? '').startsWith('application/json')) return fail(415, 'type');

  let body;
  try { body = req.body; } catch { return fail(400, 'json'); }
  if (!body || typeof body !== 'object') return fail(400, 'json');
  if (body.website) return res.status(200).json({ ok: true }); // honeypot: only bots fill it

  const { icon, variant = 'all', reason = '', details = '' } = body;
  if (typeof icon !== 'string' || !Object.hasOwn(metadata, icon)) return fail(400, 'icon');
  if (!VARIANTS.includes(variant)) return fail(400, 'variant');
  if (!REASONS.includes(reason)) return fail(400, 'reason');
  if (typeof details !== 'string' || details.length > MAX_DETAILS) return fail(400, 'details');

  const token = process.env.GITHUB_REPORT_TOKEN;
  if (!token) return fail(503, 'not-configured');
  const ip = String(req.headers['x-vercel-forwarded-for'] ?? req.headers['x-forwarded-for'] ?? '').split(',')[0].trim();
  if (limited(ip)) return fail(429, 'rate');

  const text = details.replace(/\r\n?/g, '\n').replace(/[\u0000-\u0008\u000b-\u001f\u007f‪-‮⁦-⁩]/g, '').trim();
  const lines = [`- Icon: \`${icon}\``, `- Variant: ${variant}`];
  if (reason) lines.push(`- Reason: ${reason}`);
  lines.push(`- Preview: https://fontfine.js.org/?icono=${icon}${variant === 'all' ? '' : `&version=${variant}`}`);
  if (text) lines.push('', 'Details (written by an anonymous visitor):', '', asCode(text));

  try {
    const r = await fetch(`https://api.github.com/repos/${REPO}/issues`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}`, Accept: 'application/vnd.github+json', 'Content-Type': 'application/json', 'User-Agent': 'fontfine-report' },
      body: JSON.stringify({ title: `Icon report: ${icon} (${variant})`, body: lines.join('\n'), labels: ['icon-report'] }),
      signal: AbortSignal.timeout(8000),
    });
    if (!r.ok) { console.error('GitHub', r.status); return fail(502, 'github'); }
    return res.status(201).json({ ok: true });
  } catch (e) {
    console.error('GitHub', e?.name);
    return fail(502, 'github');
  }
}
