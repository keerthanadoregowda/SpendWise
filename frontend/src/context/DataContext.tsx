import { createContext, useCallback, useContext, useEffect, useState, ReactNode } from 'react';
import { api } from '../api/client';
import type { Category, Transaction } from '../types';
import TransactionModal from '../components/TransactionModal';

interface DataCtx {
  /** Increments after every mutation; pages include it in their effect deps to refetch live data. */
  version: number;
  bump: () => void;
  categories: Category[];
  openTxModal: (tx?: Transaction | null) => void;
}
const Ctx = createContext<DataCtx>(null as unknown as DataCtx);

export function DataProvider({ children }: { children: ReactNode }) {
  const [version, setVersion] = useState(0);
  const [categories, setCategories] = useState<Category[]>([]);
  const [modal, setModal] = useState<{ open: boolean; tx: Transaction | null }>({ open: false, tx: null });

  useEffect(() => {
    api.get<Category[]>('/categories').then((r) => setCategories(r.data)).catch(() => setCategories([]));
  }, []);

  const bump = useCallback(() => setVersion((v) => v + 1), []);
  const openTxModal = useCallback((tx?: Transaction | null) => setModal({ open: true, tx: tx ?? null }), []);

  return (
    <Ctx.Provider value={{ version, bump, categories, openTxModal }}>
      {children}
      <TransactionModal
        open={modal.open}
        transaction={modal.tx}
        categories={categories}
        onClose={() => setModal({ open: false, tx: null })}
        onSaved={bump}
      />
    </Ctx.Provider>
  );
}
export const useData = () => useContext(Ctx);
