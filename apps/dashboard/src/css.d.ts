// CSS and images are bundled by esbuild (scripts/build.ts); TypeScript only needs to know the imports exist.
declare module '*.css';
declare module '*.webp' {
  /** The image, inlined as a data URL. */
  const src: string;
  export default src;
}
