import React, { useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import { X, Zap, RefreshCw } from 'lucide-react';
import { toast } from 'sonner';
import { useAuth } from './AuthContext';
import { useSettings } from '../../hooks/SettingsContext';
import { downloadAsJson, exportAllData } from '../settings/dataUtils';
import { useSync } from '../sync/SyncContext';
import PasswordAuthForm from './PasswordAuthForm';
import MagicLinkAuthForm from './MagicLinkAuthForm';
import { validateEmailDomain } from './authEmailDomains';
import { normalizeAuthError } from './authMessages';

const ACCOUNT_LOCAL_STORAGE_KEYS = [
    'flow_settings_advanced',
    'flow_settings_image_webp_compression',
    'flowstudio_migration_v3_completed',
    'flowstudio_commands',
    'flowstudio_categories_custom',
];

const AuthModal = ({ isOpen, onClose }) => {
    const { login, register, loginWithGoogle, logout, user, sendEmailLoginLink } = useAuth();
    const { showAdvancedFeatures, toggleAdvancedFeatures } = useSettings();
    const { status, lastSyncedAt, lastError, forceSync, flushBeforeLogout, cloudVersion, cloudCount, doc, legacyBackup } = useSync();
    const [syncingNow, setSyncingNow] = useState(false);
    const [loggingOut, setLoggingOut] = useState(false);
    const [confirmForceLogout, setConfirmForceLogout] = useState(false);

    useEffect(() => {
        if (!isOpen) {
            setConfirmForceLogout(false);
        }
    }, [isOpen]);
    const [isLogin, setIsLogin] = useState(true);
    const [authMethod, setAuthMethod] = useState('magic-link');
    const [email, setEmail] = useState('');
    const [password, setPassword] = useState('');
    const [error, setError] = useState('');
    const [notice, setNotice] = useState('');
    const [loading, setLoading] = useState(false);

    const handlePasswordSubmit = async (event) => {
        event.preventDefault();
        setError('');
        setNotice('');
        setLoading(true);

        try {
            if (isLogin) {
                await login(email, password);
            } else {
                if (!validateEmailDomain(email)) {
                    throw new Error('注册暂时只支持主流邮箱服务商，请使用常见邮箱地址。');
                }
                await register(email, password);
            }
            onClose();
        } catch (currentError) {
            setError(normalizeAuthError(currentError));
        } finally {
            setLoading(false);
        }
    };

    const handleMagicLinkSubmit = async (event) => {
        event.preventDefault();
        setError('');
        setNotice('');
        setLoading(true);

        try {
            const sentTo = await sendEmailLoginLink(email);
            setNotice(`已发送到 ${sentTo}，去邮箱打开登录链接即可。`);
        } catch (currentError) {
            setError(normalizeAuthError(currentError));
        } finally {
            setLoading(false);
        }
    };

    const handleGoogleLogin = async () => {
        setError('');
        setNotice('');

        try {
            await loginWithGoogle();
            onClose();
        } catch (currentError) {
            setError(normalizeAuthError(currentError));
        }
    };

    const modalTitle = authMethod === 'magic-link'
        ? '邮箱免密登录'
        : (isLogin ? '登录云端同步' : '创建同步账户');

    const modalDescription = authMethod === 'magic-link'
        ? '打开邮箱点一下链接，就能直接登录 Ember'
        : (isLogin ? '在多设备之间同步项目与数据' : '为 Ember 开启独立同步空间');

    if (!isOpen) return null;

    if (user) {
        const statusLabel = status === 'synced'
            ? '云端同步正常'
            : status === 'syncing'
                ? (cloudVersion == null ? '正在读取云端数据…' : '正在同步到云端…')
                : status === 'error'
                    ? '云端同步受阻'
                    : status === 'offline'
                        ? '暂未连上云端（改动已存本机）'
                        : status === 'partial' ? '部分历史变更待补齐' : '正在连接云端…';
        const formattedTime = lastSyncedAt
            ? new Date(lastSyncedAt).toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit', second: '2-digit' })
            : '';

        const handleForceSync = async () => {
            if (syncingNow) return;
            setSyncingNow(true);
            try {
                const res = await forceSync();
                if (res?.ok) {
                    toast.success('已完成双向同步');
                } else {
                    toast.error(res?.error || '同步失败，请稍后重试');
                }
            } finally {
                setSyncingNow(false);
            }
        };

        const handleSafeLogout = async () => {
            if (loggingOut) return;
            setLoggingOut(true);
            try {
                if (!confirmForceLogout) {
                    const flushResult = await flushBeforeLogout(4000);
                    if (!flushResult?.flushed) {
                        setConfirmForceLogout(true);
                        toast.error('还有未上传到云端的改动，已暂停退出。连网同步后会自动上传，或再次点击仅退出账号。');
                        return;
                    }
                }
                await logout();
                try {
                    ACCOUNT_LOCAL_STORAGE_KEYS.forEach((key) => window.localStorage.removeItem(key));
                } catch {
                    // Ignore storage restrictions
                }
                setConfirmForceLogout(false);
                onClose();
            } finally {
                setLoggingOut(false);
            }
        };

        return (
            <div className="fixed inset-0 z-[100] flex items-center justify-center p-4">
                <motion.div
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    exit={{ opacity: 0 }}
                    className="absolute inset-0 bg-black/60 backdrop-blur-sm"
                    onClick={onClose}
                />
                <motion.div
                    initial={{ scale: 0.9, opacity: 0 }}
                    animate={{ scale: 1, opacity: 1 }}
                    exit={{ scale: 0.9, opacity: 0 }}
                    className="relative bg-white dark:bg-gray-900 rounded-3xl max-h-[90dvh] overflow-y-auto shadow-2xl w-full max-w-sm text-center p-8"
                >
                    <button onClick={onClose} className="absolute top-4 right-4 p-2 hover:bg-gray-100 dark:hover:bg-gray-800 rounded-full transition-colors">
                        <X size={20} className="text-gray-400" />
                    </button>

                    <div className="w-20 h-20 bg-emerald-100 dark:bg-emerald-900/30 text-emerald-600 dark:text-emerald-300 rounded-full flex items-center justify-center mx-auto mb-5">
                        <span className="text-2xl font-bold">{user.email?.[0]?.toUpperCase()}</span>
                    </div>

                    <h2 className="text-xl font-medium text-gray-900 dark:text-white mb-1">{statusLabel}</h2>
                    <p className="text-sm text-gray-500 dark:text-gray-400 mb-1">{user.email}</p>
                    <p className="text-xs text-gray-400 dark:text-gray-500 mb-5">
                        {formattedTime ? `最近同步：${formattedTime}` : '等待首次云端同步'}
                    </p>

                    {cloudVersion != null && (
                        <p className="text-xs text-gray-500 dark:text-gray-400 mb-4">
                            云端版本 {cloudVersion} · 云端 {cloudCount} 条 · 本机 {doc.getArray('all_projects').length} 条（含归档）
                        </p>
                    )}

                    {legacyBackup && (
                        <button type="button" className="mb-4 text-sm text-amber-600 underline"
                            onClick={() => downloadAsJson(exportAllData(legacyBackup), 'ember-local-recovery.json')}>
                            导出升级前的本机数据
                        </button>
                    )}
                    {lastError && status !== 'synced' && (
                        <div className="mb-4 px-3 py-2 rounded-xl bg-amber-50 dark:bg-amber-900/20 text-amber-700 dark:text-amber-300 text-xs text-left break-words">
                            {lastError}
                        </div>
                    )}

                    <div className="w-full mb-4 text-left space-y-2.5">
                        <button
                            type="button"
                            onClick={handleForceSync}
                            disabled={syncingNow}
                            className="w-full p-3 bg-emerald-50/70 dark:bg-emerald-900/20 hover:bg-emerald-100/70 dark:hover:bg-emerald-900/30 rounded-xl transition-all flex items-center justify-center gap-2 text-sm font-medium text-emerald-700 dark:text-emerald-300 border border-emerald-200/70 dark:border-emerald-800/40 disabled:opacity-60"
                        >
                            <RefreshCw size={15} className={syncingNow ? 'animate-spin' : ''} />
                            <span>{syncingNow ? '正在同步…' : '立即同步'}</span>
                        </button>

                        <div
                            onClick={toggleAdvancedFeatures}
                            className="w-full p-3 bg-gray-50 dark:bg-gray-800/50 hover:bg-gray-100 dark:hover:bg-gray-800 rounded-xl transition-all flex items-center gap-3 cursor-pointer group select-none border border-gray-100 dark:border-gray-800"
                        >
                            <div className={`w-8 h-8 rounded-lg flex items-center justify-center transition-colors ${showAdvancedFeatures ? 'bg-red-100 dark:bg-red-900/30' : 'bg-gray-200 dark:bg-gray-700'}`}>
                                <Zap size={16} className={showAdvancedFeatures ? 'text-red-600 dark:text-red-400' : 'text-gray-500 dark:text-gray-400'} />
                            </div>
                            <div className="flex-1 min-w-0">
                                <div className="font-medium text-sm text-gray-900 dark:text-white">显示进阶模块</div>
                                <div className="text-xs text-gray-400 truncate">开启后导航栏显示进阶入口</div>
                            </div>
                            <div className={`w-8 h-4 rounded-full p-0.5 transition-colors relative ${showAdvancedFeatures ? 'bg-red-500' : 'bg-gray-300 dark:bg-gray-600'}`}>
                                <div className={`w-3 h-3 rounded-full bg-white shadow-sm transition-transform ${showAdvancedFeatures ? 'translate-x-4' : 'translate-x-0'}`} />
                            </div>
                        </div>
                    </div>

                    <button
                        type="button"
                        onClick={handleSafeLogout}
                        disabled={loggingOut}
                        className="w-full py-3 bg-red-50 dark:bg-red-900/20 text-red-500 dark:text-red-400 hover:bg-red-100 dark:hover:bg-red-900/30 rounded-xl font-medium transition-colors disabled:opacity-60"
                    >
                        {loggingOut ? '正在安全退出…' : (confirmForceLogout ? '确认退出（未传改动留在本机）' : '退出登录')}
                    </button>

                    <button
                        type="button"
                        onClick={onClose}
                        className="w-full py-3 mt-3 text-gray-400 hover:text-gray-600 dark:hover:text-gray-200 font-medium transition-colors"
                    >
                        关闭
                    </button>
                </motion.div>
            </div>
        );
    }

    return (
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-4">
            <motion.div
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                className="absolute inset-0 bg-black/60 backdrop-blur-sm"
                onClick={onClose}
            />

            <motion.div
                initial={{ scale: 0.9, opacity: 0 }}
                animate={{ scale: 1, opacity: 1 }}
                exit={{ scale: 0.9, opacity: 0 }}
                className="relative bg-white rounded-3xl overflow-hidden shadow-2xl w-full max-w-md"
            >
                <div className="p-8">
                    <div className="flex justify-between items-center mb-8">
                        <div>
                            <h2 className="text-2xl font-light text-gray-900 leading-tight">
                                {modalTitle}
                            </h2>
                            <p className="text-gray-400 text-sm mt-1">
                                {modalDescription}
                            </p>
                        </div>
                        <button onClick={onClose} className="p-2 hover:bg-gray-100 rounded-full transition-colors">
                            <X size={20} className="text-gray-400" />
                        </button>
                    </div>

                    {error && (
                        <div className="mb-6 p-4 bg-red-50 text-red-500 text-sm rounded-xl border border-red-100 flex items-start gap-2">
                            <span>⚠️</span> {error}
                        </div>
                    )}

                    <div className="mb-6 inline-flex rounded-2xl bg-gray-100 p-1">
                        <button
                            type="button"
                            onClick={() => {
                                setAuthMethod('magic-link');
                                setIsLogin(true);
                                setError('');
                                setNotice('');
                            }}
                            className={`rounded-2xl px-4 py-2 text-sm transition-all ${
                                authMethod === 'magic-link'
                                    ? 'bg-white text-gray-900 shadow-sm'
                                    : 'text-gray-500 hover:text-gray-700'
                            }`}
                        >
                            邮箱免密
                        </button>
                        <button
                            type="button"
                            onClick={() => {
                                setAuthMethod('password');
                                setError('');
                                setNotice('');
                            }}
                            className={`rounded-2xl px-4 py-2 text-sm transition-all ${
                                authMethod === 'password'
                                    ? 'bg-white text-gray-900 shadow-sm'
                                    : 'text-gray-500 hover:text-gray-700'
                            }`}
                        >
                            密码登录
                        </button>
                    </div>

                    {authMethod === 'magic-link' ? (
                        <MagicLinkAuthForm
                            email={email}
                            onEmailChange={setEmail}
                            onSubmit={handleMagicLinkSubmit}
                            loading={loading}
                            notice={notice}
                        />
                    ) : (
                        <PasswordAuthForm
                            isLogin={isLogin}
                            email={email}
                            password={password}
                            onEmailChange={setEmail}
                            onPasswordChange={setPassword}
                            onSubmit={handlePasswordSubmit}
                            loading={loading}
                            onToggleMode={() => {
                                setIsLogin((current) => !current);
                                setError('');
                                setNotice('');
                            }}
                        />
                    )}

                    <div className="my-6 flex items-center gap-4">
                        <div className="h-px bg-gray-100 flex-1" />
                        <span className="text-xs text-gray-400 font-mono">或</span>
                        <div className="h-px bg-gray-100 flex-1" />
                    </div>

                    <button
                        type="button"
                        onClick={handleGoogleLogin}
                        className="w-full py-3 bg-white border border-gray-200 text-gray-600 rounded-xl hover:bg-gray-50 transition-all flex items-center justify-center gap-2"
                    >
                        <svg className="w-5 h-5" viewBox="0 0 24 24">
                            <path d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" fill="#4285F4" />
                            <path d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" fill="#34A853" />
                            <path d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.66.81-.18z" fill="#FBBC05" />
                            <path d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" fill="#EA4335" />
                        </svg>
                        使用 Google 登录
                    </button>
                </div>
            </motion.div>
        </div>
    );
};

export default AuthModal;
