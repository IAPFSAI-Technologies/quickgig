import { createContext, useContext, useMemo, useState, type ReactNode } from 'react';

type NavGate = { hidden: boolean; setHidden: (hidden: boolean) => void };

const NavGateContext = createContext<NavGate>({ hidden: false, setHidden: () => {} });

/** Lets a screen (job-detail sheet) hide the floating nav while it is open. */
export function NavGateProvider({ children }: { children: ReactNode }) {
  const [hidden, setHidden] = useState(false);
  const value = useMemo(() => ({ hidden, setHidden }), [hidden]);
  return <NavGateContext.Provider value={value}>{children}</NavGateContext.Provider>;
}

export const useNavGate = () => useContext(NavGateContext);
