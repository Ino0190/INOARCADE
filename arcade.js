(() => {
  const cards = Array.from(document.querySelectorAll('.card'));
  const feature = document.querySelector('#feature');
  const title = document.querySelector('#feature-title');
  const image = document.querySelector('#feature-image');
  const video = document.querySelector('#feature-video');
  const launch = document.querySelector('#launch');
  const announcement = document.querySelector('#announcement');
  if (!cards.length) return;
  const rotation = document.querySelector('#rotation');
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  const stillIntervalMs = 6000;
  const videoIntervalMs = 9000;
  let current = 0;
  let timer;
  let playing = !reducedMotion.matches;
  let held = false; // ボタンやカードにマウスが乗っている間は、自動で切り替えない

  function updateVideoPlayback() {
    if (playing && !document.hidden && video.hasAttribute('src')) {
      video.play().catch(() => {});
    } else {
      video.pause();
    }
  }

  function schedule() {
    clearTimeout(timer);
    if (!playing || cards.length < 2 || document.hidden || held || document.activeElement === launch) return;
    const interval = cards[current].dataset.video ? videoIntervalMs : stillIntervalMs;
    timer = setTimeout(() => select(current + 1, false), interval);
  }
  function setPlaying(value) {
    playing = value;
    const label = playing ? '動画と自動切り替えを一時停止' : '動画と自動切り替えを再開';
    rotation.textContent = playing ? 'Ⅱ' : '▶';
    rotation.setAttribute('aria-label', label);
    rotation.title = label;
    updateVideoPlayback();
    schedule();
  }
  function step(delta) {
    select(current + delta);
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
    image.src = card.dataset.featureImage || art.src;
    image.alt = card.dataset.featureAlt || art.alt;
    video.hidden = true;
    if (card.dataset.video) {
      video.src = card.dataset.video;
    } else if (video.hasAttribute('src')) {
      video.removeAttribute('src');
      video.load();
    }
    setPlaying(playing);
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

  // カードは1回で開く。マウスを少し止めると、上の大きな枠に紹介が出る。
  let hoverTimer;
  function hold(value) {
    held = value;
    schedule();
  }
  cards.forEach((card, index) => {
    card.addEventListener('pointerenter', event => {
      if (event.pointerType !== 'mouse') return;
      hold(true);
      clearTimeout(hoverTimer);
      if (index !== current) hoverTimer = setTimeout(() => select(index, false), 180);
    });
    card.addEventListener('pointerleave', () => {
      clearTimeout(hoverTimer);
      hold(false);
    });
  });
  video.addEventListener('playing', () => {
    if (!video.paused && video.readyState >= HTMLMediaElement.HAVE_CURRENT_DATA) video.hidden = false;
  });
  video.addEventListener('error', () => { video.hidden = true; });
  reducedMotion.addEventListener('change', () => setPlaying(!reducedMotion.matches));
  document.addEventListener('visibilitychange', () => {
    updateVideoPlayback();
    schedule();
  });
  launch.addEventListener('pointerenter', event => {
    if (event.pointerType !== 'touch') hold(true);
  });
  launch.addEventListener('pointerleave', () => hold(false));
  launch.addEventListener('focus', schedule);
  launch.addEventListener('blur', schedule);

  feature.hidden = false;
  select(0, false);
})();
