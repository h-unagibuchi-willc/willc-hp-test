/* contact.js — 入力の確認。静的な確認用サイトでは送信しない（WordPress 化のときに送信先をつなぐ） */
(() => {
  const f = document.getElementById('contact-form'); if (!f) return;
  const msg = el => el.validity.valid ? '' : el.type === 'checkbox' ? '同意のうえ、チェックを入れてください' : el.validity.valueMissing ? (el.tagName === 'SELECT' ? '選んでください' : '入力してください') : el.type === 'email' ? 'メールアドレスの形を確かめてください' : '入力の内容を確かめてください';
  const check = el => { const m = msg(el), e = document.getElementById(el.id + '-e'); if (e) e.textContent = m; m ? el.setAttribute('aria-invalid', 'true') : el.removeAttribute('aria-invalid'); return !m; };
  const els = [...f.querySelectorAll('[required]')];
  els.forEach(el => { el.addEventListener('blur', () => { if (el.value || el.hasAttribute('aria-invalid')) check(el); }); el.addEventListener('change', () => el.hasAttribute('aria-invalid') && check(el)); });
  f.addEventListener('submit', e => {
    e.preventDefault();
    const bad = els.filter(el => !check(el));
    if (bad.length) { bad[0].focus(); return; }
    location.href = '../contact-thanks/'; // 計測は、この完了ページの表示を「問い合わせ」として数える
  });
})();
