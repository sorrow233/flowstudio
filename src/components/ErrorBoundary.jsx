import React from 'react';
import { version } from '../../package.json';
import { isChunkLoadError, recoverFromChunkLoadError } from '../utils/chunkLoadRecovery';
import { detectLanguage } from '../features/i18n/LanguageContext';

const ERROR_COPY = {
    ja: {
        chunkTitle: 'アプリが更新されました。再読み込みしてください',
        defaultTitle: '表示中にエラーが発生しました',
        chunkDesc: 'デプロイ直後のキャッシュ不整合の可能性があります。下のボタンから再読み込みすると改善します。',
        reload: '再読み込み',
    },
    en: {
        chunkTitle: 'App updated — please reload',
        defaultTitle: 'Something went wrong',
        chunkDesc: 'A cached module may be outdated after deployment. Reload to continue.',
        reload: 'Reload',
    },
    ko: {
        chunkTitle: '앱이 업데이트되었습니다. 새로고침해 주세요',
        defaultTitle: '문제가 발생했습니다',
        chunkDesc: '배포 직후 캐시 불일치일 수 있습니다. 아래 버튼으로 새로고침해 주세요.',
        reload: '새로고침',
    },
    zh: {
        chunkTitle: '应用刚刚更新，页面资源需要刷新',
        defaultTitle: '页面遇到了一点问题',
        chunkDesc: '这是部署切换时常见的旧缓存问题。点下面的按钮重新加载一次，通常就会恢复。',
        reload: '重新加载应用',
    },
};

class ErrorBoundary extends React.Component {
    constructor(props) {
        super(props);
        this.state = { hasError: false, error: null, errorInfo: null };
    }

    static getDerivedStateFromError() {
        return { hasError: true };
    }

    componentDidCatch(error, errorInfo) {
        console.error('ErrorBoundary caught an error:', error, errorInfo);

        const recovered = recoverFromChunkLoadError(error, {
            buildId: version,
            contextName: 'error-boundary',
        });

        if (recovered) {
            return;
        }

        this.setState({ error, errorInfo });
    }

    render() {
        if (this.state.hasError) {
            const isRecoverableChunkError = isChunkLoadError(this.state.error);
            const copy = ERROR_COPY[detectLanguage()] || ERROR_COPY.zh;

            return (
                <div className="h-full flex flex-col items-center justify-center bg-red-50 px-6 py-10 text-center text-red-900">
                    <h2 className="mb-4 text-xl font-bold">
                        {isRecoverableChunkError ? copy.chunkTitle : copy.defaultTitle}
                    </h2>
                    <p className="mb-2 max-w-2xl text-sm font-medium">
                        {isRecoverableChunkError
                            ? copy.chunkDesc
                            : (this.state.error && this.state.error.toString())}
                    </p>
                    <details className="max-h-96 w-full max-w-2xl overflow-auto whitespace-pre-wrap rounded bg-white p-4 text-left font-mono text-sm shadow-lg">
                        {this.state.errorInfo && this.state.errorInfo.componentStack}
                    </details>
                    <button
                        onClick={() => window.location.reload()}
                        className="mt-6 rounded bg-red-600 px-4 py-2 text-white transition hover:bg-red-700"
                    >
                        {copy.reload}
                    </button>
                </div>
            );
        }

        return this.props.children;
    }
}

export default ErrorBoundary;
