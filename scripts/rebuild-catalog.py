"""Convert legacy large Daily Drop sections into one reusable product catalog.
Keeps stable product anchors; never infers paid fulfillment from a preview.
"""
from pathlib import Path
import re,json,html
p=Path('index.html');s=p.read_text()
if 'id="pack-library"' in s:raise SystemExit('Catalog already migrated; edit catalog items, do not duplicate.')
sections=list(re.finditer(r'<section\b[^>]*class="section drop"[^>]*>.*?</section>',s,re.S))
cards=[]
for m in sections:
 sec=m.group(); sid=re.search(r'id="([^"]+)"',sec).group(1)
 if sid=='drop':continue
 title=re.search(r'<h2([^>]*)>(.*?)</h2>',sec,re.S)
 desc=re.search(r'<p class="effect"([^>]*)>(.*?)</p>',sec,re.S)
 vid=re.search(r'youtube.com/embed/([\w-]+)',sec)
 img=re.search(r'<img[^>]*src="([^"]+)"',sec)
 cover=('images/drop033-cover.jpg' if sid=='drop-033-preview' else img.group(1) if img else 'https://i.ytimg.com/vi/'+vid.group(1)+'/hqdefault.jpg' if vid else 'logo.webp')
 available=sid in ['available-drop','drop-017-preview','drop-014-preview','drop-010-preview','drop-002-preview','drop-001-preview']
 # Already catalogued products are not duplicated; add their stable historical anchor later.
 if available and sid!='available-drop':
  cards.append('<span class="catalog-alias" id="'+sid+'"></span>');continue
 cta='<a class="btn btn-small" href="https://buy.stripe.com/00w8wO6gD929f4L4rUf7i00" target="_blank" rel="noopener" data-i18n="catalog_buy">Buy full pack</a>' if available else '<span class="catalog-status" data-i18n="catalog_preparing">Full pack · preparing delivery</span>'
 cards.append(f'<article class="pack-card" id="{sid}"><div class="preview"><img src="{html.escape(cover)}" alt="{html.escape(re.sub("<.*?>","",title.group(2)))}" loading="lazy"></div><div class="pack-body"><p class="catalog-label" data-i18n="catalog_full">COMPLETE PROMPT PACK</p><h3{title.group(1)}>{title.group(2)}</h3><p{desc.group(1) if desc else ""}>{desc.group(2) if desc else ""}</p><p class="fine" data-i18n="catalog_language">See each pack for its source language and included files.</p><div class="pack-foot"><span class="price" data-price="single"></span>{cta}</div></div></article>')
for m in reversed(sections):
 if 'id="drop"' not in m.group():s=s[:m.start()]+s[m.end():]
s=s.replace('<section class="section archive">','<section id="pack-library" class="section archive">')
s=s.replace('data-i18n="archive_title">Recent drops','data-i18n="archive_title">Full prompt-pack library')
s=s.replace('<div class="pack-grid">','<div class="catalog-toolbar"><label for="catalog-search" data-i18n="catalog_search_label">Find a prompt pack</label><input id="catalog-search" type="search" data-i18n-ph="catalog_search" placeholder="Search stories, styles and effects"><p id="catalog-count" aria-live="polite"></p></div><div class="pack-grid">',1) if '<div class="pack-grid">' in s else s
# Existing grid class is read explicitly to avoid silently losing products.
start=s.index('id="pack-library"'); grid=re.search(r'<div class="([^"]*grid[^"]*)">',s[start:])
if not grid:raise ValueError('Missing existing catalog grid')
pos=start+grid.end();s=s[:pos]+'\n'+ '\n'.join(cards)+s[pos:]
s=s.replace('<a href="#pricing" data-i18n="nav_pricing">','<a href="#pack-library" data-i18n="nav_pricing">')
s=s.replace('<a class="btn btn-ghost" href="#pricing" data-i18n="hero_cta_pricing">','<a class="btn btn-ghost" href="#pack-library" data-i18n="hero_cta_pricing">')
s=s.replace('</body>','<script src="catalog.js?v=20261204"></script>\n</body>')
p.write_text(s)
print('Converted historical sections:',len(sections)-1)
