import { isExt, store, local, mode, boot, signIn, join, sb, setupError, defaults, NONE, host, kindOf, classify, learn, cleanUrl, same, findUrls, newItem, shrink, readPage, capture } from './lib.js';
import { toData } from './cloud.js';
import { isMedia, prepare } from './media.js';

const $ = id => document.getElementById(id);
// 화면에 들어가는 외부 값은 모두 textContent/속성으로만 넣습니다
const h = (tag, props = {}, ...kids) => {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) k in e && k !== 'style' ? e[k] = v : e.setAttribute(k, v);
  e.append(...kids.filter(k => k != null && k !== false));
  return e;
};
let cfg = defaults(), items = new Map(), thumbs = new Map(), cat = 'all', kind = 'all', busy = 0, total = 0, shooting = false;

/* ---------- 불러오기 / 저장 ---------- */
const SAMPLE = [
  ['https://mobbin.com', 'Mobbin, 앱 화면 패턴 모음', '온보딩 플로우 볼 때'], ['https://www.awwwards.com', 'Awwwards, 웹 디자인 어워드'], ['https://www.behance.net', 'Behance'],
  ['https://fontsinuse.com', 'Fonts In Use', '서체가 실제로 쓰인 사례'], ['https://noonnu.cc', '눈누, 상업용 무료 한글 폰트'], ['https://coolors.co', 'Coolors, 배색 만들기'],
  ['https://www.underconsideration.com/brandnew/', 'Brand New, 리브랜딩 전후 비교', '로고 바뀐 이유까지 정리돼 있음'], ['https://lottiefiles.com', 'LottieFiles'], ['https://component.gallery', 'The Component Gallery'],
  ['https://phosphoricons.com', 'Phosphor Icons'], ['https://land-book.com', 'Land-book, 랜딩 페이지 갤러리'], ['https://toss.tech', '토스 기술 블로그'], ['https://www.typo-graphicposters.com', 'typo/graphic posters'], ['https://www.framer.com', 'Framer'],
];
function read(all) {
  if (all.cfg) cfg = { ...defaults(), ...all.cfg };
  items = new Map(); thumbs = new Map();
  for (const k in all) if (k.startsWith('i:')) items.set(k.slice(2), all[k]); else if (k.startsWith('t:')) thumbs.set(k.slice(2), all[k]);
}
const fail = e => { console.error(e); toast(mode === 'cloud' ? '저장하지 못했습니다. 인터넷 연결을 확인하고 다시 시도해 주세요.' : '저장하지 못했습니다. 저장 공간을 확인해 주세요.'); };
// 저장이 끝나기 전에 새로고침한 내용으로 덮지 않도록 셉니다
let pending = 0;
const put = o => { pending++; return store.set(o).catch(fail).finally(() => pending--); };
const saveCfg = () => put({ cfg });
const save = (...list) => { for (const i of list) items.set(i.id, i); draw(); return put(Object.fromEntries(list.map(i => ['i:' + i.id, i]))); };
const setThumb = (id, data) => { thumbs.set(id, data); return put({ ['t:' + id]: data }); };

/* ---------- 그리기 ---------- */
const catOf = i => cfg.cats.find(c => c.id === i.cat) || cfg.cats.find(c => c.id === NONE);
const on = c => { const n = parseInt(c.slice(1), 16); return (n >> 16) * .299 + (n >> 8 & 255) * .587 + (n & 255) * .114 > 140 ? '#141412' : '#fff'; };
const cards = new Map(), KIND = { link: '링크', image: '이미지', video: '영상' };
// 파일로 담은 것은 링크 대신 크게 보기를 엽니다
const isFile = i => !!i.up;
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
  const t = thumbs.get(i.id), own = isFile(i), link = own ? { type: 'button', onclick: () => view(i.id) } : linkTo(i.url), tag = own ? 'button' : 'a';
  const shot = h(tag, { ...link, className: 'shot' + (i.state === 'wait' ? ' wait' : i.state === 'up' ? ' wait up' : ''), tabIndex: -1, 'aria-hidden': 'true' }, kindOf(i) === 'video' && h('i'), t ? h('img', { src: t, alt: '', loading: 'lazy' }) : h('b', {}, own ? KIND[i.kind] : host(i.url).split('.').slice(0, -1).join('.') || host(i.url)));
  shot.style.setProperty('--c', c.color); shot.style.setProperty('--on', on(c.color));
  const sel = h('select', { 'aria-label': `${i.title} 카테고리` }, ...cfg.cats.map(x => h('option', { value: x.id }, x.name)));
  sel.value = c.id;
  sel.disabled = i.state === 'up';
  sel.onchange = () => move(i, sel.value);
  const el = h('article', {}, shot, h('h3', {}, h(tag, link, i.title)), i.memo && h('p', { className: 'memo' }, i.memo),
    h('div', { className: 'meta' }, sel, h('button', { disabled: i.state === 'up', onclick: () => edit(i.id), 'aria-label': `${i.title} 편집` }, '편집')));
  cards.set(i.id, { sig, el });
  return el;
}
let queued = false;
const draw = () => { if (!queued) { queued = true; setTimeout(() => { queued = false; paint(); }, 30); } };
function paint() {
  const all = [...items.values()], count = {}, kinds = { all: 0, link: 0, image: 0, video: 0 };
  for (const i of all) { const c = catOf(i).id; count[c] = (count[c] || 0) + 1; }
  if (cat !== 'all' && !cfg.cats.some(c => c.id === cat)) cat = 'all';
  const tab = (id, name, n, color) => { const b = h('button', { 'aria-current': String(cat === id), onclick: () => { cat = id; paint(); } }, color && h('i'), name, h('span', {}, String(n))); if (color) b.style.setProperty('--c', color); b.dataset.id = id; return b; };
  const focus = document.activeElement?.dataset?.id, x = $('cats').scrollLeft;
  $('cats').replaceChildren(tab('all', '전체', all.length), ...cfg.cats.filter(c => count[c.id] || c.id === cat || c.own).map(c => tab(c.id, c.name, count[c.id] || 0, c.color)));
  $('cats').scrollLeft = x;
  if (focus) [...$('cats').children].find(b => b.dataset.id === focus)?.focus();

  const q = $('q').value.trim().toLowerCase(), by = $('sort').value;
  const here = all.filter(i => cat === 'all' || catOf(i).id === cat);
  for (const i of here) { kinds.all++; kinds[kindOf(i)]++; }
  $('kinds').hidden = kind === 'all' && [kinds.link, kinds.image, kinds.video].filter(Boolean).length < 2;
  const kf = document.activeElement?.dataset?.kind;
  $('kinds').replaceChildren(...['all', 'link', 'image', 'video'].map(k => { const b = h('button', { 'aria-pressed': String(kind === k), onclick: () => { kind = k; paint(); } }, KIND[k] || '모두', h('span', {}, String(kinds[k]))); b.dataset.kind = k; return b; }));
  if (kf) [...$('kinds').children].find(b => b.dataset.kind === kf)?.focus();
  const list = here.filter(i => (kind === 'all' || kindOf(i) === kind) && (!q || [i.title, i.memo, i.url, i.desc, catOf(i).name].join(' ').toLowerCase().includes(q)));
  list.sort({ new: (a, b) => b.added - a.added, old: (a, b) => a.added - b.added, name: (a, b) => a.title.localeCompare(b.title, 'ko'), site: (a, b) => host(a.url).localeCompare(host(b.url)) }[by]);
  $('now').textContent = `${cat === 'all' ? '전체' : cfg.cats.find(c => c.id === cat).name} ${list.length}`;
  const els = list.map(card), g = $('grid');
  if (els.length !== g.children.length || els.some((e, n) => g.children[n] !== e)) g.replaceChildren(...els);

  const none = all.filter(i => i.state === 'none' && !isFile(i) && !thumbs.has(i.id)).length;
  $('shoot').hidden = !isExt || !none || busy > 0 || shooting;
  $('shoot').textContent = `썸네일 없는 ${none}개, 화면을 찍어 채우기`;
  $('progress').hidden = !busy;
  $('progress').textContent = `썸네일 불러오는 중 ${total - busy} / ${total}`;
  const e = $('empty'); e.hidden = list.length > 0;
  if (!list.length) all.length
    ? e.replaceChildren(h('h3', {}, '찾는 레퍼런스가 없어요'), h('p', {}, q ? '다른 단어로 검색하거나 전체에서 찾아보세요.' : '여기는 비어 있습니다.'), h('button', { onclick() { $('q').value = ''; cat = kind = 'all'; paint(); } }, '전체 보기'))
    : e.replaceChildren(h('h3', {}, '웨일에 쌓아둔 즐겨찾기부터 꺼내볼까요?'), h('p', {}, '폴더를 고르면 카테고리를 나누고 썸네일을 불러옵니다. 원래 즐겨찾기는 바뀌지 않아요.'), h('button', { onclick: importDlg }, '즐겨찾기 가져오기'));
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
// 이미지와 영상 파일. 원본을 먼저 올리고, 끝나야 서랍에 기록합니다.
async function addFiles(list) {
  const fs = [...list].filter(isMedia); if (!fs.length) return toast('이미지나 영상 파일만 담을 수 있습니다.');
  if (mode === 'cloud' && !user) return;
  const to = cat !== 'all' ? cat : null, errs = []; let done = 0, last; kind = 'all'; $('q').value = '';
  const today = new Date().toLocaleDateString('ko-KR', { month: 'long', day: 'numeric' });
  const cardsFor = fs.map((f, n) => {
    const plain = !f.name || /^(image|blob|clipboard|video)?(\.\w+)?$/i.test(f.name), k = f.type.split('/')[0];
    const i = newItem('', { up: true, kind: k, title: plain ? `${today} ${KIND[k]}` : f.name.replace(/\.\w+$/, ''), added: Date.now() - n, state: 'up' });
    i.cat = to || classify(i, cfg); i.auto = false; items.set(i.id, i); return i;
  });
  draw(); pending++; uploading++;
  for (const [n, f] of fs.entries()) {
    const { id } = cardsFor[n]; let path;
    try {
      const m = await prepare(f); if (m.thumb) { thumbs.set(id, m.thumb); draw(); }
      if (mode === 'cloud') path = await store.upload(id, m.blob);
      if (!items.has(id)) { if (path) await store.drop([path]).catch(console.error); continue; } // 올리는 동안 지움
      const i = { ...items.get(id), state: m.thumb ? 'ok' : 'none', ...(path && { file: path }) };
      await store.set({ ['i:' + id]: i }); items.set(id, i); if (m.thumb) await setThumb(id, m.thumb);
      done++; last = i;
    } catch (e) { console.error(e); items.delete(id); thumbs.delete(id); if (path) store.drop([path]).catch(console.error); errs.push(e.say || '올리지 못했습니다. 인터넷 연결이나 남은 저장 공간을 확인해 주세요.'); }
    draw();
  }
  pending--; uploading--;
  if (errs.length) toast((done ? `${done}개를 담았고, ${errs.length}개는 담지 못했습니다. ` : '') + errs[0]);
  else if (done) toast(done > 1 ? `${done}개를 담았습니다.` : `${KIND[last.kind]}을 ‘${catOf(last).name}’에 담았습니다.`.replace('이미지을', '이미지를'));
}
let uploading = 0;
addEventListener('beforeunload', e => { if (uploading) e.preventDefault(); });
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
  const i = items.get(id), own = isFile(i), k = same(i.url), t = thumbs.has(id) ? await toData(thumbs.get(id)).catch(() => null) : null;
  items.delete(id); thumbs.delete(id); if (!own) cfg.removed.push(k); draw();
  if (i.state === 'up') return;
  pending++; try { await store.remove(['i:' + id, 't:' + id]); } catch (e) { items.set(id, i); if (t) thumbs.set(id, t); if (!own) cfg.removed.pop(); draw(); return fail(e); } finally { pending--; }
  saveCfg();
  // 원본은 되돌리기가 끝난 뒤에 지웁니다
  const later = i.file && setTimeout(() => store.drop([i.file]).catch(console.error), 9000);
  toast('줍줍에서 뺐습니다.', '되돌리기', async () => { clearTimeout(later); cfg.removed = cfg.removed.filter(x => x !== k); saveCfg(); await save(i); if (t) await setThumb(id, t); draw(); });
}

/* ---------- 창 ---------- */
const dlg = $('dlg');
const open = (title, ...kids) => { dlg.className = ''; dlg.replaceChildren(h('h2', { id: 'dlgT' }, title), ...kids); if (!dlg.open) dlg.showModal(); };
const close = () => dlg.close();
dlg.addEventListener('close', () => dlg.querySelector('video')?.pause());
const btn = (t, fn, cls = '') => h('button', { type: 'button', className: cls, onclick: fn }, t);
const field = (t, el) => h('label', { className: 'f' }, t, el);

async function view(id) {
  const i = items.get(id), t = thumbs.get(id); if (!i || i.state === 'up') return;
  const pic = src => h('img', { src, alt: i.title }), stage = h('div', {}, t ? pic(t) : h('p', {}, '불러오는 중입니다.')), go = h('a', { target: '_blank', rel: 'noopener noreferrer', hidden: true }, '원본 열기');
  const from = i.url && h('p', {}, '출처: ', h('a', linkTo(i.url), host(i.url)));
  open(i.title, stage, i.memo && h('p', {}, i.memo), from, h('div', { className: 'acts' }, go, btn('편집', () => { close(); edit(id); }, 'line push'), btn('닫기', close)));
  dlg.classList.add('wide');
  if (!i.file || !store.media) return;
  try {
    const src = await store.media(i.file); if (!stage.isConnected) return;
    stage.replaceChildren(i.kind === 'video' ? h('video', { src, controls: true, playsInline: true, loop: true, ...(t && { poster: t }) }) : pic(src)); go.href = src; go.hidden = false;
  } catch (e) { console.error(e); if (stage.isConnected) stage.append(h('p', {}, '원본을 불러오지 못했습니다. 인터넷 연결을 확인해 주세요.')); }
}
function edit(id) {
  const i = items.get(id); let pic = null;
  const title = h('input', { id: 'eTitle', value: i.title }), url = h('input', { id: 'eUrl', value: i.url }), memo = h('textarea', { id: 'eMemo', rows: 3, value: i.memo, placeholder: '어디에 참고할지, 뭐가 좋았는지' });
  const sel = h('select', { id: 'eCat' }, ...cfg.cats.map(c => h('option', { value: c.id }, c.name))); sel.value = catOf(i).id;
  const prev = h('img', { id: 'prev', alt: '현재 썸네일' }); prev.hidden = !thumbs.get(id); if (!prev.hidden) prev.src = thumbs.get(id);
  const use = async f => { if (!f?.type.startsWith('image/')) return; try { pic = (await shrink(f)).data; prev.src = pic; prev.hidden = false; } catch { toast('이 이미지는 열 수 없습니다.'); } };
  const file = h('input', { id: 'eFile', type: 'file', accept: 'image/*', onchange: () => use(file.files[0]) });
  const form = h('form', { onpaste: e => use([...e.clipboardData.files][0]), async onsubmit(e) {
    e.preventDefault();
    const own = isFile(i), u = own && !url.value.trim() ? '' : cleanUrl(url.value); if (u === null) { toast('주소를 확인해 주세요.'); return url.focus(); }
    const cur = items.get(id), n = { ...cur, title: title.value.trim() || host(u) || KIND[i.kind], url: u, memo: memo.value.trim(), cat: sel.value };
    if (sel.value !== cur.cat) { n.auto = false; learn(cfg, u, sel.value); saveCfg(); }
    if (pic) { await setThumb(id, pic); n.state = 'ok'; }
    close(); save(n);
  } }, field('제목', title), field('카테고리', sel), field('메모', memo), field(isFile(i) ? '출처 주소 (선택)' : '주소', url),
    h('div', { className: 'f' }, '썸네일', prev, h('p', {}, '이미지를 복사해 이 창에 붙여넣거나 파일을 고르세요.'), file),
    mode !== 'demo' && !isFile(i) && h('div', { className: 'acts' }, btn('대표 이미지 다시 찾기', () => { close(); save({ ...items.get(id), state: 'wait' }); load([id]); }, 'line'), isExt && btn('화면 찍기', () => { close(); shoot([id]); }, 'line')),
    h('div', { className: 'acts' }, btn('줍줍에서 빼기', () => { close(); remove(id); }, 'red push'), btn('취소', close, 'line'), h('button', {}, '저장')));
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
    return open('즐겨찾기 가져오기', h('p', {}, '웨일 즐겨찾기 관리자에서 내보낸 HTML 파일을 골라주세요. PC 확장앱에서는 파일 없이 폴더만 고르면 됩니다.'), file, h('div', { className: 'acts' }, btn('닫기', close, 'line')));
  }
  const fs = await folders();
  if (!fs.length) return open('즐겨찾기 가져오기', h('p', {}, '웨일에 저장된 즐겨찾기가 없습니다.'), btn('닫기', close));
  const boxes = fs.map(f => h('input', { type: 'checkbox', value: f.id, checked: cfg.folders.includes(f.id) }));
  const auto = h('input', { type: 'checkbox', id: 'auto', checked: cfg.auto });
  open('즐겨찾기 가져오기', h('p', {}, '디자인 레퍼런스가 든 폴더만 골라주세요.'),
    h('div', { className: 'list' }, ...fs.map((f, n) => h('label', { className: 'ck' }, boxes[n], f.path, h('span', {}, f.links.length + '개')))),
    h('label', { className: 'ck' }, auto, '이 폴더에 새로 즐겨찾기하면 자동으로 담기'),
    h('div', { className: 'acts' }, btn('취소', close, 'line'), btn('가져오기', async () => {
      cfg.folders = boxes.filter(b => b.checked).map(b => b.value); cfg.auto = auto.checked; await saveCfg(); close();
      if (cfg.folders.length) add(fs.filter(f => cfg.folders.includes(f.id)).flatMap(fromFolder));
    })));
}

/* ---------- 관리: 카테고리, 백업, 계정 ---------- */
function password() {
  const pw = h('input', { id: 'newPw', type: 'password', autocomplete: 'new-password', minLength: 8, maxLength: 72, required: true });
  open('비밀번호 바꾸기', h('form', { async onsubmit(e) {
    e.preventDefault();
    const { error } = await sb.auth.updateUser({ password: pw.value });
    if (error) { console.error(error); return toast(error.code === 'same_password' ? '지금 쓰는 비밀번호와 같습니다.' : error.code === 'weak_password' ? '더 길거나 복잡한 비밀번호를 써주세요.' : '바꾸지 못했습니다. 로그아웃했다가 다시 로그인한 뒤 시도해 주세요.'); }
    close(); toast('비밀번호를 바꿨습니다.');
  } }, field('새 비밀번호 (8자 이상)', pw), h('div', { className: 'acts' }, btn('취소', close, 'line'), h('button', {}, '바꾸기'))));
}
const account = () => mode === 'cloud' && h('div', { className: 'acts' }, btn('비밀번호 바꾸기', password, 'line'), btn('로그아웃', async () => { await sb.auth.signOut({ scope: 'local' }); location.reload(); }, 'line'));
function manage() {
  const row = c => { const color = h('input', { type: 'color', value: c.color, 'aria-label': '색' }), name = h('input', { value: c.name, 'aria-label': '카테고리 이름' }), r = h('div', { className: 'row' }, color, name, c.id === NONE ? null : btn('삭제', () => r.remove(), 'line')); r.get = () => ({ ...c, name: name.value.trim() || c.name, color: color.value }); return r; };
  const list = h('div', { className: 'list' }, ...cfg.cats.map(row));
  const file = h('input', { type: 'file', accept: '.json', hidden: true, async onchange() {
    try {
      const d = JSON.parse(await file.files[0].text()); if (d.app !== 'reference-drawer') throw 0;
      const ok = {};
      for (const [k, v] of Object.entries(d.data)) if (k === 'cfg' && Array.isArray(v.cats)) ok[k] = v; else if (k.startsWith('i:') && (cleanUrl(v.url || '') || (v.up && !v.url))) ok[k] = v; else if (k.startsWith('t:') && String(v).startsWith('data:image/')) ok[k] = v;
      await store.set(ok); read(await store.all()); cards.clear(); close(); draw(); toast('백업을 불러왔습니다.');
    } catch { toast('줍줍 백업 파일이 아닙니다.'); }
  } });
  open('관리', h('p', {}, '카테고리를 지우면 안에 있던 레퍼런스는 미분류로 옮겨집니다. 백업 파일에는 이미지와 영상의 원본 대신 썸네일만 들어갑니다.'), list,
    btn('카테고리 추가', () => { const r = row({ id: crypto.randomUUID(), name: '새 카테고리', color: '#2f6bff', own: true }); list.prepend(r); r.querySelectorAll('input')[1].select(); }, 'line'),
    mode !== 'demo' && h('div', { className: 'acts' }, btn('백업 파일 저장', async () => { toast('백업 파일을 만드는 중입니다.'); const data = await store.all(), ks = Object.keys(data).filter(k => k.startsWith('t:')); for (let n = 0; n < ks.length; n += 6) await Promise.all(ks.slice(n, n + 6).map(async k => { data[k] = await toData(data[k]).catch(() => ''); })); const a = h('a', { href: URL.createObjectURL(new Blob([JSON.stringify({ app: 'reference-drawer', data })], { type: 'application/json' })), download: '줍줍-백업.json' }); a.click(); }, 'line'), btn('백업 불러오기', () => file.click(), 'line'), file),
    phone && h('label', { className: 'ck' }, h('input', { type: 'checkbox', id: 'chrome', checked: inChrome, onchange: e => { inChrome = e.target.checked; try { localStorage.jupChrome = inChrome ? '1' : '0'; } catch {} cards.clear(); draw(); } }), '이 휴대폰에서 링크를 크롬 앱으로 열기'),
    account(),
    h('div', { className: 'acts' }, btn('취소', close, 'line'), btn('저장', async () => {
      cfg.cats = [...list.children].map(r => r.get()); await saveCfg();
      const lost = [...items.values()].filter(i => !cfg.cats.some(c => c.id === i.cat)).map(i => ({ ...i, cat: NONE }));
      close(); lost.length ? save(...lost) : draw();
    })));
}

/* ---------- 시작 ---------- */
$('add').onsubmit = e => { e.preventDefault(); if (!addText($('link').value)) return toast('링크 주소나 이미지를 붙여넣어 주세요.'); $('link').value = ''; };
$('pick').onclick = () => $('files').click();
$('files').onchange = () => { addFiles($('files').files); $('files').value = ''; };
// 화면 어디서든 붙여넣기와 끌어다 놓기
const usable = () => !$('app').hidden && !dlg.open;
document.addEventListener('paste', e => {
  if (!usable()) return;
  const fs = [...e.clipboardData.files].filter(isMedia), typing = e.target.closest?.('input,textarea,select');
  if (fs.length) { e.preventDefault(); addFiles(fs); }
  else if (!typing && addText(e.clipboardData.getData('text/plain'))) e.preventDefault();
});
const over = on => document.body.classList.toggle('drop', on);
let inside = false; // 카드를 끌 때는 새로 담지 않습니다
document.addEventListener('dragstart', () => inside = true); document.addEventListener('dragend', () => inside = false);
document.addEventListener('dragover', e => { if (usable() && !inside) { e.preventDefault(); over(true); } });
document.addEventListener('dragleave', e => { if (!e.relatedTarget) over(false); });
document.addEventListener('drop', e => {
  over(false); e.preventDefault(); if (!usable() || inside) return;
  const d = e.dataTransfer; if (d.files.length) addFiles(d.files); else if (!addText(d.getData('text/uri-list') || d.getData('text/plain'))) toast('링크, 이미지, 영상만 담을 수 있습니다.');
});
$('clip').hidden = !navigator.clipboard?.read;
$('clip').onclick = async () => {
  let got; try { got = await navigator.clipboard.read(); } catch (e) { console.error(e); return toast('클립보드를 읽지 못했습니다. 브라우저의 붙여넣기 허용을 눌러주세요.'); }
  const fs = []; let text = '';
  for (const c of got) { const t = c.types.find(t => t.startsWith('image/')); if (t) fs.push(new File([await c.getType(t)], '', { type: t })); else if (c.types.includes('text/plain')) text += ' ' + await (await c.getType('text/plain')).text(); }
  if (fs.length) addFiles(fs); else if (!addText(text)) toast('클립보드에 링크나 이미지가 없습니다.');
};
$('importBtn').onclick = importDlg; $('moreBtn').onclick = manage;
$('shoot').onclick = () => shoot([...items.values()].filter(i => i.state === 'none' && !thumbs.has(i.id)).map(i => i.id));
$('q').oninput = draw; $('sort').onchange = () => { try { localStorage.sort = $('sort').value; } catch {} draw(); };
try { if (localStorage.sort) $('sort').value = localStorage.sort; } catch {}

// 휴대폰 공유 메뉴로 넘어온 링크. 로그인이 필요하면 로그인한 뒤에 담습니다.
const sp = new URLSearchParams(location.search), shared = findUrls(['url', 'text', 'title'].map(k => sp.get(k) || '').join(' ').replace(/(https?:\/\/)/g, ' $1'));
if (location.search) history.replaceState(null, '', location.pathname);

async function start() {
  $('login').hidden = true; notice('레퍼런스를 불러오는 중입니다.');
  try { read(await store.all()); } catch (e) { console.error(e); return notice(/refs|settings|schema cache/.test(e.message || '') ? '데이터베이스 준비가 아직 안 됐습니다. 설치 안내의 schema.sql을 Supabase에서 실행해 주세요.' : '레퍼런스를 불러오지 못했습니다. 인터넷 연결을 확인하고 새로고침해 주세요. 오래 쓰지 않았다면 Supabase에서 프로젝트가 일시정지됐는지도 확인해 주세요.'); }
  $('notice').hidden = true; $('ways').inert = $('add').inert = $('importBtn').disabled = $('moreBtn').disabled = false; $('app').hidden = false;
  if (mode === 'demo') { $('demo').hidden = false; if (!items.size && !cfg.removed.length) await add(SAMPLE.map(([url, title]) => ({ url, title })), { quiet: true }); for (const i of items.values()) { const s = SAMPLE.find(s => same(s[0]) === same(i.url)); if (s?.[2] && !i.memo) i.memo = s[2]; } }
  paint();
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
    if (isExt) offerUpload();
    store.sweep(new Set([...items.values()].map(i => i.file).filter(Boolean))).catch(console.error);
  }
  if (shared.length) await add(shared.map(url => ({ url })), { revive: true });
  const queued = new Set(queue), left = [...items.values()].filter(i => i.state === 'wait' && !queued.has(i.id) && !loading.has(i.id)).map(i => i.id);
  if (mode !== 'demo' && left.length) load(left);
  await sync();
  if (isExt) chrome.bookmarks.onCreated.addListener(() => setTimeout(sync, 500));
}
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
const notice = t => { $('notice').textContent = t; $('notice').hidden = false; $('ways').inert = $('add').inert = $('importBtn').disabled = $('moreBtn').disabled = true; };
// 초대 링크(#invite-코드)로 들어오면 가입 화면에 코드를 채워둡니다
let joining = false;
function swap(on, code = '') {
  joining = on; $('loginMsg').textContent = '';
  $('loginT').textContent = on ? '줍줍 시작하기' : '로그인하고 줍줍 열기';
  $('loginBtn').textContent = on ? '가입하기' : '로그인'; $('swap').textContent = on ? '이미 계정이 있어요. 로그인하기' : '초대받으셨나요? 가입하기';
  $('codeBox').hidden = !on; $('code').required = on; if (code) $('code').value = code;
  $('pw').autocomplete = on ? 'new-password' : 'current-password'; $('pw').placeholder = on ? '8자 이상' : ''; on ? $('pw').minLength = 8 : $('pw').removeAttribute('minlength');
}
$('swap').onclick = () => swap(!joining);
const JOIN = { code: '초대 코드를 확인해 주세요. 맞는데도 안 되면 초대한 사람에게 새 링크를 받아주세요.', exists: '이미 가입한 이메일입니다. 로그인해 주세요.', password: '비밀번호는 8자 이상, 너무 길지 않게 정해 주세요.', email: '이메일 주소를 확인해 주세요.' };
$('loginForm').onsubmit = async e => {
  e.preventDefault(); $('loginBtn').disabled = true; $('loginMsg').textContent = joining ? '계정을 만드는 중입니다.' : '로그인하는 중입니다.';
  try { joining ? await join($('email').value.trim(), $('pw').value, $('code').value.trim()) : await signIn($('email').value.trim(), $('pw').value); user = true; $('pw').value = ''; await start(); }
  catch (e) { console.error(e); $('loginMsg').textContent = joining && !e.status ? JOIN[e.why] || '가입하지 못했습니다. 잠시 뒤 다시 시도해 주세요.' : e.code === 'invalid_credentials' || e.status === 400 ? '이메일이나 비밀번호가 맞지 않습니다.' : '로그인하지 못했습니다. 인터넷 연결을 확인해 주세요.'; }
  $('loginBtn').disabled = false;
};

const invite = /^#invite-([\w-]+)$/.exec(location.hash)?.[1];
if (invite) history.replaceState(null, '', location.pathname);
let user = await boot();
if (mode === 'setup') notice(setupError ? 'config.json에 비밀 키(secret 또는 service_role)가 들어 있습니다. 바로 폐기하고 공개용 키로 바꿔주세요.' : '아직 준비 중입니다. 저장소를 연결하면 여기서 로그인할 수 있어요.');
else if (mode === 'cloud' && !user) { if (invite) swap(true, invite); $('login').hidden = false; $('ways').inert = $('add').inert = $('importBtn').disabled = $('moreBtn').disabled = true; }
else await start();
