const fs = require('fs');

function removeBetween(html, startStr, endStr) {
    const startIndex = html.indexOf(startStr);
    const endIndex = html.indexOf(endStr, startIndex);
    if (startIndex !== -1 && endIndex !== -1) {
        return html.substring(0, startIndex) + html.substring(endIndex + endStr.length);
    }
    return html;
}

function updateNavLinks(html) {
    html = html.replace(/href="#tentang"/g, 'href="index.html#tentang"');
    html = html.replace(/href="#keahlian"/g, 'href="index.html#keahlian"');
    html = html.replace(/href="#pencapaian"/g, 'href="pencapaian.html"');
    html = html.replace(/href="#pengalaman"/g, 'href="pengalaman.html"');
    html = html.replace(/href="#kontak"/g, 'href="index.html#kontak"');
    return html;
}

// 1. Process pencapaian.html
let penHtml = fs.readFileSync('pencapaian.html', 'utf8');

penHtml = removeBetween(penHtml, '<!-- HERO SECTION -->', '<!-- PENCAPAIAN & SERTIFIKAT SECTION -->');
penHtml = removeBetween(penHtml, '<!-- PENGALAMAN SECTION -->', '<!-- LOAD CONFIGURATION FILE -->');
penHtml = penHtml.replace(/<hr class="section-divider">/g, '');
penHtml = penHtml.replace(/<title>.*<\/title>/, '<title>Pencapaian & Sertifikat — Lucas APR</title>');

// Un-slice the arrays for achievements
penHtml = penHtml.replace(/prestasis\.slice\(0, 3\)\.forEach/g, 'prestasis.forEach');
penHtml = penHtml.replace(/sertifikats\.slice\(0, 3\)\.forEach/g, 'sertifikats.forEach');

// Remove the 'Lihat seluruh pencapaian' button in pencapaian.html safely
const btnMoreStart = penHtml.indexOf('<div style="text-align: center; margin-top: 2rem;">');
if (btnMoreStart !== -1) {
    const btnMoreEnd = penHtml.indexOf('</div>', btnMoreStart) + 6;
    penHtml = penHtml.substring(0, btnMoreStart) + penHtml.substring(btnMoreEnd);
}
penHtml = removeBetween(penHtml, 'const btnMoreAch = document.getElementById(\'btn-more-pencapaian\');', 'initScrollAnimations();');

// 2. Process pengalaman.html
let pengHtml = fs.readFileSync('pengalaman.html', 'utf8');

// The Back to Home button logic in pengalaman.html was executed previously, so we want to restore the full navbar.
// Let's grab the navbar from index.html
let idxHtml = fs.readFileSync('index.html', 'utf8');
const navStart = idxHtml.indexOf('<nav class="navbar"');
const navEnd = idxHtml.indexOf('</nav>') + 6;
if (navStart !== -1 && navEnd !== -1) {
    const navBarCode = idxHtml.substring(navStart, navEnd);
    const updatedNavBar = updateNavLinks(navBarCode);
    
    // For pengalaman.html, replace whatever is in <nav class="navbar"...</nav> or <div class="nav-links"> if it was mangled
    // Since we mangled it with <div class="nav-links"><a href="index.html" class="nav-link">← Kembali ke Beranda</a></div>
    // Let's just find <nav class="navbar" and </nav>
    const pNavStart = pengHtml.indexOf('<nav class="navbar"');
    const pNavEnd = pengHtml.indexOf('</nav>') + 6;
    if (pNavStart !== -1 && pNavEnd !== -1) {
        pengHtml = pengHtml.substring(0, pNavStart) + updatedNavBar + pengHtml.substring(pNavEnd);
    }
    
    // For pencapaian.html
    const penNavStart = penHtml.indexOf('<nav class="navbar"');
    const penNavEnd = penHtml.indexOf('</nav>') + 6;
    if (penNavStart !== -1 && penNavEnd !== -1) {
        penHtml = penHtml.substring(0, penNavStart) + updatedNavBar + penHtml.substring(penNavEnd);
    }
}

fs.writeFileSync('pengalaman.html', pengHtml);
fs.writeFileSync('pencapaian.html', penHtml);

console.log('Pages processed successfully.');
