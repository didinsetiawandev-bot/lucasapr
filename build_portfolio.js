/**
 * build_portfolio.js — Build portofolio.html from index.html
 * A dedicated all-in-one portfolio page: Keahlian + Pencapaian + Pengalaman
 */
const fs = require('fs');
const idx = fs.readFileSync('index.html', 'utf8');

function extractBetween(html, startStr, endStr) {
  const s = html.indexOf(startStr);
  const e = html.indexOf(endStr, s);
  if (s === -1 || e === -1) return '';
  return html.substring(s, e + endStr.length);
}

// ─── Extract blocks from index.html ───────────────────────────────────────────
const cssStart = idx.indexOf('<style>');
const cssEnd   = idx.indexOf('</style>') + 8;
const cssBlock = idx.substring(cssStart, cssEnd);

const footerStart = idx.indexOf('<!-- FOOTER -->');
const footerEnd   = idx.indexOf('</footer>') + 9;
const footerBlock = idx.substring(footerStart, footerEnd);

const modalsStart = idx.indexOf('<!-- Background Nebula Atmosphere -->');
const modalsEnd   = idx.indexOf('</div>\n\n  <!-- Header Navigation -->', modalsStart) + 6;
const modalsBlock = idx.substring(modalsStart, modalsEnd);

const ddStart = idx.indexOf('// GOOGLE SHEET INITIAL DATA');
const ddEnd   = idx.indexOf('\n    // ─── JSONP LOADER');
const defaultDataBlock = idx.substring(ddStart, ddEnd);

const jsonpStart = idx.indexOf('// ─── JSONP LOADER');
const jsonpEnd   = idx.indexOf('\n    function renderWebsite');
const jsonpBlock = idx.substring(jsonpStart, jsonpEnd);

const uiJsStart = idx.indexOf('// Fade out loader & setup theme toggle');
const uiJsEnd   = idx.lastIndexOf('</script>') + 9;
const uiJsBlock = idx.substring(uiJsStart, uiJsEnd);

const themeInitSnippet = `    (function() {
      const savedTheme = localStorage.getItem('theme') || 'dark';
      if (savedTheme === 'light') document.body.classList.add('light-theme');
    })();`;

function buildNavbar(activePage) {
  return `  <header class="navbar">
    <div class="nav-container">
      <a href="index.html" class="nav-logo" id="nav-logo">Puspa</a>
      <nav class="nav-links">
        <a href="index.html#tentang" class="nav-link">Tentang</a>
        <a href="portofolio.html#keahlian" class="nav-link${activePage==='portofolio'?' active':''}">Portofolio</a>
        <a href="index.html#kontak" class="nav-link">Kontak</a>
        <a href="https://www.linkedin.com/in/lspusparatih/" id="nav-linkedin-link" class="nav-linkedin-btn"
          target="_blank" rel="noopener noreferrer" aria-label="LinkedIn Profile">
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">
            <path d="M16 8a6 6 0 0 1 6 6v7h-4v-7a2 2 0 0 0-2-2 2 2 0 0 0-2 2v7h-4v-7a6 6 0 0 1 6-6z"/>
            <rect x="2" y="9" width="4" height="12"/><circle cx="4" cy="4" r="2"/>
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

  <div class="mobile-menu" id="mobile-menu">
    <div class="mobile-menu-links">
      <a href="index.html#tentang" class="mobile-link">Tentang</a>
      <a href="portofolio.html" class="mobile-link">Portofolio</a>
      <a href="index.html#kontak" class="mobile-link">Kontak</a>
    </div>
  </div>`;
}

// ─── BUILD portofolio.html ─────────────────────────────────────────────────────
const portfolioHtml = `<!DOCTYPE html>
<html lang="id">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Portofolio — Puspa</title>
  <meta name="description" content="Portofolio lengkap Lucah Sabrina Puspa Ratih: keahlian, pencapaian, sertifikat, dan pengalaman organisasi.">
  ${cssBlock}
  <style>
    /* ── Portfolio Page Hero Banner ──────────────── */
    .portfolio-hero {
      padding: 7rem 0 3rem;
      text-align: center;
      position: relative;
    }
    .portfolio-hero-back {
      display: inline-flex;
      align-items: center;
      gap: 6px;
      font-size: 13px;
      font-weight: 500;
      color: var(--text-secondary);
      text-decoration: none;
      margin-bottom: 2rem;
      padding: 6px 14px;
      background: var(--surface);
      border: 1px solid var(--border-subtle);
      border-radius: 20px;
      transition: all 0.2s ease;
    }
    .portfolio-hero-back:hover { 
      color: #fff;
      background: var(--surface-hover);
      border-color: var(--border);
    }
    .portfolio-hero h1 {
      font-family: var(--font-display);
      font-size: clamp(2.8rem, 6vw, 4rem);
      font-weight: 600;
      background: var(--grad-primary);
      -webkit-background-clip: text;
      -webkit-text-fill-color: transparent;
      margin-bottom: 1rem;
      line-height: 1.15;
    }
    .portfolio-hero p {
      font-size: 1.1rem;
      color: var(--text-secondary);
      max-width: 600px;
      margin: 0 auto 2.5rem;
      line-height: 1.6;
    }
    /* Sticky section tabs */
    .portfolio-tabs {
      display: flex;
      gap: 0.75rem;
      justify-content: center;
      flex-wrap: wrap;
      margin-bottom: 0.5rem;
    }
    .portfolio-tab {
      padding: 10px 24px;
      border-radius: 50px;
      font-size: 14px;
      font-weight: 500;
      text-decoration: none;
      border: 1px solid var(--border);
      color: var(--text-primary);
      background: var(--surface);
      transition: all 0.2s ease;
      display: flex;
      align-items: center;
      gap: 8px;
    }
    .portfolio-tab:hover,
    .portfolio-tab.active {
      background: var(--grad-primary);
      border-color: transparent;
      color: #fff;
      transform: translateY(-2px);
      box-shadow: 0 4px 12px rgba(255, 0, 255, 0.2);
    }
    /* sticky tab bar */
    .portfolio-tab-bar {
      position: sticky;
      top: 72px;
      z-index: 100;
      background: var(--bg);
      border-bottom: 1px solid var(--border-subtle);
      padding: 0.75rem 1rem;
      display: flex;
      justify-content: center;
    }
  </style>
</head>

<body>

${modalsBlock}

${buildNavbar('portofolio')}

  <main>
    <!-- PORTFOLIO HERO BANNER -->
    <div class="portfolio-hero">
      <a href="index.html" class="portfolio-hero-back">
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
          <line x1="19" y1="12" x2="5" y2="12"></line>
          <polyline points="12 19 5 12 12 5"></polyline>
        </svg>
        Kembali ke Beranda
      </a>
      <h1>Portofolio Profesional</h1>
      <p>Sebuah rekam jejak perjalanan akademik, pengalaman berorganisasi, dan kompetensi teknis. Siap memberikan dampak nyata untuk langkah karier selanjutnya.</p>
      <div class="portfolio-tabs">
        <a href="#keahlian" class="portfolio-tab">
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><line x1="18" y1="20" x2="18" y2="10"></line><line x1="12" y1="20" x2="12" y2="4"></line><line x1="6" y1="20" x2="6" y2="14"></line></svg>
          Keahlian
        </a>
        <a href="#pencapaian" class="portfolio-tab">
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="8" r="7"></circle><polyline points="8.21 13.89 7 23 12 20 17 23 15.79 13.88"></polyline></svg>
          Pencapaian
        </a>
        <a href="#pengalaman" class="portfolio-tab">
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="2" y="7" width="20" height="14" rx="2" ry="2"></rect><path d="M16 21V5a2 2 0 0 0-2-2h-4a2 2 0 0 0-2 2v16"></path></svg>
          Pengalaman
        </a>
      </div>
    </div>

    <hr class="section-divider">

    <!-- KEAHLIAN SECTION -->
    <section id="keahlian" class="reveal">
      <div class="container">
        <span class="section-eyebrow">Keahlian</span>
        <h2 class="section-heading font-display">Keahlian &amp; Kompetensi</h2>
        <div class="keahlian-grid">
          <div class="card keahlian-card">
            <h3>📊 Technical Skills</h3>
            <div class="chips-container" id="hard-skills-container">
              <span class="chip-hard">Accounting</span>
              <span class="chip-hard">Microsoft Excel</span>
              <span class="chip-hard">Financial Audit</span>
            </div>
          </div>
          <div class="card keahlian-card">
            <h3>🤝 Personal Skills</h3>
            <div class="chips-container" id="soft-skills-container">
              <span class="chip-soft">Leadership</span>
              <span class="chip-soft">Public Speaking</span>
            </div>
          </div>
        </div>
      </div>
    </section>

    <hr class="section-divider">

    <!-- PENCAPAIAN & SERTIFIKAT SECTION -->
    <section id="pencapaian" class="reveal">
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

    <hr class="section-divider">

    <!-- PENGALAMAN SECTION -->
    <section id="pengalaman" class="reveal">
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
  </main>

  ${footerBlock}

  <script src="config.js"></script>
  <script>
    ${themeInitSnippet}

    ${defaultDataBlock}

    ${jsonpBlock}

    function renderWebsite(data) {
      const loader = document.getElementById('loader');

      // ── 1. Skills ────────────────────────────────────────────────────────
      const hardCont = document.getElementById('hard-skills-container');
      const softCont = document.getElementById('soft-skills-container');
      if (hardCont && softCont) {
        hardCont.innerHTML = '';
        softCont.innerHTML = '';
        const chartIcon   = \`<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" class="chip-icon"><line x1="18" y1="20" x2="18" y2="10"></line><line x1="12" y1="20" x2="12" y2="4"></line><line x1="6" y1="20" x2="6" y2="14"></line></svg>\`;
        const sparkleIcon = \`<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" class="chip-icon"><path d="M12 3v1m0 16v1m9-9h-1M4 12H3m15.364-6.364l-.707.707M6.343 17.657l-.707.707m0-12.728l.707.707m11.314 11.314l.707-.707M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8z"/></svg>\`;
        (data.skills || []).forEach(skill => {
          const chip = document.createElement('span');
          const isHard = (skill.category || '').toLowerCase() === 'hard';
          chip.className = isHard ? 'chip-hard' : 'chip-soft';
          chip.innerHTML = \`\${isHard ? chartIcon : sparkleIcon}\${skill.name || ''}\`;
          (isHard ? hardCont : softCont).appendChild(chip);
        });
      }

      // ── 2. Achievements & Certificates ──────────────────────────────────
      const prestasiCont   = document.getElementById('prestasi-list');
      const sertifikatCont = document.getElementById('sertifikat-list');
      if (prestasiCont && sertifikatCont) {
        prestasiCont.innerHTML  = '';
        sertifikatCont.innerHTML = '';
        const prestasis   = (data.achievements || []).filter(a => (a.type||'').toLowerCase() === 'prestasi');
        const sertifikats = (data.achievements || []).filter(a => (a.type||'').toLowerCase() !== 'prestasi');
        function renderCard(ach, container, isPrestasi) {
          const card = document.createElement('article');
          card.className = isPrestasi ? 'card-achievement reveal' : 'card-cert reveal';
          const hasImage = ach.image && ach.image.trim() && ach.image !== '#';
          if (hasImage) {
            card.classList.add('has-preview');
            card.addEventListener('click', () => openPreviewModal(ach.image, ach.title, ach.issuer, ach.image, false));
          }
          card.innerHTML = \`<span class="year">\${ach.year||''}</span><h4 class="title">\${ach.title||''}</h4><p class="issuer">\${ach.issuer||''}</p><p class="desc">\${ach.description||''}</p>\`;
          container.appendChild(card);
        }
        if (!prestasis.length)   prestasiCont.innerHTML   = '<p style="opacity:0.5;font-size:14px;">Belum ada data.</p>';
        if (!sertifikats.length) sertifikatCont.innerHTML = '<p style="opacity:0.5;font-size:14px;">Belum ada data.</p>';
        prestasis.forEach(a   => renderCard(a, prestasiCont,   true));
        sertifikats.forEach(a => renderCard(a, sertifikatCont, false));
      }

      // ── 3. Experience ────────────────────────────────────────────────────
      const expCont = document.getElementById('experience-container');
      if (expCont) {
        expCont.innerHTML = '';
        (data.experience || []).forEach(exp => {
          const item = document.createElement('article');
          item.className = 'card-experience reveal';
          const rawImages = (exp.images || '').trim();
          const folderMatch = rawImages.match(/folders\\/([a-zA-Z0-9_-]+)/);
          
          let imgUrls = [];
          let hasImgs = false;
          let isFolder = false;

          if (folderMatch && typeof GOOGLE_DRIVE_API_KEY !== 'undefined' && GOOGLE_DRIVE_API_KEY) {
            isFolder = true;
            hasImgs = true;
          } else if (rawImages && rawImages !== '#') {
            imgUrls = rawImages.split(',').map(u => u.trim()).filter(u => u);
            hasImgs = imgUrls.length > 0;
          }

          item.innerHTML = \`
            <div class="year-col">\${exp.year||''}</div>
            <div class="divider"></div>
            <div class="content-col">
              <h4 class="title">\${exp.title||''}</h4>
              <div class="role">\${exp.role||''}</div>
              <div class="org">\${exp.org||''}</div>
              <p class="desc">\${exp.description||''}</p>
              \${hasImgs ? \`<span class="exp-gallery-hint"><svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="3" width="18" height="18" rx="2"/><circle cx="8.5" cy="8.5" r="1.5"/><polyline points="21 15 16 10 5 21"/></svg> <span class="gallery-count">\${isFolder ? 'Lihat galeri' : imgUrls.length + ' foto'}</span> dokumentasi</span>\` : ''}
            </div>\`;
          if (hasImgs) {
            item.classList.add('has-gallery');
            item.addEventListener('click', async () => {
              if (isFolder && imgUrls.length === 0) {
                try {
                  item.style.opacity = '0.5';
                  const res = await fetch(\`https://www.googleapis.com/drive/v3/files?q='\${folderMatch[1]}'+in+parents+and+trashed=false&key=\${GOOGLE_DRIVE_API_KEY}&fields=files(id,mimeType)\`);
                  const data = await res.json();
                  if (data.files) {
                    imgUrls = data.files.filter(f => f.mimeType.startsWith('image/')).map(f => \`https://drive.google.com/file/d/\${f.id}/view\`);
                    const countEl = item.querySelector('.gallery-count');
                    if (countEl) countEl.innerText = imgUrls.length + ' foto';
                  }
                } catch(e) { console.error('Drive API Error', e); }
                item.style.opacity = '1';
              }
              if (imgUrls.length > 0) openSlideshowModal(exp, imgUrls);
            });
          }
          expCont.appendChild(item);
        });
      }

      if (loader) loader.classList.add('fade-out');
      initScrollAnimations();

      // Highlight active portfolio tab on scroll
      const sections = document.querySelectorAll('#keahlian, #pencapaian, #pengalaman');
      const tabs = document.querySelectorAll('.portfolio-tab');
      window.addEventListener('scroll', () => {
        let current = '';
        sections.forEach(sec => { if (window.scrollY >= sec.offsetTop - 140) current = sec.id; });
        tabs.forEach(tab => {
          tab.classList.toggle('active', tab.getAttribute('href') === '#' + current);
        });
      }, { passive: true });
    }

    // ── Modal Controls ────────────────────────────────────────────────────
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

    // ── Slideshow Modal ────────────────────────────────────────────────────
    const slideshowModal  = document.getElementById('slideshow-modal');
    const slideshowImg    = document.getElementById('slideshow-img');
    const slideshowTitle  = document.getElementById('slideshow-title');
    const slideshowRole   = document.getElementById('slideshow-role');
    const slideshowYear   = document.getElementById('slideshow-year');
    const slideshowCounter= document.getElementById('slideshow-counter');
    const slideshowDots   = document.getElementById('slideshow-dots');
    const slideshowPrev   = document.getElementById('slideshow-prev');
    const slideshowNext   = document.getElementById('slideshow-next');
    const slideshowClose  = document.getElementById('slideshow-close-btn');
    let _ssImages = [], _ssIndex = 0;
    function getRawImageUrl2(url) {
      if (!url) return url;
      const m = url.match(/drive\\.google\\.com\\/file\\/d\\/([a-zA-Z0-9_-]+)/);
      if (m) return \`https://drive.google.com/thumbnail?id=\${m[1]}&sz=w1200\`;
      return url;
    }
    function ssUpdateSlide(idx) {
      _ssIndex = idx;
      if (slideshowImg) { slideshowImg.style.opacity='0'; setTimeout(()=>{ slideshowImg.src=getRawImageUrl2(_ssImages[idx]); slideshowImg.style.opacity='1'; },150); }
      if (slideshowCounter) slideshowCounter.innerText=\`\${idx+1} / \${_ssImages.length}\`;
      Array.from(slideshowDots ? slideshowDots.children : []).forEach((d,i)=>{ d.style.background=i===idx?'var(--accent-orchid,#DA70D6)':'rgba(255,255,255,0.25)'; d.style.transform=i===idx?'scale(1.3)':'scale(1)'; });
      if(slideshowPrev) slideshowPrev.style.display=_ssImages.length>1?'flex':'none';
      if(slideshowNext) slideshowNext.style.display=_ssImages.length>1?'flex':'none';
    }
    function openSlideshowModal(exp, imgUrls) {
      _ssImages = imgUrls;
      if(slideshowTitle) slideshowTitle.innerText=exp.title||'';
      if(slideshowRole)  slideshowRole.innerText=\`\${exp.role||''}\${exp.org?' · '+exp.org:''}\`;
      if(slideshowYear)  slideshowYear.innerText=exp.year||'';
      if(slideshowDots){ slideshowDots.innerHTML=''; imgUrls.forEach((_,i)=>{ const d=document.createElement('div'); d.style.cssText='width:8px;height:8px;border-radius:50%;background:rgba(255,255,255,0.25);cursor:pointer;transition:all 0.2s;'; d.addEventListener('click',()=>ssUpdateSlide(i)); slideshowDots.appendChild(d); }); }
      ssUpdateSlide(0);
      if(slideshowImg) slideshowImg.style.opacity='1';
      if(slideshowModal){ slideshowModal.classList.add('show'); slideshowModal.setAttribute('aria-hidden','false'); document.body.style.overflow='hidden'; }
    }
    function closeSlideshowModal() {
      if(!slideshowModal) return;
      slideshowModal.classList.remove('show'); slideshowModal.setAttribute('aria-hidden','true'); document.body.style.overflow='';
      setTimeout(()=>{ if(slideshowImg) slideshowImg.src=''; },300);
    }
    if(slideshowClose) slideshowClose.addEventListener('click',closeSlideshowModal);
    if(slideshowModal) slideshowModal.addEventListener('click',e=>{ if(e.target===slideshowModal) closeSlideshowModal(); });
    if(slideshowPrev)  slideshowPrev.addEventListener('click',()=>ssUpdateSlide((_ssIndex-1+_ssImages.length)%_ssImages.length));
    if(slideshowNext)  slideshowNext.addEventListener('click',()=>ssUpdateSlide((_ssIndex+1)%_ssImages.length));
    document.addEventListener('keydown',e=>{ if(!slideshowModal||!slideshowModal.classList.contains('show')) return; if(e.key==='ArrowLeft') ssUpdateSlide((_ssIndex-1+_ssImages.length)%_ssImages.length); if(e.key==='ArrowRight') ssUpdateSlide((_ssIndex+1)%_ssImages.length); if(e.key==='Escape') closeSlideshowModal(); });

    // ── Fast Loader — fetch skills + achievements + experience ────────────
    async function initGoogleSheets() {
      const loader = document.getElementById('loader');
      const isPlaceholder = typeof SHEET_ID === 'undefined' || !SHEET_ID.trim() || SHEET_ID === 'TEMPEL_ID_SHEET_KAMU_DI_SINI';
      if (isPlaceholder) { renderWebsite(DEFAULT_DATA); if(loader) loader.classList.add('fade-out'); return; }
      try {
        const [skillsTable, achTable, expTable] = await Promise.all([
          fetchSheetTab(SHEET_ID, 'skills'),
          fetchSheetTab(SHEET_ID, 'achievements'),
          fetchSheetTab(SHEET_ID, 'experience')
        ]);
        const skills      = gvizToObjects(skillsTable);
        const achievements = gvizToObjects(achTable);
        const experience  = gvizToObjects(expTable);
        renderWebsite({
          skills:       skills.length      ? skills       : DEFAULT_DATA.skills,
          achievements: achievements.length ? achievements : DEFAULT_DATA.achievements,
          experience:   experience.length   ? experience   : DEFAULT_DATA.experience,
        });
      } catch(err) {
        console.warn('[Sheet] Error:', err.message);
        renderWebsite(DEFAULT_DATA);
      } finally {
        if (loader) loader.classList.add('fade-out');
      }
    }

    ${uiJsBlock}
  </script>
</body>
</html>`;

fs.writeFileSync('portofolio.html', portfolioHtml);
console.log('✅ portofolio.html built successfully!');
