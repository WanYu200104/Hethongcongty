import type { Config } from "tailwindcss";

const config: Config = {
  content: ["./src/**/*.{js,ts,jsx,tsx,mdx}"],
  darkMode: ["class"],
  theme: {
    extend: {
      colors: {
        // Warm brown / beige palette (low saturation), dark = deep brown.
        // Kept untouched for backwards compatibility with existing pages.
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
        // New token contract (CSS vars in globals.css, light + dark parity)
        sidebar: "var(--bg-sidebar)",
        canvas: "var(--bg-canvas)",
        // 3-tier surface elevation: canvas -> panel -> interactive
        panel: "var(--bg-panel)",
        panelHover: "var(--bg-panel-hover)",
        input: "var(--bg-input)",
        subtle: "var(--bg-subtle)",
        navactive: "var(--bg-nav-active)",
        // Semantic colors (per-mode values via CSS vars)
        semantic: {
          positive: "var(--semantic-positive)",
          warning: "var(--semantic-warning)",
          danger: "var(--semantic-danger)",
          info: "var(--semantic-info)",
        },
        // 4-step surface ladder (legacy alias, kept for existing pages)
        surface: {
          app: "var(--bg-app)",
          canvas: "var(--bg-canvas)",
          DEFAULT: "var(--bg-surface)",
          hover: "var(--bg-surface-hover)",
          active: "var(--bg-surface-active)",
        },
        // Ink / text hierarchy
        ink: {
          DEFAULT: "var(--ink-primary)",
          secondary: "var(--ink-secondary)",
          muted: "var(--ink-muted)",
          // Legacy aliases
          tertiary: "var(--ink-muted)",
        },
        // Brand accent (roasted espresso)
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
          strong: "var(--border-strong)",
        },
        // Status dots
        dot: {
          positive: "var(--dot-positive)",
          warning: "var(--dot-warning)",
          danger: "var(--dot-danger)",
          neutral: "var(--dot-neutral)",
        },
        danger: "var(--danger)",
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
