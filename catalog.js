/* Selected categories use OR; category results combine with search using AND. */
(() => {
  const library = document.getElementById('pack-library');
  if (!library) return;
  const cards = [...library.querySelectorAll('article.pack-card')];
  const search = document.getElementById('catalog-search');
  const count = document.getElementById('catalog-count');
  const empty = document.getElementById('catalog-empty');
  const buttons = [...library.querySelectorAll('[data-filter]')];
  const selected = new Set();
  const filter = () => {
    const query = (search.value || '').trim().toLocaleLowerCase();
    let visible = 0;
    cards.forEach(card => {
      const tags = (card.dataset.tags || '').split(' ');
      const categoryMatches = selected.size === 0 || tags.some(tag => selected.has(tag));
      card.hidden = !categoryMatches || !card.textContent.toLocaleLowerCase().includes(query);
      if (!card.hidden) visible++;
    });
    buttons.forEach(button => button.setAttribute('aria-pressed',
      String(button.dataset.filter === 'all' ? selected.size === 0 : selected.has(button.dataset.filter))));
    count.textContent = `${visible} / ${cards.length}`;
    empty.hidden = visible > 0;
  };
  buttons.forEach(button => button.addEventListener('click', () => {
    const tag = button.dataset.filter;
    if (tag === 'all') selected.clear();
    else if (selected.has(tag)) selected.delete(tag);
    else selected.add(tag);
    filter();
  }));
  document.getElementById('catalog-reset').addEventListener('click', () => {
    selected.clear(); search.value = ''; filter();
  });
  search.addEventListener('input', filter);
  document.getElementById('langSwitcher').addEventListener('change', filter);
  filter();
})();
