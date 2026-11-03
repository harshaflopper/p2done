// Copies dist/index.html into a folder for every route declared in App.jsx
// (e.g. dist/exam-allotment/index.html) so that refreshing or opening a deep
// link on a static host like Vercel loads the app instead of returning 404.
import { readFileSync, mkdirSync, copyFileSync } from 'fs';
import { dirname, join } from 'path';
import { fileURLToPath } from 'url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const dist = join(root, 'dist');
const appSource = readFileSync(join(root, 'src', 'App.jsx'), 'utf-8');

const routes = [...appSource.matchAll(/<Route\s+path="([^"]+)"/g)]
    .map(match => match[1])
    .filter(path => path !== '/' && !path.includes(':') && !path.includes('*'));

routes.forEach(route => {
    const target = join(dist, route, 'index.html');
    mkdirSync(dirname(target), { recursive: true });
    copyFileSync(join(dist, 'index.html'), target);
});

console.log(`SPA fallback: copied index.html for ${routes.join(', ')}`);
