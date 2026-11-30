// Test yardımcısı: Vite gibi uzantısız içe aktarmaları (./houseTextures → ./houseTextures.js) çözer.
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
export async function resolve(spec, ctx, next) {
  try {
    return await next(spec, ctx);
  } catch (err) {
    if ((spec.startsWith('.') || spec.startsWith('/')) && ctx.parentURL?.startsWith('file:')) {
      for (const ext of ['.js', '.mjs', '/index.js']) {
        const u = new URL(spec + ext, ctx.parentURL);
        if (existsSync(fileURLToPath(u))) return next(u.href, ctx);
      }
    }
    throw err;
  }
}
