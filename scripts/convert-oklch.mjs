#!/usr/bin/env node
/**
 * Converts the EduGuide web client's oklch() design tokens to hex/rgba so the
 * React Native theme can use them. The web client
 * (eduguide/client/src/styles/globals.css) is the source of truth; this script
 * documents exactly how the values in src/theme/tokens.ts were derived.
 *
 * Usage: node scripts/convert-oklch.mjs
 *
 * Math: OKLCH -> OKLab -> linear sRGB (Björn Ottosson's matrices) -> gamma
 * encoded sRGB -> 8-bit hex. Alpha is kept as a 0..1 float and emitted as
 * rgba() when the reference token has one.
 */

const TOKENS = {
  light: {
    background: [1, 0, 0],
    foreground: [0.145, 0, 0],
    card: [1, 0, 0],
    'card-foreground': [0.145, 0, 0],
    popover: [1, 0, 0],
    'popover-foreground': [0.145, 0, 0],
    primary: [0.488, 0.243, 264.376],
    'primary-foreground': [0.97, 0.014, 254.604],
    secondary: [0.967, 0.001, 286.375],
    'secondary-foreground': [0.21, 0.006, 285.885],
    muted: [0.97, 0, 0],
    'muted-foreground': [0.556, 0, 0],
    accent: [0.97, 0, 0],
    'accent-foreground': [0.205, 0, 0],
    destructive: [0.577, 0.245, 27.325],
    border: [0.922, 0, 0],
    input: [0.922, 0, 0],
    ring: [0.708, 0, 0],
    sidebar: [0.985, 0, 0],
    'sidebar-foreground': [0.145, 0, 0],
    'sidebar-primary': [0.546, 0.245, 262.881],
    'sidebar-primary-foreground': [0.97, 0.014, 254.604],
    'sidebar-accent': [0.97, 0, 0],
    'sidebar-accent-foreground': [0.205, 0, 0],
    'sidebar-border': [0.922, 0, 0],
    'sidebar-ring': [0.708, 0, 0],
    'chart-1': [0.809, 0.105, 251.813],
    'chart-2': [0.623, 0.214, 259.815],
    'chart-3': [0.546, 0.245, 149.574],
    'chart-4': [0.488, 0.243, 264.376],
    'chart-5': [0.424, 0.199, 265.638],
  },
  dark: {
    background: [0.145, 0, 0],
    foreground: [0.985, 0, 0],
    card: [0.205, 0, 0],
    'card-foreground': [0.985, 0, 0],
    popover: [0.205, 0, 0],
    'popover-foreground': [0.985, 0, 0],
    primary: [0.424, 0.199, 265.638],
    'primary-foreground': [0.97, 0.014, 254.604],
    secondary: [0.274, 0.006, 286.033],
    'secondary-foreground': [0.985, 0, 0],
    muted: [0.269, 0, 0],
    'muted-foreground': [0.708, 0, 0],
    accent: [0.269, 0, 0],
    'accent-foreground': [0.985, 0, 0],
    destructive: [0.704, 0.191, 22.216],
    border: [1, 0, 0, 0.1],
    input: [1, 0, 0, 0.15],
    ring: [0.556, 0, 0],
    sidebar: [0.205, 0, 0],
    'sidebar-foreground': [0.985, 0, 0],
    'sidebar-primary': [0.623, 0.214, 259.815],
    'sidebar-primary-foreground': [0.97, 0.014, 254.604],
    'sidebar-accent': [0.269, 0, 0],
    'sidebar-accent-foreground': [0.985, 0, 0],
    'sidebar-border': [1, 0, 0, 0.1],
    'sidebar-ring': [0.556, 0, 0],
    'chart-1': [0.809, 0.105, 251.813],
    'chart-2': [0.623, 0.214, 259.815],
    'chart-3': [0.546, 0.245, 149.574],
    'chart-4': [0.488, 0.243, 264.376],
    'chart-5': [0.424, 0.199, 265.638],
  },
};

// Linear-light sRGB -> gamma-encoded sRGB (the direction RN needs).
const encodeGamma = (channel) => {
  const sign = channel < 0 ? -1 : 1;
  const value = Math.abs(channel);
  return sign * (value <= 0.0031308 ? value * 12.92 : 1.055 * value ** (1 / 2.4) - 0.055);
};

const oklchToRgb = ([l, c, h]) => {
  const rad = (h * Math.PI) / 180;
  const a = c * Math.cos(rad);
  const b = c * Math.sin(rad);

  const lPrime = l + 0.3963377774 * a + 0.2158037573 * b;
  const mPrime = l - 0.1055613458 * a - 0.0638541728 * b;
  const sPrime = l - 0.0894841775 * a - 1.291485548 * b;

  const l3 = lPrime ** 3;
  const m3 = mPrime ** 3;
  const s3 = sPrime ** 3;

  const linear = [
    4.0767416621 * l3 - 3.3077115913 * m3 + 0.2309699292 * s3,
    -1.2684380046 * l3 + 2.6097574011 * m3 - 0.3413193965 * s3,
    -0.0041960863 * l3 - 0.7034186147 * m3 + 1.707614701 * s3,
  ];
  return linear.map((channel) => Math.min(1, Math.max(0, encodeGamma(channel))));
};

const toHex = (rgb) =>
  '#' +
  rgb
    .map((channel) => Math.round(channel * 255).toString(16).padStart(2, '0'))
    .join('')
    .toUpperCase();

for (const [scheme, tokens] of Object.entries(TOKENS)) {
  console.log(`\n// ${scheme}`);
  for (const [name, value] of Object.entries(tokens)) {
    const [l, c, h, alpha] = value;
    const rgb = oklchToRgb([l, c, h]);
    const rendered =
      alpha === undefined
        ? toHex(rgb)
        : `rgba(${rgb.map((channel) => Math.round(channel * 255)).join(', ')}, ${alpha})`;
    console.log(`  ${name}: '${rendered}',`);
  }
}
