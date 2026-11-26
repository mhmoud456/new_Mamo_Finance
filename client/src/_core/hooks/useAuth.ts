import { onAuthStateChanged, type User as FirebaseUser } from "firebase/auth";
import { useCallback, useEffect, useState } from "react";
import { auth, signInWithGoogle, signOutFirebase } from "@/lib/firebase";

export interface AuthUser {
  uid: string;
  name: string | null;
  email: string | null;
  photoURL: string | null;
  emailVerified: boolean;
}

function mapUser(u: FirebaseUser | null): AuthUser | null {
  if (!u) return null;
  return {
    uid: u.uid,
    name: u.displayName,
    email: u.email,
    photoURL: u.photoURL,
    emailVerified: u.emailVerified,
  };
}

export function useAuth() {
  const [user, setUser] = useState<AuthUser | null>(() =>
    mapUser(auth.currentUser)
  );
  const [loading, setLoading] = useState(true);
  const [signingIn, setSigningIn] = useState(false);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, next => {
      setUser(mapUser(next));
      setLoading(false);
    });
    return () => unsubscribe();
  }, []);

  const loginWithGoogle = useCallback(async () => {
    setSigningIn(true);
    try {
      await signInWithGoogle();
    } finally {
      setSigningIn(false);
    }
  }, []);

  const logout = useCallback(async () => {
    await signOutFirebase();
  }, []);

  return {
    user,
    loading,
    authReady: !loading,
    signingIn,
    isAuthenticated: Boolean(user),
    loginWithGoogle,
    logout,
  };
}
