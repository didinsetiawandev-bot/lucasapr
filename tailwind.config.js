/**
 * Konfigurasi Tailwind CSS utama situs portofolio Puspa.
 * Membaca token CSS variables FPL (Fantasy Premier League flat purple palette)
 * sehingga otomatis mendukung Light Mode (default) dan Dark Mode.
 * @type {import('tailwindcss').Config}
 */
module.exports = {
  content: [
    './*.html',
    './_expRenderer.js',
    './script.js',
    './src/**/*.{js,ts,html}',
  ],
  theme: {
    extend: {
      colors: {
        bg: 'rgb(var(--tw-bg) / <alpha-value>)',
        surface: 'rgb(var(--tw-surface) / <alpha-value>)',
        raised: 'rgb(var(--tw-raised) / <alpha-value>)',
        deep: 'rgb(var(--tw-deep) / <alpha-value>)',
        line: 'rgb(var(--tw-border) / <alpha-value>)',
        linesubtle: 'rgb(var(--tw-border-subtle) / <alpha-value>)',
        ink: 'rgb(var(--tw-text-primary) / <alpha-value>)',
        ink2: 'rgb(var(--tw-text-secondary) / <alpha-value>)',
        muted: 'rgb(var(--tw-text-muted) / <alpha-value>)',
        faint: 'rgb(var(--tw-text-faint) / <alpha-value>)',
        plum: 'rgb(var(--tw-accent-iris) / <alpha-value>)',
        plumhover: 'rgb(var(--tw-accent-violet) / <alpha-value>)',
        orchid: 'rgb(var(--tw-accent-orchid) / <alpha-value>)',
        crimson: 'rgb(var(--tw-accent-pink) / <alpha-value>)',
        mint: 'rgb(var(--tw-accent-mint) / <alpha-value>)',
        mintbg: 'rgb(var(--tw-mint-bg) / <alpha-value>)',
        warn: 'rgb(var(--tw-warn) / <alpha-value>)',
        warnbg: 'rgb(var(--tw-warn-bg) / <alpha-value>)',
        taghard: 'rgb(var(--tw-tag-hard) / <alpha-value>)',
        tagsoft: 'rgb(var(--tw-tag-soft) / <alpha-value>)',
      },
      fontFamily: {
        display: ["'Cormorant Garamond'", 'Georgia', 'serif'],
        sans: ["'Plus Jakarta Sans'", 'ui-sans-serif', 'system-ui', 'sans-serif'],
        mono: ["'Space Mono'", 'ui-monospace', 'monospace'],
      },
      maxWidth: {
        site: '1100px',
      },
    },
  },
  plugins: [],
};
