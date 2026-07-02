import fs from 'node:fs';
import path from 'node:path';
import { loadFlowTodos, markFlowTodosCompleted } from './lib/flowTodoSnapshot.mjs';
import { readRemindersList, writeRemindersList } from './lib/remindersAppleScript.mjs';

const LIST_NAME = process.env.FLOW_REMINDERS_LIST_NAME || 'flow';
const DATA_DIR = process.env.FLOW_CLASSIFY_DATA_DIR || '/Users/kang/Documents/info/data/flow_todo_classification';
const REMINDERS_MAP_PATH = process.env.FLOW_REMINDERS_MAP_PATH || path.join(DATA_DIR, 'reminders-map.json');
const args = new Set(process.argv.slice(2));
const isDryRun = args.has('--dry-run');

function normalizeTitle(value) {
    return String(value || '').replace(/\s+/g, ' ').trim() || '（空）';
}

function buildReminderPayload(todos) {
    return todos.map((todo, index) => {
        const title = normalizeTitle(todo.normalizedContent || todo.content);

        return {
            id: todo.id,
            title,
            body: '',
        };
    });
}

function readReminderMap() {
    if (!fs.existsSync(REMINDERS_MAP_PATH)) return { version: 1, reminders: {} };
    try {
        return JSON.parse(fs.readFileSync(REMINDERS_MAP_PATH, 'utf8'));
    } catch {
        return { version: 1, reminders: {} };
    }
}

function writeReminderMap({ listName, createdMappings }) {
    fs.mkdirSync(path.dirname(REMINDERS_MAP_PATH), { recursive: true });
    const reminders = {};
    (createdMappings || []).forEach((item) => {
        if (!item.appleId || !item.flowId) return;
        reminders[item.appleId] = {
            flowId: item.flowId,
            title: item.title,
            syncedAt: new Date().toISOString(),
        };
    });
    fs.writeFileSync(REMINDERS_MAP_PATH, JSON.stringify({
        version: 1,
        listName: listName || LIST_NAME,
        updatedAt: new Date().toISOString(),
        reminders,
    }, null, 2), 'utf8');
}

function extractFlowIdFromLegacyBody(body = '') {
    const match = String(body || '').match(/Flow ID:\s*([0-9a-f-]{8,})/i);
    return match ? match[1] : '';
}

function findCompletedFlowIds(existingReminders, reminderMap) {
    const completedIds = new Set();
    existingReminders.forEach((reminder) => {
        if (!reminder.completed) return;
        const mappedId = reminderMap.reminders?.[reminder.appleId]?.flowId;
        const legacyId = extractFlowIdFromLegacyBody(reminder.body);
        const flowId = mappedId || legacyId;
        if (flowId) completedIds.add(flowId);
    });
    return Array.from(completedIds);
}

function isReminderListAligned(existingReminders, reminderMap, payload) {
    if (existingReminders.length !== payload.length) return false;

    return payload.every((item, index) => {
        const reminder = existingReminders[index];
        if (!reminder || reminder.completed) return false;
        const mapped = reminderMap.reminders?.[reminder.appleId];
        return mapped?.flowId === item.id && reminder.title === item.title;
    });
}

async function main() {
    const reminderMap = readReminderMap();
    const existingReminders = await readRemindersList(LIST_NAME);
    const completedFlowIds = findCompletedFlowIds(existingReminders, reminderMap);

    if (isDryRun) {
        const todos = await loadFlowTodos({ mode: 'pending' });
        const payload = buildReminderPayload(todos);
        console.log(JSON.stringify({
            dryRun: true,
            listName: LIST_NAME,
            pending: payload.length,
            localCompletedToPush: completedFlowIds.length,
            localCompletedIds: completedFlowIds,
            preview: payload.slice(0, 5).map((item) => item.title),
        }, null, 2));
        return;
    }

    const completionResult = await markFlowTodosCompleted(completedFlowIds);
    const todos = await loadFlowTodos({ mode: 'pending' });
    const payload = buildReminderPayload(todos);

    if (completedFlowIds.length === 0 && isReminderListAligned(existingReminders, reminderMap, payload)) {
        console.log(JSON.stringify({
            success: true,
            pending: payload.length,
            localCompletedDetected: 0,
            flowCompletedUpdated: 0,
            listName: LIST_NAME,
            skippedRemindersRewrite: true,
            deleted: 0,
            created: 0,
            mapped: Object.keys(reminderMap.reminders || {}).length,
        }, null, 2));
        return;
    }

    const createdMappings = await writeRemindersList(LIST_NAME, payload);
    writeReminderMap({ listName: LIST_NAME, createdMappings });

    console.log(JSON.stringify({
        success: true,
        pending: payload.length,
        localCompletedDetected: completedFlowIds.length,
        flowCompletedUpdated: completionResult.updated,
        listName: LIST_NAME,
        deleted: existingReminders.length,
        created: payload.length,
        mapped: createdMappings.length,
    }, null, 2));
}

main().catch((error) => {
    console.error(error);
    process.exit(1);
});
