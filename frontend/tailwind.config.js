/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      fontFamily: {
        mono: ['JetBrains Mono', 'Fira Code', 'monospace'],
        sans: ['IBM Plex Sans', 'system-ui', 'sans-serif'],
      },
      colors: {
        surface: {
          0: '#0a0d14',
          1: '#0f1420',
          2: '#141a28',
          3: '#1a2235',
        },
        brand: {
          DEFAULT: '#00d4ff',
          dim: '#0099bb',
        },
        ok: '#00e676',
        warn: '#ffab40',
        error: '#ff5252',
      },
    },
  },
  plugins: [],
}
