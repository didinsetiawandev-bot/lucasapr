/**
 * process_pages.js — Rebuild pencapaian.html & pengalaman.html from index.html
 * 
 * Key fixes:
 *  1. pengalaman.html fetches ONLY the 'experience' tab (fast load)
 *  2. pencapaian.html fetches ONLY the 'achievements' tab (fast load)
 *  3. Both pages have the correct two-column or timeline layout
 *  4. Both pages have the correct navbar with proper routing
 *  5. Both pages have the footer
 *  6. No duplicate <body> tags
 */
const fs = require('fs');
const idx = fs.readFileSync('index.html', 'utf8');

// ─── CSS: extract everything inside the single <style> block in <head>
const cssStart = idx.indexOf('<style>');
const cssEnd   = idx.indexOf('</style>') + 8;
const cssBlock = idx.substring(cssStart, cssEnd);

// ─── FOOTER
const footerBlock = fs.readFileSync('_footer.html', 'utf8');

// ─── Modal & overlay HTML (nebulas + modals + loader + toast)
const modalsStart = idx.indexOf('<!-- Background Nebula Atmosphere -->');
const modalsEnd   = idx.indexOf('</div>\n\n  <!-- Header Navigation -->', modalsStart) + 6;
const modalsBlock = idx.substring(modalsStart, modalsEnd);

// ─── DEFAULT_DATA block
const ddStart = idx.indexOf('// GOOGLE SHEET INITIAL DATA');
const ddEnd   = idx.indexOf('\n    // ─── JSONP LOADER');
const defaultDataBlock = idx.substring(ddStart, ddEnd);

// ─── JSONP Loader & parser
const jsonpStart = idx.indexOf('// ─── JSONP LOADER');
const jsonpEnd   = idx.indexOf('\n    function renderWebsite');
const jsonpBlock = idx.substring(jsonpStart, jsonpEnd);

// ─── Modal JS
const modalJsStart = idx.indexOf('// Modal Image Preview Controls');
const modalJsEnd   = idx.indexOf('\n    function closeImageModal') + 200; // include closeImageModal
const modalJsEndActual = idx.indexOf('\n    }', modalJsEnd) + 6;  // closing brace of closeImageModal
const modalJsBlock = idx.substring(modalJsStart, modalJsEndActual + 10);

// ─── Common UI JS (theme, navbar scroll, hamburger, scroll animations)
const uiJsStart = idx.indexOf('// Fade out loader & setup theme toggle');
const uiJsEnd   = idx.lastIndexOf('</script>') + 9;
const uiJsBlock = idx.substring(uiJsStart, uiJsEnd);

// ─── Subpage navbar builder
function buildNavbar(activePage) {
  return `  <!-- Header Navigation -->
  <header class="navbar">
    <div class="nav-container">
      <a href="index.html" class="nav-logo" id="nav-logo">Puspa</a>
      <nav class="nav-links">
        <a href="index.html#tentang" class="nav-link">Tentang</a>
        <a href="index.html#keahlian" class="nav-link">Keahlian</a>
        <a href="portofolio.html" class="nav-link">Portofolio</a>
        <a href="index.html#kontak" class="nav-link">Kontak</a>
        <a href="https://www.linkedin.com/in/lspusparatih/" id="nav-linkedin-link" class="nav-linkedin-btn"
          target="_blank" rel="noopener noreferrer" aria-label="LinkedIn Profile">
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"
            stroke-linecap="round" stroke-linejoin="round">
            <path d="M16 8a6 6 0 0 1 6 6v7h-4v-7a2 2 0 0 0-2-2 2 2 0 0 0-2 2v7h-4v-7a6 6 0 0 1 6-6z" />
            <rect x="2" y="9" width="4" height="12" />
            <circle cx="4" cy="4" r="2" />
          </svg>
        </a>
      </nav>
      <div class="nav-right-actions" style="display:flex;align-items:center;gap:12px;">
        <button id="theme-toggle" class="theme-toggle-btn" aria-label="Toggle Dark/Light Mode">
          <svg class="sun-icon" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
            <circle cx="12" cy="12" r="5"/><line x1="12" y1="1" x2="12" y2="3"/><line x1="12" y1="21" x2="12" y2="23"/>
            <line x1="4.22" y1="4.22" x2="5.64" y2="5.64"/><line x1="18.36" y1="18.36" x2="19.78" y2="19.78"/>
            <line x1="1" y1="12" x2="3" y2="12"/><line x1="21" y1="12" x2="23" y2="12"/>
            <line x1="4.22" y1="19.78" x2="5.64" y2="18.36"/><line x1="18.36" y1="5.64" x2="19.78" y2="4.22"/>
          </svg>
          <svg class="moon-icon" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" style="display:none;">
            <path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z"/>
          </svg>
        </button>
        <button class="nav-toggle" id="menu-btn" aria-label="Toggle Mobile Menu">
          <span class="bar"></span><span class="bar"></span><span class="bar"></span>
        </button>
      </div>
    </div>
  </header>

  <!-- Mobile Overlay Menu -->
  <div class="mobile-menu" id="mobile-menu">
    <div class="mobile-menu-links">
      <a href="index.html#tentang" class="mobile-link">Tentang</a>
      <a href="index.html#keahlian" class="mobile-link">Keahlian</a>
      <a href="portofolio.html" class="mobile-link">Portofolio</a>
      <a href="index.html#kontak" class="mobile-link">Kontak</a>
    </div>
  </div>`;
}

// ─── Extract JS blocks from index.html
const slideshowJsStart = idx.indexOf('// ── Slideshow Modal (Experience Gallery)');
const slideshowJsEnd   = idx.indexOf('// Offline toast controller', slideshowJsStart);
const slideshowJsBlock = slideshowJsStart !== -1 && slideshowJsEnd !== -1 
  ? idx.substring(slideshowJsStart, slideshowJsEnd)
  : '';

// ─── Theme init snippet
const themeInitSnippet = `    // Theme initialization
    (function() {
      const savedTheme = localStorage.getItem('theme') || 'light';
      if (savedTheme === 'light') {
        document.body.classList.add('light-theme');
      }
    })();`;

// ─────────────────────────────────────────────────────────────────────────────
// BUILD: pencapaian.html  — only fetches 'achievements' tab
// ─────────────────────────────────────────────────────────────────────────────
const pencapaianHtml = `<!DOCTYPE html>
<html lang="id">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Pencapaian &amp; Sertifikat — Puspa</title>
  <meta name="description" content="Seluruh pencapaian dan sertifikat Lucah Sabrina Puspa Ratih.">
  <link rel="icon" type="image/svg+xml" href="favicon.svg">
  ${cssBlock}
</head>

<body>

${modalsBlock}

${buildNavbar('pencapaian')}

  <main>
    <section id="pencapaian" class="reveal" style="padding-top: 7rem; min-height: 80vh;">
      <div class="container">
        <span class="section-eyebrow">Pencapaian &amp; Sertifikat</span>
        <h2 class="section-heading font-display">Pencapaian &amp; Sertifikat</h2>

        <div class="pencapaian-grid">
          <div class="pencapaian-column">
            <h3>
              <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" style="vertical-align: text-bottom; margin-right: 6px; color: var(--accent-orchid);">
                <polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"></polygon>
              </svg>
              Pencapaian
            </h3>
            <div class="cards-list" id="prestasi-list">
              <p style="opacity:0.5;font-size:14px;">Memuat data...</p>
            </div>
          </div>
          <div class="pencapaian-column">
            <h3>
              <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" style="vertical-align: text-bottom; margin-right: 6px; color: var(--accent-orchid);">
                <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"></path>
                <polyline points="14 2 14 8 20 8"></polyline>
                <line x1="16" y1="13" x2="8" y2="13"></line>
                <line x1="16" y1="17" x2="8" y2="17"></line>
                <polyline points="10 9 9 9 8 9"></polyline>
              </svg>
              Sertifikat
            </h3>
            <div class="cards-list" id="sertifikat-list">
              <p style="opacity:0.5;font-size:14px;">Memuat data...</p>
            </div>
          </div>
        </div>
      </div>
    </section>
  </main>

  ${footerBlock}

  <!-- LOAD CONFIGURATION FILE -->
  <script src="config.js"></script>

  <script>
    ${themeInitSnippet}

    ${defaultDataBlock}

    ${jsonpBlock}

    // ─── RENDER ACHIEVEMENTS ONLY ──────────────────────────────────────────
    function renderWebsite(data) {
      const loader = document.getElementById('loader');

      const prestasiCont  = document.getElementById('prestasi-list');
      const sertifikatCont = document.getElementById('sertifikat-list');
      if (!prestasiCont || !sertifikatCont) { if(loader) loader.classList.add('fade-out'); return; }

      prestasiCont.innerHTML  = '';
      sertifikatCont.innerHTML = '';

      const prestasis   = (data.achievements || []).filter(a => (a.type||'').toLowerCase() === 'prestasi');
      const sertifikats = (data.achievements || []).filter(a => (a.type||'').toLowerCase() !== 'prestasi');

      function renderCard(ach, container, isPrestasi) {
        const card = document.createElement('article');
        card.className = isPrestasi ? 'card-achievement reveal' : 'card-cert reveal';
        const hasImage = ach.image && ach.image.trim() !== '' && ach.image !== '#';
        if (hasImage) {
          card.classList.add('has-preview');
          card.addEventListener('click', () => openPreviewModal(ach.image, ach.title, ach.issuer, ach.image, false));
        }
        card.innerHTML = \`
          <span class="year">\${ach.year || ''}</span>
          <h4 class="title">\${ach.title || ''}</h4>
          <p class="issuer">\${ach.issuer || ''}</p>
          <p class="desc">\${ach.description || ''}</p>
        \`;
        container.appendChild(card);
      }

      if (prestasis.length === 0) prestasiCont.innerHTML = '<p style="opacity:0.5;font-size:14px;">Belum ada data.</p>';
      if (sertifikats.length === 0) sertifikatCont.innerHTML = '<p style="opacity:0.5;font-size:14px;">Belum ada data.</p>';
      prestasis.forEach(a => renderCard(a, prestasiCont, true));
      sertifikats.forEach(a => renderCard(a, sertifikatCont, false));

      if (loader) loader.classList.add('fade-out');
      initScrollAnimations();
    }

    // Modal controls
    const imageModal = document.getElementById('image-modal');
    const modalImg   = document.getElementById('modal-img');
    const modalIframe  = document.getElementById('modal-iframe');
    const modalCaption = document.getElementById('modal-caption');
    const modalCloseBtn = document.getElementById('modal-close-btn');
    const modalDownloadBtn = document.getElementById('modal-download-btn');

    function getRawImageUrl(url) {
      if (!url) return url;
      const m = url.match(/drive\\.google\\.com\\/file\\/d\\/([a-zA-Z0-9_-]+)/);
      if (m) return \`https://drive.google.com/thumbnail?id=\${m[1]}&sz=w1200\`;
      const m2 = url.match(/drive\\.google\\.com\\/open\\?id=([a-zA-Z0-9_-]+)/);
      if (m2) return \`https://drive.google.com/thumbnail?id=\${m2[1]}&sz=w1200\`;
      return url;
    }
    function getIframeUrl(url) {
      const m = (url||'').match(/drive\\.google\\.com\\/file\\/d\\/([a-zA-Z0-9_-]+)/);
      return m ? \`https://drive.google.com/file/d/\${m[1]}/preview\` : url;
    }
    function openPreviewModal(url, title, issuer, downloadUrl, isDocument) {
      if (!imageModal) return;
      if (isDocument && modalIframe) { if(modalImg) modalImg.style.display='none'; modalIframe.style.display='block'; modalIframe.src=getIframeUrl(url); }
      else if (modalImg) { if(modalIframe) modalIframe.style.display='none'; modalImg.style.display='block'; modalImg.src=getRawImageUrl(url); }
      if (modalCaption) modalCaption.innerText = \`\${title} — \${issuer}\`;
      if (downloadUrl && modalDownloadBtn) { modalDownloadBtn.href=downloadUrl; modalDownloadBtn.style.display='inline-flex'; }
      else if (modalDownloadBtn) modalDownloadBtn.style.display='none';
      imageModal.classList.add('show'); imageModal.setAttribute('aria-hidden','false'); document.body.style.overflow='hidden';
    }
    function closeImageModal() {
      if (!imageModal) return;
      imageModal.classList.remove('show'); imageModal.setAttribute('aria-hidden','true'); document.body.style.overflow='';
      setTimeout(() => { if(modalImg) modalImg.src=''; if(modalIframe) modalIframe.src=''; }, 300);
    }
    if (modalCloseBtn) modalCloseBtn.addEventListener('click', closeImageModal);
    if (imageModal) imageModal.addEventListener('click', e => { if(e.target===imageModal) closeImageModal(); });
    document.addEventListener('keydown', e => { if(e.key==='Escape') closeImageModal(); });

    // ─── FAST LOADER — only fetch achievements tab ────────────────────────────
    async function initGoogleSheets() {
      const loader = document.getElementById('loader');
      const isPlaceholder = typeof SHEET_ID === 'undefined' || !SHEET_ID.trim() || SHEET_ID === 'TEMPEL_ID_SHEET_KAMU_DI_SINI';
      if (isPlaceholder) { renderWebsite(DEFAULT_DATA); if(loader) loader.classList.add('fade-out'); return; }
      try {
        const [achTable] = await Promise.all([fetchSheetTab(SHEET_ID, 'achievements')]);
        const achievements = gvizToObjects(achTable);
        renderWebsite({ achievements: achievements.length > 0 ? achievements : DEFAULT_DATA.achievements });
      } catch(err) {
        console.warn('[Sheet] Error:', err.message);
        renderWebsite(DEFAULT_DATA);
      }
    }

    ${uiJsBlock}
  </script>
</body>
</html>`;

fs.writeFileSync('pencapaian.html', pencapaianHtml);

// ─────────────────────────────────────────────────────────────────────────────
// BUILD: pengalaman.html — only fetches 'experience' + 'social' tabs
// ─────────────────────────────────────────────────────────────────────────────

// Extract kontak section
const kontakStart = idx.indexOf('<!-- KONTAK SECTION -->');
const kontakEnd   = idx.indexOf('</section>', kontakStart) + 10;
const kontakBlock = idx.substring(kontakStart, kontakEnd);

const pengalamanHtml = `<!DOCTYPE html>
<html lang="id">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Pengalaman &amp; Organisasi — Puspa</title>
  <meta name="description" content="Seluruh pengalaman dan keterlibatan organisasi Lucah Sabrina Puspa Ratih.">
  <link rel="icon" type="image/svg+xml" href="favicon.svg">
  ${cssBlock}
</head>

<body>

${modalsBlock}

${buildNavbar('pengalaman')}

  <main>
    <section id="pengalaman" class="reveal" style="padding-top: 7rem; min-height: 60vh;">
      <div class="container">
        <div style="text-align:center;">
          <span class="section-eyebrow">Pengalaman</span>
          <h2 class="section-heading font-display">Perjalanan &amp; Keterlibatan</h2>
        </div>
        <div class="pengalaman-container" id="experience-container">
          <p style="text-align:center;opacity:0.5;font-size:14px;">Memuat data...</p>
        </div>
      </div>
    </section>

    <hr class="section-divider">

    ${kontakBlock}
  </main>

  ${footerBlock}

  <!-- LOAD CONFIGURATION FILE -->
  <script src="config.js"></script>

  <script>
    ${themeInitSnippet}

    ${defaultDataBlock}

    ${jsonpBlock}

    // ─── RENDER EXPERIENCE ONLY ────────────────────────────────────────────
    function renderWebsite(data) {
      const loader = document.getElementById('loader');

      // Kontak dynamic population
      const linkedinObj = (data.social||[]).find(s => s && s.platform && s.platform.toLowerCase() === 'linkedin');
      const linkedinUrl = linkedinObj ? linkedinObj.url : 'https://www.linkedin.com/in/lspusparatih/';
      const kontakLi = document.getElementById('kontak-linkedin-btn');
      if (kontakLi) kontakLi.setAttribute('href', linkedinUrl);

      const instagramObj = (data.social||[]).find(s => s && s.platform && s.platform.toLowerCase() === 'instagram');
      const igBtn = document.getElementById('kontak-ig-btn');
      if (igBtn) {
        if (instagramObj) {
          igBtn.setAttribute('href', instagramObj.url);
          igBtn.style.display = 'inline-flex';
        } else {
          igBtn.style.display = 'none';
        }
      }

      const emailBtn = document.getElementById('kontak-email-btn');
      if (emailBtn && data.identity && data.identity.email) {
        emailBtn.setAttribute('href', 'mailto:' + data.identity.email);
      }
      const footerLink = document.querySelector('.footer-link');
      if (footerLink) footerLink.setAttribute('href', linkedinUrl);
      const kontakLocation = document.querySelector('#kontak-location');
      if (kontakLocation && data.identity) {
        kontakLocation.innerHTML = \`\${data.identity.location || 'Semarang, Jawa Tengah'} (merantau dari \${data.identity.hometown || 'Jember'})\`;
      }

      // Experience timeline
      const expCont = document.getElementById('experience-container');
      if (expCont) {
        expCont.innerHTML = '';
        (data.experience || []).forEach(exp => renderExperienceCard(exp, expCont));
      }

      // Update footer year dynamically
      const footerYear = document.getElementById('footer-year');
      if (footerYear) {
        footerYear.innerText = new Date().getFullYear();
      }

      if (loader) loader.classList.add('fade-out');
      initScrollAnimations();
    }

    ${fs.readFileSync('_expRenderer.js', 'utf8')}

    // Modal controls (minimal, no CV)
    const imageModal = document.getElementById('image-modal');
    const modalImg   = document.getElementById('modal-img');
    const modalIframe  = document.getElementById('modal-iframe');
    const modalCaption = document.getElementById('modal-caption');
    const modalCloseBtn = document.getElementById('modal-close-btn');
    const modalDownloadBtn = document.getElementById('modal-download-btn');
    function getRawImageUrl(url) {
      if (!url) return url;
      const m = url.match(/drive\\.google\\.com\\/file\\/d\\/([a-zA-Z0-9_-]+)/);
      if (m) return \`https://drive.google.com/thumbnail?id=\${m[1]}&sz=w1200\`;
      return url;
    }
    function getIframeUrl(url) {
      const m = (url||'').match(/drive\\.google\\.com\\/file\\/d\\/([a-zA-Z0-9_-]+)/);
      return m ? \`https://drive.google.com/file/d/\${m[1]}/preview\` : url;
    }
    function openPreviewModal(url, title, issuer, downloadUrl, isDocument) {
      if (!imageModal) return;
      if (isDocument && modalIframe) { if(modalImg) modalImg.style.display='none'; modalIframe.style.display='block'; modalIframe.src=getIframeUrl(url); }
      else if (modalImg) { if(modalIframe) modalIframe.style.display='none'; modalImg.style.display='block'; modalImg.src=getRawImageUrl(url); }
      if (modalCaption) modalCaption.innerText = \`\${title} — \${issuer}\`;
      if (downloadUrl && modalDownloadBtn) { modalDownloadBtn.href=downloadUrl; modalDownloadBtn.style.display='inline-flex'; }
      else if (modalDownloadBtn) modalDownloadBtn.style.display='none';
      imageModal.classList.add('show'); imageModal.setAttribute('aria-hidden','false'); document.body.style.overflow='hidden';
    }
    function closeImageModal() {
      if (!imageModal) return;
      imageModal.classList.remove('show'); imageModal.setAttribute('aria-hidden','true'); document.body.style.overflow='';
      setTimeout(() => { if(modalImg) modalImg.src=''; if(modalIframe) modalIframe.src=''; }, 300);
    }
    if (modalCloseBtn) modalCloseBtn.addEventListener('click', closeImageModal);
    if (imageModal) imageModal.addEventListener('click', e => { if(e.target===imageModal) closeImageModal(); });
    document.addEventListener('keydown', e => { if(e.key==='Escape') closeImageModal(); });

    ${slideshowJsBlock}

    // ─── FAST LOADER — only fetch experience + social tabs ───────────────────
    async function initGoogleSheets() {
      const loader = document.getElementById('loader');
      const isPlaceholder = typeof SHEET_ID === 'undefined' || !SHEET_ID.trim() || SHEET_ID === 'TEMPEL_ID_SHEET_KAMU_DI_SINI';
      if (isPlaceholder) { renderWebsite(DEFAULT_DATA); if(loader) loader.classList.add('fade-out'); return; }
      try {
        const [expTable, socialTable] = await Promise.all([
          fetchSheetTab(SHEET_ID, 'experience'),
          fetchSheetTab(SHEET_ID, 'social')
        ]);
        const experience = gvizToObjects(expTable);
        const social     = gvizToObjects(socialTable);
        renderWebsite({
          identity:    DEFAULT_DATA.identity,
          experience:  experience.length > 0 ? experience : DEFAULT_DATA.experience,
          social:      social.length > 0 ? social : DEFAULT_DATA.social,
          achievements: []
        });
      } catch(err) {
        console.warn('[Sheet] Error:', err.message);
        renderWebsite(DEFAULT_DATA);
      }
    }

    ${uiJsBlock}
  </script>
</body>
</html>`;

fs.writeFileSync('pengalaman.html', pengalamanHtml);

console.log('✅ pencapaian.html and pengalaman.html rebuilt (fast, clean)!');

