// Panda silently drops most of panda.config.ts when the Windows drive letter is
// lowercase ("c:\..."), which breaks every page. A no-op everywhere else.
const cwd = process.cwd().replace(/^[a-z]:/, (drive) => drive.toUpperCase());

const config = {
  plugins: { "@pandacss/dev/postcss": { cwd } },
};

export default config;
