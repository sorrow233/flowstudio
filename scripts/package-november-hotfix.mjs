// Run in an isolated export of ec2b860a, using the /assets files from deployment
// 652da9b6 in snapshot/ and the updated public/sw.js and functions/_middleware.js.
// The original deployment included changes missing from its recorded Git revision.
import fs from 'node:fs';
import assert from 'node:assert/strict';

const folder = 'nov-2127';
const sw = fs.readFileSync('public/sw.js', 'utf8');
const paths = JSON.parse(sw.match(/const PRECACHE_URLS = (\[[\s\S]*?\]);/)[1]);
const assets = paths.filter(path => path.startsWith('/assets/'));
assert.equal(assets.length, 26);
const entry = 'index-C-EuL4P8.js';
const style = 'index-7d0Sx8_j.css';
assert.ok(fs.readFileSync('snapshot/' + entry, 'utf8').includes('flowFirestoreFetchGuard'));
fs.cpSync('public', 'dist', { recursive: true });
fs.mkdirSync('dist/assets/' + folder, { recursive: true });
for (const path of assets) {
    const code = fs.readFileSync('snapshot/' + path.split('/').pop(), 'utf8');
    assert.ok(code.trim() && !code.trimStart().startsWith('<'), path);
    // Preserve the original paths for existing tabs, isolate the new module graph.
    fs.writeFileSync('dist' + path, code);
    const scoped = code.replaceAll('"assets/', '"assets/' + folder + '/');
    fs.writeFileSync('dist' + path.replace('/assets/', '/assets/' + folder + '/'), scoped);
}
const html = fs.readFileSync('index.html', 'utf8').replace('<script type="module" src="/src/main.jsx"></script>', '');
assert.ok(!html.includes('/src/main.jsx'));
const root = '/assets/' + folder + '/';
const tags = [
    '<link rel="stylesheet" href="' + root + style + '">',
    '<script type="module" crossorigin src="' + root + entry + '"></script>',
].join('\n');
fs.writeFileSync('dist/index.html', html.replace('</head>', tags + '\n</head>'));
fs.writeFileSync('dist/sw.js', sw.replace(/const BUILD_ID = ".*?";/, 'const BUILD_ID = "2.12.7-nov";')
    .replace('const PRECACHE_URLS = ' + JSON.stringify(paths, null, 4),
        'const PRECACHE_URLS = ' + JSON.stringify(paths.map(p => p.replace('/assets/', root)), null, 4)));
assert.ok(fs.readFileSync('dist/sw.js', 'utf8').includes(root + entry));
fs.writeFileSync('dist/_headers', '/sw.js\n  Cache-Control: no-cache, must-revalidate\n');
