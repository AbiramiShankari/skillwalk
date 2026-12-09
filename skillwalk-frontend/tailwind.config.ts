import type { Config } from "tailwindcss";

const config: Config = {
  content: [
    "./src/pages/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/components/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/features/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/app/**/*.{js,ts,jsx,tsx,mdx}",
  ],
  theme: {
    extend: {
      colors: {
        brand: {
          navy: "#011F6B",
          "navy-dark": "#00144A",
          "navy-light": "#13358A",
          yellow: "#FCD115",
          "yellow-hover": "#E6BC09",
          "yellow-soft": "#FFF7CC",
          white: "#FFFFFF",
          light: "#F4F6FC",
          ink: "#17233D",
          muted: "#54617A",
          border: "#DFE5F2",
        },
      },
      fontFamily: {
        sans: [
          "var(--font-source-sans)",
          "system-ui",
          "-apple-system",
          "BlinkMacSystemFont",
          "Segoe UI",
          "sans-serif",
        ],
      },
      boxShadow: {
        editorial: "0 12px 32px -8px rgba(1, 31, 107, 0.10)",
        card: "0 4px 20px -4px rgba(1, 31, 107, 0.08)",
        "card-hover": "0 18px 36px -10px rgba(1, 31, 107, 0.16)",
      },
    },
  },
  plugins: [],
};

export default config;
