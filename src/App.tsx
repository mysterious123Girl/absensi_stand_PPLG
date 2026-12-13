import { useEffect, useState } from 'react';
import { onAuthStateChanged, signInWithPopup, signOut, type User } from 'firebase/auth';
import { auth, googleProvider } from './firebase';
import {
  DEFAULT_STAND_CONFIG,
  fetchStandConfig,
  logPublicPageAccess,
} from './lib/boothService';
import { PublicAttendanceView } from './components/PublicAttendanceView';
import { StaffPortalView } from './components/StaffPortalView';
import type { AppMode, StandConfig } from './types';

export default function App() {
  const [authReady, setAuthReady] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [staffAuthenticated, setStaffAuthenticated] = useState(false);
  const [isSigningIn, setIsSigningIn] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  const [standConfig, setStandConfig] = useState<StandConfig>(DEFAULT_STAND_CONFIG);
  const [mode, setMode] = useState<AppMode>('public');

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (currentUser) => {
      setUser(currentUser);
      setAuthReady(true);
    });
    return unsubscribe;
  }, []);

  useEffect(() => {
    void fetchStandConfig().then(setStandConfig);
    void logPublicPageAccess();
  }, []);

  const handleOpenStaffLogin = () => {
    setAuthError(null);
    setStaffAuthenticated(false);
    setMode('staff');
  };

  const handleSignIn = async () => {
    setAuthError(null);
    setIsSigningIn(true);
    try {
      const result = await signInWithPopup(auth, googleProvider);
      if (result.user) {
        setStaffAuthenticated(true);
      }
    } catch (err) {
      setAuthError(
        err instanceof Error
          ? `Gagal login: ${err.message}`
          : 'Gagal login dengan Google. Silakan coba lagi.'
      );
    } finally {
      setIsSigningIn(false);
    }
  };

  const handleSignOut = async () => {
    setStaffAuthenticated(false);
    await signOut(auth);
  };

  const handleBackToPublic = async () => {
    setStaffAuthenticated(false);
    setMode('public');
    try {
      await signOut(auth);
    } catch {
      // ignore signOut errors when returning to public visitor mode
    }
  };

  if (mode === 'staff') {
    return (
      <StaffPortalView
        user={user}
        authReady={authReady}
        staffAuthenticated={staffAuthenticated}
        standConfig={standConfig}
        isSigningIn={isSigningIn}
        authError={authError}
        onSignIn={handleSignIn}
        onSignOut={handleSignOut}
        onBackToPublic={handleBackToPublic}
        onStandConfigSaved={setStandConfig}
      />
    );
  }

  return (
    <PublicAttendanceView
      standConfig={standConfig}
      onOpenStaffLogin={handleOpenStaffLogin}
    />
  );
}
