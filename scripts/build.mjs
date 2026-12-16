import './prepare-assets.mjs';
import { cp, mkdir, rm } from 'node:fs/promises';
import { resolve, basename } from 'node:path';
const root = resolve(import.meta.dirname, '..');
const dist = resolve(root, 'dist');
// Keep PolyTrack in the repository without publishing it at its old URL.
const archivedGame = resolve(root, 'games/polytrack');
await rm(dist, {recursive:true,force:true});
await mkdir(dist, {recursive:true});
for (const name of ['index.html','app.js','style.css','games.json','favicon.ico','games']) {
  await cp(resolve(root, name), resolve(dist, name), {
    recursive: true,
    filter: source => source !== archivedGame && !basename(source).startsWith('.') &&
      basename(source) !== 'package.json' && !/(?:\.zip|\.part\d+|\.DS_Store)$/.test(source)
  });
}
console.log('Static website built in dist/');
