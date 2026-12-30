#!/usr/bin/env node
/**
 * The Royals Removals — Static Site Generator
 * Reads JSON data + HTML templates → generates static HTML pages into /dist/
 */

const fs = require('fs');
const path = require('path');

// ── Load Data ──────────────────────────────────────────────
const config = JSON.parse(fs.readFileSync(path.join(__dirname, 'data/config.json'), 'utf8'));
const services = JSON.parse(fs.readFileSync(path.join(__dirname, 'data/services.json'), 'utf8'));
const regions = JSON.parse(fs.readFileSync(path.join(__dirname, 'data/areas.json'), 'utf8'));

const DIST = path.join(__dirname, 'dist');
const TEMPLATES = path.join(__dirname, 'templates');

// ── Helpers ────────────────────────────────────────────────
function ensureDir(dir) {
  fs.mkdirSync(dir, { recursive: true });
}

function readTemplate(name) {
  return fs.readFileSync(path.join(TEMPLATES, name), 'utf8');
}

function readPartial(name) {
  return fs.readFileSync(path.join(TEMPLATES, 'partials', name), 'utf8');
}

/** Simple {{variable}} and {{#each}} template engine */
function render(template, vars) {
  let out = template;

  // Handle {{#each items}} ... {{/each}}
  out = out.replace(/\{\{#each\s+(\w+)\}\}([\s\S]*?)\{\{\/each\}\}/g, (_, key, body) => {
    const arr = vars[key];
    if (!Array.isArray(arr)) return '';
    return arr.map((item, i) => {
      const itemVars = typeof item === 'object' ? { ...vars, ...item, _index: i } : { ...vars, _item: item, _index: i };
      return render(body, itemVars);
    }).join('');
  });

  // Handle {{#if var}} ... {{/if}}
  out = out.replace(/\{\{#if\s+(\w+)\}\}([\s\S]*?)\{\{\/if\}\}/g, (_, key, body) => {
    const val = vars[key];
    if (!val || val === 'BLANK' || (Array.isArray(val) && val.length === 0)) return '';
    return render(body, vars);
  });

  // Handle {{variable}}
  out = out.replace(/\{\{(\w+)\}\}/g, (_, key) => {
    const val = vars[key];
    if (val === undefined || val === null) return '';
    if (val === 'BLANK') return '';
    return String(val);
  });

  return out;
}

/** Build a full page by wrapping content in the layout */
function buildPage(content, pageVars) {
  const layout = readTemplate('layout.html');
  const headerHtml = render(readPartial('header.html'), { ...pageVars, headerNavItems: getHeaderNavItems(), mobileNavItems: getMobileNavItems() });
  const footerHtml = render(readPartial('footer.html'), pageVars);
  // Analytics IDs come from config.analytics; 'BLANK' leaves tracking off
  const headHtml = render(readPartial('head.html'), { ...pageVars, ga4Id: (config.analytics || {}).ga4 || 'BLANK', clarityId: (config.analytics || {}).clarity || 'BLANK' });
  const schemaHtml = render(readPartial('schema.html'), pageVars);

  return render(layout, {
    ...pageVars,
    headContent: headHtml,
    headerContent: headerHtml,
    mainContent: content,
    footerContent: footerHtml,
    schemaContent: schemaHtml,
  });
}

function writePage(relPath, html) {
  const filePath = path.join(DIST, relPath);
  ensureDir(path.dirname(filePath));
  fs.writeFileSync(filePath, html, 'utf8');
  console.log(`  ✓ ${relPath}`);
  sitemapUrls.push(relPath.replace(/index\.html$/, '').replace(/\\/g, '/'));
}

// Build common vars used across all pages
function getCommonVars() {
  return {
    businessName: config.business.name,
    phone: config.business.phone,
    phoneTel: config.business.phone.replace(/\s/g, ''),
    phoneDisplay: config.business.phoneDisplay,
    email: config.business.email,
    address: config.business.address.full,
    street: config.business.address.street,
    city: config.business.address.city,
    postcode: config.business.address.postcode,
    hours: config.business.hours,
    domain: config.business.domain,
    siteUrl: config.business.url,
    whatsapp: config.business.social.whatsapp,
    facebook: config.business.social.facebook || 'BLANK',
    instagram: config.business.social.instagram || 'BLANK',
    yearFounded: config.business.yearFounded,
    currentYear: new Date().getFullYear(),
    titleSuffix: config.seo.titleSuffix,
    registrationNumber: config.business.registrationNumber,
    legalName: config.business.legalName,
  };
}

// Header (Next.js design): same links as getNavItems, new markup
const RH_ICONS = {
  '/prices/': '<path d="M20.59 13.41l-7.17 7.17a2 2 0 0 1-2.83 0L2 12V2h10l8.59 8.59a2 2 0 0 1 0 2.82z"/><circle cx="7" cy="7" r="1.5"/>',
  '/reviews/': '<path d="M12 2l3.09 6.26L22 9.27l-5 4.87 1.18 6.88L12 17.77l-6.18 3.25L7 14.14 2 9.27l6.91-1.01z"/>',
  '/insurance/': '<path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/><path d="M9 12l2 2 4-4"/>',
  '/blog/': '<path d="M2 4h6a4 4 0 0 1 4 4v13a3 3 0 0 0-3-3H2z"/><path d="M22 4h-6a4 4 0 0 0-4 4v13a3 3 0 0 1 3-3h7z"/>',
};
const RH_SUB = [
  { href: '/prices/', label: 'Prices' },
  { href: '/reviews/', label: 'Reviews' },
  { href: '/insurance/', label: 'Insurance' },
  { href: '/blog/', label: 'Blog' },
];
const rhIcon = (href, size) => `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${RH_ICONS[href]}</svg>`;
const RH_CHEVRON = '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 9l6 6 6-6"/></svg>';
const RH_ARROW = '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M7 17L17 7M7 7h10v10"/></svg>';

function getHeaderNavItems() {
  const phoneTel = config.business.phone.replace(/\s/g, '');
  return config.nav.map(n => {
    if (n.href === '/about/') {
      const tiles = RH_SUB.map(s => `<li><a href="${s.href}" class="rh__tile"><span class="rh__tile-ic">${rhIcon(s.href, 20)}</span><span class="rh__tile-t">${s.label}</span><span class="rh__tile-arr">${RH_ARROW}</span></a></li>`).join('');
      return `<li class="rh__item rh__item--sub">
                <div class="rh__row"><a href="${n.href}" class="rh__link">${n.label}</a><button type="button" class="rh__sub-btn" aria-label="${n.label} submenu" aria-expanded="false" aria-haspopup="true">${RH_CHEVRON}</button></div>
                <div class="rh__panel"><div class="rh__panel-in"><ul class="rh__grid">${tiles}</ul><div class="rh__strip"><span><span class="rx-dot" aria-hidden="true"></span>${config.business.hours}</span><a href="tel:${phoneTel}">${config.business.phoneDisplay}</a></div></div></div>
              </li>`;
    }
    return `<li class="rh__item"><div class="rh__row"><a href="${n.href}" class="rh__link">${n.label}</a></div></li>`;
  }).join('\n              ');
}

function getMobileNavItems() {
  return config.nav.map((n, i) => {
    const num = `<span class="rh-menu__num">${String(i + 1).padStart(2, '0')}</span>`;
    if (n.href === '/about/') {
      const subs = RH_SUB.map(s => `<li><a href="${s.href}" class="rh-menu__sublink"><span class="rh-menu__subic">${rhIcon(s.href, 20)}</span>${s.label}</a></li>`).join('');
      return `<li class="rh-menu__item" style="--i:${i}"><div class="rh-menu__row"><a href="${n.href}" class="rh-menu__link">${num}${n.label}</a><button type="button" class="rh-menu__subbtn" aria-label="${n.label} submenu" aria-expanded="false" aria-controls="rhMenuSub">${RH_CHEVRON.replace(/width="14" height="14"/, 'width="20" height="20"')}</button></div><ul class="rh-menu__sub" id="rhMenuSub">${subs}</ul></li>`;
    }
    return `<li class="rh-menu__item" style="--i:${i}"><div class="rh-menu__row"><a href="${n.href}" class="rh-menu__link">${num}${n.label}</a></div></li>`;
  }).join('\n          ');
}

// Generate nav HTML from config
function getNavItems() {
  const aboutSubMenu = [
    { href: '/prices/', label: 'Prices' },
    { href: '/reviews/', label: 'Reviews' },
    { href: '/insurance/', label: 'Insurance' },
    { href: '/blog/', label: 'Blog' },
  ];
  return config.nav.map(n => {
    if (n.href === '/about/') {
      const subItems = aboutSubMenu.map(s =>
        `<li><a href="${s.href}">${s.label}</a></li>`
      ).join('');
      return `<li class="nav__item nav__item--dropdown">
                <a href="${n.href}" class="nav__dropdown-toggle">${n.label} <span class="nav__arrow">&#9660;</span></a>
                <ul class="nav__dropdown">${subItems}</ul>
              </li>`;
    }
    return `<li class="nav__item"><a href="${n.href}">${n.label}</a></li>`;
  }).join('\n              ');
}

// Generate service links for footer
function getServiceLinks() {
  return services.filter(s => s.published).map(s =>
    `<li><a href="/services/${s.slug}/">${s.title.replace(/ Birmingham$/, '')}</a></li>`
  ).join('\n              ');
}

// Generate area links for footer
function getAreaLinks() {
  return regions.slice(0, 5).map(r =>
    `<li><a href="/areas/${r.slug}/">${r.name}</a></li>`
  ).join('\n              ');
}

// ── Sitemap Tracking ──────────────────────────────────────
let sitemapUrls = [];

// ── Copy Static Assets ────────────────────────────────────
function copyStatic() {
  console.log('\n📁 Copying static assets...');

  // Copy CSS
  fs.copyFileSync(
    path.join(__dirname, 'styles.css'),
    path.join(DIST, 'styles.css')
  );
  console.log('  ✓ styles.css');

  // Copy JS
  fs.copyFileSync(
    path.join(__dirname, 'script.js'),
    path.join(DIST, 'script.js')
  );
  console.log('  ✓ script.js');

  // Copy images
  const imgSrc = path.join(__dirname, 'images');
  const imgDist = path.join(DIST, 'images');
  ensureDir(imgDist);
  if (fs.existsSync(imgSrc)) {
    fs.readdirSync(imgSrc).forEach(f => {
      fs.copyFileSync(path.join(imgSrc, f), path.join(imgDist, f));
    });
    console.log('  ✓ images/');
  }
}

// ── Homepage preview (Next.js design) helpers ─────────────
function homeRouteSvg(tone) {
  const ink = tone === 'ink';
  const stroke = ink ? '#0E1626' : '#F6F1E8';
  const houseFill = ink ? '#FBF8F3' : '#152036';
  const vanBody = ink ? '#0E1626' : '#F6F1E8';
  const vanCab = ink ? '#1E2B45' : '#D8C29B';
  const d = 'M128 112 C 330 112, 360 50, 600 60 S 860 114, 1058 94';
  const house = (x, y, s, inner) => `<g transform="translate(${x} ${y}) scale(${s})" stroke="${stroke}" stroke-width="1.3" fill="none" stroke-linejoin="round"><ellipse cx="0" cy="2" rx="40" ry="4" fill="${stroke}" fill-opacity=".07" stroke="none"/><path d="M16 -40 V-52 H24 V-32" fill="${houseFill}"/><path d="M-28 0 V-32 L0 -56 L28 -32 V0 Z" fill="${houseFill}"/><path d="M-36 -26 L0 -60 L36 -26" stroke="#B08D57" stroke-width="1.6" stroke-linecap="round"/><path d="M-7 0 V-17 a7 7 0 0 1 14 0 V0" fill="#B08D57" fill-opacity=".18"/><rect x="-20" y="-30" width="9" height="9" rx="1"/><rect x="11" y="-30" width="9" height="9" rx="1"/>${inner}</g>`;
  const trees = [0.17, 0.36, 0.55, 0.74, 0.88].map((t, i) => `<g data-tree="${t}" opacity=".55"><path d="M0 0 V-8" stroke="${stroke}" stroke-width="1.2"/>${i % 2 ? '<path d="M0 -26 L7 -8 H-7 Z" fill="#B08D57" fill-opacity=".25" stroke="#B08D57" stroke-width="1" stroke-linejoin="round"/>' : '<circle cx="0" cy="-14" r="7" fill="#B08D57" fill-opacity=".25" stroke="#B08D57" stroke-width="1"/>'}</g>`).join('');
  const wheel = cx => `<g transform="translate(${cx} -3)"><circle r="4.6" fill="#0E1626" stroke="${ink ? '#FBF8F3' : '#F6F1E8'}" stroke-width="1.3"/><g class="nh-route__wheel"><path d="M-2.4 0 H2.4 M0 -2.4 V2.4" stroke="#B08D57" stroke-width="1"/></g></g>`;
  return `<svg class="nh-route" viewBox="0 -28 1200 178" fill="none" aria-hidden="true" preserveAspectRatio="xMidYMid meet">${trees}
        <path d="${d}" stroke="${stroke}" stroke-opacity=".05" stroke-width="22" stroke-linecap="round"/>
        <path d="${d}" stroke="${stroke}" stroke-opacity=".1" stroke-width="12" stroke-linecap="round"/>
        <path class="nh-route__path nh-route__dash" d="${d}" stroke="${ink ? '#FBF8F3' : '#F6F1E8'}" stroke-opacity=".9" stroke-width="1.2"/>
        <path class="nh-route__trail" d="${d}" stroke="#B08D57" stroke-width="2.4" stroke-linecap="round" opacity=".85" style="stroke-dashoffset:2000"/>
        ${house(74, 118, 1, '<g fill="#D8C29B" stroke="#8C6D3D" stroke-width="1"><rect x="30" y="-12" width="12" height="12" rx="1"/><rect x="44" y="-9" width="9" height="9" rx="1"/><rect x="33" y="-22" width="9" height="10" rx="1"/></g>')}
        ${house(1126, 98, 1.08, '<g class="nh-route__glow" style="opacity:0;transition:opacity .4s" stroke="none"><rect x="-19.5" y="-29.5" width="8" height="8" fill="#D8C29B"/><rect x="11.5" y="-29.5" width="8" height="8" fill="#D8C29B"/><circle cx="0" cy="-82" r="13" fill="#B08D57" fill-opacity=".18"/></g><g stroke="none"><path d="M0 -70 c-6 -7 -9 -11 -9 -15.5 a9 9 0 0 1 18 0 c0 4.5 -3 8.5 -9 15.5z" fill="#B08D57"/><path d="M-4 -86.5 l1.6 3 2.4 -3.6 2.4 3.6 1.6 -3 v4.8 h-8z" fill="#FBF8F3"/></g>')}
        <g class="nh-route__van" style="opacity:0"><ellipse cx="0" cy="1" rx="26" ry="3" fill="#0E1626" fill-opacity=".18"/><rect x="-27" y="-27" width="36" height="23" rx="3" fill="${vanBody}"/><path d="M9 -20 h10 a3 3 0 0 1 2.5 1.3 l5 7.3 V-4 H9 Z" fill="${vanCab}"/><path d="M12 -17.5 h6.5 l4.3 6.2 H12 z" fill="${ink ? '#D8C29B' : '#0E1626'}"/><rect x="-27" y="-8" width="54" height="2" fill="#B08D57"/><path d="M-13.5 -20.5 l2.2 4 3.3 -4.8 3.3 4.8 2.2 -4 v6.5 h-11z" fill="#B08D57"/><rect x="24" y="-9" width="3" height="2.5" rx=".8" fill="#F6F1E8"/>${wheel(-15)}${wheel(15)}</g>
      </svg>`;
}

function homeBoxesSvg() {
  const GROUND = 300, DX = 16, DY = 10;
  const ROW1 = GROUND - 80, ROW2 = ROW1 - DY / 2 - 70, ROW3 = ROW2 - DY / 2 - 64;
  const boxes = [
    { x: 20, y: ROW1, w: 118, h: 80, mark: 'label', handle: true },
    { x: 160, y: ROW1, w: 118, h: 80, mark: 'fragile', handle: true },
    { x: 300, y: ROW1, w: 118, h: 80, mark: 'up', handle: true },
    { x: 98, y: ROW2, w: 116, h: 70, mark: 'label', handle: true },
    { x: 238, y: ROW2, w: 116, h: 70, mark: 'up' },
    { x: 180, y: ROW3, w: 108, h: 64, royal: true },
  ];
  const C = { front: '#D9C3A0', top: '#E8D7B8', side: '#C3A77C', line: '#0E1626', tape: '#EFE3CC', tapeTop: '#F6EEDD' };
  const R = { front: '#0E1626', top: '#1E2B45', side: '#070C16', ribbon: '#B08D57', ribbonTop: '#C9A56B' };
  const delay = i => (0.35 + i * 0.24).toFixed(2);
  const shape = b => {
    const { x, y, w, h } = b; const c = b.royal ? R : C; const mid = x + w / 2;
    const st = `stroke="${C.line}" stroke-opacity="${b.royal ? 0.9 : 0.45}" stroke-width="1.1" stroke-linejoin="round"`;
    let s = `<path d="M${x + w} ${y} L${x + w + DX} ${y - DY} V${y + h - DY} L${x + w} ${y + h} Z" fill="${c.side}" ${st}/>`;
    s += `<path d="M${x} ${y} L${x + DX} ${y - DY} H${x + w + DX} L${x + w} ${y} Z" fill="${c.top}" ${st}/>`;
    s += `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="1.5" fill="${c.front}" ${st}/>`;
    s += `<path d="M${x + DX / 2} ${y - DY / 2} H${x + w + DX / 2}" stroke="${C.line}" stroke-opacity=".25" stroke-width=".9"/>`;
    s += `<path d="M${mid - 8} ${y} L${mid - 8 + DX} ${y - DY} H${mid + 8 + DX} L${mid + 8} ${y} Z" fill="${b.royal ? R.ribbonTop : C.tapeTop}" opacity=".95"/>`;
    s += `<rect x="${mid - 8}" y="${y}" width="16" height="${b.royal ? h : 16}" fill="${b.royal ? R.ribbon : C.tape}" opacity=".95"/>`;
    if (b.royal) s += `<rect x="${x}" y="${y + h / 2 - 5}" width="${w}" height="10" fill="${R.ribbon}" opacity=".95"/>`;
    if (b.handle) s += `<rect x="${mid - 15}" y="${y + 26}" width="30" height="7" rx="3.5" fill="${C.line}" fill-opacity=".55"/>`;
    if (b.mark === 'label') s += `<rect x="${x + 12}" y="${y + h - 30}" width="34" height="20" rx="1.5" fill="#FBF8F3" stroke="${C.line}" stroke-opacity=".3" stroke-width=".8"/><path d="M${x + 16} ${y + h - 24} h22 M${x + 16} ${y + h - 19} h16 M${x + 16} ${y + h - 14} h19" stroke="${C.line}" stroke-opacity=".35" stroke-width=".9"/>`;
    if (b.mark === 'fragile') s += `<g stroke="#8C6D3D" stroke-width="1.3" fill="none" stroke-linecap="round" transform="translate(${x + 24} ${y + h - 34})"><path d="M-6 0 h12 l-1.5 8 a4.5 4.5 0 0 1 -9 0 z"/><path d="M0 12.5 V20 M-4.5 20 h9"/><path d="M1.5 1 l-2.5 3.5 2 1.5 -2 3" stroke-width="1"/></g>`;
    if (b.mark === 'up') s += `<g stroke="#8C6D3D" stroke-width="1.4" fill="none" stroke-linecap="round" stroke-linejoin="round" transform="translate(${x + w - 28} ${y + h - 14})"><path d="M-5 0 V-15 M-9 -11 l4 -4 4 4"/><path d="M5 0 V-15 M1 -11 l4 -4 4 4"/><path d="M-10 3 h20"/></g>`;
    if (b.royal) s += `<g transform="translate(${mid} ${y + h / 2})"><circle r="17" fill="${R.front}" stroke="${R.ribbonTop}" stroke-width="1.2"/><path d="M-9 5 L-11 -6 L-4.5 -1 L0 -9 L4.5 -1 L11 -6 L9 5 Z" fill="#D8C29B" stroke="#D8C29B" stroke-width="1" stroke-linejoin="round"/><circle cx="0" cy="-9" r="1.4" fill="#D8C29B"/><circle cx="-11" cy="-6" r="1.2" fill="#D8C29B"/><circle cx="11" cy="-6" r="1.2" fill="#D8C29B"/></g>`;
    return s;
  };
  const royal = boxes[5]; const landed = 0.35 + 5 * 0.24 + 0.52;
  let out = `<svg class="nh-boxes nh-rv" viewBox="0 -14 450 334" aria-hidden="true"><defs><clipPath id="nhRoyalFront"><rect x="${royal.x}" y="${royal.y}" width="${royal.w}" height="${royal.h}" rx="1.5"/></clipPath><linearGradient id="nhShine" x1="0" x2="1"><stop offset="0" stop-color="#fff" stop-opacity="0"/><stop offset=".5" stop-color="#fff" stop-opacity=".28"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></linearGradient></defs>`;
  out += `<ellipse cx="228" cy="${GROUND + 6}" rx="222" ry="10" fill="#0E1626" fill-opacity=".05"/><line x1="4" y1="${GROUND}" x2="446" y2="${GROUND}" stroke="#0E1626" stroke-opacity=".25"/>`;
  boxes.forEach((b, i) => {
    out += `<ellipse class="nh-box-shadow" style="--d:${delay(i)}s" cx="${b.x + b.w / 2 + DX / 2}" cy="${b.y + b.h}" rx="${b.w / 2 + 4}" ry="4" fill="#0E1626" fill-opacity=".16"/>`;
    out += `<g class="nh-box" style="--d:${delay(i)}s">${shape(b)}</g>`;
  });
  out += `<g clip-path="url(#nhRoyalFront)"><g transform="skewX(-18)"><rect class="nh-shine-rect" x="${royal.x + 20}" y="${royal.y - 10}" width="46" height="${royal.h + 20}" fill="url(#nhShine)"/></g></g>`;
  [[royal.x + royal.w + 26, royal.y - 18, 1], [royal.x - 14, royal.y - 4, 0.7], [royal.x + royal.w / 2 + 8, royal.y - 30, 0.55]].forEach(([cx, cy, s], k) => {
    out += `<path class="nh-spark" style="--d:${(landed + 0.3 + k * 0.35).toFixed(2)}s" d="M${cx} ${cy - 8 * s} L${cx + 2 * s} ${cy - 2 * s} L${cx + 8 * s} ${cy} L${cx + 2 * s} ${cy + 2 * s} L${cx} ${cy + 8 * s} L${cx - 2 * s} ${cy + 2 * s} L${cx - 8 * s} ${cy} L${cx - 2 * s} ${cy - 2 * s} Z" fill="#B08D57"/>`;
  });
  return out + '</svg>';
}

function homeAreasHtml() {
  const SPOTS = { dudley: [-13, -2], sandwell: [-7, -4], walsall: [-6, -14], wolverhampton: [-20, -12], solihull: [12, 6], coventry: [30, 4], lichfield: [5, -26], redditch: [-2, 23], bromsgrove: [-9, 18], wythall: [1, 13], walmley: [9, -9], 'four-oaks': [5, -15], 'mere-green': [6, -17], hollywood: [-3, 11], boldmere: [4, -9], 'wylde-green': [6, -8], 'barnt-green': [-5, 17], 'cofton-hackett': [-4, 15], 'droitwich-spa': [-15, 27], alcester: [5, 30], tamworth: [19, -20], cannock: [-12, -25], 'royal-leamington-spa': [33, 21], nuneaton: [30, -13] };
  const CX = 200, CY = 165, K = 5.2;
  const [hub, ...rest] = regions;
  const arrow = '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M7 17L17 7M7 7h10v10"/></svg>';
  let routes = '', dots = '';
  rest.forEach((r, i) => {
    const [sx, sy] = SPOTS[r.slug] || [0, 0]; const x = CX + sx * K, y = CY + sy * K;
    const mx = (CX + x) / 2 + (y - CY) * 0.12, my = (CY + y) / 2 - (x - CX) * 0.12;
    const len = Math.ceil(Math.hypot(x - CX, y - CY) * 1.1 + 4);
    routes += `<path class="nh-map__route" data-area="${r.slug}" style="--len:${len};--d:${(0.3 + i * 0.05).toFixed(2)}s" d="M${CX} ${CY} Q${mx.toFixed(1)} ${my.toFixed(1)} ${x.toFixed(1)} ${y.toFixed(1)}"/>`;
    dots += `<circle class="nh-map__halo" data-area="${r.slug}" cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="10"/><circle class="nh-map__dot" data-area="${r.slug}" style="--d:${(0.8 + i * 0.05).toFixed(2)}s" cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="3"/>`;
  });
  const svg = `<svg viewBox="0 0 400 330" preserveAspectRatio="xMidYMid meet" aria-hidden="true"><defs><radialGradient id="nhMapGlow" cx="50%" cy="50%" r="50%"><stop offset="0" stop-color="#B08D57" stop-opacity=".28"/><stop offset="1" stop-color="#B08D57" stop-opacity="0"/></radialGradient><pattern id="nhMapGrid" width="22" height="22" patternUnits="userSpaceOnUse"><path d="M22 0H0V22" fill="none" stroke="#F6F1E8" stroke-opacity=".05"/></pattern></defs><rect width="400" height="330" fill="url(#nhMapGrid)"/><circle cx="${CX}" cy="${CY}" r="150" fill="url(#nhMapGlow)"/>${[40, 85, 130].map(r => `<circle cx="${CX}" cy="${CY}" r="${r}" fill="none" stroke="#D8C29B" stroke-opacity=".14" stroke-dasharray="2 6"/>`).join('')}${routes}${dots}<circle class="nh-map__ping" cx="${CX}" cy="${CY}" r="9" fill="#B08D57"/><circle cx="${CX}" cy="${CY}" r="9" fill="#B08D57" stroke="#0E1626" stroke-width="2"/><path d="M${CX - 4.5} ${CY + 2.5} l-1-5.5 3 2 2.5-4 2.5 4 3-2 -1 5.5z" fill="#0E1626"/></svg>`;
  const items = rest.map(r => `<li><a href="/areas/${r.slug}/" class="nh-area" data-area="${r.slug}"><span>${r.name}</span>${arrow}</a></li>`).join('\n          ');
  return `<div class="nh-areas__grid">
        <div class="nh-map nh-rv" style="--d:.15s">
          <div class="nh-map__view">${svg}<span class="nh-map__label" data-hub="${hub.name}" data-to="" aria-hidden="true"></span></div>
          <a href="/areas/${hub.slug}/" class="nh-map__hub"><span class="nh-map__hub-l"><span class="nh-map__pin" aria-hidden="true"><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 22s7-7.5 7-13a7 7 0 0 0-14 0c0 5.5 7 13 7 13z"/><circle cx="12" cy="9" r="2.5"/></svg></span>${hub.name}</span><span class="nh-map__go" aria-hidden="true"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12h14M12 5l7 7-7 7"/></svg></span></a>
        </div>
        <ul class="nh-area-list">
          ${items}
          <li><a href="/areas/" class="nh-area nh-area--all">+ View All Areas</a></li>
        </ul>
      </div>`;
}

function homeFaqItemsHtml(faqs) {
  return faqs.map((f, i) => `<div class="nh-faq__item nh-rv${i === 0 ? ' is-open' : ''}" style="--d:${(i * 0.05).toFixed(2)}s">
          <button type="button" class="nh-faq__q" id="nh-faq-q-${i}" aria-expanded="${i === 0 ? 'true' : 'false'}" aria-controls="nh-faq-a-${i}"><span class="nh-faq__n nh-num" data-n="${String(i + 1).padStart(2, '0')}" aria-hidden="true"></span><span class="nh-faq__t">${f.question}</span><span class="nh-faq__tg" aria-hidden="true"></span></button>
          <div class="nh-faq__a" id="nh-faq-a-${i}" role="region" aria-labelledby="nh-faq-q-${i}"><div><p>${f.answer}</p></div></div>
        </div>`).join('\n        ');
}

// ── Build Homepage ────────────────────────────────────────
function buildHomepage() {
  console.log('\n🏠 Building homepage...');
  // Homepage template. To roll back to the previous design, change this to 'homepage.html'.
  const HOME_TEMPLATE = 'homepage-next.html';
  const tpl = readTemplate(HOME_TEMPLATE);
  // Build FAQ schema JSON-LD if homeFaqs exist
  const homeFaqs = config.homeFaqs || [];
  let homeFaqSchemaHtml = '';
  if (homeFaqs.length > 0) {
    const faqSchemaItems = homeFaqs.map(faq => `{
      "@type": "Question",
      "name": "${faq.question.replace(/"/g, '\\"')}",
      "acceptedAnswer": {
        "@type": "Answer",
        "text": "${faq.answer.replace(/"/g, '\\"')}"
      }
    }`).join(',\n    ');
    homeFaqSchemaHtml = `<script type="application/ld+json">
  {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    "mainEntity": [
      ${faqSchemaItems}
    ]
  }
  </script>`;
  }

  // WebSite schema
  const websiteSchema = `<script type="application/ld+json">
  {
    "@context": "https://schema.org",
    "@type": "WebSite",
    "name": "${config.business.name}",
    "url": "${config.business.url}",
    "potentialAction": {
      "@type": "SearchAction",
      "target": "${config.business.url}/areas/?q={search_term_string}",
      "query-input": "required name=search_term_string"
    }
  }
  </script>`;

  // Organization schema
  const organizationSchema = `<script type="application/ld+json">
  {
    "@context": "https://schema.org",
    "@type": ["Organization", "LocalBusiness"],
    "name": "${config.business.name}",
    "url": "${config.business.url}",
    "logo": "${config.business.url}/images/logo_trimmed.png",
    "contactPoint": {
      "@type": "ContactPoint",
      "telephone": "${config.business.phone}",
      "contactType": "customer service",
      "areaServed": "GB",
      "availableLanguage": "English"
    }
  }
  </script>`;

  const vars = {
    ...getCommonVars(),
    pageTitle: config.seo.homepageTitle,
    metaDescription: config.seo.homepageDescription,
    canonicalUrl: config.business.url + '/',
    navItems: getNavItems(),
    serviceLinks: getServiceLinks(),
    areaLinks: getAreaLinks(),
    ogType: 'website',
    primaryKeyword: config.seo.homepageKeywords.primary,
    keywords: [config.seo.homepageKeywords.primary, ...(config.seo.homepageKeywords.secondary || [])].join(', '),
    // Data-driven homepage sections
    regionHubs: regions,
    happyMoves: config.business.happyMoves,
    googleRating: config.business.googleRating,
    insuranceCover: config.business.insuranceCover,
    testimonials: config.testimonials || [],
    homeFaqs: homeFaqs,
    homeFaqSchema: homeFaqSchemaHtml,
    websiteSchema: websiteSchema,
    organizationSchema: organizationSchema,
    // Parts of the redesigned homepage (homepage-next.html)
    homeRouteInk: homeRouteSvg('ink'),
    homeRouteIvory: homeRouteSvg('ivory'),
    homeBoxes: homeBoxesSvg(),
    homeAreas: homeAreasHtml(),
    homeFaqItems: homeFaqItemsHtml(homeFaqs),
  };
  // Compress the homepage's own inline styles (comments and spacing only; rules unchanged)
  const minifyCss = css => css
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/\s+/g, ' ')
    .replace(/\s*([{};,])\s*/g, '$1')
    .replace(/;}/g, '}')
    .trim();
  const content = render(tpl, vars).replace(/<style>([\s\S]*?)<\/style>/, (m, css) => `<style>${minifyCss(css)}</style>`);
  const html = buildPage(content, vars);
  writePage('index.html', html);
}

// ── Build Service Pages ───────────────────────────────────
function buildServicePages() {
  console.log('\n🔧 Building service pages...');

  // Service hub. To roll back to the previous design, change this to 'service-hub.html'.
  const SERVICES_HUB_TEMPLATE = 'service-hub-next.html';
  const hubTpl = readTemplate(SERVICES_HUB_TEMPLATE);
  const publishedServices = services.filter(s => s.published);
  // Line icons for the new design (the emoji in services.json stays for older pages)
  const svIcons = {
    'house-removals-services': '<path d="M3 10.5 12 3l9 7.5"/><path d="M5 9.5V21h14V9.5"/><path d="M10 21v-6h4v6"/>',
    'furniture-removals-services': '<path d="M5 11V8a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2v3"/><path d="M3 13a2 2 0 0 1 4 0v1h10v-1a2 2 0 0 1 4 0v5H3z"/><path d="M5 18v2M19 18v2"/>',
    'office-relocation-services': '<rect x="3" y="7" width="18" height="13" rx="2"/><path d="M8 7V5a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2M3 13h18"/>',
    'commercial-removals-services': '<path d="M4 21V5a2 2 0 0 1 2-2h8a2 2 0 0 1 2 2v16"/><path d="M16 9h2a2 2 0 0 1 2 2v10M2 21h20"/><path d="M8 7h4M8 11h4M8 15h4"/>',
    'packing-services': '<path d="M21 8 12 3 3 8v8l9 5 9-5z"/><path d="m3 8 9 5 9-5M12 13v8M7.5 5.5l9 5"/>',
    'man-and-van-services': '<path d="M2 6h12v10H2zM14 9h4l4 4v3h-8"/><circle cx="6" cy="18" r="2"/><circle cx="18" cy="18" r="2"/>',
    'equipment-removals-services': '<path d="M5 3v14a2 2 0 0 0 2 2h13"/><rect x="9" y="7" width="9" height="9" rx="1"/><circle cx="7" cy="20" r="1.5"/>',
    'student-removals-services': '<path d="M22 10 12 5 2 10l10 5 10-5z"/><path d="M6 12v5c3 2 9 2 12 0v-5M22 10v5"/>',
  };
  const svIcon = s => svIcons[s.slug]
    ? `<svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round">${svIcons[s.slug]}</svg>`
    : s.icon;
  const nextCardsHtml = publishedServices.map(s => `
        <li class="sv-item"><div class="sv-row">
          <span class="sv-ic" aria-hidden="true">${svIcon(s)}</span>
          <h3>${s.title}</h3>
          <p>${s.heroIntro.substring(0, 150)}...</p>
          <a href="/services/${s.slug}/" class="nh-btn nh-btn--ink">Learn More <svg class="nh-ic" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12h14M12 5l7 7-7 7"/></svg></a>
        </div></li>`).join('');
  const serviceCardsHtml = publishedServices.map(s => `
    <div class="service-card">
      <div class="service-card__body">
        <div class="service-card__icon">${s.icon}</div>
        <h3>${s.title}</h3>
        <p>${s.heroIntro.substring(0, 150)}...</p>
        <a href="/services/${s.slug}/" class="btn btn--gold-outline">Learn More</a>
      </div>
    </div>
  `).join('');

  const hubVars = {
    ...getCommonVars(),
    pageTitle: 'Premium Removal Services | The Royals Removals',
    metaDescription: 'Explore our full range of premium removal services across the West Midlands. House removals, office moves, packing, man and van, and more.',
    canonicalUrl: config.business.url + '/services/',
    navItems: getNavItems(),
    serviceLinks: getServiceLinks(),
    areaLinks: getAreaLinks(),
    ogType: 'website',
    serviceCards: SERVICES_HUB_TEMPLATE === 'service-hub-next.html' ? nextCardsHtml : serviceCardsHtml,
  };
  const hubContent = render(hubTpl, hubVars);
  const hubHtml = buildPage(hubContent, hubVars);
  writePage('services/index.html', hubHtml);

  // Individual service pages
  // Service detail pages. To roll back to the previous design, change this to 'service-page.html'.
  const SERVICE_PAGE_TEMPLATE = process.env.SERVICE_PAGE_TEMPLATE || 'service-page-next.html';
  const serviceTpl = readTemplate(SERVICE_PAGE_TEMPLATE);
  const spTick = '<span class="nh-tick" aria-hidden="true"><svg width="12" height="12" viewBox="0 0 12 12" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M2.5 6.3 5 8.6 9.5 3.6"/></svg></span>';
  const spArrow = '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12h14M12 5l7 7-7 7"/></svg>';
  // Section photo sizes, so the new design can reserve space (no layout shift).
  const keywordImageSizes = {
    '/images/the-royals-removals-birmingham.webp': [960, 1280],
    '/images/the-royals-removals-birmingham15.webp': [1530, 2040],
    '/images/the-royals-removals-birmingham16.webp': [2040, 1530],
    '/images/the-royals-removals-birmingham17.webp': [1476, 1454],
    '/images/the-royals-removals-birmingham18.webp': [1179, 1573],
    '/images/the-royals-removals-birmingham19.webp': [1200, 1600],
    '/images/the-royals-removals-birmingham12.webp': [1530, 2040],
    '/images/the-royals-removals-birmingham8.webp': [1600, 900],
  };
  publishedServices.forEach(s => {
    const includedHtml = s.sections.included.map(item =>
      `<li><span class="check-icon">✓</span> ${item}</li>`
    ).join('\n');

    const whoHtml = s.sections.whoIsItFor.map(item =>
      `<li>${item}</li>`
    ).join('\n');

    const faqHtml = s.sections.faqs.map(faq => `
      <div class="faq-item" onclick="toggleFaq(this)">
        <div class="faq-item__question">
          ${faq.q}
          <span class="faq-item__icon">+</span>
        </div>
        <div class="faq-item__answer">${faq.a}</div>
      </div>
    `).join('');

    const faqSchemaItems = s.sections.faqs.map(faq => `{
      "@type": "Question",
      "name": "${faq.q.replace(/"/g, '\\"')}",
      "acceptedAnswer": {
        "@type": "Answer",
        "text": "${faq.a.replace(/"/g, '\\"')}"
      }
    }`).join(',\n    ');

    // Areas served links
    const areasServedHtml = regions.slice(0, 5).map(r =>
      `<a href="/areas/${r.slug}/" class="area-pill">${r.name}</a>`
    ).join('\n');

    // Related services (pick 3 other published services)
    const relatedServicesHtml = publishedServices
      .filter(other => other.slug !== s.slug)
      .slice(0, 3)
      .map(other => `
        <div class="service-card">
          <div class="service-card__body">
            <div class="service-card__icon">${other.icon || '📦'}</div>
            <h3>${other.title}</h3>
            <p>${(other.heroIntro || '').substring(0, 100)}...</p>
            <a href="/services/${other.slug}/" class="btn btn--gold-outline">Learn More</a>
          </div>
        </div>
      `).join('\n');

    // Keyword section image map (use existing site images)
    const keywordImageMap = {
      'house-removals-services': '/images/the-royals-removals-birmingham.webp',
      'furniture-removals-services': '/images/the-royals-removals-birmingham15.webp',
      'office-relocation-services': '/images/the-royals-removals-birmingham16.webp',
      'commercial-removals-services': '/images/the-royals-removals-birmingham17.webp',
      'packing-services': '/images/the-royals-removals-birmingham18.webp',
      'man-and-van-services': '/images/the-royals-removals-birmingham19.webp',
      'equipment-removals-services': '/images/the-royals-removals-birmingham12.webp',
      'student-removals-services': '/images/the-royals-removals-birmingham8.webp',
    };

    const vars = {
      ...getCommonVars(),
      pageTitle: s.metaTitle,
      metaDescription: s.metaDescription,
      canonicalUrl: `${config.business.url}/services/${s.slug}/`,
      baseUrl: config.business.url,
      keywords: [s.primaryKeyword, ...(s.secondaryKeywords || [])].join(', '),
      navItems: getNavItems(),
      serviceLinks: getServiceLinks(),
      areaLinks: getAreaLinks(),
      ogType: 'website',
      h1: s.h1,
      // Split H1 for modern multi-line heading: "Affordable House Removals Services in West Midlands & Birmingham"
      // → h1FirstWord: "Affordable", h1ServiceName: "House Removals Services"
      h1FirstWord: (() => {
        const cleaned = s.h1.replace(/\s+in\s+West\s+Midlands\s*&?\s*Birmingham$/i, '');
        const words = cleaned.split(' ');
        return words[0];
      })(),
      h1ServiceName: (() => {
        const cleaned = s.h1.replace(/\s+in\s+West\s+Midlands\s*&?\s*Birmingham$/i, '');
        const words = cleaned.split(' ');
        return words.slice(1).join(' ');
      })(),
      heroIntro: s.heroIntro,
      icon: s.icon,
      serviceIntro: s.sections && s.sections.intro ? s.sections.intro.replace(/\n\n/g, '</p><p>') : '',
      includedItems: includedHtml,
      whyChooseUs: s.sections && s.sections.whyChooseUs ? s.sections.whyChooseUs.replace(/\n\n/g, '</p><p>') : '',
      whoIsItFor: whoHtml,
      faqItems: faqHtml,
      hasFaqs: s.sections && s.sections.faqs && s.sections.faqs.length > 0,
      faqSchemaItems: faqSchemaItems,
      areasServed: areasServedHtml,
      relatedServices: relatedServicesHtml,
      slug: s.slug,
      breadcrumbName: s.title,
      // Keyword content section
      keywordSectionTitle: s.keywordSection ? s.keywordSection.title : '',
      keywordSectionImage: keywordImageMap[s.slug] || '/images/the-royals-removals-birmingham.webp',
      keywordSectionImageAlt: s.keywordSection ? s.keywordSection.imageAlt : '',
      keywordSectionContent: s.keywordSection ? s.keywordSection.content.replace(/\n\n/g, '</p><p>') : '',
      // New-design markup for the same content (used by service-page-next.html only)
      spIncluded: s.sections.included.map(item => `<li>${spTick}<span>${item}</span></li>`).join('\n'),
      spWho: s.sections.whoIsItFor.map(item => `<li>${item}</li>`).join('\n'),
      spFaqs: s.sections.faqs.map(faq => `<details class="faq-item"><summary class="faq-item__question"><span class="sp-q">${faq.q}</span><span class="faq-item__icon" aria-hidden="true">+</span></summary><div class="faq-item__answer">${faq.a}</div></details>`).join('\n'),
      spAreas: regions.slice(0, 5).map(r => `<li><a class="nh-area" href="/areas/${r.slug}/">${r.name}${spArrow}</a></li>`).join('\n'),
      spRelated: publishedServices
        .filter(other => other.slug !== s.slug)
        .slice(0, 3)
        .map(other => `<li class="sv-item"><div class="sv-row"><span class="sv-ic" aria-hidden="true">${svIcon(other)}</span><h3>${other.title}</h3><p>${(other.heroIntro || '').substring(0, 100)}...</p><a href="/services/${other.slug}/" class="nh-btn nh-btn--ink" aria-label="Learn more about ${other.title}">Learn More ${spArrow}</a></div></li>`).join('\n'),
      keywordSectionImageW: (keywordImageSizes[keywordImageMap[s.slug]] || [960, 1280])[0],
      keywordSectionImageH: (keywordImageSizes[keywordImageMap[s.slug]] || [960, 1280])[1],
    };
    const content = render(serviceTpl, vars);
    const html = buildPage(content, vars);
    writePage(`services/${s.slug}/index.html`, html);
  });
}

// ── Build Area Pages ──────────────────────────────────────
function buildAreaPages() {
  console.log('\n📍 Building area pages...');

  // Areas hub
  const hubTpl = readTemplate('area-hub-nh.html');
  const regionCardsHtml = regions.map((r, i) => `
    <a href="/areas/${r.slug}/" class="region-card" style="--card-index: ${i}">
      <div class="region-card__accent"></div>
      <div class="region-card__header">
        <div class="region-card__icon-wrap">
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z"/><circle cx="12" cy="10" r="3"/></svg>
        </div>
        <div>
          <h3 class="region-card__title">${r.name}</h3>
          ${r.children.length > 0 ? `<span class="region-card__count">${r.children.length} areas covered</span>` : ''}
        </div>
      </div>
      <div class="region-card__areas">
        ${r.children.slice(0, 6).map(c => `<span class="region-card__tag">${c.name}</span>`).join('')}
        ${r.children.length > 6 ? `<span class="region-card__tag region-card__tag--more">+${r.children.length - 6} more</span>` : ''}
      </div>
      <div class="region-card__footer">
        <span class="region-card__cta">Explore Region <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12h14"/><path d="m12 5 7 7-7 7"/></svg></span>
      </div>
    </a>
  `).join('');

  const hubVars = {
    ...getCommonVars(),
    pageTitle: 'Areas We Serve' + config.seo.titleSuffix,
    metaDescription: 'The Royals Removals covers all areas across Birmingham and the West Midlands. Find your local area for professional, insured house removal services.',
    canonicalUrl: config.business.url + '/areas/',
    navItems: getNavItems(),
    serviceLinks: getServiceLinks(),
    areaLinks: getAreaLinks(),
    ogType: 'website',
    regionCards: regionCardsHtml,
    breadcrumbSchema: `<script type="application/ld+json">
    {
      "@context": "https://schema.org",
      "@type": "BreadcrumbList",
      "itemListElement": [
        { "@type": "ListItem", "position": 1, "name": "Home", "item": "${config.business.url}/" },
        { "@type": "ListItem", "position": 2, "name": "Areas We Serve", "item": "${config.business.url}/areas/" }
      ]
    }
    </script>`,
  };
  const hubContent = render(hubTpl, hubVars);
  const hubHtml = buildPage(hubContent, hubVars);
  writePage('areas/index.html', hubHtml);

  // Region pages + child pages
  const regionTpl = readTemplate('area-region.html');
  const childTpl = readTemplate('area-child.html');

  regions.forEach(region => {
    // Hand-written area pages have their own template
    if (region.customTemplate) {
      buildCustomAreaPage(region);
      // A hub with its own template still builds its village pages below
      if (!region.children.length) return;
    }

    // Region page
    const childLinksHtml = [
      ...region.children.map(c =>
        `<a href="/areas/${region.slug}/${c.slug}/" class="area-pill">${c.name}</a>`
      ),
      ...(region.extraAreas || []).map(slug =>
        `<a href="/areas/${slug}/" class="area-pill">${regions.find(r => r.slug === slug).name}</a>`
      ),
    ].join('\n');

    const serviceLinksHtml = services.filter(s => s.published).map(s =>
      `<li><a href="/services/${s.slug}/">${s.icon} ${s.title}</a></li>`
    ).join('\n');

    const regionFaqsHtml = generateRegionFaqs(region);
    const regionCta = getCtaVariant(region.slug, region.name);
    const regionChildAreaIntro = getChildAreaIntroText(region);
    const regionServicesIntro = getServicesIntroText(region.name);
    const regionTrustNote = getTrustNote(region.name);
    const regionVars = {
      ...getCommonVars(),
      pageTitle: region.metaTitle || `${region.h1}${config.seo.titleSuffix}`,
      metaDescription: region.metaDescription,
      canonicalUrl: `${config.business.url}/areas/${region.slug}/`,
      keywords: [region.primaryKeyword, ...(region.secondaryKeywords || [])].join(', '),
      navItems: getNavItems(),
      serviceLinks: getServiceLinks(),
      areaLinks: getAreaLinks(),
      ogType: 'website',
      h1: region.h1,
      regionName: region.name,
      regionIntro: region.customIntro || region.intro.replace(/\n\n/g, '</p><p>'),
      heroIntro: region.heroIntro || region.customIntro || region.intro.replace(/\n\n/g, '</p><p>'),
      regionLandscape: region.regionLandscape || '',
      propertyTypeSummary: region.propertyTypeSummary || '',
      childAreaIntro: regionChildAreaIntro,
      servicesIntro: regionServicesIntro,
      trustNote: regionTrustNote,
      ctaHeadline: regionCta.headline,
      ctaSub: regionCta.sub,
      ctaButtonText: regionCta.button,
      ctaFormTitle: 'Request a Quick Call Back',
      whyChooseUs: region.whyChooseUs || '',
      logistics: region.logistics || '',
      childAreaLinks: childLinksHtml,
      availableServices: serviceLinksHtml,
      slug: region.slug,
      childCount: region.children.length,
      breadcrumbName: region.name,
      regionFaqs: regionFaqsHtml,
      faqSchema: `<script type="application/ld+json">
      {
        "@context": "https://schema.org",
        "@type": "FAQPage",
        "mainEntity": [
          {
            "@type": "Question",
            "name": "Do you cover ${region.name} for removals?",
            "acceptedAnswer": {
              "@type": "Answer",
              "text": "Yes. We provide professional, fully insured removal services in ${region.name}${region.children.length > 0 ? `, covering all ${region.children.length} local areas` : ''}, including house removals, office moves, and man and van services."
            }
          },
          {
            "@type": "Question",
            "name": "How much does a house removal in ${region.name} cost?",
            "acceptedAnswer": {
              "@type": "Answer",
              "text": "The cost depends on the size of your property, volume of items, and distance. We offer free, no-obligation quotes for all moves in ${region.name} with transparent pricing."
            }
          }
        ]
      }
      </script>`,
      breadcrumbSchema: `<script type="application/ld+json">
      {
        "@context": "https://schema.org",
        "@type": "BreadcrumbList",
        "itemListElement": [
          { "@type": "ListItem", "position": 1, "name": "Home", "item": "${config.business.url}/" },
          { "@type": "ListItem", "position": 2, "name": "Areas We Serve", "item": "${config.business.url}/areas/" },
          { "@type": "ListItem", "position": 3, "name": "${region.name}", "item": "${config.business.url}/areas/${region.slug}/" }
        ]
      }
      </script>`,
      serviceSchema: `<script type="application/ld+json">
      {
        "@context": "https://schema.org",
        "@type": "Service",
        "name": "Removals in ${region.name}",
        "provider": { "@type": "LocalBusiness", "name": "${config.business.name}" },
        "areaServed": { "@type": "State", "name": "${region.name}" },
        "description": "${region.metaDescription}",
        "url": "${config.business.url}/areas/${region.slug}/"
      }
      </script>`
    };
    const regionContent = render(regionTpl, regionVars);
    const regionHtml = buildPage(regionContent, regionVars);
    if (!region.customTemplate) writePage(`areas/${region.slug}/index.html`, regionHtml);

    // Child area pages
    region.children.forEach(child => {
      // Hand-written village pages have their own template, nested under the hub
      if (child.customTemplate) {
        buildCustomAreaPage(child, region);
        return;
      }

      const nearbyHtml = (child.nearbyAreas || []).map(slug => {
        // Check if slug is a top-level region (e.g. bromsgrove, solihull, walsall, dudley)
        const matchedRegion = regions.find(r => r.slug === slug);
        if (matchedRegion) {
          return `<a href="/areas/${slug}/" class="area-pill area-pill--sm">${matchedRegion.name}</a>`;
        }
        // Find the area name from slug across all child areas
        let areaName = slug.split('-').map(w => w.charAt(0).toUpperCase() + w.slice(1)).join(' ');
        for (const r of regions) {
          const found = r.children.find(c => c.slug === slug);
          if (found) {
            areaName = found.name;
            return `<a href="/areas/${r.slug}/${slug}/" class="area-pill area-pill--sm">${areaName}</a>`;
          }
        }
        return `<a href="/areas/" class="area-pill area-pill--sm">${areaName}</a>`;
      }).join('\n');

      const childServiceLinksHtml = services.filter(s => s.published).map(s =>
        `<li><a href="/services/${s.slug}/">${s.icon} ${s.title}</a></li>`
      ).join('\n');

      // Generate unique intro paragraph for this child area
      const childIntro = child.customIntro || generateChildAreaIntro(child, region);
      
      const childFaqs = child.customFaqs ? child.customFaqs.map(fq => `
        <div class="faq-item">
          <h3 class="faq-q">${fq.q}</h3>
          <p class="faq-a">${fq.a}</p>
        </div>
      `).join('\n') : generateChildAreaFaqs(child, region);

      const faqSchemaStr = child.customFaqs ? `
        {
          "@context": "https://schema.org",
          "@type": "FAQPage",
          "mainEntity": [
            ${child.customFaqs.map(fq => `
            {
              "@type": "Question",
              "name": "${fq.q.replace(/"/g, '\\"')}",
              "acceptedAnswer": {
                "@type": "Answer",
                "text": "${fq.a.replace(/"/g, '\\"')}"
              }
            }`).join(',\n')}
          ]
        }
      ` : `
        {
          "@context": "https://schema.org",
          "@type": "FAQPage",
          "mainEntity": [
            {
              "@type": "Question",
              "name": "How much does a removal in ${child.name} cost?",
              "acceptedAnswer": {
                "@type": "Answer",
                "text": "The cost of your removal depends on the size of your property, the volume of items, and the distance to your new address. We provide a free, no-obligation quote specific to your move in ${child.name}. Contact us today for transparent pricing with no hidden fees."
              }
            },
            {
              "@type": "Question",
              "name": "Do you cover ${child.name} for house removals?",
              "acceptedAnswer": {
                "@type": "Answer",
                "text": "Yes. ${child.name} is one of the many areas within ${region.name} that we cover. Our team regularly carries out house removals, furniture moves, and office relocations in and around ${child.name}."
              }
            },
            {
              "@type": "Question",
              "name": "Can I book a last-minute removal in ${child.name}?",
              "acceptedAnswer": {
                "@type": "Answer",
                "text": "We do our best to accommodate short-notice moves subject to availability. Give us a call and we will do everything we can to arrange your move in ${child.name} at a time that suits you."
              }
            }
          ]
        }
      `;

      const childCta = getCtaVariant(child.slug, child.name);
      const childWhyChooseUs = child.whyChooseUs || getWhyChooseUsVariant(child.slug);
      const childLocalMoveProfile = child.localMoveProfile || generateLocalMoveProfile(child, region);
      const childAccessParkingNotes = child.accessParkingNotes || generateAccessParkingNotes(child, region);
      const childHeroSub = child.heroSub || generateHeroSub(child, region);
      const childTrustNote = getTrustNote(child.name);

      const childVars = {
        ...getCommonVars(),
        pageTitle: `House Removals ${child.name}${config.seo.titleSuffix}`,
        metaDescription: `Professional removal services in ${child.name}, ${region.name}. Trusted, insured house movers covering ${child.name} and nearby areas. Free quote from The Royals Removals.`,
        canonicalUrl: `${config.business.url}/areas/${region.slug}/${child.slug}/`,
        navItems: getNavItems(),
        serviceLinks: getServiceLinks(),
        areaLinks: getAreaLinks(),
        ogType: 'website',
        h1: `House Removals in ${child.name}`,
        childName: child.name,
        regionName: region.name,
        regionSlug: region.slug,
        childIntro: childIntro,
        heroSub: childHeroSub,
        localMoveProfile: childLocalMoveProfile,
        accessParkingNotes: childAccessParkingNotes,
        whyChooseUsBlock: childWhyChooseUs,
        whyChooseUs: childWhyChooseUs,
        logistics: child.logistics || '',
        trustNote: childTrustNote,
        ctaHeadline: childCta.headline,
        ctaSub: childCta.sub,
        ctaButtonText: childCta.button,
        ctaFormTitle: 'Request a Quick Call Back',
        nearbyAreaLinks: nearbyHtml,
        availableServices: childServiceLinksHtml,
        childFaqs: childFaqs,
        slug: child.slug,
        breadcrumbName: child.name,
        primaryKeyword: child.primaryKeyword,
        keywords: [child.primaryKeyword, ...(child.secondaryKeywords || [])].join(', '),
        faqSchema: `<script type="application/ld+json">\n${faqSchemaStr}\n</script>`,
        breadcrumbSchema: `<script type="application/ld+json">
        {
          "@context": "https://schema.org",
          "@type": "BreadcrumbList",
          "itemListElement": [
            { "@type": "ListItem", "position": 1, "name": "Home", "item": "${config.business.url}/" },
            { "@type": "ListItem", "position": 2, "name": "Areas We Serve", "item": "${config.business.url}/areas/" },
            { "@type": "ListItem", "position": 3, "name": "${region.name}", "item": "${config.business.url}/areas/${region.slug}/" },
            { "@type": "ListItem", "position": 4, "name": "${child.name}", "item": "${config.business.url}/areas/${region.slug}/${child.slug}/" }
          ]
        }
        </script>`,
        serviceSchema: `<script type="application/ld+json">
        {
          "@context": "https://schema.org",
          "@type": "MovingCompany",
          "name": "${config.business.name}",
          "legalName": "${config.business.legalName || config.business.name}",
          "url": "${config.business.url}",
          "telephone": "${config.business.phone}",
          "email": "${config.business.email}",
          "taxID": "${config.business.registrationNumber || ''}",
          "image": "${config.business.url}/images/og-image.jpg",
          "logo": "${config.business.url}/images/logo_trimmed.png",
          "sameAs": ["${config.business.social.whatsapp}"],
          "address": {
            "@type": "PostalAddress",
            "streetAddress": "${config.business.address.street}",
            "addressLocality": "${config.business.address.city}",
            "postalCode": "${config.business.address.postcode}",
            "addressCountry": "GB"
          },
          "openingHoursSpecification": [
            {
              "@type": "OpeningHoursSpecification",
              "dayOfWeek": ["Monday","Tuesday","Wednesday","Thursday","Friday","Saturday","Sunday"],
              "opens": "07:00",
              "closes": "20:00"
            }
          ],
          "priceRange": "\u00a3\u00a3",
          "areaServed": {
            "@type": "City",
            "name": "${child.name}",
            "containedInPlace": {
              "@type": "AdministrativeArea",
              "name": "${region.name}"
            }
          },
          "hasOfferCatalog": {
            "@type": "OfferCatalog",
            "name": "Removal Services in ${child.name}",
            "itemListElement": [
              { "@type": "Offer", "itemOffered": { "@type": "Service", "name": "House Removals in ${child.name}" } },
              { "@type": "Offer", "itemOffered": { "@type": "Service", "name": "Office Removals in ${child.name}" } },
              { "@type": "Offer", "itemOffered": { "@type": "Service", "name": "Packing Services in ${child.name}" } },
              { "@type": "Offer", "itemOffered": { "@type": "Service", "name": "Man and Van ${child.name}" } }
            ]
          },
          "review": {
            "@type": "Review",
            "reviewRating": { "@type": "Rating", "ratingValue": "5", "bestRating": "5" },
            "author": { "@type": "Organization", "name": "Google Reviews" }
          },
          "aggregateRating": {
            "@type": "AggregateRating",
            "ratingValue": "${config.business.googleRating || '5.0'}",
            "reviewCount": "47",
            "bestRating": "5"
          }
        }
        </script>`
      };
      const childContent = render(childTpl, childVars);
      const childHtml = buildPage(childContent, childVars);
      writePage(`areas/${region.slug}/${child.slug}/index.html`, childHtml);
    });
  });
}

/** Build an area page from its own template, with one JSON-LD graph.
 *  Pass the hub as `parent` for a village page nested at /areas/{hub}/{village}/ */
function buildCustomAreaPage(region, parent) {
  const url = config.business.url;
  // A page can override its own host, e.g. to match the domain Vercel serves it on
  const pageHost = region.canonicalHost || url;
  const pagePath = parent ? `${parent.slug}/${region.slug}` : region.slug;
  const pageUrl = `${pageHost}/areas/${pagePath}/`;
  const orgId = `${url}/#organization`;
  const stripTags = html => html.replace(/<[^>]+>/g, '');

  const faqsHtml = region.customFaqs.map(faq => `
        <details class="faq-item area-faq">
          <summary class="faq-item__question">${region.faqHeadings ? `<h3>${faq.q}</h3>` : faq.q}<span class="faq-item__icon" aria-hidden="true">+</span></summary>
          <div class="faq-item__answer">${faq.a}</div>
        </details>`).join('\n');

  const graph = {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'MovingCompany',
        '@id': orgId,
        name: config.business.name,
        legalName: 'TRSR LTD',
        url,
        logo: `${url}/images/logo_trimmed.png`,
        image: `${url}/images/og-image.jpg`,
        telephone: '+447345624506',
        email: config.business.email,
        priceRange: '£400–£2,500+',
        address: {
          '@type': 'PostalAddress',
          streetAddress: '22 Whitehall Rd, Small Heath',
          addressLocality: 'Birmingham',
          postalCode: 'B9 5EJ',
          addressCountry: 'GB',
        },
        sameAs: [
          config.business.social.facebook,
          config.business.social.instagram,
          'https://www.trustpilot.com/review/theroyalsremovals.co.uk',
        ],
      },
      { '@type': 'WebSite', '@id': `${url}/#website`, url, name: config.business.name, publisher: { '@id': orgId } },
      {
        '@type': 'WebPage',
        '@id': `${pageUrl}#webpage`,
        url: pageUrl,
        name: region.metaTitle,
        description: region.metaDescription,
        isPartOf: { '@id': `${url}/#website` },
        // A page can describe its main photo in full (e.g. caption and where it was taken)
        primaryImageOfPage: { '@type': 'ImageObject', url: `${pageHost}${region.primaryImage || `/images/house-removals-${region.slug}-van-loading.jpg`}`, ...(region.primaryImageDetails || {}) },
        breadcrumb: { '@id': `${pageUrl}#breadcrumb` },
        ...(region.datePublished ? { datePublished: region.datePublished } : {}),
        dateModified: region.dateModified,
        // A hub page lists its village pages; a page can also list them in its data
        ...(region.hasPart ? { hasPart: region.hasPart } : {}),
        ...(!region.hasPart && !parent && region.children && region.children.length ? {
          hasPart: region.children.map(c => ({ '@type': 'WebPage', name: `Removals in ${c.name}`, url: `${pageHost}/areas/${region.slug}/${c.slug}/` })),
        } : {}),
      },
      {
        '@type': 'Service',
        name: region.serviceName || `House removals in ${region.name}`,
        serviceType: 'House removals',
        provider: { '@id': orgId },
        areaServed: region.areaServed,
        url: pageUrl,
        offers: { '@type': 'Offer', priceSpecification: { '@type': 'PriceSpecification', minPrice: region.minPrice || 400, maxPrice: 2500, priceCurrency: 'GBP' } },
      },
      ...(region.extraServices || []).map(s => ({ '@type': 'Service', ...s, provider: { '@id': orgId }, areaServed: region.areaServed, url: pageUrl })),
      {
        '@type': 'BreadcrumbList',
        '@id': `${pageUrl}#breadcrumb`,
        itemListElement: [
          { '@type': 'ListItem', position: 1, name: 'Home', item: `${pageHost}/` },
          { '@type': 'ListItem', position: 2, name: 'Areas', item: `${pageHost}/areas/` },
          ...(parent ? [{ '@type': 'ListItem', position: 3, name: parent.name, item: `${pageHost}/areas/${parent.slug}/` }] : []),
          { '@type': 'ListItem', position: parent ? 4 : 3, name: region.name, item: pageUrl },
        ],
      },
      {
        '@type': 'FAQPage',
        mainEntity: region.customFaqs.map(faq => ({
          '@type': 'Question',
          name: faq.q,
          acceptedAnswer: { '@type': 'Answer', text: stripTags(faq.a) },
        })),
      },
    ],
  };

  const vars = {
    ...getCommonVars(),
    pageTitle: region.metaTitle,
    metaDescription: region.metaDescription,
    canonicalUrl: pageUrl,
    keywords: [region.primaryKeyword, ...(region.secondaryKeywords || [])].join(', '),
    navItems: getNavItems(),
    serviceLinks: getServiceLinks(),
    areaLinks: getAreaLinks(),
    ogType: 'website',
    h1: region.h1,
    regionName: region.name,
    parentName: parent ? parent.name : '',
    parentSlug: parent ? parent.slug : '',
    dateModified: region.dateModified,
    areaFaqs: faqsHtml,
    pageSchema: `<script type="application/ld+json">\n${JSON.stringify(graph, null, 2).replace(/<\//g, '<\\/')}\n</script>`,
  };
  const content = render(readTemplate(region.customTemplate), vars);
  writePage(`areas/${pagePath}/index.html`, buildPage(content, vars));
}

// ── Simple string hash for deterministic variation ─────────
function strHash(str) {
  return str.split('').reduce((a, c) => a + c.charCodeAt(0), 0);
}

/** Generate unique intro content for child area pages (10 patterns) */
function generateChildAreaIntro(child, region) {
  const pt = child.propertyTypes || 'a mix of terraced and semi-detached homes';
  const mainRoad = (child.mainRoads || '').split(',')[0].trim() || 'the main road';
  const intros = [
    `${child.name} is one of those ${region.name} neighbourhoods where character and community go hand in hand. Whether you're leaving a ${pt} you've called home for decades or arriving for the first time, we make sure the move itself is the easiest part of the day.`,
    `Moving in ${child.name} means navigating the practical realities of a busy residential area — and that's where local experience makes a real difference. The Royals Removals has helped families and professionals relocate across ${region.name} for years, with ${child.name} being one of our most regularly served communities.`,
    `House moves in ${child.name} come in all shapes — from compact ${pt} to larger family homes — and each one has its own logistical story. Our team plans every ${child.name} move individually so nothing is left to chance.`,
    `If you're planning a move in ${child.name}, you'll want a removals company that already knows the area and doesn't need to spend the first thirty minutes figuring out where to park. That's exactly what we offer.`,
    `${child.name} sits within one of the most active moving corridors in ${region.name}. We cover moves into and out of ${child.name} on a weekly basis, which means our planning, pricing, and parking knowledge is current and practical.`,
    `Relocating from ${child.name} is often the start of something new — a bigger home, a fresh start, or simply the right neighbourhood at the right time. Our job is to make sure the move itself is smooth, punctual, and stress-free.`,
    `The ${pt} that defines much of ${child.name}'s housing stock brings its own set of practical considerations on moving day. We've done enough ${child.name} moves to know what to bring, how to approach the access, and how to get you in before it gets dark.`,
    `People move to ${child.name} for the community, the schools, the transport links — and they trust us to get their belongings there safely. We've built that trust through straightforward pricing, reliable timekeeping, and a crew that treats your home with respect.`,
    `Our ${child.name} customers tell us the same thing afterwards: they wish they'd called sooner and worried less. We take that as the highest possible review, and we try to earn it on every single job.`,
    `Moving out of — or into — ${child.name} is a decision that usually takes months. We hope getting the removals sorted is the easy part. Give us a call or drop us a WhatsApp and we'll have a no-obligation quote back to you within the hour.`,
  ];
  const hash = strHash(child.slug);
  return intros[hash % intros.length];
}

/** Generate hero subtitle for child area pages */
function generateHeroSub(child, region) {
  const subs = [
    `Professional, careful removal services in ${child.name}, ${region.name}. Local knowledge, fixed pricing, and a team that treats your home with respect.`,
    `Trusted house removals in ${child.name} — fully insured, punctual, and priced transparently. The Royals Removals is your local moving partner.`,
    `Moving in ${child.name}? We cover the area every week. Get a free, no-obligation quote in under 2 minutes.`,
    `Expert removal services in ${child.name}, ${region.name}. We handle the heavy lifting so your moving day runs exactly as planned.`,
    `${child.name} removals done right — experienced crew, protective wrapping, fixed quotes, and same-day response. Call or WhatsApp us today.`,
  ];
  const hash = strHash(child.slug + 'sub');
  return subs[hash % subs.length];
}

/** Generate local move profile paragraph for child area pages */
function generateLocalMoveProfile(child, region) {
  const pt = child.propertyTypes || 'a varied mix of terraced, semi-detached, and modern homes';
  const profiles = [
    `${child.name} is a predominantly residential area featuring ${pt}. Moves here typically involve family households relocating within ${region.name} or arriving from neighbouring boroughs. Properties often have front drives or small forecourts, which can ease loading access — though street parking on residential roads varies by street.`,
    `The housing stock in ${child.name} is largely ${pt}, with most properties offering reasonable ground-floor access for furniture removal. We encounter a mix of owner-occupiers upgrading to larger homes and tenants relocating at end of lease — both require clear, efficient logistics on moving day.`,
    `${child.name}'s residential character is shaped by its ${pt}. This affects everything from the width of staircases to the loading access at the front of the property. Our team comes prepared with the right equipment for the property type and discusses access specifics during your pre-move call.`,
  ];
  const hash = strHash(child.slug + 'profile');
  return profiles[hash % profiles.length];
}

/** Generate access and parking notes for child area pages (10 patterns) */
function generateAccessParkingNotes(child, region) {
  const accessNote = child.accessNotes || 'mostly unrestricted residential parking';
  const mainRoad = (child.mainRoads || '').split(',')[0].trim() || 'the main road through the area';
  const patterns = [
    `Most properties in ${child.name} have ${accessNote}, which means loading access is usually straightforward — though we always confirm the specifics during your pre-move call.`,
    `The streets around ${mainRoad} can become congested mid-morning, so we typically plan loading to start before 9am or after the school run has cleared.`,
    `${child.name} sits close to the Birmingham Clean Air Zone boundary — we confirm your route before the move to make sure there are no unexpected charges.`,
    `Parking suspensions in ${child.name} are available from the local council if you need to reserve loading space. We can guide you through the process if it's your first time.`,
    `Many ${child.name} streets have ${accessNote}, so we factor in a clear drop-off zone as part of your move plan rather than leaving it to chance on the day.`,
    `Access to ${child.name} from ${mainRoad} can be tight for larger vehicles — our team will assess the best approach route during your pre-move call.`,
    `${child.name} properties built before the 1950s often have narrower hallways and tighter stairwells, so we bring a selection of trolley sizes and use multi-person lifts for heavier items.`,
    `For flat moves in ${child.name}, we always confirm lift dimensions and booking requirements with your block management company ahead of the move.`,
    `The ${mainRoad} junction can stack up during peak traffic. Our routing plan uses quieter cut-throughs to keep your van moving and your move on time.`,
    `Loading in ${child.name} works best mid-week — weekend moves near the high street require earlier starts and a bit more co-ordination with parking.`,
  ];
  const hash = strHash(child.slug + 'access');
  return patterns[hash % patterns.length];
}

/** Get Why Choose Us variant (5 variants, assigned by slug hash) */
function getWhyChooseUsVariant(slug) {
  const variants = [
    `Moving day runs to a tight schedule, and we never leave you waiting. Our team arrives at the booked time, works methodically through your home, and wraps up loading faster than most customers expect. Every van is pre-loaded with moving blankets, furniture straps, and floor runners so we hit the ground running from the first minute on site. You'll get a named contact before your move and a follow-up call once you're settled in.`,
    `We treat your belongings the same way we'd treat our own. Furniture is wrapped before it leaves the property, not after it gets to the van. We use double-layer protection on glass-topped furniture and mirrors, carry specialist covers for mattresses, and lay floor runners before we even think about moving the first item. Our goal is a zero-damage move, and that starts with preparation, not luck.`,
    `We operate from Birmingham and we move in Birmingham every week — that means we know the back streets, the permit parking zones, the one-way systems, and the loading constraints before your van even leaves the depot. Local knowledge cuts delays and keeps your move on schedule. We're not a national franchise dispatching a distant crew — we're your local team.`,
    `Our quotes are fixed and itemised. You won't discover extras when the van pulls up. We tell you upfront what the move includes — the vehicle size, the crew, the mileage, and any packing services you've asked for. If something changes on the day, we discuss it before acting. No surprises, no pressure, no invoice that looks nothing like the quote.`,
    `Life doesn't follow a fixed timetable, and neither do we. If your completion date shifts, call us — we'll do our best to accommodate. We offer early-morning starts, weekend availability, and have helped customers who needed to move within 24 hours of contacting us. Our office responds to calls and WhatsApp messages within the hour during business hours, and we keep you updated at every stage.`,
  ];
  const hash = strHash(slug + 'why');
  return variants[hash % variants.length];
}

/** Get CTA wording variant (5 variants, assigned by slug hash) */
function getCtaVariant(slug, areaName) {
  const variants = [
    { headline: `Ready to Book Your ${areaName} Move?`, sub: `Get a free, no-obligation quote in under 2 minutes. We respond within 10–15 minutes during business hours.`, button: 'Get My Free Quote' },
    { headline: `Your ${areaName} Move Deserves a Proper Plan`, sub: `Tell us about your property and moving date — we'll give you a fixed, transparent price with no hidden fees.`, button: 'Start My Quote' },
    { headline: `Let's Get Your ${areaName} Move Sorted`, sub: `Call us, WhatsApp us, or fill in the quick form below. A member of our team will be back to you promptly.`, button: 'Get a Quote Now' },
    { headline: `Moving in ${areaName}? We're Ready When You Are`, sub: `Free quote. Fixed price. Fully insured. Flexible dates. Fill in the form or give us a ring.`, button: 'Request a Quote' },
    { headline: `Take the Stress Out of Moving in ${areaName}`, sub: `Our team handles the heavy lifting — literally. Get your personalised moving quote in minutes.`, button: 'Get My Moving Quote' },
  ];
  const hash = strHash(slug + 'cta');
  return variants[hash % variants.length];
}

/** Get trust note variant (7 sentence openers for short insurance mention) */
function getTrustNote(areaName) {
  const notes = [
    `All moves in ${areaName} are covered by our comprehensive Goods in Transit and Public Liability insurance.`,
    `Our ${areaName} customers benefit from comprehensive Goods in Transit cover up to £50,000 and Public Liability cover up to £5 million.`,
    `Every removal we carry out in ${areaName} is backed by full Goods in Transit and Public Liability insurance for complete peace of mind.`,
    `You can trust us with your ${areaName} move, knowing our team operates with full, industry-standard insurance as standard.`,
    `Moving home in ${areaName} is stress-free with our fully insured service, protecting your items from door to door.`,
    `We don't take chances with your belongings in ${areaName}. Every booking includes £50,000 Goods in Transit cover.`,
    `Your property is fully protected during your ${areaName} relocation, thanks to our £5M Public Liability cover.`
  ];
  const hash = strHash(areaName + 'trust');
  return notes[hash % notes.length];
}

/** Get child area intro text for region page */
function getChildAreaIntroText(region) {
  const intros = [
    `We cover ${region.children.length} areas across ${region.name}. Click on your area to learn more about local services and get a tailored quote.`,
    `From the heart of ${region.name} to its quieter residential edges, our team covers every area below. Select your neighbourhood to see local information and pricing.`,
    `Every area across ${region.name} is covered by our professional removal service. Choose your neighbourhood for local access notes, property insights, and a free quote.`,
  ];
  const hash = strHash(region.slug + 'childintro');
  return intros[hash % intros.length];
}

/** Get services intro text for region page */
function getServicesIntroText(regionName) {
  const intros = [
    `All of our professional removal services are available across ${regionName} and the surrounding area.`,
    `Whether you need a full house removal or a man with a van in ${regionName}, we have the right service for your move.`,
    `From packing to transport and storage, every service is available to customers across ${regionName}.`,
  ];
  const hash = strHash(regionName + 'svc');
  return intros[hash % intros.length];
}

/** Generate FAQ content for region hub pages (6 questions, select 4 by hash) */
function generateRegionFaqs(region) {
  const coverageText = region.children.length > 0
    ? `Yes. We provide professional removal services across all ${region.children.length} areas in ${region.name}, including local and long-distance moves.`
    : `Yes. We provide professional, fully insured removal services throughout ${region.name}. Contact us for a free quote.`;

  const allFaqs = [
    { q: `Do you cover ${region.name} for removals?`, a: coverageText },
    { q: `How much does a house removal in ${region.name} cost?`, a: `The cost depends on the size of your property, volume of items, and distance. We offer free, no-obligation quotes for all moves in ${region.name} with transparent pricing and no hidden fees.` },
    { q: `Do you cover all postcode districts in ${region.name}?`, a: `Yes — we cover the full extent of ${region.name}${region.children.length > 0 ? `, including all ${region.children.length} local areas listed on this page` : ''}. If you're unsure whether your street is within our range, just call or WhatsApp us and we'll confirm immediately.` },
    { q: `Can you help with parking when moving in ${region.name}?`, a: `We advise on applying for temporary parking suspensions where needed. Some streets in ${region.name} require advance notice to the council — we'll flag this during your pre-move call if it applies to your address.` },
    { q: `How far in advance should I book removals in ${region.name}?`, a: `We recommend booking 2–4 weeks ahead once your completion date is confirmed. We also take short-notice bookings when availability allows, so even if your date is close, it's always worth calling.` },
    { q: `Are your removal teams based locally?`, a: `Yes — we operate from Birmingham and our crews are familiar with ${region.name} and the surrounding area. Local knowledge means less time navigating and more time focused on your move.` },
  ];

  // Select 4 FAQs deterministically based on region slug
  const hash = strHash(region.slug);
  const indices = [hash % 6, (hash + 1) % 6, (hash + 2) % 6, (hash + 3) % 6];
  const uniqueIndices = [...new Set(indices)];
  while (uniqueIndices.length < 4) {
    for (let i = 0; i < 6; i++) {
      if (!uniqueIndices.includes(i)) { uniqueIndices.push(i); break; }
    }
  }
  const selectedFaqs = uniqueIndices.slice(0, 4).map(i => allFaqs[i]);

  return selectedFaqs.map(faq => `
    <div class="faq-item" onclick="toggleFaq(this)">
      <div class="faq-item__question">
        ${faq.q}
        <span class="faq-item__icon">+</span>
      </div>
      <div class="faq-item__answer">${faq.a}</div>
    </div>`).join('\n');
}

/** Generate FAQ content for child area pages (10 patterns, pick 4 by hash) */
function generateChildAreaFaqs(child, region) {
  const nearby = (child.nearbyAreas || []).slice(0, 3).map(s => {
    for (const r of regions) {
      const f = r.children.find(c => c.slug === s);
      if (f) return f.name;
    }
    return s.split('-').map(w => w[0].toUpperCase() + w.slice(1)).join(' ');
  });
  const nearby1 = nearby[0] || region.name;
  const nearby2 = nearby[1] || 'the surrounding area';
  const nearby3 = nearby[2] || '';

  const allFaqs = [
    { q: `Do you cover moves both into and out of ${child.name}?`, a: `Yes — we handle removals from ${child.name} to anywhere in the UK, and moves arriving in ${child.name} from other regions. Local moves within ${child.name} are also covered.` },
    { q: `How much do house removals in ${child.name} typically cost?`, a: `Pricing depends on property size, distance, and any extra services. A local move within ${child.name} for a 2–3 bedroom home typically takes 3–5 hours. We'll give you a fixed, itemised quote after a quick consultation — no guessing.` },
    { q: `Can you help with parking when moving in ${child.name}?`, a: `We can advise on applying for a temporary parking suspension with the local authority if your street has permit controls or yellow lines close to your door. We'll flag this as part of your pre-move planning.` },
    { q: `Do you offer packing as well as removals in ${child.name}?`, a: `Yes. We can pack your entire home, specific rooms, or just fragile items like glassware and artwork. We bring all the materials — boxes, bubble wrap, packing paper, and tape.` },
    { q: `How far in advance should I book removals in ${child.name}?`, a: `We recommend booking as soon as your completion date is confirmed — typically 2–4 weeks ahead for standard moves. However, we do take short-notice bookings when availability allows, so even if your date is close, it's worth calling.` },
    { q: `Is parking always available on ${child.name} streets for a removal van?`, a: `It varies by street. Some parts of ${child.name} have unrestricted loading areas; others have controlled zones. We'll discuss the specifics of your address on our pre-move call and help you plan accordingly.` },
    { q: `Are your removal teams based locally?`, a: `Yes — we operate from Birmingham and our crews are familiar with ${child.name} and the surrounding neighbourhoods. That means less time figuring out the route and more time focused on your move.` },
    { q: `What happens if there's a problem on moving day?`, a: `You'll have a direct contact number for your crew leader. If anything unexpected comes up — a delay from your solicitor, a stuck item, a tricky stairwell — we'll adapt on the spot and keep you informed throughout.` },
    { q: `Do you dismantle and reassemble furniture as part of the service?`, a: `Yes, standard dismantling and reassembly (beds, flat-pack wardrobes, dining tables) is included in your quote. We bring the correct tools and take photographs of complex items before disassembly.` },
    { q: `What areas do you cover near ${child.name}?`, a: `We regularly cover ${nearby1}${nearby2 ? ', ' + nearby2 : ''}${nearby3 ? ', and ' + nearby3 : ''} in addition to ${child.name} itself. If you're moving between any of these neighbourhoods, we're well placed to help.` },
  ];

  // Pick 4 FAQs deterministically, ensuring no two adjacent pages share the same 4
  const hash = strHash(child.slug + 'faq');
  const start = hash % 10;
  const indices = [start, (start + 2) % 10, (start + 5) % 10, (start + 7) % 10];
  const uniqueIndices = [...new Set(indices)];
  while (uniqueIndices.length < 4) {
    for (let i = 0; i < 10; i++) {
      if (!uniqueIndices.includes(i)) { uniqueIndices.push(i); break; }
    }
  }
  const selectedFaqs = uniqueIndices.slice(0, 4).map(i => allFaqs[i]);

  return selectedFaqs.map(faq => `
    <div class="faq-item" onclick="toggleFaq(this)">
      <div class="faq-item__question">
        ${faq.q}
        <span class="faq-item__icon">+</span>
      </div>
      <div class="faq-item__answer">${faq.a}</div>
    </div>`).join('\n');
}

// ── Build Supporting Pages ─────────────────────────────────
function buildSupportingPages() {
  console.log('\n📄 Building supporting pages...');
  const supportPages = ['about', 'prices', 'reviews', 'blog-index', 'contact', 'get-a-quote', 'insurance', 'privacy', 'terms', 'sitemap-page'];

  const pageMeta = {
    'about': { title: 'About Us', slug: 'about', desc: 'Learn about The Royals Removals — Birmingham\'s trusted premium removal company. Our story, values, and commitment to exceptional service.' },
    'prices': { title: 'Removal Prices', slug: 'prices', desc: 'Transparent removal pricing from The Royals Removals. Get a clear, honest quote with no hidden fees for your Birmingham move.' },
    'reviews': { title: 'Customer Reviews', slug: 'reviews', desc: 'Read genuine customer reviews of The Royals Removals. See why Birmingham families trust us with their house and office moves.' },
    'blog-index': { title: 'Blog', slug: 'blog', desc: 'Moving tips, guides, and news from The Royals Removals. Expert advice on house removals, packing, and settling into your new home.' },
    'contact': { title: 'Contact Us', slug: 'contact', desc: 'Contact The Royals Removals for a free removal quote. Call, email, or fill in our contact form. We respond within 10-15 minutes.' },
    'get-a-quote': { title: 'Get a Free Quote', slug: 'get-a-quote', desc: 'Get your free, no-obligation removal quote from The Royals Removals in just 2 minutes. Professional Birmingham removals at honest prices.' },
    'insurance': { title: 'Our Insurance Cover', slug: 'insurance', desc: 'The Royals Removals is a fully insured removal company in Birmingham. Public liability up to £5M and goods in transit up to £50,000 on every move.' },
    'privacy': { title: 'Privacy Policy', slug: 'privacy', desc: 'Privacy policy for The Royals Removals. How we collect, use, and protect your personal data.' },
    'terms': { title: 'Terms & Conditions', slug: 'terms', desc: 'Terms and conditions for The Royals Removals services. Read our full terms before booking your removal.' },
    'sitemap-page': { title: 'Sitemap', slug: 'sitemap', desc: 'Full sitemap of The Royals Removals website. Find any page on our site quickly.' },
  };

  supportPages.forEach(page => {
    const meta = pageMeta[page];
    if (!meta) return;

    const tpl = readTemplate(`${page}.html`);
    const vars = {
      ...getCommonVars(),
      pageTitle: meta.title + config.seo.titleSuffix,
      metaDescription: meta.desc,
      canonicalUrl: `${config.business.url}/${meta.slug}/`,
      navItems: getNavItems(),
      serviceLinks: getServiceLinks(),
      areaLinks: getAreaLinks(),
      ogType: 'website',
      breadcrumbName: meta.title,
      slug: meta.slug,
      // For reviews page, inject reviews data
      reviewsData: page === 'reviews' ? config.testimonials.map(t => {
        const initial = t.author.charAt(0);
        const lastParts = t.author.split(' ');
        const lastInitial = lastParts.length > 1 ? lastParts[lastParts.length - 1].charAt(0) : '';
        return `
        <div class="testimonial-card glass-card">
          <div class="testimonial-card__stars">${'⭐'.repeat(t.rating)}</div>
          <p class="testimonial-card__quote">"${t.text}"</p>
          <div class="testimonial-card__author">
            <div class="testimonial-card__avatar">${initial}${lastInitial}</div>
            <div>
              <strong>${t.author}</strong>
              <span>${t.location}</span>
            </div>
          </div>
        </div>`;
      }).join('\n') : '',
      // For sitemap page, inject all links
      allServiceLinks: services.filter(s => s.published).map(s =>
        `<li><a href="/services/${s.slug}/">${s.title}</a></li>`
      ).join('\n'),
      allRegionLinks: regions.map(r =>
        `<li><a href="/areas/${r.slug}/">${r.name}</a> (${r.children.length} areas)</li>`
      ).join('\n'),
    };
    const content = render(tpl, vars);
    const html = buildPage(content, vars);
    writePage(`${meta.slug}/index.html`, html);

  });
}

// ── Generate XML Sitemap ──────────────────────────────────
function generateSitemap() {
  console.log('\n🗺️  Generating split sitemaps...');
  const today = new Date().toISOString().split('T')[0];
  const baseUrl = config.business.url;

  // Categorise URLs into groups
  const pageUrls = [];
  const serviceUrls = [];
  const areaUrls = [];
  const blogUrls = [];

  sitemapUrls.forEach(url => {
    if (url.startsWith('services/')) {
      serviceUrls.push(url);
    } else if (url.startsWith('areas/')) {
      areaUrls.push(url);
    } else if (url.startsWith('blog/')) {
      blogUrls.push(url);
    } else {
      pageUrls.push(url);
    }
  });

  // Helper to build a single sitemap XML
  function buildSitemapXml(urls, defaultPriority) {
    const entries = urls.map(url => {
      const host = (regions.find(r => `areas/${r.slug}/` === url) || {}).canonicalHost;
      const fullUrl = (host || baseUrl) + '/' + url;
      let priority = defaultPriority;
      if (url === '') priority = '1.0';
      else if (url === 'services/' || url === 'areas/') priority = '0.9';
      return `  <url>
    <loc>${fullUrl}</loc>
    <lastmod>${today}</lastmod>
    <changefreq>${url === '' ? 'daily' : url.startsWith('blog/') ? 'monthly' : 'weekly'}</changefreq>
    <priority>${priority}</priority>
  </url>`;
    }).join('\n');

    return `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${entries}
</urlset>`;
  }

  // Write individual sitemaps
  const sitemaps = [
    { file: 'sitemap-pages.xml', urls: pageUrls, priority: '0.6' },
    { file: 'sitemap-services.xml', urls: serviceUrls, priority: '0.8' },
    { file: 'sitemap-areas.xml', urls: areaUrls, priority: '0.7' },
    { file: 'sitemap-blog.xml', urls: blogUrls, priority: '0.6' },
  ];

  sitemaps.forEach(sm => {
    if (sm.urls.length === 0) return;
    const xml = buildSitemapXml(sm.urls, sm.priority);
    fs.writeFileSync(path.join(DIST, sm.file), xml, 'utf8');
    console.log(`  ✓ ${sm.file} (${sm.urls.length} URLs)`);
  });

  // Write sitemap index
  const indexEntries = sitemaps
    .filter(sm => sm.urls.length > 0)
    .map(sm => `  <sitemap>
    <loc>${baseUrl}/${sm.file}</loc>
    <lastmod>${today}</lastmod>
  </sitemap>`)
    .join('\n');

  const sitemapIndex = `<?xml version="1.0" encoding="UTF-8"?>
<sitemapindex xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${indexEntries}
</sitemapindex>`;

  fs.writeFileSync(path.join(DIST, 'sitemap.xml'), sitemapIndex, 'utf8');
  console.log(`  ✓ sitemap.xml (index → ${sitemaps.filter(sm => sm.urls.length > 0).length} sitemaps)`);
}

// ── Generate robots.txt ───────────────────────────────────
function generateRobots() {
  const robots = `User-agent: *
Allow: /

Sitemap: ${config.business.url}/sitemap.xml
Sitemap: ${config.business.url}/sitemap-pages.xml
Sitemap: ${config.business.url}/sitemap-services.xml
Sitemap: ${config.business.url}/sitemap-areas.xml
Sitemap: ${config.business.url}/sitemap-blog.xml
`;
  fs.writeFileSync(path.join(DIST, 'robots.txt'), robots, 'utf8');
  console.log('  ✓ robots.txt');
}

// ── Build Blog Posts ─────────────────────────────────────
function buildBlogPosts() {
  console.log('\n📝 Building blog posts...');
  const tpl = readTemplate('blog-post.html');

  const posts = [
    {
      slug: 'house-clearance-cost-uk',
      h1: 'How Much Does House Clearance Cost in the UK? (2026 Guide)',
      metaTitle: 'House Clearance Cost UK 2026 | The Royals Removals',
      metaDescription: 'How much does house clearance cost in the UK? We break down average prices by property size and share The Royals Removals\' transparent hourly pricing for 2026.',
      category: 'Pricing Guide',
      publishDate: 'March 2026',
      breadcrumbName: 'House Clearance Cost UK 2026',
      articleBody: `
        <p>If you're planning a house clearance, one of the first questions you'll ask is: <strong>how much does it cost?</strong></p>
        <p>The truth is, house clearance costs vary depending on property size, volume of items, access, and time required. In this guide, we'll break down average UK prices and share The Royals Removals' transparent pricing so you know exactly what to expect.</p>

        <h2>💰 Average House Clearance Costs in the UK</h2>
        <p>Typical UK house clearance prices range widely by property size:</p>
        <table>
          <thead><tr><th>Property Size</th><th>Estimated Cost</th></tr></thead>
          <tbody>
            <tr><td>1-Bedroom Property</td><td>£150 – £400</td></tr>
            <tr><td>2-Bedroom Property</td><td>£300 – £700</td></tr>
            <tr><td>3-Bedroom Property</td><td>£500 – £1,200</td></tr>
            <tr><td>4+ Bedroom Property</td><td>£800 – £2,000+</td></tr>
          </tbody>
        </table>
        <p>These are rough estimates. Your final price depends on volume of furniture and waste, access (stairs, lifts, parking), labour required, and disposal fees.</p>

        <h2>🚛 The Royals Removals Pricing</h2>
        <p>At The Royals Removals, pricing is simple, transparent, and based on time and team size.</p>

        <h3>⏱️ Hourly Rate</h3>
        <div class="blog-post__callout">
          <strong>£90 per hour</strong> — Minimum booking: 2 hours
        </div>

        <h3>🏠 House Clearance Cost by Property Size</h3>
        <table>
          <thead><tr><th>Property</th><th>Time Est.</th><th>Price Est.</th></tr></thead>
          <tbody>
            <tr><td>1 Bedroom House</td><td>2–3 hours</td><td>£180 – £270</td></tr>
            <tr><td>2 Bedroom House</td><td>3–5 hours</td><td>£270 – £450</td></tr>
            <tr><td>3 Bedroom House</td><td>5–7 hours</td><td>£450 – £630</td></tr>
            <tr><td>4+ Bedroom House</td><td>7–10+ hours</td><td>£630 – £900+</td></tr>
          </tbody>
        </table>
        <p>👉 These prices include loading, transport, and careful handling of all items.</p>

        <h3>🏢 Flats &amp; Apartments Clearance Costs</h3>
        <table>
          <thead><tr><th>Property</th><th>Price Est.</th></tr></thead>
          <tbody>
            <tr><td>Studio Flat</td><td>£90 – £180</td></tr>
            <tr><td>1 Bed Flat</td><td>£180 – £270</td></tr>
            <tr><td>2 Bed Flat</td><td>£270 – £450</td></tr>
            <tr><td>3 Bed Flat</td><td>£450 – £630</td></tr>
          </tbody>
        </table>

        <h2>🚐 Full-Day Clearance Deals (Best Value)</h2>
        <p>For larger clearances, full-day bookings are more cost-effective:</p>
        <table>
          <thead><tr><th>Package</th><th>Price</th></tr></thead>
          <tbody>
            <tr><td>🚐 1 Man + Van (8 hours)</td><td>£450</td></tr>
            <tr><td>👷 2 Movers + Van (8 hours)</td><td>£700</td></tr>
          </tbody>
        </table>

        <h2>📦 Additional Costs to Consider</h2>
        <p>Some jobs may include extra charges depending on the situation:</p>
        <ul>
          <li><strong>Extra mover:</strong> £25 – £35/hour</li>
          <li><strong>Long-distance mileage:</strong> £1.50 per mile</li>
          <li><strong>Waiting time:</strong> Charged hourly</li>
          <li><strong>Difficult access (stairs, no lift):</strong> May apply</li>
          <li><strong>Congestion/ULEZ charges:</strong> If applicable</li>
        </ul>

        <h2>🪑 Specialist Item Removal Costs</h2>
        <p>Some items require extra care and handling:</p>
        <table>
          <thead><tr><th>Item</th><th>Estimated Cost</th></tr></thead>
          <tbody>
            <tr><td>Upright Piano</td><td>£150 – £250</td></tr>
            <tr><td>Grand Piano</td><td>£300 – £500</td></tr>
            <tr><td>American Fridge Freezer</td><td>£100 – £180</td></tr>
            <tr><td>Sofa (3–4 seater)</td><td>£60 – £120</td></tr>
            <tr><td>Wardrobe (large/heavy)</td><td>£80 – £150</td></tr>
            <tr><td>Pool Table</td><td>£200 – £350</td></tr>
            <tr><td>Heavy Safe</td><td>£200 – £500</td></tr>
          </tbody>
        </table>

        <h2>📦 Packing Services (Optional)</h2>
        <table>
          <thead><tr><th>Service</th><th>Price</th></tr></thead>
          <tbody>
            <tr><td>Partial Packing</td><td>£100 – £180</td></tr>
            <tr><td>Full Packing Service</td><td>£250 – £450</td></tr>
            <tr><td>Packing Materials</td><td>From £50</td></tr>
          </tbody>
        </table>

        <h2>⚠️ What Affects House Clearance Costs?</h2>
        <p>Your final quote may vary based on:</p>
        <ul>
          <li>Amount of items to remove</li>
          <li>Property size and floor level</li>
          <li>Distance between locations</li>
          <li>Parking availability</li>
          <li>Type of items (heavy, bulky, fragile)</li>
        </ul>

        <h2>✅ How to Save Money on House Clearance</h2>
        <ul>
          <li>Declutter before booking</li>
          <li>Separate items for donation or recycling</li>
          <li>Book a full-day service for larger jobs</li>
          <li>Ensure easy access — clear pathways and available parking</li>
        </ul>

        <h2>🏆 Why Choose The Royals Removals?</h2>
        <ul>
          <li>Fully insured and professional Birmingham team</li>
          <li>Transparent hourly pricing — no hidden fees</li>
          <li>Flexible services from small moves to full house clearances</li>
          <li>Fast quote response — typically within 10–15 minutes</li>
          <li>WhatsApp, phone, and online quote available</li>
        </ul>

        <h2>📞 How to Get an Accurate Quote</h2>
        <p>For the most accurate quote, it's always best to:</p>
        <ul>
          <li>Send photos of your items via WhatsApp</li>
          <li>Provide your postcode and access details</li>
          <li>Mention any heavy or specialist items</li>
        </ul>
        <div class="blog-post__callout">
          📱 WhatsApp us at <strong>07345 624506</strong> with photos for the fastest response.
        </div>
      `,
    },
  ];

  posts.forEach(post => {
    // BlogPosting schema
    const blogPostingSchema = `<script type="application/ld+json">
    {
      "@context": "https://schema.org",
      "@type": "BlogPosting",
      "headline": "${post.h1.replace(/"/g, '\\"')}",
      "datePublished": "${post.datePublished || '2026-03-01'}",
      "dateModified": "${new Date().toISOString().split('T')[0]}",
      "author": {
        "@type": "Organization",
        "name": "${config.business.name}"
      },
      "publisher": {
        "@type": "Organization",
        "name": "${config.business.name}",
        "logo": {
          "@type": "ImageObject",
          "url": "${config.business.url}/images/logo_trimmed.png"
        }
      },
      "mainEntityOfPage": "${config.business.url}/blog/${post.slug}/",
      "description": "${post.metaDescription.replace(/"/g, '\\"').replace(/'/g, "\\'")}"
    }
    </script>`;

    // BreadcrumbList schema for blog post
    const blogBreadcrumbSchema = `<script type="application/ld+json">
    {
      "@context": "https://schema.org",
      "@type": "BreadcrumbList",
      "itemListElement": [
        { "@type": "ListItem", "position": 1, "name": "Home", "item": "${config.business.url}/" },
        { "@type": "ListItem", "position": 2, "name": "Blog", "item": "${config.business.url}/blog/" },
        { "@type": "ListItem", "position": 3, "name": "${post.breadcrumbName.replace(/"/g, '\\"')}", "item": "${config.business.url}/blog/${post.slug}/" }
      ]
    }
    </script>`;

    const blogVars = {
      ...getCommonVars(),
      pageTitle: post.metaTitle,
      metaDescription: post.metaDescription,
      canonicalUrl: `${config.business.url}/blog/${post.slug}/`,
      navItems: getNavItems(),
      serviceLinks: getServiceLinks(),
      areaLinks: getAreaLinks(),
      ogType: 'article',
      h1: post.h1,
      category: post.category,
      publishDate: post.publishDate,
      breadcrumbName: post.breadcrumbName,
      articleBody: post.articleBody,
      blogPostingSchema: blogPostingSchema,
      blogBreadcrumbSchema: blogBreadcrumbSchema,
    };
    const content = render(tpl, blogVars);
    const html = buildPage(content, blogVars);
    writePage(`blog/${post.slug}/index.html`, html);
  });
}

// ── Main Build ────────────────────────────────────────────
function main() {
  console.log('👑 The Royals Removals — Static Site Build\n');
  console.log('═'.repeat(50));

  // Clean dist
  if (fs.existsSync(DIST)) {
    fs.rmSync(DIST, { recursive: true });
  }
  ensureDir(DIST);

  copyStatic();
  buildHomepage();
  buildServicePages();
  buildAreaPages();
  buildSupportingPages();
  buildBlogPosts();
  generateSitemap();
  generateRobots();

  // Summary
  const totalChildren = regions.reduce((sum, r) => sum + r.children.length, 0);
  console.log('\n═'.repeat(50));
  console.log(`\n✅ Build complete!`);
  console.log(`   Pages generated: ${sitemapUrls.length}`);
  console.log(`   Service pages: ${services.filter(s => s.published).length}`);
  console.log(`   Region pages: ${regions.length}`);
  console.log(`   Area pages: ${totalChildren}`);
  console.log(`   Output: ${DIST}`);
}

main();
