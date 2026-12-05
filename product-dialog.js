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
  const preview = document.getElementById('product-video');
  let sourceButton;
  function open(card, button) {
    sourceButton = button;
    const premium = card.dataset.tags.split(' ').includes('premium');
    title.textContent = card.querySelector('h3').textContent;
    const paragraphs = [...card.querySelectorAll('.pack-body > p')].filter(p =>
      !p.matches('.catalog-label,.premium-eyebrow,.premium-included,.fine'));
    description.textContent = paragraphs.map(p=>p.textContent.trim()).join('\n\n');
    badge.textContent = premium ? '✦ PREMIUM' : 'COMPLETE PROMPT PACK';
    dialog.classList.toggle('is-premium', premium);
    const image = card.querySelector('.preview img');
    poster.hidden = !image;
    if (image) { poster.src = image.src; poster.alt = image.alt || title.textContent; }
    const source = card.querySelector('.preview-link');
    const video = source?.dataset.video;
    preview.hidden = !video;
    if (video) preview.href = video;
    buyPrice.textContent = formatPrice(premium ? CONFIG.premiumPrice : CONFIG.singlePrice);
    const existingPackCheckout = card.querySelector('.pack-foot a[href^="https://buy.stripe.com/"]');
    // Owner confirmed the existing $0.99 Stripe link is open for standard packs.
    // Never route a $4.99 Premium product to the $0.99 checkout.
    const checkoutUrl = premium ? null : 'https://buy.stripe.com/00w8wO6gD929f4L4rUf7i00';
    buy.hidden = !checkoutUrl;
    document.getElementById('product-buy-pending').hidden = !!checkoutUrl;
    if (checkoutUrl) buy.href = checkoutUrl;
    else buy.removeAttribute('href');
    availability.textContent = premium ? 'Individual Premium checkout is being prepared.' :
      existingPackCheckout ? 'One-time purchase · $0.99 via Stripe.' :
      'One-time purchase · $0.99 via Stripe. Automatic download for this pack is not yet available.';
    dialog.showModal();
    document.body.classList.add('product-dialog-open');
  }
  cards.forEach(card => {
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
  document.getElementById('product-close').addEventListener('click',()=>dialog.close());
  dialog.addEventListener('click',e=> {
    if (e.target!==dialog) return;
    const r=dialog.getBoundingClientRect();
    if (e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom) dialog.close();
  });
  dialog.addEventListener('close',()=> {document.body.classList.remove('product-dialog-open'); sourceButton?.focus();});
})();
