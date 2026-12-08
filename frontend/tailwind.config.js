/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      fontFamily: {
        sans: ['"Plus Jakarta Sans"', 'Inter', 'system-ui', '-apple-system', 'sans-serif'],
        mono: ['"JetBrains Mono"', 'ui-monospace', 'SFMono-Regular', 'Menlo', 'monospace'],
      },
      colors: {
        pine: {
          50: '#eef7f2',
          100: '#d6ebe0',
          200: '#b0d7c3',
          500: '#277a52',
          600: '#1b5e3f',
          700: '#154b32',
          800: '#123826',
          900: '#0f2419',
          950: '#0a1710',
        },
        ember: {
          50: '#fff4ee',
          100: '#ffe4d6',
          200: '#ffc4a8',
          500: '#e85d26',
          600: '#d94e1f',
          700: '#b53d16',
        },
        canvas: {
          DEFAULT: '#f6f5f0',
          card: '#ffffff',
          line: '#e4e2d8',
        },
        forest: {
          50: '#eef7f2',
          100: '#d6ebe0',
          600: '#1b5e3f',
          700: '#154b32',
          800: '#123826',
          900: '#0f2419',
        },
      },
    },
  },
  plugins: [],
};
