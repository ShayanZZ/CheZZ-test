/** Replaced at build time by `define` in the Vite configs. */
declare const __CHEZZ_BUILD__: { label: string; date: string };

/** `import x from './file?gzip'`: the single-file build embeds the file compressed, as base64. */
declare module '*?gzip' {
  const data: string;
  export default data;
}

/** `import x from './file?base64'`: the single-file build embeds the file as a base64 string. */
declare module '*?base64' {
  const base64: string;
  export default base64;
}
