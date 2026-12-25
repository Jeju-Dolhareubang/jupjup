// 오른쪽 위 프로필과 계정 메뉴
const WAYS = { google: 'Google', kakao: '카카오', email: '이메일' };
export function accountMenu({ $, h, icon, user, actions }) {
  const meta = user.user_metadata || {}, ids = (user.identities || []).map(i => i.identity_data || {});
  const any = (...ks) => { for (const o of [meta, ...ids]) for (const k of ks) if (o[k]) return String(o[k]); return ''; };
  const email = user.email || any('email'), name = any('name', 'full_name', 'preferred_username') || email.split('@')[0] || '내 계정';
  // 카카오는 사진 주소를 http로 주기도 해서 https로 바꿉니다
  const pic = any('avatar_url', 'picture').replace(/^http:/, 'https:'), ways = (user.app_metadata?.providers || []).map(p => WAYS[p]).filter(Boolean);
  const face = big => {
    const box = h('span', { className: big ? 'face big' : 'face' }, [...name][0].toUpperCase());
    box.setAttribute('aria-hidden', 'true');
    if (/^https:\/\//.test(pic)) { const i = h('img', { alt: '', referrerPolicy: 'no-referrer', onload: () => box.replaceChildren(i) }); i.src = pic; }
    return box;
  };
  const me = $('me'), box = $('acct');
  me.replaceChildren(face()); me.setAttribute('aria-label', `내 계정, ${name}`); me.title = email || name; me.hidden = false;
  const item = ([ic, t, fn]) => typeof fn === 'string'
    ? h('a', { href: fn, target: '_blank', rel: 'noopener', role: 'menuitem', onclick: () => close() }, icon(ic), t)
    : h('button', { type: 'button', role: 'menuitem', onclick() { close(); fn(); } }, icon(ic), t);
  box.replaceChildren(
    h('div', { className: 'who' }, face(true), h('div', {}, h('b', {}, name), email && h('span', {}, email), ways.length > 0 && h('span', { className: 'ways' }, ways.join(', ') + ' 로그인'))),
    h('div', { role: 'menu', 'aria-label': '계정 메뉴' }, ...actions.filter(Boolean).map(item)));
  const items = () => [...box.querySelectorAll('[role=menuitem]')];
  function close(focus) { if (box.hidden) return; box.hidden = true; me.setAttribute('aria-expanded', 'false'); if (focus) me.focus(); }
  me.onclick = () => { if (!box.hidden) return close(true); box.hidden = false; me.setAttribute('aria-expanded', 'true'); items()[0].focus({ preventScroll: true }); };
  box.onkeydown = e => {
    const l = items(), i = l.indexOf(document.activeElement), go = { ArrowDown: i + 1, ArrowUp: i - 1 + l.length, Home: 0, End: l.length - 1 }[e.key];
    if (go != null) { e.preventDefault(); l[go % l.length].focus(); } else if (e.key === 'Escape') { e.preventDefault(); close(true); } else if (e.key === 'Tab') close(true);
  };
  document.addEventListener('pointerdown', e => { if (!box.contains(e.target) && !me.contains(e.target)) close(); });
}
