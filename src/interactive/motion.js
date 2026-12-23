import { gsap } from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { CountUp } from 'countup.js';
import { formatIDR } from './currencyUtils';

gsap.registerPlugin(ScrollTrigger);

export function prefersReducedMotion() {
  return typeof window !== 'undefined' &&
    window.matchMedia &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

/**
 * Animasi angka akuntansi / Rupiah / KPI berbasis CountUp.js.
 * Menyimpan nilai sebelumnya pada dataset elemen agar transisi antar-transaksi mulus.
 */
export function animateNumber(el, endValue, opts = {}) {
  if (!el) return;
  const {
    prefix = '',
    suffix = '',
    decimals = 0,
    duration = 0.65,
    isRupiah = false,
  } = opts;

  const prev = Number(el.dataset.numValue ?? endValue);
  el.dataset.numValue = String(endValue);

  if (prefersReducedMotion()) {
    el.textContent = isRupiah
      ? formatIDR(endValue)
      : `${prefix}${Number(endValue).toFixed(decimals).replace('.', ',')}${suffix}`;
    return;
  }

  const counter = new CountUp(el, endValue, {
    startVal: Number.isFinite(prev) ? prev : 0,
    decimalPlaces: decimals,
    duration,
    separator: '.',
    decimal: ',',
    prefix: isRupiah ? 'Rp ' : prefix,
    suffix,
    formattingFn: isRupiah ? (n) => formatIDR(n) : undefined,
  });

  if (!counter.error) {
    counter.start();
  } else {
    el.textContent = isRupiah ? formatIDR(endValue) : `${prefix}${endValue}${suffix}`;
  }
}

/** Animasi lebar bar proporsi neraca / rasio menggunakan GSAP. */
export function animateBarWidth(el, pct) {
  if (!el) return;
  const clamped = Math.max(0, Math.min(100, Number(pct) || 0));
  if (prefersReducedMotion()) {
    el.style.width = `${clamped}%`;
    return;
  }
  gsap.to(el, {
    width: `${clamped}%`,
    duration: 0.55,
    ease: 'power3.out',
    overwrite: 'auto',
  });
}

/** Animasi masuk baris jurnal baru (flash lembut tanpa layout shift). */
export function highlightNewRow(rowEl) {
  if (!rowEl || prefersReducedMotion()) return;
  gsap.fromTo(
    rowEl,
    { opacity: 0, y: -8 },
    { opacity: 1, y: 0, duration: 0.32, ease: 'power2.out' }
  );
}

/** Animasi denyut halus badge status seimbang (Balanced). */
export function pulseBadge(badgeEl) {
  if (!badgeEl || prefersReducedMotion()) return;
  gsap.fromTo(
    badgeEl,
    { scale: 0.94 },
    { scale: 1, duration: 0.35, ease: 'back.out(2)', overwrite: 'auto' }
  );
}

/** Animasi angka KPI pada Hero (Semester, Keahlian, Pencapaian) saat halaman siap. */
export function initHeroKpiCounters() {
  const ids = ['stat-semester', 'stat-skills', 'stat-achievements'];
  ids.forEach((id) => {
    const el = document.getElementById(id);
    if (!el) return;
    const raw = (el.textContent || '').trim();
    const num = parseInt(raw.replace(/\D/g, ''), 10);
    if (!Number.isFinite(num)) return;
    const hasPlus = raw.includes('+');
    el.dataset.numValue = '0';
    animateNumber(el, num, { suffix: hasPlus ? '+' : '', duration: 0.9 });
  });
}

/** Animasi masuk berbasis ScrollTrigger pada elemen interaktif akuntansi. */
export function initAccountingScrollReveal(targetEl) {
  if (!targetEl || prefersReducedMotion()) return;
  gsap.fromTo(
    targetEl,
    { opacity: 0, y: 18 },
    {
      opacity: 1,
      y: 0,
      duration: 0.55,
      ease: 'power2.out',
      scrollTrigger: {
        trigger: targetEl,
        start: 'top 88%',
        once: true,
      },
    }
  );
}

/**
 * Ekspos API animasi ke window.PortfolioMotion agar penambahan animasi baru
 * di masa depan (GSAP / ScrollTrigger / CountUp) dapat langsung dipakai.
 */
export function exposePortfolioMotion() {
  if (typeof window === 'undefined') return;
  window.PortfolioMotion = {
    gsap,
    ScrollTrigger,
    CountUp,
    animateNumber,
    animateBarWidth,
    highlightNewRow,
    pulseBadge,
    initHeroKpiCounters,
    initAccountingScrollReveal,
    prefersReducedMotion,
  };
}
