'use client';
import { createContext, useContext } from 'react';
const Ctx = createContext(null);
export function UserProvider({ user, children }) {
  return <Ctx.Provider value={user}>{children}</Ctx.Provider>;
}
export const useUser = () => useContext(Ctx);
export const useCan = () => {
  const u = useContext(Ctx);
  return (perm) => !!u?.permissions?.includes(perm);
};
