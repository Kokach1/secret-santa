import { useEffect, useState, useCallback } from 'react';
import PropTypes from 'prop-types';
import { signOut } from 'firebase/auth';
import { auth, isFirebaseConfigured } from '../firebase';
import API_URL from '../config';
import { AuthContext } from './useAuth';

const TEST_EMAIL_KEY = 'santa_test_email';

export function AuthProvider({ children }) {
    const [firebaseUser, setFirebaseUser] = useState(null);
    const [authLoading, setAuthLoading] = useState(true);
    const [sessionData, setSessionData] = useState(null);

    const syncEmailSession = useCallback(async (emailInput) => {
        const email = String(emailInput || '').trim().toLowerCase();
        if (!email) {
            setFirebaseUser(null);
            setSessionData(null);
            return null;
        }

        const res = await fetch(`${API_URL}/auth/google-session`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'x-test-email': email,
            },
            body: JSON.stringify({ email }),
        });

        const data = await res.json();
        if (!res.ok) {
            throw new Error(data.message || 'Failed to start email session');
        }

        localStorage.setItem(TEST_EMAIL_KEY, email);

        if (data.registered && data.token && data.user) {
            localStorage.setItem('token', data.token);
            localStorage.setItem('user', JSON.stringify(data.user));
            setFirebaseUser({ uid: data.user.uid || data.user.id, email: data.user.email });
        } else if (data.authUser) {
            setFirebaseUser({ uid: data.authUser.uid, email: data.authUser.email });
        }

        setSessionData(data);
        return data;
    }, []);

    useEffect(() => {
        const savedEmail = localStorage.getItem(TEST_EMAIL_KEY);
        if (!savedEmail) {
            setAuthLoading(false);
            return;
        }

        syncEmailSession(savedEmail)
            .catch((err) => {
                console.error('Session restore failed:', err.message);
                localStorage.removeItem(TEST_EMAIL_KEY);
                setFirebaseUser(null);
                setSessionData(null);
            })
            .finally(() => {
                setAuthLoading(false);
            });
    }, [syncEmailSession]);

    const signInWithEmail = async (email) => {
        const backendSession = await syncEmailSession(email);
        return { backendSession };
    };

    const signOutAll = async () => {
        localStorage.removeItem(TEST_EMAIL_KEY);
        localStorage.removeItem('token');
        localStorage.removeItem('user');
        setSessionData(null);
        setFirebaseUser(null);
        if (auth) {
            await signOut(auth).catch(() => {});
        }
    };

    const getAuthHeaders = async () => {
        if (auth?.currentUser) {
            const token = await auth.currentUser.getIdToken();
            return { 'Authorization': `Bearer ${token}` };
        }
        const email = firebaseUser?.email || localStorage.getItem(TEST_EMAIL_KEY);
        if (email) {
            return { 'x-test-email': email };
        }
        return {};
    };

    return (
        <AuthContext.Provider
            value={{
                firebaseUser,
                authLoading,
                sessionData,
                isFirebaseConfigured,
                signInWithEmail,
                signOutAll,
                getAuthHeaders,
                syncBackendSession: () => syncEmailSession(firebaseUser?.email || localStorage.getItem(TEST_EMAIL_KEY)),
            }}
        >
            {children}
        </AuthContext.Provider>
    );
}

AuthProvider.propTypes = {
    children: PropTypes.node.isRequired,
};
