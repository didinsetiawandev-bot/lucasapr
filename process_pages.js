const fs = require('fs');

// ─── HELPERS ──────────────────────────────────────────────────────────────────

function extractBetween(html, startStr, endStr) {
  const s = html.indexOf(startStr);
  const e = html.indexOf(endStr, s);
  if (s === -1 || e === -1) return '';
  return html.substring(s, e + endStr.length);
}

function removeBetween(html, startStr, endStr) {
  const s = html.indexOf(startStr);
  const e = html.indexOf(endStr, s);
  if (s === -1 || e === -1) return html;
  return html.substring(0, s) + html.substring(e + endStr.length);
}

// ─── READ INDEX AS SOURCE ──────────────────────────────────────────────────────
const idx = fs.readFileSync('index.html', 'utf8');

// Extract key blocks from index.html
const headBlock   = extractBetween(idx, '<head>', '</head>');
const footerBlock = extractBetween(idx, '<!-- FOOTER -->', '</footer>');
const scriptBlock = extractBetween(idx, '<!-- LOAD CONFIGURATION FILE -->', '</script>\n</body>');

// Navbar for subpages — rewrite href anchors to correct targets
function buildSubpageNavbar(currentPage) {
  return `  <!-- Header Navigation -->
  <header class="navbar">
    <div class="nav-container">
      <a href="index.html" class="nav-logo" id="nav-logo">Puspa</a>

      <nav class="nav-links">
        <a href="index.html#tentang" class="nav-link">Tentang</a>
        <a href="index.html#keahlian" class="nav-link">Keahlian</a>
        <a href="pencapaian.html" class="nav-link${currentPage === 'pencapaian' ? ' active' : ''}">Pencapaian</a>
        <a href="pengalaman.html" class="nav-link${currentPage === 'pengalaman' ? ' active' : ''}">Pengalaman</a>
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

      <div class="nav-right-actions" style="display: flex; align-items: center; gap: 12px;">
        <button id="theme-toggle" class="theme-toggle-btn" aria-label="Toggle Dark/Light Mode">
          <!-- Sun Icon -->
          <svg class="sun-icon" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
            <circle cx="12" cy="12" r="5"/>
            <line x1="12" y1="1" x2="12" y2="3"/>
            <line x1="12" y1="21" x2="12" y2="23"/>
            <line x1="4.22" y1="4.22" x2="5.64" y2="5.64"/>
            <line x1="18.36" y1="18.36" x2="19.78" y2="19.78"/>
            <line x1="1" y1="12" x2="3" y2="12"/>
            <line x1="21" y1="12" x2="23" y2="12"/>
            <line x1="4.22" y1="19.78" x2="5.64" y2="18.36"/>
            <line x1="18.36" y1="5.64" x2="19.78" y2="4.22"/>
          </svg>
          <!-- Moon Icon -->
          <svg class="moon-icon" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" style="display: none;">
            <path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z"/>
          </svg>
        </button>

        <button class="nav-toggle" id="menu-btn" aria-label="Toggle Mobile Menu">
          <span class="bar"></span>
          <span class="bar"></span>
          <span class="bar"></span>
        </button>
      </div>
    </div>
  </header>

  <!-- Mobile Overlay Menu -->
  <div class="mobile-menu" id="mobile-menu">
    <div class="mobile-menu-links">
      <a href="index.html#tentang" class="mobile-link">Tentang</a>
      <a href="index.html#keahlian" class="mobile-link">Keahlian</a>
      <a href="pencapaian.html" class="mobile-link">Pencapaian</a>
      <a href="pengalaman.html" class="mobile-link">Pengalaman</a>
      <a href="index.html#kontak" class="mobile-link">Kontak</a>
    </div>
  </div>`;
}

// Common modals
const modalsBlock = `  <!-- Background Nebula Atmosphere -->
  <div class="nebula-1"></div>
  <div class="nebula-2"></div>
  <div class="nebula-3"></div>

  <!-- Certificate Image Preview Modal -->
  <div id="image-modal" class="image-modal-overlay" aria-hidden="true">
    <div class="image-modal-content">
      <button class="image-modal-close" id="modal-close-btn" aria-label="Tutup Preview">&times;</button>
      <img id="modal-img" src="" alt="Preview" style="display: none;">
      <iframe id="modal-iframe" src="" style="display: none; width: 90vw; max-width: 900px; height: 75vh; border: none; border-radius: 12px; background: #fff;"></iframe>
      <div style="display: flex; gap: 1rem; align-items: center; justify-content: center; margin-top: 16px; width: 100%;">
        <div id="modal-caption" class="image-modal-caption" style="margin-top: 0; max-width: none;"></div>
        <a id="modal-download-btn" href="#" target="_blank" class="btn btn-primary" style="display: none; padding: 6px 14px; font-size: 13px; border-radius: 20px; white-space: nowrap;">Unduh</a>
      </div>
    </div>
  </div>

  <!-- Loading State Overlay -->
  <div id="loader" class="loader-overlay">
    <div class="loader-content">
      <div class="pulse-dots">
        <div class="dot"></div>
        <div class="dot"></div>
        <div class="dot"></div>
      </div>
      <p class="loader-text">Memuat portofolio...</p>
    </div>
  </div>

  <!-- Toast Notification -->
  <div id="toast" class="toast-notification">
    Menampilkan data offline. Perbarui Google Sheet untuk memuat data terbaru.
  </div>`;

// ─── BUILD pencapaian.html ─────────────────────────────────────────────────────
const pencapaianContent = `<!DOCTYPE html>
<html lang="id">
${headBlock.replace('<title>Lucah Sabrina Puspa Ratih — Portofolio</title>', '<title>Pencapaian & Sertifikat — Puspa</title>')}

<body>

${modalsBlock}

${buildSubpageNavbar('pencapaian')}

  <main>
    <!-- PENCAPAIAN & SERTIFIKAT SECTION -->
    <section id="pencapaian" class="reveal" style="padding-top: 7rem;">
      <div class="container">
        <span class="section-eyebrow">Pencapaian &amp; Sertifikat</span>
        <h2 class="section-heading font-display">Pencapaian &amp; Sertifikat</h2>

        <div class="pencapaian-grid">
          <!-- Left Column: Prestasi -->
          <div class="pencapaian-column">
            <h3>🏆 Pencapaian</h3>
            <div class="cards-list" id="prestasi-list">
              <p style="opacity:0.5; font-size:14px;">Memuat data...</p>
            </div>
          </div>

          <!-- Right Column: Sertifikat -->
          <div class="pencapaian-column">
            <h3>📜 Sertifikat</h3>
            <div class="cards-list" id="sertifikat-list">
              <p style="opacity:0.5; font-size:14px;">Memuat data...</p>
            </div>
          </div>
        </div>
      </div>
    </section>
  </main>

  ${footerBlock}

  ${scriptBlock
    .replace('data.experience.slice(0, 3).forEach', 'data.experience.forEach')
    // Show ALL achievements on this page (no slice)
    .replace('prestasis.slice(0, 3).forEach', 'prestasis.forEach')
    .replace('sertifikats.slice(0, 3).forEach', 'sertifikats.forEach')
    // Remove the "Lihat seluruh" button logic for this page (it won't exist here)
    .replace(/const btnMoreAch[\s\S]*?initScrollAnimations\(\);/, 'initScrollAnimations();')
    // Remove experience-rendering block (not needed)
    .replace(/\/\/ 6\. Experience Timeline Rendering[\s\S]*?initScrollAnimations\(\);/, 'initScrollAnimations();')
  }
</body>
</html>`;

fs.writeFileSync('pencapaian.html', pencapaianContent);

// ─── BUILD pengalaman.html ─────────────────────────────────────────────────────

// Extract kontak section HTML
const kontakBlock = extractBetween(idx, '<!-- KONTAK SECTION -->', '</section>\n  </main>');

const pengalamanContent = `<!DOCTYPE html>
<html lang="id">
${headBlock.replace('<title>Lucah Sabrina Puspa Ratih — Portofolio</title>', '<title>Pengalaman & Organisasi — Puspa</title>')}

<body>

${modalsBlock}

${buildSubpageNavbar('pengalaman')}

  <main>
    <!-- PENGALAMAN SECTION -->
    <section id="pengalaman" class="reveal" style="padding-top: 7rem;">
      <div class="container">
        <div style="text-align: center;">
          <span class="section-eyebrow">Pengalaman</span>
          <h2 class="section-heading font-display">Perjalanan &amp; Keterlibatan</h2>
        </div>

        <div class="pengalaman-container" id="experience-container">
          <p style="text-align:center; opacity:0.5; font-size:14px;">Memuat data...</p>
        </div>
      </div>
    </section>

    <hr class="section-divider">

    ${kontakBlock}
  </main>

  ${footerBlock}

  ${scriptBlock
    // Show ALL experiences (no slice)
    .replace('data.experience.slice(0, 3).forEach', 'data.experience.forEach')
    // Remove the "Lihat seluruh pengalaman" button logic (it won't exist here)
    .replace(/const btnMoreExp[\s\S]*?initScrollAnimations\(\);/, 'initScrollAnimations();')
  }
</body>
</html>`;

fs.writeFileSync('pengalaman.html', pengalamanContent);

console.log('✅ pencapaian.html and pengalaman.html rebuilt successfully!');
