'use client';

import React, { useState, useMemo } from 'react';
import { useFinance } from '@/lib/context/finance-context';
import { formatCurrency } from '@/lib/finance-engine';
import { AmanahEntry, LendingEntry, AmanahReturn, LendingRepayment } from '@/types/finance';
import { format, parseISO, differenceInDays } from 'date-fns';
import {
  ShieldCheck,
  HandCoins,
  Plus,
  User,
  Calendar,
  CheckCircle2,
  AlertCircle,
  Clock,
  Trash2,
  ChevronDown,
  ChevronUp,
  X,
  ArrowDownLeft,
  ArrowUpRight,
  FileText,
  PenLine,
  AlertTriangle,
  RotateCcw,
} from 'lucide-react';

// ─── Shared input style ───────────────────────────────────────────────────────
const inp = 'w-full px-3 py-2 text-sm border border-slate-200 rounded-xl bg-slate-50 focus:outline-none focus:ring-2 focus:ring-amber-400 placeholder:text-slate-400';
const lbl = 'block text-xs font-bold text-slate-600 mb-1';

// ─── Amanah Modal ─────────────────────────────────────────────────────────────
function AmanahModal({
  onClose,
  editing,
}: {
  onClose: () => void;
  editing?: AmanahEntry;
}) {
  const { settings, addAmanah, updateAmanah } = useFinance();
  const [personName, setPersonName] = useState(editing?.personName || '');
  const [description, setDescription] = useState(editing?.description || '');
  const [amount, setAmount] = useState(editing?.amount?.toString() || '');
  const [dateReceived, setDateReceived] = useState(editing?.dateReceived || format(new Date(), 'yyyy-MM-dd'));
  const [dueDate, setDueDate] = useState(editing?.dueDate || '');
  const [notes, setNotes] = useState(editing?.notes || '');
  const [error, setError] = useState('');

  const handleSubmit = () => {
    setError('');
    const amt = parseFloat(amount);
    if (!personName.trim()) return setError('Person name is required.');
    if (!description.trim()) return setError('Description is required.');
    if (isNaN(amt) || amt <= 0) return setError('Enter a valid positive amount.');

    if (editing) {
      updateAmanah(editing.id, { personName, description, amount: amt, dateReceived, dueDate: dueDate || undefined, notes });
    } else {
      const res = addAmanah({ personName, description, amount: amt, dateReceived, dueDate: dueDate || undefined, notes });
      if (!res.success) return setError(res.error || 'Failed to add.');
    }
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm">
      <div className="bg-white w-full max-w-md rounded-2xl shadow-2xl border border-slate-200 overflow-hidden">
        <div className="bg-teal-600 px-5 py-4 flex items-center justify-between">
          <h3 className="font-bold text-white flex items-center gap-2">
            <ShieldCheck className="w-5 h-5" />
            {editing ? 'Edit Amanah Entry' : 'Add Amanah (Trust Funds)'}
          </h3>
          <button onClick={onClose} className="text-white/80 hover:text-white"><X className="w-5 h-5" /></button>
        </div>
        <div className="p-5 space-y-3 text-sm">
          <p className="text-xs text-slate-500 bg-teal-50 border border-teal-100 rounded-xl p-3">
            💡 Amanah = money someone else has entrusted with you. This does <strong>NOT</strong> affect your personal funds.
          </p>
          {error && <p className="text-xs text-red-600 font-semibold bg-red-50 p-2 rounded-lg">{error}</p>}
          <div>
            <label className={lbl}>Person's Name *</label>
            <input className={inp} placeholder="e.g. Ahmed Bhai" value={personName} onChange={(e) => setPersonName(e.target.value)} />
          </div>
          <div>
            <label className={lbl}>Description / Purpose *</label>
            <input className={inp} placeholder="e.g. Business savings kept for safekeeping" value={description} onChange={(e) => setDescription(e.target.value)} />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className={lbl}>Amount ({settings.currencySymbol}) *</label>
              <input type="number" className={inp} placeholder="0" value={amount} onChange={(e) => setAmount(e.target.value)} />
            </div>
            <div>
              <label className={lbl}>Date Received</label>
              <input type="date" className={inp} value={dateReceived} onChange={(e) => setDateReceived(e.target.value)} />
            </div>
          </div>
          <div>
            <label className={lbl}>Expected Return Date (optional)</label>
            <input type="date" className={inp} value={dueDate} onChange={(e) => setDueDate(e.target.value)} />
          </div>
          <div>
            <label className={lbl}>Notes (optional)</label>
            <textarea className={inp + ' resize-none'} rows={2} placeholder="Any additional notes..." value={notes} onChange={(e) => setNotes(e.target.value)} />
          </div>
          <div className="flex gap-3 pt-2">
            <button onClick={onClose} className="flex-1 py-2.5 rounded-xl border border-slate-200 text-sm font-bold text-slate-600 hover:bg-slate-50">Cancel</button>
            <button onClick={handleSubmit} className="flex-1 py-2.5 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-sm font-bold">{editing ? 'Save Changes' : 'Add Amanah'}</button>
          </div>
        </div>
      </div>
    </div>
  );
}

// ─── Amanah Return Modal ──────────────────────────────────────────────────────
function AmanahReturnModal({ entry, onClose }: { entry: AmanahEntry; onClose: () => void }) {
  const { settings, recordAmanahReturn } = useFinance();
  const [amount, setAmount] = useState('');
  const [date, setDate] = useState(format(new Date(), 'yyyy-MM-dd'));
  const [notes, setNotes] = useState('');
  const [error, setError] = useState('');

  const handleSubmit = () => {
    const amt = parseFloat(amount);
    if (isNaN(amt) || amt <= 0) return setError('Enter a valid amount.');
    const res = recordAmanahReturn({ amanahId: entry.id, amount: amt, date, notes });
    if (!res.success) return setError(res.error || 'Failed.');
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm">
      <div className="bg-white w-full max-w-sm rounded-2xl shadow-2xl border border-slate-200 overflow-hidden">
        <div className="bg-teal-600 px-5 py-4 flex items-center justify-between">
          <h3 className="font-bold text-white">Record Return — {entry.personName}</h3>
          <button onClick={onClose} className="text-white/80 hover:text-white"><X className="w-5 h-5" /></button>
        </div>
        <div className="p-5 space-y-3 text-sm">
          <p className="text-xs text-slate-500">Remaining to return: <strong className="text-teal-700">{formatCurrency(entry.remainingAmount, settings)}</strong></p>
          {error && <p className="text-xs text-red-600 font-semibold bg-red-50 p-2 rounded-lg">{error}</p>}
          <div>
            <label className={lbl}>Amount Returned ({settings.currencySymbol})</label>
            <input type="number" className={inp} placeholder={entry.remainingAmount.toString()} value={amount} onChange={(e) => setAmount(e.target.value)} />
          </div>
          <div>
            <label className={lbl}>Date</label>
            <input type="date" className={inp} value={date} onChange={(e) => setDate(e.target.value)} />
          </div>
          <div>
            <label className={lbl}>Notes</label>
            <input className={inp} placeholder="e.g. Returned via bank transfer" value={notes} onChange={(e) => setNotes(e.target.value)} />
          </div>
          <div className="flex gap-3 pt-1">
            <button onClick={onClose} className="flex-1 py-2.5 rounded-xl border border-slate-200 text-sm font-bold text-slate-600">Cancel</button>
            <button onClick={handleSubmit} className="flex-1 py-2.5 rounded-xl bg-teal-600 text-white text-sm font-bold">Record Return</button>
          </div>
        </div>
      </div>
    </div>
  );
}

// ─── Lending Modal ────────────────────────────────────────────────────────────
function LendingModal({
  onClose,
  editing,
}: {
  onClose: () => void;
  editing?: LendingEntry;
}) {
  const { settings, addLending, updateLending } = useFinance();
  const [personName, setPersonName] = useState(editing?.personName || '');
  const [description, setDescription] = useState(editing?.description || '');
  const [amount, setAmount] = useState(editing?.amount?.toString() || '');
  const [dateLent, setDateLent] = useState(editing?.dateLent || format(new Date(), 'yyyy-MM-dd'));
  const [dueDate, setDueDate] = useState(editing?.dueDate || '');
  const [notes, setNotes] = useState(editing?.notes || '');
  const [error, setError] = useState('');

  const handleSubmit = () => {
    setError('');
    const amt = parseFloat(amount);
    if (!personName.trim()) return setError('Person name is required.');
    if (!description.trim()) return setError('Description is required.');
    if (isNaN(amt) || amt <= 0) return setError('Enter a valid positive amount.');

    if (editing) {
      updateLending(editing.id, { personName, description, amount: amt, dateLent, dueDate: dueDate || undefined, notes });
    } else {
      const res = addLending({ personName, description, amount: amt, dateLent, dueDate: dueDate || undefined, notes });
      if (!res.success) return setError(res.error || 'Failed to add.');
    }
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm">
      <div className="bg-white w-full max-w-md rounded-2xl shadow-2xl border border-slate-200 overflow-hidden">
        <div className="bg-orange-600 px-5 py-4 flex items-center justify-between">
          <h3 className="font-bold text-white flex items-center gap-2">
            <HandCoins className="w-5 h-5" />
            {editing ? 'Edit Lending Entry' : 'Add Lending (Money You Lent)'}
          </h3>
          <button onClick={onClose} className="text-white/80 hover:text-white"><X className="w-5 h-5" /></button>
        </div>
        <div className="p-5 space-y-3 text-sm">
          <p className="text-xs text-slate-500 bg-orange-50 border border-orange-100 rounded-xl p-3">
            💡 Track money you lent to others. This is a <strong>separate tracker</strong> and does not deduct from your funds automatically.
          </p>
          {error && <p className="text-xs text-red-600 font-semibold bg-red-50 p-2 rounded-lg">{error}</p>}
          <div>
            <label className={lbl}>Borrower's Name *</label>
            <input className={inp} placeholder="e.g. Usman" value={personName} onChange={(e) => setPersonName(e.target.value)} />
          </div>
          <div>
            <label className={lbl}>Purpose / Description *</label>
            <input className={inp} placeholder="e.g. Business loan for inventory" value={description} onChange={(e) => setDescription(e.target.value)} />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className={lbl}>Amount Lent ({settings.currencySymbol}) *</label>
              <input type="number" className={inp} placeholder="0" value={amount} onChange={(e) => setAmount(e.target.value)} />
            </div>
            <div>
              <label className={lbl}>Date Lent</label>
              <input type="date" className={inp} value={dateLent} onChange={(e) => setDateLent(e.target.value)} />
            </div>
          </div>
          <div>
            <label className={lbl}>Due Date (when they said they'll return it, optional)</label>
            <input type="date" className={inp} value={dueDate} onChange={(e) => setDueDate(e.target.value)} />
          </div>
          <div>
            <label className={lbl}>Notes (optional)</label>
            <textarea className={inp + ' resize-none'} rows={2} placeholder="Any agreement details..." value={notes} onChange={(e) => setNotes(e.target.value)} />
          </div>
          <div className="flex gap-3 pt-2">
            <button onClick={onClose} className="flex-1 py-2.5 rounded-xl border border-slate-200 text-sm font-bold text-slate-600">Cancel</button>
            <button onClick={handleSubmit} className="flex-1 py-2.5 rounded-xl bg-orange-600 hover:bg-orange-700 text-white text-sm font-bold">{editing ? 'Save Changes' : 'Add Lending'}</button>
          </div>
        </div>
      </div>
    </div>
  );
}

// ─── Lending Repayment Modal ──────────────────────────────────────────────────
function LendingRepayModal({ entry, onClose }: { entry: LendingEntry; onClose: () => void }) {
  const { settings, recordLendingRepayment } = useFinance();
  const [amount, setAmount] = useState('');
  const [date, setDate] = useState(format(new Date(), 'yyyy-MM-dd'));
  const [notes, setNotes] = useState('');
  const [error, setError] = useState('');

  const handleSubmit = () => {
    const amt = parseFloat(amount);
    if (isNaN(amt) || amt <= 0) return setError('Enter a valid amount.');
    const res = recordLendingRepayment({ lendingId: entry.id, amount: amt, date, notes });
    if (!res.success) return setError(res.error || 'Failed.');
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm">
      <div className="bg-white w-full max-w-sm rounded-2xl shadow-2xl border border-slate-200 overflow-hidden">
        <div className="bg-orange-600 px-5 py-4 flex items-center justify-between">
          <h3 className="font-bold text-white">Record Repayment — {entry.personName}</h3>
          <button onClick={onClose} className="text-white/80 hover:text-white"><X className="w-5 h-5" /></button>
        </div>
        <div className="p-5 space-y-3 text-sm">
          <p className="text-xs text-slate-500">Outstanding: <strong className="text-orange-700">{formatCurrency(entry.remainingAmount, settings)}</strong></p>
          {error && <p className="text-xs text-red-600 font-semibold bg-red-50 p-2 rounded-lg">{error}</p>}
          <div>
            <label className={lbl}>Amount Received Back ({settings.currencySymbol})</label>
            <input type="number" className={inp} placeholder={entry.remainingAmount.toString()} value={amount} onChange={(e) => setAmount(e.target.value)} />
          </div>
          <div>
            <label className={lbl}>Date</label>
            <input type="date" className={inp} value={date} onChange={(e) => setDate(e.target.value)} />
          </div>
          <div>
            <label className={lbl}>Notes</label>
            <input className={inp} placeholder="e.g. Received via EasyPaisa" value={notes} onChange={(e) => setNotes(e.target.value)} />
          </div>
          <div className="flex gap-3 pt-1">
            <button onClick={onClose} className="flex-1 py-2.5 rounded-xl border border-slate-200 text-sm font-bold text-slate-600">Cancel</button>
            <button onClick={handleSubmit} className="flex-1 py-2.5 rounded-xl bg-orange-600 text-white text-sm font-bold">Record Recovery</button>
          </div>
        </div>
      </div>
    </div>
  );
}

// ─── Status Badge ─────────────────────────────────────────────────────────────
function AmanahBadge({ status }: { status: AmanahEntry['status'] }) {
  const map = {
    holding: 'bg-teal-100 text-teal-800',
    partial: 'bg-amber-100 text-amber-800',
    returned: 'bg-slate-100 text-slate-500',
  };
  const labels = { holding: 'Holding', partial: 'Partial', returned: 'Returned ✓' };
  return <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full uppercase ${map[status]}`}>{labels[status]}</span>;
}

function LendingBadge({ status }: { status: LendingEntry['status'] }) {
  const map: Record<LendingEntry['status'], string> = {
    active: 'bg-orange-100 text-orange-800',
    partial: 'bg-amber-100 text-amber-800',
    settled: 'bg-slate-100 text-slate-500',
    written_off: 'bg-red-100 text-red-700',
  };
  const labels: Record<LendingEntry['status'], string> = {
    active: 'Active',
    partial: 'Partial',
    settled: 'Settled ✓',
    written_off: 'Written Off',
  };
  return <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full uppercase ${map[status]}`}>{labels[status]}</span>;
}

// ─── Main Page ────────────────────────────────────────────────────────────────
export default function TrustLedgerPage() {
  const {
    settings,
    amanahEntries,
    amanahReturns,
    lendingEntries,
    lendingRepayments,
    deleteAmanah,
    deleteLending,
    writtenOffLending,
  } = useFinance();

  const [activeTab, setActiveTab] = useState<'amanah' | 'lending'>('amanah');
  const [showAmanahModal, setShowAmanahModal] = useState(false);
  const [showLendingModal, setShowLendingModal] = useState(false);
  const [editingAmanah, setEditingAmanah] = useState<AmanahEntry | undefined>();
  const [editingLending, setEditingLending] = useState<LendingEntry | undefined>();
  const [returningAmanah, setReturningAmanah] = useState<AmanahEntry | undefined>();
  const [repayingLending, setRepayingLending] = useState<LendingEntry | undefined>();
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [showAll, setShowAll] = useState(false);

  // ─── Computed Summary ───────────────────────────────────────────────────────
  const amanahSummary = useMemo(() => {
    const total = amanahEntries.reduce((s, e) => s + e.amount, 0);
    const returned = amanahEntries.reduce((s, e) => s + e.amountReturned, 0);
    const pending = amanahEntries.reduce((s, e) => s + e.remainingAmount, 0);
    const count = amanahEntries.filter((e) => e.status !== 'returned').length;
    return { total, returned, pending, count };
  }, [amanahEntries]);

  const lendingSummary = useMemo(() => {
    const total = lendingEntries.reduce((s, e) => s + e.amount, 0);
    const recovered = lendingEntries.reduce((s, e) => s + e.amountRecovered, 0);
    const pending = lendingEntries.filter((e) => e.status !== 'settled' && e.status !== 'written_off').reduce((s, e) => s + e.remainingAmount, 0);
    const overdue = lendingEntries.filter((e) => e.dueDate && e.status === 'active' && e.dueDate < format(new Date(), 'yyyy-MM-dd')).length;
    return { total, recovered, pending, overdue };
  }, [lendingEntries]);

  const getAmanahHistory = (id: string) => amanahReturns.filter((r) => r.amanahId === id).sort((a, b) => b.date.localeCompare(a.date));
  const getLendingHistory = (id: string) => lendingRepayments.filter((r) => r.lendingId === id).sort((a, b) => b.date.localeCompare(a.date));

  const sortedAmanah = useMemo(() =>
    [...amanahEntries].sort((a, b) => {
      if (a.status === 'returned' && b.status !== 'returned') return 1;
      if (a.status !== 'returned' && b.status === 'returned') return -1;
      return b.dateReceived.localeCompare(a.dateReceived);
    }), [amanahEntries]);

  const sortedLending = useMemo(() =>
    [...lendingEntries].sort((a, b) => {
      if ((a.status === 'settled' || a.status === 'written_off') && !(b.status === 'settled' || b.status === 'written_off')) return 1;
      if (!(a.status === 'settled' || a.status === 'written_off') && (b.status === 'settled' || b.status === 'written_off')) return -1;
      return b.dateLent.localeCompare(a.dateLent);
    }), [lendingEntries]);

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="bg-white rounded-2xl border border-slate-200/80 shadow-soft p-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h2 className="text-xl font-extrabold text-slate-900 tracking-tight flex items-center gap-2">
              <ShieldCheck className="w-5 h-5 text-teal-600" />
              Trust & Lending Ledger
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Track Amanah (trust funds held for others) and money you've lent out. <strong>Completely separate</strong> from your personal funds.
            </p>
          </div>
          <div className="flex gap-2">
            <button
              onClick={() => { setEditingAmanah(undefined); setShowAmanahModal(true); }}
              className="px-3.5 py-2 text-xs font-bold rounded-xl bg-teal-600 hover:bg-teal-700 text-white flex items-center gap-1.5 shadow-sm"
            >
              <ShieldCheck className="w-4 h-4" />
              Add Amanah
            </button>
            <button
              onClick={() => { setEditingLending(undefined); setShowLendingModal(true); }}
              className="px-3.5 py-2 text-xs font-bold rounded-xl bg-orange-600 hover:bg-orange-700 text-white flex items-center gap-1.5 shadow-sm"
            >
              <HandCoins className="w-4 h-4" />
              Add Lending
            </button>
          </div>
        </div>
      </div>

      {/* Summary Cards */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        <div className="bg-teal-50 border border-teal-100 rounded-2xl p-4">
          <div className="text-[11px] font-bold uppercase text-teal-600 tracking-wider">Amanah Held</div>
          <div className="text-xl font-extrabold text-teal-900 mt-1">{formatCurrency(amanahSummary.pending, settings)}</div>
          <div className="text-[11px] text-teal-700 mt-0.5">{amanahSummary.count} active entries</div>
        </div>
        <div className="bg-slate-50 border border-slate-100 rounded-2xl p-4">
          <div className="text-[11px] font-bold uppercase text-slate-500 tracking-wider">Amanah Returned</div>
          <div className="text-xl font-extrabold text-slate-700 mt-1">{formatCurrency(amanahSummary.returned, settings)}</div>
          <div className="text-[11px] text-slate-500 mt-0.5">of {formatCurrency(amanahSummary.total, settings)} total</div>
        </div>
        <div className="bg-orange-50 border border-orange-100 rounded-2xl p-4">
          <div className="text-[11px] font-bold uppercase text-orange-600 tracking-wider">Outstanding Loans</div>
          <div className="text-xl font-extrabold text-orange-900 mt-1">{formatCurrency(lendingSummary.pending, settings)}</div>
          <div className="text-[11px] text-orange-700 mt-0.5">
            {lendingSummary.overdue > 0 ? (
              <span className="text-red-600 font-bold">⚠ {lendingSummary.overdue} overdue</span>
            ) : 'All on track'}
          </div>
        </div>
        <div className="bg-slate-50 border border-slate-100 rounded-2xl p-4">
          <div className="text-[11px] font-bold uppercase text-slate-500 tracking-wider">Total Recovered</div>
          <div className="text-xl font-extrabold text-slate-700 mt-1">{formatCurrency(lendingSummary.recovered, settings)}</div>
          <div className="text-[11px] text-slate-500 mt-0.5">of {formatCurrency(lendingSummary.total, settings)} lent</div>
        </div>
      </div>

      {/* Tab Selector */}
      <div className="flex bg-white border border-slate-200/80 rounded-2xl p-1.5 shadow-soft gap-1.5">
        <button
          onClick={() => setActiveTab('amanah')}
          className={`flex-1 py-2.5 rounded-xl text-sm font-bold flex items-center justify-center gap-2 transition-all ${
            activeTab === 'amanah'
              ? 'bg-teal-600 text-white shadow-sm'
              : 'text-slate-600 hover:bg-slate-50'
          }`}
        >
          <ShieldCheck className="w-4 h-4" />
          Amanah (Trust Funds)
          {amanahSummary.count > 0 && (
            <span className={`text-[10px] px-1.5 py-0.5 rounded-full font-extrabold ${activeTab === 'amanah' ? 'bg-white/20 text-white' : 'bg-teal-100 text-teal-800'}`}>
              {amanahSummary.count}
            </span>
          )}
        </button>
        <button
          onClick={() => setActiveTab('lending')}
          className={`flex-1 py-2.5 rounded-xl text-sm font-bold flex items-center justify-center gap-2 transition-all ${
            activeTab === 'lending'
              ? 'bg-orange-600 text-white shadow-sm'
              : 'text-slate-600 hover:bg-slate-50'
          }`}
        >
          <HandCoins className="w-4 h-4" />
          My Lendings
          {lendingSummary.overdue > 0 && (
            <span className="text-[10px] px-1.5 py-0.5 rounded-full font-extrabold bg-red-500 text-white">
              {lendingSummary.overdue} overdue
            </span>
          )}
        </button>
      </div>

      {/* ─── AMANAH TAB ───────────────────────────────────────────────────────── */}
      {activeTab === 'amanah' && (
        <div className="bg-white rounded-2xl border border-slate-200/80 shadow-soft overflow-hidden">
          {sortedAmanah.length === 0 ? (
            <div className="p-12 text-center space-y-3">
              <ShieldCheck className="w-10 h-10 mx-auto text-teal-200" />
              <p className="text-sm font-bold text-slate-500">No Amanah entries yet</p>
              <p className="text-xs text-slate-400">Add entries for funds people have entrusted with you.</p>
              <button
                onClick={() => { setEditingAmanah(undefined); setShowAmanahModal(true); }}
                className="mt-2 px-4 py-2 bg-teal-600 text-white text-xs font-bold rounded-xl hover:bg-teal-700"
              >
                + Add First Amanah Entry
              </button>
            </div>
          ) : (
            <div className="divide-y divide-slate-100">
              {sortedAmanah.map((entry) => {
                const history = getAmanahHistory(entry.id);
                const isExpanded = expandedId === entry.id;
                const pct = Math.round((entry.amountReturned / entry.amount) * 100);
                const daysOverdue = entry.dueDate ? differenceInDays(new Date(), parseISO(entry.dueDate)) : null;

                return (
                  <div key={entry.id} className="p-4 hover:bg-slate-50/50">
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex items-center gap-3 min-w-0">
                        <div className="w-10 h-10 rounded-xl bg-teal-100 flex items-center justify-center shrink-0">
                          <User className="w-5 h-5 text-teal-700" />
                        </div>
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="text-sm font-extrabold text-slate-900">{entry.personName}</span>
                            <AmanahBadge status={entry.status} />
                            {daysOverdue !== null && daysOverdue > 0 && entry.status !== 'returned' && (
                              <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-red-100 text-red-700">
                                {daysOverdue}d overdue
                              </span>
                            )}
                          </div>
                          <p className="text-xs text-slate-500 truncate mt-0.5">{entry.description}</p>
                          <div className="flex flex-wrap items-center gap-3 text-[11px] text-slate-400 mt-1">
                            <span>Received: {format(parseISO(entry.dateReceived), 'dd MMM yyyy')}</span>
                            {entry.dueDate && <span>Due: {format(parseISO(entry.dueDate), 'dd MMM yyyy')}</span>}
                          </div>
                        </div>
                      </div>

                      <div className="text-right shrink-0">
                        <div className="text-base font-extrabold text-teal-900">{formatCurrency(entry.amount, settings)}</div>
                        {entry.status !== 'returned' && (
                          <div className="text-xs text-slate-500 mt-0.5">
                            Remaining: <strong className="text-teal-700">{formatCurrency(entry.remainingAmount, settings)}</strong>
                          </div>
                        )}
                      </div>
                    </div>

                    {/* Progress bar */}
                    {entry.amount > 0 && (
                      <div className="mt-3 mx-1">
                        <div className="flex justify-between text-[10px] text-slate-400 mb-1">
                          <span>Returned {pct}%</span>
                          <span>{formatCurrency(entry.amountReturned, settings)} of {formatCurrency(entry.amount, settings)}</span>
                        </div>
                        <div className="h-1.5 bg-slate-100 rounded-full overflow-hidden">
                          <div
                            className="h-full bg-teal-500 rounded-full transition-all"
                            style={{ width: `${Math.min(pct, 100)}%` }}
                          />
                        </div>
                      </div>
                    )}

                    {/* Action row */}
                    <div className="flex items-center gap-2 mt-3 flex-wrap">
                      {entry.status !== 'returned' && (
                        <button
                          onClick={() => setReturningAmanah(entry)}
                          className="px-3 py-1.5 text-xs font-bold rounded-lg bg-teal-600 hover:bg-teal-700 text-white flex items-center gap-1"
                        >
                          <ArrowUpRight className="w-3.5 h-3.5" />
                          Record Return
                        </button>
                      )}
                      <button
                        onClick={() => { setEditingAmanah(entry); setShowAmanahModal(true); }}
                        className="px-3 py-1.5 text-xs font-bold rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 flex items-center gap-1"
                      >
                        <PenLine className="w-3.5 h-3.5" />
                        Edit
                      </button>
                      {history.length > 0 && (
                        <button
                          onClick={() => setExpandedId(isExpanded ? null : entry.id)}
                          className="px-3 py-1.5 text-xs font-bold rounded-lg bg-slate-50 hover:bg-slate-100 text-slate-600 flex items-center gap-1"
                        >
                          <FileText className="w-3.5 h-3.5" />
                          History ({history.length})
                          {isExpanded ? <ChevronUp className="w-3 h-3" /> : <ChevronDown className="w-3 h-3" />}
                        </button>
                      )}
                      <button
                        onClick={() => {
                          if (confirm(`Delete Amanah entry for ${entry.personName}? This will remove all return history too.`)) {
                            deleteAmanah(entry.id);
                          }
                        }}
                        className="p-1.5 rounded-lg text-slate-300 hover:text-red-500 hover:bg-red-50 transition-colors ml-auto"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>

                    {/* Return history */}
                    {isExpanded && history.length > 0 && (
                      <div className="mt-3 pl-3 border-l-2 border-teal-200 space-y-1.5">
                        {history.map((r) => (
                          <div key={r.id} className="flex justify-between items-center text-xs">
                            <span className="text-slate-500">{format(parseISO(r.date), 'dd MMM yyyy')} {r.notes && `· ${r.notes}`}</span>
                            <span className="font-bold text-teal-700">+{formatCurrency(r.amount, settings)}</span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* ─── LENDING TAB ──────────────────────────────────────────────────────── */}
      {activeTab === 'lending' && (
        <div className="bg-white rounded-2xl border border-slate-200/80 shadow-soft overflow-hidden">
          {sortedLending.length === 0 ? (
            <div className="p-12 text-center space-y-3">
              <HandCoins className="w-10 h-10 mx-auto text-orange-200" />
              <p className="text-sm font-bold text-slate-500">No lending entries yet</p>
              <p className="text-xs text-slate-400">Track money you've lent to others and when they return it.</p>
              <button
                onClick={() => { setEditingLending(undefined); setShowLendingModal(true); }}
                className="mt-2 px-4 py-2 bg-orange-600 text-white text-xs font-bold rounded-xl hover:bg-orange-700"
              >
                + Add First Lending Entry
              </button>
            </div>
          ) : (
            <div className="divide-y divide-slate-100">
              {sortedLending.map((entry) => {
                const history = getLendingHistory(entry.id);
                const isExpanded = expandedId === entry.id;
                const pct = Math.round((entry.amountRecovered / entry.amount) * 100);
                const daysOverdue = entry.dueDate && entry.status === 'active'
                  ? differenceInDays(new Date(), parseISO(entry.dueDate))
                  : null;
                const isActive = entry.status !== 'settled' && entry.status !== 'written_off';

                return (
                  <div key={entry.id} className="p-4 hover:bg-slate-50/50">
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex items-center gap-3 min-w-0">
                        <div className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${isActive ? 'bg-orange-100' : 'bg-slate-100'}`}>
                          <User className={`w-5 h-5 ${isActive ? 'text-orange-700' : 'text-slate-400'}`} />
                        </div>
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="text-sm font-extrabold text-slate-900">{entry.personName}</span>
                            <LendingBadge status={entry.status} />
                            {daysOverdue !== null && daysOverdue > 0 && (
                              <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-red-100 text-red-700 flex items-center gap-0.5">
                                <AlertTriangle className="w-3 h-3" />
                                {daysOverdue}d overdue
                              </span>
                            )}
                          </div>
                          <p className="text-xs text-slate-500 truncate mt-0.5">{entry.description}</p>
                          <div className="flex flex-wrap items-center gap-3 text-[11px] text-slate-400 mt-1">
                            <span>Lent: {format(parseISO(entry.dateLent), 'dd MMM yyyy')}</span>
                            {entry.dueDate && <span>Due: {format(parseISO(entry.dueDate), 'dd MMM yyyy')}</span>}
                          </div>
                        </div>
                      </div>

                      <div className="text-right shrink-0">
                        <div className={`text-base font-extrabold ${isActive ? 'text-orange-900' : 'text-slate-400'}`}>
                          {formatCurrency(entry.amount, settings)}
                        </div>
                        {isActive && (
                          <div className="text-xs text-slate-500 mt-0.5">
                            Pending: <strong className="text-orange-700">{formatCurrency(entry.remainingAmount, settings)}</strong>
                          </div>
                        )}
                      </div>
                    </div>

                    {/* Progress bar */}
                    {entry.amount > 0 && (
                      <div className="mt-3 mx-1">
                        <div className="flex justify-between text-[10px] text-slate-400 mb-1">
                          <span>Recovered {pct}%</span>
                          <span>{formatCurrency(entry.amountRecovered, settings)} of {formatCurrency(entry.amount, settings)}</span>
                        </div>
                        <div className="h-1.5 bg-slate-100 rounded-full overflow-hidden">
                          <div
                            className={`h-full rounded-full transition-all ${entry.status === 'written_off' ? 'bg-red-400' : 'bg-orange-500'}`}
                            style={{ width: `${Math.min(pct, 100)}%` }}
                          />
                        </div>
                      </div>
                    )}

                    {/* Action row */}
                    <div className="flex items-center gap-2 mt-3 flex-wrap">
                      {isActive && (
                        <button
                          onClick={() => setRepayingLending(entry)}
                          className="px-3 py-1.5 text-xs font-bold rounded-lg bg-orange-600 hover:bg-orange-700 text-white flex items-center gap-1"
                        >
                          <ArrowDownLeft className="w-3.5 h-3.5" />
                          Record Recovery
                        </button>
                      )}
                      <button
                        onClick={() => { setEditingLending(entry); setShowLendingModal(true); }}
                        className="px-3 py-1.5 text-xs font-bold rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 flex items-center gap-1"
                      >
                        <PenLine className="w-3.5 h-3.5" />
                        Edit
                      </button>
                      {history.length > 0 && (
                        <button
                          onClick={() => setExpandedId(isExpanded ? null : entry.id)}
                          className="px-3 py-1.5 text-xs font-bold rounded-lg bg-slate-50 hover:bg-slate-100 text-slate-600 flex items-center gap-1"
                        >
                          <FileText className="w-3.5 h-3.5" />
                          History ({history.length})
                          {isExpanded ? <ChevronUp className="w-3 h-3" /> : <ChevronDown className="w-3 h-3" />}
                        </button>
                      )}
                      {isActive && entry.status !== 'written_off' && (
                        <button
                          onClick={() => {
                            if (confirm(`Mark this loan to ${entry.personName} as written off? This means you no longer expect recovery.`)) {
                              writtenOffLending(entry.id);
                            }
                          }}
                          className="px-3 py-1.5 text-xs font-bold rounded-lg bg-red-50 hover:bg-red-100 text-red-700 flex items-center gap-1"
                        >
                          <RotateCcw className="w-3.5 h-3.5" />
                          Write Off
                        </button>
                      )}
                      <button
                        onClick={() => {
                          if (confirm(`Delete lending entry for ${entry.personName}? This will remove all repayment history.`)) {
                            deleteLending(entry.id);
                          }
                        }}
                        className="p-1.5 rounded-lg text-slate-300 hover:text-red-500 hover:bg-red-50 transition-colors ml-auto"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>

                    {/* Repayment history */}
                    {isExpanded && history.length > 0 && (
                      <div className="mt-3 pl-3 border-l-2 border-orange-200 space-y-1.5">
                        {history.map((r) => (
                          <div key={r.id} className="flex justify-between items-center text-xs">
                            <span className="text-slate-500">{format(parseISO(r.date), 'dd MMM yyyy')} {r.notes && `· ${r.notes}`}</span>
                            <span className="font-bold text-orange-700">+{formatCurrency(r.amount, settings)}</span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* ─── MODALS ───────────────────────────────────────────────────────────── */}
      {showAmanahModal && (
        <AmanahModal
          onClose={() => { setShowAmanahModal(false); setEditingAmanah(undefined); }}
          editing={editingAmanah}
        />
      )}
      {showLendingModal && (
        <LendingModal
          onClose={() => { setShowLendingModal(false); setEditingLending(undefined); }}
          editing={editingLending}
        />
      )}
      {returningAmanah && (
        <AmanahReturnModal entry={returningAmanah} onClose={() => setReturningAmanah(undefined)} />
      )}
      {repayingLending && (
        <LendingRepayModal entry={repayingLending} onClose={() => setRepayingLending(undefined)} />
      )}
    </div>
  );
}
