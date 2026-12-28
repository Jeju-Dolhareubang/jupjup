// 확장앱 전용: 온라인 목록의 사본을 이 컴퓨터에 두고, 연결이 안 될 때 바뀐 것은 모아뒀다가 연결되면 합칩니다.
// 저장 이름: c:<계정>: 사본, o:<계정>: 보낼 것(null은 삭제), mine 이 컴퓨터의 즐겨찾기 폴더 설정
import { toData } from './cloud.js';
const str = JSON.stringify, area = () => chrome.storage.local;
let before = ''; try { before = localStorage.jupMember || ''; } catch {}

// 양쪽에서 바뀐 설정을 합칩니다. b: 마지막으로 같았던 값, m: 이 컴퓨터, t: 온라인
export function mergeCfg(b = {}, m, t) {
  if (!t) return m;
  const list = k => { const B = b[k] || [], M = m[k] || [], T = t[k] || []; return [...new Set([...M, ...T])].filter(x => !(B.includes(x) && !(M.includes(x) && T.includes(x)))); };
  const by = c => new Map((c.cats || []).map(x => [x.id, x])), B = by(b), M = by(m), T = by(t), cats = [];
  for (const [id, x] of M) if (T.has(id)) cats.push(B.has(id) && str(B.get(id)) === str(x) ? T.get(id) : x); else if (!B.has(id)) cats.push(x);
  const fresh = [...T.values()].filter(x => !M.has(x.id) && !B.has(x.id)), end = cats.findIndex(x => x.id === 'none');
  cats.splice(end < 0 ? cats.length : end, 0, ...fresh);
  return { ...t, ...m, cats, removed: list('removed'), still: list('still'), rules: { ...t.rules, ...m.rules } };
}

export function syncStore(remote, uid, same, reach, onLink = () => {}) {
  const C = `c:${uid}:`, O = `o:${uid}:`, L = area();
  const part = async p => { const all = await L.get(null), out = {}; for (const k in all) if (k.startsWith(p)) out[k.slice(p.length)] = all[k]; return out; };
  const pre = (p, o) => Object.fromEntries(Object.entries(o).map(([k, v]) => [p + k, v]));
  // 서버에 닿지 않아서 난 오류만 '연결 안 됨'으로 봅니다
  const down = async e => { if (!remote) return; if (await reach()) throw e; remote = null; onLink('off'); };
  // 즐겨찾기 폴더 번호는 컴퓨터마다 달라서 함께 쓰지 않습니다. 전부터 쓰던 확장앱만 온라인 값을 물려받습니다.
  async function view(d) {
    let { mine } = await L.get('mine');
    if (!mine) { mine = before === uid && d.cfg ? { folders: d.cfg.folders || [], auto: d.cfg.auto !== false } : { folders: [], auto: true }; await L.set({ mine }); }
    if (d.cfg) d.cfg = { ...d.cfg, ...mine };
    return d;
  }
  async function share(cfg) {
    await L.set({ mine: { folders: cfg.folders || [], auto: cfg.auto !== false } });
    const base = (await L.get(C + 'cfg'))[C + 'cfg'];
    return { ...cfg, folders: base?.folders || [], auto: base?.auto ?? true };
  }
  async function keep(d, thumbs) {
    const old = await part(C), put = {}, drop = [];
    for (const k in d) if ((k === 'cfg' || k.startsWith('i:')) && str(old[k]) !== str(d[k])) put[C + k] = d[k];
    for (const k in old) if (/^[itp]:/.test(k) && !d['i:' + k.slice(2)]) drop.push(C + k);
    await L.set(put); if (drop.length) await L.remove(drop);
    if (!thumbs) return;
    const need = Object.keys(d).filter(k => k.startsWith('t:') && old['p:' + k.slice(2)] !== d[k].split('?')[0]);
    (async () => { for (let n = 0; n < need.length; n += 4) await Promise.all(need.slice(n, n + 4).map(async k => { const v = await toData(d[k]); await L.set({ [C + k]: v, [C + 'p:' + k.slice(2)]: d[k].split('?')[0] }); }).map(p => p.catch(() => {}))); })();
  }
  const flush = () => navigator.locks.request('jup-sync', async () => {
    const o = await part(O); if (!Object.keys(o).length) return;
    const [base, now] = [(await L.get(C + 'cfg'))[C + 'cfg'], await remote.all({ thumbs: false })], have = new Map(Object.keys(now).filter(k => k.startsWith('i:')).map(k => [same(now[k].url), k]));
    const set = {}, gone = []; let n = 0;
    if (o.cfg) set.cfg = mergeCfg(base, o.cfg, now.cfg);
    for (const k in o) if (k.startsWith('i:')) {
      if (o[k] === null) { if (now[k]) { gone.push(k); n++; } continue; }
      const twin = have.get(same(o[k].url)); if (!now[k] && twin && o[twin] !== null) continue; // 다른 곳에서 이미 담은 링크
      set[k] = o[k]; n++; const t = 't:' + k.slice(2); if (o[t]) set[t] = o[t];
    } else if (k.startsWith('t:') && o[k] && now['i:' + k.slice(2)] && !('i:' + k.slice(2) in o)) set[k] = o[k];
    if (gone.length) await remote.remove(gone);
    await remote.set(set);
    // 보내는 사이에 또 바뀐 것은 남겨둡니다
    const left = await part(O); await L.remove(Object.keys(o).filter(k => str(left[k]) === str(o[k])).map(k => O + k));
    if (n) onLink('synced', n);
  });
  return {
    async all({ thumbs = true } = {}) {
      if (remote) try { await flush(); const d = await remote.all({ thumbs }); await keep(d, thumbs); return view(d); } catch (e) { await down(e); }
      const c = await part(C), o = await part(O), d = {};
      for (const k in c) if (k === 'cfg' || k.startsWith('i:') || thumbs && k.startsWith('t:')) d[k] = c[k];
      for (const k in o) if (o[k] === null) delete d[k]; else if (thumbs || !k.startsWith('t:')) d[k] = o[k];
      return view(d);
    },
    async set(o) {
      if (o.cfg) o = { ...o, cfg: await share(o.cfg) };
      if (remote) try { await remote.set(o); await L.set(pre(C, o)); await L.remove(Object.keys(o).map(k => O + k)); return; } catch (e) { await down(e); }
      await L.set(pre(O, o));
    },
    async remove(ks) {
      ks = [].concat(ks);
      if (remote) try { await remote.remove(ks); await L.remove(ks.flatMap(k => [C + k, O + k])); return; } catch (e) { await down(e); }
      await L.set(Object.fromEntries(ks.map(k => [O + k, null])));
    },
    onChange() {},
    waiting: async () => new Set(Object.keys(await part(O)).filter(k => /^[it]:/.test(k)).map(k => k.slice(2))).size,
    forget: async () => { const all = await L.get(null); await L.remove(['me', ...Object.keys(all).filter(k => k.startsWith(C) || k.startsWith(O))]); },
  };
}
