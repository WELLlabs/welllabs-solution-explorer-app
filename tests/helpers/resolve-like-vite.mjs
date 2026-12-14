import { existsSync } from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';
import path from 'node:path';

const FRONTEND_SRC = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../frontend/src');
const EXTENSIONS = ['.js', '.jsx', '.mjs', '/index.js'];

export async function resolve(specifier, context, nextResolve) {
  let target = null;
  if (specifier.startsWith('@/')) {
    target = path.join(FRONTEND_SRC, specifier.slice(2));
  } else if ((specifier.startsWith('./') || specifier.startsWith('../')) && context.parentURL?.startsWith('file:')) {
    target = path.resolve(path.dirname(fileURLToPath(context.parentURL)), specifier);
  }

  if (target && !existsSync(target) || (target && !path.extname(target))) {
    const found = EXTENSIONS.map((ext) => target + ext).find((p) => existsSync(p));
    if (found) return nextResolve(pathToFileURL(found).href, context);
  }
  if (target && specifier.startsWith('@/')) return nextResolve(pathToFileURL(target).href, context);
  return nextResolve(specifier, context);
}
