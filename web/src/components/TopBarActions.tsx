"use client";

import { createContext, useContext, useEffect, useState, type ReactNode } from "react";

/* Page action slot for the floating top bar.
   Pages render <TopBarActions>…their buttons…</TopBarActions> anywhere in
   their tree; AppHeader reads this context and renders the actions at the
   right end of the glass top bar. */

const TopBarActionsContext = createContext<{
  actions: ReactNode;
  setActions: (node: ReactNode) => void;
}>({ actions: null, setActions: () => {} });

export function TopBarActionsProvider({ children }: { children: ReactNode }) {
  const [actions, setActions] = useState<ReactNode>(null);
  return (
    <TopBarActionsContext.Provider value={{ actions, setActions }}>
      {children}
    </TopBarActionsContext.Provider>
  );
}

export function useTopBarActions() {
  return useContext(TopBarActionsContext);
}

export function TopBarActions({ children }: { children: ReactNode }) {
  const { setActions } = useTopBarActions();
  // Publish after mount / whenever the actions change, and clear on unmount
  // so a previous page's buttons never linger in the header.
  useEffect(() => {
    setActions(children);
    return () => setActions(null);
  }, [children, setActions]);
  return null;
}
