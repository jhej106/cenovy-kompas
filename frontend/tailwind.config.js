/** @type {import('tailwindcss').Config} */
export default {
  darkMode: 'class',
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      fontFamily: {
        sans: [
          'Inter',
          'system-ui',
          '-apple-system',
          'BlinkMacSystemFont',
          '"Segoe UI"',
          'Roboto',
          'sans-serif',
        ],
      },
      colors: {
        surface: {
          page: 'var(--surface-page)',
          card: 'var(--surface-card)',
          elevated: 'var(--surface-elevated)',
          subtle: 'var(--surface-subtle)',
        },
      },
      borderColor: {
        hairline: 'var(--border-hairline)',
      },
      transitionTimingFunction: {
        'v2-spring': 'cubic-bezier(0.34, 1.56, 0.64, 1)',
        'v2-spring-gentle': 'cubic-bezier(0.34, 1.35, 0.64, 1)',
        'v2-out': 'cubic-bezier(0.22, 1, 0.36, 1)',
      },
    },
  },
  plugins: [],
};
