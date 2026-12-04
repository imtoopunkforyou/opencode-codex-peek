import { glob } from 'node:fs/promises';
import { registerHooks } from 'node:module';
import { URL } from 'node:url';

const source = new URL('../src/', import.meta.url).href;

// Node does not map the TypeScript sources' ESM .js specifiers back to .ts.
registerHooks({
  resolve(specifier, context, nextResolve) {
    if (context.parentURL !== undefined && specifier.startsWith('.')) {
      const url = new URL(specifier, context.parentURL);
      if (url.href.startsWith(source) && url.pathname.endsWith('.js')) {
        return nextResolve(url.href.replace(/\.js$/u, '.ts'), context);
      }
    }
    return nextResolve(specifier, context);
  },
});

// Native coverage omits untouched modules, so load every runtime source file.
const sources = glob('**/*.ts', {
  cwd: new URL(source),
  exclude: ['**/*.d.ts'],
});
for await (const path of sources) {
  await import(new URL(path, source).href);
}
