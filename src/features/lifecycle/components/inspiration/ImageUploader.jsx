import React, {
    forwardRef,
    memo,
    useCallback,
    useEffect,
    useImperativeHandle,
    useRef,
    useState,
} from 'react';
import { AlertCircle, Check, Image, Loader2, X } from 'lucide-react';
import { AnimatePresence, motion } from 'framer-motion';
import { useAuth } from '../../../auth/AuthContext';
import { useSettings } from '../../../../hooks/SettingsContext';
import { prepareImageFileForUpload } from '../../services/imageUploadUtils';
import { runImageUploadBatch } from '../../services/imageBatchUploadUtils';
import { getImageFilesFromTransfer, transferMayContainImageFile } from './imageTransferUtils';

const EMPTY_PROGRESS = Object.freeze({ completed: 0, failed: 0, total: 0 });

const ImageUploaderInner = forwardRef(({
    onUploadComplete,
    onUploadBatchComplete,
    onUploadStateChange,
    disabled = false,
}, ref) => {
    const { user } = useAuth();
    const { compressImagesToWebp } = useSettings();
    const [isUploading, setIsUploading] = useState(false);
    const [progress, setProgress] = useState(EMPTY_PROGRESS);
    const [error, setError] = useState(null);
    const [successCount, setSuccessCount] = useState(0);
    const [isDragOver, setIsDragOver] = useState(false);
    const fileInputRef = useRef(null);
    const isUploadingRef = useRef(false);
    const errorTimerRef = useRef(null);
    const successTimerRef = useRef(null);

    useEffect(() => () => {
        if (errorTimerRef.current) clearTimeout(errorTimerRef.current);
        if (successTimerRef.current) clearTimeout(successTimerRef.current);
    }, []);

    const showError = useCallback((message) => {
        if (errorTimerRef.current) clearTimeout(errorTimerRef.current);
        setError(message);
        errorTimerRef.current = setTimeout(() => setError(null), 4000);
    }, []);

    const showSuccess = useCallback((count) => {
        if (successTimerRef.current) clearTimeout(successTimerRef.current);
        setSuccessCount(count);
        successTimerRef.current = setTimeout(() => setSuccessCount(0), 1800);
    }, []);

    const uploadSingleFile = useCallback(async (file) => {
        const uploadFile = await prepareImageFileForUpload(file, {
            compressToWebp: compressImagesToWebp,
            fallbackName: 'pasted-image',
        });
        const formData = new FormData();
        formData.append('file', uploadFile);

        const response = await fetch('/api/upload', {
            method: 'POST',
            headers: { Authorization: `Bearer ${user.uid}` },
            body: formData,
        });
        const result = await response.json().catch(() => ({}));

        if (!response.ok || !result.url) {
            let errorMessage = result.error || '上传失败';
            if (errorMessage.includes('whitelist')) errorMessage = '没有上传权限';
            if (errorMessage.includes('R2')) errorMessage = '存储服务异常，请稍后重试';
            if (errorMessage.includes('configuration')) errorMessage = '服务配置错误';
            throw new Error(errorMessage);
        }

        return result.url;
    }, [compressImagesToWebp, user]);

    const uploadFiles = useCallback(async (files) => {
        const imageFiles = Array.from(files || []).filter((file) => file?.type?.startsWith('image/'));
        if (imageFiles.length === 0) {
            showError('请选择图片文件');
            return { ...EMPTY_PROGRESS, urls: [], failures: [] };
        }
        if (!user?.uid) {
            showError('请先登录');
            return { ...EMPTY_PROGRESS, total: imageFiles.length, urls: [], failures: [] };
        }
        if (isUploadingRef.current) {
            showError('上一批图片仍在上传，请稍候');
            return { ...EMPTY_PROGRESS, total: imageFiles.length, urls: [], failures: [] };
        }

        isUploadingRef.current = true;
        setIsUploading(true);
        onUploadStateChange?.(true);
        setProgress({ completed: 0, failed: 0, total: imageFiles.length });
        setError(null);
        setSuccessCount(0);

        try {
            const result = await runImageUploadBatch(imageFiles, uploadSingleFile, {
                concurrency: 3,
                onProgress: setProgress,
            });

            if (result.urls.length > 0) {
                if (onUploadBatchComplete) {
                    onUploadBatchComplete(result.urls);
                } else {
                    result.urls.forEach((url) => onUploadComplete?.(url));
                }
                showSuccess(result.urls.length);
            }

            if (result.failures.length > 0) {
                result.failures.forEach(({ error: uploadError }) => {
                    console.error('Upload error:', uploadError);
                });
                const firstMessage = result.failures[0]?.error?.message || '上传失败';
                showError(result.urls.length > 0
                    ? `${result.failures.length} 张失败，已上传 ${result.urls.length} 张`
                    : firstMessage);
            }

            return result;
        } finally {
            isUploadingRef.current = false;
            setIsUploading(false);
            onUploadStateChange?.(false);
        }
    }, [onUploadBatchComplete, onUploadComplete, onUploadStateChange, showError, showSuccess, uploadSingleFile, user]);

    const uploadImage = useCallback(async (file) => {
        const result = await uploadFiles([file]);
        return result.urls.length === 1;
    }, [uploadFiles]);

    const uploadFromClipboard = useCallback(async (clipboardData) => (
        uploadFiles(getImageFilesFromTransfer(clipboardData))
    ), [uploadFiles]);

    const uploadFromDataTransfer = useCallback(async (dataTransfer) => {
        const files = getImageFilesFromTransfer(dataTransfer);
        if (files.length === 0) {
            showError('请拖入图片文件');
            return { ...EMPTY_PROGRESS, urls: [], failures: [] };
        }
        return uploadFiles(files);
    }, [showError, uploadFiles]);

    useImperativeHandle(ref, () => ({
        uploadImage,
        uploadFiles,
        uploadFromClipboard,
        uploadFromDataTransfer,
        isUploading,
    }), [isUploading, uploadFiles, uploadFromClipboard, uploadFromDataTransfer, uploadImage]);

    const handleFileSelect = useCallback((event) => {
        void uploadFiles(event.target.files);
        event.target.value = '';
    }, [uploadFiles]);

    const handleDragOver = useCallback((event) => {
        if (!transferMayContainImageFile(event.dataTransfer)) return;
        event.preventDefault();
        event.stopPropagation();
        event.dataTransfer.dropEffect = 'copy';
        setIsDragOver(true);
    }, []);

    const handleDragLeave = useCallback((event) => {
        if (!transferMayContainImageFile(event.dataTransfer)) return;
        event.preventDefault();
        event.stopPropagation();
        setIsDragOver(false);
    }, []);

    const handleDrop = useCallback((event) => {
        event.preventDefault();
        event.stopPropagation();
        setIsDragOver(false);
        void uploadFromDataTransfer(event.dataTransfer);
    }, [uploadFromDataTransfer]);

    const handleClick = useCallback(() => {
        if (!disabled && !isUploading) fileInputRef.current?.click();
    }, [disabled, isUploading]);

    const buttonStyle = successCount > 0
        ? 'bg-green-100 dark:bg-green-900/40 ring-2 ring-green-400'
        : isDragOver
            ? 'bg-pink-100 dark:bg-pink-900/40 ring-2 ring-pink-400 scale-105'
            : isUploading
                ? 'bg-pink-50 dark:bg-pink-900/30'
                : 'bg-gray-50/50 dark:bg-gray-800/50 hover:bg-pink-50 dark:hover:bg-pink-900/20';

    return (
        <div className="relative">
            <input
                ref={fileInputRef}
                type="file"
                multiple
                accept="image/jpeg,image/png,image/gif,image/webp"
                onChange={handleFileSelect}
                className="hidden"
            />

            <motion.button
                type="button"
                onClick={handleClick}
                onDragOver={handleDragOver}
                onDragLeave={handleDragLeave}
                onDrop={handleDrop}
                disabled={disabled || isUploading}
                whileHover={{ scale: disabled || isUploading ? 1 : 1.03 }}
                whileTap={{ scale: disabled || isUploading ? 1 : 0.97 }}
                className={`group relative rounded-xl border border-gray-100/50 p-2 shadow-sm transition-all duration-300 hover:border-pink-200 hover:shadow-md dark:border-gray-700/50 dark:hover:border-pink-800 ${buttonStyle} ${disabled || isUploading ? 'cursor-not-allowed opacity-50' : 'cursor-pointer'}`}
                title={isUploading ? `正在上传 ${progress.completed}/${progress.total} 张` : '上传图片（支持多选、拖拽和粘贴）'}
            >
                {isUploading ? (
                    <Loader2 size={14} className="animate-spin text-pink-500" />
                ) : successCount > 0 ? (
                    <Check size={14} className="text-green-500" />
                ) : (
                    <Image size={14} className={`transition-colors ${isDragOver ? 'text-pink-500' : 'text-gray-400 group-hover:text-pink-500'}`} />
                )}

                <AnimatePresence>
                    {(isUploading && progress.total > 1) || successCount > 1 ? (
                        <motion.span
                            initial={{ opacity: 0, scale: 0.7 }}
                            animate={{ opacity: 1, scale: 1 }}
                            exit={{ opacity: 0, scale: 0.7 }}
                            className="absolute -right-2 -top-2 flex min-w-5 items-center justify-center rounded-full bg-pink-400 px-1 text-[9px] font-semibold leading-5 text-white shadow-sm"
                        >
                            {isUploading ? `${progress.completed}/${progress.total}` : successCount}
                        </motion.span>
                    ) : null}
                </AnimatePresence>
            </motion.button>

            <AnimatePresence>
                {error && (
                    <motion.div
                        initial={{ opacity: 0, y: 10, scale: 0.9 }}
                        animate={{ opacity: 1, y: 0, scale: 1 }}
                        exit={{ opacity: 0, y: 10, scale: 0.9 }}
                        className="absolute left-1/2 top-full z-50 mt-2 flex -translate-x-1/2 items-center gap-2 whitespace-nowrap rounded-lg border border-red-100 bg-red-50 px-3 py-2 text-xs text-red-600 shadow-lg dark:border-red-800 dark:bg-red-900/30 dark:text-red-400"
                    >
                        <AlertCircle size={12} />
                        <span>{error}</span>
                        <button
                            type="button"
                            onClick={(event) => {
                                event.stopPropagation();
                                setError(null);
                                if (errorTimerRef.current) clearTimeout(errorTimerRef.current);
                            }}
                            className="ml-1 rounded p-0.5 hover:bg-red-100 dark:hover:bg-red-800/50"
                            title="关闭提示"
                        >
                            <X size={10} />
                        </button>
                    </motion.div>
                )}
            </AnimatePresence>
        </div>
    );
});

ImageUploaderInner.displayName = 'ImageUploader';

const ImageUploader = memo(ImageUploaderInner);
ImageUploader.displayName = 'ImageUploader';

export default ImageUploader;
