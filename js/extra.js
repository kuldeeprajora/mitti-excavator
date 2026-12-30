// A sealed drawer. What is inside only opens with the right words.
const B = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));
const BOX = ['2Yndrpa2C6oIPMALa5auyQ==', 'O2wsRXa0J7zkPXqA', 'hJOp3P3LJKXiomjC95kzbvULJimfQRC4EZSLQRBp0vODOgsMkuUPlv8WVuHCFq6YLIRiJBq7rbNh61BIIteeuz4bhCsO4ksfljxgifuez1us+GHJ5z6fy1heYTNF7+p3UJb5Oebffw6F0uhBBgFlkEWIKEx3GUP9bW25RWzTVeXs8HYBBD8OmSpeNgoG3fmMhv7eavZBuyf74KN2XOdtE+n6B/4wKMe9K/PnJ/Akartiy9PcpRohfQvZttDH9pR8Pndzb+9Sdf7IJx8CIhDxnmenY5FXO1b4sjH6S7MCNIGhD3FnyrOp4celLFQrJIrxpFRKh8g='];
export async function unseal(words) {
  try {
    const base = await crypto.subtle.importKey('raw', new TextEncoder().encode(words.trim().toLowerCase().replace(/\s+/g, ' ')), 'PBKDF2', false, ['deriveKey']), key = await crypto.subtle.deriveKey({ name: 'PBKDF2', hash: 'SHA-256', salt: B(BOX[0]), iterations: 310000 }, base, { name: 'AES-GCM', length: 256 }, false, ['decrypt']);
    return JSON.parse(new TextDecoder().decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: B(BOX[1]) }, key, B(BOX[2]))));
  } catch { return null; }
}
// Seven taps on the heading bring up a field without a label. A form, because a phone's keyboard has no Enter key of its own:
// without one it shows "next field" and nothing is ever sent.
export function drawer(head, run) {
  let n = 0, t = 0, box = null; const shut = () => { box?.remove(); box = null; };
  head.addEventListener('click', () => {
    const now = performance.now(); n = now - t < 900 ? n + 1 : 1; t = now; if (n < 7) return; n = 0; if (box) { if (box.querySelector('input')) shut(); return; }
    box = document.createElement('form'); box.id = 'drawer'; box.noValidate = true; const i = document.createElement('input'), go = document.createElement('button'); i.type = 'password'; i.autocomplete = 'off'; i.enterKeyHint = 'done'; i.setAttribute('aria-label', '…'); go.textContent = 'OK'; box.append(i, go); head.after(box); i.focus();
    i.addEventListener('keydown', e => { e.stopPropagation(); if (e.key === 'Escape') shut(); }); i.addEventListener('keyup', e => e.stopPropagation());
    box.addEventListener('submit', async e => { e.preventDefault(); if (i.disabled || !i.isConnected || !i.value.trim()) return; i.disabled = go.disabled = true; const list = await unseal(i.value); if (!box) return; if (!list) { i.disabled = go.disabled = false; i.value = ''; i.placeholder = '×'; i.focus(); return; }
      i.blur(); i.remove(); go.remove(); for (const [label, op, arg] of list) { const b = document.createElement('button'); b.type = 'button'; b.className = 'ghost'; b.textContent = label; b.onclick = () => { b.textContent = label + (run(op, arg) ? ' ✓' : ' ×'); clearTimeout(b.wait); b.wait = setTimeout(() => b.textContent = label, 1100); }; box.append(b); } });
  });
}
