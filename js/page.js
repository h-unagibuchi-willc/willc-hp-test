/* page.js — 数え上げ・空席・画像の追従など */
(() => {
  // 空席：画面に入ったら、端から順に現れ、最後に最初の一席が黄色く埋まる
  const seats = document.querySelector('.seats');
  if (seats) {
    [...seats.children].forEach((el, i) => el.style.setProperty('--i', i));
    new IntersectionObserver((en, io) => en.forEach(e => { if (e.isIntersecting) { seats.classList.add('is-in'); io.disconnect(); } }), { threshold: .3 }).observe(seats);
  }
  // 桁区切りのある数字を数え上げる
  if (window.gsap && window.ScrollTrigger && document.documentElement.classList.contains('motion-started')) document.querySelectorAll('[data-num]').forEach(el => {
    const o = { v: 0 }, to = +el.dataset.num;
    el.style.display = 'inline-block';
    // 幅は、書体が読み込まれてから測る（先に測ると、数字と単位のあいだが空く）
    (document.fonts ? document.fonts.ready : Promise.resolve()).then(() => { const now = el.textContent; el.textContent = to.toLocaleString('ja-JP'); el.style.minWidth = ''; el.style.minWidth = el.offsetWidth + 'px'; el.textContent = now; });
    ScrollTrigger.create({ trigger: el, start: 'top 80%', once: true, onEnter: () => gsap.to(o, { v: to, duration: 2.2, ease: 'power3.out', onUpdate: () => el.textContent = Math.round(o.v).toLocaleString('ja-JP') }) });
  });
  // 書体が入ると文字の高さが変わるので、動きの始まる位置を測り直す
  if (window.ScrollTrigger && document.fonts) document.fonts.ready.then(() => ScrollTrigger.refresh());
  // 専用カーソルは、指が動くまで隠す
  const cur = document.querySelector('.cursor');
  if (cur) { cur.style.opacity = 0; addEventListener('mousemove', () => cur.style.opacity = 1, { once: true }); }

  // 4つのピース：指を乗せた行の画像が、指についてくる（PCのみ）
  if (window.gsap && matchMedia('(pointer: fine) and (min-width: 1024px)').matches) {
    document.querySelectorAll('.piece').forEach(a => {
      const im = a.querySelector('.piece__img');
      const x = gsap.quickTo(im, 'x', { duration: .7, ease: 'power3' }), y = gsap.quickTo(im, 'y', { duration: .7, ease: 'power3' });
      a.addEventListener('mousemove', e => { const r = a.getBoundingClientRect(); x((e.clientX - r.left - r.width * .62) * .35); y((e.clientY - r.top - r.height / 2) * .5); });
    });
  }
})();
