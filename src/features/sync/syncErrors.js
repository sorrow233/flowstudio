export function syncFailure(stage, cause) {
    return Object.assign(new Error(stage, { cause }), { stage, status: cause?.status });
}

export function describeSyncFailure(error) {
    const stage = error.stage || '核对云端数据';
    const detail = error.cause || error;
    if (error.status === 409) return '云端版本已变化，正在重新合并';
    if (error.status === 401 || error.status === 403) return '登录凭证未通过云端验证，正在重试';
    if (error.status) return stage + '失败（HTTP ' + error.status + '），正在重试';
    if (detail.name === 'AbortError' || detail.code === 'deadline-exceeded') return stage + '超时，正在重试';
    if (detail.name === 'SyntaxError') return stage + '失败，返回格式异常，正在重试';
    if (detail.name === 'RangeError') return stage + '失败，数据超出处理范围，正在重试';
    if (detail.name === 'TypeError') return stage + '失败（TypeError），正在重试';
    return stage + '失败，正在重试';
}
