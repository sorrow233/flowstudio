import fs from 'node:fs';

export const DEFAULT_INFO_ENV_PATH = '/Users/kang/Documents/info/.env';

export function loadEnvFile(filePath = process.env.INFO_ENV_PATH || DEFAULT_INFO_ENV_PATH) {
    if (!fs.existsSync(filePath)) return;

    const text = fs.readFileSync(filePath, 'utf8');
    text.split(/\r?\n/).forEach((rawLine) => {
        let line = rawLine.trim();
        if (!line || line.startsWith('#')) return;
        if (line.startsWith('export ')) line = line.slice('export '.length).trim();

        const splitIndex = line.indexOf('=');
        if (splitIndex < 1) return;

        const key = line.slice(0, splitIndex).trim();
        const value = line.slice(splitIndex + 1).trim().replace(/^['"]|['"]$/g, '');
        if (key && process.env[key] === undefined) process.env[key] = value;
    });
}

export function getConfigList(name, fallbackNames = []) {
    const names = [name, ...fallbackNames];
    for (const key of names) {
        const value = process.env[key];
        const items = String(value || '').split(',').map((item) => item.trim()).filter(Boolean);
        if (items.length > 0) return items;
    }
    return [];
}

export function ensureDir(dirPath) {
    fs.mkdirSync(dirPath, { recursive: true });
}
