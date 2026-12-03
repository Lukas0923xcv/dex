/** @type {import('tailwindcss').Config} */
export default {
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  darkMode: 'class',
  theme: {
    extend: {
      // Design tokens live as CSS variables in src/index.css (light on :root, dark on html.dark)
      colors: {
        bg: 'var(--bg)',
        surface: 'var(--surface)',
        'surface-2': 'var(--surface-2)',
        'surface-3': 'var(--surface-3)',
        line: 'var(--border)',
        'line-strong': 'var(--border-strong)',
        ink: 'var(--text)',
        'ink-2': 'var(--text-2)',
        'ink-3': 'var(--text-3)',
        accent: 'var(--accent)',
        'accent-soft': 'var(--accent-soft)',
        'accent-ink': 'var(--accent-text)',
        'on-accent': 'var(--on-accent)',
        'caught-bg': 'var(--caught-bg)',
        shiny: 'var(--shiny)',
        'shiny-bg': 'var(--shiny-bg)',
        'shiny-ring': 'var(--shiny-ring)',
        shade: 'var(--shadow)',
        'shade-bg': 'var(--shadow-bg)',
        danger: 'var(--danger)',
        'danger-bg': 'var(--danger-bg)',
        focus: 'var(--focus)',
      },
      fontFamily: {
        sans: ['"Inter Variable"', 'Inter', 'system-ui', 'sans-serif'],
        display: ['"Space Grotesk"', '"Inter Variable"', 'sans-serif'],
      },
      boxShadow: {
        e1: 'var(--e1)',
        e2: 'var(--e2)',
        e3: 'var(--e3)',
      },
    },
  },
  plugins: [],
}
