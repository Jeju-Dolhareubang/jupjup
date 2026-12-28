import { store, boot, mode, defaults, classify, learn, cleanUrl, same, newItem, readPage, shrink, update } from './lib.js';
const $ = id => document.getElementById(id), pics = {};
const openLib = async () => { const u = chrome.runtime.getURL('index.html'), [t] = await chrome.tabs.query({ url: u }); t ? (await chrome.tabs.update(t.id, { active: true }), await chrome.windows.update(t.windowId, { focused: true })) : await chrome.tabs.create({ url: u }); close(); };
$('lib').onclick = $('lib2').onclick = openLib;
const user = await boot(true);
update().then(u => { let skip = ''; try { skip = localStorage.jupSkip; } catch {} $('up').hidden = !u || !u.ready && skip === u.version; }); $('up').onclick = openLib;
const [tab] = await chrome.tabs.query({ active: true, currentWindow: true }), all = mode === 'cloud' && !user ? {} : await store.all({ thumbs: false }).catch(() => null), cfg = { ...defaults(), ...all?.cfg };
const url = /^https?:/.test(tab?.url || '') ? cleanUrl(tab.url) : null;
const stop = m => { $('f').hidden = true; $('no').hidden = false; $('why').textContent = m; };
if (mode === 'cloud' && !user) stop('줍줍을 열어 먼저 로그인해 주세요.');
else if (!all) stop('줍줍에 연결하지 못했습니다. 인터넷 연결을 확인해 주세요.');
else if (!url) stop('이 페이지는 담을 수 없습니다. 레퍼런스 사이트에서 눌러주세요.');
else if (Object.entries(all).some(([k, v]) => k.startsWith('i:') && same(v.url) === same(url))) stop('이미 주워둔 페이지입니다.');
else {
  $('f').hidden = false; $('title').value = tab.title || '';
  for (const c of cfg.cats) $('cat').append(new Option(c.name, c.id));
  const guess = classify({ url, title: tab.title }, cfg); $('cat').value = guess;
  const show = (k, data, msg) => { if (!data) return void ($(k).textContent = msg); pics[k] = data; const i = new Image(); i.src = data; i.alt = ''; $(k).replaceWith(i); };
  chrome.tabs.captureVisibleTab(tab.windowId, { format: 'jpeg', quality: 90 }).then(async s => show('shot', (await shrink(await (await fetch(s)).blob())).data)).catch(() => show('shot', null, '찍을 수 없음'));
  let desc = '';
  readPage(url).then(p => { desc = p.desc || ''; show('og', p.image, '없음'); }).catch(() => show('og', null, '없음'));
  $('f').onsubmit = async e => {
    e.preventDefault(); $('go').disabled = true;
    const cat = $('cat').value, pic = pics[new FormData($('f')).get('pic')] || pics.shot || pics.og;
    const i = newItem(url, { title: $('title').value.trim() || url, cat, auto: cat === guess, memo: $('memo').value.trim(), desc, state: pic ? 'ok' : 'wait' });
    const up = { ['i:' + i.id]: i }; if (pic) up['t:' + i.id] = pic;
    const now = { ...defaults(), ...(await store.all({ thumbs: false })).cfg }; now.removed = now.removed.filter(k => k !== same(url)); if (cat !== guess) learn(now, url, cat); up.cfg = now;
    try { await store.set(up); stop(`‘${cfg.cats.find(c => c.id === cat).name}’에 담았습니다.`); } catch { $('go').disabled = false; alert('저장하지 못했습니다.'); }
  };
}
