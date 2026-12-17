// Yjs retains out-of-order updates until the referenced client clocks arrive.
// A readable snapshot can contain old, unresolved operations.
export function pendingParts(doc) {
    return [doc.store.pendingDs, doc.store.pendingStructs?.update];
}

export function hasGaps(doc) {
    return Boolean(doc && pendingParts(doc).some(Boolean));
}

// A new write may resolve or preserve an existing gap, never introduce a new one.
export function compatiblePending(before, doc) {
    return pendingParts(doc).every((part, i) => !part ||
        (before[i]?.length === part.length && part.every((byte, n) => byte === before[i][n])));
}
