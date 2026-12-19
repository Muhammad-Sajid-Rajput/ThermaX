/** @type {import('tailwindcss').Config} */
export default {
  darkMode: "class",
  content: ["./index.html", "./src/**/*.{js,ts,jsx,tsx}"],
  theme: {
    extend: {
      colors: {
        primary: {
          // One primary token: Tailwind green. 700 is the text-bearing
          // fill level (white on green-700 passes AA); 600 is for large
          // icons and decorative marks only. Mirrors --color-primary
          // in src/index.css.
          50: '#f0fdf4',
          100: '#dcfce7',
          200: '#bbf7d0',
          300: '#86efac',
          400: '#4ade80',
          500: '#22c55e',
          600: '#16a34a',
          700: '#15803d',
          800: '#166534',
          900: '#14532d',
          950: '#052e16',
        },
        secondary: {
          // Neutral slate tints (was orange; heat colours live in the
          // amber/orange/red severity semantics, not in chrome).
          50: '#f8fafc',
          100: '#f1f5f9',
          200: '#e2e8f0',
          300: '#cbd5e1',
          400: '#94a3b8',
          500: '#64748b',
          600: '#475569',
          700: '#334155',
          800: '#1e293b',
          900: '#0f172a',
        },
        accent: {
          50: '#fefce8',
          100: '#fef9c3',
          200: '#fef08a',
          300: '#fde047',
          400: '#facc15',
          500: '#eab308',
          600: '#ca8a04',
          700: '#a16207',
          800: '#854d0e',
          900: '#713f12',
        },
        success: {
          DEFAULT: '#2f855a',
          50: '#ecf7f0',
          400: '#5aa87e',
          500: '#2f855a',
          600: '#276e4b',
          900: '#17452e',
        },
        warning: '#c2872b',
        error: {
          DEFAULT: '#c65a43',
          50: '#fbf0ec',
          400: '#d67e68',
          500: '#c65a43',
          600: '#a84a36',
          900: '#5c2a20',
        },
        info: '#2f6f8b',
      },
      boxShadow: {
        button: '0 1px 2px 0 rgb(15 23 42 / 0.08)',
      },
      fontFamily: {
        sans: ['Inter', 'Segoe UI', 'ui-sans-serif', 'system-ui', 'sans-serif'],
        display: ['Sora', 'Inter', 'ui-sans-serif', 'system-ui', 'sans-serif'],
      },
      spacing: {
        '18': '4.5rem',
        '88': '22rem',
        '128': '32rem',
      },
      // Radius scale is intentionally larger than Tailwind defaults
      // (lg 1rem, xl 1.5rem, 2xl 2rem) and the whole UI was built on it,
      // so it stays. Usage convention: cards rounded-xl, controls
      // (buttons, inputs) rounded-lg, pills/badges rounded-full.
      borderRadius: {
        DEFAULT: "0.5rem",
        lg: "1rem",
        xl: "1.5rem",
        '2xl': '2rem',
        full: "9999px",
      },
      minWidth: {
        45: "45rem",
      },
      height: {
        18: '4.5rem',
        88: '22rem',
        100: '25rem',
        128: '32rem',
      },
      minHeight: {
        18: '4.5rem',
        88: '22rem',
        100: '25rem',
        128: '32rem',
      },
      animation: {
        'fade-in': 'fadeIn 0.5s ease-in-out',
        'slide-up': 'slideUp 0.3s ease-out',
        'pulse-slow': 'pulse 3s cubic-bezier(0.4, 0, 0.6, 1) infinite',
      },
      keyframes: {
        fadeIn: {
          '0%': { opacity: '0' },
          '100%': { opacity: '1' },
        },
        slideUp: {
          '0%': { transform: 'translateY(10px)', opacity: '0' },
          '100%': { transform: 'translateY(0)', opacity: '1' },
        },
      },
    },
  },
  plugins: [],
};
