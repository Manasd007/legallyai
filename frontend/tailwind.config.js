const dir = __dirname.replace(/\\/g, "/");

module.exports = {
  darkMode: "class",
  content: [`${dir}/app/**/*.{ts,tsx}`, `${dir}/components/**/*.{ts,tsx}`],
  theme: {
    extend: {
      colors: {
        parchment: "rgb(var(--c-parchment) / <alpha-value>)",
        ink: "rgb(var(--c-ink) / <alpha-value>)",
        surface: "rgb(var(--c-surface) / <alpha-value>)",
        brand: "rgb(var(--c-brand) / <alpha-value>)",
        onbrand: "rgb(var(--c-on-brand) / <alpha-value>)",

        cream: "#f4f4f4",
        navy: {
          700: "#2a2a2c",
          800: "#1e1e20",
          900: "#161617",
          950: "#0e0e0f",
        },
        gold: {
          300: "rgb(var(--c-gold-300) / <alpha-value>)",
          400: "rgb(var(--c-gold-400) / <alpha-value>)",
          500: "rgb(var(--c-gold-500) / <alpha-value>)",
          600: "rgb(var(--c-gold-600) / <alpha-value>)",
          700: "rgb(var(--c-gold-700) / <alpha-value>)",
        },
      },
      fontFamily: {
        serif: ["var(--font-serif)", "Georgia", "serif"],
        sans: ["var(--font-sans)", "system-ui", "sans-serif"],
        mono: ["var(--font-sans)", "system-ui", "sans-serif"],
      },
      borderWidth: { DEFAULT: "1px", 2: "1px", 4: "2px" },
      borderRadius: {
        none: "0",
        sm: "3px",
        DEFAULT: "6px",
        md: "6px",
        lg: "8px",
        xl: "10px",
        "2xl": "12px",
        "3xl": "16px",
        full: "9999px",
      },
      boxShadow: {
        card: "0 1px 2px rgb(var(--c-ink) / 0.04)",
        lift: "0 1px 2px rgb(var(--c-ink) / 0.04), 0 12px 32px -16px rgb(var(--c-ink) / 0.22)",
        brutal: "0 1px 2px rgb(var(--c-ink) / 0.04), 0 8px 24px -14px rgb(var(--c-ink) / 0.2)",
        "brutal-sm": "0 1px 2px rgb(var(--c-ink) / 0.05)",
        "brutal-lg": "0 1px 2px rgb(var(--c-ink) / 0.05), 0 30px 60px -30px rgb(var(--c-ink) / 0.35)",
        "brutal-gold": "0 1px 2px rgb(var(--c-ink) / 0.05)",
      },
      maxWidth: { content: "76rem" },
    },
  },
  plugins: [],
};
