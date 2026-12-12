'use client';
import { createContext, useCallback, useContext, useEffect, useState } from 'react';
import type { Role } from '@/lib/roles';
import type { BranchItem } from '@/lib/types';

type BranchCtxValue = {
  branches: BranchItem[];
  activeBranchId: number | null;
  activeBranch: BranchItem | null;
  canSwitchBranch: boolean;
  setActiveBranchId: (id: number) => void;
  refreshBranches: () => Promise<void>;
};

const BranchCtx = createContext<BranchCtxValue>({
  branches: [],
  activeBranchId: null,
  activeBranch: null,
  canSwitchBranch: false,
  setActiveBranchId: () => {},
  refreshBranches: async () => {},
});

function readCookieBranch(): number | null {
  if (typeof document === 'undefined') return null;
  const m = document.cookie.match(/(?:^|;\s*)lamun_branch=(\d+)/);
  return m ? Number(m[1]) : null;
}

function writeCookieBranch(id: number) {
  if (typeof document === 'undefined') return;
  document.cookie = `lamun_branch=${id}; path=/; max-age=2592000; SameSite=Lax`;
}

export function BranchProvider({
  role,
  userBranchId,
  children,
}: {
  role: Role;
  userBranchId: number | null;
  children: React.ReactNode;
}) {
  const canSwitchBranch = role === 'OWNER';
  const [branches, setBranches] = useState<BranchItem[]>([]);
  const [activeBranchId, setActiveId] = useState<number | null>(userBranchId);

  const refreshBranches = useCallback(async () => {
    const res = await fetch('/api/branches');
    if (!res.ok) return;
    const list: BranchItem[] = await res.json();
    setBranches(list);
    setActiveId((prev) => {
      if (!canSwitchBranch && userBranchId) return userBranchId;
      if (prev && list.some((b) => b.id === prev)) return prev;
      const fromCookie = canSwitchBranch ? readCookieBranch() : null;
      if (fromCookie && list.some((b) => b.id === fromCookie)) return fromCookie;
      const fallback = list[0]?.id ?? null;
      if (fallback && canSwitchBranch) writeCookieBranch(fallback);
      return fallback;
    });
  }, [canSwitchBranch, userBranchId]);

  useEffect(() => {
    refreshBranches();
  }, [refreshBranches]);

  const setActiveBranchId = useCallback(
    (id: number) => {
      if (!canSwitchBranch) return;
      writeCookieBranch(id);
      setActiveId(id);
    },
    [canSwitchBranch],
  );

  const activeBranch = branches.find((b) => b.id === activeBranchId) ?? branches[0] ?? null;

  return (
    <BranchCtx.Provider
      value={{
        branches,
        activeBranchId: activeBranch?.id ?? activeBranchId,
        activeBranch,
        canSwitchBranch,
        setActiveBranchId,
        refreshBranches,
      }}
    >
      {children}
    </BranchCtx.Provider>
  );
}

export const useBranch = () => useContext(BranchCtx);
