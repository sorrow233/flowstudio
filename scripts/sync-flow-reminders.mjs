import { execFile } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { promisify } from 'node:util';
import { loadFlowTodos } from './lib/flowTodoSnapshot.mjs';

const execFileAsync = promisify(execFile);
const LIST_NAME = process.env.FLOW_REMINDERS_LIST_NAME || 'flow';
const JXA_SCRIPT_PATH = path.join(process.cwd(), 'scripts/lib/syncReminders.jxa');
const args = new Set(process.argv.slice(2));
const isDryRun = args.has('--dry-run');

function normalizeTitle(value) {
    return String(value || '').replace(/\s+/g, ' ').trim() || '（空）';
}

function buildReminderPayload(todos) {
    return todos.map((todo, index) => {
        const title = normalizeTitle(todo.normalizedContent || todo.content);
        const body = [
            `Flow ID: ${todo.id}`,
            `序号: ${index + 1}`,
            `AI分类: ${todo.aiAssistClass}`,
            `矛盾分类: ${todo.conflictClass}`,
            todo.note ? `备注: ${todo.note}` : '',
        ].filter(Boolean).join('\n');

        return {
            id: todo.id,
            title,
            body,
        };
    });
}

async function syncReminders(payload) {
    const payloadPath = path.join(os.tmpdir(), `flow-reminders-${Date.now()}.json`);
    fs.writeFileSync(payloadPath, JSON.stringify(payload, null, 2), 'utf8');

    try {
        const { stdout } = await execFileAsync('/usr/bin/osascript', [
            '-l',
            'JavaScript',
            JXA_SCRIPT_PATH,
            payloadPath,
            LIST_NAME,
        ], {
            maxBuffer: 1024 * 1024 * 4,
        });
        return JSON.parse(stdout.trim() || '{}');
    } finally {
        fs.rmSync(payloadPath, { force: true });
    }
}

async function main() {
    const todos = await loadFlowTodos({ mode: 'pending' });
    const payload = buildReminderPayload(todos);

    if (isDryRun) {
        console.log(JSON.stringify({
            dryRun: true,
            listName: LIST_NAME,
            pending: payload.length,
            preview: payload.slice(0, 5).map((item) => item.title),
        }, null, 2));
        return;
    }

    const result = await syncReminders(payload);
    console.log(JSON.stringify({
        success: true,
        pending: payload.length,
        ...result,
    }, null, 2));
}

main().catch((error) => {
    console.error(error);
    process.exit(1);
});
