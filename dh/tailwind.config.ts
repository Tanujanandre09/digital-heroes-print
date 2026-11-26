import type { Config } from "tailwindcss";

// Palette borrowed from the press room: process ink on cool plate-grey stock.
export default {
  content: ["./app/**/*.{ts,tsx}", "./components/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        stock: "#EDEFF1",   // cool uncoated paper
        sheet: "#FFFFFF",
        ink: "#15181D",     // rich black
        slate: "#5B6470",   // secondary text
        rule: "#C9CED5",    // hairlines
        magenta: "#D4006F", // process magenta: every call to action
        "magenta-dark": "#A80058",
        cyan: "#0091C7",    // info / in-progress
        yellow: "#F2C200",  // attention
        ok: "#1E7F4F",
      },
      fontFamily: {
        display: ["Unbounded", "system-ui", "sans-serif"],
        body: ["'IBM Plex Sans'", "system-ui", "sans-serif"],
        mono: ["'IBM Plex Mono'", "ui-monospace", "monospace"],
      },
    },
  },
  plugins: [],
} satisfies Config;
