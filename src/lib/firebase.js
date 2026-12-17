import { initializeApp } from "firebase/app";
import { initializeAuth, indexedDBLocalPersistence, browserLocalPersistence, browserSessionPersistence } from "firebase/auth";
import { getFirestore, initializeFirestore } from "firebase/firestore";

const firebaseConfig = {
    apiKey: "AIzaSyA20FrNmdIPE2Sb9r97s7cj2w6MLYgcB_M",
    authDomain: "flow-7ffad.firebaseapp.com",
    projectId: "flow-7ffad",
    storageBucket: "flow-7ffad.firebasestorage.app",
    messagingSenderId: "790402502704",
    appId: "1:790402502704:web:0be1cf358b26796ac75df5",
    measurementId: "G-PPC7ZZ6WMV"
};

// Initialize Firebase
const app = initializeApp(firebaseConfig);

// Initialize Services (auto-detect long-polling prevents silent WebChannel stalls behind VPNs/proxies/Safari)
// Avoid blocking Safari startup on the third-party Google popup iframe.
export const auth = initializeAuth(app, {
    persistence: [indexedDBLocalPersistence, browserLocalPersistence, browserSessionPersistence],
});

function createFirestoreClient(firebaseApp) {
    try {
        return initializeFirestore(firebaseApp, {
            experimentalAutoDetectLongPolling: true,
        });
    } catch {
        return getFirestore(firebaseApp);
    }
}

export const db = createFirestoreClient(app);

const scheduleAnalyticsInit = () => {
    if (typeof window === 'undefined') return;

    const runWhenIdle = window.requestIdleCallback
        ? window.requestIdleCallback.bind(window)
        : (callback) => window.setTimeout(callback, 1200);

    runWhenIdle(async () => {
        try {
            const analyticsModule = await import('firebase/analytics');
            const isAnalyticsSupported = await analyticsModule.isSupported();
            if (!isAnalyticsSupported) return;

            analyticsModule.getAnalytics(app);
        } catch (error) {
            console.warn('[Firebase] Analytics init skipped:', error);
        }
    });
};

scheduleAnalyticsInit();

export default app;
