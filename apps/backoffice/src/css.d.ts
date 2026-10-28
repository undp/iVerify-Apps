/** Style sheets are read as text (webpack's asset/source, and a transform in the tests). */
declare module '*.css' {
  const text: string;
  export default text;
}
