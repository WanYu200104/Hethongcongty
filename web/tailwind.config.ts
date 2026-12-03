import type { Config } from "tailwindcss";

const config: Config = {
  content: ["./src/**/*.{js,ts,jsx,tsx,mdx}"],
  darkMode: ["class"],
  theme: {
    extend: {
      colors: {
        // Warm brown / beige palette (low saturation), dark = deep brown.
        // Kept for existing pages; the redesigned shell uses the
        // "Warm Editorial Enterprise" CSS-variable tokens below.
        brand: {
          50: "#faf7f2",
          100: "#f3ede3",
          200: "#e7dcc8",
          300: "#d8c6a6",
          400: "#c4a87e",
          500: "#a98a5f",
          600: "#8f6f47",
          700: "#75583a",
          800: "#5f4630",
          900: "#4a3626",
          950: "#2e2118",
        },
        // 4-step surface ladder (CSS vars in globals.css, light + dark parity)
        surface: {
          app: "var(--bg-app)",
          canvas: "var(--bg-canvas)",
          DEFAULT: "var(--bg-surface)",
          hover: "var(--bg-surface-hover)",
          active: "var(--bg-surface-active)",
        },
        // Ink / text hierarchy
        ink: {
          DEFAULT: "var(--text-primary)",
          secondary: "var(--text-secondary)",
          tertiary: "var(--text-tertiary)",
        },
        // Brand accent (espresso / bronze-brown)
        accent: {
          DEFAULT: "var(--accent)",
          hover: "var(--accent-hover)",
          soft: "var(--accent-soft)",
          text: "var(--accent-text)",
        },
        // 1px translucent hairlines
        line: {
          subtle: "var(--border-subtle)",
          DEFAULT: "var(--border-default)",
        },
      },
      fontFamily: {
        sans: [
          "var(--font-be-vietnam)",
          "Inter",
          "system-ui",
          "-apple-system",
          "Segoe UI",
          "Roboto",
          "sans-serif",
        ],
      },
    },
  },
  plugins: [],
};

export default config;
