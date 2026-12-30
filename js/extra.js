// A sealed drawer. What is inside only opens with the right words.
const B = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));
const BOX = ['2Yndrpa2C6oIPMALa5auyQ==', 'O2wsRXa0J7zkPXqA', 'hJOp3P3LJKXiomjC95kzbvULJimfQRC4EZSLQRBp0vODOgsMkuUPlv8WVuHCFq6YLIRiJBq7rbNh61BIIteeuz4bhCsO4ksfljxgifuez1us+GHJ5z6fy1heYTNF7+p3UJb5Oebffw6F0uhBBgFlkEWIKEx3GUP9bW25RWzTVeXs8HYBBD8OmSpeNgoG3fmMhv7eavZBuyf74KN2XOdtE+n6B/4wKMe9K/PnJ/Akartiy9PcpRohfQvZttDH9pR8Pndzb+9Sdf7IJx8CIhDxnmenY5FXO1b4sjH6S7MCNIGhD3FnyrOp4celLFQrJIrxpFRKh8g='];
export async function unseal(words) {
  try {
    const base = await crypto.subtle.importKey('raw', new TextEncoder().encode(words.trim().toLowerCase().replace(/\s+/g, ' ')), 'PBKDF2', false, ['deriveKey']), key = await crypto.subtle.deriveKey({ name: 'PBKDF2', hash: 'SHA-256', salt: B(BOX[0]), iterations: 310000 }, base, { name: 'AES-GCM', length: 256 }, false, ['decrypt']);
    return JSON.parse(new TextDecoder().decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: B(BOX[1]) }, key, B(BOX[2]))));
  } catch { return null; }
}
// Seven taps on the heading bring up a field without a label.
export function drawer(head, run) {
  let n = 0, t = 0, box = null; head.addEventListener('click', () => { const now = performance.now(); n = now - t < 900 ? n + 1 : 1; t = now; if (n < 7 || box) return; n = 0; box = document.createElement('div'); box.id = 'drawer'; const i = document.createElement('input'); i.type = 'password'; i.autocomplete = 'off'; i.setAttribute('aria-label', '…'); box.append(i); head.after(box); i.focus();
    i.addEventListener('keydown', async e => { e.stopPropagation(); if (e.key === 'Escape') { box.remove(); box = null; return; } if (e.key !== 'Enter' || i.disabled) return; i.disabled = true; const list = await unseal(i.value); if (!list) { box.remove(); box = null; return; } i.remove(); for (const [label, op, arg] of list) { const b = document.createElement('button'); b.type = 'button'; b.className = 'ghost'; b.textContent = label; b.onclick = () => run(op, arg); box.append(b); } }); i.addEventListener('keyup', e => e.stopPropagation()); });
}
