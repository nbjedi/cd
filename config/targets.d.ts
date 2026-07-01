// Type declarations so the TypeScript specs can import the .mjs config cleanly.
export const BASE_URL: string;
export const pages: { name: string; path: string }[];
export const settings: {
  timeoutMs: number;
  waitUntil: 'load' | 'domcontentloaded' | 'networkidle' | 'commit';
  slowThresholdMs: number;
  readySelector: string;
};
