import { execFile } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { promisify } from 'node:util';

const execFileAsync = promisify(execFile);
const SCRIPT_TIMEOUT_MS = Number.parseInt(process.env.FLOW_REMINDERS_SCRIPT_TIMEOUT_MS || '120000', 10);
const WRITE_JXA_PATH = path.resolve('scripts/lib/writeReminders.jxa');

function escapeAppleScriptString(value) {
    return String(value || '')
        .replace(/\\/g, '\\\\')
        .replace(/"/g, '\\"')
        .replace(/\r?\n/g, ' ');
}

function decodeCell(value = '') {
    return String(value)
        .replace(/\\\\/g, '\\')
        .replace(/\\t/g, '\t')
        .replace(/\\n/g, '\n');
}

function parseReminderRows(text) {
    return String(text || '')
        .split(/\r?\n/)
        .filter(Boolean)
        .map((line) => {
            const [appleId = '', completed = 'false', title = '', body = ''] = line.split('\t');
            return {
                appleId: decodeCell(appleId),
                completed: completed === 'true',
                title: decodeCell(title),
                body: decodeCell(body),
            };
        });
}

function parseMappingRows(text) {
    return String(text || '')
        .split(/\r?\n/)
        .filter(Boolean)
        .map((line) => {
            const [appleId = '', flowId = '', title = ''] = line.split('\t');
            return {
                appleId: decodeCell(appleId),
                flowId: decodeCell(flowId),
                title: decodeCell(title),
            };
        });
}

async function runAppleScript(script) {
    const scriptPath = path.join(os.tmpdir(), `flow-reminders-${Date.now()}-${Math.random().toString(16).slice(2)}.applescript`);
    fs.writeFileSync(scriptPath, script, 'utf8');

    try {
        const { stdout } = await execFileAsync('/usr/bin/osascript', [scriptPath], {
            timeout: SCRIPT_TIMEOUT_MS,
            maxBuffer: 1024 * 1024 * 4,
        });
        return stdout.trim();
    } finally {
        fs.rmSync(scriptPath, { force: true });
    }
}

function buildReadScript(listName) {
    const safeListName = escapeAppleScriptString(listName);
    return `
on replaceText(sourceText, searchText, replacementText)
    set AppleScript's text item delimiters to searchText
    set textItems to text items of sourceText
    set AppleScript's text item delimiters to replacementText
    set joinedText to textItems as text
    set AppleScript's text item delimiters to ""
    return joinedText
end replaceText

on cleanCell(valueText)
    set outputText to valueText as text
    set outputText to my replaceText(outputText, "\\\\", "\\\\\\\\")
    set outputText to my replaceText(outputText, tab, "\\\\t")
    set outputText to my replaceText(outputText, linefeed, "\\\\n")
    set outputText to my replaceText(outputText, return, "\\\\n")
    return outputText
end cleanCell

tell application "Reminders"
    if not (exists list "${safeListName}") then
        make new list with properties {name:"${safeListName}"}
    end if
    set targetList to list "${safeListName}"
    set reminderIds to id of reminders of targetList
    set reminderCompletedList to completed of reminders of targetList
    set reminderNames to name of reminders of targetList
    set reminderBodies to body of reminders of targetList
end tell

set outputText to ""
repeat with reminderIndex from 1 to count of reminderIds
    set reminderId to item reminderIndex of reminderIds as text
    set reminderCompleted to item reminderIndex of reminderCompletedList as text
    set reminderName to my cleanCell(item reminderIndex of reminderNames as text)
    try
        set rawBody to item reminderIndex of reminderBodies
        if rawBody is missing value then
            set reminderBody to ""
        else
            set reminderBody to my cleanCell(rawBody as text)
        end if
    on error
        set reminderBody to ""
    end try
    set outputText to outputText & reminderId & tab & reminderCompleted & tab & reminderName & tab & reminderBody & linefeed
end repeat
return outputText
`;
}

export async function readRemindersList(listName) {
    const output = await runAppleScript(buildReadScript(listName));
    return parseReminderRows(output);
}

async function writeRemindersWithJxa(listName, items) {
    const payloadPath = path.join(os.tmpdir(), `flow-reminders-write-${Date.now()}-${Math.random().toString(16).slice(2)}.json`);
    fs.writeFileSync(payloadPath, JSON.stringify({ listName, items }, null, 2), 'utf8');

    try {
        await execFileAsync('/usr/bin/osascript', [
            '-l',
            'JavaScript',
            WRITE_JXA_PATH,
            payloadPath,
        ], {
            timeout: SCRIPT_TIMEOUT_MS,
            maxBuffer: 1024 * 1024 * 4,
        });
    } finally {
        fs.rmSync(payloadPath, { force: true });
    }
}

function buildMappingsFromCurrentReminders(items, reminders) {
    const remindersByTitle = new Map();
    reminders.forEach((reminder) => {
        if (!remindersByTitle.has(reminder.title)) remindersByTitle.set(reminder.title, []);
        remindersByTitle.get(reminder.title).push(reminder);
    });

    return items.map((item, index) => {
        const queue = remindersByTitle.get(item.title) || [];
        const matchedReminder = queue.shift() || reminders[index] || {};
        return {
            flowId: item.id,
            appleId: matchedReminder.appleId || '',
            title: item.title,
        };
    });
}

export async function writeRemindersList(listName, items) {
    await writeRemindersWithJxa(listName, items);
    const currentReminders = await readRemindersList(listName);
    return buildMappingsFromCurrentReminders(items, currentReminders);
}
