const dir = __dirname.replace(/\\/g, "/");
const token = (name) => `rgb(var(--${name}) / <alpha-value>)`;

module.exports = {
  darkMode: "class",
  content: [`${dir}/app/**/*.{ts,tsx}`, `${dir}/components/**/*.{ts,tsx}`],
  theme: {
    screens: { sm: "640px", md: "800px", lg: "1001px", xl: "1281px", "2xl": "1700px" },
    extend: {
      colors: {
        panel: token("panel"),
        ink: token("ink"),
        soft: token("soft"),
        line: token("line"),
        field: token("field"),
        red: token("red"),
        alert: token("alert"),
        mark: token("mark"),
        markink: token("mark-ink"),
        wall: "#1c0a0c",
        cloth: "#34181b",
        gilt: "#f0cf8e",
        allowed: "#a3222d",
        dismissed: "#2f4b80",
        mixed: "#c08a4e",
        unknown: "#d8ccc3",
      },
      fontFamily: {
        show: ["var(--font-show)", "Times New Roman", "serif"],
        print: ["var(--font-print)", "Times New Roman", "serif"],
        sans: ["var(--font-ui)", "Segoe UI", "sans-serif"],
      },
      borderRadius: { DEFAULT: "2px" },
      transitionTimingFunction: { out: "cubic-bezier(.2,.8,.2,1)" },
    },
  },
  plugins: [],
};
