import nextVitals from 'eslint-config-next/core-web-vitals';
const config = [
  { ignores:['.next/**','node_modules/**','work/**','data/**','docs/**'] },
  ...nextVitals
];
export default config;
