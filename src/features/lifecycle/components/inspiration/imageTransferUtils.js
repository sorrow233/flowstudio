export const transferHasFileIntent = (transfer) => {
    if (!transfer) return false;

    const types = Array.from(transfer.types || []);
    if (types.includes('Files')) return true;

    return Array.from(transfer.items || []).some((item) => item.kind === 'file');
};

export const transferMayContainImageFile = (transfer) => {
    if (!transfer) return false;

    const items = Array.from(transfer.items || []);
    if (items.some((item) => item.kind === 'file' && item.type.startsWith('image/'))) {
        return true;
    }

    const files = Array.from(transfer.files || []);
    if (files.some((file) => file.type.startsWith('image/'))) return true;

    return transferHasFileIntent(transfer);
};

export const getImageFilesFromTransfer = (transfer) => {
    if (!transfer) return [];

    const items = Array.from(transfer.items || []);
    const itemFiles = [];
    for (const item of items) {
        if (item.kind === 'file' && item.type.startsWith('image/')) {
            const file = item.getAsFile();
            if (file) itemFiles.push(file);
        }
    }
    if (itemFiles.length > 0) return itemFiles;

    const files = Array.from(transfer.files || []);
    return files.filter((file) => file.type.startsWith('image/'));
};

export const getImageFileFromTransfer = (transfer) => (
    getImageFilesFromTransfer(transfer)[0] || null
);
