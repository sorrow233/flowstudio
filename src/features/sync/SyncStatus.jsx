import React from 'react';
import { RefreshCw, WifiOff, Cloud } from 'lucide-react';
import { motion } from 'framer-motion';
import { useTranslation } from '../i18n';

const SyncStatus = ({ status, pendingCount = 0, themeColor }) => {
    const { t } = useTranslation();

    const getConfig = () => {
        switch (status) {
            case 'synced': {
                const dotColor = themeColor ? themeColor.dot : 'bg-emerald-500';
                const shadowColor = themeColor ? themeColor.shadow : 'shadow-[0_0_8px_rgba(16,185,129,0.4)]';
                const textColor = themeColor ? themeColor.text : 'text-emerald-600';
                const bgColor = themeColor ? themeColor.bg : 'bg-emerald-50/50';

                return {
                    icon: <div className={`w-2 h-2 rounded-full ${dotColor} ${shadowColor}`} />,
                    text: t('sync.synced', 'Synced'),
                    color: `${textColor} ${bgColor}`,
                };
            }
            case 'syncing':
                return {
                    icon: <RefreshCw size={14} className="animate-spin text-amber-500" />,
                    text: pendingCount > 0
                        ? t('sync.savingCount', `Saving (${pendingCount})...`).replace('{count}', String(pendingCount))
                        : t('sync.saving', 'Saving...'),
                    color: 'text-amber-600 bg-amber-50/50',
                };
            case 'offline':
                return {
                    icon: <WifiOff size={14} className="text-gray-400" />,
                    text: t('sync.offline', 'Offline'),
                    color: 'text-gray-500 bg-gray-100/50',
                };
            default:
                return {
                    icon: <Cloud size={14} className="text-gray-400" />,
                    text: t('sync.connecting', 'Connecting...'),
                    color: 'text-gray-500 bg-gray-100/50',
                };
        }
    };

    const config = getConfig();

    return (
        <div className="group relative flex items-center justify-center">
            <motion.div
                className={`
                    flex items-center gap-2 px-3 py-1.5 rounded-full 
                    transition-colors duration-300 backdrop-blur-sm
                    border border-transparent hover:border-black/5
                    min-w-[100px]
                    ${config.color}
                `}
            >
                {config.icon}
                <span className="text-xs font-medium tracking-wide">
                    {config.text}
                </span>
            </motion.div>
        </div>
    );
};

export default SyncStatus;
