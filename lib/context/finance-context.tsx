'use client';

import React, { createContext, useContext, useEffect, useState, useMemo, useCallback, useRef } from 'react';
import {
  Fund,
  Transaction,
  IncomeTransaction,
  ExpenseTransaction,
  TransferTransaction,
  Category,
  AppSettings,
  DashboardSummary,
  FundAllocationSnapshot,
  CustomStatMetric,
  CategoryLoan,
  TransactionPostBalance,
  AmanahEntry,
  AmanahReturn,
  LendingEntry,
  LendingRepayment,
} from '@/types/finance';
import { DEFAULT_FUNDS, DEFAULT_CATEGORIES, DEFAULT_SETTINGS } from '@/lib/initial-data';
import {
  calculateFinancialSummary,
  calculateAllocations,
  validateAllocationRules,
  calculateTransactionRunningBalances,
} from '@/lib/finance-engine';
import { pushToSupabase, pullFromSupabase, getSupabaseClient, TrustPayload } from '@/lib/supabase';
import { startOfMonth, endOfMonth, format } from 'date-fns';

interface FinanceContextType {
  funds: Fund[];
  transactions: Transaction[];
  categories: Category[];
  settings: AppSettings;
  isLoading: boolean;
  selectedMonth: Date;
  setSelectedMonth: (date: Date) => void;
  summary: DashboardSummary;
  addIncome: (income: {
    amount: number;
    source: string;
    date: string;
    description: string;
    notes?: string;
    allocationMethod: 'automatic' | 'manual' | 'none';
    customAllocations?: FundAllocationSnapshot[];
    pendingSettlements?: {
      fromFundId: string;
      toFundId: string;
      amount: number;
      loanId?: string;
      title?: string;
    }[];
  }) => { success: boolean; error?: string };
  addExpense: (expense: {
    amount: number;
    title: string;
    date: string;
    fundId: string;
    category: string;
    description?: string;
    notes?: string;
    paymentMethod?: string;
    forceAllowNegative?: boolean;
  }) => { success: boolean; error?: string; requiresConfirmation?: boolean; availableBalance?: number };
  addTransfer: (transfer: {
    amount: number;
    fromFundId: string;
    toFundId: string;
    date: string;
    title: string;
    description?: string;
    notes?: string;
    forceAllowNegative?: boolean;
  }) => { success: boolean; error?: string; requiresConfirmation?: boolean; availableBalance?: number };
  updateTransaction: (id: string, updated: Partial<Transaction>) => { success: boolean; error?: string };
  deleteTransaction: (id: string) => { success: boolean };
  addFund: (fund: {
    name: string;
    icon: string;
    color: string;
    allocationPercentage: number;
    openingBalance?: number;
    monthlyBudget?: number | null;
  }) => { success: boolean; error?: string };
  updateFund: (id: string, updated: Partial<Fund> & { currentBalance?: number }) => { success: boolean; error?: string };
  adjustFundBalance: (id: string, newTargetBalance: number) => { success: boolean; error?: string };
  deleteFund: (id: string) => { success: boolean; error?: string };
  updateAllocationRules: (rules: { fundId: string; percentage: number }[]) => { success: boolean; error?: string };
  addCategory: (category: { name: string; icon: string; color: string; type: 'expense' | 'income' }) => Category;
  updateCategory: (id: string, updated: Partial<Category>) => { success: boolean; error?: string };
  deleteCategory: (id: string) => void;
  syncWithCloud: (customUrl?: string, customKey?: string) => Promise<{ success: boolean; message: string }>;
  pullLatestFromCloud: (customUrl?: string, customKey?: string) => Promise<{ success: boolean; message: string }>;
  updateSettings: (newSettings: Partial<AppSettings>) => void;
  importData: (data: { funds?: Fund[]; transactions?: Transaction[]; categories?: Category[]; settings?: AppSettings }) => boolean;
  resetToDefaults: () => void;
  getFundById: (id: string) => Fund | undefined;
  getFundBalance: (id: string) => number;
  isUnlocked: boolean;
  isPasswordRequired: boolean;
  unlockWithPassword: (password: string, rememberDevice?: boolean) => { success: boolean; error?: string };
  lockAccount: () => void;
  setPassword: (password: string) => void;
  removePassword: () => void;
  loans: CategoryLoan[];
  addCategoryLoan: (loan: {
    lenderFundId: string;
    borrowerFundId: string;
    amount: number;
    date: string;
    description?: string;
    notes?: string;
  }) => { success: boolean; error?: string };
  repayCategoryLoan: (repayment: {
    loanId: string;
    amount: number;
    date: string;
    notes?: string;
  }) => { success: boolean; error?: string };
  customStats: CustomStatMetric[];
  addCustomStat: (stat: Omit<CustomStatMetric, 'id'>) => { success: boolean; error?: string };
  updateCustomStat: (id: string, stat: Partial<CustomStatMetric>) => { success: boolean; error?: string };
  deleteCustomStat: (id: string) => { success: boolean };
  runningBalances: Record<string, TransactionPostBalance>;

  // ─── Amanah (Trust Funds) ───────────────────────────────────────────────────
  amanahEntries: AmanahEntry[];
  amanahReturns: AmanahReturn[];
  addAmanah: (entry: {
    personName: string;
    description: string;
    amount: number;
    dateReceived: string;
    dueDate?: string;
    notes?: string;
  }) => { success: boolean; error?: string };
  updateAmanah: (id: string, updated: Partial<AmanahEntry>) => { success: boolean; error?: string };
  deleteAmanah: (id: string) => { success: boolean };
  recordAmanahReturn: (ret: {
    amanahId: string;
    amount: number;
    date: string;
    notes?: string;
  }) => { success: boolean; error?: string };

  // ─── Lending (Money you lent out) ──────────────────────────────────────────
  lendingEntries: LendingEntry[];
  lendingRepayments: LendingRepayment[];
  addLending: (entry: {
    personName: string;
    description: string;
    amount: number;
    dateLent: string;
    dueDate?: string;
    notes?: string;
    fundId?: string;
    forceAllowNegative?: boolean;
  }) => { success: boolean; error?: string; requiresConfirmation?: boolean; availableBalance?: number };
  updateLending: (
    id: string,
    updated: Partial<LendingEntry> & { forceAllowNegative?: boolean }
  ) => { success: boolean; error?: string; requiresConfirmation?: boolean; availableBalance?: number };
  deleteLending: (id: string) => { success: boolean };
  recordLendingRepayment: (rep: {
    lendingId: string;
    amount: number;
    date: string;
    fundId?: string;
    notes?: string;
  }) => { success: boolean; error?: string };
  writtenOffLending: (id: string) => { success: boolean };
}

const FinanceContext = createContext<FinanceContextType | undefined>(undefined);

const LOCAL_STORAGE_KEY = 'rizqwise_state_v1';
const LEGACY_STORAGE_KEY = 'rizqflow_state_v1';
const TRUST_SYNCED_FLAG = 'rizqwise_trust_cloud_synced';

const EMPTY_TRUST: TrustPayload = {
  amanahEntries: [],
  amanahReturns: [],
  lendingEntries: [],
  lendingRepayments: [],
};

// Union two lists by id, keeping the most recently updated copy of each item
function unionById<T extends { id: string; updatedAt?: string; createdAt?: string }>(a: T[] = [], b: T[] = []): T[] {
  const map = new Map<string, T>();
  for (const item of [...a, ...b]) {
    const prev = map.get(item.id);
    const t = (x: T) => x.updatedAt || x.createdAt || '';
    if (!prev || t(item) > t(prev)) map.set(item.id, item);
  }
  return Array.from(map.values());
}

function readLocalTrust(): TrustPayload {
  try {
    const raw = typeof window !== 'undefined' ? localStorage.getItem('rizqwise_trust_v1') : null;
    if (raw) return { ...EMPTY_TRUST, ...JSON.parse(raw) };
  } catch (_) {}
  return { ...EMPTY_TRUST };
}

export function FinanceProvider({ children }: { children: React.ReactNode }) {
  const [funds, setFunds] = useState<Fund[]>(DEFAULT_FUNDS);
  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [categories, setCategories] = useState<Category[]>(DEFAULT_CATEGORIES);
  const [settings, setSettings] = useState<AppSettings>(DEFAULT_SETTINGS);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [selectedMonth, setSelectedMonth] = useState<Date>(new Date());

  // ─── Amanah & Lending state ──────────────────────────────────────────────
  const [amanahEntries, setAmanahEntries] = useState<AmanahEntry[]>([]);
  const [amanahReturns, setAmanahReturns] = useState<AmanahReturn[]>([]);
  const [lendingEntries, setLendingEntries] = useState<LendingEntry[]>([]);
  const [lendingRepayments, setLendingRepayments] = useState<LendingRepayment[]>([]);

  const TRUST_STORAGE_KEY = 'rizqwise_trust_v1';

  // ─── Cloud push (one place, always sends the latest of EVERYTHING incl. Amanah & Lending) ───
  const trustRef = useRef<TrustPayload>({ ...EMPTY_TRUST });
  const coreRef = useRef<{ funds: Fund[]; transactions: Transaction[]; categories: Category[]; settings: AppSettings } | null>(null);
  const pushTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const pushChainRef = useRef<Promise<unknown>>(Promise.resolve());
  const cloudLoadedRef = useRef(false);
  const pushWantedBeforeLoadRef = useRef(false);
  const clientIdRef = useRef<string>(Math.random().toString(36).slice(2) + Date.now().toString(36));

  const scheduleCloudPush = useCallback(() => {
    if (typeof window === 'undefined') return;
    if (!cloudLoadedRef.current) {
      pushWantedBeforeLoadRef.current = true; // flushed as soon as the first cloud load finishes
      return;
    }
    if (pushTimerRef.current) clearTimeout(pushTimerRef.current);
    pushTimerRef.current = setTimeout(() => {
      pushChainRef.current = pushChainRef.current
        .then(async () => {
          const core = coreRef.current;
          if (!core) return;
          const url =
            core.settings.supabaseUrl ||
            localStorage.getItem('rizqwise_supabase_url') ||
            localStorage.getItem('rizqflow_supabase_url') ||
            process.env.NEXT_PUBLIC_SUPABASE_URL;
          const key =
            core.settings.supabaseAnonKey ||
            localStorage.getItem('rizqwise_supabase_key') ||
            localStorage.getItem('rizqflow_supabase_key') ||
            process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
          if (!url || !key) return;
          await pushToSupabase({ ...core, trust: trustRef.current, _by: clientIdRef.current }, url, key);
        })
        .catch((e) => console.warn('Cloud push failed:', e));
    }, 300);
  }, []);

  // Put Amanah/Lending data that came from the cloud into state + local cache.
  // First time on this device: merge cloud + local so nothing already here is lost.
  // After that the cloud is the source of truth (so deletions sync too).
  // Returns true when the merged result should be pushed back up.
  const syncTrustFromCloud = useCallback((cloudTrust?: TrustPayload): boolean => {
    const local = readLocalTrust();
    const firstTime = typeof window !== 'undefined' && localStorage.getItem(TRUST_SYNCED_FLAG) !== '1';
    let next: TrustPayload;
    let needsPush = false;
    if (!cloudTrust) {
      next = local; // cloud has none yet: keep what we have and upload it
      needsPush = Boolean(
        local.amanahEntries.length || local.lendingEntries.length || local.amanahReturns.length || local.lendingRepayments.length
      );
    } else if (firstTime) {
      next = {
        amanahEntries: unionById(local.amanahEntries, cloudTrust.amanahEntries),
        amanahReturns: unionById(local.amanahReturns, cloudTrust.amanahReturns),
        lendingEntries: unionById(local.lendingEntries, cloudTrust.lendingEntries),
        lendingRepayments: unionById(local.lendingRepayments, cloudTrust.lendingRepayments),
      };
      needsPush = true;
    } else {
      next = { ...EMPTY_TRUST, ...cloudTrust };
    }
    trustRef.current = next;
    setAmanahEntries(next.amanahEntries);
    setAmanahReturns(next.amanahReturns);
    setLendingEntries(next.lendingEntries);
    setLendingRepayments(next.lendingRepayments);
    try {
      localStorage.setItem(TRUST_STORAGE_KEY, JSON.stringify(next));
      if (cloudTrust || firstTime) localStorage.setItem(TRUST_SYNCED_FLAG, '1');
    } catch (_) {}
    return needsPush;
  }, []);

  const persistTrustState = useCallback((
    newAE: AmanahEntry[],
    newAR: AmanahReturn[],
    newLE: LendingEntry[],
    newLR: LendingRepayment[],
  ) => {
    try {
      if (typeof window !== 'undefined') {
        localStorage.setItem(TRUST_STORAGE_KEY, JSON.stringify({
          amanahEntries: newAE,
          amanahReturns: newAR,
          lendingEntries: newLE,
          lendingRepayments: newLR,
        }));
      }
    } catch (e) {
      console.error('Failed to save trust/lending state:', e);
    }
    trustRef.current = {
      amanahEntries: newAE,
      amanahReturns: newAR,
      lendingEntries: newLE,
      lendingRepayments: newLR,
    };
    scheduleCloudPush();
  }, [scheduleCloudPush]);

  // Save changes to API and localStorage
  const persistState = useCallback(
    async (
      newFunds: Fund[],
      newTransactions: Transaction[],
      newCategories: Category[],
      newSettings: AppSettings
    ) => {
      // 0. Remember the very latest data for the cloud push (set synchronously, before any await)
      coreRef.current = {
        funds: newFunds,
        transactions: newTransactions,
        categories: newCategories,
        settings: newSettings,
      };

      // 1. Sync to localStorage immediately for instant local caching
      try {
        if (typeof window !== 'undefined') {
          const serialized = JSON.stringify({
            funds: newFunds,
            transactions: newTransactions,
            categories: newCategories,
            settings: newSettings,
          });
          localStorage.setItem(LOCAL_STORAGE_KEY, serialized);
          localStorage.setItem(LEGACY_STORAGE_KEY, serialized);
        }
      } catch (e) {
        console.error('Failed to save to localStorage:', e);
      }

      // 2. Sync to persistent backend API
      try {
        await fetch('/api/data', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            funds: newFunds,
            transactions: newTransactions,
            categories: newCategories,
            settings: newSettings,
          }),
        });
      } catch (err) {
        console.error('Failed to sync data to server API:', err);
      }

      // 3. Sync to Supabase cloud (core data + Amanah & Lending, always the latest of both)
      scheduleCloudPush();
    },
    [scheduleCloudPush]
  );

  // Keep the cloud-push snapshot in step with state (covers changes that arrive from the cloud)
  useEffect(() => {
    coreRef.current = { funds, transactions, categories, settings };
  }, [funds, transactions, categories, settings]);

  // Initial load: 1. Immediately hydrate from localStorage (preserves user edits & categories on refresh)
  //               2. Sync with Supabase Cloud Database (if configured)
  //               3. Fallback to Server API (/api/data) only if browser storage is empty
  useEffect(() => {
    async function loadData() {
      let hasLocalData = false;
      let trustHandled = false;

      // 1. Immediately load local browser cache (fastest, prevents refresh reverts)
      if (typeof window !== 'undefined') {
        try {
          const cached =
            localStorage.getItem(LOCAL_STORAGE_KEY) ||
            localStorage.getItem(LEGACY_STORAGE_KEY);
          if (cached) {
            const parsed = JSON.parse(cached);
            if (parsed.funds && Array.isArray(parsed.funds) && parsed.funds.length > 0) {
              setFunds(parsed.funds);
            }
            if (parsed.transactions && Array.isArray(parsed.transactions)) {
              setTransactions(parsed.transactions);
            }
            if (parsed.categories && Array.isArray(parsed.categories) && parsed.categories.length > 0) {
              setCategories(parsed.categories);
            }
            if (parsed.settings) {
              setSettings(parsed.settings);
            }
            if (parsed.amanahEntries && Array.isArray(parsed.amanahEntries)) {
              setAmanahEntries(parsed.amanahEntries);
            }
            if (parsed.amanahReturns && Array.isArray(parsed.amanahReturns)) {
              setAmanahReturns(parsed.amanahReturns);
            }
            if (parsed.lendingEntries && Array.isArray(parsed.lendingEntries)) {
              setLendingEntries(parsed.lendingEntries);
            }
            if (parsed.lendingRepayments && Array.isArray(parsed.lendingRepayments)) {
              setLendingRepayments(parsed.lendingRepayments);
            }
            hasLocalData = true;
          }
        } catch (e) {
          console.error('Failed to load from localStorage cache:', e);
        }
      }

      // 2. Check Supabase Cloud for cross-device sync
      const sbUrl =
        (typeof window !== 'undefined'
          ? localStorage.getItem('rizqwise_supabase_url') || localStorage.getItem('rizqflow_supabase_url')
          : null) || process.env.NEXT_PUBLIC_SUPABASE_URL;
      const sbKey =
        (typeof window !== 'undefined'
          ? localStorage.getItem('rizqwise_supabase_key') || localStorage.getItem('rizqflow_supabase_key')
          : null) || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

      if (sbUrl && sbKey) {
        try {
          const cloudRes = await pullFromSupabase(sbUrl, sbKey);
          if (cloudRes.success && cloudRes.data) {
            if (cloudRes.data.funds && cloudRes.data.funds.length > 0) setFunds(cloudRes.data.funds);
            if (cloudRes.data.transactions) setTransactions(cloudRes.data.transactions);
            if (cloudRes.data.categories && cloudRes.data.categories.length > 0) {
              setCategories(cloudRes.data.categories);
            }
            const mergedSettings = {
              ...(cloudRes.data.settings || DEFAULT_SETTINGS),
              cloudSyncEnabled: true,
              supabaseUrl: sbUrl,
              supabaseAnonKey: sbKey,
              lastSyncedAt: new Date().toISOString(),
            };
            setSettings(mergedSettings);
            coreRef.current = {
              funds: cloudRes.data.funds && cloudRes.data.funds.length > 0 ? cloudRes.data.funds : DEFAULT_FUNDS,
              transactions: cloudRes.data.transactions || [],
              categories: cloudRes.data.categories && cloudRes.data.categories.length > 0 ? cloudRes.data.categories : DEFAULT_CATEGORIES,
              settings: mergedSettings,
            };
            // Amanah & Lending now come from the cloud too
            if (syncTrustFromCloud(cloudRes.data.trust)) pushWantedBeforeLoadRef.current = true;
            trustHandled = true;

            // Update local storage with cloud data
            if (typeof window !== 'undefined') {
              const serialized = JSON.stringify({
                funds: cloudRes.data.funds || DEFAULT_FUNDS,
                transactions: cloudRes.data.transactions || [],
                categories: cloudRes.data.categories || DEFAULT_CATEGORIES,
                settings: mergedSettings,
              });
              localStorage.setItem(LOCAL_STORAGE_KEY, serialized);
              localStorage.setItem(LEGACY_STORAGE_KEY, serialized);
            }
            hasLocalData = true;
          } else if (cloudRes.success && !cloudRes.data) {
            // First time setup on Supabase: push current local state up to cloud
            const currentCache = typeof window !== 'undefined' ? localStorage.getItem(LOCAL_STORAGE_KEY) : null;
            const parsed = currentCache ? JSON.parse(currentCache) : null;
            const initialPayload = {
              trust: readLocalTrust(),
              _by: clientIdRef.current,
              funds: parsed?.funds || DEFAULT_FUNDS,
              transactions: parsed?.transactions || [],
              categories: parsed?.categories || DEFAULT_CATEGORIES,
              settings: {
                ...(parsed?.settings || DEFAULT_SETTINGS),
                cloudSyncEnabled: true,
                supabaseUrl: sbUrl,
                supabaseAnonKey: sbKey,
                lastSyncedAt: new Date().toISOString(),
              },
            };
            await pushToSupabase(initialPayload, sbUrl, sbKey);
            try { localStorage.setItem(TRUST_SYNCED_FLAG, '1'); } catch (_) {}
            setSettings(initialPayload.settings);
            hasLocalData = true;
          }
        } catch (cloudErr) {
          console.warn('Supabase cloud fetch failed, continuing with local state...', cloudErr);
        }
      }

      // 3. Fallback to server API ONLY if browser storage was empty (fresh visit)
      if (!hasLocalData) {
        try {
          const res = await fetch('/api/data');
          if (res.ok) {
            const json = await res.json();
            if (json.success && json.data) {
              if (json.data.funds && json.data.funds.length > 0) setFunds(json.data.funds);
              if (json.data.transactions) setTransactions(json.data.transactions);
              if (json.data.categories && json.data.categories.length > 0) {
                setCategories(json.data.categories);
              }
              if (json.data.settings) setSettings(json.data.settings);
            }
          }
        } catch (err) {
          console.warn('Backend fetch failed, using defaults...', err);
        }
      }

      // Amanah & Lending: use this device's cache unless the cloud already supplied them above
      if (!trustHandled) {
        const lt = readLocalTrust();
        trustRef.current = lt;
        setAmanahEntries(lt.amanahEntries);
        setAmanahReturns(lt.amanahReturns);
        setLendingEntries(lt.lendingEntries);
        setLendingRepayments(lt.lendingRepayments);
      }

      setIsLoading(false);

      // From now on changes may be pushed; send anything that was waiting (e.g. merged Amanah/Lending)
      cloudLoadedRef.current = true;
      if (pushWantedBeforeLoadRef.current) {
        pushWantedBeforeLoadRef.current = false;
        scheduleCloudPush();
      }
    }

    loadData();

    // 4. Auto-sync when device tab is focused or unlocked
    const handleVisibilityChange = async () => {
      if (document.visibilityState === 'visible') {
        const sbUrl =
          (typeof window !== 'undefined'
            ? localStorage.getItem('rizqwise_supabase_url') || localStorage.getItem('rizqflow_supabase_url')
            : null) || process.env.NEXT_PUBLIC_SUPABASE_URL;
        const sbKey =
          (typeof window !== 'undefined'
            ? localStorage.getItem('rizqwise_supabase_key') || localStorage.getItem('rizqflow_supabase_key')
            : null) || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

        if (sbUrl && sbKey) {
          const cloudRes = await pullFromSupabase(sbUrl, sbKey);
          if (cloudRes.success && cloudRes.data) {
            if (cloudRes.data.funds) setFunds(cloudRes.data.funds);
            if (cloudRes.data.transactions) setTransactions(cloudRes.data.transactions);
            if (cloudRes.data.categories) setCategories(cloudRes.data.categories);
            if (cloudRes.data.settings) setSettings(cloudRes.data.settings);
            if (cloudRes.data.trust) {
              if (syncTrustFromCloud(cloudRes.data.trust)) scheduleCloudPush();
            }
            if (typeof window !== 'undefined') {
              const serialized = JSON.stringify({
                funds: cloudRes.data.funds,
                transactions: cloudRes.data.transactions,
                categories: cloudRes.data.categories,
                settings: cloudRes.data.settings,
              });
              localStorage.setItem(LOCAL_STORAGE_KEY, serialized);
              localStorage.setItem(LEGACY_STORAGE_KEY, serialized);
            }
          }
        }
      }
    };

    // 5. Supabase Realtime channel subscription for instant cross-device updates
    let client: any = null;
    let channel: any = null;
    const sbUrl =
      (typeof window !== 'undefined'
        ? localStorage.getItem('rizqwise_supabase_url') || localStorage.getItem('rizqflow_supabase_url')
        : null) || process.env.NEXT_PUBLIC_SUPABASE_URL;
    const sbKey =
      (typeof window !== 'undefined'
        ? localStorage.getItem('rizqwise_supabase_key') || localStorage.getItem('rizqflow_supabase_key')
        : null) || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

    if (sbUrl && sbKey) {
      client = getSupabaseClient(sbUrl, sbKey);
      if (client) {
        channel = client
          .channel('rizqwise_realtime_sync')
          .on(
            'postgres_changes',
            { event: '*', schema: 'public', table: 'rizqwise_sync' },
            (payload: any) => {
              if (payload.new && payload.new.data) {
                const remote = payload.new.data;
                // Ignore the echo of this device's own save (prevents flicker / reverting newer edits)
                if (remote._by && remote._by === clientIdRef.current) return;
                if (remote.trust) syncTrustFromCloud(remote.trust);
                if (remote.funds) setFunds(remote.funds);
                if (remote.transactions) setTransactions(remote.transactions);
                if (remote.categories) setCategories(remote.categories);
                if (remote.settings) setSettings(remote.settings);
                if (typeof window !== 'undefined') {
                  const serialized = JSON.stringify({
                    funds: remote.funds,
                    transactions: remote.transactions,
                    categories: remote.categories,
                    settings: remote.settings,
                  });
                  localStorage.setItem(LOCAL_STORAGE_KEY, serialized);
                  localStorage.setItem(LEGACY_STORAGE_KEY, serialized);
                }
              }
            }
          )
          .subscribe();
      }
    }

    if (typeof window !== 'undefined') {
      document.addEventListener('visibilitychange', handleVisibilityChange);
    }

    return () => {
      if (typeof window !== 'undefined') {
        document.removeEventListener('visibilitychange', handleVisibilityChange);
      }
      if (client && channel) {
        try {
          client.removeChannel(channel);
        } catch (_) {}
      }
    };
  }, []);

  // Compute date range for selected month
  const periodStart = useMemo(() => startOfMonth(selectedMonth), [selectedMonth]);
  const periodEnd = useMemo(() => endOfMonth(selectedMonth), [selectedMonth]);

  // Financial summary based on funds, all transactions, current selected period, and active loans
  const summary = useMemo(() => {
    return calculateFinancialSummary(funds, transactions, periodStart, periodEnd, settings.categoryLoans || [], lendingEntries);
  }, [funds, transactions, periodStart, periodEnd, settings.categoryLoans, lendingEntries]);

  // Running post-transaction balances for ledger passbook view
  const runningBalances = useMemo(() => {
    return calculateTransactionRunningBalances(funds, transactions);
  }, [funds, transactions]);

  const getFundById = useCallback(
    (id: string) => {
      return funds.find((f) => f.id === id);
    },
    [funds]
  );

  const getFundBalance = useCallback(
    (fundId: string) => {
      return summary.fundCalculations[fundId]?.currentBalance ?? 0;
    },
    [summary]
  );

  // 1. Add Income with automatic or custom allocation and optional pending debt/loan settlements
  const addIncome = useCallback(
    ({
      amount,
      source,
      date,
      description,
      notes,
      allocationMethod,
      customAllocations,
      pendingSettlements,
    }: {
      amount: number;
      source: string;
      date: string;
      description: string;
      notes?: string;
      allocationMethod: 'automatic' | 'manual' | 'none';
      customAllocations?: FundAllocationSnapshot[];
      pendingSettlements?: {
        fromFundId: string;
        toFundId: string;
        amount: number;
        loanId?: string;
        title?: string;
      }[];
    }) => {
      if (!amount || amount <= 0) {
        return { success: false, error: 'Please enter a valid positive income amount.' };
      }

      let allocations: FundAllocationSnapshot[] = [];

      if (allocationMethod === 'automatic') {
        const validation = validateAllocationRules(funds);
        if (!validation.isValid) {
          return {
            success: false,
            error: `Cannot automatically allocate: ${validation.message}`,
          };
        }
        allocations = customAllocations && customAllocations.length > 0
          ? customAllocations
          : calculateAllocations(amount, funds);
      } else if (allocationMethod === 'manual') {
        if (!customAllocations || customAllocations.length === 0) {
          return { success: false, error: 'Please specify allocation amounts for funds.' };
        }
        const totalAllocated = customAllocations.reduce((sum, a) => sum + (Number(a.amount) || 0), 0);
        if (Math.abs(totalAllocated - amount) > 0.01) {
          return {
            success: false,
            error: `Total allocations (${totalAllocated}) must equal the income amount (${amount}).`,
          };
        }
        allocations = customAllocations;
      } else {
        allocations = [];
      }

      const newTx: IncomeTransaction = {
        id: `inc_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`,
        type: 'income',
        amount,
        source: source || 'Other',
        date: date || format(new Date(), 'yyyy-MM-dd'),
        description: description || `Income from ${source || 'Other'}`,
        notes,
        allocationMethod,
        allocations,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      };

      // Create explicit repayment transactions for any pending loans or category debts settled from this income
      const repaymentTxs: TransferTransaction[] = [];
      let updatedLoans = settings.categoryLoans || [];

      if (pendingSettlements && pendingSettlements.length > 0) {
        pendingSettlements.forEach((settlement, sIdx) => {
          if (settlement.amount <= 0) return;
          const fromF = funds.find((f) => f.id === settlement.fromFundId);
          const toF = funds.find((f) => f.id === settlement.toFundId);

          const rTx: TransferTransaction = {
            id: `trf_repay_${Date.now()}_${sIdx}_${Math.random().toString(36).substring(2, 7)}`,
            type: 'transfer',
            amount: settlement.amount,
            fromFundId: settlement.fromFundId,
            toFundId: settlement.toFundId,
            date: date || format(new Date(), 'yyyy-MM-dd'),
            title: settlement.title || `Repayment: ${fromF?.name || 'Spendable'} → ${toF?.name || 'Category'}`,
            description: `Auto-settled from ${source || 'income'} allocation to clear pending debt/deficit`,
            notes: `Auto-settled repayment from income`,
            isLoanRepayment: true,
            loanId: settlement.loanId,
            createdAt: new Date().toISOString(),
            updatedAt: new Date().toISOString(),
          };
          repaymentTxs.push(rTx);

          if (settlement.loanId) {
            updatedLoans = updatedLoans.map((l) => {
              if (l.id === settlement.loanId) {
                const newRepaid = Math.round(((l.amountRepaid || 0) + settlement.amount) * 100) / 100;
                const newRemaining = Math.max(0, Math.round((l.amount - newRepaid) * 100) / 100);
                return {
                  ...l,
                  amountRepaid: newRepaid,
                  remainingAmount: newRemaining,
                  status: newRemaining <= 0 ? ('repaid' as const) : ('active' as const),
                  updatedAt: new Date().toISOString(),
                };
              }
              return l;
            });
          }
        });
      }

      // If any fund receiving allocations or repayments had a balance shortfall/adjustment (manualBalanceAdjustment < 0),
      // absorb that deficit adjustment so the deviation returns to 0 difference.
      const nextFunds = funds.map((f) => {
        const alloc = allocations.find((a) => a.fundId === f.id);
        const settledToThis = (pendingSettlements || [])
          .filter((s) => s.toFundId === f.id)
          .reduce((sum, s) => sum + s.amount, 0);

        if ((f.manualBalanceAdjustment || 0) >= 0) return f;

        const curAdj = f.manualBalanceAdjustment || 0;
        const baselineAmount = Math.round(((amount * (f.allocationPercentage || 0)) / 100) * 100) / 100;
        const extraCleared = alloc ? Math.max(0, Math.round((alloc.amount - baselineAmount) * 100) / 100) : 0;
        const totalCredited = settledToThis > 0 ? settledToThis : extraCleared > 0 ? extraCleared : (alloc?.amount || 0);

        const absorb = Math.min(totalCredited, Math.abs(curAdj));
        if (absorb > 0) {
          const newAdj = Math.round((curAdj + absorb) * 100) / 100;
          return { ...f, manualBalanceAdjustment: newAdj, updatedAt: new Date().toISOString() };
        }
        return f;
      });

      const nextSettings = { ...settings, categoryLoans: updatedLoans };
      const nextTransactions = [newTx, ...repaymentTxs, ...transactions];
      setFunds(nextFunds);
      setSettings(nextSettings);
      setTransactions(nextTransactions);
      persistState(nextFunds, nextTransactions, categories, nextSettings);

      return { success: true };
    },
    [funds, transactions, categories, settings, persistState]
  );

  // 2. Add Expense with fund balance check & negative balance protection
  const addExpense = useCallback(
    ({
      amount,
      title,
      date,
      fundId,
      category,
      description,
      notes,
      paymentMethod,
      forceAllowNegative = false,
    }: {
      amount: number;
      title: string;
      date: string;
      fundId: string;
      category: string;
      description?: string;
      notes?: string;
      paymentMethod?: string;
      forceAllowNegative?: boolean;
    }) => {
      if (!amount || amount <= 0) {
        return { success: false, error: 'Please enter a valid positive expense amount.' };
      }
      if (!fundId) {
        return { success: false, error: 'Please select a fund to pay this expense from.' };
      }

      const currentBalance = summary.fundCalculations[fundId]?.currentBalance ?? 0;
      const targetFund = funds.find((f) => f.id === fundId);
      const fundName = targetFund?.name || 'Selected Fund';

      if (currentBalance < amount && !forceAllowNegative) {
        if (settings.allowNegativeBalance) {
          return {
            success: false,
            requiresConfirmation: true,
            availableBalance: currentBalance,
            error: `Warning: This expense (${amount}) exceeds ${fundName}'s available balance (${currentBalance}). An overdraft will occur. Do you want to proceed?`,
          };
        } else {
          return {
            success: false,
            availableBalance: currentBalance,
            error: `Insufficient balance: ${fundName} only has ${currentBalance} available. Enable negative balances in Settings or choose another fund.`,
          };
        }
      }

      const newTx: ExpenseTransaction = {
        id: `exp_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`,
        type: 'expense',
        amount,
        title: title || `${category} Expense`,
        date: date || format(new Date(), 'yyyy-MM-dd'),
        fundId,
        category: category || 'Other',
        description,
        notes,
        paymentMethod,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      };

      // If target fund has an unrecorded balance deviation (manualBalanceAdjustment < 0),
      // absorb up to the expense amount so recording the genuine cause accounts for the difference.
      let nextFunds = funds;
      if (targetFund && (targetFund.manualBalanceAdjustment || 0) < 0) {
        const curAdj = targetFund.manualBalanceAdjustment || 0;
        const absorb = Math.min(amount, Math.abs(curAdj));
        const newAdj = Math.round((curAdj + absorb) * 100) / 100;
        nextFunds = funds.map((f) =>
          f.id === fundId
            ? { ...f, manualBalanceAdjustment: newAdj, updatedAt: new Date().toISOString() }
            : f
        );
        setFunds(nextFunds);
      }

      const nextTransactions = [newTx, ...transactions];
      setTransactions(nextTransactions);
      persistState(nextFunds, nextTransactions, categories, settings);

      return { success: true };
    },
    [funds, transactions, categories, settings, summary, persistState]
  );

  // 3. Add Transfer between funds
  const addTransfer = useCallback(
    ({
      amount,
      fromFundId,
      toFundId,
      date,
      title,
      description,
      notes,
      forceAllowNegative = false,
    }: {
      amount: number;
      fromFundId: string;
      toFundId: string;
      date: string;
      title: string;
      description?: string;
      notes?: string;
      forceAllowNegative?: boolean;
    }) => {
      if (!amount || amount <= 0) {
        return { success: false, error: 'Please enter a valid positive transfer amount.' };
      }
      if (!fromFundId || !toFundId) {
        return { success: false, error: 'Please select both source and destination funds.' };
      }
      if (fromFundId === toFundId) {
        return { success: false, error: 'Source and destination funds cannot be the same.' };
      }

      const senderBalance = summary.fundCalculations[fromFundId]?.currentBalance ?? 0;
      const fromFund = funds.find((f) => f.id === fromFundId);
      const toFund = funds.find((f) => f.id === toFundId);

      if (senderBalance < amount && !forceAllowNegative) {
        if (settings.allowNegativeBalance) {
          return {
            success: false,
            requiresConfirmation: true,
            availableBalance: senderBalance,
            error: `Warning: Transfer amount exceeds ${fromFund?.name}'s balance (${senderBalance}). Do you want to proceed?`,
          };
        } else {
          return {
            success: false,
            availableBalance: senderBalance,
            error: `Insufficient balance: ${fromFund?.name} only has ${senderBalance} available.`,
          };
        }
      }

      const newTx: TransferTransaction = {
        id: `trf_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`,
        type: 'transfer',
        amount,
        fromFundId,
        toFundId,
        date: date || format(new Date(), 'yyyy-MM-dd'),
        title: title || `Transfer: ${fromFund?.name} → ${toFund?.name}`,
        description,
        notes,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      };

      const nextTransactions = [newTx, ...transactions];
      setTransactions(nextTransactions);
      persistState(funds, nextTransactions, categories, settings);

      return { success: true };
    },
    [funds, transactions, categories, settings, summary, persistState]
  );

  // Update existing transaction
  const updateTransaction = useCallback(
    (id: string, updated: Partial<Transaction>) => {
      const idx = transactions.findIndex((t) => t.id === id);
      if (idx === -1) return { success: false, error: 'Transaction not found' };

      const existing = transactions[idx];
      const merged = {
        ...existing,
        ...updated,
        updatedAt: new Date().toISOString(),
      } as Transaction;

      // If income with automatic allocation and allocations weren't explicitly provided, recalculate based on active funds
      if (merged.type === 'income') {
        const inc = merged as IncomeTransaction;
        if (inc.allocationMethod === 'automatic' && !(updated as any).allocations) {
          const activeFunds = funds.filter((f) => !f.isArchived);
          inc.allocations = calculateAllocations(inc.amount, activeFunds);
        }
      }

      const nextTransactions = [...transactions];
      nextTransactions[idx] = merged;
      setTransactions(nextTransactions);
      persistState(funds, nextTransactions, categories, settings);

      return { success: true };
    },
    [transactions, funds, categories, settings, persistState]
  );

  // Delete transaction (handles reversing loans, loan repayments, and external lendings gracefully)
  const deleteTransaction = useCallback(
    (id: string) => {
      const tx = transactions.find((t) => t.id === id);
      const nextTransactions = transactions.filter((t) => t.id !== id);

      let nextSettings = settings;
      if (tx && 'isLoan' in tx && tx.isLoan && (tx as any).loanId) {
        const remainingLoans = (settings.categoryLoans || []).filter((l) => l.id !== (tx as any).loanId);
        nextSettings = { ...settings, categoryLoans: remainingLoans };
        setSettings(nextSettings);
      } else if (tx && 'isLoanRepayment' in tx && tx.isLoanRepayment && (tx as any).loanId) {
        const loanId = (tx as any).loanId;
        const updatedLoans = (settings.categoryLoans || []).map((l) => {
          if (l.id === loanId) {
            const newRepaid = Math.max(0, (l.amountRepaid || 0) - tx.amount);
            const newRem = Math.min(l.amount, l.amount - newRepaid);
            return {
              ...l,
              amountRepaid: newRepaid,
              remainingAmount: newRem,
              status: newRem > 0 ? ('active' as const) : ('repaid' as const),
              updatedAt: new Date().toISOString(),
            };
          }
          return l;
        });
        nextSettings = { ...settings, categoryLoans: updatedLoans };
        setSettings(nextSettings);
      } else if (tx && tx.type === 'expense' && (tx as ExpenseTransaction).isExternalLending && (tx as ExpenseTransaction).externalLendingId) {
        const extId = (tx as ExpenseTransaction).externalLendingId;
        const newLending = lendingEntries.map((e) =>
          e.id === extId ? { ...e, fundId: undefined, fundName: undefined, linkedTxId: undefined, updatedAt: new Date().toISOString() } : e
        );
        setLendingEntries(newLending);
        persistTrustState(amanahEntries, amanahReturns, newLending, lendingRepayments);
      } else if (tx && tx.type === 'income' && (tx as IncomeTransaction).isLendingRecovery && (tx as IncomeTransaction).externalLendingId) {
        const extId = (tx as IncomeTransaction).externalLendingId;
        const matchingRep = lendingRepayments.find((r) => r.linkedTxId === id);
        if (matchingRep) {
          const newReps = lendingRepayments.filter((r) => r.id !== matchingRep.id);
          const newLending = lendingEntries.map((e) => {
            if (e.id === extId) {
              const recovered = Math.max(0, Math.round((e.amountRecovered - matchingRep.amount) * 100) / 100);
              const remaining = Math.max(0, Math.round((e.amount - recovered) * 100) / 100);
              const status: LendingEntry['status'] = remaining <= 0 ? 'settled' : recovered > 0 ? 'partial' : 'active';
              return { ...e, amountRecovered: recovered, remainingAmount: remaining, status, updatedAt: new Date().toISOString() };
            }
            return e;
          });
          setLendingRepayments(newReps);
          setLendingEntries(newLending);
          persistTrustState(amanahEntries, amanahReturns, newLending, newReps);
        }
      }

      setTransactions(nextTransactions);
      persistState(funds, nextTransactions, categories, nextSettings);
      return { success: true };
    },
    [transactions, funds, categories, settings, persistState, amanahEntries, amanahReturns, lendingEntries, lendingRepayments, persistTrustState]
  );

  // Add Category Loan (Lender Fund -> Borrower Fund)
  const addCategoryLoan = useCallback(
    ({
      lenderFundId,
      borrowerFundId,
      amount,
      date,
      description,
      notes,
    }: {
      lenderFundId: string;
      borrowerFundId: string;
      amount: number;
      date: string;
      description?: string;
      notes?: string;
    }) => {
      if (!amount || amount <= 0) {
        return { success: false, error: 'Please enter a valid positive loan amount.' };
      }
      if (!lenderFundId || !borrowerFundId) {
        return { success: false, error: 'Please select both lending and borrowing categories.' };
      }
      if (lenderFundId === borrowerFundId) {
        return { success: false, error: 'Lending and borrowing categories cannot be the same.' };
      }

      const lenderFund = funds.find((f) => f.id === lenderFundId);
      const borrowerFund = funds.find((f) => f.id === borrowerFundId);

      const lenderBalance = summary.fundCalculations[lenderFundId]?.currentBalance ?? 0;
      if (lenderBalance < amount && !settings.allowNegativeBalance) {
        return {
          success: false,
          error: `Insufficient balance: ${lenderFund?.name} only has ${lenderBalance} available to lend.`,
        };
      }

      const loanId = `loan_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;
      const newLoan: CategoryLoan = {
        id: loanId,
        lenderFundId,
        borrowerFundId,
        amount,
        amountRepaid: 0,
        remainingAmount: amount,
        date: date || format(new Date(), 'yyyy-MM-dd'),
        status: 'active',
        description: description || `Category Loan: ${lenderFund?.name} → ${borrowerFund?.name}`,
        notes,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      };

      const loanTx: TransferTransaction = {
        id: `trf_loan_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`,
        type: 'transfer',
        amount,
        fromFundId: lenderFundId,
        toFundId: borrowerFundId,
        date: date || format(new Date(), 'yyyy-MM-dd'),
        title: `Category Loan: ${lenderFund?.name} → ${borrowerFund?.name}`,
        description: description || `Internal loan borrowed from ${lenderFund?.name}`,
        notes,
        isLoan: true,
        loanId,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      };

      const updatedLoans = [...(settings.categoryLoans || []), newLoan];
      const updatedSettings = { ...settings, categoryLoans: updatedLoans };
      const nextTransactions = [loanTx, ...transactions];

      setSettings(updatedSettings);
      setTransactions(nextTransactions);
      persistState(funds, nextTransactions, categories, updatedSettings);

      return { success: true };
    },
    [funds, transactions, categories, settings, summary, persistState]
  );

  // Repay Category Loan (Borrower Fund -> Lender Fund)
  const repayCategoryLoan = useCallback(
    ({
      loanId,
      amount,
      date,
      notes,
    }: {
      loanId: string;
      amount: number;
      date: string;
      notes?: string;
    }) => {
      const loan = (settings.categoryLoans || []).find((l) => l.id === loanId);
      if (!loan) return { success: false, error: 'Category loan not found.' };

      if (!amount || amount <= 0) {
        return { success: false, error: 'Please enter a valid repayment amount.' };
      }

      const borrowerFund = funds.find((f) => f.id === loan.borrowerFundId);
      const lenderFund = funds.find((f) => f.id === loan.lenderFundId);

      const borrowerBalance = summary.fundCalculations[loan.borrowerFundId]?.currentBalance ?? 0;
      if (borrowerBalance < amount && !settings.allowNegativeBalance) {
        return {
          success: false,
          error: `Insufficient balance: ${borrowerFund?.name} only has ${borrowerBalance} available to repay.`,
        };
      }

      const newRepaid = Math.round(((loan.amountRepaid || 0) + amount) * 100) / 100;
      const newRemaining = Math.max(0, Math.round((loan.amount - newRepaid) * 100) / 100);
      const newStatus: 'active' | 'repaid' = newRemaining <= 0 ? 'repaid' : 'active';

      const updatedLoans = (settings.categoryLoans || []).map((l) =>
        l.id === loanId
          ? {
              ...l,
              amountRepaid: newRepaid,
              remainingAmount: newRemaining,
              status: newStatus,
              updatedAt: new Date().toISOString(),
            }
          : l
      );

      const repayTx: TransferTransaction = {
        id: `trf_repay_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`,
        type: 'transfer',
        amount,
        fromFundId: loan.borrowerFundId,
        toFundId: loan.lenderFundId,
        date: date || format(new Date(), 'yyyy-MM-dd'),
        title: `Loan Repayment: ${borrowerFund?.name} → ${lenderFund?.name}`,
        description: `Repayment of category loan taken on ${loan.date}`,
        notes,
        isLoanRepayment: true,
        loanId: loan.id,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      };

      // If lenderFund has a negative manual balance adjustment (shortfall/deficit),
      // absorb that deficit adjustment so the deviation returns to 0
      let nextFunds = funds;
      if (lenderFund && (lenderFund.manualBalanceAdjustment || 0) < 0) {
        const curAdj = lenderFund.manualBalanceAdjustment || 0;
        const absorb = Math.min(amount, Math.abs(curAdj));
        const newAdj = Math.round((curAdj + absorb) * 100) / 100;
        nextFunds = funds.map((f) =>
          f.id === loan.lenderFundId
            ? { ...f, manualBalanceAdjustment: newAdj, updatedAt: new Date().toISOString() }
            : f
        );
      }

      const updatedSettings = { ...settings, categoryLoans: updatedLoans };
      const nextTransactions = [repayTx, ...transactions];

      setFunds(nextFunds);
      setSettings(updatedSettings);
      setTransactions(nextTransactions);
      persistState(nextFunds, nextTransactions, categories, updatedSettings);

      return { success: true };
    },
    [funds, transactions, categories, settings, summary, persistState]
  );

  // Add fund
  const addFund = useCallback(
    ({
      name,
      icon,
      color,
      allocationPercentage,
      openingBalance = 0,
      monthlyBudget = null,
    }: {
      name: string;
      icon: string;
      color: string;
      allocationPercentage: number;
      openingBalance?: number;
      monthlyBudget?: number | null;
    }) => {
      if (!name.trim()) return { success: false, error: 'Fund name is required' };

      const newFund: Fund = {
        id: `fund-${Date.now()}`,
        name: name.trim(),
        icon: icon || 'Folder',
        color: color || '#F59E0B',
        allocationPercentage: Number(allocationPercentage) || 0,
        openingBalance: Number(openingBalance) || 0,
        monthlyBudget: monthlyBudget ? Number(monthlyBudget) : null,
        isArchived: false,
        order: funds.length + 1,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      };

      const nextFunds = [...funds, newFund];
      setFunds(nextFunds);
      persistState(nextFunds, transactions, categories, settings);
      return { success: true };
    },
    [funds, transactions, categories, settings, persistState]
  );

  // Update fund (supports editing name, icon, color, percentages, budget, and direct currentBalance)
  const updateFund = useCallback(
    (id: string, updated: Partial<Fund> & { currentBalance?: number }) => {
      const fund = funds.find((f) => f.id === id);
      if (!fund) return { success: false, error: 'Fund not found' };

      let nextAdjustment = fund.manualBalanceAdjustment || 0;
      if (updated.currentBalance !== undefined) {
        const calc = summary.fundCalculations[id];
        const current = calc ? calc.currentBalance : ((fund.openingBalance || 0) + nextAdjustment);
        const delta = Math.round((Number(updated.currentBalance) - current) * 100) / 100;
        nextAdjustment = Math.round((nextAdjustment + delta) * 100) / 100;
      }

      const nextFunds = funds.map((f) =>
        f.id === id
          ? {
              ...f,
              ...updated,
              manualBalanceAdjustment: nextAdjustment,
              updatedAt: new Date().toISOString(),
            }
          : f
      );
      setFunds(nextFunds);
      persistState(nextFunds, transactions, categories, settings);
      return { success: true };
    },
    [funds, summary.fundCalculations, transactions, categories, settings, persistState]
  );

  // Directly adjust current balance of any fund
  const adjustFundBalance = useCallback(
    (id: string, newTargetBalance: number) => {
      const fund = funds.find((f) => f.id === id);
      if (!fund) return { success: false, error: 'Fund not found' };

      const calc = summary.fundCalculations[id] || {
        currentBalance: (fund.openingBalance || 0) + (fund.manualBalanceAdjustment || 0),
      };
      const current = calc.currentBalance;
      const delta = Math.round((Number(newTargetBalance) - current) * 100) / 100;
      const nextAdjustment = Math.round(((fund.manualBalanceAdjustment || 0) + delta) * 100) / 100;

      const nextFunds = funds.map((f) =>
        f.id === id
          ? {
              ...f,
              manualBalanceAdjustment: nextAdjustment,
              updatedAt: new Date().toISOString(),
            }
          : f
      );

      setFunds(nextFunds);
      persistState(nextFunds, transactions, categories, settings);
      return { success: true };
    },
    [funds, summary.fundCalculations, transactions, categories, settings, persistState]
  );

  // Delete/Archive fund
  const deleteFund = useCallback(
    (id: string) => {
      const hasTransactions = transactions.some((t) => {
        if (t.type === 'expense' && t.fundId === id) return true;
        if (t.type === 'transfer' && (t.fromFundId === id || t.toFundId === id)) return true;
        if (t.type === 'income' && t.allocations?.some((a) => a.fundId === id)) return true;
        return false;
      });

      let nextFunds: Fund[];
      if (hasTransactions) {
        // Safe archive so historical transaction balances remain accurate
        nextFunds = funds.map((f) => (f.id === id ? { ...f, isArchived: true } : f));
      } else {
        nextFunds = funds.filter((f) => f.id !== id);
      }

      setFunds(nextFunds);
      persistState(nextFunds, transactions, categories, settings);
      return { success: true };
    },
    [funds, transactions, categories, settings, persistState]
  );

  // Update Allocation Rules (Strict 100% check)
  const updateAllocationRules = useCallback(
    (rules: { fundId: string; percentage: number }[]) => {
      const total = rules.reduce((acc, r) => acc + (Number(r.percentage) || 0), 0);
      const roundedTotal = Math.round(total * 100) / 100;

      if (roundedTotal !== 100) {
        return {
          success: false,
          error: `Total percentage must equal 100%. Current total: ${roundedTotal}%`,
        };
      }

      const nextFunds = funds.map((f) => {
        const rule = rules.find((r) => r.fundId === f.id);
        if (rule) {
          return {
            ...f,
            allocationPercentage: rule.percentage,
            updatedAt: new Date().toISOString(),
          };
        }
        return f;
      });

      setFunds(nextFunds);
      persistState(nextFunds, transactions, categories, settings);
      return { success: true };
    },
    [funds, transactions, categories, settings, persistState]
  );

  // Add Category
  const addCategory = useCallback(
    (category: { name: string; icon: string; color: string; type: 'expense' | 'income' }) => {
      const newCat: Category = {
        id: `cat-${Date.now()}`,
        name: category.name.trim(),
        icon: category.icon || 'Tag',
        color: category.color || '#F59E0B',
        type: category.type,
        isCustom: true,
      };
      const nextCategories = [...categories, newCat];
      setCategories(nextCategories);
      persistState(funds, transactions, nextCategories, settings);
      return newCat;
    },
    [categories, funds, transactions, settings, persistState]
  );

  // Delete Category
  const deleteCategory = useCallback(
    (id: string) => {
      const nextCategories = categories.filter((c) => c.id !== id);
      setCategories(nextCategories);
      persistState(funds, transactions, nextCategories, settings);
    },
    [categories, funds, transactions, settings, persistState]
  );

  // Update Category
  const updateCategory = useCallback(
    (id: string, updated: Partial<Category>) => {
      const existing = categories.find((c) => c.id === id);
      if (!existing) return { success: false, error: 'Category not found' };

      const nextCategories = categories.map((c) => {
        if (c.id === id) {
          return {
            ...c,
            ...updated,
            name: updated.name !== undefined ? updated.name.trim() : c.name,
          };
        }
        return c;
      });

      // If category name was renamed, update linked transactions so history stays consistent
      let nextTransactions = transactions;
      if (updated.name && updated.name.trim() !== existing.name) {
        const oldName = existing.name;
        const newName = updated.name.trim();
        nextTransactions = transactions.map((t) => {
          if ('category' in t && (t as any).category === oldName) {
            return { ...(t as any), category: newName };
          }
          return t;
        });
        setTransactions(nextTransactions);
      }

      setCategories(nextCategories);
      persistState(funds, nextTransactions, nextCategories, settings);
      return { success: true };
    },
    [categories, transactions, funds, settings, persistState]
  );

  // Sync with Cloud Database
  const syncWithCloud = useCallback(
    async (customUrl?: string, customKey?: string) => {
      const url =
        customUrl ||
        settings.supabaseUrl ||
        (typeof window !== 'undefined'
          ? localStorage.getItem('rizqwise_supabase_url') || localStorage.getItem('rizqflow_supabase_url')
          : undefined) ||
        process.env.NEXT_PUBLIC_SUPABASE_URL;
      const key =
        customKey ||
        settings.supabaseAnonKey ||
        (typeof window !== 'undefined'
          ? localStorage.getItem('rizqwise_supabase_key') || localStorage.getItem('rizqflow_supabase_key')
          : undefined) ||
        process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

      if (!url || !key) {
        return { success: false, message: 'Please enter your Supabase Project URL and Anon API Key.' };
      }

      if (typeof window !== 'undefined') {
        localStorage.setItem('rizqwise_supabase_url', url);
        localStorage.setItem('rizqwise_supabase_key', key);
        localStorage.setItem('rizqflow_supabase_url', url);
        localStorage.setItem('rizqflow_supabase_key', key);
      }

      const res = await pushToSupabase(
        { funds, transactions, categories, settings },
        url,
        key
      );

      if (!res.success) {
        return { success: false, message: res.error || 'Failed to sync with Supabase cloud.' };
      }

      const updatedSettings: AppSettings = {
        ...settings,
        supabaseUrl: url,
        supabaseAnonKey: key,
        cloudSyncEnabled: true,
        lastSyncedAt: new Date().toISOString(),
      };
      setSettings(updatedSettings);
      persistState(funds, transactions, categories, updatedSettings);

      return {
        success: true,
        message: 'Connected & Synced! All your devices with these credentials will stay in sync.',
      };
    },
    [funds, transactions, categories, settings, persistState]
  );

  // Pull latest from Cloud Database
  const pullLatestFromCloud = useCallback(
    async (customUrl?: string, customKey?: string) => {
      const url =
        customUrl ||
        settings.supabaseUrl ||
        (typeof window !== 'undefined'
          ? localStorage.getItem('rizqwise_supabase_url') || localStorage.getItem('rizqflow_supabase_url')
          : undefined) ||
        process.env.NEXT_PUBLIC_SUPABASE_URL;
      const key =
        customKey ||
        settings.supabaseAnonKey ||
        (typeof window !== 'undefined'
          ? localStorage.getItem('rizqwise_supabase_key') || localStorage.getItem('rizqflow_supabase_key')
          : undefined) ||
        process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

      if (!url || !key) {
        return { success: false, message: 'Supabase credentials missing.' };
      }

      const res = await pullFromSupabase(url, key);
      if (res.success && res.data) {
        if (res.data.funds) setFunds(res.data.funds);
        if (res.data.transactions) setTransactions(res.data.transactions);
        if (res.data.categories) setCategories(res.data.categories);
        if (res.data.settings) setSettings(res.data.settings);
        persistState(
          res.data.funds || funds,
          res.data.transactions || transactions,
          res.data.categories || categories,
          res.data.settings || settings
        );
        return { success: true, message: 'Latest financial data successfully loaded from cloud!' };
      }
      return { success: false, message: res.error || 'No remote cloud data found yet.' };
    },
    [funds, transactions, categories, settings, persistState]
  );

  // Update Settings
  const updateSettings = useCallback(
    (newSettings: Partial<AppSettings>) => {
      const updated = { ...settings, ...newSettings };
      setSettings(updated);
      persistState(funds, transactions, categories, updated);
    },
    [settings, funds, transactions, categories, persistState]
  );

  // Custom Combined Stats Management
  const addCustomStat = useCallback(
    (stat: Omit<CustomStatMetric, 'id'>) => {
      const newStat: CustomStatMetric = {
        ...stat,
        id: `stat-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`,
      };
      const current = settings.customStats || [];
      const nextStats = [...current, newStat];
      updateSettings({ customStats: nextStats });
      return { success: true };
    },
    [settings.customStats, updateSettings]
  );

  const updateCustomStat = useCallback(
    (id: string, updated: Partial<CustomStatMetric>) => {
      const current = settings.customStats || [];
      const nextStats = current.map((s) => (s.id === id ? { ...s, ...updated } : s));
      updateSettings({ customStats: nextStats });
      return { success: true };
    },
    [settings.customStats, updateSettings]
  );

  const deleteCustomStat = useCallback(
    (id: string) => {
      const current = settings.customStats || [];
      const nextStats = current.filter((s) => s.id !== id);
      updateSettings({ customStats: nextStats });
      return { success: true };
    },
    [settings.customStats, updateSettings]
  );

  // Import Full Data
  const importData = useCallback(
    (data: { funds?: Fund[]; transactions?: Transaction[]; categories?: Category[]; settings?: AppSettings }) => {
      try {
        const newFunds = data.funds || funds;
        const newTransactions = data.transactions || transactions;
        const newCategories = data.categories || categories;
        const newSettings = data.settings || settings;

        setFunds(newFunds);
        setTransactions(newTransactions);
        setCategories(newCategories);
        setSettings(newSettings);
        persistState(newFunds, newTransactions, newCategories, newSettings);
        return true;
      } catch (e) {
        console.error('Import failed:', e);
        return false;
      }
    },
    [funds, transactions, categories, settings, persistState]
  );

  // Reset to Defaults
  const resetToDefaults = useCallback(() => {
    setFunds(DEFAULT_FUNDS);
    setTransactions([]);
    setCategories(DEFAULT_CATEGORIES);
    setSettings(DEFAULT_SETTINGS);
    persistState(DEFAULT_FUNDS, [], DEFAULT_CATEGORIES, DEFAULT_SETTINGS);
  }, [persistState]);

  // --- Account Lock & Passcode Management ---
  const [isUnlocked, setIsUnlocked] = useState<boolean>(true);

  // Password protection is active if enabled in settings and a non-empty password is set
  const isPasswordRequired = useMemo(() => {
    return Boolean(settings.isPasswordProtected && settings.appPassword && settings.appPassword.trim().length > 0);
  }, [settings.isPasswordProtected, settings.appPassword]);

  // Synchronize lock state based on session and remembered tokens
  useEffect(() => {
    if (!isPasswordRequired) {
      setIsUnlocked(true);
      return;
    }

    if (typeof window !== 'undefined') {
      const sessionUnlocked = sessionStorage.getItem('rizqwise_session_unlocked') === 'true';
      const storedToken = localStorage.getItem('rizqwise_device_unlocked_token');
      const expectedToken = settings.appPassword ? btoa(encodeURIComponent(settings.appPassword)) : '';
      if (sessionUnlocked || (storedToken && storedToken === expectedToken)) {
        setIsUnlocked(true);
      } else {
        setIsUnlocked(false);
      }
    }
  }, [isPasswordRequired, settings.appPassword]);

  const unlockWithPassword = useCallback(
    (password: string, rememberDevice = false) => {
      if (!settings.appPassword || password === settings.appPassword) {
        setIsUnlocked(true);
        if (typeof window !== 'undefined') {
          sessionStorage.setItem('rizqwise_session_unlocked', 'true');
          if (rememberDevice && settings.appPassword) {
            localStorage.setItem('rizqwise_device_unlocked_token', btoa(encodeURIComponent(settings.appPassword)));
          } else {
            localStorage.removeItem('rizqwise_device_unlocked_token');
          }
        }
        return { success: true };
      }
      return { success: false, error: 'Incorrect password. Please try again.' };
    },
    [settings.appPassword]
  );

  const lockAccount = useCallback(() => {
    setIsUnlocked(false);
    if (typeof window !== 'undefined') {
      sessionStorage.removeItem('rizqwise_session_unlocked');
      localStorage.removeItem('rizqwise_device_unlocked_token');
    }
  }, []);

  const setPassword = useCallback(
    (newPassword: string) => {
      const updated = {
        ...settings,
        isPasswordProtected: true,
        appPassword: newPassword,
      };
      setSettings(updated);
      persistState(funds, transactions, categories, updated);
      setIsUnlocked(true);
      if (typeof window !== 'undefined') {
        sessionStorage.setItem('rizqwise_session_unlocked', 'true');
        localStorage.setItem('rizqwise_device_unlocked_token', btoa(encodeURIComponent(newPassword)));
      }
    },
    [settings, funds, transactions, categories, persistState]
  );

  const removePassword = useCallback(() => {
    const updated = {
      ...settings,
      isPasswordProtected: false,
      appPassword: '',
    };
    setSettings(updated);
    persistState(funds, transactions, categories, updated);
    setIsUnlocked(true);
    if (typeof window !== 'undefined') {
      sessionStorage.removeItem('rizqwise_session_unlocked');
      localStorage.removeItem('rizqwise_device_unlocked_token');
    }
  }, [settings, funds, transactions, categories, persistState]);

  // ─────────────────────────────────────────────────────────────────────────
  // AMANAH (Trust Funds) CRUD
  // ─────────────────────────────────────────────────────────────────────────
  const addAmanah = useCallback((entry: {
    personName: string;
    description: string;
    amount: number;
    dateReceived: string;
    dueDate?: string;
    notes?: string;
  }): { success: boolean; error?: string } => {
    if (!entry.personName.trim()) return { success: false, error: 'Person name is required.' };
    if (!entry.amount || entry.amount <= 0) return { success: false, error: 'Amount must be positive.' };
    const now = new Date().toISOString();
    const newEntry: AmanahEntry = {
      id: `amanah-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
      personName: entry.personName.trim(),
      description: entry.description.trim(),
      amount: entry.amount,
      amountReturned: 0,
      remainingAmount: entry.amount,
      dateReceived: entry.dateReceived,
      dueDate: entry.dueDate,
      status: 'holding',
      notes: entry.notes,
      createdAt: now,
      updatedAt: now,
    };
    const updated = [...amanahEntries, newEntry];
    setAmanahEntries(updated);
    persistTrustState(updated, amanahReturns, lendingEntries, lendingRepayments);
    return { success: true };
  }, [amanahEntries, amanahReturns, lendingEntries, lendingRepayments, persistTrustState]);

  const updateAmanah = useCallback((id: string, updated: Partial<AmanahEntry>): { success: boolean; error?: string } => {
    const newList = amanahEntries.map((e) => e.id === id ? { ...e, ...updated, updatedAt: new Date().toISOString() } : e);
    setAmanahEntries(newList);
    persistTrustState(newList, amanahReturns, lendingEntries, lendingRepayments);
    return { success: true };
  }, [amanahEntries, amanahReturns, lendingEntries, lendingRepayments, persistTrustState]);

  const deleteAmanah = useCallback((id: string): { success: boolean } => {
    const newEntries = amanahEntries.filter((e) => e.id !== id);
    const newReturns = amanahReturns.filter((r) => r.amanahId !== id);
    setAmanahEntries(newEntries);
    setAmanahReturns(newReturns);
    persistTrustState(newEntries, newReturns, lendingEntries, lendingRepayments);
    return { success: true };
  }, [amanahEntries, amanahReturns, lendingEntries, lendingRepayments, persistTrustState]);

  const recordAmanahReturn = useCallback((ret: {
    amanahId: string;
    amount: number;
    date: string;
    notes?: string;
  }): { success: boolean; error?: string } => {
    const entry = amanahEntries.find((e) => e.id === ret.amanahId);
    if (!entry) return { success: false, error: 'Amanah entry not found.' };
    if (ret.amount <= 0) return { success: false, error: 'Return amount must be positive.' };
    if (ret.amount > entry.remainingAmount) return { success: false, error: `Cannot return more than remaining (${entry.remainingAmount}).` };
    const now = new Date().toISOString();
    const newReturn: AmanahReturn = {
      id: `amanah-ret-${Date.now()}`,
      amanahId: ret.amanahId,
      amount: ret.amount,
      date: ret.date,
      notes: ret.notes,
      createdAt: now,
    };
    const newReturns = [...amanahReturns, newReturn];
    const newAmountReturned = entry.amountReturned + ret.amount;
    const newRemaining = entry.amount - newAmountReturned;
    const newStatus: AmanahEntry['status'] = newRemaining <= 0 ? 'returned' : 'partial';
    const newEntries = amanahEntries.map((e) =>
      e.id === ret.amanahId
        ? { ...e, amountReturned: newAmountReturned, remainingAmount: newRemaining, status: newStatus, updatedAt: now }
        : e
    );
    setAmanahReturns(newReturns);
    setAmanahEntries(newEntries);
    persistTrustState(newEntries, newReturns, lendingEntries, lendingRepayments);
    return { success: true };
  }, [amanahEntries, amanahReturns, lendingEntries, lendingRepayments, persistTrustState]);

  // ─────────────────────────────────────────────────────────────────────────
  // LENDING (Money you lent out) CRUD
  // ─────────────────────────────────────────────────────────────────────────
  const addLending = useCallback((entry: {
    personName: string;
    description: string;
    amount: number;
    dateLent: string;
    dueDate?: string;
    notes?: string;
    fundId?: string;
    forceAllowNegative?: boolean;
  }): { success: boolean; error?: string; requiresConfirmation?: boolean; availableBalance?: number } => {
    if (!entry.personName.trim()) return { success: false, error: 'Person name is required.' };
    if (!entry.amount || entry.amount <= 0) return { success: false, error: 'Amount must be positive.' };

    const now = new Date().toISOString();
    const lendingId = `lending-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    const sourceFund = entry.fundId ? funds.find((f) => f.id === entry.fundId) : undefined;
    let linkedTxId: string | undefined;

    if (entry.fundId && sourceFund) {
      const currentBalance = summary.fundCalculations[entry.fundId]?.currentBalance ?? 0;
      if (currentBalance < entry.amount && !entry.forceAllowNegative) {
        if (settings.allowNegativeBalance) {
          return {
            success: false,
            requiresConfirmation: true,
            availableBalance: currentBalance,
            error: `Warning: Lending ${entry.amount} exceeds ${sourceFund.name}'s current balance (${currentBalance}). Proceed anyway?`,
          };
        }
        return {
          success: false,
          availableBalance: currentBalance,
          error: `Insufficient balance: ${sourceFund.name} only has ${currentBalance} available.`,
        };
      }

      linkedTxId = `exp_lend_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;
      const lendTx: ExpenseTransaction = {
        id: linkedTxId,
        type: 'expense',
        amount: entry.amount,
        title: `Lent to ${entry.personName.trim()}`,
        date: entry.dateLent || format(new Date(), 'yyyy-MM-dd'),
        fundId: sourceFund.id,
        category: 'External Lending',
        description: entry.description.trim(),
        notes: entry.notes,
        isExternalLending: true,
        externalLendingId: lendingId,
        createdAt: now,
        updatedAt: now,
      };

      const nextTransactions = [lendTx, ...transactions];
      setTransactions(nextTransactions);
      persistState(funds, nextTransactions, categories, settings);
    }

    const newEntry: LendingEntry = {
      id: lendingId,
      personName: entry.personName.trim(),
      description: entry.description.trim(),
      amount: entry.amount,
      amountRecovered: 0,
      remainingAmount: entry.amount,
      dateLent: entry.dateLent,
      dueDate: entry.dueDate,
      status: 'active',
      fundId: sourceFund?.id,
      fundName: sourceFund?.name,
      linkedTxId,
      notes: entry.notes,
      createdAt: now,
      updatedAt: now,
    };
    const updated = [...lendingEntries, newEntry];
    setLendingEntries(updated);
    persistTrustState(amanahEntries, amanahReturns, updated, lendingRepayments);
    return { success: true };
  }, [funds, transactions, categories, settings, summary, persistState, amanahEntries, amanahReturns, lendingEntries, lendingRepayments, persistTrustState]);

  const updateLending = useCallback((
    id: string,
    updated: Partial<LendingEntry> & { forceAllowNegative?: boolean }
  ): { success: boolean; error?: string; requiresConfirmation?: boolean; availableBalance?: number } => {
    const oldEntry = lendingEntries.find((e) => e.id === id);
    if (!oldEntry) return { success: false, error: 'Lending entry not found.' };

    const now = new Date().toISOString();
    const { forceAllowNegative, ...fields } = updated;
    const newAmount = fields.amount ?? oldEntry.amount;
    const newPersonName = (fields.personName ?? oldEntry.personName).trim();
    const newDescription = (fields.description ?? oldEntry.description).trim();
    const newDateLent = fields.dateLent ?? oldEntry.dateLent;
    const newNotes = fields.notes !== undefined ? fields.notes : oldEntry.notes;

    const hasFundField = 'fundId' in fields;
    const targetFundId = hasFundField ? fields.fundId : oldEntry.fundId;
    const targetFund = targetFundId ? funds.find((f) => f.id === targetFundId) : undefined;

    let nextLinkedTxId = oldEntry.linkedTxId;
    let nextTransactions = [...transactions];
    let txChanged = false;

    if (!targetFund) {
      // Remove any existing linked deduction transaction
      if (oldEntry.linkedTxId) {
        nextTransactions = nextTransactions.filter((t) => t.id !== oldEntry.linkedTxId);
        txChanged = true;
      }
      nextLinkedTxId = undefined;
    } else {
      const currentBal = summary.fundCalculations[targetFund.id]?.currentBalance ?? 0;
      const oldTxExists = oldEntry.linkedTxId && transactions.some((t) => t.id === oldEntry.linkedTxId);
      const effectiveAvailable =
        oldTxExists && oldEntry.fundId === targetFund.id
          ? Math.round((currentBal + oldEntry.amount) * 100) / 100
          : currentBal;

      if (effectiveAvailable < newAmount && !forceAllowNegative) {
        if (settings.allowNegativeBalance) {
          return {
            success: false,
            requiresConfirmation: true,
            availableBalance: effectiveAvailable,
            error: `Warning: Lending ${newAmount} exceeds ${targetFund.name}'s available balance (${effectiveAvailable}). Proceed anyway?`,
          };
        }
        return {
          success: false,
          availableBalance: effectiveAvailable,
          error: `Insufficient balance: ${targetFund.name} only has ${effectiveAvailable} available.`,
        };
      }

      if (oldTxExists && oldEntry.linkedTxId) {
        nextTransactions = nextTransactions.map((t) =>
          t.id === oldEntry.linkedTxId
            ? ({
                ...t,
                amount: newAmount,
                fundId: targetFund.id,
                date: newDateLent,
                title: `Lent to ${newPersonName}`,
                description: newDescription,
                notes: newNotes,
                updatedAt: now,
              } as ExpenseTransaction)
            : t
        );
        txChanged = true;
      } else {
        nextLinkedTxId = `exp_lend_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;
        const lendTx: ExpenseTransaction = {
          id: nextLinkedTxId,
          type: 'expense',
          amount: newAmount,
          title: `Lent to ${newPersonName}`,
          date: newDateLent,
          fundId: targetFund.id,
          category: 'External Lending',
          description: newDescription,
          notes: newNotes,
          isExternalLending: true,
          externalLendingId: oldEntry.id,
          createdAt: now,
          updatedAt: now,
        };
        nextTransactions = [lendTx, ...nextTransactions];
        txChanged = true;
      }
    }

    if (txChanged) {
      setTransactions(nextTransactions);
      persistState(funds, nextTransactions, categories, settings);
    }

    const newRemaining = Math.max(0, Math.round((newAmount - oldEntry.amountRecovered) * 100) / 100);
    const nextStatus: LendingEntry['status'] =
      oldEntry.status === 'written_off'
        ? 'written_off'
        : newRemaining <= 0
        ? 'settled'
        : oldEntry.amountRecovered > 0
        ? 'partial'
        : 'active';

    const newList = lendingEntries.map((e) =>
      e.id === id
        ? {
            ...e,
            ...fields,
            personName: newPersonName,
            description: newDescription,
            amount: newAmount,
            remainingAmount: newRemaining,
            status: fields.status ?? nextStatus,
            fundId: targetFund?.id,
            fundName: targetFund?.name,
            linkedTxId: nextLinkedTxId,
            updatedAt: now,
          }
        : e
    );
    setLendingEntries(newList);
    persistTrustState(amanahEntries, amanahReturns, newList, lendingRepayments);
    return { success: true };
  }, [funds, transactions, categories, settings, summary, persistState, amanahEntries, amanahReturns, lendingEntries, lendingRepayments, persistTrustState]);

  const deleteLending = useCallback((id: string): { success: boolean } => {
    const target = lendingEntries.find((e) => e.id === id);
    const repTxIds = new Set(
      lendingRepayments.filter((r) => r.lendingId === id && r.linkedTxId).map((r) => r.linkedTxId!)
    );
    if (target?.linkedTxId) repTxIds.add(target.linkedTxId);

    if (repTxIds.size > 0) {
      const nextTransactions = transactions.filter((t) => !repTxIds.has(t.id));
      setTransactions(nextTransactions);
      persistState(funds, nextTransactions, categories, settings);
    }

    const newEntries = lendingEntries.filter((e) => e.id !== id);
    const newRepayments = lendingRepayments.filter((r) => r.lendingId !== id);
    setLendingEntries(newEntries);
    setLendingRepayments(newRepayments);
    persistTrustState(amanahEntries, amanahReturns, newEntries, newRepayments);
    return { success: true };
  }, [funds, transactions, categories, settings, persistState, amanahEntries, amanahReturns, lendingEntries, lendingRepayments, persistTrustState]);

  const recordLendingRepayment = useCallback((rep: {
    lendingId: string;
    amount: number;
    date: string;
    fundId?: string;
    notes?: string;
  }): { success: boolean; error?: string } => {
    const entry = lendingEntries.find((e) => e.id === rep.lendingId);
    if (!entry) return { success: false, error: 'Lending entry not found.' };
    if (rep.amount <= 0) return { success: false, error: 'Repayment amount must be positive.' };
    if (rep.amount > entry.remainingAmount) return { success: false, error: `Cannot recover more than remaining (${entry.remainingAmount}).` };

    const now = new Date().toISOString();
    const targetFund = rep.fundId ? funds.find((f) => f.id === rep.fundId) : undefined;
    let linkedTxId: string | undefined;

    if (targetFund) {
      linkedTxId = `inc_lendrec_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;
      const recoveryTx: IncomeTransaction = {
        id: linkedTxId,
        type: 'income',
        amount: rep.amount,
        source: 'Lending Recovery',
        date: rep.date || format(new Date(), 'yyyy-MM-dd'),
        description: `Loan recovered from ${entry.personName}`,
        notes: rep.notes,
        allocationMethod: 'manual',
        allocations: [
          {
            fundId: targetFund.id,
            fundName: targetFund.name,
            percentage: 100,
            amount: rep.amount,
          },
        ],
        isLendingRecovery: true,
        externalLendingId: entry.id,
        createdAt: now,
        updatedAt: now,
      };
      const nextTransactions = [recoveryTx, ...transactions];
      setTransactions(nextTransactions);
      persistState(funds, nextTransactions, categories, settings);
    }

    const newRep: LendingRepayment = {
      id: `lending-rep-${Date.now()}`,
      lendingId: rep.lendingId,
      amount: rep.amount,
      date: rep.date,
      fundId: targetFund?.id,
      fundName: targetFund?.name,
      linkedTxId,
      notes: rep.notes,
      createdAt: now,
    };
    const newRepayments = [...lendingRepayments, newRep];
    const newAmountRecovered = Math.round((entry.amountRecovered + rep.amount) * 100) / 100;
    const newRemaining = Math.max(0, Math.round((entry.amount - newAmountRecovered) * 100) / 100);
    const newStatus: LendingEntry['status'] = newRemaining <= 0 ? 'settled' : 'partial';
    const newEntries = lendingEntries.map((e) =>
      e.id === rep.lendingId
        ? { ...e, amountRecovered: newAmountRecovered, remainingAmount: newRemaining, status: newStatus, updatedAt: now }
        : e
    );
    setLendingRepayments(newRepayments);
    setLendingEntries(newEntries);
    persistTrustState(amanahEntries, amanahReturns, newEntries, newRepayments);
    return { success: true };
  }, [funds, transactions, categories, settings, persistState, amanahEntries, amanahReturns, lendingEntries, lendingRepayments, persistTrustState]);

  const writtenOffLending = useCallback((id: string): { success: boolean } => {
    const newList = lendingEntries.map((e) =>
      e.id === id ? { ...e, status: 'written_off' as const, updatedAt: new Date().toISOString() } : e
    );
    setLendingEntries(newList);
    persistTrustState(amanahEntries, amanahReturns, newList, lendingRepayments);
    return { success: true };
  }, [amanahEntries, amanahReturns, lendingEntries, lendingRepayments, persistTrustState]);

  return (
    <FinanceContext.Provider
      value={{
        funds,
        transactions,
        categories,
        settings,
        isLoading,
        selectedMonth,
        setSelectedMonth,
        summary,
        addIncome,
        addExpense,
        addTransfer,
        updateTransaction,
        deleteTransaction,
        addFund,
        updateFund,
        adjustFundBalance,
        deleteFund,
        updateAllocationRules,
        addCategory,
        updateCategory,
        deleteCategory,
        syncWithCloud,
        pullLatestFromCloud,
        updateSettings,
        importData,
        resetToDefaults,
        getFundById,
        getFundBalance,
        isUnlocked,
        isPasswordRequired,
        unlockWithPassword,
        lockAccount,
        setPassword,
        removePassword,
        loans: settings.categoryLoans || [],
        addCategoryLoan,
        repayCategoryLoan,
        customStats: settings.customStats || [],
        addCustomStat,
        updateCustomStat,
        deleteCustomStat,
        runningBalances,
        // Amanah (Trust)
        amanahEntries,
        amanahReturns,
        addAmanah,
        updateAmanah,
        deleteAmanah,
        recordAmanahReturn,
        // Lending
        lendingEntries,
        lendingRepayments,
        addLending,
        updateLending,
        deleteLending,
        recordLendingRepayment,
        writtenOffLending,
      }}
    >
      {children}
    </FinanceContext.Provider>
  );
}

export function useFinance() {
  const context = useContext(FinanceContext);
  if (!context) {
    throw new Error('useFinance must be used within a FinanceProvider');
  }
  return context;
}
