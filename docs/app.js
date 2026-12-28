import { isExt, store, local, mode, boot, signIn, join, socials, socialUrl, finish, member, site, update, version, link, watchLink, reach, sb, setupError, defaults, NONE, host, kindOf, classify, learn, cleanUrl, same, findUrls, newItem, shrink, readPage, frameUrl, capture } from './lib.js';
import { toData } from './cloud.js';
import { navTools } from './nav.js';
import { accountMenu } from './account.js';

const $ = id => document.getElementById(id);
// 화면에 들어가는 외부 값은 모두 textContent/속성으로만 넣습니다
const h = (tag, props = {}, ...kids) => {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) k in e && k !== 'style' ? e[k] = v : e.setAttribute(k, v);
  e.append(...kids.filter(k => k != null && k !== false));
  return e;
};
const icon = n => { const NS = 'http://www.w3.org/2000/svg', s = document.createElementNS(NS, 'svg'), u = document.createElementNS(NS, 'use'); s.setAttribute('class', 'i'); s.setAttribute('aria-hidden', 'true'); u.setAttribute('href', 'icons/phosphor.svg#' + n); s.append(u); return s; };
let cfg = defaults(), items = new Map(), thumbs = new Map(), cat = 'all', kind = 'all', busy = 0, total = 0, shooting = false;

/* ---------- 불러오기 / 저장 ---------- */
const SAMPLE = [
  ['https://mobbin.com', 'Mobbin, 앱 화면 패턴 모음', '온보딩 플로우 볼 때'], ['https://www.awwwards.com', 'Awwwards, 웹 디자인 어워드'], ['https://www.behance.net', 'Behance'],
  ['https://fontsinuse.com', 'Fonts In Use', '서체가 실제로 쓰인 사례'], ['https://noonnu.cc', '눈누, 상업용 무료 한글 폰트'], ['https://coolors.co', 'Coolors, 배색 만들기'],
  ['https://www.underconsideration.com/brandnew/', 'Brand New, 리브랜딩 전후 비교', '로고 바뀐 이유까지 정리돼 있음'], ['https://lottiefiles.com', 'LottieFiles'], ['https://component.gallery', 'The Component Gallery'],
  ['https://phosphoricons.com', 'Phosphor Icons'], ['https://land-book.com', 'Land-book, 랜딩 페이지 갤러리'], ['https://toss.tech', '토스 기술 블로그'], ['https://www.typo-graphicposters.com', 'typo/graphic posters'], ['https://www.framer.com', 'Framer'],
];
const OLD = new Set('#2f6bff #ff5a36 #e0245e #111111 #7a4b2a #0f9fb0 #ff9f1a #f58ab8 #4a4fd6 #8a8f98 #13a05f #ffd60a #c9c5bb'.split(' '));
function read(all) {
  if (all.cfg) {
    cfg = { ...defaults(), ...all.cfg };
    // 직접 고르지 않은 예전 기본색은 새 기본색으로 보여줍니다
    const now = Object.fromEntries(defaults().cats.map(c => [c.id, c.color]));
    cfg.cats = cfg.cats.map(c => now[c.id] && OLD.has(c.color) ? { ...c, color: now[c.id] } : c);
  }
  items = new Map(); thumbs = new Map();
  for (const k in all) if (k.startsWith('i:')) items.set(k.slice(2), all[k]); else if (k.startsWith('t:')) thumbs.set(k.slice(2), all[k]);
}
const fail = e => { console.error(e); toast(mode === 'cloud' ? '저장하지 못했습니다. 인터넷 연결을 확인하고 다시 시도해 주세요.' : '저장하지 못했습니다. 저장 공간을 확인해 주세요.'); };
// 저장이 끝나기 전에 새로고침한 내용으로 덮지 않도록 셉니다
let pending = 0;
const put = o => { pending++; return store.set(o).then(() => link === 'off' && showState()).catch(fail).finally(() => pending--); };
const saveCfg = () => put({ cfg });
const save = (...list) => { for (const i of list) items.set(i.id, i); draw(); return put(Object.fromEntries(list.map(i => ['i:' + i.id, i]))); };
const setThumb = (id, data) => { thumbs.set(id, data); return put({ ['t:' + id]: data }); };

/* ---------- 그리기 ---------- */
const catOf = i => cfg.cats.find(c => c.id === i.cat) || cfg.cats.find(c => c.id === NONE);
const cards = new Map(), KIND = { link: '링크', image: '이미지', video: '영상' };
// 휴대폰에서 홈 화면 앱이나 다른 브라우저로 볼 때, 레퍼런스를 앱 안의 작은 창 대신 크롬 앱으로 엽니다
const UA = navigator.userAgent, phone = isExt ? '' : /Android/.test(UA) ? 'android' : /iPhone|iPad/.test(UA) ? 'ios' : '';
let inChrome = phone === 'android'; // 아이폰은 크롬이 없으면 열리지 않으므로 직접 켤 때만
try { if (localStorage.jupChrome) inChrome = localStorage.jupChrome === '1'; } catch {}
function linkTo(url) {
  const plain = { href: url, target: '_blank', rel: 'noopener noreferrer' }, app = matchMedia('(display-mode: standalone)').matches;
  if (!phone || !inChrome || (!app && (/CriOS/.test(UA) || /Gecko\) Chrome\/[\d.]+ Mobile Safari\/[\d.]+$/.test(UA) && !/; wv\)/.test(UA)))) return plain;
  const [, scheme, rest] = /^(https?):\/\/(.*)$/.exec(url);
  return { rel: 'noreferrer', href: phone === 'ios' ? (scheme === 'https' ? 'googlechromes://' : 'googlechrome://') + rest : `intent://${rest}#Intent;scheme=${scheme};package=com.android.chrome;S.browser_fallback_url=${encodeURIComponent(url)};end` };
}
function card(i) {
  const c = catOf(i), sig = JSON.stringify([i, c, thumbs.get(i.id)?.slice(-32), cfg.cats.map(c => c.name)]), old = cards.get(i.id);
  if (old?.sig === sig) return old.el;
  const t = thumbs.get(i.id), link = { ...linkTo(i.url), onclick: e => { if (e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) return; e.preventDefault(); view(i.id); } };
  const shot = h('a', { ...link, className: 'shot' + (i.state === 'wait' ? ' wait' : ''), tabIndex: -1, 'aria-hidden': 'true' }, kindOf(i) === 'video' && h('span', { className: 'play' }, icon('play')), t ? h('img', { src: t, alt: '', loading: 'lazy' }) : h('b', {}, host(i.url).split('.').slice(0, -1).join('.') || host(i.url)));
  shot.style.setProperty('--c', c.color);
  const sel = h('select', { 'aria-label': `${i.title} 카테고리` }, ...cfg.cats.map(x => h('option', { value: x.id }, x.name)));
  sel.value = c.id;
  sel.onchange = () => move(i, sel.value);
  const el = h('article', {}, shot, h('div', { className: 'txt' }, h('h3', {}, h('a', link, i.title)), h('p', { className: 'site' }, host(i.url)), i.memo && h('p', { className: 'memo' }, i.memo)),
    h('div', { className: 'meta' }, sel, h('a', { ...linkTo(i.url), className: 'btn ghost', title: '새 창으로 열기', 'aria-label': `${i.title} 새 창으로 열기` }, icon('open'))),
    h('div', { className: 'tools' }, h('button', { title: '편집', onclick: () => edit(i.id), 'aria-label': `${i.title} 편집` }, icon('edit')), h('button', { className: 'del', title: '삭제', onclick: () => removeCard(i.id, el), 'aria-label': `${i.title} 삭제` }, icon('trash'))));
  cards.set(i.id, { sig, el });
  return el;
}
const nav = navTools({ $, h, icon, get: () => cfg, redraw: () => draw(),
  setCats(list) { cfg.cats = list; saveCfg(); draw(); },
  rename(id, name) { cfg.cats = cfg.cats.map(c => c.id === id ? { ...c, name } : c); saveCfg(); draw(); toast('이름을 바꿨습니다.'); },
  removeCat(id) {
    const before = cfg.cats, c = before.find(c => c.id === id), had = [...items.values()].filter(i => i.cat === id);
    cfg.cats = before.filter(c => c.id !== id); saveCfg(); had.length ? save(...had.map(i => ({ ...i, cat: NONE }))) : draw();
    toast(had.length ? `‘${c.name}’을 지우고 ${had.length}개는 미분류로 옮겼습니다.` : `‘${c.name}’을 지웠습니다.`, '되돌리기', () => {
      if (!cfg.cats.some(c => c.id === id)) { const list = [...cfg.cats]; list.splice(before.indexOf(c), 0, c); cfg.cats = nav.tidy(list); saveCfg(); }
      const back = had.filter(i => items.get(i.id)?.cat === NONE).map(i => ({ ...items.get(i.id), cat: id })); back.length ? save(...back) : draw();
    });
  },
});
let queued = false;
const draw = () => { if (!queued) { queued = true; setTimeout(() => { queued = false; paint(); }, 30); } };
function paint() {
  const all = [...items.values()], count = {}, kinds = { all: 0, link: 0, image: 0, video: 0 };
  for (const i of all) { const c = catOf(i).id; count[c] = (count[c] || 0) + 1; }
  if (cat !== 'all' && !cfg.cats.some(c => c.id === cat)) cat = 'all';
  const tab = (id, name, n, color) => { const b = h('button', { 'aria-current': String(cat === id), onclick: () => { cat = id; paint(); } }, color && h('i'), name, h('span', {}, String(n))); if (color) b.style.setProperty('--c', color); b.dataset.id = id; return b; };
  if (!nav.held()) { // 이름을 고치거나 끄는 중에는 목록을 다시 그리지 않습니다
    const box = $('cats'), at = document.activeElement, row = at?.closest?.('.cat')?.dataset.cat, focus = at?.dataset?.id, x = box.scrollLeft, y = box.scrollTop;
    const seen = nav.tidy(cfg.cats.filter(c => count[c.id] || c.id === cat || c.own || c.pin)), pins = seen.filter(c => c.pin), rest = seen.filter(c => !c.pin);
    const rows = list => list.map(c => { const t = tab(c.id, c.name, count[c.id] || 0, c.color); if (c.pin) t.append(icon('pinned')); return nav.wrap(c, t); });
    box.replaceChildren(tab('all', '전체', all.length, 'var(--primary-dark)'), ...(pins.length ? [h('p', { className: 'sec' }, '고정'), ...rows(pins)] : []), ...(rest.length ? [h('p', { className: 'sec' }, '카테고리'), ...rows(rest)] : []));
    box.scrollLeft = x; box.scrollTop = y;
    if (row && at.classList.contains('more')) box.querySelector(`.cat[data-cat="${CSS.escape(row)}"] .more`)?.focus(); else if (focus) [...box.querySelectorAll('button')].find(b => b.dataset.id === focus)?.focus();
  }

  const q = $('q').value.trim().toLowerCase(), by = $('sort').value;
  const here = all.filter(i => cat === 'all' || catOf(i).id === cat);
  for (const i of here) { kinds.all++; kinds[kindOf(i)]++; }
  $('kinds').hidden = kind === 'all' && [kinds.link, kinds.image, kinds.video].filter(Boolean).length < 2;
  const kf = document.activeElement?.dataset?.kind;
  $('kinds').replaceChildren(...['all', 'link', 'image', 'video'].map(k => { const b = h('button', { 'aria-pressed': String(kind === k), onclick: () => { kind = k; paint(); } }, KIND[k] || '모두', h('span', {}, String(kinds[k]))); b.dataset.kind = k; return b; }));
  if (kf) [...$('kinds').children].find(b => b.dataset.kind === kf)?.focus();
  const list = here.filter(i => (kind === 'all' || kindOf(i) === kind) && (!q || [i.title, i.memo, i.url, i.desc, catOf(i).name].join(' ').toLowerCase().includes(q)));
  list.sort({ new: (a, b) => b.added - a.added, old: (a, b) => a.added - b.added, name: (a, b) => a.title.localeCompare(b.title, 'ko'), site: (a, b) => host(a.url).localeCompare(host(b.url)) }[by]);
  $('now').replaceChildren(cat === 'all' ? '전체' : cfg.cats.find(c => c.id === cat).name, h('span', {}, String(list.length)));
  const els = list.map(card), g = $('grid'), keep = new Set(els);
  // 목록을 통째로 비우면 스크롤 위치를 잃으므로 바뀐 카드만 빼고 넣습니다
  for (const c of [...g.children]) if (!keep.has(c)) c.remove();
  els.forEach((e, n) => { if (g.children[n] !== e) g.insertBefore(e, g.children[n] || null); });

  const none = all.filter(i => i.state === 'none' && !thumbs.has(i.id)).length;
  $('shoot').hidden = !isExt || !none || busy > 0 || shooting;
  $('shoot').textContent = `썸네일 없는 ${none}개, 화면을 찍어 채우기`;
  $('progress').hidden = !busy;
  $('progress').replaceChildren(`썸네일 불러오는 중 ${total - busy} / ${total}`, h('progress', { max: total || 1, value: total - busy, 'aria-hidden': 'true' }));
  const e = $('empty'); e.hidden = list.length > 0;
  if (!list.length) all.length
    ? e.replaceChildren(h('h3', {}, '찾는 레퍼런스가 없어요'), h('p', {}, q ? '다른 단어로 검색하거나 전체에서 찾아보세요.' : '여기는 비어 있습니다.'), h('button', { className: 'line', onclick() { $('q').value = ''; cat = kind = 'all'; paint(); } }, '전체 보기'))
    : e.replaceChildren(h('h3', {}, '웨일에 쌓아둔 즐겨찾기부터 꺼내볼까요?'), h('p', {}, '폴더를 고르면 카테고리를 나누고 썸네일을 불러옵니다. 원래 즐겨찾기는 바뀌지 않아요.'), h('button', { className: 'line', onclick: importDlg }, icon('bookmark'), '즐겨찾기 가져오기'));
}
let tt;
function toast(msg, act, fn) {
  $('toast').replaceChildren(msg, ...(act ? [h('button', { onclick() { $('toast').hidden = true; fn(); } }, act)] : []));
  $('toast').hidden = false; clearTimeout(tt); tt = setTimeout(() => $('toast').hidden = true, 7000);
}

/* ---------- 담기 ---------- */
async function add(list, { quiet, revive } = {}) {
  const have = new Set([...items.values()].map(i => same(i.url))), gone = new Set(cfg.removed), fresh = [];
  for (const x of list) {
    const url = cleanUrl(x.url), k = url && same(url);
    if (!url || have.has(k) || (!revive && gone.has(k))) continue;
    have.add(k);
    const i = newItem(url, { title: x.title || host(url), folder: x.folder, added: x.added || Date.now() - fresh.length, state: mode === 'demo' ? 'none' : 'wait' });
    i.cat = classify(i, cfg); fresh.push(i);
  }
  if (revive && fresh.length) { const back = new Set(fresh.map(i => same(i.url))); const kept = cfg.removed.filter(k => !back.has(k)); if (kept.length < cfg.removed.length) { cfg.removed = kept; saveCfg(); } }
  if (fresh.length) { await save(...fresh); if (mode !== 'demo') load(fresh.map(i => i.id)); }
  if (!quiet) toast(fresh.length === 1 ? `‘${catOf(fresh[0]).name}’에 담았습니다.` : fresh.length ? `${fresh.length}개를 담았습니다.` : '이미 담긴 링크입니다.');
  return fresh.length;
}
const addText = t => { const u = findUrls(t); if (!u.length) return false; cat = kind = 'all'; add(u.map(url => ({ url })), { revive: true }); return true; };
const queue = [], loading = new Set(); let running = 0;
function load(ids) { if (!busy) total = 0; queue.push(...ids); busy += ids.length; total += ids.length; draw(); while (running < 4 && queue.length) work(); }
async function work() {
  running++;
  for (let id; (id = queue.shift());) {
    loading.add(id);
    let p = null; try { p = await readPage(items.get(id).url); } catch {}
    const pic = p?.image && items.has(id); if (pic) await setThumb(id, p.image);
    // 기다리는 동안 지웠거나 고쳤을 수 있으니 지금 상태를 다시 읽습니다
    const i = items.get(id);
    if (i) {
      const n = { ...i, state: thumbs.has(id) ? 'ok' : 'none' };
      if (p) { if (p.title && i.title === host(i.url)) n.title = p.title; n.desc = p.desc; if (p.kind) n.kind = p.kind; if (i.auto) n.cat = classify(n, cfg); }
      await save(n);
    } else if (pic) { thumbs.delete(id); await store.remove(['i:' + id, 't:' + id]).catch(console.error); }
    loading.delete(id); busy--; draw();
  }
  running--;
}
function move(i, to) {
  const before = items.get(i.id), rules = { ...cfg.rules };
  save({ ...before, cat: to, auto: false }); learn(cfg, i.url, to); saveCfg();
  toast(`‘${cfg.cats.find(c => c.id === to).name}’로 옮겼습니다.`, '되돌리기', () => { cfg.rules = rules; saveCfg(); save(before); });
}
async function remove(id) {
  const i = items.get(id); if (!i) return;
  const k = same(i.url), pic = thumbs.get(id), undo = () => { cfg.removed = cfg.removed.filter(x => x !== k); };
  items.delete(id); thumbs.delete(id); cfg.removed.push(k); draw();
  // 되돌릴 때 쓸 썸네일은 저장소에서 지우기 전에 받아둡니다
  pending++; let t = null;
  try { t = pic ? await toData(pic).catch(() => null) : null; await store.remove(['i:' + id, 't:' + id]); } catch (e) { items.set(id, i); if (pic) thumbs.set(id, pic); undo(); draw(); return fail(e); } finally { pending--; }
  saveCfg();
  toast('줍줍에서 뺐습니다.', '되돌리기', async () => { undo(); saveCfg(); await save(i); if (t) await setThumb(id, t); draw(); });
}
// 카드에서 바로 빼기. 키보드로 쓸 때 위치를 잃지 않게 다음 카드로 옮깁니다.
function removeCard(id, el) {
  const all = [...$('grid').querySelectorAll('article')], next = all[all.indexOf(el) + 1] || all.at(-2);
  remove(id); setTimeout(() => next?.isConnected && next.querySelector('.del')?.focus({ preventScroll: true }), 60);
}

/* ---------- 창 ---------- */
const dlg = $('dlg');
const open = (title, ...kids) => { dlg.classList.remove('view'); dlg.replaceChildren(h('div', { className: 'head' }, h('h2', { id: 'dlgT' }, title), h('button', { type: 'button', className: 'ghost', 'aria-label': '닫기', onclick: close }, icon('x'))), h('div', { className: 'in' }, ...kids)); dlg.scrollTop = 0; if (!dlg.open) dlg.showModal(); };
const close = () => dlg.close();
const btn = (t, fn, cls = '') => h('button', { type: 'button', className: cls, onclick: fn }, t);
const field = (t, el) => h('label', { className: 'f' }, t, el);

// 레퍼런스 보기: 허용한 사이트는 창 안에서 바로, 막아둔 사이트는 큰 썸네일로
function view(id) {
  const i = items.get(id); if (!i) return;
  const t = thumbs.get(id), state = h('p', { role: 'status' }, '사이트를 여는 중이에요.'), out = cls => h('a', { ...linkTo(i.url), className: 'btn ' + cls }, icon('open'), h('span', {}, '새 창으로 열기'));
  const still = h('div', { className: 'still' }, t ? h('img', { src: t, alt: '' }) : h('b', {}, host(i.url)), state), stage = h('div', { className: 'stage' }, still);
  open(i.title, stage);
  dlg.classList.add('view');
  dlg.querySelector('h2').after(h('span', { className: 'from' }, host(i.url)), out('line'));
  const here = () => dlg.open && stage.isConnected;
  const name = host(i.url), mark = on => { cfg.still = (cfg.still || []).filter(x => x !== name); if (on) cfg.still.push(name); saveCfg(); };
  // chosen: 화면이 비어 보여 직접 썸네일로 바꾼 사이트
  const no = chosen => {
    if (!here()) return;
    stage.querySelector('iframe')?.remove(); stage.querySelector('.hint')?.remove(); stage.classList.remove('on'); stage.classList.add('no');
    state.textContent = chosen ? '이 사이트는 썸네일로 보여드려요. 새 창에서 열면 제대로 볼 수 있어요.' : '이 사이트는 창 안에서 볼 수 없어요. 새 창에서 열어주세요.';
    still.append(h('div', { className: 'acts' }, out(''), !!chosen && btn('창 안에서 다시 열기', () => { mark(false); view(id); }, 'line')));
  };
  if (cfg.still?.includes(name)) return no(true);
  frameUrl(i.url).catch(() => null).then(src => {
    if (!src) return no();
    if (!here()) return;
    const mine = new URL(src).origin === location.origin, tube = /^https:\/\/(www\.youtube|player\.vimeo)\.com\//.test(src);
    // 띄운 사이트가 줍줍 화면을 다른 곳으로 옮기지 못하게 막아둡니다
    const f = h('iframe', { title: i.title, allow: 'fullscreen; encrypted-media; picture-in-picture', referrerPolicy: tube ? 'strict-origin-when-cross-origin' : 'no-referrer' });
    f.setAttribute('sandbox', 'allow-scripts allow-forms allow-popups allow-popups-to-escape-sandbox' + (mine ? '' : ' allow-same-origin'));
    const show = () => stage.classList.add('on');
    f.onload = show; setTimeout(show, 6000); f.src = src;
    // 안이 비었는지는 브라우저가 알려주지 않아, 직접 바꾸면 그 사이트를 기억합니다
    stage.append(f, h('div', { className: 'hint' }, h('span', {}, '화면이 비어 보이나요?'), btn('썸네일로 보기', () => { mark(true); no(true); }, 'line')));
  });
}
// 바깥을 누르면 닫히는 것은 보기 창만. 편집 중인 내용은 지키려고 다른 창은 그대로 둡니다.
dlg.addEventListener('click', e => { if (e.target === dlg && dlg.classList.contains('view')) close(); });
dlg.addEventListener('close', () => { if (dlg.classList.contains('view')) { dlg.classList.remove('view'); dlg.replaceChildren(); } });

function edit(id) {
  const i = items.get(id); let pic = null;
  const title = h('input', { id: 'eTitle', value: i.title }), url = h('input', { id: 'eUrl', value: i.url }), memo = h('textarea', { id: 'eMemo', rows: 3, value: i.memo, placeholder: '어디에 참고할지, 뭐가 좋았는지' });
  const sel = h('select', { id: 'eCat' }, ...cfg.cats.map(c => h('option', { value: c.id }, c.name))); sel.value = catOf(i).id;
  const prev = h('img', { id: 'prev', alt: '현재 썸네일' }); prev.hidden = !thumbs.get(id); if (!prev.hidden) prev.src = thumbs.get(id);
  const use = async f => { if (!f?.type.startsWith('image/')) return; try { pic = (await shrink(f)).data; prev.src = pic; prev.hidden = false; } catch { toast('이 이미지는 열 수 없습니다.'); } };
  const file = h('input', { id: 'eFile', type: 'file', accept: 'image/*', onchange: () => use(file.files[0]) });
  const form = h('form', { onpaste: e => use([...e.clipboardData.files][0]), async onsubmit(e) {
    e.preventDefault();
    const u = cleanUrl(url.value); if (!u) { toast('주소를 확인해 주세요.'); return url.focus(); }
    const cur = items.get(id), n = { ...cur, title: title.value.trim() || host(u), url: u, memo: memo.value.trim(), cat: sel.value };
    if (sel.value !== cur.cat) { n.auto = false; learn(cfg, u, sel.value); saveCfg(); }
    if (pic) { await setThumb(id, pic); n.state = 'ok'; }
    close(); save(n);
  } }, field('제목', title), field('카테고리', sel), field('메모', memo), field('주소', url),
    h('div', { className: 'f' }, '썸네일', prev, h('p', {}, '이미지를 복사해 이 창에 붙여넣거나 파일을 고르세요.'), file),
    mode !== 'demo' && h('div', { className: 'acts' }, btn('대표 이미지 다시 찾기', () => { close(); save({ ...items.get(id), state: 'wait' }); load([id]); }, 'line'), isExt && btn('화면 찍기', () => { close(); shoot([id]); }, 'line')),
    h('div', { className: 'acts foot' }, btn('취소', close, 'line'), h('button', {}, '저장')));
  open('레퍼런스 편집', form);
}
async function shoot(ids) {
  if (shooting) return; shooting = true; draw();
  toast('작은 창이 열려 화면을 찍습니다. 끝나면 저절로 닫혀요.');
  let n = 0;
  try { await capture(ids.map(id => [id, items.get(id).url]), async (id, data) => { if (data && items.has(id)) { n++; await setThumb(id, data); await save({ ...items.get(id), state: 'ok' }); } }); } catch (e) { console.error(e); }
  shooting = false; draw(); toast(`${ids.length}개 중 ${n}개를 찍었습니다.`);
}

/* ---------- 즐겨찾기 ---------- */
async function folders() {
  const out = [];
  const walk = (n, path) => { const own = (n.children || []).filter(c => c.url && /^https?:/.test(c.url)), p = n.title ? [...path, n.title] : path; if (own.length) out.push({ id: n.id, name: n.title, path: p.join(' / '), links: own }); (n.children || []).forEach(c => c.children && walk(c, p)); };
  walk((await chrome.bookmarks.getTree())[0], []); return out;
}
const fromFolder = f => f.links.map(l => ({ url: l.url, title: l.title, folder: f.name, added: l.dateAdded }));
async function sync() { if (!isExt || !cfg.auto || !cfg.folders.length) return; const n = await add((await folders()).filter(f => cfg.folders.includes(f.id)).flatMap(fromFolder), { quiet: true }); if (n) toast(`즐겨찾기에서 새 레퍼런스 ${n}개를 가져왔습니다.`); }
async function importDlg() {
  if (!isExt) {
    const file = h('input', { id: 'bmFile', type: 'file', accept: '.html,.htm', async onchange() {
      const d = new DOMParser().parseFromString(await file.files[0].text(), 'text/html');
      const list = [...d.querySelectorAll('a[href]')].map(a => ({ url: a.getAttribute('href'), title: a.textContent.trim(), folder: a.closest('dl')?.parentElement?.querySelector(':scope>h3')?.textContent || '', added: +a.getAttribute('add_date') * 1000 || 0 })).filter(x => /^https?:/.test(x.url));
      close(); add(list);
    } });
    return open('즐겨찾기 가져오기',
      !phone && h('section', { className: 'way' }, h('h3', {}, 'PC 웨일 확장앱으로'), h('p', {}, '폴더만 고르면 되고, 새 즐겨찾기도 자동으로 담겨요.'),
        h('ol', {}, ...['아래 버튼으로 받은 파일의 압축을 풀고, 나온 폴더를 계속 둘 곳으로 옮기세요.', '주소창에 whale://extensions 를 입력하고, 맨 아래의 ‘개발자 모드’를 켜세요.', '‘압축해제 된 확장앱 설치’를 누르고 reference-drawer 폴더를 고르세요.', '확장앱에서 줍줍을 열고 같은 계정으로 로그인하세요.'].map(t => h('li', {}, t))),
        h('a', { className: 'dl', href: 'jupjup-whale.zip', download: '줍줍-웨일-확장앱.zip' }, '확장앱 내려받기')),
      h('section', { className: 'way' }, h('h3', {}, '즐겨찾기 파일로'), h('p', {}, '웨일 즐겨찾기 관리자에서 내보낸 HTML 파일을 골라주세요.'), file), h('div', { className: 'acts foot' }, btn('닫기', close, 'line')));
  }
  const fs = await folders();
  if (!fs.length) return open('즐겨찾기 가져오기', h('p', {}, '웨일에 저장된 즐겨찾기가 없습니다.'), h('div', { className: 'acts foot' }, btn('닫기', close, 'line')));
  const boxes = fs.map(f => h('input', { type: 'checkbox', value: f.id, checked: cfg.folders.includes(f.id) }));
  const auto = h('input', { type: 'checkbox', id: 'auto', checked: cfg.auto });
  open('즐겨찾기 가져오기', h('p', {}, '디자인 레퍼런스가 든 폴더만 골라주세요.'),
    h('div', { className: 'list' }, ...fs.map((f, n) => h('label', { className: 'ck' }, boxes[n], f.path, h('span', {}, f.links.length + '개')))),
    h('label', { className: 'ck' }, auto, '이 폴더에 새로 즐겨찾기하면 자동으로 담기'),
    h('div', { className: 'acts foot' }, btn('취소', close, 'line'), btn('가져오기', async () => {
      cfg.folders = boxes.filter(b => b.checked).map(b => b.value); cfg.auto = auto.checked; await saveCfg(); close();
      if (cfg.folders.length) add(fs.filter(f => cfg.folders.includes(f.id)).flatMap(fromFolder));
    })));
}

/* ---------- 계정, 관리 ---------- */
function password() {
  const pw = h('input', { id: 'newPw', type: 'password', autocomplete: 'new-password', minLength: 8, maxLength: 72, required: true });
  open('비밀번호 바꾸기', h('form', { async onsubmit(e) {
    e.preventDefault();
    const { error } = await sb.auth.updateUser({ password: pw.value });
    if (error) { console.error(error); return toast(error.code === 'same_password' ? '지금 쓰는 비밀번호와 같습니다.' : error.code === 'weak_password' ? '더 길거나 복잡한 비밀번호를 써주세요.' : '바꾸지 못했습니다. 로그아웃했다가 다시 로그인한 뒤 시도해 주세요.'); }
    close(); toast('비밀번호를 바꿨습니다.');
  } }, field('새 비밀번호 (8자 이상)', pw), h('div', { className: 'acts foot' }, btn('취소', close, 'line'), h('button', {}, '바꾸기'))));
}
const account = () => accountMenu({ $, h, icon, user, actions: [
  link === 'on' && user.app_metadata?.providers?.includes('email') !== false && ['key', '비밀번호 바꾸기', password],
  ['shield', '개인정보처리방침', site() + 'privacy.html'],
  link === 'on' && ['out', '로그아웃', async () => { await store.forget?.(); await sb.auth.signOut({ scope: 'local' }); location.reload(); }],
] });
// 초기화: 담은 것만 비우고 카테고리는 남깁니다. 되돌릴 수 없어 한 번 더 확인합니다.
function reset() {
  const all = [...items.values()], marks = all.filter(i => i.folder != null), some = marks.length > 0 && marks.length < all.length;
  const pick = (v, t, on) => h('label', { className: 'ck' }, h('input', { type: 'radio', name: 'what', value: v, checked: on }), t);
  const form = h('form', { async onsubmit(e) {
    e.preventDefault(); const go = form.querySelector('.red'); if (go.disabled) return;
    const list = some && new FormData(form).get('what') === 'marks' ? marks : all, ids = list.map(i => i.id);
    go.disabled = true; pending++; let done = 0;
    try {
      // 자동 담기를 먼저 꺼야 비운 즐겨찾기가 다시 들어오지 않습니다
      cfg.folders = []; cfg.removed = list === all ? [] : cfg.removed; await store.set({ cfg });
      for (; done < ids.length; done += 50) {
        const part = ids.slice(done, done + 50); go.textContent = `지우는 중 ${done} / ${ids.length}`;
        await store.remove(part.flatMap(id => ['i:' + id, 't:' + id])); part.forEach(id => { items.delete(id); thumbs.delete(id); cards.delete(id); });
      }
      cat = kind = 'all'; $('q').value = ''; toast(`${ids.length}개를 비웠습니다.`);
    } catch (e) { console.error(e); toast('비우다가 멈췄습니다. 인터넷 연결을 확인하고 다시 시도해 주세요.'); }
    pending--; close(); draw();
  } }, h('p', {}, '지우면 되돌릴 수 없어요. 남겨두고 싶으면 먼저 관리에서 백업 파일을 저장하세요. 카테고리와 웨일의 원래 즐겨찾기는 그대로이고, 즐겨찾기 자동 담기는 꺼집니다.'),
    some && h('div', { className: 'list' }, pick('marks', `즐겨찾기에서 가져온 ${marks.length}개만`, true), pick('all', `담은 것 전부 ${all.length}개`, false)),
    h('div', { className: 'acts foot' }, btn('취소', manage, 'line'), h('button', { className: 'red' }, some ? '지우기' : `${all.length}개 모두 지우기`)));
  open('줍줍 초기화', form);
}
// 백업을 지금 목록에 합칩니다. 이미 있는 링크와 카테고리 설정은 그대로 두고 없는 것만 더합니다.
async function merge(data, own) {
  const from = Array.isArray(data.cfg?.cats) ? data.cfg : {}, cats = (from.cats || []).filter(c => c?.id && typeof c.name === 'string'), to = {};
  const have = new Set([...items.values()].map(i => same(i.url))), list = [];
  for (const [k, v] of Object.entries(data)) {
    const url = k.startsWith('i:') && cleanUrl(v?.url || ''); if (!url || have.has(same(url))) continue;
    have.add(same(url)); const t = data['t:' + k.slice(2)];
    list.push([{ ...newItem(url), ...v, url, title: String(v.title || host(url)), memo: String(v.memo || ''), id: crypto.randomUUID() }, /^data:image\//.test(t) ? t : null]);
  }
  const total = Object.keys(data).filter(k => k.startsWith('i:')).length, kept = total - list.length;
  if (!list.length) return own || toast(total ? `${total}개 모두 이미 있어서 더할 것이 없습니다.` : '백업 파일이 비어 있습니다.');
  pending++;
  let n = 0, ok = false;
  try {
    if (!items.size && cats.length) cfg = { ...defaults(), ...from, folders: cfg.folders, auto: cfg.auto }; // 비어 있을 때는 카테고리 순서와 이름까지 가져오기
    else for (const c of cats) { const old = cfg.cats.find(x => x.id === c.id) || cfg.cats.find(x => x.name === c.name); if (old) to[c.id] = old.id; else if (list.some(([i]) => i.cat === c.id) || c.own) cfg.cats = [...cfg.cats.filter(x => x.id !== NONE), c, ...cfg.cats.filter(x => x.id === NONE)]; }
    if (own) { cfg.folders = [...new Set([...cfg.folders, ...(from.folders || [])])]; cfg.auto = from.auto ?? cfg.auto; } // 같은 컴퓨터의 즐겨찾기 폴더 설정은 이어서 씁니다
    cfg.rules = { ...from.rules, ...cfg.rules }; const back = new Set(list.map(([i]) => same(i.url))); cfg.removed = cfg.removed.filter(k => !back.has(k));
    await store.set({ cfg });
    for (; n < list.length; n += 20) {
      toast(`백업을 불러오는 중 ${n} / ${list.length}`);
      const o = {}; for (const [i, t] of list.slice(n, n + 20)) { o['i:' + i.id] = { ...i, cat: to[i.cat] || i.cat }; if (t) o['t:' + i.id] = t; }
      await store.set(o);
    }
    ok = true; toast(own ? `이 컴퓨터에 담아둔 ${list.length}개를 합쳤습니다. 이제 휴대폰에서도 보여요.` : `${list.length}개를 불러왔습니다.` + (kept ? ` 이미 있던 ${kept}개는 그대로 뒀어요.` : ''));
  } catch (e) { console.error(e); toast(own ? '합치다가 멈췄습니다. 다음에 열 때 이어서 합칠게요.' : '불러오다가 멈췄습니다. 같은 파일을 다시 고르면 남은 것부터 이어집니다.'); }
  pending--;
  try { read(await store.all()); } catch (e) { console.error(e); } cards.clear(); draw(); return ok;
}
function manage() {
  const row = c => { const color = h('input', { type: 'color', value: c.color, 'aria-label': '색' }), name = h('input', { value: c.name, 'aria-label': '카테고리 이름' }), r = h('div', { className: 'row' }, color, name, c.id === NONE ? null : btn('삭제', () => r.remove(), 'line')); r.get = () => ({ ...c, name: name.value.trim() || c.name, color: color.value }); return r; };
  const list = h('div', { className: 'list' }, ...cfg.cats.map(row));
  const file = h('input', { type: 'file', accept: '.json', hidden: true, async onchange() {
    try {
      const d = JSON.parse(await file.files[0].text()); if (d.app !== 'reference-drawer') throw 0;
      close(); await merge(d.data);
    } catch { toast('줍줍 백업 파일이 아닙니다.'); }
  } });
  open('관리', h('p', {}, '카테고리를 지우면 안에 있던 레퍼런스는 미분류로 옮겨집니다.'), list,
    btn('카테고리 추가', () => { const r = row({ id: crypto.randomUUID(), name: '새 카테고리', color: '#2b7fff', own: true }); list.prepend(r); r.querySelectorAll('input')[1].select(); }, 'line'),
    mode !== 'demo' && h('div', { className: 'acts' }, btn('백업 파일 저장', async () => { toast('백업 파일을 만드는 중입니다.'); const data = await store.all(), ks = Object.keys(data).filter(k => k.startsWith('t:')); for (let n = 0; n < ks.length; n += 6) await Promise.all(ks.slice(n, n + 6).map(async k => { data[k] = await toData(data[k]).catch(() => ''); })); const a = h('a', { href: URL.createObjectURL(new Blob([JSON.stringify({ app: 'reference-drawer', data })], { type: 'application/json' })), download: '줍줍-백업.json' }); a.click(); }, 'line'), btn('백업 불러오기', () => file.click(), 'line'), items.size > 0 && btn('초기화', reset, 'line'), file),
    phone && h('label', { className: 'ck' }, h('input', { type: 'checkbox', id: 'chrome', checked: inChrome, onchange: e => { inChrome = e.target.checked; try { localStorage.jupChrome = inChrome ? '1' : '0'; } catch {} cards.clear(); draw(); } }), '이 휴대폰에서 링크를 크롬 앱으로 열기'),
    h('div', { className: 'acts foot' }, btn('취소', close, 'line'), btn('저장', async () => {
      cfg.cats = nav.tidy([...list.children].map(r => r.get())); await saveCfg();
      const lost = [...items.values()].filter(i => !cfg.cats.some(c => c.id === i.cat)).map(i => ({ ...i, cat: NONE }));
      close(); lost.length ? save(...lost) : draw();
    })));
}

/* ---------- 시작 ---------- */
$('add').onsubmit = e => { e.preventDefault(); if (!addText($('link').value)) return toast('링크 주소를 붙여넣어 주세요.'); $('link').value = ''; };
// 화면 어디서든 붙여넣기와 끌어다 놓기
const ONLY = '파일은 담지 않아요. 이미지나 영상이 있는 페이지의 링크를 붙여넣어 주세요.';
const usable = () => !$('app').hidden && !dlg.open;
document.addEventListener('paste', e => {
  if (!usable()) return;
  const typing = e.target.closest?.('input,textarea,select'), text = e.clipboardData.getData('text/plain');
  if (!typing && addText(text)) e.preventDefault();
  else if (!text && e.clipboardData.files.length) toast(ONLY);
});
const over = on => document.body.classList.toggle('drop', on);
let inside = false; // 카드를 끌 때는 새로 담지 않습니다
document.addEventListener('dragstart', () => inside = true); document.addEventListener('dragend', () => inside = false);
document.addEventListener('dragover', e => { if (usable() && !inside) { e.preventDefault(); over(true); } });
document.addEventListener('dragleave', e => { if (!e.relatedTarget) over(false); });
document.addEventListener('drop', e => {
  over(false); e.preventDefault(); if (!usable() || inside) return;
  const d = e.dataTransfer; if (!addText(d.getData('text/uri-list') || d.getData('text/plain'))) toast(ONLY);
});
$('clip').hidden = !navigator.clipboard?.readText;
$('clip').onclick = async () => {
  let text; try { text = await navigator.clipboard.readText(); } catch (e) { console.error(e); return toast('클립보드를 읽지 못했습니다. 브라우저의 붙여넣기 허용을 눌러주세요.'); }
  if (!addText(text)) toast('클립보드에 링크가 없습니다.');
};

$('importBtn').onclick = importDlg; $('moreBtn').onclick = manage;
$('shoot').onclick = () => shoot([...items.values()].filter(i => i.state === 'none' && !thumbs.has(i.id)).map(i => i.id));
$('q').oninput = draw; $('sort').onchange = () => { try { localStorage.sort = $('sort').value; } catch {} draw(); };
try { if (localStorage.sort) $('sort').value = localStorage.sort; } catch {}

// 휴대폰 공유 메뉴로 넘어온 링크. 로그인이 필요하면 로그인한 뒤에 담습니다.
const sp = new URLSearchParams(location.search), shared = findUrls(['url', 'text', 'title'].map(k => sp.get(k) || '').join(' ').replace(/(https?:\/\/)/g, ' $1'));
if (location.search) history.replaceState(null, '', location.pathname);

async function start() {
  if (mode === 'cloud') account();
  $('login').hidden = true; notice('레퍼런스를 불러오는 중입니다.');
  try { read(await store.all()); } catch (e) { console.error(e); return notice(/refs|settings|schema cache/.test(e.message || '') ? '데이터베이스 준비가 아직 안 됐습니다. 설치 안내의 schema.sql을 Supabase에서 실행해 주세요.' : '레퍼런스를 불러오지 못했습니다. 인터넷 연결을 확인하고 새로고침해 주세요. 오래 쓰지 않았다면 Supabase에서 프로젝트가 일시정지됐는지도 확인해 주세요.'); }
  $('notice').hidden = true; $('add').inert = $('importBtn').disabled = $('moreBtn').disabled = false; $('app').hidden = false;
  if (mode === 'demo') { $('demo').hidden = false; if (!items.size && !cfg.removed.length) await add(SAMPLE.map(([url, title]) => ({ url, title })), { quiet: true }); for (const i of items.values()) { const s = SAMPLE.find(s => same(s[0]) === same(i.url)); if (s?.[2] && !i.memo) i.memo = s[2]; } }
  paint(); showState();
  // 팝업에서 담은 항목을 열려 있는 갤러리에 바로 반영
  if (mode === 'local') store.onChange(ch => { for (const k in ch) { const id = k.slice(2), v = ch[k].newValue; if (k.startsWith('i:') && v && !items.has(id)) items.set(id, v); else if (k.startsWith('t:') && v && !thumbs.has(id)) thumbs.set(id, v); } draw(); });
  if (mode === 'cloud') {
    // 다른 기기나 팝업에서 바뀐 내용은 화면으로 돌아올 때 다시 읽습니다
    let last = Date.now();
    const again = async () => {
      if (document.hidden || busy || pending || dlg.open || shooting || Date.now() - last < 2000) return;
      last = Date.now(); const all = await store.all().catch(() => null);
      if (all && !busy && !pending && !dlg.open) { read(all); draw(); }
    };
    document.addEventListener('visibilitychange', again); addEventListener('focus', again);
    if (isExt && link === 'on') { chrome.storage.local.set({ me: { id: user.id, email: user.email, user_metadata: user.user_metadata, app_metadata: user.app_metadata } }); await joinHere(); }
  }
  if (shared.length) await add(shared.map(url => ({ url })), { revive: true });
  const queued = new Set(queue), left = [...items.values()].filter(i => i.state === 'wait' && !queued.has(i.id) && !loading.has(i.id)).map(i => i.id);
  if (mode !== 'demo' && left.length) load(left);
  await sync();
  if (isExt) chrome.bookmarks.onCreated.addListener(() => setTimeout(sync, 500));
}
// 로그인 없이 이 컴퓨터에 담아둔 것을 로그인하면 자동으로 합칩니다. 원본은 지우지 않습니다.
async function joinHere() {
  const { here } = await chrome.storage.local.get('here'); if (!here) return offerUpload();
  const data = await local.all(), gone = new Set(cfg.removed);
  for (const k in data) if (k.startsWith('i:') && data[k].added < here && gone.has(same(data[k].url))) delete data[k]; // 전에 온라인에서 뺀 것은 되살리지 않습니다
  if (await merge(data, true)) await chrome.storage.local.remove('here'); else showState();
}
/* 확장앱 연결 상태 표시. 연결된 평소에는 보이지 않습니다. */
async function showState() {
  const b = $('state'), wait = link === 'off' && user ? await store.waiting() : 0; b.hidden = !isExt || mode === 'cloud' && (link === 'on' || !user); if (b.hidden) return;
  b.className = 'ver state' + (link === 'off' ? ' off' : ''); b.replaceChildren(h('span', {}, link === 'on' ? '로그인해서 연동하기' : user ? '연결되면 자동 연동' + (wait ? ` · ${wait}개` : '') : '이 컴퓨터에 저장 중'));
  b.setAttribute('aria-label', b.textContent);
}
function stateDlg() {
  const on = link === 'on', login = async () => { try { sessionStorage.jupLogin = '1'; } catch {} location.reload(); };
  open(on ? '집, 휴대폰과 연동하기' : '이 컴퓨터에 저장하고 있어요',
    h('p', {}, on ? '지금은 이 컴퓨터에만 저장돼요. 로그인하면 여기 담은 것과 온라인 목록이 자동으로 합쳐지고, 집과 휴대폰에서도 같은 목록이 보여요.'
      : user ? '지금은 줍줍 서버에 연결할 수 없어요. 담고, 고치고, 지운 내용은 이 컴퓨터에 모아뒀다가 연결되면 자동으로 합칠게요.'
      : '지금은 줍줍 서버에 연결할 수 없어요. 로그인 없이 그대로 쓰면 되고, 연결되는 인터넷에서 로그인하면 자동으로 합쳐져요.'),
    !on && h('p', {}, '이 인터넷에서 계속 연결이 안 되면 관리에서 백업 파일을 저장해 다른 컴퓨터에서 불러올 수 있어요. 확장앱을 삭제하면 아직 합치지 못한 것은 사라져요.'),
    h('div', { className: 'acts foot' }, btn('닫기', close, 'line'), on ? btn('로그인하기', login) : btn('다시 연결해 보기', async e => { e.target.disabled = true; if (await reach()) return location.reload(); e.target.disabled = false; toast('아직 연결할 수 없어요. 담은 건 이 컴퓨터에 잘 저장되고 있어요.'); })));
}
$('state').onclick = stateDlg;
watchLink((s, n) => { if (s === 'synced') setTimeout(() => toast(`이 컴퓨터에서 바뀐 ${n}개를 합쳤습니다.`), 300); else { toast('연결이 끊겨 이 컴퓨터에 저장할게요. 연결되면 자동으로 합쳐요.'); account(); } showState(); });
// 끊겼다가 다시 연결되면 새로 열어서 합칩니다. 쓰는 중에는 기다립니다.
let tried = 0;
async function reconnect() {
  if (!isExt || link === 'on' || document.hidden || Date.now() - tried < 15000) return; tried = Date.now();
  if (await reach() && !busy && !pending && !shooting && !dlg.open && !$('link').value && !document.activeElement?.closest?.('#cats input')) location.reload();
}
if (isExt) { addEventListener('focus', reconnect); addEventListener('online', reconnect); setInterval(reconnect, 60000); }
// 온라인 연결 전에 이 PC에 담아둔 것을 옮깁니다. 원본은 지우지 않습니다.
async function offerUpload() {
  const old = await local.all(), have = new Set([...items.values()].map(i => same(i.url)));
  const ids = Object.keys(old).filter(k => k.startsWith('i:') && !have.has(same(old[k].url)) && !cfg.removed.includes(same(old[k].url)));
  const b = $('upload'); b.hidden = !ids.length; b.textContent = `이 PC에 있던 ${ids.length}개를 온라인으로 올리기`;
  b.onclick = async () => {
    b.disabled = true; pending++;
    try {
      if (!items.size && old.cfg) await store.set({ cfg: old.cfg });
      for (let n = 0; n < ids.length; n += 20) {
        b.textContent = `올리는 중 ${n} / ${ids.length}`;
        const o = {}; for (const k of ids.slice(n, n + 20)) { o[k] = old[k]; const t = 't:' + k.slice(2); if (old[t]) o[t] = old[t]; }
        await store.set(o);
      }
      toast(`${ids.length}개를 올렸습니다. 이제 휴대폰에서도 보입니다.`);
    } catch (e) { console.error(e); toast('올리다가 멈췄습니다. 다시 누르면 남은 것부터 이어집니다.'); }
    pending--; b.disabled = false; read(await store.all()); draw(); offerUpload();
  };
}
const notice = t => { $('notice').textContent = t; $('notice').hidden = false; $('add').inert = $('importBtn').disabled = $('moreBtn').disabled = true; };
// 초대 링크(#invite-코드)로 들어오면 가입 화면에 코드를 채워둡니다
let joining = false;
const say = (t, tone = '') => { $('loginMsg').textContent = t; $('loginMsg').className = 'alert ' + tone; };
// 로그인 화면 옆의 예시 카드
const showcase = () => $('show').replaceChildren(...SAMPLE.slice(0, 1).concat([SAMPLE[3], SAMPLE[5], SAMPLE[7]]).map(([url, title]) => {
  const i = newItem(url, { title }), c = cfg.cats.find(c => c.id === classify(i, cfg)), shot = h('div', { className: 'shot' }, h('b', {}, host(url).split('.')[0]));
  shot.style.setProperty('--c', c.color);
  return h('article', {}, shot, h('div', { className: 'txt' }, h('h3', {}, title), h('span', { className: 'tag' }, c.name)));
}));
let gate = false; // SNS로 처음 들어와 초대 코드만 남은 상태
function askCode() {
  gate = true; say(''); $('loginT').textContent = '초대 코드를 입력해 주세요';
  document.querySelector('#loginForm .sub').textContent = '처음 한 번만 확인해요. 초대한 사람이 보낸 링크 끝의 코드를 넣어주세요.';
  for (const id of ['email', 'pw']) { $(id).required = false; $(id).closest('.f').hidden = true; }
  $('social').hidden = true; $('codeBox').hidden = false; $('code').required = true; $('loginBtn').textContent = '시작하기'; $('swap').textContent = '다른 계정으로 로그인하기'; showLogin();
}
$('later').onclick = async () => { try { sessionStorage.removeItem('jupLogin'); } catch {} await chrome.storage.local.set({ here: Date.now() }); location.reload(); };
const showLogin = () => { $('later').hidden = !isExt || gate; if (!$('show').childElementCount) showcase(); $('notice').hidden = true; $('login').hidden = false; $('add').inert = $('importBtn').disabled = $('moreBtn').disabled = true; };
// 로그인한 뒤에는 모두 여기를 지납니다. 초대가 확인된 사람만 화면을 엽니다.
const kept = { get code() { try { return localStorage.jupInvite || ''; } catch { return ''; } }, set code(v) { try { v ? localStorage.jupInvite = v : localStorage.removeItem('jupInvite'); } catch {} } };
async function enter() {
  let ok = false; try { ok = link === 'off' || localStorage.jupMember === user.id; } catch {}
  if (!ok) { ok = await member(kept.code); if (ok) try { localStorage.jupMember = user.id; } catch {} }
  if (!ok) { if (kept.code) $('code').value = kept.code; askCode(); if (kept.code) say(JOIN.code, 'danger'); kept.code = ''; return; }
  kept.code = ''; try { sessionStorage.removeItem('jupLogin'); } catch {} await start();
}
const social = async p => {
  // 카카오톡 안의 브라우저에서는 구글이 로그인을 막아서 기본 브라우저로 엽니다
  if (p === 'google' && /KAKAOTALK/i.test(UA)) { location.href = 'kakaotalk://web/openExternal?url=' + encodeURIComponent(site() + ($('code').value ? '#invite-' + $('code').value.trim() : '')); return; }
  if (p === 'google' && /Instagram|FBAN|FBAV|Barcelona|NAVER\(inapp| Line\//i.test(UA)) return say('지금 앱 안에서는 구글 로그인을 쓸 수 없어요. 앱 메뉴에서 ‘다른 브라우저로 열기’를 누른 뒤 다시 시도해 주세요.', 'danger');
  kept.code = $('code').value.trim(); say('로그인 화면을 여는 중입니다.');
  try {
    const url = await socialUrl(p); if (!isExt) { location.href = url; return; }
    // 확장앱은 새 탭에서 로그인하고, 끝나면 그 탭의 주소에서 결과를 받아 닫습니다
    say('새로 열린 탭에서 로그인해 주세요.'); const here = await chrome.tabs.getCurrent(), t = await chrome.tabs.create({ url });
    const back = await new Promise(done => {
      const seen = (id, c) => { if (id === t.id && c.url?.startsWith(site())) end(new URL(c.url)); }, gone = id => { if (id === t.id) end(null); };
      const end = v => { chrome.tabs.onUpdated.removeListener(seen); chrome.tabs.onRemoved.removeListener(gone); done(v); };
      chrome.tabs.onUpdated.addListener(seen); chrome.tabs.onRemoved.addListener(gone);
    });
    const code = back?.searchParams.get('code'); if (back) { await chrome.tabs.update(here.id, { active: true }); chrome.tabs.remove(t.id).catch(() => {}); }
    if (!code) return say('로그인을 마치지 않았어요. 다시 눌러주세요.');
    user = await finish(code); await enter();
  } catch (e) { console.error(e); say('로그인하지 못했습니다. 잠시 뒤 다시 시도해 주세요.', 'danger'); }
};
document.querySelectorAll('#social [data-p]').forEach(b => b.onclick = () => social(b.dataset.p));
function swap(on, code = '') {
  joining = on; say('');
  $('loginT').textContent = on ? '줍줍 시작하기' : '로그인하고 줍줍 열기';
  $('loginBtn').textContent = on ? '가입하기' : '로그인'; $('swap').textContent = on ? '이미 계정이 있어요. 로그인하기' : '초대받으셨나요? 가입하기';
  $('codeBox').hidden = !on; $('code').required = on; if (code) $('code').value = code;
  $('pw').autocomplete = on ? 'new-password' : 'current-password'; $('pw').placeholder = on ? '8자 이상' : ''; on ? $('pw').minLength = 8 : $('pw').removeAttribute('minlength');
}
$('swap').onclick = async () => { if (!gate) return swap(!joining); await sb.auth.signOut({ scope: 'local' }); location.reload(); };
const JOIN = { code: '초대 코드를 확인해 주세요. 맞는데도 안 되면 초대한 사람에게 새 링크를 받아주세요.', exists: '이미 가입한 이메일입니다. 로그인해 주세요.', password: '비밀번호는 8자 이상, 너무 길지 않게 정해 주세요.', email: '이메일 주소를 확인해 주세요.' };
$('loginForm').onsubmit = async e => {
  e.preventDefault(); $('loginBtn').disabled = true;
  if (gate) {
    say('확인하는 중입니다.');
    try { if (await member($('code').value.trim())) { gate = false; await enter(); } else say(JOIN.code, 'danger'); } catch (e) { console.error(e); say('확인하지 못했습니다. 인터넷 연결을 확인해 주세요.', 'danger'); }
    $('loginBtn').disabled = false; return;
  }
  say(joining ? '계정을 만드는 중입니다.' : '로그인하는 중입니다.');
  try { user = joining ? await join($('email').value.trim(), $('pw').value, $('code').value.trim()) : await signIn($('email').value.trim(), $('pw').value); $('pw').value = ''; await enter(); }
  catch (e) { console.error(e); say(joining && !e.status ? JOIN[e.why] || '가입하지 못했습니다. 잠시 뒤 다시 시도해 주세요.' : e.code === 'invalid_credentials' || e.status === 400 ? '이메일이나 비밀번호가 맞지 않습니다.' : '로그인하지 못했습니다. 인터넷 연결을 확인해 주세요.', 'danger'); }
  $('loginBtn').disabled = false;
};

const invite = /^#invite-([\w-]+)$/.exec(location.hash)?.[1];
if (invite) history.replaceState(null, '', location.pathname);
const back = sp, failed = back.get('error') || /[#&]error=([^&]+)/.exec(location.hash)?.[1], fromExt = !isExt && back.get('from') === 'ext';
if (back.has('code') || failed) history.replaceState(null, '', location.pathname);
let user = await boot(), lost = false;
version().then(v => { if (!v) return; $('ver').textContent = 'v ' + v; $('ver').setAttribute('aria-label', '버전 ' + v); $('ver').hidden = false; });
async function showUpdate() {
  const u = await update(), box = $('update'); let skip = ''; try { skip = localStorage.jupSkip; } catch {}
  box.hidden = !u || !u.ready && skip === u.version; if (box.hidden) return;
  if (u.ready) return box.replaceChildren(h('p', {}, h('b', {}, '새 버전을 적용할 준비가 됐어요.'), ' 누르면 줍줍이 닫혀요. 확장앱 아이콘에서 다시 열어주세요. whale://extensions의 ‘개발자 모드’는 켜져 있어야 해요.'), h('div', { className: 'acts' }, btn('적용하기', () => chrome.runtime.reload())));
  box.replaceChildren(h('p', {}, h('b', {}, `확장앱 새 버전 ${u.version}이 나왔어요.`), u.note && ` ${u.note}.`, h('br'), '받은 파일의 압축을 풀고, 안의 파일을 전부 기존 reference-drawer 폴더에 덮어쓴 다음 이 화면으로 돌아오세요.'),
    h('div', { className: 'acts' }, btn('나중에', () => { try { localStorage.jupSkip = u.version; } catch {} box.hidden = true; }, 'line'), h('a', { className: 'dl', href: u.url }, '새 버전 받기')));
}
if (isExt) { showUpdate(); addEventListener('focus', showUpdate); }
if (mode === 'cloud' && !fromExt && back.has('code') && !user) try { user = await finish(back.get('code')); } catch (e) { console.error(e); lost = true; }
if (mode === 'setup') notice(setupError ? 'config.json에 비밀 키(secret 또는 service_role)가 들어 있습니다. 바로 폐기하고 공개용 키로 바꿔주세요.' : '아직 준비 중입니다. 저장소를 연결하면 여기서 로그인할 수 있어요.');
else if (fromExt) notice('확장앱으로 돌아가면 이어서 진행됩니다. 이 탭은 닫아도 됩니다.');
else if (mode === 'cloud' && !user) {
  if (invite || (failed || lost) && kept.code) swap(true, invite || kept.code); showLogin();
  if (failed || lost) say(failed === 'access_denied' ? '로그인을 취소했어요.' : '로그인하지 못했습니다. 다시 시도해 주세요.', failed === 'access_denied' ? '' : 'danger');
  const on = await socials(); document.querySelectorAll('#social [data-p]').forEach(b => b.hidden = !on.includes(b.dataset.p)); $('social').hidden = !on.length || gate || !!user;
} else if (mode === 'cloud') await enter().catch(e => { console.error(e); notice('줍줍에 연결하지 못했습니다. 인터넷 연결을 확인하고 새로고침해 주세요.'); });
else await start();
