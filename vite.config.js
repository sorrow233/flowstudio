import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import fs from 'node:fs'
import path from 'node:path'

function flowServiceWorkerSync() {
    return {
        name: 'flow-service-worker-sync',
        closeBundle() {
            const distDir = path.resolve(__dirname, 'dist');
            const swPath = path.join(distDir, 'sw.js');
            const assetsDir = path.join(distDir, 'assets');
            if (!fs.existsSync(swPath) || !fs.existsSync(assetsDir)) return;

            const pkg = JSON.parse(fs.readFileSync(path.resolve(__dirname, 'package.json'), 'utf8'));
            const assetFiles = fs.readdirSync(assetsDir)
                .filter((name) => /\.(js|css)$/.test(name))
                .sort()
                .map((name) => `/assets/${name}`);
            const candidates = [
                '/apple-touch-icon.png',
                '/favicon-16x16.png',
                '/favicon-32x32.png',
                '/favicon-64x64.png',
                '/icon-192.png',
                '/site.webmanifest',
            ].filter((rel) => fs.existsSync(path.join(distDir, rel.slice(1))));
            const staticFiles = [
                ...(candidates.includes('/apple-touch-icon.png') ? ['/apple-touch-icon.png'] : []),
                ...assetFiles,
                ...candidates.filter((rel) => rel !== '/apple-touch-icon.png'),
            ];
            const buildId = `${pkg.version || '2.12.8'}-${Date.now().toString(36)}-ja`;
            let sw = fs.readFileSync(swPath, 'utf8');
            sw = sw.replace(/const BUILD_ID = "[^"]*";/, `const BUILD_ID = "${buildId}";`);
            sw = sw.replace(
                /const PRECACHE_URLS = \[[\s\S]*?\];/,
                `const PRECACHE_URLS = ${JSON.stringify(staticFiles, null, 4)};`
            );
            fs.writeFileSync(swPath, sw);
        },
    };
}

export default defineConfig({
    plugins: [react(), flowServiceWorkerSync()],
    build: {
        rollupOptions: {
            output: {
                manualChunks(id) {
                    if (!id.includes('node_modules')) return undefined;

                    if (
                        id.includes('/react/') ||
                        id.includes('/react-dom/') ||
                        id.includes('/react-router-dom/') ||
                        id.includes('/scheduler/')
                    ) {
                        return 'react-vendor';
                    }

                    if (
                        id.includes('/firebase/analytics') ||
                        id.includes('/@firebase/analytics')
                    ) {
                        return 'firebase-analytics-vendor';
                    }

                    if (
                        id.includes('/firebase/firestore') ||
                        id.includes('/@firebase/firestore')
                    ) {
                        return 'firebase-firestore-vendor';
                    }

                    if (
                        id.includes('/firebase/auth') ||
                        id.includes('/@firebase/auth')
                    ) {
                        return 'firebase-auth-vendor';
                    }

                    if (
                        id.includes('/firebase/app') ||
                        id.includes('/@firebase/app') ||
                        id.includes('/@firebase/component') ||
                        id.includes('/@firebase/util') ||
                        id.includes('/@firebase/')
                    ) {
                        return 'firebase-core-vendor';
                    }

                    if (
                        id.includes('/yjs/') ||
                        id.includes('/y-indexeddb/') ||
                        id.includes('/lib0/')
                    ) {
                        return 'sync-vendor';
                    }

                    if (
                        id.includes('/prosemirror-') ||
                        id.includes('/markdown-it') ||
                        id.includes('/markdown-it-mark')
                    ) {
                        return 'editor-vendor';
                    }

                    if (id.includes('/date-fns/')) {
                        return 'date-vendor';
                    }

                    if (
                        id.includes('/framer-motion/') ||
                        id.includes('/lucide-react/') ||
                        id.includes('/canvas-confetti/') ||
                        id.includes('/sonner/')
                    ) {
                        return 'ui-vendor';
                    }

                    if (
                        id.includes('/uuid/') ||
                        id.includes('/clsx/') ||
                        id.includes('/tailwind-merge/')
                    ) {
                        return 'utils-vendor';
                    }

                    return 'vendor';
                },
            },
        },
    },
    resolve: {
        alias: {
            '@': path.resolve(__dirname, './src'),
        },
    },
})
