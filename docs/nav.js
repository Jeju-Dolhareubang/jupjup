// 카테고리 목록의 항목별 메뉴(고정, 이름, 순서, 삭제)와 끌어서 순서 바꾸기
export function navTools({ $, h, icon, get, setCats, rename, removeCat, redraw }) {
  let hold = false, drag = null, back = null;
  const menu = $('menu'), box = $('cats');
  const cats = () => get().cats, find = id => cats().find(c => c.id === id);
  // 고정한 것이 늘 앞에 오도록 저장 순서를 곧 화면 순서로 맞춥니다
  const tidy = list => [...list.filter(c => c.pin), ...list.filter(c => !c.pin)];
  const shown = () => [...box.querySelectorAll('.cat')].map(e => e.dataset.cat);
  function place(id, target, after) {
    const c = find(id), t = find(target); if (!c || !t || c === t) return;
    const list = cats().filter(x => x !== c); list.splice(list.indexOf(t) + (after ? 1 : 0), 0, { ...c, pin: !!t.pin });
    setCats(tidy(list));
  }
  const moreOf = id => box.querySelector(`.cat[data-cat="${CSS.escape(id)}"] .more`);
  function close(focus) { if (menu.hidden) return; menu.hidden = true; const id = back; back = null; const b = id && moreOf(id); b?.setAttribute('aria-expanded', 'false'); if (focus) b?.focus(); }
  function open(id, by) {
    if (back === id && !menu.hidden) return close(true); close();
    const wide = innerWidth > 820, c = find(id), ids = shown(), at = ids.indexOf(id), near = d => { const n = ids[at + d]; return n && !!find(n)?.pin === !!c.pin ? n : null; };
    const act = (ic, t, fn, off) => h('button', { type: 'button', role: 'menuitem', disabled: !!off, onclick() { close(); fn(); } }, icon(ic), t);
    const stay = fn => () => { fn(); setTimeout(() => moreOf(id)?.focus(), 60); };
    menu.replaceChildren(
      act(c.pin ? 'unpin' : 'pin', c.pin ? '고정 해제' : '위에 고정', stay(() => setCats(tidy(cats().map(x => x === c ? { ...c, pin: !c.pin } : x))))),
      act('edit', '이름 바꾸기', () => edit(id)),
      act('up', wide ? '위로 옮기기' : '앞으로 옮기기', stay(() => place(id, near(-1))), !near(-1)),
      act('down', wide ? '아래로 옮기기' : '뒤로 옮기기', stay(() => place(id, near(1), true)), !near(1)),
      ...(id === 'none' ? [] : [act('trash', '삭제', () => removeCat(id))]));
    menu.hidden = false; back = id; by.setAttribute('aria-expanded', 'true');
    const r = by.getBoundingClientRect(), m = menu.getBoundingClientRect();
    menu.style.left = Math.max(8, Math.min(r.left, innerWidth - m.width - 8)) + 'px';
    menu.style.top = (r.bottom + 4 + m.height > innerHeight - 8 ? Math.max(8, r.top - m.height - 4) : r.bottom + 4) + 'px';
    menu.querySelector('button').focus({ preventScroll: true });
  }
  menu.onkeydown = e => {
    const list = [...menu.querySelectorAll('button:not(:disabled)')], i = list.indexOf(document.activeElement), go = { ArrowDown: i + 1, ArrowUp: i - 1 + list.length, Home: 0, End: list.length - 1 }[e.key];
    if (go != null) { e.preventDefault(); list[go % list.length].focus(); } else if (e.key === 'Escape') { e.preventDefault(); close(true); } else if (e.key === 'Tab') close(true);
  };
  document.addEventListener('pointerdown', e => { if (!menu.contains(e.target) && !e.target.closest?.('.more')) close(); });
  addEventListener('scroll', e => { if (e.target !== menu) close(); }, true); addEventListener('resize', () => close());

  function edit(id) {
    const row = box.querySelector(`.cat[data-cat="${CSS.escape(id)}"]`), c = find(id); if (!row) return;
    hold = true; row.draggable = false; let over = false;
    const input = h('input', { value: c.name, maxLength: 30, 'aria-label': '카테고리 이름' });
    const end = ok => { if (over) return; over = true; hold = false; const v = input.value.trim(); if (ok && v && v !== c.name) rename(id, v); else redraw(); };
    input.onkeydown = e => { if (e.isComposing) return; if (e.key === 'Enter') { e.preventDefault(); end(true); } else if (e.key === 'Escape') { e.preventDefault(); end(false); } };
    input.onblur = () => end(true);
    row.classList.add('editing'); row.replaceChildren(input); input.focus(); input.select(); row.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  }

  const clear = () => box.querySelectorAll('.before,.after').forEach(e => e.classList.remove('before', 'after'));
  const side = (row, e) => { const r = row.getBoundingClientRect(); return innerWidth > 820 ? e.clientY > r.top + r.height / 2 : e.clientX > r.left + r.width / 2; };
  function wrap(c, tab) {
    const more = h('button', { type: 'button', className: 'more', 'aria-label': `${c.name} 메뉴`, 'aria-haspopup': 'menu', 'aria-expanded': String(back === c.id && !menu.hidden), onclick: () => open(c.id, more) }, icon('more'));
    const row = h('div', { className: 'cat', draggable: true,
      ondragstart(e) { close(); hold = true; drag = c.id; e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('text/x-cat', c.id); setTimeout(() => row.classList.add('moving')); },
      ondragover(e) { if (!drag) return; e.preventDefault(); e.dataTransfer.dropEffect = 'move'; clear(); if (drag !== c.id) row.classList.add(side(row, e) ? 'after' : 'before'); },
      ondrop(e) { if (!drag) return; e.preventDefault(); const id = drag, after = side(row, e); drag = null; hold = false; clear(); place(id, c.id, after); },
      ondragend() { drag = null; hold = false; clear(); redraw(); },
      oncontextmenu(e) { if (!hold) { e.preventDefault(); open(c.id, more); } },
    }, tab, more);
    row.dataset.cat = c.id; return row;
  }
  return { wrap, tidy, held: () => hold };
}
