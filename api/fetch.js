// 썸네일용으로 다른 사이트의 페이지와 이미지를 대신 읽어옵니다.
// 로그인한 사용자만 쓸 수 있고, 내부망 주소로는 연결하지 않습니다.
import http from 'node:http';
import https from 'node:https';
import dns from 'node:dns';
import net from 'node:net';
import zlib from 'node:zlib';
import { readConfig } from './config.js';

const bad = new net.BlockList();
for (const [a, n] of [['0.0.0.0', 8], ['10.0.0.0', 8], ['100.64.0.0', 10], ['127.0.0.0', 8], ['169.254.0.0', 16], ['172.16.0.0', 12], ['192.0.0.0', 24], ['192.0.2.0', 24], ['192.168.0.0', 16], ['198.18.0.0', 15], ['198.51.100.0', 24], ['203.0.113.0', 24], ['224.0.0.0', 3]]) bad.addSubnet(a, n, 'ipv4');
const v6 = new net.BlockList(); v6.addSubnet('2000::', 3, 'ipv6'); // 공인 IPv6만 허용
for (const [a, n] of [['2001::', 23], ['2001:db8::', 32], ['2002::', 16]]) bad.addSubnet(a, n, 'ipv6');
export const blocked = ip => net.isIP(ip) === 4 ? bad.check(ip, 'ipv4') : net.isIP(ip) === 6 ? !v6.check(ip, 'ipv6') || bad.check(ip, 'ipv6') : true;

const HTML_MAX = 1.5e6, IMG_MAX = 4e6; // Vercel 응답 한도(4.5MB) 안쪽
class Refuse extends Error {}

function once(u, isBad, signal) {
  return new Promise((ok, no) => {
    const name = u.hostname.replace(/^\[|\]$/g, '');
    if (!/^https?:$/.test(u.protocol) || u.username || u.password || (net.isIP(name) && isBad(name))) return no(new Refuse('address'));
    // 실제로 연결할 주소를 검사하므로 DNS를 바꿔치기해도 내부망에 닿지 않습니다
    const lookup = (h, o, cb) => dns.lookup(h, { ...o, all: true }, (e, list) => {
      if (e) return cb(e);
      if (!list.length || list.some(a => isBad(a.address))) return cb(new Refuse('address'));
      o.all ? cb(null, list) : cb(null, list[0].address, list[0].family);
    });
    const req = (u.protocol === 'https:' ? https : http).get(u, { lookup, signal, headers: { 'user-agent': 'Mozilla/5.0 (compatible; LinkPreview/1.0)', accept: 'text/html,application/xhtml+xml,image/*;q=0.9,*/*;q=0.5', 'accept-language': 'ko,en;q=0.8', 'accept-encoding': 'gzip, br, deflate' } }, ok);
    req.on('error', no);
  });
}
export async function pull(url, isBad = blocked) {
  const signal = AbortSignal.timeout(12000);
  let u = new URL(url), r;
  for (let n = 0; ; n++) {
    r = await once(u, isBad, signal);
    if (![301, 302, 303, 307, 308].includes(r.statusCode) || !r.headers.location) break;
    r.resume(); if (n === 5) throw new Error('redirects');
    u = new URL(r.headers.location, u);
  }
  const type = r.headers['content-type'] || '', img = type.startsWith('image/'), max = img ? IMG_MAX : HTML_MAX;
  if (!img && !/html|xml|^$/.test(type)) { r.destroy(); throw new Refuse('type'); }
  const enc = r.headers['content-encoding'], z = { gzip: zlib.createGunzip, br: zlib.createBrotliDecompress, deflate: zlib.createInflate }[enc]?.();
  const body = z ? r.on('error', e => z.destroy(e)).pipe(z) : r, out = []; let size = 0;
  try {
    for await (const c of body) { out.push(c); size += c.length; if (size > max) { if (img) throw new Refuse('size'); break; } }
  } finally { r.destroy(); }
  return { status: r.statusCode, type, url: u.href, body: Buffer.concat(out).subarray(0, max) };
}
async function signedIn(req) {
  const c = readConfig(), token = /^Bearer (\S+)$/.exec(req.headers.authorization || '')?.[1];
  if (c.error || !token) return false;
  const r = await fetch(c.url + '/auth/v1/user', { headers: { apikey: c.key, authorization: 'Bearer ' + token }, signal: AbortSignal.timeout(8000) }).catch(() => null);
  return !!r?.ok;
}
export const make = isBad => async (req, res) => {
  const end = (code, msg = '') => { res.statusCode = code; res.end(msg); };
  res.setHeader('Cache-Control', 'no-store'); res.setHeader('X-Content-Type-Options', 'nosniff');
  if (req.method !== 'GET') return end(405);
  if (!await signedIn(req)) return end(401);
  let url; try { url = new URL(new URL(req.url, 'http://x').searchParams.get('url')); } catch { return end(400); }
  try {
    const p = await pull(url.href, isBad);
    // 남의 HTML이 우리 사이트의 페이지로 열리지 않도록 단순 데이터로만 돌려줍니다
    res.setHeader('Content-Type', 'application/octet-stream');
    res.setHeader('X-Page-Status', String(p.status)); res.setHeader('X-Page-Type', p.type.replace(/[^\x20-\x7e]/g, '')); res.setHeader('X-Page-Url', encodeURIComponent(p.url));
    end(200, p.body);
  } catch (e) { end(e instanceof Refuse || e.cause instanceof Refuse ? 422 : 502); }
};
export default make(blocked);
