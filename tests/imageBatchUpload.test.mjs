import test from 'node:test';
import assert from 'node:assert/strict';
import { runImageUploadBatch } from '../src/features/lifecycle/services/imageBatchUploadUtils.js';
import {
    getImageFileFromTransfer,
    getImageFilesFromTransfer,
    transferMayContainImageFile,
} from '../src/features/lifecycle/components/inspiration/imageTransferUtils.js';

const createFile = (name, type = 'image/png') => ({ name, type, size: 10 });

test('剪贴板一次提取全部图片，并继续兼容旧的单图读取方法', () => {
    const firstImage = createFile('first.png');
    const secondImage = createFile('second.jpg', 'image/jpeg');
    const transfer = {
        items: [
            { kind: 'string', type: 'text/plain', getAsFile: () => null },
            { kind: 'file', type: firstImage.type, getAsFile: () => firstImage },
            { kind: 'file', type: secondImage.type, getAsFile: () => secondImage },
        ],
        files: [firstImage, secondImage],
        types: ['Files'],
    };

    assert.equal(transferMayContainImageFile(transfer), true);
    assert.deepEqual(getImageFilesFromTransfer(transfer), [firstImage, secondImage]);
    assert.equal(getImageFileFromTransfer(transfer), firstImage);
});

test('图片提取在 clipboard items 不可用时回退到 files 并过滤非图片', () => {
    const image = createFile('photo.webp', 'image/webp');
    const transfer = {
        items: [],
        files: [createFile('notes.txt', 'text/plain'), image],
    };

    assert.deepEqual(getImageFilesFromTransfer(transfer), [image]);
});

test('批量上传限制并发、保持图片原始顺序并隔离单张失败', async () => {
    const files = ['one', 'two', 'three', 'four'].map((name) => createFile(`${name}.png`));
    const delays = new Map([
        ['one.png', 18],
        ['two.png', 4],
        ['three.png', 2],
        ['four.png', 1],
    ]);
    let activeCount = 0;
    let maxActiveCount = 0;
    const progressEvents = [];

    const result = await runImageUploadBatch(files, async (file) => {
        activeCount += 1;
        maxActiveCount = Math.max(maxActiveCount, activeCount);
        await new Promise((resolve) => setTimeout(resolve, delays.get(file.name)));
        activeCount -= 1;
        if (file.name === 'two.png') throw new Error('第二张上传失败');
        return `https://images.example/${file.name}`;
    }, {
        concurrency: 2,
        onProgress: (progress) => progressEvents.push(progress),
    });

    assert.equal(maxActiveCount, 2);
    assert.equal(result.total, 4);
    assert.equal(result.completed, 4);
    assert.equal(result.failures.length, 1);
    assert.deepEqual(result.urls, [
        'https://images.example/one.png',
        'https://images.example/three.png',
        'https://images.example/four.png',
    ]);
    assert.deepEqual(progressEvents.at(-1), { completed: 4, failed: 1, total: 4 });
});
