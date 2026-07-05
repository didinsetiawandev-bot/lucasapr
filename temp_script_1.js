
        (function() {
      const savedTheme = localStorage.getItem('theme') || 'dark';
      if (savedTheme === 'light') document.body.classList.add('light-theme');
    })();

    // GOOGLE SHEET INITIAL DATA (FALLBACK / STATIC DATA)
    const DEFAULT_DATA = {
      identity: {
        name: "Lucah Sabrina Puspa Ratih",
        nickname: "Puspa",
        university: "Universitas Diponegoro",
        faculty: "Fakultas Ekonomika dan Bisnis",
        major: "S1 Akuntansi",
        semester: "Semester 1",
        location: "Semarang, Jawa Tengah",
        hometown: "Jember, East Java",
        email: "lucahsabrina@students.undip.ac.id",
        headline: "Passionate Learner in Finance, Accounting & Excel",
        bio: "Saya Puspa, mahasiswi Akuntansi semester pertama di Universitas Diponegoro. Sebelum Semarang, saya aktif di dunia organisasi sekolah dan nasional."
      },
      skills: [
        { name: "Akuntansi & Pembukuan", category: "hard" },
        { name: "Microsoft Excel", category: "hard" },
        { name: "Analisis Data Keuangan", category: "hard" },
        { name: "Laporan Keuangan", category: "hard" },
        { name: "Audit & Pengendalian Intern", category: "hard" },
        { name: "Teknologi Informasi Akuntansi", category: "hard" },
        { name: "Manajemen Anggaran", category: "hard" },
        { name: "Kepemimpinan (Leadership)", category: "soft" },
        { name: "Kerjasama Tim", category: "soft" },
        { name: "Manajemen Waktu", category: "soft" },
        { name: "Detail-Oriented", category: "soft" },
        { name: "Problem Solving", category: "soft" },
        { name: "Komunikasi Publik", category: "soft" },
        { name: "Adaptabilitas", category: "soft" }
      ],
      achievements: [
        { title: "Financial Director", issuer: "Z Foundation", year: "2025", description: "Mengatur perencanaan anggaran keuangan yayasan berskala nasional.", type: "prestasi" },
        { title: "Ketua OSIS", issuer: "SMAN 2 Jember", year: "2023", description: "Memimpin seluruh kegiatan dan program kerja OSIS sekolah.", type: "prestasi" },
        { title: "Deputy Director", issuer: "Perhimpunan Pelajar Sains Nasional", year: "2023", description: "Mengkoordinasi program fasilitasi tingkat nasional.", type: "prestasi" }
      ],
      experience: [
        { year: "2025", title: "Z Foundation", role: "Financial Director", description: "Mengelola arus kas keuangan program kerja sosial nasional." },
        { year: "2024", title: "Kamadiksi KIPK FEB UNDIP", role: "Staff Divisi PSDM", description: "Menyelenggarakan kegiatan peningkatan kapasitas akademik mahasiswa." }
      ],
      social: [
        { platform: "linkedin", url: "https://www.linkedin.com/in/lspusparatih/", label: "LinkedIn" },
        { platform: "github", url: "https://github.com/lspusparatih", label: "GitHub" }
      ]
    };


    // ─── JSONP LOADER FOR GOOGLE SHEETS ──────────────────────────────────────
    function fetchSheetTab(sheetId, tabName) {
      return new Promise((resolve, reject) => {
        const cbName = `_gs_${tabName.replace(/\W/g,'_')}_${Date.now()}`;
        const url = `https://docs.google.com/spreadsheets/d/${sheetId}/gviz/tq`
                  + `?tqx=out:json;reqId:0;responseHandler:${cbName}`
                  + `&headers=1`
                  + `&sheet=${encodeURIComponent(tabName)}`;

        const timer = setTimeout(() => {
          cleanup();
          reject(new Error(`Timeout tab "${tabName}"`));
        }, 15000);

        function cleanup() {
          clearTimeout(timer);
          delete window[cbName];
          const s = document.getElementById(cbName);
          if (s && s.parentNode) s.parentNode.removeChild(s);
        }

        window[cbName] = function(response) {
          cleanup();
          if (response && response.status === 'ok' && response.table) {
            resolve(response.table);
          } else {
            const errMsg = response && response.errors
              ? response.errors.map(e => e.detailed_message || e.message).join('; ')
              : JSON.stringify(response);
            reject(new Error(`Error tab "${tabName}": ${errMsg}`));
          }
        };

        const script = document.createElement('script');
        script.id  = cbName;
        script.src = url;
        script.onerror = () => {
          cleanup();
          reject(new Error(`Gagal load script tab "${tabName}"`));
        };
        document.head.appendChild(script);
      });
    }

    // Convert gviz table structure to array of plain objects
    function gvizToObjects(table) {
      if (!table || !table.cols || !table.rows) return [];
      
      let headers = table.cols.map(col => (col.label || col.id || '').toLowerCase().trim());
      let rows = table.rows;

      const isDefaultHeaders = headers.every(h => !h || /^[a-z]$/i.test(h));
      if (isDefaultHeaders && rows.length > 0) {
        const firstRow = rows[0];
        if (firstRow && firstRow.c) {
          const firstRowHeaders = firstRow.c.map(cell =>
            (cell && cell.v !== null && cell.v !== undefined) ? String(cell.v).toLowerCase().trim() : ''
          );
          if (firstRowHeaders.some(h => h !== '')) {
            headers = firstRowHeaders;
            rows = rows.slice(1);
          }
        }
      }

      return rows
        .filter(row => row && row.c && row.c.some(cell => cell && cell.v !== null && cell.v !== undefined && cell.v !== ''))
        .map(row => {
          const obj = {};
          headers.forEach((h, i) => {
            if (!h) return;
            const cell = row.c ? row.c[i] : null;
            obj[h] = (cell && cell.v !== null && cell.v !== undefined) ? String(cell.v).trim() : '';
          });
          return obj;
        });
    }

    // Dynamic UI Rendering

    function renderWebsite(data) {
      const loader = document.getElementById('loader');

      // ── 1. Skills ────────────────────────────────────────────────────────
      const hardCont = document.getElementById('hard-skills-container');
      const softCont = document.getElementById('soft-skills-container');
      if (hardCont && softCont) {
        hardCont.innerHTML = '';
        softCont.innerHTML = '';
        const chartIcon   = `<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" class="chip-icon"><line x1="18" y1="20" x2="18" y2="10"></line><line x1="12" y1="20" x2="12" y2="4"></line><line x1="6" y1="20" x2="6" y2="14"></line></svg>`;
        const sparkleIcon = `<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" class="chip-icon"><path d="M12 3v1m0 16v1m9-9h-1M4 12H3m15.364-6.364l-.707.707M6.343 17.657l-.707.707m0-12.728l.707.707m11.314 11.314l.707-.707M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8z"/></svg>`;
        (data.skills || []).forEach(skill => {
          const chip = document.createElement('span');
          const isHard = (skill.category || '').toLowerCase() === 'hard';
          chip.className = isHard ? 'chip-hard' : 'chip-soft';
          chip.innerHTML = `${isHard ? chartIcon : sparkleIcon}${skill.name || ''}`;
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
          card.innerHTML = `<span class="year">${ach.year||''}</span><h4 class="title">${ach.title||''}</h4><p class="issuer">${ach.issuer||''}</p><p class="desc">${ach.description||''}</p>`;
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
          const folderMatch = rawImages.match(/folders\/([a-zA-Z0-9_-]+)/);
          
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

          item.innerHTML = `
            <div class="year-col">${exp.year||''}</div>
            <div class="divider"></div>
            <div class="content-col">
              <h4 class="title">${exp.title||''}</h4>
              <div class="role">${exp.role||''}</div>
              <div class="org">${exp.org||''}</div>
              <p class="desc">${exp.description||''}</p>
              ${hasImgs ? `<span class="exp-gallery-hint"><svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="3" width="18" height="18" rx="2"/><circle cx="8.5" cy="8.5" r="1.5"/><polyline points="21 15 16 10 5 21"/></svg> <span class="gallery-count">${isFolder ? 'Lihat galeri' : imgUrls.length + ' foto'}</span> dokumentasi</span>` : ''}
            </div>`;
          if (hasImgs) {
            item.classList.add('has-gallery');
            item.addEventListener('click', async () => {
              if (isFolder && imgUrls.length === 0) {
                try {
                  item.style.opacity = '0.5';
                  const res = await fetch(`https://www.googleapis.com/drive/v3/files?q='${folderMatch[1]}'+in+parents+and+trashed=false&key=${GOOGLE_DRIVE_API_KEY}&fields=files(id,mimeType)`);
                  const data = await res.json();
                  if (data.files) {
                    imgUrls = data.files.filter(f => f.mimeType.startsWith('image/')).map(f => `https://drive.google.com/file/d/${f.id}/view`);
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
      const m = url.match(/drive\.google\.com\/file\/d\/([a-zA-Z0-9_-]+)/);
      if (m) return `https://drive.google.com/thumbnail?id=${m[1]}&sz=w1200`;
      return url;
    }
    function getIframeUrl(url) {
      const m = (url||'').match(/drive\.google\.com\/file\/d\/([a-zA-Z0-9_-]+)/);
      return m ? `https://drive.google.com/file/d/${m[1]}/preview` : url;
    }
    function openPreviewModal(url, title, issuer, downloadUrl, isDocument) {
      if (!imageModal) return;
      if (isDocument && modalIframe) { if(modalImg) modalImg.style.display='none'; modalIframe.style.display='block'; modalIframe.src=getIframeUrl(url); }
      else if (modalImg) { if(modalIframe) modalIframe.style.display='none'; modalImg.style.display='block'; modalImg.src=getRawImageUrl(url); }
      if (modalCaption) modalCaption.innerText = `${title} — ${issuer}`;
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
      const m = url.match(/drive.google.com/file/d/([a-zA-Z0-9_-]+)/);
      if (m) return `https://drive.google.com/thumbnail?id=${m[1]}&sz=w1200`;
      return url;
    }
    function ssUpdateSlide(idx) {
      _ssIndex = idx;
      if (slideshowImg) { slideshowImg.style.opacity='0'; setTimeout(()=>{ slideshowImg.src=getRawImageUrl2(_ssImages[idx]); slideshowImg.style.opacity='1'; },150); }
      if (slideshowCounter) slideshowCounter.innerText=`${idx+1} / ${_ssImages.length}`;
      Array.from(slideshowDots ? slideshowDots.children : []).forEach((d,i)=>{ d.style.background=i===idx?'var(--accent-orchid,#DA70D6)':'rgba(255,255,255,0.25)'; d.style.transform=i===idx?'scale(1.3)':'scale(1)'; });
      if(slideshowPrev) slideshowPrev.style.display=_ssImages.length>1?'flex':'none';
      if(slideshowNext) slideshowNext.style.display=_ssImages.length>1?'flex':'none';
    }
    function openSlideshowModal(exp, imgUrls) {
      _ssImages = imgUrls;
      if(slideshowTitle) slideshowTitle.innerText=exp.title||'';
      if(slideshowRole)  slideshowRole.innerText=`${exp.role||''}${exp.org?' · '+exp.org:''}`;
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

    // Fade out loader & setup theme toggle action on DOMContentLoaded
    window.addEventListener('DOMContentLoaded', () => {
      initGoogleSheets();

      // Setup Theme Toggle Listener
      const themeToggleBtn = document.getElementById('theme-toggle');
      const sunIcon = themeToggleBtn.querySelector('.sun-icon');
      const moonIcon = themeToggleBtn.querySelector('.moon-icon');

      function syncIcons() {
        if (document.body.classList.contains('light-theme')) {
          sunIcon.style.display = 'none';
          moonIcon.style.display = 'block';
        } else {
          sunIcon.style.display = 'block';
          moonIcon.style.display = 'none';
        }
      }
      
      syncIcons();

      themeToggleBtn.addEventListener('click', () => {
        document.body.classList.toggle('light-theme');
        const isLight = document.body.classList.contains('light-theme');
        localStorage.setItem('theme', isLight ? 'light' : 'dark');
        syncIcons();
      });
    });

    // Navbar Scrolled Effect Listener
    window.addEventListener('scroll', () => {
      const navbar = document.querySelector('header.navbar');
      if (window.scrollY > 80) {
        navbar.classList.add('scrolled');
      } else {
        navbar.classList.remove('scrolled');
      }
    });

    // Mobile Hamburger Menu Toggle
    const menuBtn = document.getElementById('menu-btn');
    const mobileMenu = document.getElementById('mobile-menu');
    const mobileLinks = document.querySelectorAll('.mobile-link');

    function toggleMenu() {
      menuBtn.classList.toggle('open');
      mobileMenu.classList.toggle('open');
      document.body.style.overflow = mobileMenu.classList.contains('open') ? 'hidden' : '';
    }

    menuBtn.addEventListener('click', toggleMenu);

    mobileLinks.forEach(link => {
      link.addEventListener('click', () => {
        if (mobileMenu.classList.contains('open')) {
          toggleMenu();
        }
      });
    });

    // Clipboard Email Copy Feedback
    function copyEmail() {
      const emailText = document.getElementById('identitas-email').innerText;
      navigator.clipboard.writeText(emailText).then(() => {
        const tooltip = document.getElementById('copy-tooltip');
        tooltip.innerText = "Email Disalin! ✅";
        tooltip.classList.add('visible');
        setTimeout(() => {
          tooltip.classList.remove('visible');
          tooltip.innerText = "Salin Email";
        }, 2500);
      }).catch(err => {
        console.error('Failed to copy: ', err);
      });
    }

    // Scroll reveal entrance animations (Intersection Observer)
    function initScrollAnimations() {
      const revealElements = document.querySelectorAll('.reveal, .card-achievement, .card-cert, .card-experience');
      
      const observerOptions = {
        root: null,
        rootMargin: '0px 0px -40px 0px',
        threshold: 0.1
      };

      const observer = new IntersectionObserver((entries, observer) => {
        entries.forEach(entry => {
          if (entry.isIntersecting) {
            entry.target.classList.add('in-view');
            observer.unobserve(entry.target);
          }
        });
      }, observerOptions);

      revealElements.forEach(el => {
        el.classList.add('reveal');
        observer.observe(el);
      });
    }
  