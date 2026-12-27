/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      colors: {
        lime: {
          court: '#D4FF4E',
          hover: '#C5F538',
          soft: '#F0FFC2',
        },
        court: {
          green: '#2E5E24',
          dark: '#22471A',
          red: '#7B3424',
          orange: '#8E5A21',
          yellow: '#6D7A22',
          net: '#FFFFFF',
        },
        ink: {
          DEFAULT: '#121614',
          muted: '#5D6660',
          subtle: '#8A938D',
        },
      },
      fontFamily: {
        sans: ['Inter', 'system-ui', '-apple-system', 'Segoe UI', 'Roboto', 'sans-serif'],
      },
      boxShadow: {
        card: '0 1px 2px rgba(16, 24, 20, 0.04), 0 4px 16px rgba(16, 24, 20, 0.04)',
        cta: '0 6px 20px rgba(185, 240, 40, 0.35)',
      },
    },
  },
  plugins: [],
}
