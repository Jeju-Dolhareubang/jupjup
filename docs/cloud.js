// Supabase에 저장하기. lib.js의 store와 같은 모양이라 화면 코드는 저장 위치를 몰라도 됩니다.
const must = r => { if (r.error) throw r.error; return r.data; };
const chunks = (a, n) => Array.from({ length: Math.ceil(a.length / n) }, (_, i) => a.slice(i * n, i * n + n));
export const toData = async u => { if (u.startsWith('data:')) return u; const r = await fetch(u); if (!r.ok) throw Error('thumb'); const b = await r.blob(); return new Promise((ok, no) => { const f = new FileReader(); f.onload = () => ok(f.result); f.onerror = no; f.readAsDataURL(b); }); };
const toBlob = d => { const [head, body] = d.split(','), s = atob(body); return new Blob([Uint8Array.from(s, c => c.charCodeAt(0))], { type: /data:([^;]+)/.exec(head)[1] }); };

export const connect = c => globalThis.supabase.createClient(c.url, c.key, { auth: { detectSessionInUrl: false } });

export function cloudStore(sb, uid) {
  const files = sb.storage.from('media'), box = sb.storage.from('thumbs'), paths = new Map(), KEY = 'signed:' + uid;
  // 서명 주소를 재사용해야 브라우저가 이미지를 캐시합니다
  let signed = {}; try { signed = JSON.parse(localStorage[KEY] || '{}'); } catch {}
  async function sign(list) {
    const now = Date.now(), need = list.filter(p => !(signed[p]?.exp > now + 864e5));
    for (const c of chunks(need, 200)) for (const r of must(await box.createSignedUrls(c, 7 * 86400))) if (r.signedUrl) signed[r.path] = { url: r.signedUrl, exp: now + 7 * 864e5 };
    for (const p in signed) if (!list.includes(p)) delete signed[p];
    try { localStorage[KEY] = JSON.stringify(signed); } catch {}
  }
  return {
    async all({ thumbs = true } = {}) {
      const out = {}, rows = [], setting = sb.from('settings').select('data').maybeSingle().then(r => r);
      for (let last = '00000000-0000-0000-0000-000000000000'; ;) { const d = must(await sb.from('refs').select('id,data,thumb').gt('id', last).order('id').limit(1000)); if (!d.length) break; rows.push(...d); last = d.at(-1).id; }
      const s = must(await setting); if (s) out.cfg = s.data;
      paths.clear();
      for (const r of rows) { out['i:' + r.id] = { ...r.data, id: r.id }; if (r.thumb) paths.set(r.id, r.thumb); }
      if (thumbs && rows.length) { await sign([...paths.values()]); for (const [id, p] of paths) if (signed[p]) out['t:' + id] = signed[p].url; }
      return out;
    },
    async set(o) {
      if (o.cfg) must(await sb.from('settings').upsert({ user_id: uid, data: o.cfg }));
      const rows = Object.keys(o).filter(k => k.startsWith('i:')).map(k => ({ id: k.slice(2), user_id: uid, data: o[k] }));
      for (const c of chunks(rows, 300)) must(await sb.from('refs').upsert(c));
      for (const c of chunks(Object.keys(o).filter(k => k.startsWith('t:')), 5)) await Promise.all(c.map(async k => {
        const id = k.slice(2), p = `${uid}/${id}-${Date.now()}.webp`, old = paths.get(id), b = toBlob(o[k]);
        must(await box.upload(p, b, { contentType: b.type, cacheControl: '31536000' }));
        must(await sb.from('refs').update({ thumb: p }).eq('id', id));
        paths.set(id, p); if (old) await box.remove([old]);
      }));
    },
    async remove(ks) {
      const ids = [].concat(ks).filter(k => k.startsWith('i:')).map(k => k.slice(2)); if (!ids.length) return;
      must(await sb.from('refs').delete().in('id', ids));
      const f = ids.map(i => paths.get(i)).filter(Boolean); ids.forEach(i => paths.delete(i)); if (f.length) await box.remove(f);
    },
    onChange() {},
    async upload(id, blob) {
      const p = `${uid}/${id}.${blob.type.split('/')[1].replace('quicktime', 'mov').replace('jpeg', 'jpg')}`;
      must(await files.upload(p, blob, { contentType: blob.type, cacheControl: '31536000' })); return p;
    },
    media: async p => must(await files.createSignedUrl(p, 6 * 3600)).signedUrl,
    drop: async ps => { must(await files.remove(ps)); },
    // 올리다 중단됐거나 지운 뒤 남은 원본을 하루 뒤에 정리합니다
    async sweep(keep) {
      const old = must(await files.list(uid, { limit: 1000 })).filter(f => Date.parse(f.created_at) < Date.now() - 864e5).map(f => `${uid}/${f.name}`).filter(p => !keep.has(p));
      if (old.length) must(await files.remove(old));
    },
  };
}
