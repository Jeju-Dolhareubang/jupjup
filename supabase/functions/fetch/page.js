// 썸네일용으로 다른 사이트의 페이지와 이미지를 대신 읽어옵니다.
// 초대가 확인된 사용자만 쓸 수 있고, 내부망 주소로는 연결하지 않습니다.
const v4 = ip => { const p = ip.split('.'); return p.length === 4 && p.every(x => /^\d{1,3}$/.test(x) && +x < 256) ? p.reduce((n, x) => n * 256 + +x, 0) : null; };
const RANGES = [['0.0.0.0', 8], ['10.0.0.0', 8], ['100.64.0.0', 10], ['127.0.0.0', 8], ['169.254.0.0', 16], ['172.16.0.0', 12], ['192.0.0.0', 24], ['192.0.2.0', 24], ['192.168.0.0', 16], ['198.18.0.0', 15], ['198.51.100.0', 24], ['203.0.113.0', 24], ['224.0.0.0', 3]];
export function blocked(ip) {
  const n = v4(ip);
  if (n !== null) return RANGES.some(([a, bits]) => { const size = 2 ** (32 - bits); return Math.floor(n / size) === Math.floor(v4(a) / size); });
  if (!ip.includes(':')) return true;
  // 공인 IPv6(2000::/3)만 허용하고 문서용, 터널용 대역은 제외
  const [a, b] = ip.toLowerCase().split(':').map(x => parseInt(x || '0', 16));
  return !(a >= 0x2000 && a <= 0x3fff) || a === 0x2002 || (a === 0x2001 && (b < 0x200 || b === 0xdb8));
}
class Refuse extends Error {}
const HTML_MAX = 1.5e6, IMG_MAX = 5e6;

async function check(u, isBad) {
  if (!/^https?:$/.test(u.protocol) || u.username || u.password) throw new Refuse('address');
  const name = u.hostname.replace(/^\[|\]$/g, '');
  const literal = v4(name) !== null || name.includes(':');
  const ips = literal ? [name] : (await Promise.all(['A', 'AAAA'].map(t => Deno.resolveDns(name, t).catch(() => [])))).flat();
  if ((!ips.length && isBad === blocked) || ips.some(isBad)) throw new Refuse('address');
}
// 정책이 여러 개면 모두 지켜야 하므로 쉼표로 이어 전부 돌려줍니다
const ancestors = csp => { const l = [...(csp || '').matchAll(/(?:^|[;,])\s*frame-ancestors(?=[\s;,]|$)([^;,]*)/gi)].map(m => m[1].trim() || "'none'"); return l.length ? l.join(',') : undefined; };
const BUST = /\b(?:top|parent)\.location(?:\.href)?\s*=(?!=)|\b(?:top|parent)\.location\.(?:replace|assign)\(/;
export async function pull(url, isBad = blocked, headOnly = false, ua = '') {
  const signal = AbortSignal.timeout(12000);
  let u = new URL(url), r;
  for (let n = 0; ; n++) {
    await check(u, isBad); // 이동할 때마다 다시 검사
    r = await fetch(u, { redirect: 'manual', signal, headers: { 'user-agent': ua || 'Mozilla/5.0 (compatible; LinkPreview/1.0)', accept: 'text/html,application/xhtml+xml,image/*;q=0.9,*/*;q=0.5', 'accept-language': 'ko,en;q=0.8' } });
    const to = r.headers.get('location');
    if (![301, 302, 303, 307, 308].includes(r.status) || !to) break;
    await r.body?.cancel(); if (n === 5) throw new Error('redirects');
    u = new URL(to, u);
  }
  // 다른 화면 안에 띄워도 되는지 사이트가 밝힌 값
  const frame = { xfo: r.headers.get('x-frame-options') || '', fa: ancestors(r.headers.get('content-security-policy')) };
  if (headOnly) {
    // 머리글로 막지 않아도 스크립트로 스스로 빠져나가는 사이트가 있어 앞부분을 살펴봅니다
    let text = ''; const d = new TextDecoder('latin1');
    if (r.body && /html/.test(r.headers.get('content-type') || '')) for await (const c of r.body) { text += d.decode(c, { stream: true }); if (text.length > 4e5) break; } else await r.body?.cancel();
    return { status: r.status, type: r.headers.get('content-type') || '', url: u.href, body: null, frame: { ...frame, bust: BUST.test(text) } };
  }
  const type = r.headers.get('content-type') || '', img = type.startsWith('image/'), max = img ? IMG_MAX : HTML_MAX;
  if (!img && !/html|xml|^$/.test(type)) { await r.body?.cancel(); throw new Refuse('type'); }
  const out = []; let size = 0;
  if (r.body) for await (const c of r.body) { out.push(c); size += c.length; if (size > max) { if (img) throw new Refuse('size'); break; } }
  return { status: r.status, type, url: u.href, body: new Blob(out).slice(0, max), frame };
}
const HEAD = { 'access-control-allow-origin': '*', 'access-control-allow-headers': 'authorization, apikey', 'access-control-expose-headers': 'x-page-status, x-page-type, x-page-url, x-page-xfo, x-page-fa, x-page-bust', 'cache-control': 'no-store', 'x-content-type-options': 'nosniff' };
export const make = ({ url, key, isBad = blocked }) => async req => {
  const end = (status, body = null, h = {}) => new Response(body, { status, headers: { ...HEAD, ...h } });
  if (req.method === 'OPTIONS') return end(204);
  if (req.method !== 'GET') return end(405);
  const auth = req.headers.get('authorization') || '';
  if (!/^Bearer \S+$/.test(auth)) return end(401);
  const who = await fetch(url + '/rest/v1/rpc/is_member', { headers: { apikey: req.headers.get('apikey') || key, authorization: auth }, signal: AbortSignal.timeout(8000) }).catch(() => null);
  if (!who?.ok || await who.json().catch(() => false) !== true) return end(401);
  const ask = new URL(req.url).searchParams, plain = s => s.replace(/[^\x20-\x7e]/g, '').slice(0, 500);
  let to; try { to = new URL(ask.get('url')); } catch { return end(400); }
  try {
    const p = await pull(to.href, isBad, ask.has('head'), ask.has('head') ? (req.headers.get('user-agent') || '').slice(0, 300) : ''); // 브라우저마다 답이 다른 사이트가 있어 확인할 때는 쓰는 사람의 브라우저 이름으로
    // 남의 HTML이 페이지로 열리지 않도록 단순 데이터로만 돌려줍니다
    return end(200, p.body, { 'content-type': 'application/octet-stream', 'x-page-status': String(p.status), 'x-page-type': p.type.replace(/[^\x20-\x7e]/g, ''), 'x-page-url': encodeURIComponent(p.url), 'x-page-xfo': plain(p.frame.xfo), 'x-page-bust': p.frame.bust ? '1' : '', ...(p.frame.fa === undefined ? {} : { 'x-page-fa': plain(p.frame.fa) }) });
  } catch (e) { return end(e instanceof Refuse ? 422 : 502); }
};
