/** @type {import('tailwindcss').Config} */
export default {
  content: [
    "./src/**/*.{js,ts,jsx,tsx,html}",
  ],
  theme: {
    extend: {
      colors: {
        'troll-red': '#ef4444',
        'troll-orange': '#f97316',
        'troll-yellow': '#eab308',
        'safe-green': '#22c55e',
      },
    },
  },
  plugins: [],
}
