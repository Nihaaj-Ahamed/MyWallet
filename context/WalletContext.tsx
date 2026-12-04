'use client';

import React, { createContext, useContext, useState, useEffect } from 'react';
import { supabase, isSupabaseConfigured } from '../lib/supabase';
import { Cycle, Transaction, Debt, SavingsBank } from '../supabase-types';

const client = supabase as any;

const logDbError = (label: string, error: { message?: string } | null | undefined) => {
  if (error) console.error(`[MyWallet DB] ${label}:`, error.message || error);
};

const getTransactionWalletId = (transaction: Transaction) => {
  if (transaction.description.startsWith('[Bank]')) return 'wallet-bank';
  if (transaction.description.startsWith('[Option]')) return 'wallet-option';
  return 'wallet-hand';
};

const getDebtSource = (debt: Debt) => debt.description?.startsWith('[Bank]') ? 'Bank' : 'Hand';

const getDebtOriginDescription = (debt: Pick<Debt, 'person_name' | 'type' | 'description'>) => {
  const source = debt.description?.startsWith('[Bank]') ? 'Bank' : 'Hand';
  const note = (debt.description || '').replace(/^\[(Bank|Hand)\]\s*/, '').trim();
  const action = debt.type === 'lent' ? 'Lent money to' : 'Borrowed money from';
  return `[${source}] ${action} ${debt.person_name}${note ? ` - ${note}` : ''}`;
};

const findDebtOriginTransaction = (debt: Debt, transactions: Transaction[]) => {
  const linked = transactions.find(transaction =>
    transaction.category === 'Debt' && transaction.debt_id === debt.id
  );
  if (linked) return linked;

  const expectedDescription = getDebtOriginDescription(debt);
  const exactMatch = transactions
    .filter(transaction =>
      transaction.category === 'Debt' &&
      transaction.description === expectedDescription
    )
    .sort((a, b) =>
      Math.abs(new Date(a.created_at).getTime() - new Date(debt.created_at).getTime()) -
      Math.abs(new Date(b.created_at).getTime() - new Date(debt.created_at).getTime())
    )[0];
  if (exactMatch) return exactMatch;

  const source = debt.description?.startsWith('[Bank]') ? 'Bank' : 'Hand';
  return transactions
    .filter(transaction =>
      transaction.category === 'Debt' &&
      transaction.description.startsWith(`[${source}]`) &&
      Math.abs(new Date(transaction.created_at).getTime() - new Date(debt.created_at).getTime()) < 10000
    )
    .sort((a, b) =>
      Math.abs(new Date(a.created_at).getTime() - new Date(debt.created_at).getTime()) -
      Math.abs(new Date(b.created_at).getTime() - new Date(debt.created_at).getTime())
    )[0];
};

const getSettlementTransactions = (
  debt: Debt,
  origin: Transaction | undefined,
  transactions: Transaction[],
) => {
  const linked = transactions.filter(transaction =>
    transaction.category === 'Debt Settlement' && transaction.debt_id === debt.id
  );
  if (linked.length > 0 || !origin) return linked;

  const expectedSettlement = (transaction: Transaction) =>
    transaction.description === `[Bank] Settled Debt with ${debt.person_name}` ||
    transaction.description === `[Hand] Settled Debt with ${debt.person_name}`;
  const originTime = new Date(origin.created_at).getTime();
  const nextOriginTime = transactions
    .filter(transaction =>
      transaction.id !== origin.id &&
      transaction.category === 'Debt' &&
      (() => {
        const description = transaction.description.replace(/^\[(Bank|Hand)\]\s*/, '');
        const action = description.startsWith('Lent money to ')
          ? 'Lent money to '
          : description.startsWith('Borrowed money from ')
            ? 'Borrowed money from '
            : null;
        if (!action) return false;
        const details = description.slice(action.length);
        return details === debt.person_name || details.startsWith(`${debt.person_name} - `);
      })() &&
      new Date(transaction.created_at).getTime() > originTime
    )
    .reduce<number | null>((next, transaction) => {
      const time = new Date(transaction.created_at).getTime();
      return next === null || time < next ? time : next;
    }, null);

  return transactions.filter(transaction =>
    transaction.category === 'Debt Settlement' &&
    transaction.debt_id == null &&
    expectedSettlement(transaction) &&
    new Date(transaction.created_at).getTime() > originTime &&
    (nextOriginTime === null || new Date(transaction.created_at).getTime() < nextOriginTime)
  );
};

const getDebtFromOrigin = (origin: Transaction, amount: number, id: string): Debt | null => {
  const sourceMatch = /^\[(Bank|Hand)\]\s*(.+)$/.exec(origin.description);
  if (!sourceMatch) return null;
  const [, source, details] = sourceMatch;
  const isLent = origin.type === 'expense';
  const action = isLent ? 'Lent money to ' : 'Borrowed money from ';
  if (!details.startsWith(action)) return null;

  const [personName, ...noteParts] = details.slice(action.length).split(' - ');
  if (!personName.trim()) return null;
  const note = noteParts.join(' - ').trim();
  return {
    id,
    user_id: origin.user_id,
    person_name: personName.trim(),
    amount,
    type: amount > 0 ? 'lent' : 'borrowed',
    description: `[${source}]${note ? ` ${note}` : ''}`,
    created_at: origin.created_at,
  };
};

const findDebtOriginForSettlement = (settlement: Transaction, transactions: Transaction[]) => {
  if (settlement.debt_id) {
    return transactions.find(transaction =>
      transaction.category === 'Debt' && transaction.debt_id === settlement.debt_id
    );
  }
  const match = /^\[(Bank|Hand)\]\s*Settled Debt with (.+)$/.exec(settlement.description);
  if (!match) return undefined;
  return transactions
    .filter(transaction => {
      if (transaction.category !== 'Debt' || transaction.created_at > settlement.created_at) return false;
      const action = transaction.type === 'expense' ? 'Lent money to ' : 'Borrowed money from ';
      const description = transaction.description.replace(/^\[(Bank|Hand)\]\s*/, '');
      const details = description.slice(action.length);
      return description.startsWith(action) &&
        (details === match[2] || details.startsWith(`${match[2]} - `));
    })
    .sort((a, b) => b.created_at.localeCompare(a.created_at))[0];
};

export interface MonthlyHistory {
  monthYear: string;
  income: number;
  savings: number;
  categories: {
    Food: number;
    Travel: number;
    Rent: number;
    Electricity: number;
    General: number;
  };
}

interface WalletContextType {
  cycles: Cycle[];
  transactions: Transaction[];
  debts: Debt[];
  savings: SavingsBank[];
  historicalMonths: MonthlyHistory[];
  loading: boolean;
  activeCycle: Cycle | null;
  expectedLiquidBalance: number;
  netWorth: number;
  bankMoney: number;
  handMoney: number;
  savingMoney: number;
  optionMoney: number;
  updateWalletBalance: (id: string, amount: number) => Promise<void>;
  addExpense: (amount: number, description: string, category: string, date: string, source?: 'hand' | 'bank', countInDayCycle?: boolean) => Promise<void>;
  addIncome: (amount: number, description: string, destination: 'hand' | 'bank' | 'option', setCycle: boolean, startDate?: string, endDate?: string, countInCycle?: boolean) => Promise<void>;
  addWithdrawal: (amount: number, date: string) => Promise<void>;
  addDebt: (amount: number, personName: string, type: 'lent' | 'borrowed', description: string, source?: 'hand' | 'bank') => Promise<void>;
  settleDebt: (debtId: string, settleAmount: number, source?: 'hand' | 'bank') => Promise<void>;
  deleteDebt: (id: string) => Promise<void>;
  editDebt: (id: string, amount: number, personName: string, type: 'lent' | 'borrowed', description: string) => Promise<void>;
  reconcileCash: (actualCash: number) => Promise<void>;
  incrementCommute: (category: 'Travel (Colombo)' | 'Travel (Home)', cost: number) => Promise<void>;
  decrementCommute: (category: 'Travel (Colombo)' | 'Travel (Home)') => Promise<void>;
  depositToSavings: (bankId: string, amount: number) => Promise<void>;
  closeActiveCycleAndSweep: (sweepAmount: number, bankId: string, nextCycleIncome: number, nextCycleStart: string, nextCycleEnd: string) => Promise<void>;
  updateActiveCycleIncome: (amount: number) => Promise<void>;
  editTransaction: (id: string, amount: number, description: string, category: string, source: 'hand' | 'bank' | 'option') => Promise<void>;
  deleteTransaction: (id: string) => Promise<void>;
  resetToMocks: () => Promise<void>;
  resumePreviousCycle: (currentId: string, previousId: string, includeIncome: boolean) => Promise<void>;
}

const WalletContext = createContext<WalletContextType | undefined>(undefined);

const MOCK_CYCLES: Cycle[] = [];

const MOCK_TRANSACTIONS: Transaction[] = [];

const MOCK_DEBTS: Debt[] = [];

const MOCK_SAVINGS: SavingsBank[] = [
  {
    id: 'wallet-bank',
    user_id: null,
    name: 'Bank Money',
    current_balance: 0,
    target_goal: 0,
    created_at: new Date('2026-06-01T00:00:00Z').toISOString(),
  },
  {
    id: 'wallet-hand',
    user_id: null,
    name: 'Hand Money',
    current_balance: 0,
    target_goal: 0,
    created_at: new Date('2026-06-01T00:00:00Z').toISOString(),
  },
  {
    id: 'wallet-option',
    user_id: null,
    name: 'Option Money',
    current_balance: 0,
    target_goal: 0,
    created_at: new Date('2026-06-01T00:00:00Z').toISOString(),
  }
];

const MOCK_HISTORICAL_MONTHS: MonthlyHistory[] = [];

export const WalletProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [cycles, setCycles] = useState<Cycle[]>([]);
  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [debts, setDebts] = useState<Debt[]>([]);
  const [savings, setSavings] = useState<SavingsBank[]>([]);
  const [historicalMonths, setHistoricalMonths] = useState<MonthlyHistory[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [userId, setUserId] = useState<string | null>(null);
  const [authReady, setAuthReady] = useState<boolean>(!supabase);

  // Resolve the active Supabase session BEFORE any data is touched.
  // All queries are strictly scoped to this user id.
  useEffect(() => {
    if (!supabase) return;

    supabase.auth.getSession().then(({ data }) => {
      setUserId(data.session?.user?.id ?? null);
      setAuthReady(true);
    });

    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, session) => {
      setUserId(session?.user?.id ?? null);
    });

    return () => subscription.unsubscribe();
  }, []);

  // Load Initial Data — only after the authenticated user is known.
  useEffect(() => {
    if (!authReady) return;

    const clearData = () => {
      setCycles([]);
      setTransactions([]);
      setDebts([]);
      setSavings([]);
      setHistoricalMonths([]);
    };

    const initData = async () => {
      setLoading(true);
      
      const localHistory = typeof window !== 'undefined' ? localStorage.getItem('vault_historical_months') : null;
      setHistoricalMonths(localHistory ? JSON.parse(localHistory) : []);

      if (isSupabaseConfigured() && supabase) {
        // Supabase mode: no session yet -> keep the data surface empty.
        // The dashboard redirects unauthenticated visitors to /sign-in.
        if (!userId) {
          clearData();
          setLoading(false);
          return;
        }

        try {
          const { data: cyclesData, error: cyclesErr } = await client.from('cycles').select('*').eq('user_id', userId).order('created_at', { ascending: false });
          const { data: transData, error: transErr } = await client.from('transactions').select('*').eq('user_id', userId).order('created_at', { ascending: false });
          const { data: debtsData, error: debtsErr } = await client.from('debts').select('*').eq('user_id', userId).order('created_at', { ascending: false });
          const { data: savingsData, error: savingsErr } = await client.from('savings_vault').select('*').eq('user_id', userId).order('created_at', { ascending: true });
          logDbError('load cycles', cyclesErr);
          logDbError('load transactions', transErr);
          logDbError('load debts', debtsErr);
          logDbError('load savings_vault', savingsErr);

          const fetchedCycles = cyclesData || [];
          const fetchedTrans = transData || [];
          const fetchedDebts = debtsData || [];
          let fetchedSavings = savingsData || [];

          // Ensure the 3 core wallets exist for THIS user (since they are required for transaction offsets)
          const hasBank = fetchedSavings.some((s: any) => s.id === 'wallet-bank');
          const hasHand = fetchedSavings.some((s: any) => s.id === 'wallet-hand');
          const hasOption = fetchedSavings.some((s: any) => s.id === 'wallet-option');
          
          if (!hasBank || !hasHand || !hasOption) {
            const missingWallets = [];
            if (!hasBank) missingWallets.push({ id: 'wallet-bank', user_id: userId, name: 'Bank Money', current_balance: 0, target_goal: 0, created_at: new Date().toISOString() });
            if (!hasHand) missingWallets.push({ id: 'wallet-hand', user_id: userId, name: 'Hand Money', current_balance: 0, target_goal: 0, created_at: new Date().toISOString() });
            if (!hasOption) missingWallets.push({ id: 'wallet-option', user_id: userId, name: 'Option Money', current_balance: 0, target_goal: 0, created_at: new Date().toISOString() });
            
            const { error: seedErr } = await client.from('savings_vault').insert(missingWallets);
            logDbError('seed core wallets', seedErr);
            
            // Re-fetch
            const { data: sData, error: sErr } = await client.from('savings_vault').select('*').eq('user_id', userId).order('created_at', { ascending: true });
            logDbError('load savings_vault (re-seed)', sErr);
            fetchedSavings = sData || [];
          }

          setCycles(fetchedCycles);
          setTransactions(fetchedTrans);
          setDebts(fetchedDebts);
          setSavings(fetchedSavings);
        } catch (e) {
          console.error("Supabase load error, falling back to LocalStorage:", e);
          loadFromLocalStorage();
        }
      } else {
        loadFromLocalStorage();
      }
      setLoading(false);
    };

    initData();
  }, [authReady, userId]);

  function loadFromLocalStorage() {
    if (typeof window === 'undefined') return;

    const localCycles = localStorage.getItem('vault_cycles');
    const localTransactions = localStorage.getItem('vault_transactions');
    const localDebts = localStorage.getItem('vault_debts');
    const localSavings = localStorage.getItem('vault_savings');
    const localHistory = localStorage.getItem('vault_historical_months');

    if (localCycles && localTransactions && localDebts && localSavings) {
      setCycles(JSON.parse(localCycles));
      setTransactions(JSON.parse(localTransactions));
      setDebts(JSON.parse(localDebts));
      setSavings(JSON.parse(localSavings));
    } else {
      const defaultSavings = [
        { id: 'wallet-bank', user_id: null as string | null, name: 'Bank Money', current_balance: 0, target_goal: 0, created_at: new Date().toISOString() },
        { id: 'wallet-hand', user_id: null as string | null, name: 'Hand Money', current_balance: 0, target_goal: 0, created_at: new Date().toISOString() },
        { id: 'wallet-option', user_id: null as string | null, name: 'Option Money', current_balance: 0, target_goal: 0, created_at: new Date().toISOString() }
      ];
      localStorage.setItem('vault_cycles', JSON.stringify([]));
      localStorage.setItem('vault_transactions', JSON.stringify([]));
      localStorage.setItem('vault_debts', JSON.stringify([]));
      localStorage.setItem('vault_savings', JSON.stringify(defaultSavings));
      localStorage.setItem('vault_historical_months', JSON.stringify([]));

      setCycles([]);
      setTransactions([]);
      setDebts([]);
      setSavings(defaultSavings);
    }
    setHistoricalMonths(localHistory ? JSON.parse(localHistory) : []);
  }

  const saveStateToLocal = (
    newCycles: Cycle[],
    newTrans: Transaction[],
    newDebts: Debt[],
    newSavings: SavingsBank[],
    newHistory: MonthlyHistory[] = historicalMonths
  ) => {
    if (typeof window === 'undefined') return;
    localStorage.setItem('vault_cycles', JSON.stringify(newCycles));
    localStorage.setItem('vault_transactions', JSON.stringify(newTrans));
    localStorage.setItem('vault_debts', JSON.stringify(newDebts));
    localStorage.setItem('vault_savings', JSON.stringify(newSavings));
    localStorage.setItem('vault_historical_months', JSON.stringify(newHistory));
  };

  // Find Active Cycle
  const getActiveCycle = (): Cycle | null => {
    if (cycles.length === 0) return null;
    return cycles[0];
  };

  const activeCycle = getActiveCycle();

  // Extract 4 main wallet entities
  const bankMoneyObj = savings.find(s => s.id === 'wallet-bank');
  const handMoneyObj = savings.find(s => s.id === 'wallet-hand');
  const optionMoneyObj = savings.find(s => s.id === 'wallet-option');

  const bankMoney = bankMoneyObj ? bankMoneyObj.current_balance : 0;
  const handMoney = handMoneyObj ? handMoneyObj.current_balance : 0;
  const optionMoney = optionMoneyObj ? optionMoneyObj.current_balance : 0;

  const savingMoney = savings
    .filter(s => s.id !== 'wallet-bank' && s.id !== 'wallet-hand' && s.id !== 'wallet-option')
    .reduce((sum, s) => sum + s.current_balance, 0);

  // Net Worth = Hand Money + Bank Money
  const netWorth = handMoney + bankMoney;

  // Expected Liquid Cash = handMoney
  const expectedLiquidBalance = handMoney;

  // Update specific wallet balance
  const updateWalletBalance = async (id: string, amount: number) => {
    const updatedSavings = savings.map(s => s.id === id ? { ...s, current_balance: amount } : s);
    setSavings(updatedSavings);

    if (isSupabaseConfigured() && supabase && userId) {
      try {
        await client.from('savings_vault').update({ current_balance: amount } as any).eq('id', id).eq('user_id', userId);
      } catch (err) {
        console.error("Failed to update wallet in Supabase:", err);
      }
    }
    saveStateToLocal(cycles, transactions, debts, updatedSavings);
  };

  // Log expense (deducts from Hand Money by default, or Bank Money if specified)
  const addExpense = async (amount: number, description: string, category: string, date: string, source: 'hand' | 'bank' = 'hand', countInDayCycle = false) => {
    if (!Number.isFinite(amount) || amount === 0) throw new Error('Enter a valid expense amount.');

    const isBank = source === 'bank';
    const walletId = isBank ? 'wallet-bank' : 'wallet-hand';
    const expenseAmount = Math.abs(amount);
    const wallet = savings.find(item => item.id === walletId);
    const createdAt = new Date().toISOString();
    const newTransaction: Transaction = {
      id: crypto.randomUUID(),
      user_id: userId,
      cycle_id: activeCycle ? activeCycle.id : 'no-active-cycle',
      amount: -expenseAmount,
      type: 'expense',
      category: category as Transaction['category'],
      description: `[${isBank ? 'Bank' : 'Hand'}]${countInDayCycle ? ' [DayCycle]' : ''} ${description}`,
      date,
      created_at: createdAt,
    };

    let newWalletBalance = (wallet?.current_balance ?? 0) - expenseAmount;
    if (supabase) {
      if (!userId) throw new Error('Sign in before recording expenses.');
      const { data, error } = await supabase.rpc('record_wallet_expense', { expense_data: newTransaction });
      if (error) throw new Error(error.message);
      newWalletBalance = data;
    }

    const updatedSavings = wallet
      ? savings.map(item => item.id === walletId ? { ...item, current_balance: newWalletBalance } : item)
      : [...savings, {
          id: walletId,
          user_id: userId,
          name: isBank ? 'Bank Money' : 'Hand Money',
          current_balance: newWalletBalance,
          target_goal: 0,
          created_at: createdAt,
        }];
    const updatedTransactions = [newTransaction, ...transactions];
    setSavings(updatedSavings);
    setTransactions(updatedTransactions);
    saveStateToLocal(cycles, updatedTransactions, debts, updatedSavings);
  };

  // Add Income (increases selected wallet)
  const addIncome = async (
    amount: number,
    description: string,
    destination: 'hand' | 'bank' | 'option',
    setCycle: boolean,
    startDate?: string,
    endDate?: string,
    countInCycle = false
  ) => {
    let updatedSavings = [...savings];
    let updatedCycles = [...cycles];
    let updatedTransactions = [...transactions];

    const walletId = destination === 'hand' 
      ? 'wallet-hand' 
      : destination === 'option' 
        ? 'wallet-option' 
        : 'wallet-bank';

    const currentWalletObj = savings.find(s => s.id === walletId);
    const newWalletBalance = (currentWalletObj ? currentWalletObj.current_balance : 0) + amount;

    if (setCycle) {
      const sDate = startDate || new Date().toISOString().split('T')[0];
      const endDateDefault = new Date(`${sDate}T12:00:00`);
      endDateDefault.setDate(endDateDefault.getDate() + 9);
      const eDate = endDate || `${endDateDefault.getFullYear()}-${String(endDateDefault.getMonth() + 1).padStart(2, '0')}-${String(endDateDefault.getDate()).padStart(2, '0')}`;

      const existingHandBalance = savings.find(s => s.id === 'wallet-hand')?.current_balance ?? 0;
      const newHandBalance = destination === 'hand'
        ? existingHandBalance + amount
        : existingHandBalance;

      const newCycle: Cycle = {
        id: crypto.randomUUID(), user_id: userId,
        start_date: sDate,
        end_date: eDate,
        income: amount,
        description: description || 'New Cycle Ledger',
        created_at: new Date().toISOString(),
      };

      updatedCycles = [newCycle, ...cycles];

      // A new cycle gets this amount as its base income.
      // Wallet balances remain independent: income is added, never replaced.
      updatedSavings = savings.map(s => {
        if (s.id === 'wallet-hand') {
          return { ...s, current_balance: newHandBalance };
        }
        if (s.id === walletId && walletId !== 'wallet-hand') {
          return { ...s, current_balance: newWalletBalance };
        }
        return s;
      });

      const incomeTrans: Transaction = {
        id: crypto.randomUUID(), user_id: userId,
        cycle_id: newCycle.id,
        amount,
        type: 'income',
        category: 'Cycle Income',
        description: `[${destination === 'hand' ? 'Hand' : destination === 'option' ? 'Option' : 'Bank'}] ${description || 'Cycle Base Income'}`,
        date: sDate,
        created_at: new Date().toISOString()
      };

      updatedTransactions = [incomeTrans, ...transactions];

      if (isSupabaseConfigured() && supabase && userId) {
        try {
          await client.from('cycles').insert(newCycle as any);
          await client.from('savings_vault').update({ current_balance: newHandBalance } as any).eq('id', 'wallet-hand').eq('user_id', userId);
          if (walletId !== 'wallet-hand') {
            await client.from('savings_vault').update({ current_balance: newWalletBalance } as any).eq('id', walletId).eq('user_id', userId);
          }
          await client.from('transactions').insert(incomeTrans as any);
        } catch (err) {
          console.error("Supabase addIncome error:", err);
        }
      }

    } else {
      // Just add income to destination wallet, do not start new cycle
      updatedSavings = savings.map(s => {
        if (s.id === walletId) {
          return { ...s, current_balance: newWalletBalance };
        }
        return s;
      });

      if (activeCycle && countInCycle) {
        const updatedBaseIncome = activeCycle.income + amount;
        updatedCycles = cycles.map(c =>
          c.id === activeCycle.id ? { ...c, income: updatedBaseIncome } : c,
        );
      }

      // Transaction is linked to the active cycle, if one exists
      const incomeTrans: Transaction = {
        id: crypto.randomUUID(), user_id: userId,
        cycle_id: activeCycle ? activeCycle.id : 'no-active-cycle',
        amount,
        type: 'income',
        category: 'Cycle Income',
        description: `[${destination === 'hand' ? 'Hand' : destination === 'option' ? 'Option' : 'Bank'}] ${description || 'Additional Income'}`,
        date: startDate || new Date().toISOString().split('T')[0],
        created_at: new Date().toISOString()
      };

      updatedTransactions = [incomeTrans, ...transactions];

      if (isSupabaseConfigured() && supabase && userId) {
        try {
          await client.from('savings_vault').update({ current_balance: newWalletBalance } as any).eq('id', walletId).eq('user_id', userId);
          if (activeCycle && countInCycle) {
            await client.from('cycles').update({
              income: activeCycle.income + amount,
            } as any).eq('id', activeCycle.id).eq('user_id', userId);
          }
          await client.from('transactions').insert(incomeTrans as any);
        } catch (err) {
          console.error("Supabase addIncome error (no cycle):", err);
        }
      }
    }

    setSavings(updatedSavings);
    setTransactions(updatedTransactions);
    setCycles(updatedCycles);
    saveStateToLocal(updatedCycles, updatedTransactions, debts, updatedSavings);
  };

  // Dedicated Cash Withdrawal (Deducts Bank Money, Increases Hand Money)
  const addWithdrawal = async (amount: number, date: string) => {
    const currentBankObj = savings.find(s => s.id === 'wallet-bank');
    const currentHandObj = savings.find(s => s.id === 'wallet-hand');

    const newBankBalance = (currentBankObj ? currentBankObj.current_balance : 50000) - amount;
    const newHandBalance = (currentHandObj ? currentHandObj.current_balance : 15000) + amount;

    const updatedSavings = savings.map(s => {
      if (s.id === 'wallet-bank') return { ...s, current_balance: newBankBalance };
      if (s.id === 'wallet-hand') return { ...s, current_balance: newHandBalance };
      return s;
    });
    setSavings(updatedSavings);

    const withdrawalTrans: Transaction = {
      id: crypto.randomUUID(), user_id: userId,
      cycle_id: activeCycle ? activeCycle.id : 'no-active-cycle',
      amount: -amount,
      type: 'expense',
      category: 'General',
      description: `[Withdrawal] Cash from Bank`,
      date,
      created_at: new Date().toISOString()
    };

    const updatedTransactions = [withdrawalTrans, ...transactions];
    setTransactions(updatedTransactions);

    if (isSupabaseConfigured() && supabase && userId) {
      try {
        await client.from('savings_vault').update({ current_balance: newBankBalance } as any).eq('id', 'wallet-bank').eq('user_id', userId);
        await client.from('savings_vault').update({ current_balance: newHandBalance } as any).eq('id', 'wallet-hand').eq('user_id', userId);
        await client.from('transactions').insert(withdrawalTrans as any);
      } catch (err) {
        console.error("Supabase withdrawal error:", err);
      }
    }

    saveStateToLocal(cycles, updatedTransactions, debts, updatedSavings);
  };

  // Add Debt (receivable/payable)
  const addDebt = async (
    amount: number,
    personName: string,
    type: 'lent' | 'borrowed',
    description: string,
    source: 'hand' | 'bank' = 'hand'
  ) => {
    const finalAmount = type === 'lent' ? Math.abs(amount) : -Math.abs(amount);
    
    const newDebt: Debt = {
      id: crypto.randomUUID(), user_id: userId,
      person_name: personName,
      amount: finalAmount,
      type,
      description: `[${source === 'bank' ? 'Bank' : 'Hand'}] ${description || ''}`.trim(),
      created_at: new Date().toISOString(),
    };

    // Calculate balance changes
    const walletId = source === 'bank' ? 'wallet-bank' : 'wallet-hand';
    const currentWalletObj = savings.find(s => s.id === walletId);
    const currentBalance = currentWalletObj ? currentWalletObj.current_balance : 0;
    
    // Lent decreases wallet balance; Borrowed increases wallet balance
    const balanceChange = type === 'lent' ? -Math.abs(amount) : Math.abs(amount);
    const newWalletBalance = currentBalance + balanceChange;

    const updatedSavings = savings.map(s => s.id === walletId ? { ...s, current_balance: newWalletBalance } : s);
    setSavings(updatedSavings);

    // Create a transaction record to log the debt creation event
    const newTransaction: Transaction = {
      id: crypto.randomUUID(), user_id: userId,
      debt_id: newDebt.id,
      cycle_id: activeCycle ? activeCycle.id : 'no-active-cycle',
      amount: balanceChange,
      type: type === 'lent' ? 'expense' : 'income',
      category: 'Debt',
      description: `[${source === 'bank' ? 'Bank' : 'Hand'}] ${type === 'lent' ? 'Lent money to' : 'Borrowed money from'} ${personName}${description ? ' - ' + description : ''}`,
      date: new Date().toISOString().split('T')[0],
      created_at: new Date().toISOString(),
    };

    const updatedTransactions = [newTransaction, ...transactions];
    setTransactions(updatedTransactions);

    if (isSupabaseConfigured() && supabase && userId) {
      try {
        await client.from('debts').insert(newDebt as any);
        await client.from('savings_vault').update({ current_balance: newWalletBalance } as any).eq('id', walletId).eq('user_id', userId);
        await client.from('transactions').insert(newTransaction as any);
      } catch (err) {
        console.error("Supabase debt insert error:", err);
      }
    }

    const updatedDebts = [newDebt, ...debts];
    setDebts(updatedDebts);
    saveStateToLocal(cycles, updatedTransactions, updatedDebts, updatedSavings);
  };

  // Delete Debt
  const deleteDebt = async (id: string) => {
    const debt = debts.find(item => item.id === id);
    if (!debt) return;

    const origin = findDebtOriginTransaction(debt, transactions);
    const updatedTransactions = origin
      ? transactions.filter(transaction => transaction.id !== origin.id)
      : transactions;
    const walletId = origin ? getTransactionWalletId(origin) : null;
    const wallet = walletId ? savings.find(item => item.id === walletId) : null;
    const updatedSavings = origin && wallet
      ? savings.map(item => item.id === walletId
        ? { ...item, current_balance: item.current_balance - origin.amount }
        : item)
      : savings;
    const updatedDebts = debts.filter(item => item.id !== id);
    setDebts(updatedDebts);
    setTransactions(updatedTransactions);
    setSavings(updatedSavings);

    if (isSupabaseConfigured() && supabase && userId) {
      try {
        if (origin) {
          const { error: transactionError } = await client.from('transactions').delete().eq('id', origin.id).eq('user_id', userId);
          logDbError('delete linked debt transaction', transactionError);
        }
        const { error: debtError } = await client.from('debts').delete().eq('id', id).eq('user_id', userId);
        logDbError('delete debt', debtError);
        if (origin && wallet) {
          const updatedWallet = updatedSavings.find(item => item.id === walletId);
          const { error: walletError } = await client.from('savings_vault')
            .update({ current_balance: updatedWallet?.current_balance })
            .eq('id', walletId).eq('user_id', userId);
          logDbError('reverse deleted debt transaction', walletError);
        }
      } catch (err) {
        console.error("Supabase delete debt error:", err);
      }
    }
    if (!origin) console.warn(`[MyWallet] No creation transaction found for deleted debt ${id}; removed the trust ledger only.`);
    saveStateToLocal(cycles, updatedTransactions, updatedDebts, updatedSavings);
  };

  // Edit Debt
  const editDebt = async (
    id: string,
    amount: number,
    personName: string,
    type: 'lent' | 'borrowed',
    description: string
  ) => {
    const existingDebt = debts.find(d => d.id === id);
    if (!existingDebt) return;

    const finalAmount = type === 'lent' ? Math.abs(amount) : -Math.abs(amount);
    const existingSource = getDebtSource(existingDebt);
    const finalDescription = `[${existingSource}] ${description || ''}`.trim();
    const updatedDebt: Debt = {
      ...existingDebt,
      amount: finalAmount,
      person_name: personName,
      type,
      description: finalDescription,
    };
    const origin = findDebtOriginTransaction(existingDebt, transactions);
    const settlements = getSettlementTransactions(existingDebt, origin, transactions);
    const settlementTotal = settlements.reduce((total, transaction) => total + transaction.amount, 0);
    const nextOriginAmount = origin ? -(finalAmount + settlementTotal) : null;

    let updatedSavings = [...savings];
    if (origin && nextOriginAmount !== null) {
      const walletId = getTransactionWalletId(origin);
      updatedSavings = updatedSavings.map(wallet => wallet.id === walletId
        ? { ...wallet, current_balance: wallet.current_balance + nextOriginAmount - origin.amount }
        : wallet);
    }

    const updatedDebts = debts.map(debt => debt.id === id ? updatedDebt : debt);
    const linkedTransactionIds = new Set([origin?.id, ...settlements.map(transaction => transaction.id)]);
    const updatedTransactions = transactions.map(transaction => {
      if (!linkedTransactionIds.has(transaction.id)) return transaction;
      if (transaction.id === origin?.id && origin && nextOriginAmount !== null) {
        return {
          ...transaction,
          debt_id: id,
          amount: nextOriginAmount,
          type: nextOriginAmount < 0 ? 'expense' as const : 'income' as const,
          description: getDebtOriginDescription(updatedDebt),
        };
      }
      return { ...transaction, debt_id: id };
    });
    setDebts(updatedDebts);
    setTransactions(updatedTransactions);
    setSavings(updatedSavings);

    if (isSupabaseConfigured() && supabase && userId) {
      try {
        const { error: debtError } = await client.from('debts').update({
          amount: finalAmount,
          person_name: personName,
          type,
          description: finalDescription
        }).eq('id', id).eq('user_id', userId);
        logDbError('edit debt', debtError);
        if (origin && nextOriginAmount !== null) {
          const updatedOrigin = updatedTransactions.find(transaction => transaction.id === origin.id);
          const { error: transactionError } = await client.from('transactions').update({
            debt_id: id,
            amount: nextOriginAmount,
            type: updatedOrigin?.type,
            description: updatedOrigin?.description,
          }).eq('id', origin.id).eq('user_id', userId);
          logDbError('edit linked debt transaction', transactionError);
          const unlinkedSettlementIds = settlements
            .filter(transaction => transaction.debt_id == null)
            .map(transaction => transaction.id);
          if (unlinkedSettlementIds.length > 0) {
            const { error: settlementError } = await client.from('transactions')
              .update({ debt_id: id }).in('id', unlinkedSettlementIds).eq('user_id', userId);
            logDbError('link existing debt settlements', settlementError);
          }
          const walletId = getTransactionWalletId(origin);
          const updatedWallet = updatedSavings.find(wallet => wallet.id === walletId);
          if (updatedWallet) {
            const { error: walletError } = await client.from('savings_vault')
              .update({ current_balance: updatedWallet.current_balance })
              .eq('id', walletId).eq('user_id', userId);
            logDbError('update wallet for debt edit', walletError);
          }
        }
      } catch (err) {
        console.error("Supabase edit debt error:", err);
      }
    }
    if (!origin) console.warn(`[MyWallet] No creation transaction found for debt ${id}; updated the trust ledger only.`);
    saveStateToLocal(cycles, updatedTransactions, updatedDebts, updatedSavings);
  };

  // Settle Debt (increases chosen wallet if they pay us back; decreases chosen wallet if we pay them)
  const settleDebt = async (debtId: string, settleAmount: number, source: 'hand' | 'bank' = 'hand') => {
    const debt = debts.find(d => d.id === debtId);
    if (!debt) return;

    const isLent = debt.amount > 0;
    const transAmount = isLent ? Math.abs(settleAmount) : -Math.abs(settleAmount);
    
    const settlementTransaction: Transaction = {
      id: crypto.randomUUID(), user_id: userId,
      debt_id: debt.id,
      cycle_id: activeCycle ? activeCycle.id : 'no-active-cycle',
      amount: transAmount,
      type: isLent ? 'income' : 'expense',
      category: 'Debt Settlement',
      description: `[${source === 'bank' ? 'Bank' : 'Hand'}] Settled Debt with ${debt.person_name}`,
      date: new Date().toISOString().split('T')[0],
      created_at: new Date().toISOString(),
    };

    const newDebtAmount = isLent ? debt.amount - Math.abs(settleAmount) : debt.amount + Math.abs(settleAmount);
    
    // Adjust selected wallet
    const walletId = source === 'bank' ? 'wallet-bank' : 'wallet-hand';
    const currentWalletObj = savings.find(s => s.id === walletId);
    const newWalletBalance = (currentWalletObj ? currentWalletObj.current_balance : 0) + transAmount;
    
    const updatedSavings = savings.map(s => s.id === walletId ? { ...s, current_balance: newWalletBalance } : s);
    setSavings(updatedSavings);

    let updatedDebts = [...debts];
    if (Math.abs(newDebtAmount) < 1) {
      updatedDebts = updatedDebts.filter(d => d.id !== debtId);
    } else {
      updatedDebts = updatedDebts.map(d => d.id === debtId ? { ...d, amount: newDebtAmount } : d);
    }

    const updatedTrans = [settlementTransaction, ...transactions];
    setDebts(updatedDebts);
    setTransactions(updatedTrans);

    if (isSupabaseConfigured() && supabase && userId) {
      try {
        if (Math.abs(newDebtAmount) < 1) {
          await client.from('debts').delete().eq('id', debtId).eq('user_id', userId);
        } else {
          await client.from('debts').update({ amount: newDebtAmount } as any).eq('id', debtId).eq('user_id', userId);
        }
        await client.from('savings_vault').update({ current_balance: newWalletBalance } as any).eq('id', walletId).eq('user_id', userId);
        await client.from('transactions').insert(settlementTransaction as any);
      } catch (err) {
        console.error("Supabase debt settlement failed:", err);
      }
    }

    saveStateToLocal(cycles, updatedTrans, updatedDebts, updatedSavings);
  };

  // Reconcile / Adjust cash in hand
  const reconcileCash = async (actualCash: number) => {
    const discrepancy = actualCash - handMoney;
    if (Math.abs(discrepancy) < 0.01) return;

    const newTransaction: Transaction = {
      id: crypto.randomUUID(), user_id: userId,
      cycle_id: activeCycle ? activeCycle.id : 'no-active-cycle',
      amount: discrepancy,
      type: discrepancy < 0 ? 'expense' : 'income',
      category: 'Adjustment',
      description: `System Adjustment (Discrepancy: ${discrepancy > 0 ? '+' : ''}Rs. ${discrepancy.toLocaleString()})`,
      date: new Date().toISOString().split('T')[0],
      created_at: new Date().toISOString(),
    };

    const updatedSavings = savings.map(s => s.id === 'wallet-hand' ? { ...s, current_balance: actualCash } : s);
    setSavings(updatedSavings);

    const updatedTrans = [newTransaction, ...transactions];
    setTransactions(updatedTrans);

    if (isSupabaseConfigured() && supabase && userId) {
      try {
        await client.from('savings_vault').update({ current_balance: actualCash } as any).eq('id', 'wallet-hand').eq('user_id', userId);
        await client.from('transactions').insert(newTransaction as any);
      } catch (err) {
        console.error("Supabase adjustment error:", err);
      }
    }

    saveStateToLocal(cycles, updatedTrans, debts, updatedSavings);
  };

  // Increment commuter transport logistics
  const incrementCommute = async (category: 'Travel (Colombo)' | 'Travel (Home)', cost: number) => {
    await addExpense(cost, `${category} ride`, category, new Date().toISOString().split('T')[0], 'hand');
  };

  // Decrement commuter logistics
  const decrementCommute = async (category: 'Travel (Colombo)' | 'Travel (Home)') => {
    const targetCycleId = activeCycle ? activeCycle.id : 'no-active-cycle';
    const commuteTrans = transactions.find(t => t.cycle_id === targetCycleId && t.category === category);
    if (commuteTrans) {
      const refundAmt = Math.abs(commuteTrans.amount);
      const currentHand = savings.find(s => s.id === 'wallet-hand');
      const newHandBalance = (currentHand ? currentHand.current_balance : 15000) + refundAmt;
      const updatedSavings = savings.map(s => s.id === 'wallet-hand' ? { ...s, current_balance: newHandBalance } : s);
      
      setSavings(updatedSavings);
      const updated = transactions.filter(t => t.id !== commuteTrans.id);
      setTransactions(updated);

      if (isSupabaseConfigured() && supabase && userId) {
        try {
          await client.from('transactions').delete().eq('id', commuteTrans.id).eq('user_id', userId);
          await client.from('savings_vault').update({ current_balance: newHandBalance } as any).eq('id', 'wallet-hand').eq('user_id', userId);
        } catch (err) {
          console.error("Supabase decrement commute failed:", err);
        }
      }

      saveStateToLocal(cycles, updated, debts, updatedSavings);
    }
  };

  // Deposit from Hand Money to a specific Saving bank goal
  const depositToSavings = async (bankId: string, amount: number) => {
    const bank = savings.find(s => s.id === bankId);
    if (!bank) return;

    const newBalance = bank.current_balance + amount;
    const newHandBalance = handMoney - amount;

    const updatedSavings = savings.map(s => {
      if (s.id === bankId) return { ...s, current_balance: newBalance };
      if (s.id === 'wallet-hand') return { ...s, current_balance: newHandBalance };
      return s;
    });
    setSavings(updatedSavings);

    const sweepTransaction: Transaction = {
      id: crypto.randomUUID(), user_id: userId,
      cycle_id: activeCycle ? activeCycle.id : 'no-active-cycle',
      amount: -Math.abs(amount),
      type: 'expense',
      category: 'Savings Sweep',
      description: `Sweep to ${bank.name}`,
      date: new Date().toISOString().split('T')[0],
      created_at: new Date().toISOString(),
    };

    const updatedTrans = [sweepTransaction, ...transactions];
    setTransactions(updatedTrans);

    if (isSupabaseConfigured() && supabase && userId) {
      try {
        await client.from('savings_vault').update({ current_balance: newBalance } as any).eq('id', bankId).eq('user_id', userId);
        await client.from('savings_vault').update({ current_balance: newHandBalance } as any).eq('id', 'wallet-hand').eq('user_id', userId);
        await client.from('transactions').insert(sweepTransaction as any);
      } catch (err) {
        console.error("Supabase savings sweep failed:", err);
      }
    }

    saveStateToLocal(cycles, updatedTrans, debts, updatedSavings);
  };

  // Close cycle rollover and sweep cash
  const closeActiveCycleAndSweep = async (
    sweepAmount: number,
    bankId: string,
    nextCycleIncome: number,
    nextCycleStart: string,
    nextCycleEnd: string
  ) => {
    let updatedSavings = [...savings];
    let updatedTransactions = [...transactions];

    if (sweepAmount > 0) {
      const bank = savings.find(s => s.id === bankId);
      if (bank) {
        const newBalance = bank.current_balance + sweepAmount;
        const newHandBalance = handMoney - sweepAmount;

        updatedSavings = savings.map(s => {
          if (s.id === bankId) return { ...s, current_balance: newBalance };
          if (s.id === 'wallet-hand') return { ...s, current_balance: newHandBalance };
          return s;
        });

        const sweepTransaction: Transaction = {
          id: crypto.randomUUID(), user_id: userId,
          cycle_id: activeCycle ? activeCycle.id : 'no-active-cycle',
          amount: -Math.abs(sweepAmount),
          type: 'expense',
          category: 'Savings Sweep',
          description: `Sweep to ${bank.name} (Close Cycle)`,
          date: new Date().toISOString().split('T')[0],
          created_at: new Date().toISOString(),
        };

        updatedTransactions = [sweepTransaction, ...transactions];

        if (isSupabaseConfigured() && supabase && userId) {
          try {
            await client.from('savings_vault').update({ current_balance: newBalance } as any).eq('id', bankId).eq('user_id', userId);
            await client.from('transactions').insert(sweepTransaction as any);
          } catch (e) {
            console.error("Supabase closeActiveCycleAndSweep error:", e);
          }
        }
      }
    }

    const newCycle: Cycle = {
      id: crypto.randomUUID(), user_id: userId,
      start_date: nextCycleStart,
      end_date: nextCycleEnd,
      income: nextCycleIncome,
      description: `Active Cycle ${nextCycleStart.split('-')[2]}/${nextCycleStart.split('-')[1]}`,
      created_at: new Date().toISOString(),
    };

    const finalHandBalance = updatedSavings.find(s => s.id === 'wallet-hand')?.current_balance ?? handMoney;

    const updatedCycles = [newCycle, ...cycles];

    if (isSupabaseConfigured() && supabase && userId) {
      try {
        await client.from('savings_vault').update({ current_balance: finalHandBalance } as any).eq('id', 'wallet-hand').eq('user_id', userId);
        await client.from('cycles').insert(newCycle as any);
      } catch (e) {
        console.error("Supabase cycle rollover savings_vault/cycle update error:", e);
      }
    }

    setSavings(updatedSavings);
    setTransactions(updatedTransactions);
    setCycles(updatedCycles);
    saveStateToLocal(updatedCycles, updatedTransactions, debts, updatedSavings);
  };

  // Update the active cycle budget.
  const updateActiveCycleIncome = async (amount: number) => {
    if (!activeCycle) return;

    const updatedCycles = cycles.map(c => c.id === activeCycle.id ? { ...c, income: amount } : c);
    setCycles(updatedCycles);

    if (isSupabaseConfigured() && supabase && userId) {
      try {
        await client.from('cycles').update({ income: amount } as any).eq('id', activeCycle.id).eq('user_id', userId);
      } catch (err) {
        console.error("Failed to update active cycle income in Supabase:", err);
      }
    }

    saveStateToLocal(updatedCycles, transactions, debts, savings);
  };

  // Edit/Adjust a transaction
  const editTransaction = async (
    id: string,
    amount: number,
    description: string,
    category: string,
    source: 'hand' | 'bank' | 'option'
  ) => {
    const origTrans = transactions.find(t => t.id === id);
    if (!origTrans) return;

    const origIsBank = origTrans.description.startsWith('[Bank]');
    const origIsOption = origTrans.description.startsWith('[Option]');
    const origSource: 'hand' | 'bank' | 'option' = origIsBank ? 'bank' : origIsOption ? 'option' : 'hand';
    const origAmount = Math.abs(origTrans.amount);

    let updatedSavings = [...savings];

    // Restore original wallet balance (for Income: subtract original; for Expense: add original)
    const origWalletId = origSource === 'bank' ? 'wallet-bank' : origSource === 'option' ? 'wallet-option' : 'wallet-hand';
    const origWalletObj = savings.find(s => s.id === origWalletId);
    if (origWalletObj) {
      const multiplier = origTrans.type === 'income' ? -1 : 1;
      const restoredVal = origWalletObj.current_balance + (origAmount * multiplier);
      updatedSavings = updatedSavings.map(s => s.id === origWalletId ? { ...s, current_balance: restoredVal } : s);
    }

    // Charge the new wallet balance (for Income: add new; for Expense: subtract new)
    const newWalletId = source === 'bank' ? 'wallet-bank' : source === 'option' ? 'wallet-option' : 'wallet-hand';
    const newWalletObj = updatedSavings.find(s => s.id === newWalletId);
    if (newWalletObj) {
      const multiplier = origTrans.type === 'income' ? 1 : -1;
      const chargedVal = newWalletObj.current_balance + (amount * multiplier);
      updatedSavings = updatedSavings.map(s => s.id === newWalletId ? { ...s, current_balance: chargedVal } : s);
    }

    // Clean description prefixes
    let cleanDesc = description;
    if (cleanDesc.startsWith('[Bank]')) cleanDesc = cleanDesc.replace('[Bank]', '').trim();
    if (cleanDesc.startsWith('[Hand]')) cleanDesc = cleanDesc.replace('[Hand]', '').trim();
    if (cleanDesc.startsWith('[Option]')) cleanDesc = cleanDesc.replace('[Option]', '').trim();
    cleanDesc = cleanDesc.replace('[DayCycle]', '').trim();
    const keepInDayCycle = origTrans.description.includes('[DayCycle]');
    const sourceLabel = source === 'bank' ? 'Bank' : source === 'option' ? 'Option' : 'Hand';
    const finalDescription = `[${sourceLabel}]${keepInDayCycle ? ' [DayCycle]' : ''} ${cleanDesc}`;
    const finalCategory = origTrans.category === 'Debt' || origTrans.category === 'Debt Settlement'
      ? origTrans.category
      : category as Transaction['category'];
    const finalAmount = origTrans.type === 'income' ? Math.abs(amount) : -Math.abs(amount);
    let updatedDebts = [...debts];
    const linkedDebtTransactionIds = new Set<string>();
    let updatedTransaction: Transaction = {
      ...origTrans,
      amount: finalAmount,
      description: finalDescription,
      category: finalCategory,
    };

    if (origTrans.category === 'Debt' || origTrans.category === 'Debt Settlement') {
      const currentDebt = origTrans.debt_id
        ? debts.find(debt => debt.id === origTrans.debt_id)
        : origTrans.category === 'Debt'
          ? debts.find(debt => findDebtOriginTransaction(debt, transactions)?.id === origTrans.id)
          : (() => {
              const origin = findDebtOriginForSettlement(origTrans, transactions);
              return origin
                ? debts.find(debt => findDebtOriginTransaction(debt, transactions)?.id === origin.id)
                : undefined;
            })();

      if (currentDebt) {
        const origin = origTrans.category === 'Debt'
          ? origTrans
          : findDebtOriginTransaction(currentDebt, transactions);
        const settlements = getSettlementTransactions(currentDebt, origin, transactions);
        const debtId = currentDebt.id;
        updatedTransaction = { ...updatedTransaction, debt_id: debtId };

        if (origTrans.category === 'Debt') {
          const outstanding = -(finalAmount + settlements.reduce((total, item) => total + item.amount, 0));
          const nextDebt = { ...currentDebt, amount: outstanding, type: outstanding > 0 ? 'lent' as const : 'borrowed' as const };
          updatedDebts = Math.abs(outstanding) < 1
            ? updatedDebts.filter(debt => debt.id !== debtId)
            : updatedDebts.map(debt => debt.id === debtId ? nextDebt : debt);
          const debtNote = (currentDebt.description || '').replace(/^\[(Bank|Hand)\]\s*/, '');
          const sourceDescription = `[${sourceLabel}]${debtNote ? ` ${debtNote}` : ''}`;
          if (updatedDebts.some(debt => debt.id === debtId)) {
            updatedDebts = updatedDebts.map(debt => debt.id === debtId
              ? { ...debt, description: sourceDescription }
              : debt);
          }
        } else if (origin) {
          const linkedIds = new Set([origTrans.id, ...settlements.map(item => item.id)]);
          const settlementTotal = transactions
            .filter(item => item.category === 'Debt Settlement' && linkedIds.has(item.id))
            .reduce((total, item) => total + (item.id === origTrans.id ? finalAmount : item.amount), 0);
          const outstanding = -(origin.amount + settlementTotal);
          if (Math.abs(outstanding) < 1) {
            updatedDebts = updatedDebts.filter(debt => debt.id !== debtId);
          } else {
            const nextDebt = { ...currentDebt, amount: outstanding, type: outstanding > 0 ? 'lent' as const : 'borrowed' as const };
            updatedDebts = updatedDebts.map(debt => debt.id === debtId ? nextDebt : debt);
          }
        }

        const linkedIds = new Set([
          origTrans.id,
          origin?.id,
          ...settlements.map(item => item.id),
        ]);
        linkedIds.forEach(transactionId => {
          if (transactionId) linkedDebtTransactionIds.add(transactionId);
        });
      } else if (origTrans.category === 'Debt Settlement') {
        const origin = findDebtOriginForSettlement(origTrans, transactions);
        if (origin) {
          const debtId = origTrans.debt_id ?? origin.debt_id ?? origin.id;
          updatedTransaction = { ...updatedTransaction, debt_id: debtId };
          const fallbackDebt = getDebtFromOrigin(
            origin,
            origin.type === 'expense' ? Math.abs(origin.amount) : -Math.abs(origin.amount),
            debtId,
          );
          const settlements = fallbackDebt
            ? getSettlementTransactions(fallbackDebt, origin, transactions)
            : [];
          const settlementTotal = settlements.reduce((total, transaction) =>
            total + (transaction.id === origTrans.id ? finalAmount : transaction.amount), 0);
          const outstanding = -(origin.amount + settlementTotal);
          if (Math.abs(outstanding) >= 1) {
            const restoredDebt = getDebtFromOrigin(origin, outstanding, debtId);
            if (restoredDebt) updatedDebts = [restoredDebt, ...updatedDebts];
          }
          linkedDebtTransactionIds.add(origin.id);
          settlements.forEach(transaction => linkedDebtTransactionIds.add(transaction.id));
        }
      } else if (origTrans.category === 'Debt' && origTrans.debt_id) {
        const settlements = transactions.filter(transaction =>
          transaction.category === 'Debt Settlement' && transaction.debt_id === origTrans.debt_id
        );
        const outstanding = -(finalAmount + settlements.reduce((total, transaction) => total + transaction.amount, 0));
        if (Math.abs(outstanding) >= 1) {
          const restoredDebt = getDebtFromOrigin(origTrans, outstanding, origTrans.debt_id);
          if (restoredDebt) updatedDebts = [restoredDebt, ...updatedDebts];
        }
        linkedDebtTransactionIds.add(origTrans.id);
        settlements.forEach(transaction => linkedDebtTransactionIds.add(transaction.id));
      }
    }

    const updatedTrans = transactions.map(transaction => {
      if (transaction.id === origTrans.id) return updatedTransaction;
      if (linkedDebtTransactionIds.has(transaction.id)) {
        return { ...transaction, debt_id: updatedTransaction.debt_id };
      }
      return transaction;
    });
    setSavings(updatedSavings);
    setTransactions(updatedTrans);
    setDebts(updatedDebts);

    if (isSupabaseConfigured() && supabase && userId) {
      try {
        const origWalletVal = updatedSavings.find(s => s.id === origWalletId)?.current_balance || 0;
        const newWalletVal = updatedSavings.find(s => s.id === newWalletId)?.current_balance || 0;

        await client.from('savings_vault').update({ current_balance: origWalletVal }).eq('id', origWalletId).eq('user_id', userId);
        if (origWalletId !== newWalletId) {
          await client.from('savings_vault').update({ current_balance: newWalletVal }).eq('id', newWalletId).eq('user_id', userId);
        }
        const { error: transactionError } = await client.from('transactions').update({
          amount: finalAmount,
          description: finalDescription,
          category: finalCategory,
          debt_id: updatedTransaction.debt_id ?? null,
        }).eq('id', id).eq('user_id', userId);
        logDbError('edit transaction', transactionError);
        const linkedIds = [...linkedDebtTransactionIds].filter(transactionId => transactionId !== id);
        if (linkedIds.length > 0 && updatedTransaction.debt_id) {
          const { error: linkedError } = await client.from('transactions')
            .update({ debt_id: updatedTransaction.debt_id }).in('id', linkedIds).eq('user_id', userId);
          logDbError('link related debt transactions', linkedError);
        }
        const linkedDebt = updatedDebts.find(debt => debt.id === updatedTransaction.debt_id);
        if (linkedDebt) {
          const { error: debtError } = await client.from('debts').upsert({
            amount: linkedDebt.amount,
            type: linkedDebt.type,
            description: linkedDebt.description,
            id: linkedDebt.id,
            person_name: linkedDebt.person_name,
            created_at: linkedDebt.created_at,
            user_id: userId,
          });
          logDbError('update linked debt from transaction edit', debtError);
        } else if (updatedTransaction.debt_id) {
          const { error: debtError } = await client.from('debts').delete()
            .eq('id', updatedTransaction.debt_id).eq('user_id', userId);
          logDbError('remove settled debt after transaction edit', debtError);
        }
      } catch (err) {
        console.error("Supabase editTransaction error:", err);
      }
    }

    saveStateToLocal(cycles, updatedTrans, updatedDebts, updatedSavings);
  };

  // Delete a transaction and reverse its financial impact
  const deleteTransaction = async (id: string) => {
    const tx = transactions.find(t => t.id === id);
    if (!tx) return;

    let updatedSavings = [...savings];
    const amountAbs = Math.abs(tx.amount);

    if (tx.type === 'income') {
      // Deleting an Income subtracts the amount from the correct wallet depending on description prefix
      const isHand = tx.description.includes('[Hand]');
      const isOption = tx.description.includes('[Option]');
      const walletId = isHand ? 'wallet-hand' : isOption ? 'wallet-option' : 'wallet-bank';
      const wallet = savings.find(s => s.id === walletId);
      if (wallet) {
        const newBalance = wallet.current_balance - amountAbs;
        updatedSavings = updatedSavings.map(s => s.id === walletId ? { ...s, current_balance: newBalance } : s);
        
        if (isSupabaseConfigured() && supabase && userId) {
          try {
            await client.from('savings_vault').update({ current_balance: newBalance } as any).eq('id', walletId).eq('user_id', userId);
          } catch (err) {
            console.error(`Failed to update ${walletId} balance on income delete in Supabase:`, err);
          }
        }
      }
    } else if (tx.type === 'expense') {
      if (tx.category === 'Savings Sweep') {
        // Sweep transaction: refund Hand Cash, deduct from target savings bank
        const match = tx.description.match(/Sweep to (.+?) \(Close Cycle\)/);
        const targetBankName = match ? match[1] : '';
        const targetBank = savings.find(s => s.name === targetBankName);
        const hand = savings.find(s => s.id === 'wallet-hand');
        
        if (hand) {
          const newHandBalance = hand.current_balance + amountAbs;
          updatedSavings = updatedSavings.map(s => s.id === 'wallet-hand' ? { ...s, current_balance: newHandBalance } : s);
          
          if (isSupabaseConfigured() && supabase && userId) {
            try {
              await client.from('savings_vault').update({ current_balance: newHandBalance } as any).eq('id', 'wallet-hand').eq('user_id', userId);
            } catch (err) {
              console.error("Failed to update hand balance on sweep delete in Supabase:", err);
            }
          }
        }
        
        if (targetBank) {
          const newTargetBalance = targetBank.current_balance - amountAbs;
          updatedSavings = updatedSavings.map(s => s.id === targetBank.id ? { ...s, current_balance: newTargetBalance } : s);
          
          if (isSupabaseConfigured() && supabase && userId) {
            try {
              await client.from('savings_vault').update({ current_balance: newTargetBalance } as any).eq('id', targetBank.id).eq('user_id', userId);
            } catch (err) {
              console.error("Failed to update target bank balance on sweep delete in Supabase:", err);
            }
          }
        }
      } else if (tx.description.includes('[Withdrawal]') || tx.description.includes('Withdrawal')) {
        // Withdrawal: refunds Bank Assets, deducts from Hand Cash
        const bank = savings.find(s => s.id === 'wallet-bank');
        const hand = savings.find(s => s.id === 'wallet-hand');
        
        const newBankBalance = bank ? bank.current_balance + amountAbs : 0;
        const newHandBalance = hand ? hand.current_balance - amountAbs : 0;
        
        updatedSavings = updatedSavings.map(s => {
          if (s.id === 'wallet-bank') return { ...s, current_balance: newBankBalance };
          if (s.id === 'wallet-hand') return { ...s, current_balance: newHandBalance };
          return s;
        });
        
        if (isSupabaseConfigured() && supabase && userId) {
          try {
            await client.from('savings_vault').update({ current_balance: newBankBalance } as any).eq('id', 'wallet-bank').eq('user_id', userId);
            await client.from('savings_vault').update({ current_balance: newHandBalance } as any).eq('id', 'wallet-hand').eq('user_id', userId);
          } catch (err) {
            console.error("Failed to update balances on withdrawal delete in Supabase:", err);
          }
        }
      } else {
        // Normal expense
        const isBank = tx.description.includes('[Bank]');
        const walletId = isBank ? 'wallet-bank' : 'wallet-hand';
        const wallet = savings.find(s => s.id === walletId);
        
        if (wallet) {
          const newBalance = wallet.current_balance + amountAbs;
          updatedSavings = updatedSavings.map(s => s.id === walletId ? { ...s, current_balance: newBalance } : s);
          
          if (isSupabaseConfigured() && supabase && userId) {
            try {
              await client.from('savings_vault').update({ current_balance: newBalance } as any).eq('id', walletId).eq('user_id', userId);
            } catch (err) {
              console.error("Failed to update wallet balance on expense delete in Supabase:", err);
            }
          }
        }
      }
    }

    let updatedDebts = [...debts];
    let debtIdToSync = tx.debt_id;
    const linkedDebtTransactionIds = new Set<string>();
    if (tx.category === 'Debt') {
      const relatedDebt = tx.debt_id
        ? updatedDebts.find(debt => debt.id === tx.debt_id)
        : updatedDebts.find(debt => findDebtOriginTransaction(debt, transactions)?.id === tx.id);
      if (relatedDebt) {
        debtIdToSync = relatedDebt.id;
        updatedDebts = updatedDebts.filter(debt => debt.id !== relatedDebt.id);
      }
    } else if (tx.category === 'Debt Settlement') {
      const matchedOrigin = findDebtOriginForSettlement(tx, transactions);
      const relatedDebt = tx.debt_id
        ? updatedDebts.find(debt => debt.id === tx.debt_id)
        : matchedOrigin
          ? updatedDebts.find(debt => findDebtOriginTransaction(debt, transactions)?.id === matchedOrigin.id)
          : undefined;
      const origin = relatedDebt
        ? findDebtOriginTransaction(relatedDebt, transactions)
        : matchedOrigin;
      if (origin) {
        debtIdToSync = relatedDebt?.id ?? tx.debt_id ?? origin.debt_id ?? origin.id;
        const remainingTransactions = transactions.filter(transaction => transaction.id !== tx.id);
        const fallbackDebt = relatedDebt ?? getDebtFromOrigin(
          origin,
          origin.type === 'expense' ? Math.abs(origin.amount) : -Math.abs(origin.amount),
          debtIdToSync,
        );
        const settlements = fallbackDebt
          ? getSettlementTransactions(fallbackDebt, origin, remainingTransactions)
          : [];
        linkedDebtTransactionIds.add(origin.id);
        settlements.forEach(transaction => linkedDebtTransactionIds.add(transaction.id));
        const restoredAmount = -(origin.amount + settlements.reduce((total, transaction) => total + transaction.amount, 0));
        if (Math.abs(restoredAmount) < 1) {
          updatedDebts = updatedDebts.filter(debt => debt.id !== debtIdToSync);
        } else {
          const restoredDebt = relatedDebt
            ? {
                ...relatedDebt,
                amount: restoredAmount,
                type: restoredAmount > 0 ? 'lent' as const : 'borrowed' as const,
              }
            : getDebtFromOrigin(origin, restoredAmount, debtIdToSync);
          if (restoredDebt) {
            updatedDebts = [
              restoredDebt,
              ...updatedDebts.filter(debt => debt.id !== restoredDebt.id),
            ];
          }
        }
      } else if (relatedDebt) {
        const restoredAmount = relatedDebt.amount + tx.amount;
        updatedDebts = Math.abs(restoredAmount) < 1
          ? updatedDebts.filter(debt => debt.id !== relatedDebt.id)
          : updatedDebts.map(debt => debt.id === relatedDebt.id
              ? { ...debt, amount: restoredAmount, type: restoredAmount > 0 ? 'lent' : 'borrowed' }
              : debt);
        debtIdToSync = relatedDebt.id;
      }
    }

    const updatedTransactions = transactions
      .filter(transaction => transaction.id !== id)
      .map(transaction => linkedDebtTransactionIds.has(transaction.id) && debtIdToSync
        ? { ...transaction, debt_id: debtIdToSync }
        : transaction);
    setSavings(updatedSavings);
    setTransactions(updatedTransactions);
    setDebts(updatedDebts);

    if (isSupabaseConfigured() && supabase && userId) {
      try {
        const { error: transactionError } = await client.from('transactions').delete().eq('id', id).eq('user_id', userId);
        logDbError('delete transaction', transactionError);
        const linkedIds = [...linkedDebtTransactionIds];
        if (linkedIds.length > 0 && debtIdToSync) {
          const { error: linkError } = await client.from('transactions')
            .update({ debt_id: debtIdToSync }).in('id', linkedIds).eq('user_id', userId);
          logDbError('link remaining debt transactions', linkError);
        }
        if (tx.category === 'Debt' && debtIdToSync) {
          const { error: debtError } = await client.from('debts').delete()
            .eq('id', debtIdToSync).eq('user_id', userId);
          logDbError('remove trust ledger for deleted transaction', debtError);
        } else if (tx.category === 'Debt Settlement' && debtIdToSync) {
          const restoredDebt = updatedDebts.find(debt => debt.id === debtIdToSync);
          if (restoredDebt) {
            const { error: debtError } = await client.from('debts').upsert({
              ...restoredDebt,
              user_id: userId,
            });
            logDbError('restore trust ledger after settlement deletion', debtError);
          }
        }
      } catch (err) {
        console.error("Failed to delete transaction from Supabase:", err);
      }
    }

    saveStateToLocal(cycles, updatedTransactions, updatedDebts, updatedSavings);
  };

  const resumePreviousCycle = async (currentId: string, previousId: string, includeIncome: boolean) => {
    const [current, previous, ...older] = cycles;
    if (current?.id !== currentId || previous?.id !== previousId) {
      throw new Error('Your cycles changed. Refresh and try again.');
    }

    const deductions = JSON.parse(localStorage.getItem('vault_day_cycle_quick_deductions') ?? '[]') as { cycleId: string }[];
    const updatedDeductions = deductions.map(item => item.cycleId === currentId ? { ...item, cycleId: previousId } : item);
    if (supabase) {
      if (!userId) throw new Error('Sign in before resuming a cycle.');
      const { error } = await supabase.rpc('resume_previous_cycle', {
        current_id: currentId,
        previous_id: previousId,
        include_income: includeIncome,
      });
      if (error) throw new Error(error.message);
    }

    const updatedCycles = [{
      ...previous,
      end_date: previous.end_date > current.end_date ? previous.end_date : current.end_date,
      income: previous.income + (includeIncome ? current.income : 0),
    }, ...older];
    const updatedTransactions = transactions.map(item => item.cycle_id === currentId ? { ...item, cycle_id: previousId } : item);
    localStorage.setItem('vault_day_cycle_quick_deductions', JSON.stringify(updatedDeductions));
    saveStateToLocal(updatedCycles, updatedTransactions, debts, savings);
    setCycles(updatedCycles);
    setTransactions(updatedTransactions);
  };

  // Master Reset
  const resetToMocks = async () => {
    if (typeof window === 'undefined') return;

    localStorage.removeItem('vault_cycles');
    localStorage.removeItem('vault_transactions');
    localStorage.removeItem('vault_debts');
    localStorage.removeItem('vault_savings');
    localStorage.removeItem('vault_historical_months');

    if (isSupabaseConfigured() && supabase && userId) {
      try {
        setLoading(true);
        await client.from('transactions').delete().eq('user_id', userId);
        await client.from('cycles').delete().eq('user_id', userId);
        await client.from('debts').delete().eq('user_id', userId);
        await client.from('savings_vault').delete().eq('user_id', userId);

        await client.from('cycles').insert(MOCK_CYCLES);
        await client.from('transactions').insert(MOCK_TRANSACTIONS);
        await client.from('debts').insert(MOCK_DEBTS);
        await client.from('savings_vault').insert(MOCK_SAVINGS.map(s => ({ ...s, user_id: userId })));

        setCycles(MOCK_CYCLES);
        setTransactions(MOCK_TRANSACTIONS);
        setDebts(MOCK_DEBTS);
        setSavings(MOCK_SAVINGS);
        setHistoricalMonths(MOCK_HISTORICAL_MONTHS);
      } catch (err) {
        console.error("Supabase resetToMocks failed:", err);
      } finally {
        setLoading(false);
      }
    } else {
      loadFromLocalStorage();
    }
  };

  return (
    <WalletContext.Provider value={{
      cycles,
      transactions,
      debts,
      savings,
      historicalMonths,
      loading,
      activeCycle,
      expectedLiquidBalance,
      netWorth,
      bankMoney,
      handMoney,
      savingMoney,
      optionMoney,
      updateWalletBalance,
      addExpense,
      addIncome,
      addWithdrawal,
      addDebt,
      settleDebt,
      deleteDebt,
      editDebt,
      reconcileCash,
      incrementCommute,
      decrementCommute,
      depositToSavings,
      closeActiveCycleAndSweep,
      updateActiveCycleIncome,
      editTransaction,
      deleteTransaction,
      resetToMocks,
      resumePreviousCycle,
    }}>
      {children}
    </WalletContext.Provider>
  );
};

export const useWallet = () => {
  const context = useContext(WalletContext);
  if (context === undefined) {
    throw new Error('useWallet must be used within a WalletProvider');
  }
  return context;
};
