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
  let chosen = null;
  let timer;
  let playing = !reducedMotion.matches;
  let overLaunch = false;

  function updateVideoPlayback() {
    if (playing && !document.hidden && video.hasAttribute('src')) {
      video.play().catch(() => {});
    } else {
      video.pause();
    }
  }

  function schedule() {
    clearTimeout(timer);
    if (chosen !== null || !playing || cards.length < 2 || document.hidden || overLaunch || document.activeElement === launch) return;
    const interval = cards[current].dataset.video ? videoIntervalMs : stillIntervalMs;
    timer = setTimeout(() => select(current + 1, false), interval);
  }
  function setPlaying(value) {
    playing = value;
    const stillChoice = chosen !== null && !cards[chosen].dataset.video;
    let label = playing ? '動画と自動切り替えを一時停止' : '動画と自動切り替えを再開';
    if (stillChoice) label = '自動切り替えを再開';
    else if (chosen !== null && playing) label = 'プレビュー動画を一時停止';
    rotation.textContent = playing && !stillChoice ? 'Ⅱ' : '▶';
    rotation.setAttribute('aria-label', label);
    rotation.title = label;
    updateVideoPlayback();
    schedule();
  }
  function step(delta) {
    clearChoice();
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
  function clearChoice() {
    if (chosen !== null) cards[chosen].removeAttribute('aria-current');
    chosen = null;
  }
  const cardHint = document.querySelector('#card-hint');
  cardHint.hidden = false;
  cards.forEach((card, index) => {
    card.setAttribute('aria-describedby', 'card-hint new-tab-hint');
    card.addEventListener('click', event => {
      if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      if (chosen === index) return;
      event.preventDefault();
      clearChoice();
      chosen = index;
      card.setAttribute('aria-current', 'true');
      select(index);
      if (feature.getBoundingClientRect().bottom <= 0) feature.scrollIntoView({block: 'end'});
    });
  });
  rotation.addEventListener('click', () => {
    const resume = !playing || (chosen !== null && !cards[chosen].dataset.video);
    if (resume) clearChoice();
    setPlaying(resume);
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

  const library = document.querySelector('.library-rail');
  const list = document.querySelector('#games');
  const libraryPrev = library.querySelector('.library-prev');
  const libraryNext = library.querySelector('.library-next');
  function updateLibraryArrows() {
    const overflow = list.scrollWidth > library.clientWidth + 1;
    libraryPrev.hidden = libraryNext.hidden = !overflow;
    libraryPrev.disabled = list.scrollLeft <= 1;
    libraryNext.disabled = list.scrollLeft + list.clientWidth >= list.scrollWidth - 1;
  }
  function scrollLibrary(direction) {
    const cardWidth = list.firstElementChild.getBoundingClientRect().width;
    const gap = parseFloat(getComputedStyle(list).columnGap);
    list.scrollBy({left: direction * (cardWidth + gap), behavior: reducedMotion.matches ? 'auto' : 'smooth'});
  }
  libraryPrev.addEventListener('click', () => scrollLibrary(-1));
  libraryNext.addEventListener('click', () => scrollLibrary(1));
  list.addEventListener('scroll', updateLibraryArrows, {passive: true});
  new ResizeObserver(updateLibraryArrows).observe(library);
  updateLibraryArrows();

  feature.hidden = false;
  select(0, false);
})();
