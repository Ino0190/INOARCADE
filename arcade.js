(() => {
  const cards = Array.from(document.querySelectorAll('.card'));
  const feature = document.querySelector('#feature');
  const title = document.querySelector('#feature-title');
  const image = document.querySelector('#feature-image');
  const launch = document.querySelector('#launch');
  const announcement = document.querySelector('#announcement');
  const local = ['localhost', '127.0.0.1', '[::1]'].includes(location.hostname);
  if (local && new URLSearchParams(location.search).get('local') === '1') {
    for (const card of cards) card.href = '../' + card.dataset.local;
  }
  let current = 0;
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
  document.querySelector('#prev').addEventListener('click', () => select(current - 1));
  document.querySelector('#next').addEventListener('click', () => select(current + 1));
  feature.addEventListener('keydown', event => {
    if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
    event.preventDefault();
    select(current + (event.key === 'ArrowRight' ? 1 : -1));
  });
  select(0, false);
  feature.hidden = false;
})();
