import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import {
    isSignInWithEmailLink,
    onAuthStateChanged,
    signInWithEmailAndPassword,
    signInWithEmailLink,
    createUserWithEmailAndPassword,
    signOut,
    GoogleAuthProvider,
    signInWithPopup,
    browserPopupRedirectResolver
} from 'firebase/auth';
import { auth } from '../../lib/firebase';
import {
    clearEmailLinkUrl,
    clearRememberedEmailLinkEmail,
    getRememberedEmailLinkEmail,
    rememberEmailLinkEmail,
} from './authEmailLink';
import { getPreferredAuthLanguageCode } from './authEmailLocale';
import { normalizeAuthError } from './authMessages';
import { normalizeAuthEmail } from './authEmailDomains';
import { requestEmailLoginLink } from './authEmailRequest';

const AuthContext = createContext({});
const DEFAULT_EMAIL_LINK_STATE = {
    status: 'idle',
    error: '',
    email: '',
};

export const useAuth = () => useContext(AuthContext);

export const AuthProvider = ({ children }) => {
    const [user, setUser] = useState(null);
    const [isAuthReady, setIsAuthReady] = useState(false);
    const [isEmailLinkReady, setIsEmailLinkReady] = useState(typeof window === 'undefined');
    const [emailLinkState, setEmailLinkState] = useState(DEFAULT_EMAIL_LINK_STATE);
    const emailLinkInitRef = useRef(null);

    useEffect(() => {
        const unsubscribe = onAuthStateChanged(auth, (currentUser) => {
            setUser(currentUser);
            setIsAuthReady(true);
        });

        return unsubscribe;
    }, []);

    const login = (email, password) => {
        return signInWithEmailAndPassword(auth, email, password);
    };

    const register = (email, password) => {
        return createUserWithEmailAndPassword(auth, email, password);
    };

    const logout = () => {
        return signOut(auth);
    };

    const loginWithGoogle = () => {
        const provider = new GoogleAuthProvider();
        return signInWithPopup(auth, provider, browserPopupRedirectResolver);
    };

    const sendEmailLoginLink = useCallback(async (email) => {
        const normalizedEmail = normalizeAuthEmail(email);
        if (!normalizedEmail) {
            throw new Error('请输入邮箱后再发送登录链接。');
        }

        await requestEmailLoginLink({
            email: normalizedEmail,
            language: getPreferredAuthLanguageCode(),
        });
        rememberEmailLinkEmail(normalizedEmail);
        return normalizedEmail;
    }, []);

    const dismissEmailLinkState = useCallback(() => {
        setEmailLinkState(DEFAULT_EMAIL_LINK_STATE);
    }, []);

    const completeEmailLinkSignIn = useCallback(async (emailInput) => {
        if (typeof window === 'undefined' || !isSignInWithEmailLink(auth, window.location.href)) {
            setEmailLinkState(DEFAULT_EMAIL_LINK_STATE);
            return null;
        }

        const normalizedEmail = normalizeAuthEmail(emailInput || getRememberedEmailLinkEmail());
        if (!normalizedEmail) {
            setEmailLinkState({
                status: 'needs_email',
                error: '为了安全起见，请再次输入接收登录邮件的邮箱地址。',
                email: '',
            });
            return null;
        }

        rememberEmailLinkEmail(normalizedEmail);
        setEmailLinkState({
            status: 'processing',
            error: '',
            email: normalizedEmail,
        });

        try {
            const credential = await signInWithEmailLink(auth, normalizedEmail, window.location.href);
            clearRememberedEmailLinkEmail();
            clearEmailLinkUrl();
            setEmailLinkState(DEFAULT_EMAIL_LINK_STATE);
            return credential;
        } catch (error) {
            const errorCode = typeof error?.code === 'string' ? error.code : '';

            if (errorCode === 'auth/invalid-email' || errorCode === 'auth/missing-email') {
                setEmailLinkState({
                    status: 'needs_email',
                    error: '请输入接收登录邮件的邮箱地址，再完成这次登录。',
                    email: normalizedEmail,
                });
                return null;
            }

            if (errorCode === 'auth/invalid-action-code' || errorCode === 'auth/expired-action-code') {
                clearRememberedEmailLinkEmail();
                clearEmailLinkUrl();
            }

            setEmailLinkState({
                status: 'error',
                error: normalizeAuthError(error),
                email: normalizedEmail,
            });
            return null;
        }
    }, []);

    useEffect(() => {
        const resolveEmailLink = async () => {
            if (!isSignInWithEmailLink(auth, window.location.href)) return;
            const rememberedEmail = getRememberedEmailLinkEmail();
            if (!rememberedEmail) {
                setEmailLinkState({
                    status: 'needs_email',
                    error: '为了安全起见，请再次输入接收登录邮件的邮箱地址。',
                    email: '',
                });
                return;
            }
            await completeEmailLinkSignIn(rememberedEmail);
        };

        emailLinkInitRef.current ??= resolveEmailLink();
        emailLinkInitRef.current
            .catch(() => setEmailLinkState({ status: 'error', error: '登录链接读取失败', email: '' }))
            .finally(() => setIsEmailLinkReady(true));
    }, [completeEmailLinkSignIn]);

    const loading = !isAuthReady || !isEmailLinkReady;

    return (
        <AuthContext.Provider
            value={{
                user,
                loading,
                login,
                register,
                logout,
                loginWithGoogle,
                sendEmailLoginLink,
                completeEmailLinkSignIn,
                dismissEmailLinkState,
                emailLinkState,
            }}
        >
            {loading ? (
                <div role="status" className="min-h-screen grid place-content-center text-center gap-4 text-gray-600 dark:text-gray-300">
                    <p>Ember 正在恢复登录…</p>
                    <button type="button" onClick={() => window.location.reload()}>重新加载</button>
                </div>
            ) : children}
        </AuthContext.Provider>
    );
};
