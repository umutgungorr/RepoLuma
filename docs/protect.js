'use strict';
(() => {
  const tr = navigator.language.startsWith('tr');
  let timer, banner;
  function block(event, kind) {
    if (!kind) return;
    event.preventDefault();
    event.stopImmediatePropagation();
    banner?.remove();
    clearTimeout(timer);
    banner = document.createElement('div');
    banner.setAttribute('role','alert');
    banner.style.cssText = 'position:fixed;inset:16px 16px auto auto;z-index:2147483647;max-width:min(390px,90vw);padding:16px;background:#19263b;color:#fff;border:2px solid #ffc451;border-radius:12px;font:600 15px/1.5 system-ui;box-shadow:0 6px 25px #0003';
    banner.textContent = 'RepoLuma · ' + (kind === 'limit'
      ? (tr ? 'Metin çok uzun. Kontrol edilemediği için işlem durduruldu.' : 'Text too large to check. Action blocked.')
      : (tr ? 'İşlem durduruldu. Olası anahtarı, parolayı veya hassas dosyayı kaldırıp tekrar dene.' : 'Action blocked. Remove the possible key, password or sensitive file and try again.'));
    (document.body || document.documentElement).append(banner);
    timer = setTimeout(() => banner.remove(), 7000);
  }
  const editable = n => n instanceof HTMLTextAreaElement ||
    (n instanceof HTMLInputElement && ['text','search','url','email'].includes(n.type));
  function transfer(e) {
    const data = e.clipboardData || e.dataTransfer;
    if (!data) return;
    const field = e.composedPath()[0];
    if (field instanceof HTMLInputElement && field.type === 'password') return;
    if (Array.from(data.files).some(f => LumaGuard.sensitiveFile(f.name))) return block(e, 'file');
    const text = data.getData('text/plain');
    let kind = LumaGuard.detect(text);
    if (!kind && text && editable(field) && field.selectionStart != null) {
      const left = field.value.slice(Math.max(0,field.selectionStart-160),field.selectionStart);
      const right = field.value.slice(field.selectionEnd,field.selectionEnd+160);
      kind = LumaGuard.detect(left + text + right);
    }
    block(e,kind);
  }
  for (const type of ['paste','drop']) window.addEventListener(type, transfer, true);
  window.addEventListener('submit', e => {
    if (!(e.target instanceof HTMLFormElement)) return;
    for (const field of e.target.elements) {
      if (field.disabled || !editable(field)) continue;
      const kind = LumaGuard.detect(field.value);
      if (kind) return block(e,kind);
    }
  },true);
  // No page content or clipboard data crosses the extension messaging boundary.
  chrome.runtime.onMessage.addListener((message, sender, reply) => {
    if (sender.id !== chrome.runtime.id || message !== 'luma:context') return;
    const path = location.pathname.split('/').slice(1,3).join('/');
    reply({repo:location.host === 'github.com' && /^[\w-]+\/[\w.-]+$/.test(path) ? path : ''});
  });
})();
