export interface Fund {
  id: string;
  name: string;
  icon: string;
  color: string;
  allocationPercentage: number;
  openingBalance: number;
  manualBalanceAdjustment?: number;
  monthlyBudget: number | null;
  isArchived: boolean;
  order: number;
  createdAt: string;
  updatedAt: string;
}

export interface FundAllocationSnapshot {
  fundId: string;
  fundName: string;
  percentage: number;
  amount: number;
}

export interface IncomeTransaction {
  id: string;
  type: 'income';
  amount: number;
  source: string;
  date: string; // YYYY-MM-DD
  description: string;
  notes?: string;
  allocationMethod: 'automatic' | 'manual' | 'none';
  allocations: FundAllocationSnapshot[];
  isLendingRecovery?: boolean;
  externalLendingId?: string;
  createdAt: string;
  updatedAt: string;
}

export interface ExpenseTransaction {
  id: string;
  type: 'expense';
  amount: number;
  title: string;
  date: string; // YYYY-MM-DD
  fundId: string;
  category: string;
  description?: string;
  notes?: string;
  paymentMethod?: string;
  isLoanRepayment?: boolean;
  loanId?: string;
  repaidToFundId?: string;
  isExternalLending?: boolean;
  externalLendingId?: string;
  createdAt: string;
  updatedAt: string;
}

export interface TransferTransaction {
  id: string;
  type: 'transfer';
  amount: number;
  fromFundId: string;
  toFundId: string;
  date: string; // YYYY-MM-DD
  title: string;
  description?: string;
  notes?: string;
  isLoan?: boolean;
  isLoanRepayment?: boolean;
  loanId?: string;
  createdAt: string;
  updatedAt: string;
}

export interface CategoryLoan {
  id: string;
  lenderFundId: string;     // Fund lending the money (e.g. Savings)
  borrowerFundId: string;   // Fund receiving the loan (e.g. Personal Expenses)
  amount: number;           // Total loan amount
  amountRepaid: number;     // How much has been repaid
  remainingAmount: number;  // amount - amountRepaid
  date: string;             // YYYY-MM-DD
  status: 'active' | 'repaid';
  description?: string;
  notes?: string;
  createdAt: string;
  updatedAt: string;
}

export type Transaction = IncomeTransaction | ExpenseTransaction | TransferTransaction;

export interface Category {
  id: string;
  name: string;
  icon: string;
  color: string;
  type: 'expense' | 'income';
  isCustom?: boolean;
}

export interface CustomStatMetric {
  id: string;
  name: string; // e.g. "Available for Business", "Available to Spend"
  fundIds: string[]; // e.g. ['fund-investments', 'fund-business']
  icon?: string;
  color?: string;
  description?: string;
}

export interface AppSettings {
  appName: string;
  tagline: string;
  currency: string;
  currencySymbol: string;
  currencyPosition: 'prefix' | 'suffix';
  dateFormat: string;
  monthStartDay: number;
  allowNegativeBalance: boolean;
  onboardingCompleted: boolean;
  budgetWarningThreshold: number; // e.g. 80
  supabaseUrl?: string;
  supabaseAnonKey?: string;
  cloudSyncEnabled?: boolean;
  lastSyncedAt?: string;
  // Security & Password Lock
  isPasswordProtected?: boolean;
  appPassword?: string;
  autoLockMinutes?: number;
  // Custom Combined Stats
  customStats?: CustomStatMetric[];
  // Inter-Category Loans
  categoryLoans?: CategoryLoan[];
}

export interface FundCalculations {
  fundId: string;
  openingBalance: number;
  lifetimeAllocated: number;
  lifetimeSpent: number;
  transfersReceived: number;
  transfersSent: number;
  currentBalance: number;
  periodAllocated: number;
  periodSpent: number;
  periodTransfersReceived: number;
  periodTransfersSent: number;
  // Category Total Inflows & Outflows (Accounting for transfers as fund-level expenses/income)
  totalOutflows: number;
  totalInflows: number;
  activeLoansBorrowed: number;
  activeLoansLent: number;
  // Money lent out to people from this fund (still owed back to you, not spent).
  // currentBalance is the ACTIVE balance (lent money already deducted);
  // totalBalanceWithLent = currentBalance + lentOutstanding.
  lentOutstanding: number; // lent to people + lent to other funds (inter-category loans)
  lentToFunds: number; // portion of lentOutstanding lent to other funds
  totalBalanceWithLent: number;
  monthlyBudget: number | null;
  budgetSpent: number;
  budgetRemaining: number | null;
  budgetUtilization: number | null;
  // Reconciliation & Deviation Tracker
  totalDistributed: number;
  accountedAmount: number;
  deviation: number;
  isReconciled: boolean;
}

export interface DeficitFundInfo {
  fundId: string;
  fundName: string;
  deficitAmount: number;
  currentBalance: number;
  deviation?: number;
  color?: string;
  icon?: string;
}

export interface TransactionPostBalance {
  transactionId: string;
  totalBalanceAfter: number;
  fundBalanceAfter?: number;
  fromFundBalanceAfter?: number;
  toFundBalanceAfter?: number;
  fundBalancesAfter: Record<string, number>;
}

// ─── Amanah (Trust Funds held on behalf of others) ───────────────────────────
// Money someone else has kept with you. NEVER counts in your personal balance.
export interface AmanahEntry {
  id: string;
  personName: string;          // Who this money belongs to
  description: string;         // What it is / why they kept it
  amount: number;              // Original amount received
  amountReturned: number;      // How much has been returned so far
  remainingAmount: number;     // amount - amountReturned
  dateReceived: string;        // YYYY-MM-DD
  dueDate?: string;            // When they expect it back (optional)
  status: 'holding' | 'returned' | 'partial';
  notes?: string;
  createdAt: string;
  updatedAt: string;
}

export interface AmanahReturn {
  id: string;
  amanahId: string;
  amount: number;
  date: string;                // YYYY-MM-DD
  notes?: string;
  createdAt: string;
}

// ─── Lending (Money you lent to someone) ─────────────────────────────────────
// Money you gave out as a loan. Can optionally be linked to a fund (e.g. Business)
// so lending deducts from that fund and recovery restores it.
export interface LendingEntry {
  id: string;
  personName: string;          // Who borrowed from you
  description: string;         // Purpose of the loan
  amount: number;              // Original amount lent
  amountRecovered: number;     // How much has been returned
  remainingAmount: number;     // amount - amountRecovered
  dateLent: string;            // YYYY-MM-DD
  dueDate?: string;            // When they said they'll return it (optional)
  status: 'active' | 'settled' | 'partial' | 'written_off';
  fundId?: string;             // Optional source fund ID (e.g. Business)
  fundName?: string;           // Snapshot of source fund name
  linkedTxId?: string;         // Linked ExpenseTransaction ID that deducted from fund
  notes?: string;
  createdAt: string;
  updatedAt: string;
}

export interface LendingRepayment {
  id: string;
  lendingId: string;
  amount: number;
  date: string;                // YYYY-MM-DD
  fundId?: string;             // Fund where recovered money was returned
  fundName?: string;
  linkedTxId?: string;         // Linked IncomeTransaction ID that restored fund
  notes?: string;
  createdAt: string;
}

export interface DashboardSummary {
  totalBalance: number; // Active balance (lent-out money already deducted)
  totalLentOutstanding: number; // Money lent to people, still owed back
  totalBalanceWithLent: number; // totalBalance + totalLentOutstanding
  periodIncome: number;
  periodExpenses: number;
  periodAllocated: number;
  netSavings: number;
  fundCalculations: Record<string, FundCalculations>;
  totalDeficit: number;
  deficitFunds: DeficitFundInfo[];
  netAvailableWealth: number;
  categoryLoans: CategoryLoan[];
  totalActiveLoans: number;
}
