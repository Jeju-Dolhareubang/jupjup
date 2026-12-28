import { connect, cloudStore } from './cloud.js';
import { syncStore } from './sync.js';
// 저장소, 자동 분류, 썸네일 수집. 갤러리(app.js)와 팝업(popup.js)이 함께 씁니다.
export const isExt = !!(globalThis.chrome?.storage?.local && globalThis.chrome?.bookmarks);

/* ---------- 저장소 ----------
   cloud: 온라인(Supabase) / local: 확장앱 안에만 / demo: 미리보기 / setup: 서버 설정 전 */
const P = 'drawer:';
const mem = {};
export const local = isExt ? {
  all: async () => Object.fromEntries(Object.entries(await chrome.storage.local.get(null)).filter(([k]) => k === 'cfg' || /^[it]:/.test(k))),
  set: o => chrome.storage.local.set(o),
  remove: k => chrome.storage.local.remove(k),
  onChange: f => chrome.storage.onChanged.addListener((c, area) => area === 'local' && f(c)),
} : {
  async all() {
    try { for (const k of Object.keys(localStorage)) if (k.startsWith(P)) mem[k.slice(P.length)] = JSON.parse(localStorage[k]); } catch {}
    return { ...mem };
  },
  async set(o) { Object.assign(mem, o); try { for (const k in o) localStorage[P + k] = JSON.stringify(o[k]); } catch {} },
  async remove(ks) { for (const k of [].concat(ks)) { delete mem[k]; try { localStorage.removeItem(P + k); } catch {} } },
  onChange() {},
};
export let store = local, mode = isExt ? 'local' : 'demo', sb = null, setupError = '';
let conf = null;
// 확장앱의 연결 상태. on: 연결됨, off: 서버에 닿지 않음
export let link = 'on';
let onLink = () => {}; export const watchLink = f => { onLink = f; };
export async function reach() {
  const ok = await fetch(conf.url + '/auth/v1/settings', { headers: { apikey: conf.key }, cache: 'no-store', signal: AbortSignal.timeout(5000) }).then(async r => r.ok && !!(await r.json()).external).catch(() => false);
  if (isExt) ok ? chrome.storage.local.remove('down') : chrome.storage.local.set({ down: Date.now() });
  return ok;
}
export async function boot(quick) {
  // 웹사이트와 확장앱이 같은 config.json을 씁니다. 공개용 키만 넣습니다.
  const c = await fetch('config.json', { cache: 'no-cache' }).then(r => r.ok ? r.json() : null).catch(() => null);
  if (!c) return null;
  if (!c.url || !c.key) { if (!isExt) mode = 'setup'; return null; }
  let role = ''; try { role = JSON.parse(atob(c.key.split('.')[1].replace(/-/g, '+').replace(/_/g, '/'))).role; } catch {}
  if (c.key.startsWith('sb_secret_') || role === 'service_role') { mode = 'setup'; setupError = 'secret-key'; return null; }
  conf = c;
  if (isExt) {
    // 서버에 닿지 않으면(회사망 등) 막아서지 않고 이 컴퓨터에 저장하며 씁니다
    const { me, here, down } = await chrome.storage.local.get(['me', 'here', 'down']), up = !(quick && Date.now() - down < 6e5) && await reach();
    if (!up) {
      link = 'off'; if (me) { mode = 'cloud'; store = syncStore(null, me.id, same, reach); return me; }
      if (!here) await chrome.storage.local.set({ here: Date.now() }); return null;
    }
    sb = connect(c); const { session } = (await sb.auth.getSession()).data; if (session) { mode = 'cloud'; return enter(session); }
    let want = false; try { want = !!sessionStorage.jupLogin; } catch {}
    if (here && !want) return null; // 로그인 없이 쓰기를 고른 컴퓨터
    mode = 'cloud'; return null;
  }
  mode = 'cloud'; sb = connect(c);
  return enter((await sb.auth.getSession()).data.session);
}
export async function join(email, password, code) {
  const r = await fetch(conf.url + '/functions/v1/join', { method: 'POST', headers: { apikey: conf.key, 'content-type': 'application/json' }, body: JSON.stringify({ email, password, code }), signal: AbortSignal.timeout(20000) });
  if (!r.ok) throw Object.assign(Error('join'), { why: (await r.json().catch(() => ({}))).error });
  return signIn(email, password);
}
function enter(session) {
  if (!session) return null;
  mode = 'cloud'; store = cloudStore(sb, session.user.id);
  if (isExt) store = syncStore(store, session.user.id, same, reach, (s, n) => { if (s === 'off') link = s; onLink(s, n); });
  return session.user;
}
/* 확장앱 새 버전 확인. 사이트의 version.json과 지금 실행 중인 버전, 폴더에 있는 버전을 비교합니다. */
// 확장앱은 실행 중인 버전, 웹사이트는 올라가 있는 버전
export const version = async () => isExt ? chrome.runtime.getManifest().version : (await fetch('version.json', { cache: 'no-cache' }).then(r => r.json()).catch(() => null))?.version;
const newer = (a, b) => { const x = String(a).split('.').map(Number), y = String(b).split('.').map(Number); for (let i = 0; i < 4; i++) if ((x[i] || 0) !== (y[i] || 0)) return (x[i] || 0) > (y[i] || 0); return false; };
export async function update() {
  if (!isExt || !conf?.site) return null;
  const read = u => fetch(u, { cache: 'no-store', signal: AbortSignal.timeout(8000) }).then(r => r.ok ? r.json() : null).catch(() => null);
  const now = chrome.runtime.getManifest().version, [last, disk] = await Promise.all([read(conf.site + 'version.json'), read(chrome.runtime.getURL('manifest.json'))]);
  // 새 파일을 덮어썼지만 웨일이 아직 옛 버전을 실행 중이면 적용만 하면 됩니다
  if (disk && newer(disk.version, now)) return { ready: true, version: disk.version };
  return last && /^[\d.]+$/.test(last.version) && newer(last.version, now) ? { version: last.version, note: String(last.note || ''), url: conf.site + 'jupjup-whale.zip' } : null;
}

/* SNS 로그인: Supabase에서 켜둔 것만 버튼으로 보입니다 */
export const socials = () => fetch(conf.url + '/auth/v1/settings', { headers: { apikey: conf.key } }).then(r => r.json()).then(s => ['google', 'kakao'].filter(p => s.external?.[p])).catch(() => []);
export const site = () => isExt ? conf.site : location.origin + location.pathname;
export async function socialUrl(provider) {
  const { data, error } = await sb.auth.signInWithOAuth({ provider, options: { redirectTo: site() + (isExt ? '?from=ext' : ''), skipBrowserRedirect: true } });
  if (error) throw error;
  // 카카오는 이메일 요청을 빼주는 함수를 거칩니다(supabase/functions/kakao)
  return provider === 'kakao' ? conf.url + '/functions/v1/kakao' + new URL(data.url).search : data.url;
}
export async function finish(code) { const { data, error } = await sb.auth.exchangeCodeForSession(code); if (error) throw error; return enter(data.session); }
// 초대가 확인된 사람인지. 코드를 주면 등록까지 합니다.
export async function member(code) { const { data, error } = await (code ? sb.rpc('redeem_invite', { code }) : sb.rpc('is_member')); if (error) throw error; return data === true; }
export async function signIn(email, password) { const { data, error } = await sb.auth.signInWithPassword({ email, password }); if (error) throw error; return enter(data.session); }

/* ---------- 카테고리와 분류 규칙 ---------- */
// sites: 그 사이트면 거의 확실한 카테고리 / words: 제목·주소·설명·폴더 이름에서 찾는 단어
const RULES = {
  ui: { name: 'UI·UX', color: '#2b7fff',
    sites: 'mobbin.com pageflows.com refero.design uxarchive.com screenlane.com wwit.design uibowl.io uisources.com checklist.design lawsofux.com nicelydone.club',
    words: 'ui ux gui app mobile dashboard onboarding wireframe screen screens 앱 모바일 대시보드 온보딩 화면 와이어프레임 사용성' },
  web: { name: '웹사이트', color: '#ff6900',
    sites: 'awwwards.com godly.website land-book.com lapa.ninja siteinspire.com onepagelove.com httpster.net minimal.gallery gdweb.co.kr dbcut.com cssdesignawards.com thefwa.com saaslandingpage.com curated.design',
    words: 'website websites web landing homepage portfolio 웹사이트 웹디자인 홈페이지 랜딩 상세페이지' },
  brand: { name: '브랜딩', color: '#e60076',
    sites: 'underconsideration.com bpando.org the-brandidentity.com logopond.com logobook.com logoarchive.shop brandingstyleguides.com rebrand.gallery',
    words: 'brand branding logo logos identity bi packaging package 브랜딩 브랜드 로고 패키지' },
  graphic: { name: '그래픽', color: '#101828',
    sites: 'typo-graphicposters.com posterlad.com slanted.de visuelle.co.uk peopleofprint.com',
    words: 'graphic graphics poster posters editorial print banner 그래픽 포스터 편집 배너 인쇄 카드뉴스' },
  type: { name: '폰트·타이포', color: '#894b00',
    sites: 'fontsinuse.com noonnu.cc fonts.google.com typewolf.com fontshare.com myfonts.com sandollcloud.com fonts.adobe.com dafont.com typ.io fontpair.co',
    words: 'font fonts typeface typography lettering 폰트 글꼴 서체 타이포 타이포그래피 레터링' },
  asset: { name: '아이콘·이미지', color: '#00a6f4',
    sites: 'flaticon.com lucide.dev phosphoricons.com heroicons.com undraw.co streamlinehq.com thenounproject.com iconfinder.com unsplash.com pexels.com freepik.com pixabay.com iconify.design svgrepo.com',
    words: 'icon icons illustration illustrations mockup mockups stock texture photo 아이콘 일러스트 목업 이미지 사진 텍스처' },
  motion: { name: '모션·3D', color: '#ff8904',
    sites: 'lottiefiles.com rive.app spline.design motionographer.com stashmedia.tv artofthetitle.com hoverstat.es',
    words: 'motion animation animated interaction lottie 3d c4d blender 모션 애니메이션 인터랙션 영상' },
  color: { name: '컬러', color: '#fb64b6',
    sites: 'coolors.co colorhunt.co color.adobe.com khroma.co uicolors.app realtimecolors.com happyhues.co webgradients.com',
    words: 'color colors colour palette palettes gradient 컬러 색상 배색 팔레트 그라디언트' },
  system: { name: '디자인 시스템', color: '#9810fa',
    sites: 'm3.material.io material.io developer.apple.com/design component.gallery designsystemsrepo.com carbondesignsystem.com atlassian.design polaris.shopify.com ui.shadcn.com storybook.js.org',
    words: 'design-system component components guideline guidelines token tokens 디자인시스템 컴포넌트 가이드라인' },
  article: { name: '아티클', color: '#6a7282',
    sites: 'nngroup.com smashingmagazine.com uxdesign.cc toss.tech yozm.wishket.com ditoday.com surfit.io alistapart.com',
    words: 'article blog guide tutorial essay 아티클 블로그 강의 튜토리얼 인터뷰 사례' },
  tool: { name: '도구', color: '#00a63e',
    sites: 'framer.com webflow.com canva.com photopea.com remove.bg squoosh.app midjourney.com zeplin.io',
    words: 'tool tools plugin plugins generator converter 도구 툴 플러그인 생성기 변환' },
  insp: { name: '영감 모음', color: '#fdc700',
    sites: 'savee.it savee.com are.na cosmos.so designspiration.com itsnicethat.com muz.li mindsparklemag.com',
    words: 'inspiration moodboard gallery showcase 영감 레퍼런스 무드보드 갤러리' },
};
// 여러 분야가 섞인 곳: 단어로 먼저 판단하고, 단서가 없을 때만 아래 카테고리로
const MIXED = {
  'behance.net': 'insp', 'dribbble.com': 'insp', 'pinterest.com': 'insp', 'pinterest.co.kr': 'insp', 'pin.it': 'insp', 'notefolio.net': 'insp',
  'instagram.com': 'insp', 'threads.com': 'insp', 'threads.net': 'insp', 'x.com': 'insp', 'youtube.com': 'motion', 'youtu.be': 'motion', 'vimeo.com': 'motion',
  'medium.com': 'article', 'brunch.co.kr': 'article', 'velog.io': 'article', 'tistory.com': 'article', 'blog.naver.com': 'article', 'figma.com': 'tool', 'github.com': 'tool', 'notion.site': 'article',
};
export const NONE = 'none';
// 디자인 폴더라면 어디에나 있는 말이라 단서로 쓰지 않습니다
const COMMON = new Set(['디자인', 'design', '모음', '레퍼런스', '참고', '사이트', '카테고리']);
export const defaults = () => ({
  cats: [...Object.entries(RULES).map(([id, r]) => ({ id, name: r.name, color: r.color })), { id: NONE, name: '미분류', color: '#a1a1a1' }],
  rules: {}, removed: [], still: [], folders: [], auto: true,
});

export const host = u => { try { return new URL(u).hostname.replace(/^www\./, ''); } catch { return ''; } };
const onSite = (u, s) => { const [d, ...p] = s.split('/'), h = host(u); return (h === d || h.endsWith('.' + d)) && (!p.length || new URL(u).pathname.startsWith('/' + p.join('/'))); };
const isMixed = u => Object.keys(MIXED).find(d => onSite(u, d));

export function classify(it, cfg) {
  const ok = id => cfg.cats.some(c => c.id === id);
  const own = cfg.rules[host(it.url)];
  if (own && ok(own)) return own;
  for (const id in RULES) if (ok(id) && RULES[id].sites.split(' ').some(s => onSite(it.url, s))) return id;
  let path = ''; try { path = decodeURIComponent(new URL(it.url).pathname); } catch {}
  const low = s => ' ' + (s || '').toLowerCase().replace(/design system/g, 'design-system').replace(/디자인 시스템/g, '디자인시스템').replace(/[^a-z0-9가-힣-]+/g, ' ') + ' ';
  const text = [[low(it.folder), 3], [low(it.title), 2], [low(path.replace(/[-_]/g, ' ')), 1], [low(it.desc), 1]];
  let best = null, top = 0;
  // 직접 만든 카테고리는 이름이 곧 단어가 됩니다
  for (const c of cfg.cats) {
    if (c.id === NONE) continue;
    const words = new Set([...(RULES[c.id]?.words.split(' ') || []), ...(c.own ? c.name.toLowerCase().split(/[·\s/,]+/).filter(w => w.length > 1 && !COMMON.has(w)) : [])]);
    let n = 0;
    for (const w of words) for (const [t, k] of text) if (/[가-힣]/.test(w) ? (w.length > 1 ? t.includes(w) : t.includes(` ${w} `)) : t.includes(` ${w} `)) n += k;
    if (n > top) { top = n; best = c.id; }
  }
  if (best) return best;
  const m = isMixed(it.url);
  return m && ok(MIXED[m]) ? MIXED[m] : NONE;
}
// 사용자가 카테고리를 고치면 같은 사이트의 다음 링크에도 적용 (여러 분야가 섞인 사이트는 제외)
export const learn = (cfg, url, cat) => { if (host(url) && !isMixed(url) && cat !== NONE) cfg.rules[host(url)] = cat; };

/* ---------- 링크 ---------- */
export function cleanUrl(s) {
  s = s.trim();
  if (!/^[a-z][a-z0-9+.-]*:/i.test(s)) s = 'https://' + s;
  let u; try { u = new URL(s); } catch { return null; }
  if (!/^https?:$/.test(u.protocol) || (!u.hostname.includes('.') && u.hostname !== 'localhost')) return null;
  for (const k of [...u.searchParams.keys()]) if (/^(utm_|fbclid$|gclid$|igsh)/.test(k)) u.searchParams.delete(k);
  return u.href;
}
export const same = u => { try { const x = new URL(u); return (host(u) + x.pathname.replace(/\/$/, '') + x.search + (/^#[/!]/.test(x.hash) ? x.hash : '')); } catch { return u; } };
export const findUrls = t => [...new Set(t.split(/[\s,]+/).filter(w => /^https?:\/\//i.test(w) || /^[\w-]+(\.[\w-]+)+(\/\S*)?$/.test(w)).map(cleanUrl).filter(Boolean))];
export const newItem = (url, x = {}) => ({ id: crypto.randomUUID(), url, title: host(url), memo: '', auto: true, added: Date.now(), state: 'wait', ...x });

// 종류: 파일로 담은 것은 kind가 있고, 링크는 주소로 영상인지 봅니다
export const kindOf = i => i.kind || (/^https?:\/\/([\w-]+\.)*(youtube\.com\/(watch|shorts|live|embed)|youtu\.be\/|vimeo\.com\/(\d|channels|showcase)|tiktok\.com\/(.+\/video|t\/)|(vm|vt)\.tiktok\.com\/|instagram\.com\/(.+\/)?reels?\/|tv\.naver\.com\/[vh]\/)/i.test(i.url) || /^https?:[^?#]+\.(mp4|webm|mov)([?#]|$)/i.test(i.url) ? 'video' : 'link');

/* ---------- 썸네일 ---------- */
export async function shrink(blob, max = 800) {
  const b = await createImageBitmap(blob), k = Math.min(1, max / b.width), w = Math.round(b.width * k), h = Math.min(Math.round(b.height * k), w * 2);
  const c = Object.assign(document.createElement('canvas'), { width: w, height: h }), g = c.getContext('2d');
  g.fillStyle = '#fff'; g.fillRect(0, 0, w, h); g.drawImage(b, 0, 0, b.width * k, b.height * k);
  return { data: c.toDataURL('image/webp', .82), width: b.width };
}
// 확장앱은 직접, 웹사이트는 Supabase 함수를 거쳐 읽습니다
async function get(u) {
  if (isExt) return fetch(u, { credentials: 'omit', signal: AbortSignal.timeout(15000) });
  const token = (await sb.auth.getSession()).data.session?.access_token;
  const r = await fetch(conf.url + '/functions/v1/fetch?url=' + encodeURIComponent(u), { headers: { apikey: conf.key, authorization: 'Bearer ' + token }, signal: AbortSignal.timeout(30000) });
  if (!r.ok) throw Error('HTTP ' + r.status);
  const status = +r.headers.get('x-page-status'), type = r.headers.get('x-page-type') || '', buf = await r.arrayBuffer();
  return { ok: status >= 200 && status < 300, status, url: decodeURIComponent(r.headers.get('x-page-url')), headers: new Headers({ 'content-type': type }), arrayBuffer: async () => buf, blob: async () => new Blob([buf], { type: type.split(';')[0] }) };
}

// 창 안에 바로 띄울 수 있는 주소를 돌려줍니다. 막아둔 사이트는 null.
const PLAY = [[/(?:youtube\.com\/(?:watch\?(?:.*&)?v=|shorts\/|live\/|embed\/)|youtu\.be\/)([\w-]{11})/, 'https://www.youtube.com/embed/'], [/\/\/(?:www\.)?vimeo\.com\/(\d+)/, 'https://player.vimeo.com/video/']];
const seen = new Map();
export async function frameUrl(url) {
  for (const [re, base] of PLAY) { const m = re.exec(url); if (m) return isExt && base.includes('youtube') ? null : base + m[1]; } // 유튜브는 확장앱 화면 안 재생을 받아주지 않음
  if (seen.has(url)) return seen.get(url);
  let r, xfo, fa, bust;
  if (isExt) {
    const c = new AbortController(), t = setTimeout(() => c.abort(), 9000);
    r = await fetch(url, { credentials: 'omit', signal: c.signal });
    xfo = r.headers.get('x-frame-options'); fa = /(^|[;,])\s*frame-ancestors(?=[\s;,]|$)/i.test(r.headers.get('content-security-policy') || '') ? 'site' : undefined;
    bust = /html/.test(r.headers.get('content-type') || '') && /\b(?:top|parent)\.location(?:\.href)?\s*=(?!=)|\b(?:top|parent)\.location\.(?:replace|assign)\(/.test((await r.text().catch(() => '')).slice(0, 4e5));
  } else {
    const token = (await sb.auth.getSession()).data.session?.access_token;
    const p = await fetch(conf.url + '/functions/v1/fetch?head=1&url=' + encodeURIComponent(url), { headers: { apikey: conf.key, authorization: 'Bearer ' + token }, signal: AbortSignal.timeout(9000) });
    if (!p.ok || p.headers.get('x-page-xfo') === null) return null;
    r = { ok: /^2/.test(p.headers.get('x-page-status')), url: decodeURIComponent(p.headers.get('x-page-url')) }; xfo = p.headers.get('x-page-xfo'); fa = p.headers.get('x-page-fa') ?? undefined; bust = !!p.headers.get('x-page-bust');
  }
  // frame-ancestors가 있으면 X-Frame-Options보다 우선합니다
  const free = fa === undefined ? !xfo : !isExt && fa.split(',').every(x => /(^|\s)(\*|https:)(\s|$)/.test(x));
  const hash = new URL(url).hash, out = r.ok && free && !bust && r.url.startsWith('https:') ? r.url.split('#')[0] + hash : null;
  seen.set(url, out); return out;
}

// 유튜브와 비메오는 페이지 대신 공식 영상 정보(oEmbed)에서 제목과 썸네일을 읽습니다
async function readVideo(url) {
  const api = onSite(url, 'youtube.com') || onSite(url, 'youtu.be') ? 'https://www.youtube.com/oembed?format=xml&url=' : onSite(url, 'vimeo.com') ? 'https://vimeo.com/api/oembed.xml?url=' : '';
  if (!api || kindOf({ url }) !== 'video') return null;
  const r = await get(api + encodeURIComponent(url)); if (!r.ok) return null;
  const d = new DOMParser().parseFromString(new TextDecoder().decode(await r.arrayBuffer()), 'text/xml'), t = k => d.querySelector(k)?.textContent.trim() || '';
  const i = await get(t('thumbnail_url')); if (!i.ok) return null;
  return { title: t('title').slice(0, 200), desc: t('author_name'), image: (await shrink(await i.blob())).data };
}
export async function readPage(url) {
  const v = await readVideo(url).catch(() => null); if (v) return v;
  const r = await get(url);
  if (!r.ok) throw Error('HTTP ' + r.status);
  const type = r.headers.get('content-type') || '';
  if (type.startsWith('image/')) return { image: (await shrink(await r.blob())).data, kind: 'image' };
  const buf = await r.arrayBuffer();
  const cs = /charset=["']?([\w-]+)/i.exec(type)?.[1] || /charset=["']?([\w-]+)/i.exec(new TextDecoder('latin1').decode(buf.slice(0, 4096)))?.[1] || 'utf-8';
  let html; try { html = new TextDecoder(cs).decode(buf); } catch { html = new TextDecoder().decode(buf); }
  const d = new DOMParser().parseFromString(html, 'text/html');
  const meta = (...n) => { for (const k of n) { const v = d.querySelector(`meta[property="${k}"],meta[name="${k}"]`)?.content?.trim(); if (v) return v; } };
  const out = { title: (meta('og:title', 'twitter:title') || d.title || '').trim().slice(0, 200), desc: (meta('og:description', 'description') || '').slice(0, 300) };
  const src = meta('og:image:secure_url', 'og:image', 'twitter:image', 'twitter:image:src');
  if (src) try {
    const i = await get(new URL(src, r.url));
    if (i.ok) { const s = await shrink(await i.blob()); if (s.width >= 200) out.image = s.data; } // 작은 로고는 썸네일로 쓰지 않음
  } catch {}
  return out;
}
// 대표 이미지가 없는 사이트는 작은 창으로 열어 첫 화면을 찍습니다 (확장앱 전용)
export async function capture(urls, done) {
  const win = await chrome.windows.create({ url: 'about:blank', type: 'popup', width: 1280, height: 900 });
  const tab = win.tabs[0].id, wait = ms => new Promise(r => setTimeout(r, ms));
  try {
    for (const [id, url] of urls) {
      let data = null;
      try {
        // 접속 자체가 안 되는 주소는 오류 화면이 찍히므로 건너뜁니다
        if (await get(url).then(() => false, e => e.name === 'TypeError')) { await done(id, null); continue; }
        await chrome.tabs.update(tab, { url }); await wait(400);
        for (let i = 0; i < 40 && (await chrome.tabs.get(tab)).status !== 'complete'; i++) await wait(300);
        await wait(1800);
        const shot = await chrome.tabs.captureVisibleTab(win.id, { format: 'jpeg', quality: 90 });
        data = (await shrink(await (await fetch(shot)).blob())).data;
      } catch (e) { if (!await chrome.windows.get(win.id).catch(() => null)) return; }
      await done(id, data);
    }
  } finally { chrome.windows.remove(win.id).catch(() => {}); }
}
