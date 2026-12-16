import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { useQueryClient } from "@tanstack/react-query";
import type { MeDto } from "@ajybek/shared/constants";
import { api, refreshSession, tokenStore } from "../api/client";
import { LoginDialog } from "./LoginDialog";

interface AuthState {
  user: MeDto | null;
  ready: boolean;
  /** Кирген болсо дароо true; болбосо кирүү терезесин ачып, натыйжасын күтөт */
  ensureLogin: () => Promise<boolean>;
  logout: () => Promise<void>;
  setUser: (u: MeDto) => void;
}

const Ctx = createContext<AuthState | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<MeDto | null>(null);
  const [ready, setReady] = useState(false);
  const [dialogOpen, setDialogOpen] = useState(false);
  const pending = useRef<((ok: boolean) => void) | null>(null);
  const qc = useQueryClient();

  useEffect(() => {
    tokenStore.setListener((t) => setUser(t?.user ?? null));
    (async () => {
      await refreshSession();
      setReady(true);
    })();
  }, []);

  const ensureLogin = useCallback(() => {
    if (tokenStore.hasAccess()) return Promise.resolve(true);
    setDialogOpen(true);
    return new Promise<boolean>((resolve) => {
      pending.current = resolve;
    });
  }, []);

  const finish = useCallback((ok: boolean) => {
    setDialogOpen(false);
    pending.current?.(ok);
    pending.current = null;
  }, []);

  const logout = useCallback(async () => {
    const rt = tokenStore.refreshToken();
    if (rt) await api("/auth/logout", { method: "POST", body: { refreshToken: rt } }).catch(() => {});
    tokenStore.set(null);
    qc.clear();
  }, [qc]);

  const value = useMemo(() => ({ user, ready, ensureLogin, logout, setUser }), [user, ready, ensureLogin, logout]);

  return (
    <Ctx.Provider value={value}>
      {children}
      {dialogOpen && (
        <LoginDialog
          onDone={(t) => {
            tokenStore.set(t);
            finish(true);
          }}
          onCancel={() => finish(false)}
        />
      )}
    </Ctx.Provider>
  );
}

export function useAuth() {
  const v = useContext(Ctx);
  if (!v) throw new Error("AuthProvider жок");
  return v;
}
