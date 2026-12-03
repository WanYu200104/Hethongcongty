import type { Config } from "tailwindcss";

const config: Config = {
  content: ["./src/**/*.{js,ts,jsx,tsx,mdx}"],
  darkMode: ["class"],
  theme: {
    extend: {
      colors: {
        // Warm brown / beige palette (low saturation), dark = deep brown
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
      },
      fontFamily: {
        sans: ["system-ui", "-apple-system", "Segoe UI", "Roboto", "sans-serif"],
      },
    },
  },
  plugins: [],
};

export default config;
