import { useEffect, useState, useCallback } from 'react';
import PropTypes from 'prop-types';
import { onAuthStateChanged, signInWithPopup, signOut } from 'firebase/auth';
import { auth, googleProvider, isFirebaseConfigured } from '../firebase';
import API_URL from '../config';
import { AuthContext } from './useAuth';

export function AuthProvider({ children }) {
    const [firebaseUser, setFirebaseUser] = useState(null);
    const [authLoading, setAuthLoading] = useState(true);
    const [sessionData, setSessionData] = useState(null);

    const syncBackendSession = useCallback(async (fbUser) => {
        if (!fbUser) {
            setSessionData(null);
            return null;
        }
        const idToken = await fbUser.getIdToken();
        const res = await fetch(`${API_URL}/auth/google-session`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'Authorization': `Bearer ${idToken}`,
            },
        });
        const data = await res.json();
        if (!res.ok) {
            throw new Error(data.message || 'Failed to verify Google session');
        }
        if (data.registered && data.token && data.user) {
            localStorage.setItem('token', data.token);
            localStorage.setItem('user', JSON.stringify(data.user));
        }
        setSessionData(data);
        return data;
    }, []);

    useEffect(() => {
        localStorage.removeItem('santa_test_email');
        if (!isFirebaseConfigured || !auth) {
            setAuthLoading(false);
            return undefined;
        }

        const unsubscribe = onAuthStateChanged(auth, async (user) => {
            setFirebaseUser(user);
            if (user) {
                try {
                    await syncBackendSession(user);
                } catch (err) {
                    console.error('Session sync failed:', err.message);
                }
            } else {
                setSessionData(null);
            }
            setAuthLoading(false);
        });

        return () => unsubscribe();
    }, [syncBackendSession]);

    const signInWithGoogle = async () => {
        if (!isFirebaseConfigured || !auth || !googleProvider) {
            throw new Error('Firebase Web configuration is missing. Check client environment variables.');
        }

        const result = await signInWithPopup(auth, googleProvider);
        setFirebaseUser(result.user);
        try {
            const backendSession = await syncBackendSession(result.user);
            return { firebaseUser: result.user, backendSession };
        } catch (err) {
            await signOut(auth).catch(() => {});
            setFirebaseUser(null);
            setSessionData(null);
            throw err;
        }
    };

    const signOutAll = async () => {
        localStorage.removeItem('santa_test_email');
        localStorage.removeItem('token');
        localStorage.removeItem('user');
        setSessionData(null);
        if (auth) {
            await signOut(auth).catch(() => {});
        }
        setFirebaseUser(null);
    };

    const getAuthHeaders = async () => {
        if (!auth?.currentUser) return {};
        const token = await auth.currentUser.getIdToken();
        return { 'Authorization': `Bearer ${token}` };
    };

    return (
        <AuthContext.Provider
            value={{
                firebaseUser,
                authLoading,
                sessionData,
                isFirebaseConfigured,
                signInWithGoogle,
                signOutAll,
                getAuthHeaders,
                syncBackendSession,
            }}
        >
            {children}
        </AuthContext.Provider>
    );
}

AuthProvider.propTypes = {
    children: PropTypes.node.isRequired,
};
