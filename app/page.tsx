'use client';

import React, { useState, useEffect, useRef } from 'react';
import { useRouter } from 'next/navigation';
import { useWallet } from '../context/WalletContext';
import FABModal from '../components/FABModal';
import Header from '../components/Header';
import { supabase } from '../lib/supabase';
import { Transaction, Debt } from '../supabase-types';
import { AnimatePresence, motion } from 'framer-motion';
import { 
  Wallet, 
  ArrowUpRight, 
  ArrowDownLeft, 
  MapPin, 
  Landmark, 
  Printer, 
  RefreshCw, 
  User, 
  ChevronDown, 
  ChevronUp, 
  Coins, 
  Info,
  Calendar,
  Sparkles,
  TrendingUp,
  AlertTriangle,
  FileText,
  TrendingDown,
  CheckCircle,
  Pencil,
  Plus,
  Minus,
  Check,
  Edit3,
  X,
  Trash2,
  Eye,
  EyeOff,
  Coffee,
  Car,
  Home,
  Zap,
  ShoppingBag,
  CreditCard,
  Building2
} from 'lucide-react';

export default function Dashboard() {
  const {
    activeCycle,
    cycles,
    transactions,
    debts,
    savings,
    historicalMonths,
    loading,
    netWorth,
    bankMoney,
    handMoney,
    savingMoney,
    optionMoney,
    updateWalletBalance,
    addExpense,
    addIncome,
    addWithdrawal,
    incrementCommute,
    decrementCommute,
    settleDebt,
    depositToSavings,
    closeActiveCycleAndSweep,
    updateActiveCycleIncome,
    editTransaction,
    deleteTransaction,
    editDebt,
    deleteDebt
  } = useWallet();

  const router = useRouter();
  const [showDebtHistory, setShowDebtHistory] = useState(true);

  useEffect(() => {
    if (!supabase) return;

    supabase.auth.getSession().then(({ data }) => {
      if (!data.session) router.replace('/sign-in');
      else setShowDebtHistory(data.session.user.user_metadata?.show_debt_history !== false);
    });

    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, session) => {
      if (!session) router.replace('/sign-in');
      else setShowDebtHistory(session.user.user_metadata?.show_debt_history !== false);
    });

    return () => subscription.unsubscribe();
  }, [router]);

  // Calculate total outstanding debts for Bank and Hand Money
  // Lent = positive, Borrowed = negative
  const bankDebtsTotal = debts
    .filter(d => d.description?.startsWith('[Bank]'))
    .reduce((sum, d) => sum + d.amount, 0);

  const handDebtsTotal = debts
    .filter(d => !d.description?.startsWith('[Bank]')) // everything else defaults to hand
    .reduce((sum, d) => sum + d.amount, 0);

  // Active view tab state (for mobile viewport tab rendering)
  const [activeMobileTab, setActiveMobileTab] = useState<number>(1); // Default to Today Ledger (Tab 2)

  // Local interaction states
  const [settlingDebtId, setSettlingDebtId] = useState<string | null>(null);
  const [settleAmount, setSettleAmount] = useState('');
  const [settleSource, setSettleSource] = useState<'hand' | 'bank'>('hand');
  
  const [payingOutflowId, setPayingOutflowId] = useState<string | null>(null);
  const [outflowSource, setOutflowSource] = useState<'hand' | 'bank'>('bank');

  const [sweepingBankId, setSweepingBankId] = useState<string | null>(null);
  const [sweepAmount, setSweepAmount] = useState('');

  // Notebook scratchpad state
  const [notebookText, setNotebookText] = useState(() => {
    if (typeof window !== 'undefined') {
      return localStorage.getItem('vault_notebook') || '';
    }
    return '';
  });
  const [isSavingNotebook, setIsSavingNotebook] = useState(false);

  useEffect(() => {
    if (typeof window !== 'undefined') {
      localStorage.setItem('vault_notebook', notebookText);
      setIsSavingNotebook(true);
      const timer = setTimeout(() => setIsSavingNotebook(false), 500);
      return () => clearTimeout(timer);
    }
  }, [notebookText]);

  const [copiedNotebook, setCopiedNotebook] = useState(false);

  const handleCopyNotebook = () => {
    if (typeof window !== 'undefined' && navigator.clipboard) {
      navigator.clipboard.writeText(notebookText);
      setCopiedNotebook(true);
      setTimeout(() => setCopiedNotebook(false), 1500);
    }
  };

  const handleClearNotebook = () => {
    if (confirm("Are you sure you want to clear the notebook?")) {
      setNotebookText('');
    }
  };

  const handleAddNotebookTag = (tag: string) => {
    const textarea = document.getElementById('vault-notebook-textarea') as HTMLTextAreaElement;
    if (textarea) {
      const start = textarea.selectionStart;
      const end = textarea.selectionEnd;
      const text = textarea.value;
      const before = text.substring(0, start);
      const after = text.substring(end);
      const insert = (start > 0 && text[start - 1] !== '\n') ? ` ${tag}` : tag;
      const newText = before + insert + after;
      setNotebookText(newText);
      
      setTimeout(() => {
        textarea.focus();
        textarea.selectionStart = textarea.selectionEnd = start + insert.length;
      }, 50);
    } else {
      setNotebookText(prev => prev + (prev.length > 0 ? ' ' : '') + tag);
    }
  };

  // Day Cycle closing simulation state
  const [closeoutSweepAmount, setCloseoutSweepAmount] = useState('');
  const [closeoutSweepBank, setCloseoutSweepBank] = useState('');
  const [nextCycleIncomeInput, setNextCycleIncomeInput] = useState('10000');
  const [nextCycleStartInput, setNextCycleStartInput] = useState(() => {
    const today = new Date();
    const year = today.getFullYear();
    const month = String(today.getMonth() + 1).padStart(2, '0');
    const day = String(today.getDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
  });

  interface QuickCycleDeduction {
    id: string;
    cycleId: string;
    date: string;
    amount: number;
    description?: string;
    mode?: 'quick' | 'custom';
  }

  const [quickDeductionAmount, setQuickDeductionAmount] = useState('1000');
  const [customQuickDeduction, setCustomQuickDeduction] = useState(false);
  const [customQuickAmount, setCustomQuickAmount] = useState('');
  const [customQuickDescription, setCustomQuickDescription] = useState('');
  const [editingQuickIndex, setEditingQuickIndex] = useState<number | null>(null);
  const [editQuickAmount, setEditQuickAmount] = useState('');
  const [editQuickDescription, setEditQuickDescription] = useState('');
  const [quickLedgerSyncReady, setQuickLedgerSyncReady] = useState(false);
  const [quickDeductionLedger, setQuickDeductionLedger] = useState<QuickCycleDeduction[]>(() => {
    if (typeof window === 'undefined') return [];
    try {
      return (JSON.parse(localStorage.getItem('vault_day_cycle_quick_deductions') || '[]') as Partial<QuickCycleDeduction>[])
        .map(item => ({ ...item, id: item.id || crypto.randomUUID() })) as QuickCycleDeduction[];
    } catch {
      return [];
    }
  });

  useEffect(() => {
    const supabaseClient = supabase;
    if (!supabaseClient) {
      setQuickLedgerSyncReady(true);
      return;
    }

    let cancelled = false;
    const loadQuickDeductions = async () => {
      const { data: sessionData } = await supabaseClient.auth.getSession();
      const userId = sessionData.session?.user.id;
      if (!userId) {
        if (!cancelled) setQuickLedgerSyncReady(true);
        return;
      }

      const { data, error } = await supabaseClient
        .from('day_cycle_deductions')
        .select('id, cycle_id, date, amount, description, mode')
        .eq('user_id', userId);
      if (error) {
        console.error('[MyWallet DB] load day cycle deductions:', error.message);
        if (!cancelled) setQuickLedgerSyncReady(true);
        return;
      }

      if (cancelled) return;
      const localItems = quickDeductionLedger;
      const remoteItems: QuickCycleDeduction[] = (data || []).map((item: any) => ({
        id: item.id,
        cycleId: item.cycle_id,
        date: item.date,
        amount: Number(item.amount),
        description: item.description || undefined,
        mode: item.mode,
      }));
      const byId = new Map(remoteItems.map(item => [item.id, item]));
      localItems.forEach(item => {
        if (!byId.has(item.id)) byId.set(item.id, item);
      });
      setQuickDeductionLedger(Array.from(byId.values()));
      setQuickLedgerSyncReady(true);
    };

    void loadQuickDeductions();
    return () => { cancelled = true; };
  }, []);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    localStorage.setItem('vault_day_cycle_quick_deductions', JSON.stringify(quickDeductionLedger));
    const supabaseClient = supabase;
    if (!quickLedgerSyncReady || !supabaseClient) return;

    void (async () => {
      const { data: sessionData } = await supabaseClient.auth.getSession();
      const userId = sessionData.session?.user.id;
      if (!userId || quickDeductionLedger.length === 0) return;
      const rows = quickDeductionLedger.map(item => ({
        id: item.id,
        user_id: userId,
        cycle_id: item.cycleId,
        date: item.date,
        amount: item.amount,
        description: item.description || null,
        mode: item.mode || 'quick',
      }));
      const { error } = await supabaseClient.from('day_cycle_deductions').upsert(rows, { onConflict: 'id' });
      if (error) console.error('[MyWallet DB] save day cycle deductions:', error.message);
    })();
  }, [quickDeductionLedger, quickLedgerSyncReady]);

  // Expanded monthly accordion states (stores expanded status per monthYear string)
  const [expandedMonths, setExpandedMonths] = useState<{ [key: string]: boolean }>({});

  useEffect(() => {
    const todayLabel = new Date().toLocaleString('default', { month: 'long', year: 'numeric' });
    setExpandedMonths({ [todayLabel]: true });
  }, []);

  // Statement PDF printing state
  const [printStatementMonth, setPrintStatementMonth] = useState<{ name: string; prefix: string } | null>(null);
  const [openSwipeId, setOpenSwipeId] = useState<string | null>(null);
  const swipeStart = useRef<{ pointerId: number; rowId: string; x: number; y: number } | null>(null);

  // 4 Wallets Edit Mode state
  const [editingWalletId, setEditingWalletId] = useState<string | null>(null);
  const [editingWalletValue, setEditingWalletValue] = useState('');

  // Active Cycle Income Edit Mode state
  const [editingCycleIncome, setEditingCycleIncome] = useState(false);
  const [cycleIncomeValue, setCycleIncomeValue] = useState('');

  // Active Cycle Daily spent accordions expand/collapse state
  const [expandedCycleDates, setExpandedCycleDates] = useState<{ [key: string]: boolean }>({});
  const toggleCycleDate = (date: string) => {
    setExpandedCycleDates(prev => ({ ...prev, [date]: !prev[date] }));
  };

  // Binary theme switcher state ('light' | 'dark')
  const [theme, setTheme] = useState<'light' | 'dark'>(() => {
    if (typeof window !== 'undefined') {
      const saved = localStorage.getItem('vault_theme');
      return (saved as 'light' | 'dark') || 'light';
    }
    return 'light';
  });

  useEffect(() => {
    if (typeof window !== 'undefined') {
      document.documentElement.classList.remove('theme-light', 'theme-dark', 'dark');
      document.documentElement.classList.add(`theme-${theme}`);
      if (theme === 'dark') {
        document.documentElement.classList.add('dark');
      }
      localStorage.setItem('vault_theme', theme);
    }
  }, [theme]);

  // Privacy blurring state (default to true / blurred)
  const [isBlurred, setIsBlurred] = useState<boolean>(() => {
    if (typeof window !== 'undefined') {
      const saved = localStorage.getItem('vault_blurred');
      return saved === null ? true : saved === 'true';
    }
    return true;
  });

  useEffect(() => {
    localStorage.setItem('vault_blurred', isBlurred ? 'true' : 'false');
  }, [isBlurred]);

  // Helper to format date in user's local YYYY-MM-DD
  const getLocalDateString = (d: Date = new Date()) => {
    const year = d.getFullYear();
    const month = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
  };

  const handleDeleteTransaction = async (id: string) => {
    if (confirm("Are you sure you want to delete this transaction? This will reverse its financial impact on the respective wallet.")) {
      await deleteTransaction(id);
    }
  };

  interface FixedOutflow {
    id: string;
    title: string;
    amount: number;
    status: string;
  }

  // Fixed Outflows Local State (Synchronized to LocalStorage)
  const [outflows, setOutflows] = useState<FixedOutflow[]>(() => {
    if (typeof window !== 'undefined') {
      const saved = localStorage.getItem('vault_fixed_outflows');
      if (saved) return JSON.parse(saved);
    }
    return [
      { id: 'rent', title: 'Room Rent', amount: 45000, status: 'Pending' },
      { id: 'elec', title: 'Electricity Bill', amount: 8200, status: 'Pending' }
    ];
  });

  // Save fixed outflows to local storage
  useEffect(() => {
    if (typeof window !== 'undefined') {
      localStorage.setItem('vault_fixed_outflows', JSON.stringify(outflows));
    }
  }, [outflows]);

  // Sync simulator inputs on activeCycle/handMoney/savings changes
  useEffect(() => {
    if (activeCycle) {
      setNextCycleIncomeInput(activeCycle.income.toString());
    }
  }, [activeCycle]);

  useEffect(() => {
    setCloseoutSweepAmount(Math.max(0, handMoney).toFixed(0));
  }, [handMoney]);

  useEffect(() => {
    const firstSaving = savings.find(s => s.id !== 'wallet-bank' && s.id !== 'wallet-hand' && s.id !== 'wallet-option');
    if (firstSaving && !closeoutSweepBank) {
      setCloseoutSweepBank(firstSaving.id);
    }
  }, [savings, closeoutSweepBank]);

  // Transaction Edit Modal state
  const [editingTransaction, setEditingTransaction] = useState<Transaction | null>(null);
  const [editAmount, setEditAmount] = useState('');
  const [editDescription, setEditDescription] = useState('');
  const [editCategory, setEditCategory] = useState('');
  const [editSource, setEditSource] = useState<'hand' | 'bank' | 'option'>('hand');

  // Filter transactions for continuous calendar month view
  const currentMonthStr = new Date().toISOString().slice(0, 7); // e.g. "2026-06"
  const activeTransactions = transactions.filter(t => t.date && t.date.startsWith(currentMonthStr));
  const colomboCommuteCount = activeTransactions.filter(t => t.category === 'Travel (Colombo)').length;
  const homeCommuteCount = activeTransactions.filter(t => t.category === 'Travel (Home)').length;

  // Filter transactions for the active Day Cycle date range
  const cycleTransactions = activeCycle 
    ? transactions.filter(t =>
        t.cycle_id === activeCycle.id &&
        t.date >= activeCycle.start_date
      )
    : [];
  const cycleBaseIncome = activeCycle?.income || 0;
  const totalCycleIncome = cycleBaseIncome;
  const quickCycleSpent = activeCycle
    ? quickDeductionLedger
        .filter(item => item.cycleId === activeCycle.id)
        .reduce((sum, item) => sum + item.amount, 0)
    : 0;
  const isFixedOutflowExpense = (t: Transaction) =>
    t.type === 'expense' &&
    (t.category === 'Rent' || t.category === 'Electricity' || t.description.includes('Fixed Outflow:'));
  const countsTowardCycleSpending = (t: Transaction) =>
    isFixedOutflowExpense(t) || (t.type === 'expense' && t.description.includes('[DayCycle]'));
  const cycleTransactionSpent = cycleTransactions
    .filter(countsTowardCycleSpending)
    .reduce((sum, t) => sum + Math.abs(t.amount), 0);
  const cycleExpenses = cycleTransactionSpent + quickCycleSpent;
  
  const remainingCycleBalance = Math.max(0, cycleBaseIncome - cycleExpenses);

  // Active month total income (base + extra incomes)
  const activeMonthIncome = activeTransactions
    .filter(t => t.type === 'income' && t.category !== 'Debt' && t.category !== 'Debt Settlement')
    .reduce((sum, t) => sum + t.amount, 0);

  // Toggle monthly accordions
  const toggleMonth = (monthName: string) => {
    setExpandedMonths(prev => ({
      ...prev,
      [monthName]: !prev[monthName]
    }));
  };

  // Trigger wallet override
  const handleStartEditWallet = (id: string, currentVal: number) => {
    setEditingWalletId(id);
    setEditingWalletValue(currentVal.toString());
  };

  const handleSaveWalletOverride = async (id: string) => {
    const val = parseFloat(editingWalletValue);
    if (!isNaN(val)) {
      await updateWalletBalance(id, val);
    }
    setEditingWalletId(null);
  };

  // Stepper adjustments for Option Money
  const handleStepOptionMoney = async (dir: 'inc' | 'dec') => {
    const step = 1000;
    const newVal = dir === 'inc' ? optionMoney + step : optionMoney - step;
    await updateWalletBalance('wallet-option', newVal);
  };

  const handleStartEditCycleIncome = () => {
    if (activeCycle) {
      setCycleIncomeValue(activeCycle.income.toString());
      setEditingCycleIncome(true);
    }
  };

  const handleSaveCycleIncome = async () => {
    const val = parseFloat(cycleIncomeValue);
    if (!isNaN(val) && val >= 0) {
      await updateActiveCycleIncome(val);
    }
    setEditingCycleIncome(false);
  };

  const handleQuickCycleDeduction = () => {
    if (!activeCycle) return;
    const amount = Math.abs(parseFloat(quickDeductionAmount));
    if (!Number.isFinite(amount) || amount <= 0) {
      alert("Please enter a valid Day Cycle deduction.");
      return;
    }

    const today = getLocalDateString();
    const alreadyDeductedToday = quickDeductionLedger.some(
      item => item.cycleId === activeCycle.id && item.date === today && item.mode !== 'custom',
    );
    if (alreadyDeductedToday) {
      alert("Only one quick deduction is allowed per day.");
      return;
    }

    setQuickDeductionLedger(prev => [
      ...prev,
      { id: crypto.randomUUID(), cycleId: activeCycle.id, date: today, amount, mode: 'quick' },
    ]);
  };

  const handleCustomQuickCycleDeduction = () => {
    if (!activeCycle) return;
    const amount = Math.abs(parseFloat(customQuickAmount));
    if (!Number.isFinite(amount) || amount <= 0) {
      alert("Please enter a valid custom deduction amount.");
      return;
    }

    setQuickDeductionLedger(prev => [
      ...prev,
      {
        id: crypto.randomUUID(),
        cycleId: activeCycle.id,
        date: getLocalDateString(),
        amount,
        description: customQuickDescription.trim() || 'Custom remaining deduction',
        mode: 'custom',
      },
    ]);
    setCustomQuickAmount('');
    setCustomQuickDescription('');
  };

  const handleStartEditQuickDeduction = (index: number, item: QuickCycleDeduction) => {
    setEditingQuickIndex(index);
    setEditQuickAmount(item.amount.toString());
    setEditQuickDescription(item.description || '');
  };

  const handleSaveQuickDeduction = (index: number) => {
    const amount = Math.abs(parseFloat(editQuickAmount));
    if (!Number.isFinite(amount) || amount <= 0) {
      alert("Please enter a valid deduction amount.");
      return;
    }

    setQuickDeductionLedger(prev => prev.map((item, itemIndex) =>
      itemIndex === index
        ? { ...item, amount, description: editQuickDescription.trim() || item.description }
        : item
    ));
    setEditingQuickIndex(null);
  };

  const handleDeleteQuickDeduction = (index: number) => {
    if (!confirm("Delete this Day Cycle deduction?")) return;
    const item = quickDeductionLedger[index];
    const supabaseClient = supabase;
    if (item && supabaseClient) {
      void supabaseClient.auth.getSession().then(({ data }) => {
        const userId = data.session?.user.id;
        if (!userId) return;
        return supabaseClient.from('day_cycle_deductions').delete().eq('id', item.id).eq('user_id', userId);
      });
    }
    setQuickDeductionLedger(prev => prev.filter((_, itemIndex) => itemIndex !== index));
    setEditingQuickIndex(null);
  };

  // Outflow direct text editing
  const handleUpdateOutflow = (id: string, field: 'title' | 'amount', value: string) => {
    setOutflows(prev => prev.map(o => {
      if (o.id === id) {
        return {
          ...o,
          [field]: field === 'amount' ? parseFloat(value) || 0 : value
        };
      }
      return o;
    }));
  };

  const handleToggleOutflowStatus = (id: string) => {
    setOutflows(prev => prev.map(o => {
      if (o.id === id) {
        return {
          ...o,
          status: o.status === 'Paid' ? 'Pending' : 'Paid'
        };
      }
      return o;
    }));
  };

  // Start editing transaction modal
  const handleStartEditTransaction = (t: Transaction) => {
    setEditingTransaction(t);
    setEditAmount(Math.abs(t.amount).toString());
    
    // Parse payment source from description prefix
    const isBank = t.description.startsWith('[Bank]');
    const isOption = t.description.startsWith('[Option]');
    setEditSource(isBank ? 'bank' : isOption ? 'option' : 'hand');

    let cleanDesc = t.description;
    if (cleanDesc.startsWith('[Bank]')) cleanDesc = cleanDesc.replace('[Bank]', '').trim();
    if (cleanDesc.startsWith('[Hand]')) cleanDesc = cleanDesc.replace('[Hand]', '').trim();
    if (cleanDesc.startsWith('[Option]')) cleanDesc = cleanDesc.replace('[Option]', '').trim();
    setEditDescription(cleanDesc);
    setEditCategory(t.category);
  };

  const handleSaveTransactionEdit = async () => {
    if (!editingTransaction) return;
    const numAmt = parseFloat(editAmount);
    if (isNaN(numAmt) || numAmt <= 0) return;

    await editTransaction(
      editingTransaction.id,
      numAmt,
      editDescription,
      editCategory,
      editSource
    );
    setEditingTransaction(null);
  };

  // Debt Edit Modal state
  const [editingDebt, setEditingDebt] = useState<Debt | null>(null);
  const [editDebtAmount, setEditDebtAmount] = useState('');
  const [editDebtPersonName, setEditDebtPersonName] = useState('');
  const [editDebtType, setEditDebtType] = useState<'lent' | 'borrowed'>('lent');
  const [editDebtDescription, setEditDebtDescription] = useState('');

  const handleStartEditDebt = (d: Debt) => {
    setEditingDebt(d);
    setEditDebtAmount(Math.abs(d.amount).toString());
    setEditDebtPersonName(d.person_name);
    setEditDebtType(d.type);
    setEditDebtDescription((d.description || '').replace(/^\[(Bank|Hand)\]\s*/, ''));
  };

  const handleSaveDebtEdit = async () => {
    if (!editingDebt) return;
    const numAmt = parseFloat(editDebtAmount);
    if (isNaN(numAmt) || numAmt <= 0 || !editDebtPersonName.trim()) return;

    await editDebt(
      editingDebt.id,
      numAmt,
      editDebtPersonName.trim(),
      editDebtType,
      editDebtDescription
    );
    setEditingDebt(null);
  };

  const handleDeleteDebt = async (id: string) => {
    if (confirm("Delete this trust ledger and its original transaction? The original transaction's wallet impact will be reversed; settlement entries will remain.")) {
      await deleteDebt(id);
    }
  };

  // Grouping transactions by Date Timeline
  const groupTransactionsByDate = (transList: Transaction[]) => {
    const groups: { [key: string]: Transaction[] } = {};
    
    const sorted = [...transList].sort((a, b) => {
      const dateDiff = new Date(b.date).getTime() - new Date(a.date).getTime();
      if (dateDiff !== 0) return dateDiff;
      return new Date(b.created_at).getTime() - new Date(a.created_at).getTime();
    });

    sorted.forEach(t => {
      let displayDate = t.date;
      const todayStr = new Date().toISOString().split('T')[0];
      const yesterday = new Date(Date.now() - 24 * 60 * 60 * 1000);
      const yesterdayStr = yesterday.toISOString().split('T')[0];

      if (t.date === todayStr) {
        displayDate = `Today — ${t.date.split('-').reverse().join('/')}`;
      } else if (t.date === yesterdayStr) {
        displayDate = `Yesterday — ${t.date.split('-').reverse().join('/')}`;
      } else {
        displayDate = t.date.split('-').reverse().join('/');
      }

      if (!groups[displayDate]) {
        groups[displayDate] = [];
      }
      groups[displayDate].push(t);
    });

    return groups;
  };

  const calculateDailyTotal = (transList: Transaction[]) => {
    return transList
      .filter(t => t.type === 'expense' &&
        t.category !== 'Savings Sweep' &&
        t.category !== 'Debt' &&
        t.category !== 'Debt Settlement' &&
        !t.description.includes('[DayCycle]')
      )
      .reduce((sum, t) => sum + Math.abs(t.amount), 0);
  };

  // Settle debt handler
  const handleSettleDebt = async (debtId: string) => {
    const amt = parseFloat(settleAmount);
    if (isNaN(amt) || amt <= 0) return;
    await settleDebt(debtId, amt, settleSource);
    setSettlingDebtId(null);
    setSettleAmount('');
  };

  // Fixed Outflow handlers
  const handlePayOutflow = async (outflow: FixedOutflow) => {
    const amount = Math.abs(outflow.amount);
    if (!Number.isFinite(amount) || amount <= 0) {
      alert("Please enter a valid fixed outflow amount.");
      return;
    }

    const availableBalance = outflowSource === 'bank' ? bankMoney : handMoney;
    if (amount > availableBalance) {
      alert(`Insufficient ${outflowSource === 'bank' ? 'Bank' : 'Hand'} Money for this payment.`);
      return;
    }

    const category = outflow.id === 'rent' ? 'Rent' : outflow.id === 'elec' ? 'Electricity' : 'General';
    const description = `Fixed Outflow: ${outflow.title}`;
    const date = getLocalDateString();
    
    try {
      await addExpense(amount, description, category, date, outflowSource);
    } catch (error) {
      alert(error instanceof Error ? error.message : 'Unable to save this payment.');
      return;
    }
    
    setOutflows(prev => prev.map(o => {
      if (o.id === outflow.id) {
        return { ...o, status: 'Paid' };
      }
      return o;
    }));
    setPayingOutflowId(null);
  };

  const handleUnpayOutflow = async (outflow: FixedOutflow) => {
    if (confirm(`Are you sure you want to mark "${outflow.title}" as Pending? This will delete the logged transaction and refund the money.`)) {
      const matchTx = transactions.find(t => 
        t.type === 'expense' && 
        (t.description.includes(`Fixed Outflow: ${outflow.title}`) || t.description.includes(outflow.title))
      );
      
      if (matchTx) {
        await deleteTransaction(matchTx.id);
      }
      
      setOutflows(prev => prev.map(o => {
        if (o.id === outflow.id) {
          return { ...o, status: 'Pending' };
        }
        return o;
      }));
    }
  };

  // Sweep handler
  const handleSweepSavings = async (bankId: string) => {
    const amt = parseFloat(sweepAmount);
    if (isNaN(amt) || amt <= 0) return;
    if (amt > handMoney) {
      alert("Insufficient Hand Money balance for savings deposit sweep.");
      return;
    }
    await depositToSavings(bankId, amt);
    setSweepingBankId(null);
    setSweepAmount('');
  };

  // Perform inline sweep action
  const handlePerformInlineSweep = async () => {
    const sweepAmt = parseFloat(closeoutSweepAmount);
    if (isNaN(sweepAmt) || sweepAmt <= 0) {
      alert("Please specify a valid sweep amount.");
      return;
    }
    if (sweepAmt > handMoney) {
      alert("Cannot sweep more than remaining Hand Money balance.");
      return;
    }
    await depositToSavings(closeoutSweepBank, sweepAmt);
    alert(`Successfully swept Rs. ${sweepAmt.toLocaleString()}!`);
  };

  // Perform inline start new cycle action (preserves Hand Money, only affects base income)
  const handlePerformInlineStartNewCycle = async () => {
    const nextIncome = parseFloat(nextCycleIncomeInput);
    if (isNaN(nextIncome) || nextIncome <= 0) {
      alert("Please specify a valid income for the next cycle.");
      return;
    }

    const [startYear, startMonth, startDay] = nextCycleStartInput.split('-').map(Number);
    if (!startYear || !startMonth || !startDay) {
      alert("Please specify the base income date.");
      return;
    }

    const nextStart = new Date(startYear, startMonth - 1, startDay);
    if (
      nextStart.getFullYear() !== startYear ||
      nextStart.getMonth() !== startMonth - 1 ||
      nextStart.getDate() !== startDay
    ) {
      alert("Please specify a valid base income date.");
      return;
    }

    const nextEnd = new Date(startYear, startMonth - 1, startDay + 9);
    const nextStartStr = getLocalDateString(nextStart);
    const nextEndStr = getLocalDateString(nextEnd);

    await closeActiveCycleAndSweep(
      0, // sweepAmount = 0 (separate)
      '', // bankId = ''
      nextIncome,
      nextStartStr,
      nextEndStr
    );

    alert("Successfully started a new Day Cycle! Remaining Hand Money balance has been preserved.");
  };

  // Printing triggers
  const handlePrintMonthlyStatement = (monthName: string, monthPrefix: string) => {
    setPrintStatementMonth({ name: monthName, prefix: monthPrefix });
    setTimeout(() => {
      if (typeof window !== 'undefined') {
        window.print();
      }
    }, 100);
  };

  if (loading) {
    return (
      <div className="flex h-screen w-screen items-center justify-center bg-obsidian text-champagne">
        <div className="flex flex-col items-center gap-4">
          <div className="flex h-16 w-16 items-center justify-center rounded-xl bg-champagne/10 border border-champagne/20 text-champagne shadow-gold-glow animate-pulse">
            <img src="/logo.png" alt="MyWallet Logo" className="h-10 w-10 object-contain" />
          </div>
          <div className="flex items-center gap-2">
            <RefreshCw className="h-3.5 w-3.5 animate-spin text-slate-muted" />
            <span className="font-mono text-[10px] tracking-widest uppercase text-slate-muted">Syncing MSNA Wallet System...</span>
          </div>
        </div>
      </div>
    );
  }

  // Helper to render transaction category avatar
  const getTransactionAvatar = (category: string, description: string, type: string) => {
    let bgClass = 'bg-slate-100 text-slate-500';
    let LucideIcon = ShoppingBag;

    if (type === 'income') {
      bgClass = 'bg-emerald-100 text-emerald-700';
      LucideIcon = ArrowDownLeft;
    } else if (category === 'Savings Sweep' || description.includes('Sweep')) {
      bgClass = 'bg-teal-100 text-teal-700';
      LucideIcon = Wallet;
    } else {
      switch (category) {
        case 'Food':
          bgClass = 'bg-orange-100 text-orange-600';
          LucideIcon = Coffee;
          break;
        case 'Travel (Colombo)':
          bgClass = 'bg-blue-100 text-blue-600';
          LucideIcon = Car;
          break;
        case 'Travel (Home)':
          bgClass = 'bg-indigo-100 text-indigo-600';
          LucideIcon = Home;
          break;
        case 'Rent':
          bgClass = 'bg-purple-100 text-purple-600';
          LucideIcon = Building2;
          break;
        case 'Electricity':
          bgClass = 'bg-yellow-100 text-yellow-600';
          LucideIcon = Zap;
          break;
        default:
          if (description.toLowerCase().includes('withdrawal') || description.toLowerCase().includes('withdraw')) {
            bgClass = 'bg-amber-100 text-amber-600';
            LucideIcon = CreditCard;
          } else {
            bgClass = 'bg-slate-100 text-slate-600';
            LucideIcon = ShoppingBag;
          }
          break;
      }
    }

    return (
      <div className={`w-10 h-10 rounded-full flex items-center justify-center flex-shrink-0 ${bgClass}`}>
        <LucideIcon className="h-5 w-5" strokeWidth={1.75} />
      </div>
    );
  };

  return (
    <main className={`min-h-screen bg-transparent pb-32 print:min-h-0 print:pb-0 theme-${theme}`}>
      
      <Header theme={theme} setTheme={setTheme} />

      {/* COMBINATION NET WORTH PANEL (HERO CARD) */}
      <div className="no-print max-w-7xl mx-auto px-4 md:px-8 mt-4">
        <section className="hero-card relative overflow-hidden p-6 md:p-8 flex flex-col justify-between min-h-[140px]">
          <div className="flex justify-between items-start w-full">
            <div className="space-y-1">
              <p className="text-xs uppercase tracking-widest text-charcoal/60 font-bold flex items-center gap-1.5">
                <Sparkles className="h-4 w-4 text-charcoal/70" strokeWidth={1.75} />
                Combined Net Worth
              </p>
              <h2 className={`text-4xl md:text-5xl font-extrabold tracking-tight text-charcoal transition-all duration-300 mt-2 ${isBlurred ? 'privacy-blur' : ''}`}>
                Rs. {netWorth.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
              </h2>
            </div>
            
            <button
              type="button"
              onClick={() => setIsBlurred(prev => !prev)}
              className="flex items-center justify-center w-11 h-11 min-h-[44px] min-w-[44px] rounded-full bg-white/60 text-charcoal shadow-sm active:scale-90 transition-all cursor-pointer"
              title={isBlurred ? "Show monetary values" : "Blur monetary values"}
            >
              {isBlurred ? <EyeOff className="h-5 w-5" strokeWidth={1.75} /> : <Eye className="h-5 w-5" strokeWidth={1.75} />}
            </button>
          </div>
        </section>
      </div>

      {/* 4 QUADRANT WALLET ARCHITECTURE (CORE LIQUIDITY BLOCKS) */}
      <div className="no-print max-w-7xl mx-auto px-4 md:px-8 mt-6">
        <div className="flex overflow-x-auto gap-4 snap-x snap-mandatory scrollbar-none pb-4 px-2 md:px-0">
          
          {/* 1. BANK MONEY */}
          <div className="glass-panel p-3.5 rounded-2xl flex-shrink-0 w-[260px] md:w-[calc(25%-12px)] snap-center flex flex-col justify-between relative group transition-all duration-300">
            <div className="flex items-center justify-between mb-1.5">
              <span className="text-[10px] uppercase font-bold tracking-wider text-sage">Bank Money</span>
              <Landmark className="h-4.5 w-4.5 text-sage" strokeWidth={1.75} />
            </div>
            
            {editingWalletId === 'wallet-bank' ? (
              <div className="flex items-center gap-1.5 mt-1">
                <input
                  type="number"
                  value={editingWalletValue}
                  onChange={(e) => setEditingWalletValue(e.target.value)}
                  className="bg-slate-50 border border-slate-200 rounded-lg px-2 py-1 text-sm font-sans font-bold text-charcoal focus:outline-none w-full"
                  onKeyDown={(e) => e.key === 'Enter' && handleSaveWalletOverride('wallet-bank')}
                  autoFocus
                />
                <button onClick={() => handleSaveWalletOverride('wallet-bank')} className="bg-charcoal p-1.5 rounded-lg text-white cursor-pointer active:scale-90 transition-all">
                  <Check className="h-4 w-4" strokeWidth={2} />
                </button>
              </div>
            ) : (
              renderSwipeActions('balance-wallet-bank', (
                <h3 
                  onDoubleClick={() => handleStartEditWallet('wallet-bank', bankMoney)}
                  className={`text-lg md:text-xl font-sans font-black text-charcoal tracking-tight cursor-pointer transition-colors ${isBlurred ? 'privacy-blur' : ''}`}
                >
                  Rs. {bankMoney.toLocaleString(undefined, { minimumFractionDigits: 2 })}
                </h3>
              ), {
                label: 'Bank Money',
                edit: () => handleStartEditWallet('wallet-bank', bankMoney),
              }, { className: 'rounded-lg' })
            )}
            <div className="flex justify-between items-center mt-1">
              <p className="text-[9px] text-sage/85 leading-tight">Auto-updates on Incomes & Bank Expenses</p>
              {bankDebtsTotal !== 0 && (
                <span className={`text-[9px] font-mono font-bold ${bankDebtsTotal > 0 ? 'text-emerald-500 dark:text-[#4DB6AC]' : 'text-crimson dark:text-rose-400'}`}>
                  {bankDebtsTotal > 0 ? '+' : '-'}Rs. {Math.abs(bankDebtsTotal).toLocaleString()}
                </span>
              )}
            </div>
          </div>

          {/* 2. LIQUID / HAND MONEY */}
          <div className="glass-panel p-3.5 rounded-2xl flex-shrink-0 w-[260px] md:w-[calc(25%-12px)] snap-center flex flex-col justify-between relative group transition-all duration-300">
            <div className="flex items-center justify-between mb-1.5">
              <span className="text-[10px] uppercase font-bold tracking-wider text-sage">Hand Money</span>
              <Coins className="h-4.5 w-4.5 text-sage" strokeWidth={1.75} />
            </div>
            
            {editingWalletId === 'wallet-hand' ? (
              <div className="flex items-center gap-1.5 mt-1">
                <input
                  type="number"
                  value={editingWalletValue}
                  onChange={(e) => setEditingWalletValue(e.target.value)}
                  className="bg-slate-50 border border-slate-200 rounded-lg px-2 py-1 text-sm font-sans font-bold text-charcoal focus:outline-none w-full"
                  onKeyDown={(e) => e.key === 'Enter' && handleSaveWalletOverride('wallet-hand')}
                  autoFocus
                />
                <button onClick={() => handleSaveWalletOverride('wallet-hand')} className="bg-charcoal p-1.5 rounded-lg text-white cursor-pointer active:scale-90 transition-all">
                  <Check className="h-4 w-4" strokeWidth={2} />
                </button>
              </div>
            ) : (
              renderSwipeActions('balance-wallet-hand', (
                <h3 
                  onDoubleClick={() => handleStartEditWallet('wallet-hand', handMoney)}
                  className={`text-lg md:text-xl font-sans font-black text-charcoal tracking-tight cursor-pointer transition-colors ${isBlurred ? 'privacy-blur' : ''}`}
                >
                  Rs. {handMoney.toLocaleString(undefined, { minimumFractionDigits: 2 })}
                </h3>
              ), {
                label: 'Hand Money',
                edit: () => handleStartEditWallet('wallet-hand', handMoney),
              }, { className: 'rounded-lg' })
            )}
            <div className="flex justify-between items-center mt-1">
              <p className="text-[9px] text-sage/85 leading-tight">Primary cash wallet for daily hand expenses</p>
              {handDebtsTotal !== 0 && (
                <span className={`text-[9px] font-mono font-bold ${handDebtsTotal > 0 ? 'text-emerald-500 dark:text-[#4DB6AC]' : 'text-crimson dark:text-rose-400'}`}>
                  {handDebtsTotal > 0 ? '+' : '-'}Rs. {Math.abs(handDebtsTotal).toLocaleString()}
                </span>
              )}
            </div>
          </div>

          {/* 3. SAVING MONEY */}
          <div className="glass-panel p-3.5 rounded-2xl flex-shrink-0 w-[260px] md:w-[calc(25%-12px)] snap-center flex flex-col justify-between relative group transition-all duration-300">
            <div className="flex items-center justify-between mb-1.5">
              <span className="text-[10px] uppercase font-bold tracking-wider text-sage">Saving Money</span>
              <Wallet className="h-4.5 w-4.5 text-sage" strokeWidth={1.75} />
            </div>
            
            {editingWalletId === 'wallet-savings' ? (
              <div className="flex items-center gap-1.5 mt-1">
                <input
                  type="number"
                  value={editingWalletValue}
                  onChange={(e) => setEditingWalletValue(e.target.value)}
                  className="bg-slate-50 border border-slate-200 rounded-lg px-2 py-1 text-sm font-sans font-bold text-charcoal focus:outline-none w-full"
                  onKeyDown={(e) => e.key === 'Enter' && handleSaveWalletOverride('s-1')}
                  autoFocus
                />
                <button onClick={() => handleSaveWalletOverride('s-1')} className="bg-charcoal p-1.5 rounded-lg text-white cursor-pointer active:scale-90 transition-all">
                  <Check className="h-4 w-4" strokeWidth={2} />
                </button>
              </div>
            ) : (
              renderSwipeActions('balance-wallet-savings', (
                <h3 
                  onDoubleClick={() => handleStartEditWallet('wallet-savings', savingMoney)}
                  className={`text-lg md:text-xl font-sans font-black text-charcoal tracking-tight cursor-pointer transition-colors ${isBlurred ? 'privacy-blur' : ''}`}
                >
                  Rs. {savingMoney.toLocaleString(undefined, { minimumFractionDigits: 2 })}
                </h3>
              ), {
                label: 'savings balance',
                edit: () => handleStartEditWallet('wallet-savings', savingMoney),
              }, { className: 'rounded-lg' })
            )}
            <p className="text-[9px] text-sage/85 mt-1 leading-tight">Accumulated vaults swept from cycles</p>
          </div>

          {/* 4. OPTION MONEY */}
          <div className="glass-panel p-3.5 rounded-2xl flex-shrink-0 w-[260px] md:w-[calc(25%-12px)] snap-center flex flex-col justify-between relative group transition-all duration-300">
            <div className="flex items-center justify-between mb-1.5">
              <span className="text-[10px] uppercase font-bold tracking-wider text-sage">Option Money</span>
              <div className="flex gap-1 items-center">
                <button 
                  type="button"
                  onClick={() => handleStepOptionMoney('dec')}
                  className="bg-slate-100 dark:bg-slate-800 border-none h-6 w-6 min-h-[24px] min-w-[24px] rounded-full flex items-center justify-center text-charcoal dark:text-white transition-all active:scale-90 cursor-pointer"
                  title="Subtract Rs. 1,000"
                >
                  <Minus className="h-3 w-3" strokeWidth={2} />
                </button>
                <button 
                  type="button"
                  onClick={() => handleStepOptionMoney('inc')}
                  className="bg-slate-100 dark:bg-slate-800 border-none h-6 w-6 min-h-[24px] min-w-[24px] rounded-full flex items-center justify-center text-charcoal dark:text-white transition-all active:scale-90 cursor-pointer"
                  title="Add Rs. 1,000"
                >
                  <Plus className="h-3 w-3" strokeWidth={2} />
                </button>
              </div>
            </div>
            
            {editingWalletId === 'wallet-option' ? (
              <div className="flex items-center gap-1.5 mt-1">
                <input
                  type="number"
                  value={editingWalletValue}
                  onChange={(e) => setEditingWalletValue(e.target.value)}
                  className="bg-slate-50 border border-slate-200 rounded-lg px-2 py-1 text-sm font-sans font-bold text-charcoal focus:outline-none w-full"
                  onKeyDown={(e) => e.key === 'Enter' && handleSaveWalletOverride('wallet-option')}
                  autoFocus
                />
                <button onClick={() => handleSaveWalletOverride('wallet-option')} className="bg-charcoal p-1.5 rounded-lg text-white cursor-pointer active:scale-90 transition-all">
                  <Check className="h-4 w-4" strokeWidth={2} />
                </button>
              </div>
            ) : (
              renderSwipeActions('balance-wallet-option', (
                <h3 
                  onDoubleClick={() => handleStartEditWallet('wallet-option', optionMoney)}
                  className={`text-lg md:text-xl font-sans font-black text-charcoal tracking-tight cursor-pointer transition-colors ${isBlurred ? 'privacy-blur' : ''}`}
                >
                  Rs. {optionMoney.toLocaleString(undefined, { minimumFractionDigits: 2 })}
                </h3>
              ), {
                label: 'Option Money',
                edit: () => handleStartEditWallet('wallet-option', optionMoney),
              }, { className: 'rounded-lg' })
            )}
            <p className="text-[9px] text-sage/85 mt-1 leading-tight">Independent steerable ledger balance</p>
          </div>

        </div>
      </div>

      {/* Mobile tab content */}
      <div className="no-print max-w-7xl mx-auto px-4 md:px-8 mt-6 lg:hidden">
        <AnimatePresence mode="wait">
          {activeMobileTab === 0 && (
            <motion.div
              key="tab-vault"
              initial={{ opacity: 0, x: -30 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: 30 }}
              transition={{ duration: 0.2 }}
              className="space-y-6"
            >
              {renderVaultAndTrust()}
            </motion.div>
          )}

          {activeMobileTab === 1 && (
            <motion.div
              key="tab-today"
              initial={{ opacity: 0, x: -30 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: 30 }}
              transition={{ duration: 0.2 }}
              className="space-y-6"
            >
              {renderTodayLedger()}
            </motion.div>
          )}

          {activeMobileTab === 2 && (
            <motion.div
              key="tab-cycle"
              initial={{ opacity: 0, x: -30 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: 30 }}
              transition={{ duration: 0.2 }}
              className="space-y-6"
            >
              {renderCycles()}
            </motion.div>
          )}

          {activeMobileTab === 3 && (
            <motion.div
              key="tab-history"
              initial={{ opacity: 0, x: -30 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: 30 }}
              transition={{ duration: 0.2 }}
              className="space-y-6"
            >
              {renderHistory()}
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      {/* DESKTOP 3-COLUMN BENTO GRID VIEW */}
      <div className="no-print max-w-7xl mx-auto px-8 mt-8 hidden lg:grid grid-cols-3 gap-6 items-start">
        {/* COLUMN 1: TAB 1 [THE VAULT & TRUST] */}
        <div className="space-y-6">
          {renderVaultAndTrust()}
        </div>

        {/* COLUMN 2: TAB 2 [TODAY LEDGER] */}
        <div className="space-y-6">
          {renderTodayLedger()}
        </div>

        {/* COLUMN 3: TAB 3 [10-DAY CYCLES] & TAB 4 [MONTHLY HISTORY] */}
        <div className="space-y-6">
          {renderCycles()}
          {renderHistory()}
        </div>
      </div>

      {/* Sleek Footnote Author Attribution */}
      <footer className="no-print w-full text-center py-6 mt-8 border-t border-slate-border/10">
        <p className="text-[10px] uppercase tracking-widest text-slate-muted font-mono flex flex-wrap items-center justify-center gap-x-2 gap-y-1">
          <span>AURA LEDGER ENGINE</span>
          <span className="h-1 w-1 rounded-full bg-slate-border/60 hidden sm:inline" />
          <span>ARCHITECTED BY <span className="text-champagne font-bold">NIHAAJ AHAMED MS</span></span>
        </p>
      </footer>

      {/* MOBILE FLOATING BOTTOM DOCK NAVIGATION */}
      <div className="fixed bottom-6 left-1/2 -translate-x-1/2 z-40 lg:hidden no-print w-[90%] max-w-sm">
        <div className="bg-white/95 backdrop-blur-md rounded-full px-5 py-3 shadow-lg border border-slate-100 flex items-center justify-between gap-2">
          {/* Tab 0: Vault (Landmark Icon) */}
          <button
            onClick={() => setActiveMobileTab(0)}
            className={`p-2.5 rounded-full transition-all duration-200 cursor-pointer ${
              activeMobileTab === 0 
                ? 'bg-black text-white scale-110 shadow-sm' 
                : 'text-sage  '
            }`}
            title="Vault & Trust"
          >
            <Landmark className="h-5 w-5" strokeWidth={activeMobileTab === 0 ? 2 : 1.75} />
          </button>

          {/* Tab 1: Today (Calendar Icon) */}
          <button
            onClick={() => setActiveMobileTab(1)}
            className={`p-2.5 rounded-full transition-all duration-200 cursor-pointer ${
              activeMobileTab === 1 
                ? 'bg-black text-white scale-110 shadow-sm' 
                : 'text-sage  '
            }`}
            title="Today Ledger"
          >
            <Calendar className="h-5 w-5" strokeWidth={activeMobileTab === 1 ? 2 : 1.75} />
          </button>

          {/* Center FAB Plus Button */}
          <button
            onClick={() => {
              window.dispatchEvent(new CustomEvent('open-fab-modal'));
            }}
            className="w-12 h-12 bg-black text-white rounded-full flex items-center justify-center shadow-md transition-all transform active:scale-95 cursor-pointer -translate-y-4 border-4 border-white"
            title="Add Ledger Entry"
          >
            <Plus className="h-6 w-6 text-white" strokeWidth={2.5} />
          </button>

          {/* Tab 2: Cycles (Sparkles Icon) */}
          <button
            onClick={() => setActiveMobileTab(2)}
            className={`p-2.5 rounded-full transition-all duration-200 cursor-pointer ${
              activeMobileTab === 2 
                ? 'bg-black text-white scale-110 shadow-sm' 
                : 'text-sage  '
            }`}
            title="Day Cycles"
          >
            <Sparkles className="h-5 w-5" strokeWidth={activeMobileTab === 2 ? 2 : 1.75} />
          </button>

          {/* Tab 3: History (FileText Icon) */}
          <button
            onClick={() => setActiveMobileTab(3)}
            className={`p-2.5 rounded-full transition-all duration-200 cursor-pointer ${
              activeMobileTab === 3 
                ? 'bg-black text-white scale-110 shadow-sm' 
                : 'text-sage  '
            }`}
            title="Monthly History"
          >
            <FileText className="h-5 w-5" strokeWidth={activeMobileTab === 3 ? 2 : 1.75} />
          </button>
        </div>
      </div>

      {/* SIGNATURE FLOATING ACTION BUTTON */}
      <FABModal />

      {/* TRANSACTION EDIT MODAL */}
      <AnimatePresence>
        {editingTransaction && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setEditingTransaction(null)}
              className="absolute inset-0 bg-black/75 backdrop-blur-sm"
            />
            <motion.div
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              className="glass-panel relative z-10 w-full max-w-md overflow-hidden p-6 space-y-4"
            >
              <div className="flex items-center justify-between border-b border-slate-border/50 pb-3">
                <h3 className="font-bold text-sm text-charcoal dark:text-[#4DB6AC] uppercase flex items-center gap-1.5">
                  <Edit3 className="h-4 w-4" /> Edit Transaction
                </h3>
                <button 
                  type="button"
                  onClick={() => setEditingTransaction(null)}
                  className="p-2.5 text-sage active:text-charcoal dark:active:text-white transition-all active:scale-95 min-h-[44px] min-w-[44px] flex items-center justify-center"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              <div className="space-y-3.5">
                <div className="space-y-1">
                  <label className="text-[10px] uppercase text-slate-muted block font-semibold">Payment Source / Destination</label>
                  <div className="flex border border-slate-border/50 rounded-lg p-0.5 bg-slate-50 dark:bg-[#22302C]">
                    <button
                      type="button"
                      onClick={() => setEditSource('hand')}
                      className={`flex-1 py-3 text-xs font-semibold rounded transition-all min-h-[44px] active:scale-95 ${
                        editSource === 'hand'
                          ? 'bg-black dark:bg-[#4DB6AC] text-white dark:text-[#0F1916] font-bold shadow'
                          : 'text-slate-muted active:text-charcoal dark:active:text-white'
                      }`}
                    >
                      Hand Money
                    </button>
                    <button
                      type="button"
                      onClick={() => setEditSource('bank')}
                      className={`flex-1 py-3 text-xs font-semibold rounded transition-all min-h-[44px] active:scale-95 ${
                        editSource === 'bank'
                          ? 'bg-black dark:bg-[#4DB6AC] text-white dark:text-[#0F1916] font-bold shadow'
                          : 'text-slate-muted active:text-charcoal dark:active:text-white'
                      }`}
                    >
                      Bank Money
                    </button>
                    {(editingTransaction?.type === 'income' || editingTransaction?.category === 'Adjustment') && (
                      <button
                        type="button"
                        onClick={() => setEditSource('option')}
                        className={`flex-1 py-3 text-xs font-semibold rounded transition-all min-h-[44px] active:scale-95 ${
                          editSource === 'option'
                            ? 'bg-black dark:bg-[#4DB6AC] text-white dark:text-[#0F1916] font-bold shadow'
                            : 'text-slate-muted active:text-charcoal dark:active:text-white'
                        }`}
                      >
                        Option Money
                      </button>
                    )}
                  </div>
                </div>

                <div className="space-y-1">
                  <label className="text-[10px] uppercase text-slate-muted block font-semibold">Amount (Rs.)</label>
                  <input
                    type="number"
                    value={editAmount}
                    onChange={(e) => setEditAmount(e.target.value)}
                    className="glass-input w-full rounded-lg px-3 py-2 text-sm font-mono focus:outline-none"
                  />
                </div>

                <div className="space-y-1">
                  <label className="text-[10px] uppercase text-slate-muted block font-semibold">Category</label>
                  <select
                    value={editCategory}
                    disabled={editingTransaction?.category === 'Debt' || editingTransaction?.category === 'Debt Settlement'}
                    onChange={(e) => setEditCategory(e.target.value)}
                    className="glass-input w-full rounded-lg px-3 py-2 text-sm focus:border-charcoal dark:focus:border-[#4DB6AC] disabled:opacity-60"
                  >
                    <option value="Food" className="bg-white dark:bg-[#1B2623] text-charcoal dark:text-white">Food</option>
                    <option value="Travel (Colombo)" className="bg-white dark:bg-[#1B2623] text-charcoal dark:text-white">Travel (Colombo)</option>
                    <option value="Travel (Home)" className="bg-white dark:bg-[#1B2623] text-charcoal dark:text-white">Travel (Home)</option>
                    <option value="Rent" className="bg-white dark:bg-[#1B2623] text-charcoal dark:text-white">Rent</option>
                    <option value="Electricity" className="bg-white dark:bg-[#1B2623] text-charcoal dark:text-white">Electricity</option>
                    <option value="General" className="bg-white dark:bg-[#1B2623] text-charcoal dark:text-white">General</option>
                  </select>
                </div>

                <div className="space-y-1">
                  <label className="text-[10px] uppercase text-slate-muted block font-semibold">Description</label>
                  <input
                    type="text"
                    value={editDescription}
                    disabled={editingTransaction?.category === 'Debt' || editingTransaction?.category === 'Debt Settlement'}
                    onChange={(e) => setEditDescription(e.target.value)}
                    className="glass-input w-full rounded-lg px-3 py-2 text-sm focus:outline-none disabled:opacity-60"
                  />
                </div>
              </div>

              <div className="flex gap-2 pt-4">
                <button
                  type="button"
                  onClick={() => setEditingTransaction(null)}
                  className="flex-1 border border-slate-border py-3.5 rounded-lg text-xs font-semibold text-slate-muted active:text-charcoal dark:active:text-white active:bg-slate-100 dark:active:bg-[#22302C] transition-all active:scale-95 min-h-[44px]"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={handleSaveTransactionEdit}
                  className="flex-1 bg-black dark:bg-[#4DB6AC] py-3.5 rounded-lg text-xs font-bold text-white dark:text-[#0F1916] transition-all active:scale-95 min-h-[44px]"
                >
                  Save Changes
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* DEBT EDIT MODAL */}
      <AnimatePresence>
        {editingDebt && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm">
            <motion.div
              initial={{ scale: 0.95, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.95, opacity: 0 }}
              className="glass-panel w-full max-w-md p-6 space-y-4 shadow-lg border border-slate-border text-left"
            >
              <div className="flex justify-between items-center pb-2 border-b border-slate-border/50">
                <h3 className="text-sm font-black uppercase text-charcoal dark:text-white flex items-center gap-1.5">
                  <Edit3 className="h-4 w-4 text-gold-glow" /> Edit Trust Ledger
                </h3>
                <button
                  onClick={() => setEditingDebt(null)}
                  className="p-1 rounded-full text-slate-muted hover:bg-slate-100 dark:hover:bg-[#22302C] active:scale-95 transition-all cursor-pointer"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              <div className="space-y-3">
                <div className="space-y-1">
                  <label className="text-[10px] uppercase text-slate-muted block font-semibold">Amount (Rs.)</label>
                  <input
                    type="number"
                    value={editDebtAmount}
                    onChange={(e) => setEditDebtAmount(e.target.value)}
                    className="glass-input w-full rounded-lg px-3 py-2 text-sm font-mono focus:outline-none"
                  />
                </div>

                <div className="space-y-1">
                  <label className="text-[10px] uppercase text-slate-muted block font-semibold">Person Name</label>
                  <input
                    type="text"
                    value={editDebtPersonName}
                    onChange={(e) => setEditDebtPersonName(e.target.value)}
                    className="glass-input w-full rounded-lg px-3 py-2 text-sm focus:outline-none"
                  />
                </div>

                <div className="space-y-1">
                  <label className="text-[10px] uppercase text-slate-muted block font-semibold">Relationship</label>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => setEditDebtType('lent')}
                      className={`flex-1 py-2 text-xs font-semibold rounded transition-all active:scale-95 border border-slate-200 dark:border-slate-700/50 ${
                        editDebtType === 'lent'
                          ? 'bg-black dark:bg-[#4DB6AC] text-white dark:text-[#0F1916] font-bold shadow'
                          : 'text-slate-muted active:text-charcoal dark:active:text-white'
                      }`}
                    >
                      Lent
                    </button>
                    <button
                      type="button"
                      onClick={() => setEditDebtType('borrowed')}
                      className={`flex-1 py-2 text-xs font-semibold rounded transition-all active:scale-95 border border-slate-200 dark:border-slate-700/50 ${
                        editDebtType === 'borrowed'
                          ? 'bg-rose-500 text-white font-bold shadow'
                          : 'text-slate-muted active:text-charcoal dark:active:text-white'
                      }`}
                    >
                      Borrowed
                    </button>
                  </div>
                </div>

                <div className="space-y-1">
                  <label className="text-[10px] uppercase text-slate-muted block font-semibold">Reason / Description</label>
                  <input
                    type="text"
                    value={editDebtDescription}
                    onChange={(e) => setEditDebtDescription(e.target.value)}
                    className="glass-input w-full rounded-lg px-3 py-2 text-sm focus:outline-none"
                  />
                </div>
              </div>

              <div className="flex gap-2 pt-4">
                <button
                  type="button"
                  onClick={() => setEditingDebt(null)}
                  className="flex-1 border border-slate-border py-3.5 rounded-lg text-xs font-semibold text-slate-muted active:text-charcoal dark:active:text-white active:bg-slate-100 dark:active:bg-[#22302C] transition-all active:scale-95 min-h-[44px]"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={handleSaveDebtEdit}
                  className="flex-1 bg-black dark:bg-[#4DB6AC] py-3.5 rounded-lg text-xs font-bold text-white dark:text-[#0F1916] transition-all active:scale-95 min-h-[44px]"
                >
                  Save Changes
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>


      {printStatementMonth && renderMonthlyStatement(printStatementMonth.name, printStatementMonth.prefix, true)}

    </main>
  );

  function swipeHandlers<Element extends HTMLElement>(rowId: string): React.HTMLAttributes<Element> & { 'data-swipe-row': string } {
    return {
      'data-swipe-row': '',
      tabIndex: 0,
      title: 'Swipe left or press Enter for actions',
      onPointerDown: event => {
        if (!event.isPrimary || event.button !== 0) return;
        if (event.target instanceof window.Element && event.target.closest('button, input, select, textarea, a')) return;
        swipeStart.current = { pointerId: event.pointerId, rowId, x: event.clientX, y: event.clientY };
      },
      onPointerUp: event => {
        const start = swipeStart.current;
        swipeStart.current = null;
        if (!start || start.pointerId !== event.pointerId || start.rowId !== rowId) return;
        const distance = event.clientX - start.x;
        if (Math.abs(distance) < 32 || Math.abs(distance) <= Math.abs(event.clientY - start.y)) return;
        setOpenSwipeId(previous => distance < 0 ? rowId : previous === rowId ? null : previous);
      },
      onPointerCancel: () => { swipeStart.current = null; },
      onKeyDown: event => {
        if (event.target !== event.currentTarget) return;
        if (event.key !== 'Enter' && event.key !== ' ' && event.key !== 'Escape') return;
        event.preventDefault();
        setOpenSwipeId(previous => previous === rowId || event.key === 'Escape' ? null : rowId);
      },
    };
  }

  function renderSwipeActions(
    rowId: string,
    content: React.ReactNode,
    actions: { label: string; edit?: () => void; remove?: () => void },
    options: { className?: string; handleGestures?: boolean } = {},
  ) {
    const { edit, remove, label } = actions;
    const isOpen = openSwipeId === rowId;
    const run = (action: () => void) => {
      setOpenSwipeId(null);
      action();
    };

    return (
      <div
        key={rowId}
        className={`swipe-actions ${edit && remove ? 'swipe-actions-pair' : ''} ${options.className ?? ''}`}
        data-open={isOpen}
        {...(options.handleGestures === false ? {} : swipeHandlers<HTMLDivElement>(rowId))}
      >
        <div className="swipe-actions-content">{content}</div>
        <div className="swipe-actions-rail" inert={!isOpen}>
          {edit && (
            <button type="button" aria-label={`Edit ${label}`} onClick={() => run(edit)}>
              <Pencil className="size-4" />
            </button>
          )}
          {remove && (
            <button type="button" className="swipe-actions-delete" aria-label={`Delete ${label}`} onClick={() => run(remove)}>
              <Trash2 className="size-4" />
            </button>
          )}
        </div>
      </div>
    );
  }

  function transactionActions(transaction: Transaction) {
    return {
      label: 'transaction',
      edit: () => handleStartEditTransaction(transaction),
      remove: () => handleDeleteTransaction(transaction.id),
    };
  }

  function renderMonthlyStatement(monthName: string, printPrefix: string, forPrint = false) {
    const renderSection = (title: string, content: React.ReactNode) => forPrint ? (
      <section>
        <h2>{title}</h2>
        {content}
      </section>
    ) : (
      <details className="history-statement-details">
        <summary>{title}<ChevronDown className="size-4 shrink-0" aria-hidden="true" /></summary>
        <div className="history-statement-detail-body">{content}</div>
      </details>
    );

    const renderTransactionAmount = (transaction: Transaction, amount: string, editable = true) => {
      const rowId = `history-${transaction.id}`;
      return (
        <td className="py-1 text-right">
          {forPrint || !editable ? amount : renderSwipeActions(rowId, amount, transactionActions(transaction), {
            className: 'swipe-amount',
            handleGestures: false,
          })}
        </td>
      );
    };
    const printTransactions = transactions.filter(t => t.date && t.date.startsWith(printPrefix));
    type WalletLabel = 'Bank Money' | 'Hand Money' | 'Option Money' | 'Unspecified';
    type WalletActivity = {
      key: string;
      date: string;
      wallet: WalletLabel;
      description: string;
      category: string;
      amount: number;
      transaction?: Transaction;
    };
    const isDebtTransaction = (t: { category: string }) => t.category === 'Debt' || t.category === 'Debt Settlement';
    const walletMovements = [...printTransactions]
      .sort((a, b) => b.date.localeCompare(a.date) || b.created_at.localeCompare(a.created_at))
      .flatMap((transaction): WalletActivity[] => {
        const { id, date, description, category, amount } = transaction;
        if (description.startsWith('[Withdrawal]')) {
          const transfer = { date, category: 'Transfer', description: 'Cash withdrawal from Bank to Hand' };
          return [
            { ...transfer, key: `${id}-bank`, wallet: 'Bank Money', amount: -Math.abs(amount) },
            { ...transfer, key: `${id}-hand`, wallet: 'Hand Money', amount: Math.abs(amount) },
          ];
        }

        const walletTag = /^\[(Bank|Hand|Option)\]\s*/.exec(description);
        const wallet: WalletLabel = walletTag?.[1] === 'Bank' ? 'Bank Money'
          : walletTag?.[1] === 'Hand' ? 'Hand Money'
          : walletTag?.[1] === 'Option' ? 'Option Money'
          : category === 'Savings Sweep' || category === 'Adjustment' ? 'Hand Money'
          : 'Unspecified';
        const detail = description.replace(/^\[(Bank|Hand|Option)\]\s*/, '').replace('[DayCycle]', '').trim();
        return [{ key: id, date, wallet, category, description: detail, amount, transaction }];
      });
    const walletActivity = walletMovements.filter(item => !isDebtTransaction(item));
    const debtMovements = walletMovements.filter(isDebtTransaction);
    const debtGroupByTransactionId = new Map<string, string>();
    const debtGroupCreatedAt = new Map<string, string>();
    const debtOrigins = transactions.filter(transaction => transaction.category === 'Debt');
    for (const origin of debtOrigins) {
      const group = origin.debt_id ? `debt:${origin.debt_id}` : `legacy:${origin.id}`;
      debtGroupByTransactionId.set(origin.id, group);
      debtGroupCreatedAt.set(group, origin.created_at);
    }
    for (const transaction of transactions.filter(item => isDebtTransaction(item) && item.debt_id)) {
      debtGroupByTransactionId.set(transaction.id, `debt:${transaction.debt_id}`);
    }
    for (const settlement of transactions.filter(transaction => transaction.category === 'Debt Settlement' && !transaction.debt_id)) {
      const match = /^\[(Bank|Hand)\]\s*Settled Debt with (.+)$/.exec(settlement.description);
      if (!match) continue;
      const personName = match[2];
      const possibleOrigins = debtOrigins
        .filter(origin => {
          if (origin.debt_id || origin.created_at > settlement.created_at) return false;
          const action = origin.type === 'expense' ? 'Lent money to ' : 'Borrowed money from ';
          const description = origin.description.replace(/^\[(Bank|Hand)\]\s*/, '');
          const originName = description.slice(action.length);
          return description.startsWith(action) &&
            (originName === personName || originName.startsWith(`${personName} - `));
        })
        .sort((a, b) => b.created_at.localeCompare(a.created_at));
      const origin = possibleOrigins[0];
      if (origin) {
        const group = debtGroupByTransactionId.get(origin.id);
        if (group) debtGroupByTransactionId.set(settlement.id, group);
      }
    }
    const debtActivity = debtMovements.sort((a, b) => {
      const aTransaction = a.transaction;
      const bTransaction = b.transaction;
      const aGroup = aTransaction ? debtGroupByTransactionId.get(aTransaction.id) : undefined;
      const bGroup = bTransaction ? debtGroupByTransactionId.get(bTransaction.id) : undefined;
      if (aGroup && aGroup === bGroup && aTransaction && bTransaction) {
        if (aTransaction.category !== bTransaction.category) {
          return aTransaction.category === 'Debt' ? -1 : 1;
        }
        return aTransaction.created_at.localeCompare(bTransaction.created_at);
      }
      if (aGroup && bGroup && aGroup !== bGroup) {
        return (debtGroupCreatedAt.get(bGroup) ?? '').localeCompare(debtGroupCreatedAt.get(aGroup) ?? '');
      }
      if (aGroup && !bGroup) return -1;
      if (!aGroup && bGroup) return 1;
      return b.date.localeCompare(a.date) ||
        (bTransaction?.created_at ?? '').localeCompare(aTransaction?.created_at ?? '');
    });
    const walletOutflows = (wallet: WalletLabel) => walletActivity.filter(item => item.wallet === wallet && item.amount < 0);
    const formatWalletAmount = (amount: number) =>
      `${amount < 0 ? '-' : amount > 0 ? '+' : ''}Rs. ${Math.abs(amount).toLocaleString()}`;
    const renderWalletActivity = (items: WalletActivity[], showWallet = false, totalLabel = 'Total') => (
      <table className="w-full text-xs font-mono">
        <thead>
          <tr className="text-left">
            <th scope="col">Date</th>
            {showWallet && <th scope="col">Wallet</th>}
            <th scope="col">Type</th>
            <th scope="col">Description</th>
            <th scope="col" className="text-right">Amount</th>
          </tr>
        </thead>
        <tbody>
          {items.length === 0 && (
            <tr>
              <td colSpan={showWallet ? 5 : 4} className="italic">No entries for this period.</td>
            </tr>
          )}
          {items.map(item => (
            <tr key={item.key} {...(!forPrint && item.transaction && isDebtTransaction(item)
              ? swipeHandlers<HTMLTableRowElement>(`history-${item.transaction.id}`) : {})}>
              <td>{item.date}</td>
              {showWallet && <td>{item.wallet}</td>}
              <td>{item.category}</td>
              <td>{item.description}</td>
              {item.transaction && isDebtTransaction(item)
                ? renderTransactionAmount(item.transaction, formatWalletAmount(item.amount))
                : <td className="text-right">{formatWalletAmount(item.amount)}</td>}
            </tr>
          ))}
          <tr className="print-statement-subtotal">
            <th scope="row" colSpan={showWallet ? 4 : 3} className="text-left">{totalLabel}</th>
            <td className="text-right">{formatWalletAmount(items.reduce((total, item) => total + item.amount, 0))}</td>
          </tr>
        </tbody>
      </table>
    );
    const printRegularTransactions = printTransactions.filter(
      t => !t.description.includes('[DayCycle]')
    );
    const printDayCycleTransactions = printTransactions.filter(countsTowardCycleSpending);
    const printCycleDeductions = quickDeductionLedger.filter(
      item => item.date.startsWith(printPrefix)
    );

    const printIncome = printTransactions
      .filter(t => t.type === 'income' && t.category !== 'Debt' && t.category !== 'Debt Settlement')
      .reduce((sum, t) => sum + t.amount, 0);

    const printExpenses = printRegularTransactions
      .filter(t => t.type === 'expense' && !isFixedOutflowExpense(t) && t.category !== 'Savings Sweep' && t.category !== 'Debt' && t.category !== 'Debt Settlement')
      .reduce((sum, t) => sum + Math.abs(t.amount), 0);

    const printSweeps = printRegularTransactions
      .filter(t => t.category === 'Savings Sweep')
      .reduce((sum, t) => sum + Math.abs(t.amount), 0);

    const foodExpenses = printRegularTransactions
      .filter(t => t.type === 'expense' && t.category === 'Food')
      .reduce((sum, t) => sum + Math.abs(t.amount), 0);

    const travelExpenses = printRegularTransactions
      .filter(t => t.type === 'expense' && t.category.includes('Travel'))
      .reduce((sum, t) => sum + Math.abs(t.amount), 0);

    const rentUtilityExpenses = printRegularTransactions
      .filter(t => t.type === 'expense' && ['Rent', 'Electricity'].includes(t.category))
      .reduce((sum, t) => sum + Math.abs(t.amount), 0);

    const generalExpenses = printRegularTransactions
      .filter(t => t.type === 'expense' && t.category === 'General')
      .reduce((sum, t) => sum + Math.abs(t.amount), 0);

    const printCycleTransactionSpent = printDayCycleTransactions
      .reduce((sum, t) => sum + Math.abs(t.amount), 0);
    const printQuickCycleDeduction = printCycleDeductions
      .reduce((sum, item) => sum + item.amount, 0);
    const printTotalCycleDeductions = printCycleTransactionSpent + printQuickCycleDeduction;
    const printLogTransactions = printRegularTransactions.filter(t => !isFixedOutflowExpense(t) && !isDebtTransaction(t));
    const logByDate = new Map<string, Transaction[]>();
    for (const transaction of printLogTransactions) {
      const day = logByDate.get(transaction.date);
      if (day) day.push(transaction);
      else logByDate.set(transaction.date, [transaction]);
    }
    const logDays = [...logByDate.entries()]
      .sort(([a], [b]) => b.localeCompare(a))
      .map(([date, items]) => ({
        date,
        items: items.sort((a, b) => b.created_at.localeCompare(a.created_at)),
        spent: items
          .filter(t => t.type === 'expense' && !['Savings Sweep', 'Debt', 'Debt Settlement'].includes(t.category))
          .reduce((sum, t) => sum + Math.abs(t.amount), 0),
      }));

    const renderLogTable = (days: typeof logDays) => (
      <table className="w-full text-xs font-mono">
        <thead>
          <tr className="border-b border-black text-left">
            {forPrint && <th className="pb-1 w-1/5">Date</th>}
            <th className="pb-1 w-1/6">Category</th>
            <th className="pb-1 w-[45%]">Description</th>
            <th className="pb-1 text-right w-1/6">Amount</th>
          </tr>
        </thead>
        <tbody>
          {days.flatMap(({ date, items, spent }) => items.map((t, index) => (
            <tr
              key={t.id}
              className={forPrint && index === 0 ? 'print-statement-day-start' : undefined}
              {...(forPrint ? {} : swipeHandlers<HTMLTableRowElement>(`history-${t.id}`))}
            >
              {forPrint && (
                <td>
                  {index === 0 && <>
                    <strong>{date}</strong>
                    <span className="print-statement-day-spent">Spent Rs. {spent.toLocaleString()}</span>
                  </>}
                </td>
              )}
              <td className="py-1">{t.category || 'General'}</td>
              <td className="py-1">{t.description}</td>
              {renderTransactionAmount(t, `${t.amount > 0 ? '+' : '-'}Rs. ${Math.abs(t.amount).toLocaleString()}`)}
            </tr>
          )))}
        </tbody>
      </table>
    );

    const monthStart = `${printPrefix}-01`;
    const monthEndDate = new Date(Number(printPrefix.slice(0, 4)), Number(printPrefix.slice(5, 7)), 0);
    const monthEnd = `${printPrefix}-${String(monthEndDate.getDate()).padStart(2, '0')}`;
    const printCycleSummary = cycles
      .map((cycle, index) => {
        const nextCycleStart = cycles[index - 1]?.start_date;
        let cycleEnd = nextCycleStart && nextCycleStart < cycle.end_date
          ? nextCycleStart
          : cycle.end_date;
        if (cycle.id === activeCycle?.id) {
          const relatedDates = [
            ...transactions.filter(transaction => transaction.cycle_id === cycle.id).map(transaction => transaction.date),
            ...quickDeductionLedger.filter(item => item.cycleId === cycle.id).map(item => item.date),
            getLocalDateString(),
          ];
          cycleEnd = [cycleEnd, ...relatedDates].sort().at(-1)!;
        }
        const periodStart = cycle.start_date > monthStart ? cycle.start_date : monthStart;
        const periodEnd = cycleEnd < monthEnd ? cycleEnd : monthEnd;
        return { cycle, periodStart, periodEnd };
      })
      .filter(({ periodStart, periodEnd }) => periodStart <= periodEnd)
      .reverse()
      .map(({ cycle, periodStart, periodEnd }) => {
        const dailySpent = new Map<string, number>();
        const cycleRegularExpenses = transactions.filter(t =>
          t.cycle_id === cycle.id &&
          t.date >= periodStart &&
          t.date <= periodEnd &&
          t.type === 'expense' &&
          !countsTowardCycleSpending(t) &&
          t.category !== 'Savings Sweep' &&
          t.category !== 'Debt' &&
          t.category !== 'Debt Settlement'
        );
        for (const transaction of cycleRegularExpenses) {
          dailySpent.set(transaction.date,
            (dailySpent.get(transaction.date) ?? 0) + Math.abs(transaction.amount));
        }
        const dailyTotals: { date: string; amount: number }[] = [];
        const date = new Date(`${periodStart}T12:00:00`);
        const finalDate = new Date(`${periodEnd}T12:00:00`);
        while (date <= finalDate) {
          const dateString = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
          dailyTotals.push({ date: dateString, amount: dailySpent.get(dateString) ?? 0 });
          date.setDate(date.getDate() + 1);
        }
        const total = dailyTotals.reduce((sum, item) => sum + item.amount, 0);

        return { cycle, periodStart, periodEnd, dailyTotals, total };
      })
      .filter(({ cycle, total }) => cycle.id === activeCycle?.id || total > 0);

    return (
      <div className={forPrint ? "print-statement hidden print:block" : "history-statement"}>
        <header className="print-statement-header">
          <div>
            <p>Vault</p>
            <h1>Monthly Statement</h1>
            <time dateTime={printPrefix}>{monthName}</time>
          </div>
          <div className="print-statement-total">
            <span>Net Ledger Balance</span>
            <strong>Rs. {(printIncome - printExpenses - printCycleTransactionSpent - printSweeps).toLocaleString()}</strong>
          </div>
        </header>

        <div className={forPrint ? "print-statement-summary grid grid-cols-2 gap-4" : "history-statement-summary"}>
          {renderSection("Monthly Summary", <>
            <div className="flex justify-between text-xs font-mono">
              <span>Opening Inflows:</span>
              <span>Rs. {printIncome.toLocaleString()}</span>
            </div>
            <div className="flex justify-between text-xs font-mono">
              <span>Period Expenses Logged:</span>
              <span>Rs. {printExpenses.toLocaleString()}</span>
            </div>
            <div className="flex justify-between text-xs font-mono">
              <span>Day Cycle Deductions:</span>
              <span>Rs. {printTotalCycleDeductions.toLocaleString()}</span>
            </div>
            <div className="flex justify-between text-xs font-mono">
              <span>Deposited to Savings:</span>
              <span>Rs. {printSweeps.toLocaleString()}</span>
            </div>
          </>)}

          {renderSection("Spending by Category", <>
            <div className="flex justify-between text-xs font-mono">
              <span>Food & Groceries:</span>
              <span>Rs. {foodExpenses.toLocaleString()}</span>
            </div>
            <div className="flex justify-between text-xs font-mono">
              <span>Commutes & Highway:</span>
              <span>Rs. {travelExpenses.toLocaleString()}</span>
            </div>
            <div className="flex justify-between text-xs font-mono">
              <span>Rent & Utility Bills:</span>
              <span>Rs. {rentUtilityExpenses.toLocaleString()}</span>
            </div>
            <div className="flex justify-between text-xs font-mono">
              <span>General & Other:</span>
              <span>Rs. {generalExpenses.toLocaleString()}</span>
            </div>
          </>)}
        </div>

        {renderSection("Wallet Activity", <div className="statement-wallet-activity">
          {renderSection("Income & Money In", renderWalletActivity(walletActivity.filter(item => item.amount > 0), true))}
          {renderSection("Hand Money Outflows", renderWalletActivity(walletOutflows('Hand Money')))}
          {renderSection("Bank Money Outflows", renderWalletActivity(walletOutflows('Bank Money')))}
          {(['Option Money', 'Unspecified'] as const).map(wallet => {
            const items = walletOutflows(wallet);
            return items.length > 0 && (
              <React.Fragment key={wallet}>
                {renderSection(wallet === 'Unspecified' ? 'Outflows With Unspecified Wallet' : 'Option Money Outflows', renderWalletActivity(items))}
              </React.Fragment>
            );
          })}
        </div>)}

        {showDebtHistory && renderSection("Debt Transactions", renderWalletActivity(debtActivity, true, 'Net Debt Movement'))}

        {renderSection("Day Cycle Deductions", <>
          {printDayCycleTransactions.length === 0 && printCycleDeductions.length === 0 ? (
            <p className="text-xs italic text-gray-500 text-center py-2">No Day Cycle deductions recorded for this period.</p>
          ) : (
            <table className="w-full text-xs font-mono">
              <thead>
                <tr className="border-b border-black text-left">
                  <th className="pb-1 w-1/4">Date</th>
                  <th className="pb-1 w-1/2">Description</th>
                  <th className="pb-1 text-right w-1/4">Amount</th>
                </tr>
              </thead>
              <tbody>
                {printDayCycleTransactions.map(t => (
                  <tr key={t.id} {...forPrint || !isFixedOutflowExpense(t) ? {} : swipeHandlers<HTMLTableRowElement>(`history-${t.id}`)}>
                    <td className="py-1">{t.date}</td>
                    <td className="py-1">
                      {t.description.replace('[Bank]', '').replace('[Hand]', '').replace('[Option]', '').replace('[DayCycle]', '').trim()}
                    </td>
                    {renderTransactionAmount(t, `-Rs. ${Math.abs(t.amount).toLocaleString()}`, isFixedOutflowExpense(t))}
                  </tr>
                ))}
                {printCycleDeductions.map((item, index) => (
                  <tr key={`cycle-deduction-${index}`}>
                    <td className="py-1">{item.date}</td>
                    <td className="py-1">{item.description || (item.mode === 'custom' ? 'Custom remaining deduction' : 'Quick remaining deduction')}</td>
                    <td className="py-1 text-right">-Rs. {item.amount.toLocaleString()}</td>
                  </tr>
                ))}
                <tr className="print-statement-subtotal">
                  <th scope="row" colSpan={2} className="text-left">Total Day Cycle Deductions</th>
                  <td className="text-right">-Rs. {printTotalCycleDeductions.toLocaleString()}</td>
                </tr>
              </tbody>
            </table>
          )}
        </>)}

        {printCycleSummary.length > 0 && (
          renderSection("Cycle Daily Spending", <>
            {printCycleSummary.map(({ cycle, periodStart, periodEnd, dailyTotals, total }) => (
              <div key={cycle.id} className="print-statement-cycle">
                <p className="font-bold">
                  {periodStart.replaceAll('-', '.')}
                  {` - ${periodEnd.replaceAll('-', '.')}`}
                </p>
                <p className="break-words">
                  {dailyTotals.map(({ date, amount }) => `${date.slice(8)}: ${amount.toLocaleString()}`).join(' · ')}
                </p>
                <p className="text-right font-bold">Monthly cycle spending: Rs. {total.toLocaleString()}</p>
              </div>
            ))}
          </>)
        )}

        {renderSection("Transaction Log", <>
          {logDays.length === 0 ? (
            <p className="text-xs italic text-gray-500 text-center py-4">No transactions recorded for this period.</p>
          ) : forPrint ? renderLogTable(logDays) : (
            <div className="history-statement-log-days">
              {logDays.map(day => (
                <React.Fragment key={day.date}>
                  {renderSection(`${day.date} ? Rs. ${day.spent.toLocaleString()} spent`, renderLogTable([day]))}
                </React.Fragment>
              ))}
            </div>
          )}
        </>)}

        {forPrint && <footer className="print-statement-footer">
          <span>Security ID Reference: VAULT-OFFICIAL-{monthName.replace(' ', '-').toUpperCase()}</span>
          <span>Ledger Officer Sign: __________________________</span>
        </footer>}
      </div>
    );
  }

  // TAB 1 RENDER: THE VAULT & TRUST
  function renderVaultAndTrust() {
    return (
      <div className="glass-panel rounded-xl bg-slate-surface/40 border border-slate-border p-5 space-y-5">
        
        {/* Glowing Master Vault block */}
        <div className="text-center bg-obsidian-light/60 p-5 rounded-xl border border-slate-border/30 relative">
          <div className="absolute top-2 right-2 flex items-center gap-1 text-[9px] uppercase tracking-wider text-champagne bg-champagne/10 border border-champagne/20 px-2 py-0.5 rounded">
            <Landmark className="h-3 w-3" /> Master Vaults
          </div>
          <span className="text-[10px] uppercase text-slate-muted block font-semibold">Total Savings</span>
          <span className="font-mono text-2xl md:text-3xl font-bold text-gold-glow mt-1 block">
            Rs. {savingMoney.toLocaleString()}
          </span>
        </div>

        {/* Fixed Outflows */}
        <div className="space-y-3">
          <h4 className="text-xs uppercase text-slate-muted font-bold tracking-wider">Fixed Outflows</h4>
          <div className="grid grid-cols-1 gap-3">
            
            {outflows.map((outflow) => {
              const isPaid = outflow.status === 'Paid';
              const isPaying = payingOutflowId === outflow.id;
              return (
                <div key={outflow.id} className="bg-obsidian/30 p-3 rounded-lg border border-slate-border/20 space-y-2">
                  <div className="flex justify-between items-center gap-2">
                    <div className="flex-1 min-w-0">
                      <input
                        type="text"
                        value={outflow.title}
                        onChange={(e) => handleUpdateOutflow(outflow.id, 'title', e.target.value)}
                        className="bg-transparent border-none text-slate-muted text-[10px] block font-medium w-full focus:outline-none active:bg-white/5 rounded focus:bg-obsidian/60 px-1 py-0.5"
                      />
                      <div className="flex items-center gap-1 mt-0.5">
                        <span className="text-xs text-charcoal dark:text-[#E0E0E0] font-semibold font-mono">Rs.</span>
                        <input
                          type="number"
                          value={outflow.amount}
                          onChange={(e) => handleUpdateOutflow(outflow.id, 'amount', e.target.value)}
                          className="bg-transparent border-none text-xs text-charcoal dark:text-[#E0E0E0] font-semibold font-mono w-24 focus:outline-none active:bg-white/5 rounded focus:bg-obsidian/60 px-1"
                        />
                      </div>
                    </div>
                    
                    {!isPaying && (
                      <button 
                        onClick={() => {
                          if (isPaid) {
                            handleUnpayOutflow(outflow);
                          } else {
                            setPayingOutflowId(outflow.id);
                            setOutflowSource('bank');
                          }
                        }}
                        className={`text-[9px] uppercase font-mono px-3 rounded border transition-all duration-300 min-h-[44px] min-w-[50px] flex items-center justify-center active:scale-95 ${
                          isPaid 
                            ? 'bg-emerald/10 text-emerald border-emerald/30 font-bold' 
                            : 'bg-amber/10 text-amber border-amber/30 active:bg-emerald/5 active:text-emerald active:border-emerald/20 font-bold'
                        }`}
                      >
                        {outflow.status}
                      </button>
                    )}
                  </div>

                  {isPaying && (
                    <div className="p-2 bg-obsidian/60 rounded border border-slate-border/30 flex flex-col gap-2">
                      <div className="flex items-center justify-between text-[9px]">
                        <span className="text-slate-muted font-bold uppercase">Pay Outflow From:</span>
                        <div className="flex border border-slate-border/50 rounded bg-obsidian/30 p-0.5">
                          <button
                            type="button"
                            onClick={() => setOutflowSource('hand')}
                            className={`px-2 py-0.5 text-[8px] font-bold rounded transition-all ${
                              outflowSource === 'hand'
                                ? 'bg-champagne text-obsidian'
                                : 'text-slate-muted active:text-white'
                            }`}
                          >
                            Hand
                          </button>
                          <button
                            type="button"
                            onClick={() => setOutflowSource('bank')}
                            className={`px-2 py-0.5 text-[8px] font-bold rounded transition-all ${
                              outflowSource === 'bank'
                                ? 'bg-champagne text-obsidian'
                                : 'text-slate-muted active:text-white'
                            }`}
                          >
                            Bank
                          </button>
                        </div>
                      </div>
                      <div className="flex justify-end gap-2 text-[10px]">
                        <button
                          type="button"
                          onClick={() => setPayingOutflowId(null)}
                          className="text-slate-muted border border-slate-border/30 px-2.5 py-1 rounded active:scale-95 transition-all"
                        >
                          Cancel
                        </button>
                        <button
                          type="button"
                          onClick={() => handlePayOutflow(outflow)}
                          className="bg-champagne text-obsidian font-bold px-3 py-1 rounded shadow-gold-glow active:scale-95 transition-all"
                        >
                          Confirm Pay
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              );
            })}

          </div>
        </div>

        {/* Trust Ledger */}
        <div className="space-y-3">
          <h4 className="text-xs uppercase text-slate-muted font-bold tracking-wider">Trust Ledger</h4>
          <div className="space-y-2">
            {debts.length === 0 ? (
              <p className="text-xs text-slate-muted italic text-center py-2">No trust ledgers active</p>
            ) : (
              debts.map((d) => {
                const isLent = d.amount > 0;
                return renderSwipeActions(`debt-${d.id}`, (
                  <div className="p-3 space-y-1.5">
                    <div className="flex justify-between items-center">
                      <span className="text-xs font-semibold text-charcoal dark:text-[#E0E0E0]">{d.person_name}</span>
                      <span className={`font-mono text-xs font-semibold ${isLent ? 'text-emerald' : 'text-crimson'}`}>
                        {isLent ? '+' : '-'}Rs. {Math.abs(d.amount).toLocaleString()}
                      </span>
                    </div>

                    {d.description && (
                      <p className="text-[10px] text-slate-muted italic">{d.description}</p>
                    )}

                    <div className="flex justify-between items-center text-[9px]">
                      <span className={isLent ? 'text-emerald' : 'text-crimson'}>
                        {isLent ? 'Lent (Receivable)' : 'Borrowed (Payable)'}
                      </span>

                      {settlingDebtId !== d.id && (
                        <button
                          onClick={() => {
                            setSettlingDebtId(d.id);
                            setSettleAmount(Math.abs(d.amount).toString());
                            setSettleSource('hand');
                          }}
                          className="text-[9px] uppercase font-bold text-champagne active:underline transition-all min-h-[44px] px-3.5 flex items-center justify-center active:scale-95"
                        >
                          Settle
                        </button>
                      )}
                    </div>

                    {settlingDebtId === d.id && (
                      <div className="mt-2 p-2 bg-obsidian/60 rounded border border-slate-border/30 space-y-2" onClick={(e) => e.stopPropagation()}>
                        <div className="flex items-center gap-2">
                          <label className="text-[8px] uppercase text-slate-muted font-bold flex-1">Settle Amount</label>
                          <input
                            type="number"
                            placeholder="Amount"
                            value={settleAmount}
                            onChange={(e) => setSettleAmount(e.target.value)}
                            className="w-24 bg-slate-50 dark:bg-[#1B2623] text-[10px] text-charcoal dark:text-[#E0E0E0] border border-slate-200 dark:border-slate-700/50 rounded px-1.5 py-1 focus:outline-none font-mono"
                          />
                        </div>
                        <div className="flex items-center gap-2">
                          <label className="text-[8px] uppercase text-slate-muted font-bold flex-1">Wallet Source</label>
                          <div className="flex border border-slate-border/50 rounded bg-obsidian/30 p-0.5">
                            <button
                              type="button"
                              onClick={() => setSettleSource('hand')}
                              className={`px-2.5 py-0.5 text-[8px] font-bold rounded transition-all ${
                                settleSource === 'hand'
                                  ? 'bg-champagne text-obsidian'
                                  : 'text-slate-muted active:text-white'
                              }`}
                            >
                              Hand
                            </button>
                            <button
                              type="button"
                              onClick={() => setSettleSource('bank')}
                              className={`px-2.5 py-0.5 text-[8px] font-bold rounded transition-all ${
                                settleSource === 'bank'
                                  ? 'bg-champagne text-obsidian'
                                  : 'text-slate-muted active:text-white'
                              }`}
                            >
                              Bank
                            </button>
                          </div>
                        </div>
                        <div className="flex gap-2 justify-end">
                          <button
                            type="button"
                            onClick={() => setSettlingDebtId(null)}
                            className="text-slate-muted text-[10px] border border-slate-border/30 px-2 py-0.5 rounded active:scale-95 transition-all"
                          >
                            Cancel
                          </button>
                          <button
                            type="button"
                            onClick={() => handleSettleDebt(d.id)}
                            className="bg-champagne text-obsidian text-[10px] font-bold px-3.5 py-0.5 rounded shadow-gold-glow active:scale-95 transition-all"
                          >
                            Pay
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                ), {
                  edit: () => handleStartEditDebt(d),
                  remove: () => handleDeleteDebt(d.id),
                  label: 'trust ledger',
                }, { className: 'rounded-lg border border-slate-border/20' });
              })
            )}
          </div>
        </div>

        {/* Quick Notebook Section */}
        <div className="space-y-3 pt-4 border-t border-slate-100 dark:border-slate-800/40">
          <div className="flex justify-between items-center">
            <div className="flex items-center gap-1.5">
              <Edit3 className="h-4 w-4 text-sage" strokeWidth={2} />
              <h4 className="text-xs uppercase text-slate-muted font-bold tracking-wider">Vault Scratchpad</h4>
            </div>
            <div className="flex items-center gap-1.5">
              {isSavingNotebook ? (
                <span className="flex items-center gap-1 text-[9px] font-mono text-amber-500 font-bold">
                  <span className="h-1.5 w-1.5 rounded-full bg-amber-500 animate-pulse" />
                  Saving
                </span>
              ) : (
                <span className="flex items-center gap-1 text-[9px] font-mono text-emerald font-bold">
                  <span className="h-1.5 w-1.5 rounded-full bg-emerald" />
                  Auto-saved
                </span>
              )}
            </div>
          </div>

          <div className="glass-panel p-3.5 rounded-2xl bg-white dark:bg-[#151D1B] border border-slate-100 dark:border-slate-800/50 shadow-sm space-y-3">
            {/* Quick Action Tags Bar */}
            <div className="flex items-center gap-1.5 overflow-x-auto pb-1 no-scrollbar text-[9px] font-mono scroll-smooth">
              <button
                type="button"
                onClick={() => {
                  const today = new Date();
                  const dateStr = `[${String(today.getDate()).padStart(2, '0')}/${String(today.getMonth() + 1).padStart(2, '0')}]: `;
                  handleAddNotebookTag(dateStr);
                }}
                className="bg-slate-100 dark:bg-[#1C2623] hover:bg-slate-200 dark:hover:bg-slate-800 text-charcoal dark:text-white px-2 py-1 rounded border border-slate-200/50 dark:border-slate-700/50 flex-shrink-0 cursor-pointer active:scale-95 transition-all font-semibold"
              >
                + Date
              </button>
              <button
                type="button"
                onClick={() => handleAddNotebookTag('[TODO] ')}
                className="bg-slate-100 dark:bg-[#1C2623] hover:bg-slate-200 dark:hover:bg-slate-800 text-charcoal dark:text-white px-2 py-1 rounded border border-slate-200/50 dark:border-slate-700/50 flex-shrink-0 cursor-pointer active:scale-95 transition-all font-semibold"
              >
                + Todo
              </button>
              <button
                type="button"
                onClick={() => handleAddNotebookTag('[SETTLE] ')}
                className="bg-slate-100 dark:bg-[#1C2623] hover:bg-slate-200 dark:hover:bg-slate-800 text-charcoal dark:text-white px-2 py-1 rounded border border-slate-200/50 dark:border-slate-700/50 flex-shrink-0 cursor-pointer active:scale-95 transition-all font-semibold"
              >
                + Settle
              </button>
              <button
                type="button"
                onClick={() => handleAddNotebookTag('[URGENT] ')}
                className="bg-red-50 dark:bg-rose-950/30 text-rose-600 dark:text-rose-400 px-2 py-1 rounded border border-red-100 dark:border-rose-900/40 flex-shrink-0 cursor-pointer active:scale-95 transition-all font-semibold"
              >
                + Urgent
              </button>
              <div className="w-[1px] h-3 bg-slate-200 dark:bg-slate-800 flex-shrink-0 mx-0.5" />
              <button
                type="button"
                onClick={() => handleAddNotebookTag('Rs. 500')}
                className="bg-slate-50 dark:bg-[#1B2623]/40 text-sage px-2 py-1 rounded border border-slate-100 dark:border-slate-800/40 flex-shrink-0 cursor-pointer active:scale-95 transition-all"
              >
                + Rs. 500
              </button>
              <button
                type="button"
                onClick={() => handleAddNotebookTag('Rs. 1,000')}
                className="bg-slate-50 dark:bg-[#1B2623]/40 text-sage px-2 py-1 rounded border border-slate-100 dark:border-slate-800/40 flex-shrink-0 cursor-pointer active:scale-95 transition-all"
              >
                + Rs. 1k
              </button>
              <button
                type="button"
                onClick={() => handleAddNotebookTag('Rs. 5,000')}
                className="bg-slate-50 dark:bg-[#1B2623]/40 text-sage px-2 py-1 rounded border border-slate-100 dark:border-slate-800/40 flex-shrink-0 cursor-pointer active:scale-95 transition-all"
              >
                + Rs. 5k
              </button>
            </div>

            {/* Ruled Notebook Paper Sheet */}
            <div className="relative rounded-xl overflow-hidden border border-slate-200/60 dark:border-slate-800/80 shadow-inner">
              {/* Paper bookmark sticker */}
              <div className="absolute top-0 right-4 w-6 h-4 bg-amber-500/80 dark:bg-amber-600/80 rounded-b-md shadow-sm z-20 flex items-center justify-center">
                <div className="w-1 h-1 rounded-full bg-white/60" />
              </div>
              
              <textarea
                id="vault-notebook-textarea"
                value={notebookText}
                onChange={(e) => setNotebookText(e.target.value)}
                placeholder="Draft trust settlements, pending bills, or reminders here. Auto-saves as you type..."
                className="w-full min-h-[160px] max-h-[300px] text-xs font-mono font-medium p-4 pt-5 pl-8 focus:outline-none resize-y transition-all text-charcoal dark:text-slate-100 bg-[#FCF9F2] dark:bg-[#181F1D]"
                style={{
                  lineHeight: '24px',
                  backgroundImage: theme === 'light' 
                    ? 'linear-gradient(to bottom, transparent 23px, #e9e5d9 23px)' 
                    : 'linear-gradient(to bottom, transparent 23px, #2A3633 23px)',
                  backgroundSize: '100% 24px',
                  borderLeft: theme === 'light' ? '2px solid #fda4af' : '2px solid #881337',
                }}
              />
            </div>

            {/* Notebook Footer Toolbar */}
            {renderSwipeActions('notebook-footer', (
              <div className="flex justify-between items-center text-[10px] text-slate-muted">
                <span>{notebookText.length} characters | {notebookText.split('\n').filter(Boolean).length} lines</span>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={handleCopyNotebook}
                    className={`px-3 py-1 font-semibold rounded transition-all active:scale-95 flex items-center gap-1 cursor-pointer ${
                      copiedNotebook
                        ? 'bg-emerald text-white shadow-sm'
                        : 'bg-slate-100 dark:bg-[#1C2623] text-charcoal dark:text-white border border-slate-200/50 dark:border-slate-700/50'
                    }`}
                  >
                    {copiedNotebook ? (
                      <>
                        <Check className="h-3 w-3" />
                        Copied!
                      </>
                    ) : (
                      <>
                        <FileText className="h-3 w-3" />
                        Copy All
                      </>
                    )}
                  </button>
                </div>
              </div>
            ), { label: 'notebook contents', remove: handleClearNotebook }, { className: 'rounded-lg' })}
          </div>
        </div>

      </div>
    );
  }

  // TAB 2 RENDER: TODAY LEDGER (Timeline)
  function renderTodayLedger() {
    const todayStr = getLocalDateString();
    const todayTransactions = transactions.filter(t =>
      t.date &&
      t.date >= todayStr &&
      t.category !== 'Debt' &&
      t.category !== 'Debt Settlement' &&
      !isFixedOutflowExpense(t) &&
      !t.description.includes('[DayCycle]')
    );
    const groupedTimelineToday = groupTransactionsByDate(todayTransactions);

    return (
      <div className="glass-panel p-6 space-y-6">
        <div className="flex justify-between items-center">
          <h3 className="text-xs font-bold tracking-wider uppercase text-charcoal">Today Ledger</h3>
          <span className="text-[9px] text-sage font-bold bg-slate-100 px-2.5 py-1 rounded-full border border-slate-200/50">
            Archived Daily Streams
          </span>
        </div>

        {/* Date Grouped Timeline container */}
        <div className="space-y-4 max-h-[480px] overflow-y-auto pr-1">
          {todayTransactions.length === 0 ? (
            <p className="text-xs text-sage italic text-center py-10">No ledger entries logged today</p>
          ) : (
            Object.entries(groupedTimelineToday).map(([dateStr, items]) => {
              const dailyTotal = calculateDailyTotal(items);
              return (
                <div key={dateStr} className="space-y-3">
                  {/* Daily Subheader */}
                  <div className="flex justify-between items-center bg-slate-50 px-3 py-2 rounded-xl border-l-4 border-champagne text-xs font-bold">
                    <span className="text-charcoal">{dateStr}</span>
                    <span className="text-sage">Total spent: <span className="text-charcoal font-bold">Rs. {dailyTotal.toLocaleString()}</span></span>
                  </div>

                  {/* Transactions listed under day */}
                  <div className="space-y-2 pl-1">
                    {items
                      .filter(t => t.type === 'expense')
                      .map(t => {
                      const isExpense = t.type === 'expense';
                      const isBank = t.description.startsWith('[Bank]');
                      const isOption = t.description.startsWith('[Option]');
                      
                      // Remove prefix to clean rendering description
                      let descClean = t.description;
                      if (descClean.startsWith('[Bank]')) descClean = descClean.replace('[Bank]', '').trim();
                      if (descClean.startsWith('[Hand]')) descClean = descClean.replace('[Hand]', '').trim();
                      if (descClean.startsWith('[Option]')) descClean = descClean.replace('[Option]', '').trim();
                      descClean = descClean.replace('[DayCycle]', '').trim();

                      return renderSwipeActions(`today-${t.id}`, (
                        <div className="flex items-center gap-3 p-3 text-left">
                          {/* Avatar icon */}
                          {getTransactionAvatar(t.category, t.description, t.type)}

                          {/* Middle content */}
                          <div className="flex-1 min-w-0">
                            <div className="flex items-center gap-1.5">
                              <span className={`text-[8px] uppercase px-1.5 py-0.5 rounded-full font-bold ${
                                isBank
                                  ? 'bg-blue-50 text-blue-600 border border-blue-100/50'
                                  : isOption
                                    ? 'bg-purple-50 text-purple-600 border border-purple-100/50'
                                    : 'bg-amber-50 text-amber-600 border border-amber-100/50'
                              }`}>
                                {isBank ? 'Bank' : isOption ? 'Option' : 'Hand'}
                              </span>
                              <span className="text-[9px] text-sage font-semibold">{t.category}</span>
                            </div>
                            <p className="text-xs font-semibold text-charcoal mt-1 leading-tight">{descClean}</p>
                          </div>

                          {/* Amount */}
                          <div className="flex items-center gap-1 flex-shrink-0">
                            <span className={`font-sans text-xs font-black mr-2 ${isExpense ? 'text-rose-500' : 'text-emerald-600'}`}>
                              {isExpense ? '-' : '+'}Rs. {Math.abs(t.amount).toLocaleString()}
                            </span>
                          </div>
                        </div>
                      ), transactionActions(t), { className: 'rounded-2xl border border-slate-100' });
                    })}
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>
    );
  }

  // TAB 3 RENDER: DAY CYCLES
  function renderCycles() {
    const expensePercent = totalCycleIncome > 0 ? (cycleExpenses / totalCycleIncome) * 100 : 0;

    // Group active cycle transactions by date
    const groupedCycleTransactions = cycleTransactions.reduce((acc: { [key: string]: Transaction[] }, t) => {
      if (!t.date) return acc;
      if (!acc[t.date]) acc[t.date] = [];
      acc[t.date].push(t);
      return acc;
    }, {});

    // Include quick deductions even if there is no transaction ledger entry.
    const quickDeductionDates = activeCycle
      ? quickDeductionLedger
          .filter(item => item.cycleId === activeCycle.id)
          .map(item => item.date)
      : [];
    // Show every calendar day in the active cycle, including days without entries.
    // An active cycle can continue past its planned end date, so keep its ledger
    // visible through today and through any later transaction already recorded.
    const cycleDates = new Set([...Object.keys(groupedCycleTransactions), ...quickDeductionDates]);
    let cycleDisplayEndDate = activeCycle?.end_date;
    if (activeCycle) {
      const today = new Date().toISOString().slice(0, 10);
      const lastCycleTransactionDate = Object.keys(groupedCycleTransactions).sort().at(-1);
      const lastDate = [
        activeCycle.end_date,
        today,
        lastCycleTransactionDate ?? activeCycle.start_date,
        ...quickDeductionDates,
      ]
        .sort()
        .at(-1)!;
      cycleDisplayEndDate = lastDate;
      const date = new Date(`${activeCycle.start_date}T12:00:00`);
      const endDate = new Date(`${lastDate}T12:00:00`);
      while (date <= endDate) {
        cycleDates.add(`${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`);
        date.setDate(date.getDate() + 1);
      }
    }
    // Sort dates chronologically newest first
    const sortedCycleDates = Array.from(cycleDates).sort((a, b) => b.localeCompare(a));

    const calculateDailySpent = (items: Transaction[] = [], date: string) => {
      const transactionSpent = items
        .filter(countsTowardCycleSpending)
        .reduce((sum, t) => sum + Math.abs(t.amount), 0);
      const quickSpent = activeCycle
        ? quickDeductionLedger
            .filter(item => item.cycleId === activeCycle.id && item.date === date)
            .reduce((sum, item) => sum + item.amount, 0)
        : 0;
      return transactionSpent + quickSpent;
    };

    return (
      <div className="glass-panel p-6 space-y-6">
        <div className="flex justify-between items-center">
          <h3 className="text-xs font-bold tracking-wider uppercase text-charcoal">Day Cycle</h3>
          {activeCycle && (
            <span className="text-[9px] font-bold text-champagne bg-champagne/10 border border-champagne/20 px-2.5 py-1 rounded-full">
              Active Cycle
            </span>
          )}
        </div>
        {activeCycle && (
          <p className="text-[10px] font-bold text-sage">
            Cycle dates: {activeCycle.start_date} to {cycleDisplayEndDate}
          </p>
        )}

        {/* Metrics Grid */}
        <div className="space-y-4 bg-slate-50 p-4 rounded-2xl border border-slate-100/50">
          <div className="grid grid-cols-3 gap-3 text-center text-[10px]">
            <div className="bg-white border border-slate-100 p-2.5 rounded-xl relative group/income shadow-sm">
              <span className="text-sage block font-bold uppercase tracking-wider text-[8px] mb-1">Base Income</span>
              {editingCycleIncome ? (
                <div className="flex items-center gap-1.5 mt-1 justify-center">
                  <input
                    type="number"
                    value={cycleIncomeValue}
                    onChange={(e) => setCycleIncomeValue(e.target.value)}
                    className="bg-slate-50 border border-slate-200 rounded px-1.5 py-0.5 text-xs font-sans font-bold text-charcoal text-center focus:outline-none w-20"
                    onKeyDown={(e) => e.key === 'Enter' && handleSaveCycleIncome()}
                    onBlur={handleSaveCycleIncome}
                    autoFocus
                  />
                  <button 
                    type="button"
                    onClick={handleSaveCycleIncome}
                    className="bg-charcoal p-1 rounded-lg text-white active:scale-95 flex items-center justify-center cursor-pointer"
                  >
                    <Check className="h-3 w-3" strokeWidth={2} />
                  </button>
                </div>
              ) : (
                renderSwipeActions('cycle-base-income', (
                  <span 
                    onDoubleClick={handleStartEditCycleIncome}
                    className="font-sans text-xs text-charcoal font-extrabold cursor-pointer transition-colors"
                    title="Double click to edit Base Income"
                  >
                    Rs. {cycleBaseIncome.toLocaleString()}
                  </span>
                ), { label: 'base income', edit: handleStartEditCycleIncome }, { className: 'rounded-lg' })
              )}
            </div>
            <div className="bg-white border border-slate-100 p-2.5 rounded-xl shadow-sm">
              <span className="text-sage block font-bold uppercase tracking-wider text-[8px] mb-1">Total Spent</span>
              <span className="font-sans text-xs text-rose-500 font-extrabold mt-1.5 block">Rs. {cycleExpenses.toLocaleString()}</span>
            </div>
            <div className="bg-white border border-slate-100 p-2.5 rounded-xl shadow-sm">
              <span className="text-sage block font-bold uppercase tracking-wider text-[8px] mb-1">Remaining</span>
              <span className="font-sans text-xs text-charcoal font-extrabold mt-1.5 block">Rs. {remainingCycleBalance.toLocaleString()}</span>
            </div>
          </div>

          {/* Progress bar */}
          <div className="space-y-1">
            <div className="flex justify-between text-[9px] text-sage font-bold uppercase tracking-wider">
              <span>Day Cycle Budget Used</span>
              <span>{expensePercent.toFixed(0)}%</span>
            </div>
            <div className="h-2 w-full bg-slate-200/50 rounded-full overflow-hidden">
              <div 
                className="h-full bg-gradient-to-r from-rose-400 to-amber-400 transition-all duration-500 rounded-full" 
                style={{ width: `${Math.min(expensePercent, 100)}%` }} 
              />
            </div>
          </div>
        </div>

        {/* Day Cycle-only quick controls */}
        <div className="grid gap-3 rounded-2xl border border-slate-100 bg-slate-50 p-4">
          <div>
            <p className="text-[10px] font-bold uppercase tracking-wider text-sage">Day Count</p>
            <p className="mt-1 text-xl font-extrabold text-charcoal">Day {new Set(cycleTransactions.map(t => t.date)).size}</p>
            <p className="text-[10px] text-sage">Days with transactions in this cycle</p>
          </div>

          <div className="border-t border-slate-200/50 pt-3">
            <p className="mb-2 text-[10px] font-bold uppercase tracking-wider text-sage">Quick remaining deduction</p>
            <label className="flex min-h-[44px] cursor-pointer items-center gap-3">
              <input
                type="checkbox"
                checked={customQuickDeduction}
                onChange={(event) => setCustomQuickDeduction(event.target.checked)}
                className="h-4 w-4 accent-charcoal dark:accent-[#4DB6AC]"
              />
              <span className="text-xs font-bold text-charcoal dark:text-[#E0E0E0]">
                Custom deduction
              </span>
            </label>

            {!customQuickDeduction ? (
              <>
                <div className="mt-2 flex gap-2">
                  <span className="relative flex-1">
                    <span className="absolute left-3 top-1/2 -translate-y-1/2 text-[10px] font-bold text-sage">Rs.</span>
                    <input
                      type="number"
                      min="0"
                      step="1"
                      value={quickDeductionAmount}
                      onChange={(event) => setQuickDeductionAmount(event.target.value)}
                      className="w-full rounded-xl border border-slate-200 bg-white py-3 pl-8 pr-3 text-sm font-bold text-charcoal"
                      aria-label="Quick deduction amount"
                    />
                  </span>
                  <button
                    type="button"
                    onClick={handleQuickCycleDeduction}
                    className="flex min-h-[44px] min-w-[44px] items-center justify-center rounded-full bg-rose-500 text-white"
                    aria-label="Subtract quick deduction"
                  >
                    <Minus className="h-4 w-4" />
                  </button>
                </div>
                <p className="mt-2 text-[9px] font-medium text-sage">
                  One quick deduction per day. This does not change Hand or Bank Money.
                </p>
              </>
            ) : (
              <>
                <div className="mt-2 grid grid-cols-2 gap-2">
                  <span className="relative">
                    <span className="absolute left-3 top-1/2 -translate-y-1/2 text-[10px] font-bold text-sage">Rs.</span>
                    <input
                      type="number"
                      min="0"
                      step="1"
                      value={customQuickAmount}
                      onChange={(event) => setCustomQuickAmount(event.target.value)}
                      className="w-full rounded-xl border border-slate-200 bg-white py-3 pl-8 pr-3 text-sm font-bold text-charcoal"
                      placeholder="Amount"
                      aria-label="Custom deduction amount"
                    />
                  </span>
                  <input
                    type="text"
                    value={customQuickDescription}
                    onChange={(event) => setCustomQuickDescription(event.target.value)}
                    className="w-full rounded-xl border border-slate-200 bg-white px-3 py-3 text-sm text-charcoal"
                    placeholder="Description"
                    aria-label="Custom deduction description"
                  />
                </div>
                <button
                  type="button"
                  onClick={handleCustomQuickCycleDeduction}
                  className="mt-2 flex min-h-[44px] w-full items-center justify-center gap-2 rounded-full bg-rose-500 text-white text-xs font-bold"
                >
                  <Minus className="h-4 w-4" />
                  Deduct amount
                </button>
                <p className="mt-2 text-[9px] font-medium text-sage">
                  No day limit. This does not change Hand or Bank Money.
                </p>
              </>
            )}
          </div>
        </div>

        {/* Dynamic Daily Spent Accordions */}
        <div className="space-y-3 mt-4">
          <h4 className="text-[10px] font-bold uppercase tracking-wider text-sage">Daily Spent Ledger</h4>
          {sortedCycleDates.length === 0 ? (
            <p className="text-xs text-sage italic text-center py-6 bg-slate-50 border border-slate-100 rounded-2xl">No transactions logged in this cycle</p>
          ) : (
            <div className="space-y-2">
              {sortedCycleDates.map(dateStr => {
                const items = groupedCycleTransactions[dateStr] || [];
                const dailySpent = calculateDailySpent(items, dateStr);
                const dailyExpenseItems = items.filter(t =>
                  t.type === 'expense' &&
                  !countsTowardCycleSpending(t) &&
                  !['Debt', 'Debt Settlement', 'Savings Sweep', 'Cycle Income', 'Adjustment'].includes(t.category) &&
                  !t.description.startsWith('[Withdrawal]')
                );
                const dailyExpenseTotal = dailyExpenseItems.reduce((sum, t) => sum + Math.abs(t.amount), 0);
                const cycleExpenseItems = items.filter(t => t.type === 'expense' && countsTowardCycleSpending(t));
                const isExpanded = !!expandedCycleDates[dateStr];

                const renderCycleExpense = (t: Transaction) => {
                  const isBank = t.description.startsWith('[Bank]');
                  const isOption = t.description.startsWith('[Option]');
                  let descClean = t.description;
                  if (descClean.startsWith('[Bank]')) descClean = descClean.replace('[Bank]', '').trim();
                  if (descClean.startsWith('[Hand]')) descClean = descClean.replace('[Hand]', '').trim();
                  if (descClean.startsWith('[Option]')) descClean = descClean.replace('[Option]', '').trim();
                  descClean = descClean.replace('[DayCycle]', '').trim();

                  return renderSwipeActions(`cycle-${t.id}`, (
                    <div className="flex items-center gap-3 p-3 text-left">
                      {getTransactionAvatar(t.category, t.description, t.type)}
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-1.5">
                          <span className={`text-[8px] uppercase px-1.5 py-0.5 rounded-full font-bold ${
                            isBank
                              ? 'bg-blue-50 text-blue-600 border border-blue-100/50'
                              : isOption
                                ? 'bg-purple-50 text-purple-600 border border-purple-100/50'
                                : 'bg-amber-50 text-amber-600 border border-amber-100/50'
                          }`}>
                            {isBank ? 'Bank' : isOption ? 'Option' : 'Hand'}
                          </span>
                          <span className="text-[9px] text-sage font-semibold">{t.category}</span>
                        </div>
                        <p className="text-xs font-semibold text-charcoal mt-1 leading-tight">{descClean}</p>
                      </div>
                      <span className="font-sans text-xs font-black mr-2 text-rose-500">-Rs. {Math.abs(t.amount).toLocaleString()}</span>
                    </div>
                  ), transactionActions(t), { className: 'rounded-2xl border border-slate-100' });
                };
                
                // Format date string for display (e.g., YYYY-MM-DD to DD/MM/YYYY)
                const parts = dateStr.split('-');
                const displayDate = parts.length === 3 ? `${parts[2]}/${parts[1]}/${parts[0]}` : dateStr;

                return (
                  <div key={dateStr} className="border border-slate-100 rounded-2xl overflow-hidden bg-white shadow-sm transition-all duration-200">
                    {/* Date Row Header */}
                    <button
                      type="button"
                      onClick={() => toggleCycleDate(dateStr)}
                      className="w-full flex justify-between items-center min-h-[48px] px-4 py-3 text-xs font-bold transition-all text-charcoal active:scale-[0.99] cursor-pointer"
                    >
                      <span>{displayDate}</span>
                      <div className="flex items-center gap-2">
                        <span className="text-sage">Spent: <span className="text-charcoal font-bold">Rs. {dailySpent.toLocaleString()}</span></span>
                        <ChevronDown className={`h-4 w-4 text-sage transition-transform duration-200 ${isExpanded ? 'rotate-180' : ''}`} strokeWidth={2} />
                      </div>
                    </button>

                    {/* Expandable Panel */}
                    {isExpanded && (
                      <div className="border-t border-slate-100 p-3 space-y-3 bg-slate-50/50">
                        <div className="rounded-xl border border-slate-100 bg-white p-3">
                          <div className="mb-2 flex items-center justify-between">
                            <span className="text-[10px] font-bold uppercase tracking-wider text-sage">Daily expenses</span>
                            <span className="text-[10px] font-bold text-charcoal">Total: Rs. {dailyExpenseTotal.toLocaleString()}</span>
                          </div>
                          {dailyExpenseItems.length === 0 ? (
                            <p className="py-1 text-[10px] italic text-sage">No daily expenses for this date.</p>
                          ) : (
                            <div className="space-y-2">{dailyExpenseItems.map(renderCycleExpense)}</div>
                          )}
                        </div>
                        <div className="rounded-xl border border-rose-100 bg-white p-3">
                          <div className="mb-2 flex items-center justify-between">
                            <span className="text-[10px] font-bold uppercase tracking-wider text-sage">Day Cycle deductions</span>
                            <span className="text-[10px] font-bold text-rose-500">Total: Rs. {dailySpent.toLocaleString()}</span>
                          </div>
                        {activeCycle && quickDeductionLedger
                          .filter(item => item.cycleId === activeCycle.id && item.date === dateStr)
                          .map((item) => {
                            const ledgerIndex = quickDeductionLedger.findIndex(candidate => candidate === item);
                            const isEditing = editingQuickIndex === ledgerIndex;

                            if (isEditing) {
                              return (
                                <div key={`${item.date}-${ledgerIndex}`} className="grid grid-cols-[1fr_1fr_auto] gap-2 rounded-2xl border border-slate-100 bg-white p-3">
                                  <input
                                    type="number"
                                    min="0"
                                    value={editQuickAmount}
                                    onChange={(event) => setEditQuickAmount(event.target.value)}
                                    className="min-w-0 rounded-xl border border-slate-200 px-3 py-2 text-xs font-bold text-charcoal"
                                    aria-label="Edit deduction amount"
                                  />
                                  <input
                                    type="text"
                                    value={editQuickDescription}
                                    onChange={(event) => setEditQuickDescription(event.target.value)}
                                    className="min-w-0 rounded-xl border border-slate-200 px-3 py-2 text-xs text-charcoal"
                                    placeholder="Description"
                                    aria-label="Edit deduction description"
                                  />
                                  <div className="flex gap-1">
                                    <button type="button" onClick={() => handleSaveQuickDeduction(ledgerIndex)} className="flex h-10 w-10 items-center justify-center rounded-full bg-charcoal text-white" title="Save">
                                      <Check className="h-4 w-4" />
                                    </button>
                                    <button type="button" onClick={() => setEditingQuickIndex(null)} className="flex h-10 w-10 items-center justify-center rounded-full border border-slate-200 text-sage" title="Cancel">
                                      <X className="h-4 w-4" />
                                    </button>
                                  </div>
                                </div>
                              );
                            }

                            return renderSwipeActions(`quick-${ledgerIndex}`, (
                              <div className="flex items-center justify-between p-3">
                                <span className="truncate text-xs font-bold text-charcoal">{item.description || 'Quick remaining deduction'}</span>
                                <span className="ml-2 text-xs font-extrabold text-rose-500">- Rs. {item.amount.toLocaleString()}</span>
                              </div>
                            ), {
                              edit: () => handleStartEditQuickDeduction(ledgerIndex, item),
                              remove: () => handleDeleteQuickDeduction(ledgerIndex),
                              label: 'deduction',
                            }, { className: 'rounded-2xl border border-slate-100' });
                          })}
                        {cycleExpenseItems.length > 0 && (
                          <div className="space-y-2">
                            {cycleExpenseItems.map(renderCycleExpense)}
                          </div>
                        )}
                        {dailySpent === 0 && <p className="py-1 text-[10px] italic text-sage">No Day Cycle deductions for this date.</p>}
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Divided Closeout Simulator */}
        <div className="bg-slate-50 p-5 rounded-2xl border border-slate-100/50 space-y-4">
          <div className="flex items-center gap-1.5 border-b border-slate-200/50 pb-2.5">
            <Sparkles className="h-4.5 w-4.5 text-champagne" strokeWidth={1.75} />
            <span className="text-xs font-bold text-charcoal">Simulator & Cycle Controls</span>
          </div>

          {/* Action 1: Sweep Leftover Cash */}
          <div className="space-y-2">
            <span className="text-[10px] uppercase tracking-wider text-sage font-bold block">1. Sweep Leftover Cash</span>
            <div className="flex border border-slate-200 dark:border-slate-750 rounded-xl p-1 bg-white dark:bg-[#1B2623] shadow-sm">
              <button
                type="button"
                onClick={() => setCloseoutSweepBank('wallet-bank')}
                className={`flex-1 py-1.5 text-[10px] font-bold rounded-lg transition-all min-h-[32px] active:scale-95 cursor-pointer ${
                  closeoutSweepBank === 'wallet-bank'
                    ? 'bg-black text-white dark:bg-[#4DB6AC] dark:text-[#0F1916] shadow-sm font-extrabold'
                    : 'text-sage'
                }`}
              >
                Bank Money
              </button>
              <button
                type="button"
                onClick={() => {
                  const firstSavingId = savings.find(s => s.id !== 'wallet-bank' && s.id !== 'wallet-hand' && s.id !== 'wallet-option')?.id || 's-1';
                  setCloseoutSweepBank(firstSavingId);
                }}
                className={`flex-1 py-1.5 text-[10px] font-bold rounded-lg transition-all min-h-[32px] active:scale-95 cursor-pointer ${
                  closeoutSweepBank !== 'wallet-bank'
                    ? 'bg-black text-white dark:bg-[#4DB6AC] dark:text-[#0F1916] shadow-sm font-extrabold'
                    : 'text-sage'
                }`}
              >
                Saving Money
              </button>
            </div>
            
            <div className="flex gap-2">
              <div className="relative flex-1">
                <span className="absolute left-3 top-1/2 -translate-y-1/2 text-[10px] text-sage font-bold">Rs.</span>
                <input
                  type="number"
                  value={closeoutSweepAmount}
                  onChange={(e) => setCloseoutSweepAmount(e.target.value)}
                  className="w-full bg-white dark:bg-[#1B2623] border border-slate-205 dark:border-slate-750 rounded-xl pl-8 pr-3 py-2 text-xs font-sans text-charcoal dark:text-white focus:outline-none shadow-sm"
                  placeholder="Sweep Amount"
                />
              </div>
              <button
                type="button"
                onClick={handlePerformInlineSweep}
                className="bg-black dark:bg-[#4DB6AC] text-white dark:text-[#0F1916] px-4 py-2 rounded-xl text-xs font-bold active:scale-[0.98] cursor-pointer shadow-sm"
              >
                Sweep
              </button>
            </div>
          </div>

          {/* Action 2: Start Next Day Cycle */}
          <div className="space-y-2 pt-3 border-t border-slate-200/50">
            <span className="text-[10px] uppercase tracking-wider text-sage font-bold block">2. Start Next Day Cycle</span>
            <div className="grid grid-cols-3 gap-2">
              <input
                type="date"
                value={nextCycleStartInput}
                onChange={(e) => setNextCycleStartInput(e.target.value)}
                className="w-full bg-white dark:bg-[#1B2623] border border-slate-205 dark:border-slate-750 rounded-xl px-3 py-2 text-xs font-sans text-charcoal dark:text-white focus:outline-none shadow-sm"
                aria-label="Base income date"
              />
              <div className="relative flex-1">
                <span className="absolute left-3 top-1/2 -translate-y-1/2 text-[10px] text-sage font-bold">Rs.</span>
                <input
                  type="number"
                  value={nextCycleIncomeInput}
                  onChange={(e) => setNextCycleIncomeInput(e.target.value)}
                  className="w-full bg-white dark:bg-[#1B2623] border border-slate-205 dark:border-slate-750 rounded-xl pl-8 pr-3 py-2 text-xs font-sans text-charcoal dark:text-white focus:outline-none shadow-sm"
                  placeholder="Starting Income"
                />
              </div>
              <button
                type="button"
                onClick={handlePerformInlineStartNewCycle}
                className="bg-black dark:bg-[#4DB6AC] text-white dark:text-[#0F1916] px-4 py-2 rounded-xl text-xs font-bold active:scale-[0.98] cursor-pointer shadow-sm"
              >
                Start
              </button>
            </div>
          </div>
        </div>

      </div>
    );
  }

  // TAB 4 RENDER: MONTHLY HISTORY (Accordions)
  function renderHistory() {
    // Dynamically calculate the last 3 calendar months relative to today
    const getLastThreeMonths = () => {
      const list = [];
      const today = new Date();
      for (let i = 0; i < 3; i++) {
        const d = new Date(today.getFullYear(), today.getMonth() - i, 1);
        const label = d.toLocaleString('default', { month: 'long', year: 'numeric' });
        
        const prefix = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
        list.push({ label, prefix });
      }
      return list;
    };

    const lastThreeMonths = getLastThreeMonths();
    const todayLabel = new Date().toLocaleString('default', { month: 'long', year: 'numeric' });

    return (
      <div className="glass-panel p-6 space-y-6">
        <div className="flex justify-between items-center">
          <h3 className="text-xs font-bold tracking-wider uppercase text-charcoal">Monthly History</h3>
          <span className="text-[9px] text-sage font-bold bg-slate-100 px-2.5 py-1 rounded-full border border-slate-200/50">
            Archived Ledgers
          </span>
        </div>

        <div className="space-y-4">
          {lastThreeMonths.map(({ label, prefix }) => {
            const isCurrentMonth = label === todayLabel;
            return renderMonthAccordion(label, prefix, isCurrentMonth);
          })}
        </div>
      </div>
    );
  }

  function renderMonthAccordion(
    monthName: string,
    monthPrefix: string,
    isCurrentMonth: boolean
  ) {
    const isExpanded = expandedMonths[monthName] || false;

    return (
      <div key={monthName} className="border border-[var(--border-color)] rounded-2xl overflow-hidden bg-[var(--surface-bg)] shadow-sm">
        
        {/* Accordion Header */}
        <button
          type="button"
          onClick={() => toggleMonth(monthName)}
          aria-expanded={isExpanded}
          className="w-full flex items-center justify-between min-h-[48px] px-4 py-3 text-xs font-bold transition-all text-charcoal active:scale-[0.99] cursor-pointer"
        >
          <div className="flex items-center gap-1.5">
            <Calendar className="h-4.5 w-4.5 text-sage" strokeWidth={1.75} />
            <span>{monthName}</span>
            {isCurrentMonth && (
              <span className="text-[8px] uppercase tracking-wider bg-emerald-50 text-emerald-600 border border-emerald-100 px-2 py-0.5 rounded-full ml-1 font-sans font-bold">
                Active
              </span>
            )}
          </div>
          {isExpanded ? <ChevronUp className="h-4.5 w-4.5 text-sage" strokeWidth={2} /> : <ChevronDown className="h-4.5 w-4.5 text-sage" strokeWidth={2} />}
        </button>

        {/* Accordion Body */}
        {isExpanded && (
          <div className="p-2 sm:p-4 border-t border-[var(--border-color)] space-y-5 text-xs">
            
            {renderMonthlyStatement(monthName, monthPrefix)}

            {/* Print statement button */}
            <button
              onClick={() => handlePrintMonthlyStatement(monthName, monthPrefix)}
              className="w-full bg-black border-none min-h-[44px] rounded-full text-xs font-bold text-white flex items-center justify-center gap-1.5 transition-all mt-3 active:scale-[0.98] cursor-pointer shadow-sm"
            >
              <Printer className="h-3.5 w-3.5" strokeWidth={2} />
              <span>Download Statement PDF</span>
            </button>

          </div>
        )}

      </div>
    );
  }
}
