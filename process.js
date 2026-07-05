const fs = require('fs');
let html = fs.readFileSync('pengalaman.html', 'utf8');

function removeBetween(startStr, endStr) {
    const startIndex = html.indexOf(startStr);
    const endIndex = html.indexOf(endStr, startIndex);
    if (startIndex !== -1 && endIndex !== -1) {
        html = html.substring(0, startIndex) + html.substring(endIndex + endStr.length);
    }
}

removeBetween('<!-- HERO SECTION -->', '<!-- PENGALAMAN SECTION -->');
removeBetween('<!-- KONTAK SECTION -->', '<!-- LOAD CONFIGURATION FILE -->');

html = html.replace(/<hr class="section-divider">/g, '');
html = html.replace(/<title>.*<\/title>/, '<title>Pengalaman Organisasi — Lucas APR</title>');

const navStart = html.indexOf('<div class="nav-links">');
const navEnd = html.indexOf('</div>', navStart) + 6;
if (navStart !== -1) {
    html = html.substring(0, navStart) + '<div class="nav-links"><a href="index.html" class="nav-link">← Kembali ke Beranda</a></div>' + html.substring(navEnd);
}

html = html.replace(/data\.experience\.slice\(0, 3\)\.forEach/g, 'data.experience.forEach');

removeBetween('const btnMoreExp = document.getElementById(\'btn-more-experience\');', 'initScrollAnimations();');

// Remove the html button for more experiences safely
const btnMoreStart = html.indexOf('<div style="text-align: center; margin-top: 2rem;">');
if (btnMoreStart !== -1) {
    const btnMoreEnd = html.indexOf('</div>', btnMoreStart) + 6;
    html = html.substring(0, btnMoreStart) + html.substring(btnMoreEnd);
}

fs.writeFileSync('pengalaman.html', html);
console.log('Done!');
