/* The library is the single home for earlier Daily Drops. */
(() => {
  const library = document.getElementById('pack-library');
  if (!library) return;
  const cards = [...library.querySelectorAll('article.pack-card')];
  const search = document.getElementById('catalog-search');
  const count = document.getElementById('catalog-count');
  const filter = () => {
    const query = (search.value || '').trim().toLocaleLowerCase();
    let visible = 0;
    cards.forEach(card => {
      card.hidden = !card.textContent.toLocaleLowerCase().includes(query);
      if (!card.hidden) visible++;
    });
    count.textContent = `${visible} / ${cards.length}`;
  };
  search.addEventListener('input', filter);
  document.getElementById('langSwitcher').addEventListener('change', filter);
  filter();
})();
