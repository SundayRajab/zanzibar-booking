"use client";

import { createContext, useContext, useEffect, useState } from "react";
import type { User, Session } from "@supabase/supabase-js";
import { supabase } from "./supabase";

type UserRole = 'admin' | 'provider' | 'user';
type UserProfile = {
  fullName: string;
  phone: string;
};

type AuthContextType = {
  user: User | null;
  session: Session | null;
  role: UserRole | null;
  permissions: string[];
  profile: UserProfile | null;
  loading: boolean;
  signOut: () => Promise<void>;
  refreshUser: () => Promise<void>;
};

const AuthContext = createContext<AuthContextType | null>(null);

export const AuthProvider = ({ children }: { children: React.ReactNode }) => {
  const [user, setUser] = useState<User | null>(null);
  const [session, setSession] = useState<Session | null>(null);
  const [role, setRole] = useState<UserRole | null>(null);
  const [permissions, setPermissions] = useState<string[]>([]);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [loading, setLoading] = useState(true);

  const refreshUser = async () => {
    const { data: { session: updatedSession }, error } = await supabase.auth.getSession();
    if (error) throw error;
    setSession(updatedSession);
    setUser(updatedSession?.user ?? null);
  };

  const signOut = async () => {
    const { error } = await supabase.auth.signOut();
    if (error) throw error;
    window.location.assign('/');
  };

  useEffect(() => {
    let mounted = true;
    let profileRequest = 0;

    const loadProfile = async (nextSession: Session | null) => {
      const requestId = ++profileRequest;
      if (!mounted) return;

      setSession(nextSession);
      setUser(nextSession?.user ?? null);
      if (!nextSession?.user) {
        setRole(null);
        setPermissions([]);
        setProfile(null);
        setLoading(false);
        return;
      }

      setLoading(true);
      const metadata = nextSession.user.user_metadata;
      const { data: userProfile, error: profileError } = await supabase
        .from('profiles')
        .select('role, full_name')
        .eq('id', nextSession.user.id)
        .maybeSingle();

      if (!mounted || requestId !== profileRequest) return;
      if (profileError) {
        console.error('Unable to load the signed-in user profile:', profileError);
      }

      const nextRole = userProfile?.role === 'admin' || userProfile?.role === 'provider' || userProfile?.role === 'user'
        ? userProfile.role
        : null;
      setRole(nextRole);
      setProfile({
        fullName: typeof userProfile?.full_name === 'string'
          ? userProfile.full_name
          : typeof metadata?.full_name === 'string' ? metadata.full_name : '',
        phone: typeof metadata?.phone === 'string' ? metadata.phone : '',
      });

      if (nextRole === 'provider') {
        const { data: providerPermissions, error: permissionsError } = await supabase
          .from('provider_permissions')
          .select('permission')
          .eq('provider_id', nextSession.user.id);
        if (!mounted || requestId !== profileRequest) return;
        if (permissionsError) {
          console.error('Unable to load provider permissions:', permissionsError);
        }
        setPermissions((providerPermissions ?? [])
          .map(({ permission }) => permission)
          .filter((permission): permission is string => typeof permission === 'string'));
      } else {
        setPermissions([]);
      }
      setLoading(false);
    };

    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      queueMicrotask(() => { void loadProfile(nextSession); });
    });

    return () => {
      mounted = false;
      subscription.unsubscribe();
    };
  }, []);

  return (
    <AuthContext.Provider value={{ user, session, role, permissions, profile, loading, signOut, refreshUser }}>
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (!context) throw new Error('useAuth must be used within AuthProvider');
  return context;
};
