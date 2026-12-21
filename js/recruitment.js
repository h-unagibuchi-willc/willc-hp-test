/* recruitment.js — ピースを2つ選ぶと、組み合わせの行が黄色くなる */
(() => {
  const bs = [...document.querySelectorAll('.pick button')], rows = [...document.querySelectorAll('[data-combo]')];
  let on = [];
  bs.forEach(b => b.addEventListener('click', () => {
    const p = +b.dataset.p;
    on = on.includes(p) ? on.filter(x => x !== p) : [...on, p].slice(-2); // 3つ目を押したら、古い方を外す
    bs.forEach(x => x.setAttribute('aria-pressed', on.includes(+x.dataset.p)));
    const key = on.length === 2 ? [...on].sort().join('-') : '';
    rows.forEach(r => r.classList.toggle('is-on', r.dataset.combo === key));
  }));
})();
