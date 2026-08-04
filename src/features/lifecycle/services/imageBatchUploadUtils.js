export const DEFAULT_IMAGE_UPLOAD_CONCURRENCY = 3;

const normalizeConcurrency = (value, itemCount) => {
    const parsed = Number(value);
    if (!Number.isFinite(parsed) || parsed < 1) {
        return Math.min(DEFAULT_IMAGE_UPLOAD_CONCURRENCY, itemCount);
    }
    return Math.min(Math.max(1, Math.floor(parsed)), itemCount);
};

export const runImageUploadBatch = async (
    files,
    uploadFile,
    { concurrency = DEFAULT_IMAGE_UPLOAD_CONCURRENCY, onProgress } = {}
) => {
    const sourceFiles = Array.from(files || []);
    if (sourceFiles.length === 0) {
        return { total: 0, completed: 0, urls: [], failures: [], results: [] };
    }

    const results = new Array(sourceFiles.length);
    let nextIndex = 0;
    let completed = 0;
    let failed = 0;

    const worker = async () => {
        while (nextIndex < sourceFiles.length) {
            const index = nextIndex;
            nextIndex += 1;

            try {
                const url = await uploadFile(sourceFiles[index], index);
                results[index] = { status: 'fulfilled', url, file: sourceFiles[index] };
            } catch (error) {
                failed += 1;
                results[index] = { status: 'rejected', error, file: sourceFiles[index] };
            } finally {
                completed += 1;
                onProgress?.({ completed, failed, total: sourceFiles.length });
            }
        }
    };

    const workerCount = normalizeConcurrency(concurrency, sourceFiles.length);
    await Promise.all(Array.from({ length: workerCount }, () => worker()));

    return {
        total: sourceFiles.length,
        completed,
        urls: results
            .filter((result) => result?.status === 'fulfilled' && result.url)
            .map((result) => result.url),
        failures: results.filter((result) => result?.status === 'rejected'),
        results,
    };
};
