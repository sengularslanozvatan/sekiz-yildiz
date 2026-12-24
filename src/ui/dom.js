// Küçük DOM yardımcıları: öğe oluşturma, pencere (modal), bildirim.
// Bütün arayüz metinleri textContent ile yazılır (veri asla HTML olarak yorumlanmaz).

export function el(tag, cls = '', text = null, attrs = {}) {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text != null) e.textContent = text;
  for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, v);
  return e;
}

export function button(text, cls = 'btn', onClick = null) {
  const b = el('button', cls, text, { type: 'button' });
  if (onClick) b.addEventListener('click', (ev) => { ev.stopPropagation(); onClick(ev); });
  return b;
}

const ICONS = {
  pause: '<path d="M7 5h3v14H7zM14 5h3v14h-3z"/>',
  hint: '<circle cx="11" cy="11" r="6.5" fill="none" stroke="currentColor" stroke-width="2.4"/><path d="M16 16l5 5" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"/>',
  book: '<path d="M4 5c3-1.5 5.5-1.5 8 0v14c-2.5-1.5-5-1.5-8 0zM20 5c-3-1.5-5.5-1.5-8 0v14c2.5-1.5 5-1.5 8 0z" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/>',
  sound: '<path d="M4 9h4l5-4v14l-5-4H4z"/><path d="M16 8c1.5 2 1.5 6 0 8M18.5 5.5c3 3.5 3 9.5 0 13" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>',
  mute: '<path d="M4 9h4l5-4v14l-5-4H4z"/><path d="M16 9l5 6M21 9l-5 6" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/>',
  back: '<path d="M15 5l-7 7 7 7" fill="none" stroke="currentColor" stroke-width="2.8" stroke-linecap="round" stroke-linejoin="round"/>',
  full: '<path d="M4 9V4h5M15 4h5v5M20 15v5h-5M9 20H4v-5" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/>',
};

export function iconButton(name, label, onClick, cls = 'icon-btn') {
  const b = button('', cls, onClick);
  b.setAttribute('aria-label', label);
  b.innerHTML = `<svg viewBox="0 0 24 24" width="26" height="26" fill="currentColor" aria-hidden="true">${ICONS[name]}</svg>`;
  return b;
}

export function setIcon(b, name) {
  b.querySelector('svg').innerHTML = ICONS[name];
}

/**
 * Pencere: başlık, içerik (öğe) ve düğmeler. buttons: [[metin, sınıf], ...]
 * Seçilen düğmenin sırasıyla onChoose çağrılır; Esc ya da dışarı dokunmak cancel sırasını seçer.
 */
export function modal(root, title, content, buttons, onChoose = null, { cancel = buttons.length - 1, wide = false, lockSeconds = 0 } = {}) {
  const back = el('div', 'modal-back');
  const box = el('div', 'modal' + (wide ? ' wide' : ''), null, { role: 'dialog', 'aria-modal': 'true' });
  if (title) box.appendChild(el('h2', '', title));
  const body = el('div', 'modal-body');
  if (typeof content === 'string') body.appendChild(el('p', '', content)); else if (content) body.appendChild(content);
  box.appendChild(body);
  const row = el('div', 'modal-row');
  let closed = false;
  // lockSeconds: düğmeler bu süre dolana kadar kapalıdır (ör. kayıt metnini okumaya zaman tanımak için)
  let locked = lockSeconds > 0;
  const close = (i) => {
    if (closed || locked) return;
    closed = true;
    back.remove();
    document.removeEventListener('keydown', onKey);
    if (onChoose) onChoose(i);
  };
  buttons.forEach(([text, cls], i) => row.appendChild(button(text, 'btn ' + (cls || ''), () => close(i))));
  if (buttons.length) box.appendChild(row);
  back.appendChild(box);
  back.addEventListener('pointerdown', (e) => { if (e.target === back && cancel >= 0) close(cancel); });
  const onKey = (e) => { if (e.key === 'Escape' && cancel >= 0) { e.stopPropagation(); close(cancel); } };
  document.addEventListener('keydown', onKey);
  root.appendChild(back);
  const first = row.querySelector('button');
  if (locked) {
    const btns = [...row.querySelectorAll('button')];
    const labels = btns.map((b) => b.textContent);
    let left = Math.ceil(lockSeconds);
    const show = () => btns.forEach((b, k) => { b.disabled = left > 0; b.textContent = left > 0 ? `${labels[k]} (${left})` : labels[k]; });
    show();
    const timer = setInterval(() => {
      left -= 1;
      if (closed) { clearInterval(timer); return; }
      if (left <= 0) { clearInterval(timer); locked = false; if (first) first.focus({ preventScroll: true }); }
      show();
    }, 1000);
  } else if (first) setTimeout(() => first.focus({ preventScroll: true }), 30);
  return { close, box, body };
}

let toastTimer = 0;
export function toast(root, text, seconds = 2.6) {
  let t = root.querySelector('.toast');
  if (!t) { t = el('div', 'toast', null, { role: 'status', 'aria-live': 'polite' }); root.appendChild(t); }
  t.textContent = text;
  t.classList.add('on');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => t.classList.remove('on'), seconds * 1000);
}
