// Copies the app, exactly as written, into www/ for Capacitor to embed. Not a build: no transforms.
import { cp, rm, mkdir } from 'node:fs/promises';

await rm('www', { recursive: true, force: true });
await mkdir('www');
for (const path of ['index.html', 'manifest.webmanifest', 'src', 'assets']) {
  await cp(path, `www/${path}`, { recursive: true, filter: (p) => !p.includes('__tests__') });
}
console.log('www/ ready');
