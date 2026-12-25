// 붙여넣거나 끌어다 놓은 이미지와 영상을 저장할 수 있게 다듬습니다.
import { shrink } from './lib.js';
const MAX = 50 * 1024 * 1024, VIDEO = ['video/mp4', 'video/webm', 'video/quicktime'], KEEP = ['image/png', 'image/jpeg', 'image/webp', 'image/gif', 'image/avif'];
const say = m => Object.assign(Error(m), { say: m });
const raster = (src, w, h, type = 'image/webp') => { const c = Object.assign(document.createElement('canvas'), { width: w, height: h }), g = c.getContext('2d'); g.drawImage(src, 0, 0, w, h); return new Promise((ok, no) => c.toBlob(b => b ? ok(b) : no(Error('canvas')), type, .92)); };
const until = (el, ev, ms) => new Promise((ok, no) => { const t = setTimeout(() => no(Error('timeout')), ms); el.addEventListener(ev, () => { clearTimeout(t); ok(); }, { once: true }); el.addEventListener('error', () => { clearTimeout(t); no(Error('media')); }, { once: true }); });

export const isMedia = f => /^(image|video)\//.test(f.type);
export async function prepare(file) {
  if (file.type.startsWith('video/')) {
    if (!VIDEO.includes(file.type)) throw say('MP4, WebM, MOV 영상만 담을 수 있습니다.');
    if (file.size > MAX) throw say('영상은 50MB까지 담을 수 있습니다.');
    return { kind: 'video', blob: file, thumb: await poster(file).catch(() => null) };
  }
  try {
    let blob = file;
    if (file.type === 'image/svg+xml') {
      const url = URL.createObjectURL(file), i = new Image(); i.src = url;
      try { await i.decode(); const w = i.naturalWidth || 800, h = i.naturalHeight || 800, k = 1600 / Math.max(w, h); blob = await raster(i, Math.round(w * k), Math.round(h * k), 'image/png'); } finally { URL.revokeObjectURL(url); }
    } else if (file.type !== 'image/gif' && (!KEEP.includes(file.type) || file.size > 4e6)) {
      // 너무 큰 이미지는 긴 변 3000px로 줄입니다
      const b = await createImageBitmap(file), k = Math.min(1, 3000 / Math.max(b.width, b.height)); blob = await raster(b, Math.round(b.width * k), Math.round(b.height * k));
    }
    if (blob.size > MAX) throw say('이미지가 너무 큽니다. 50MB까지 담을 수 있습니다.');
    return { kind: 'image', blob, thumb: (await shrink(blob)).data };
  } catch (e) { throw e.say ? e : say('이 이미지는 열 수 없습니다. PNG나 JPG로 바꿔서 담아주세요.'); }
}
async function poster(file) {
  const v = Object.assign(document.createElement('video'), { muted: true, playsInline: true, preload: 'auto' }), url = URL.createObjectURL(file);
  try {
    const ready = until(v, 'loadeddata', 8000); v.src = url; v.load(); await ready;
    const seen = until(v, 'seeked', 5000); v.currentTime = Math.min(1, (v.duration || 0) / 3); await seen;
    const k = Math.min(1, 800 / v.videoWidth);
    return (await shrink(await raster(v, Math.round(v.videoWidth * k), Math.round(v.videoHeight * k)))).data;
  } finally { v.removeAttribute('src'); URL.revokeObjectURL(url); }
}
