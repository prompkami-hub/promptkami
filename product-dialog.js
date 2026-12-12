/* Product details stay out of the compact portrait grid. */
(() => {
  const cards = [...document.querySelectorAll('#pack-library article.pack-card')];
  const dialog = document.getElementById('product-dialog');
  if (!dialog || !cards.length) return;
  const title = document.getElementById('product-title');
  const description = document.getElementById('product-description');
  const poster = document.getElementById('product-poster');
  const badge = document.getElementById('product-tier');
  const buy = document.getElementById('product-buy');
  const buyPrice = document.getElementById('product-buy-price');
  const availability = document.getElementById('product-availability');
  const playButton = document.getElementById('product-play');
  const player = document.getElementById('product-preview-player');
  const youtube = document.getElementById('product-youtube-player');
  const previewStatus = document.getElementById('product-preview-status');
  let activePreview;
  function resolvePreview(value) {
    if (!value) return null;
    try {
      const url = new URL(value, location.href);
      if (!['http:', 'https:'].includes(url.protocol)) return null;
      if (url.origin === location.origin && /\.mp4$/i.test(url.pathname)) return { type: 'mp4', url: url.href };
      const host = url.hostname.replace(/^www\./, '');
      let id;
      if (host === 'youtu.be') id = url.pathname.split('/')[1];
      else if (['youtube.com', 'm.youtube.com', 'youtube-nocookie.com'].includes(host)) {
        id = url.pathname === '/watch' ? url.searchParams.get('v') : url.pathname.match(/^\/(?:shorts|embed)\/([^/]+)/)?.[1];
      }
      if (/^[A-Za-z0-9_-]{11}$/.test(id || '')) return { type: 'youtube', url: 'https://www.youtube.com/embed/' + id + '?autoplay=1&playsinline=1&rel=0' };
    } catch (_) { /* Leave invalid or missing previews unavailable. */ }
    return null;
  }
  function stopPreview() {
    player.pause();
    player.removeAttribute('src');
    player.load();
    player.hidden = true;
    youtube.removeAttribute('src');
    youtube.hidden = true;
    playButton.hidden = false;
  }
  playButton.addEventListener('click', () => {
    if (!activePreview) return;
    playButton.hidden = true;
    previewStatus.textContent = '';
    if (activePreview.type === 'mp4') {
      player.src = activePreview.url;
      player.hidden = false;
      player.focus();
      player.play().catch(() => { previewStatus.textContent = 'Press play in the video controls to start.'; });
    } else {
      youtube.src = activePreview.url;
      youtube.hidden = false;
      youtube.focus();
    }
  });
  let sourceButton;
  function open(card, button) {
    stopPreview();
    sourceButton = button;
    const premium = card.dataset.tier === 'premium';
    title.textContent = card.querySelector('h3').textContent;
    const inclusions = document.getElementById('product-inclusions-detail');
    inclusions.textContent = card.dataset.inclusions || 'Original Chinese guide with 67 shots, character references, image prompts, motion directions and editing notes.';
    const paragraphs = [...card.querySelectorAll('.pack-body > p')].filter(p =>
      !p.matches('.catalog-label,.premium-eyebrow,.premium-included,.fine'));
    description.textContent = paragraphs.map(p=>p.textContent.trim()).join('\n\n');
    badge.textContent = premium ? '✦ PREMIUM' : 'COMPLETE PROMPT PACK';
    dialog.classList.toggle('is-premium', premium);
    const image = card.querySelector('.preview img');
    poster.hidden = !image;
    if (image) { poster.src = image.src; poster.alt = image.alt || title.textContent; }
    const source = card.querySelector('.preview-link');
    activePreview = resolvePreview(source?.dataset.video);
    playButton.disabled = !activePreview;
    playButton.setAttribute('aria-label', 'Play preview: ' + title.textContent);
    previewStatus.textContent = activePreview ? 'Tap the cover to play' : 'Video preview not available.';
    buyPrice.textContent = formatPrice(premium ? CONFIG.premiumPrice : CONFIG.singlePrice);
    const existingPackCheckout = card.querySelector('.pack-foot a[href^="https://buy.stripe.com/"]');
    // Reference identifies the selected pack; it never grants download access.
    const checkout = new URL(CONFIG.checkout[premium ? 'premium' : 'standard']);
    checkout.searchParams.set('client_reference_id', card.id);
    const checkoutUrl = checkout.href;
    buy.hidden = !checkoutUrl;
    document.getElementById('product-buy-pending').hidden = !!checkoutUrl;
    if (checkoutUrl) buy.href = checkoutUrl;
    else buy.removeAttribute('href');
    availability.textContent = premium ? 'One-time purchase · $4.99 for this Premium pack. Payment confirmation and download delivery are separate.' :
      existingPackCheckout ? 'One-time purchase · $0.99 via Stripe.' :
      'One-time purchase · $0.99 via Stripe. Automatic download for this pack is not yet available.';
    dialog.showModal();
    document.body.classList.add('product-dialog-open');
  }
  cards.forEach(card => {
    // Explicit metadata takes precedence; legacy Premium tags remain compatible.
    if (!card.dataset.tier) card.dataset.tier = (card.dataset.tags || '').split(' ').includes('premium') ? 'premium' : 'standard';
    const premium = card.dataset.tier === 'premium';
    card.dataset.price = String(premium ? CONFIG.premiumPrice : CONFIG.singlePrice);
    const priceLabel = document.createElement('span');
    priceLabel.className = 'catalog-product-price';
    priceLabel.textContent = (premium ? '✦ PREMIUM · ' : '') + formatPrice(Number(card.dataset.price));
    card.querySelector('.pack-body').appendChild(priceLabel);
    const source = card.querySelector('.preview-link');
    if (source) { source.dataset.video = source.getAttribute('href'); source.removeAttribute('href'); source.removeAttribute('tabindex'); }
    const button = document.createElement('button');
    button.type = 'button'; button.className = 'product-open';
    button.setAttribute('aria-label', 'View product: '+card.querySelector('h3').textContent);
    button.setAttribute('aria-haspopup','dialog');
    button.addEventListener('click',()=>open(card,button));
    card.appendChild(button);
  });
  document.querySelectorAll('[data-open-membership]').forEach(link => link.addEventListener('click', event => {
    event.preventDefault();
    const card = cards.find(card => card.dataset.tags.split(' ').includes('premium')) || cards[0];
    open(card, link);
  }));
  const openLinkedProduct = () => {
    const id = decodeURIComponent(location.hash.slice(1));
    const card = cards.find(card => card.id === id);
    if (card) open(card, card.querySelector('.product-open'));
  };
  window.addEventListener('hashchange', openLinkedProduct);
  openLinkedProduct();
  document.getElementById('product-close').addEventListener('click',()=>dialog.close());
  dialog.addEventListener('click',e=> {
    if (e.target!==dialog) return;
    const r=dialog.getBoundingClientRect();
    if (e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom) dialog.close();
  });
  dialog.addEventListener('close',()=> {stopPreview(); document.body.classList.remove('product-dialog-open'); sourceButton?.focus();});
})();
