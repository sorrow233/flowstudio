import { toast } from 'sonner';
import { useAppShortcut } from '../features/shortcuts';
import { useTranslation } from '../features/i18n';

/**
 * Hook to handle global keyboard shortcuts for Undo/Redo.
 * 使用新的快捷键系统，获得 IME 防御和统一管理
 * 
 * @param {Function} undo - The undo function from useSyncedProjects
 * @param {Function} redo - The redo function from useSyncedProjects
 */
export const useUndoShortcuts = (undo, redo) => {
    const { t } = useTranslation();
    // Undo: Cmd+Z / Ctrl+Z
    useAppShortcut('UNDO', () => {
        if (undo) {
            undo();
            toast.info(t('inspiration.undone', 'Undone'), { duration: 1000, position: 'bottom-center' });
        }
    });

    // Redo: Cmd+Shift+Z / Ctrl+Y
    useAppShortcut('REDO', () => {
        if (redo) {
            redo();
            toast.success(t('inspiration.redone', 'Redone'), { duration: 1000, position: 'bottom-center' });
        }
    });
};

