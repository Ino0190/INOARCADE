(() => {
  const cards = Array.from(document.querySelectorAll('.card'));
  const feature = document.querySelector('#feature');
  const title = document.querySelector('#feature-title');
  const image = document.querySelector('#feature-image');
  const launch = document.querySelector('#launch');
  const announcement = document.querySelector('#announcement');
  if (!cards.length) return;
  const rotation = document.querySelector('#rotation');
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  const intervalMs = 6000;
  let current = 0;
  let timer;
  let playing = !reducedMotion.matches;
  let overLaunch = false;

  function schedule() {
    clearTimeout(timer);
    if (!playing || cards.length < 2 || document.hidden || overLaunch || document.activeElement === launch) return;
    timer = setTimeout(() => {
      select(current + 1, false);
      schedule();
    }, intervalMs);
  }
  function setPlaying(value) {
    playing = value;
    const label = playing ? '自動切り替えを一時停止' : '自動切り替えを再開';
    rotation.textContent = playing ? 'Ⅱ' : '▶';
    rotation.setAttribute('aria-label', label);
    rotation.title = label;
    schedule();
  }
  function step(delta) {
    select(current + delta);
    schedule();
  }
  function select(index, announce = true) {
    current = (index + cards.length) % cards.length;
    const card = cards[current];
    const heading = card.querySelector('h3');
    const logo = heading.querySelector('.wordmark');
    const art = card.querySelector('.thumb img');
    feature.dataset.type = card.dataset.type;
    title.replaceChildren(logo.cloneNode());
    title.lang = heading.lang || 'ja';
    document.querySelector('#genre').textContent = card.querySelector('.category').textContent;
    document.querySelector('#synopsis').textContent = card.dataset.description;
    document.querySelector('#launch-label').textContent = card.dataset.action;
    launch.href = card.href;
    launch.setAttribute('aria-label', logo.alt + '：' + card.dataset.action);
    image.src = art.src;
    image.alt = art.alt;
    document.querySelector('#position').textContent = String(current + 1).padStart(2, '0');
    if (announce) announcement.textContent = logo.alt + '、' + cards.length + '作品中' + (current + 1) + '番目';
  }
  document.querySelector('#total').textContent = String(cards.length).padStart(2, '0');
  document.querySelector('#prev').addEventListener('click', () => step(-1));
  document.querySelector('#next').addEventListener('click', () => step(1));
  feature.addEventListener('keydown', event => {
    if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
    event.preventDefault();
    step(event.key === 'ArrowRight' ? 1 : -1);
  });
  rotation.hidden = cards.length < 2;
  rotation.addEventListener('click', () => setPlaying(!playing));
  reducedMotion.addEventListener('change', () => setPlaying(!reducedMotion.matches));
  document.addEventListener('visibilitychange', schedule);
  launch.addEventListener('pointerenter', event => {
    if (event.pointerType === 'touch') return;
    overLaunch = true;
    schedule();
  });
  launch.addEventListener('pointerleave', () => {
    overLaunch = false;
    schedule();
  });
  launch.addEventListener('focus', schedule);
  launch.addEventListener('blur', schedule);
  select(0, false);
  feature.hidden = false;
  setPlaying(playing);
})();
