/**
 * _expRenderer.js
 * Shared experience card renderer — imported by build scripts via fs.readFileSync
 * This file contains the browser-side JS function renderExperienceCard()
 * and its helpers (openSlideshowModal, ssUpdateSlide, etc.)
 *
 * IMPORTANT: This file is a JS template literal fragment.
 * It is read as plain text and embedded inside a <script> block.
 */

// ── LinkedIn-style Experience Card Renderer ──────────────────────────────────
function renderExperienceCard(exp, container, opts) {
  opts = opts || {};
  const apiKey = (typeof GOOGLE_DRIVE_API_KEY !== 'undefined') ? GOOGLE_DRIVE_API_KEY : '';

  const item = document.createElement('article');
  item.className = 'card-experience reveal';

  // ── Parse images / gallery
  const rawImages = (exp.images || '').trim();
  const folderMatch = rawImages.match(/folders\/([a-zA-Z0-9_-]+)/);
  let imgUrls = [];
  let hasImgs = false;
  let isFolder = false;

  if (folderMatch && apiKey) {
    isFolder = true;
    hasImgs  = true;
  } else if (rawImages && rawImages !== '#') {
    imgUrls  = rawImages.split(',').map(u => u.trim()).filter(u => u);
    hasImgs  = imgUrls.length > 0;
  }

  // ── Parse certificate
  const certUrl = (exp.certificate || '').trim();
  const hasCert = certUrl && certUrl !== '#';

  // ── Parse hasil (portfolio result)
  const hasilUrl = (exp.hasil || exp.portfolio || '').trim();
  const hasHasil = hasilUrl && hasilUrl !== '#';

  // ── Parse skills_used (comma-separated)
  const skillsUsed = (exp.skills_used || '').split(',').map(s => s.trim()).filter(s => s);

  // ── Determine period display
  const yearStart = (exp.year || '').trim();
  const monthStart = (exp.month || '').trim();
  const yearEnd   = (exp.end_year || '').trim();
  const monthEnd  = (exp.end_month || '').trim();
  
  const startStr = monthStart ? `${monthStart} ${yearStart}` : yearStart;
  const endStr   = monthEnd ? `${monthEnd} ${yearEnd}` : yearEnd;
  let period = startStr;
  if (endStr && endStr !== startStr) period = `${startStr} – ${endStr}`;

  // ── Location / type tag
  const locTag = (exp.location || '').trim();
  const typeTag = (exp.type || '').trim();

  // ── Build card HTML
  const galleryBtn = hasImgs
    ? `<button class="exp-action-btn exp-gallery-btn" aria-label="Lihat dokumentasi kegiatan">
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round">
          <rect x="3" y="3" width="18" height="18" rx="2"/><circle cx="8.5" cy="8.5" r="1.5"/>
          <polyline points="21 15 16 10 5 21"/>
        </svg>
        <span class="gallery-count">${isFolder ? 'Lihat Galeri' : imgUrls.length + ' Foto'}</span>
      </button>`
    : '';

  const certBtn = hasCert
    ? `<button class="exp-action-btn exp-cert-btn" aria-label="Lihat sertifikat">
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round">
          <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/>
          <line x1="16" y1="13" x2="8" y2="13"/><line x1="16" y1="17" x2="8" y2="17"/>
        </svg>
        Sertifikat
      </button>`
    : '';

  const hasilBtn = hasHasil
    ? `<button class="exp-action-btn exp-hasil-btn" aria-label="Lihat Bukti Hasil">
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round">
          <path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"></path><polyline points="15 3 21 3 21 9"></polyline><line x1="10" y1="14" x2="21" y2="3"></line>
        </svg>
        Hasil Kerja
      </button>`
    : '';

  const skillChips = skillsUsed.length > 0
    ? `<div class="exp-skills-row">
        <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" style="opacity:0.6;flex-shrink:0">
          <path d="M20.59 13.41l-7.17 7.17a2 2 0 0 1-2.83 0L2 12V2h10l8.59 8.59a2 2 0 0 1 0 2.82z"/>
          <line x1="7" y1="7" x2="7.01" y2="7"/>
        </svg>
        ${skillsUsed.map(s => `<span class="exp-skill-chip">${s}</span>`).join('')}
      </div>`
    : '';

  item.innerHTML = `
    <div class="exp-year-badge">${period}</div>
    <div class="exp-card-body">
      <div class="exp-header">
        <div class="exp-org-logo-wrap">
          <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" class="exp-org-icon">
            <rect x="2" y="7" width="20" height="14" rx="2"/><path d="M16 21V5a2 2 0 0 0-2-2h-4a2 2 0 0 0-2 2v16"/>
          </svg>
        </div>
        <div class="exp-title-group">
          <h4 class="exp-role">${exp.role || exp.title || ''}</h4>
          <div class="exp-org-name">${exp.org || exp.title || ''}</div>
        </div>
        ${typeTag ? `<span class="exp-type-badge">${typeTag}</span>` : ''}
      </div>
      <div class="exp-meta-row">
        <span class="exp-meta-item">
          <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round">
            <circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/>
          </svg>
          ${period}
        </span>
        ${locTag ? `<span class="exp-meta-item">
          <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round">
            <path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z"/><circle cx="12" cy="10" r="3"/>
          </svg>
          ${locTag}
        </span>` : ''}
      </div>
      ${(() => {
        if (!exp.description) return '';
        const lines = exp.description.split('\n').map(l => l.trim()).filter(l => l);
        if (lines.length > 1 || (lines[0] && (lines[0].startsWith('-') || lines[0].startsWith('•')))) {
          let listHtml = '<ul class="exp-desc-list" style="margin: 8px 0; padding-left: 20px; font-size: 0.9rem; color: var(--text-secondary);">';
          lines.forEach(line => {
            let text = line.replace(/^[-•*]\s*/, '');
            listHtml += `<li style="margin-bottom: 4px;">${text}</li>`;
          });
          listHtml += '</ul>';
          return listHtml;
        } else {
          return `<p class="exp-desc">${exp.description}</p>`;
        }
      })()}
      ${skillChips}
      ${(galleryBtn || certBtn || hasilBtn) ? `<div class="exp-actions-row">${galleryBtn}${certBtn}${hasilBtn}</div>` : ''}
    </div>
  `;

  // ── Gallery click handler
  if (hasImgs) {
    item.classList.add('has-gallery');
    const galleryBtnEl = item.querySelector('.exp-gallery-btn');
    if (galleryBtnEl) {
      galleryBtnEl.addEventListener('click', async (e) => {
        e.stopPropagation();
        if (isFolder && imgUrls.length === 0) {
          try {
            galleryBtnEl.disabled = true;
            galleryBtnEl.style.opacity = '0.5';
            const folderId = folderMatch[1];
            const res = await fetch(`https://www.googleapis.com/drive/v3/files?q='${folderId}'+in+parents+and+trashed=false&key=${apiKey}&fields=files(id,mimeType,name)&pageSize=50`);
            const json = await res.json();
            if (json.files) {
              imgUrls = json.files
                .filter(f => f.mimeType.startsWith('image/'))
                .map(f => `https://drive.google.com/file/d/${f.id}/view`);
              const countEl = galleryBtnEl.querySelector('.gallery-count');
              if (countEl) countEl.innerText = imgUrls.length + ' Foto';
            }
          } catch(err) { console.error('Drive API Error', err); }
          galleryBtnEl.disabled = false;
          galleryBtnEl.style.opacity = '';
        }
        if (imgUrls.length > 0) openSlideshowModal(exp, imgUrls);
      });
    }
  }

  // ── Certificate click handler
  if (hasCert) {
    const certBtnEl = item.querySelector('.exp-cert-btn');
    if (certBtnEl) {
      certBtnEl.addEventListener('click', (e) => {
        e.stopPropagation();
        openPreviewModal(certUrl, exp.role || exp.title || '', exp.org || '', certUrl, false);
      });
    }
  }

  // ── Hasil click handler
  if (hasHasil) {
    const hasilBtnEl = item.querySelector('.exp-hasil-btn');
    if (hasilBtnEl) {
      hasilBtnEl.addEventListener('click', (e) => {
        e.stopPropagation();
        if (hasilUrl.toLowerCase().endsWith('.pdf')) {
          // Open PDF in our preview modal
          openPreviewModal(hasilUrl, 'Bukti Hasil', exp.role || exp.title || '', hasilUrl, true);
        } else {
          // Open Docs/Sheets/Drive Links in new tab
          window.open(hasilUrl, '_blank');
        }
      });
    }
  }

  container.appendChild(item);
}
