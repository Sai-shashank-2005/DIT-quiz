"use client";

import { useEffect, useState, useCallback } from "react";
import { onIdTokenChanged, type User } from "firebase/auth";
import { auth, ensureAnonymousStudentAuth } from "@/lib/firebase";

export function useAuth() {
  const [user, setUser] = useState<User | null>(null);
  const [isAdmin, setIsAdmin] = useState(false);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    const unsubscribe = onIdTokenChanged(auth, async (nextUser) => {
      if (!active) return;
      setUser(nextUser);
      if (nextUser) {
        try {
          const tokenResult = await nextUser.getIdTokenResult();
          if (active) {
            setIsAdmin(tokenResult.claims.admin === true);
          }
        } catch {
          if (active) setIsAdmin(false);
        }
      } else {
        setIsAdmin(false);
      }
      if (active) setLoading(false);
    });
    return () => {
      active = false;
      unsubscribe();
    };
  }, []);

  const getIdToken = useCallback(async (forceRefresh = false) => {
    const current = auth.currentUser || (await ensureAnonymousStudentAuth());
    return current.getIdToken(forceRefresh);
  }, []);

  const ensureAnonymous = useCallback(async () => {
    return ensureAnonymousStudentAuth();
  }, []);

  return {
    user,
    loading,
    isAdmin,
    isAnonymous: user?.isAnonymous ?? false,
    getIdToken,
    ensureAnonymous,
  };
}
