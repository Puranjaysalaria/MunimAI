import React, { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { useShop } from '../context/ShopContext';
import { useI18n, availableLanguages } from '../i18n';
import { Customer, Transaction, DEFAULT_REMINDER_SETTINGS, CustomerLanguage } from '../types/schema';
import { formatINR, formatRelativeTime } from '../lib/utils';
import { exportLedgerToCSV, printCustomerStatement } from '../lib/exportService';
import { calculateCustomerTrustScore } from '../lib/trustScore';
import { firePaymentConfetti } from '../lib/celebration';
import { getLocalizedCustomerName } from '../lib/nameTranslation';
import { generateReminderMessage, resolveMessageLanguage } from '../lib/reminderService';
import { buildWhatsAppLink } from '../lib/slipService';
import { speechSynthesizer } from '../tts/speechSynthesizer';
import {
  Search,
  UserCheck,
  BellRing,
  Volume2,
  PhoneCall,
  PlusCircle,
  MinusCircle,
  MapPin,
  Mic,
  Calendar,
  X,
  Play,
  Pause,
  Trash2,
  FileSpreadsheet,
  Printer,
  Share2,
  Languages,
  UserPlus,
  Edit2,
  History,
} from 'lucide-react';
import { triggerHaptic, playAudioCue } from '../lib/sound';
import { CustomerAvatar } from '../components/CustomerAvatar';
import { EditTransactionModal } from '../components/Ledger/EditTransactionModal';
import { TransactionCorrectionPatch } from '../lib/correctionService';

interface LedgerProps {
  onSelectCustomer?: (customer: Customer) => void;
  selectedCustomerId?: string | null;
  selectedCustomerTrigger?: number;
  onOpenRecovery: () => void;
  onPlayProof: (clipPath: string) => void;
  onQuickAction: (customer: Customer, action: 'credit' | 'payment') => void;
  onRecordProofForTransaction?: (transaction: Transaction, customer: Customer) => void;
  onEditTransaction?: (tx: Transaction, patch: TransactionCorrectionPatch) => void;
}

export const Ledger: React.FC<LedgerProps> = ({
  onSelectCustomer,
  selectedCustomerId,
  selectedCustomerTrigger,
  onOpenRecovery,
  onPlayProof,
  onQuickAction,
  onRecordProofForTransaction,
  onEditTransaction,
}) => {
  const { customers, transactions, auditLogs, shop, attachProofClip, updateCustomer, addCustomer } = useShop();
  const { t, language } = useI18n();

  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState<'all' | 'owed' | 'settled'>('all');
  const [selectedCustomer, setSelectedCustomer] = useState<Customer | null>(() => {
    if (selectedCustomerId) {
      return (
        customers.find(
          (c) =>
            c.id === selectedCustomerId ||
            c.name.toLowerCase() === selectedCustomerId.toLowerCase()
        ) || null
      );
    }
    return null;
  });
  const [playingTxId, setPlayingTxId] = useState<string | null>(null);

  // Add Customer Modal form state
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [newCustName, setNewCustName] = useState('');
  const [newCustPhone, setNewCustPhone] = useState('');
  const [newCustAddress, setNewCustAddress] = useState('');
  const [newCustLimit, setNewCustLimit] = useState('5000');
  const [newCustLang, setNewCustLang] = useState<CustomerLanguage | ''>('');

  // Edit Transaction, History View & Edit Customer Modals (Tap Parity)
  const [editingTx, setEditingTx] = useState<Transaction | null>(null);
  const [historyTxId, setHistoryTxId] = useState<string | null>(null);
  const [editingCustomer, setEditingCustomer] = useState<Customer | null>(null);
  const [editCustName, setEditCustName] = useState('');
  const [editCustPhone, setEditCustPhone] = useState('');
  const [editCustLang, setEditCustLang] = useState<CustomerLanguage | ''>('');

  React.useEffect(() => {
    if (selectedCustomerId) {
      const found = customers.find(
        (c) =>
          c.id === selectedCustomerId ||
          c.name.toLowerCase() === selectedCustomerId.toLowerCase()
      );
      if (found) {
        setSelectedCustomer(found);
      }
    }
  }, [selectedCustomerId, selectedCustomerTrigger, customers]);

  const filteredCustomers = customers.filter((c) => {
    const matchesSearch =
      c.name.toLowerCase().includes(search.toLowerCase()) ||
      c.address_note?.toLowerCase().includes(search.toLowerCase()) ||
      c.phone?.includes(search);

    if (!matchesSearch) return false;
    if (filter === 'owed') return c.balance_owed > 0;
    if (filter === 'settled') return c.balance_owed === 0;
    return true;
  });

  const totalOwed = customers.reduce((sum, c) => sum + Number(c.balance_owed), 0);
  const over1000Count = customers.filter((c) => c.balance_owed >= 1000).length;

  // Active customer for laptop split-pane view (defaults to selected or first customer with highest udhaar)
  const activeCustomer =
    selectedCustomer ||
    (filteredCustomers.length > 0
      ? [...filteredCustomers].sort((a, b) => b.balance_owed - a.balance_owed)[0]
      : null);

  const handlePlayProof = (tx: Transaction) => {
    triggerHaptic('start');
    playAudioCue('start');
    if (playingTxId === tx.id) {
      setPlayingTxId(null);
    } else {
      setPlayingTxId(tx.id);
      onPlayProof(tx.proof_clip_path || '');
      setTimeout(() => setPlayingTxId(null), 5000);
    }
  };

  const handleDeleteProof = (txId: string) => {
    if (confirm(t.ledger.deleteProofConfirm)) {
      triggerHaptic('stop');
      playAudioCue('cancel');
      attachProofClip(txId, '');
      setPlayingTxId(null);
    }
  };

  const handlePaymentAction = (cust: Customer) => {
    triggerHaptic('success');
    playAudioCue('success');
    firePaymentConfetti();
    onQuickAction(cust, 'payment');
  };

  const handleCreditAction = (cust: Customer) => {
    triggerHaptic('start');
    playAudioCue('start');
    onQuickAction(cust, 'credit');
  };

  // Reusable Passbook View for both Mobile Drawer and Laptop Split-Pane
  const renderPassbookContent = (cust: Customer, isDrawer = false) => {
    const custTxs = transactions.filter((tx) => tx.customer_id === cust.id);
    const trust = calculateCustomerTrustScore(cust, transactions);

    return (
      <div className="space-y-4">
        {/* Traditional Bahi-Khata Auspicious Header Banner */}
        <div className="text-center py-1.5 bg-amber-50 rounded-2xl border border-amber-200/80 text-[11px] font-black text-amber-900 tracking-wider shadow-xs">
          {t.ledger.passbookTitle}
        </div>

        {/* Customer Header Info */}
        <div className="pb-3 border-b border-gray-100">
          <div className="flex items-center justify-between">
            <div className="flex items-center space-x-3">
              <CustomerAvatar
                name={getLocalizedCustomerName(cust.name, language)}
                size="lg"
                trustScore={cust.trust_score}
                showBadge
              />
              <div>
                <div className="flex items-center space-x-2">
                  <h2 className="text-xl sm:text-2xl font-black text-slate-900 leading-tight">
                    {getLocalizedCustomerName(cust.name, language)}
                  </h2>
                  <button
                    type="button"
                    onClick={() => {
                      setEditingCustomer(cust);
                      setEditCustName(cust.name);
                      setEditCustPhone(cust.phone || '');
                      setEditCustLang(cust.preferred_language || '');
                    }}
                    className="p-1.5 rounded-lg bg-gray-100 hover:bg-gray-200 text-slate-600"
                    title={t.editing.editCustomerTitle}
                  >
                    <Edit2 className="w-3.5 h-3.5" />
                  </button>
                </div>
                <p className="text-xs text-slate-500 flex items-center mt-0.5 font-medium">
                  <MapPin className="w-3.5 h-3.5 mr-1 text-slate-400" />
                  {cust.address_note || getLocalizedCustomerName(cust.name, language)}
                </p>
              </div>
            </div>

            {isDrawer && (
              <button
                onClick={() => setSelectedCustomer(null)}
                className="p-2 rounded-full hover:bg-gray-100 text-slate-400"
              >
                <X className="w-5 h-5" />
              </button>
            )}
          </div>

          {/* Customer Preferred Language selector row - clean grid anchor */}
          <div className="mt-3 pt-2.5 border-t border-gray-100 flex items-center justify-between">
            <div className="flex items-center space-x-1.5">
              <Languages className="w-3.5 h-3.5 text-slate-400 flex-shrink-0" />
              <span className="text-xs font-semibold text-slate-600">
                {t.ledger.preferredLanguageLabel || 'Preferred Language'}:
              </span>
            </div>
            <select
              value={cust.preferred_language || ''}
              onChange={(e) => {
                const val = (e.target.value as CustomerLanguage) || undefined;
                if (updateCustomer) {
                  updateCustomer(cust.id, { preferred_language: val });
                }
              }}
              aria-label={t.ledger.preferredLanguageLabel || 'Preferred Language'}
              className="text-xs font-bold bg-white text-slate-800 border border-slate-200 rounded-xl px-2.5 py-1 focus:outline-none focus:ring-2 focus:ring-primary shadow-2xs cursor-pointer"
            >
              <option value="">
                {t.ledger.sameAsShopLanguage || 'Same as shop language'} ({language.toUpperCase()})
              </option>
              {availableLanguages.map((l) => (
                <option key={l.code} value={l.code}>
                  {l.nativeLabel} ({l.label})
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Balance and Limits Grid */}
        <div className="grid grid-cols-2 gap-3 my-3">
          <div className="p-4 bg-gradient-to-br from-rose-50 to-white rounded-3xl border border-rose-200 shadow-xs">
            <span className="text-[11px] font-black text-rose-700 block">
              {t.ledger.totalOwed}
            </span>
            <span className="text-2xl sm:text-3xl font-black text-owed block mt-1 tracking-tight">
              {formatINR(cust.balance_owed)}
            </span>
          </div>
          <div className="p-4 bg-gradient-to-br from-gray-50 to-white rounded-3xl border border-gray-200 shadow-xs">
            <span className="text-[11px] font-black text-slate-500 block">
              {t.ledger.creditLimit}
            </span>
            <span className="text-xl sm:text-2xl font-black text-slate-800 block mt-1">
              {formatINR(cust.credit_limit)}
            </span>
            <div className="mt-1">
              <span
                className={`text-[10px] font-black px-2 py-0.5 rounded-md border ${trust.badgeColor}`}
              >
                {t.ledger.trustLabel}: {trust.score}%
              </span>
            </div>
          </div>
        </div>

        {/* Action Buttons: WhatsApp Reminder & Print */}
        <div className="grid grid-cols-2 gap-2.5">
          {cust.balance_owed > 0 && (
            <motion.button
              whileHover={{ scale: 1.02 }}
              whileTap={{ scale: 0.95 }}
              onClick={() => {
                triggerHaptic('start');
                playAudioCue('success');

                const customerLocalized = getLocalizedCustomerName(cust.name, language);

                // Voice confirmation matching the reminder experience
                const voiceTemplate = t.reminders.openingWhatsAppVoice || 'Opening WhatsApp reminder for {name}.';
                const confirmVoice = voiceTemplate.replace('{name}', customerLocalized);
                speechSynthesizer.speak(confirmVoice, language);

                const reminderSettings = {
                  ...DEFAULT_REMINDER_SETTINGS,
                  ...(shop.settings?.reminder_settings || {}),
                };

                const targetTone = cust.reminder_tone_override || reminderSettings.message_tone;
                const resolvedLang = resolveMessageLanguage(cust.preferred_language, language);
                const messageText = generateReminderMessage({
                  customerName: cust.name,
                  amount: cust.balance_owed,
                  shopName: shop.name || 'Store',
                  upiId: reminderSettings.include_upi_link ? shop.upi_id : null,
                  language: resolvedLang,
                  tone: targetTone,
                });

                const url = buildWhatsAppLink(cust.phone || '', messageText);
                const announceMsg =
                  language === 'pa'
                    ? `${cust.name} ਲਈ ਵਟਸਐਪ ਰੀਮਾਈਂਡਰ ਖੋਲ੍ਹ ਰਹੇ ਹਾਂ`
                    : language === 'en'
                    ? `Opening WhatsApp reminder for ${cust.name}.`
                    : `${cust.name} के लिए व्हाट्सएप रिमाइंडर खोला जा रहा है`;
                speechSynthesizer.speak(announceMsg, language);

                setTimeout(() => {
                  window.open(url, '_blank');
                }, 350);

                if (updateCustomer) {
                  updateCustomer(cust.id, { last_reminded_at: new Date().toISOString() });
                }
              }}
              className="touch-target-64 py-2.5 px-3 bg-emerald-600 hover:bg-emerald-700 text-white font-black text-xs rounded-2xl flex items-center justify-center space-x-1.5 shadow-xs"
            >
              <Share2 className="w-4 h-4 text-emerald-100" />
              <span>{t.ledger.sendWhatsAppReminder}</span>
            </motion.button>
          )}

          <motion.button
            whileHover={{ scale: 1.02 }}
            whileTap={{ scale: 0.95 }}
            onClick={() => printCustomerStatement(cust, transactions, shop, language)}
            className={`touch-target-64 py-2.5 px-3 bg-gray-100 hover:bg-gray-200 text-slate-800 font-black text-xs rounded-2xl flex items-center justify-center space-x-1.5 border border-gray-200 shadow-xs ${
              cust.balance_owed > 0 ? '' : 'col-span-2'
            }`}
          >
            <Printer className="w-4 h-4 text-slate-700" />
            <span>{t.ledger.printStatement}</span>
          </motion.button>
        </div>

        {/* Customer's Individual Transactions History */}
        <div className="mt-3">
          <h3 className="text-xs font-black text-slate-600 uppercase tracking-wider mb-2">
            {t.today.allTransactionsToday} ({custTxs.length})
          </h3>

          <div className="divide-y divide-gray-100 border border-gray-100 rounded-3xl overflow-hidden bg-gray-50/50 max-h-[340px] overflow-y-auto">
            {custTxs.length === 0 ? (
              <div className="py-6 text-center text-xs text-slate-400 font-medium">
                {t.home.noActivity}
              </div>
            ) : (
              custTxs.map((tx) => {
                const isCredit = tx.type === 'credit';
                const isEdited = Boolean(tx.superseded_by || tx.is_correction);
                const rootId = tx.parent_transaction_id || tx.id;
                return (
                  <div key={tx.id} className={`p-3.5 flex items-center justify-between hover:bg-white transition-colors ${tx.is_reversal ? 'opacity-60 bg-rose-50/30' : ''}`}>
                    <div className="min-w-0 pr-2">
                      <div className="flex items-center flex-wrap gap-1.5">
                        <p className="text-xs font-black text-slate-900 truncate">
                          {tx.voice_transcript ||
                            (isCredit ? t.ledger.giveCreditBtn : t.ledger.receivePaymentBtn)}
                        </p>
                        {isEdited && (
                          <span className="text-[10px] font-black px-2 py-0.5 rounded-full bg-amber-100 text-amber-900 border border-amber-200">
                            {t.editing.editedBadge}
                          </span>
                        )}
                        {tx.is_reversal && (
                          <span className="text-[10px] font-black px-2 py-0.5 rounded-full bg-rose-100 text-rose-800">
                            {t.editing.reversalEntry}
                          </span>
                        )}
                      </div>
                      <p className="text-[10px] text-slate-400 flex items-center mt-0.5 font-medium">
                        <Calendar className="w-3 h-3 mr-1" />
                        {formatRelativeTime(
                          tx.created_at,
                          language === 'pa'
                            ? 'pa'
                            : language === 'en'
                            ? 'en'
                            : 'hi'
                        )}
                        {tx.note && <span className="ml-2 text-slate-500">• {tx.note}</span>}
                      </p>
                    </div>

                    <div className="text-right flex items-center space-x-1.5 flex-shrink-0">
                      <span
                        className={`text-sm font-black ${
                          tx.superseded_by ? 'line-through text-slate-400' : isCredit ? 'text-owed' : 'text-received'
                        }`}
                      >
                        {isCredit ? '+' : '-'}
                        {formatINR(tx.amount)}
                      </span>

                      {!tx.is_reversal && !tx.superseded_by && onEditTransaction && (
                        <button
                          type="button"
                          onClick={() => setEditingTx(tx)}
                          className="p-1.5 rounded-lg bg-gray-100 hover:bg-amber-100 text-slate-600 hover:text-amber-800"
                          title={t.editing.editEntryBtn}
                        >
                          <Edit2 className="w-3.5 h-3.5" />
                        </button>
                      )}

                      {(isEdited || tx.parent_transaction_id) && (
                        <button
                          type="button"
                          onClick={() => setHistoryTxId(rootId)}
                          className="p-1.5 rounded-lg bg-amber-50 hover:bg-amber-100 text-amber-700"
                          title={t.editing.historyTitle}
                        >
                          <History className="w-3.5 h-3.5" />
                        </button>
                      )}

                      {tx.proof_clip_path && (
                        <div className="flex items-center space-x-1">
                          {tx.proof_original_amount && (
                            <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-amber-50 text-amber-800 border border-amber-200">
                              ₹{tx.proof_original_amount}
                            </span>
                          )}
                          <button
                            onClick={() => handlePlayProof(tx)}
                            className={`p-1.5 rounded-lg ${
                              playingTxId === tx.id
                                ? 'bg-blue-600 text-white shadow-xs'
                                : 'bg-blue-100 text-blue-700'
                            }`}
                            title="Play Proof Audio"
                          >
                            {playingTxId === tx.id ? (
                              <Pause className="w-3.5 h-3.5" />
                            ) : (
                              <Play className="w-3.5 h-3.5 ml-0.5" />
                            )}
                          </button>

                          <button
                            onClick={() => handleDeleteProof(tx.id)}
                            className="p-1.5 rounded-lg text-slate-400 hover:text-owed"
                            title="Delete Audio Proof"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      )}
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>

        {/* Bottom Quick Action Buttons */}
        <div className="pt-3 border-t border-gray-100 grid grid-cols-2 gap-3">
          <button
            onClick={() => handleCreditAction(cust)}
            className="btn-action-credit touch-target-64 rounded-2xl text-sm"
          >
            <PlusCircle className="w-4 h-4 stroke-[2.5]" />
            <span>{t.ledger.giveCredit}</span>
          </button>
          <button
            onClick={() => handlePaymentAction(cust)}
            className="btn-action-payment touch-target-64 rounded-2xl text-sm"
          >
            <MinusCircle className="w-4 h-4 stroke-[2.5]" />
            <span>{t.ledger.recordPayment}</span>
          </button>
        </div>
      </div>
    );
  };

  return (
    <div className="pb-32 md:pb-12 px-4 sm:px-6 lg:px-8 max-w-md sm:max-w-xl md:max-w-3xl lg:max-w-6xl xl:max-w-7xl mx-auto space-y-6 pt-3 select-none">
      {/* Top Ledger Stats Card */}
      <motion.div
        initial={{ opacity: 0, y: -6 }}
        animate={{ opacity: 1, y: 0 }}
        className="rounded-3xl p-5 sm:p-6 bg-gradient-to-br from-rose-50 via-white to-rose-50/50 border border-rose-200/80 shadow-card flex flex-col sm:flex-row sm:items-center justify-between gap-4 card-hover-elevate"
      >
        <div className="space-y-0.5">
          <h2 className="text-xs font-black text-rose-700 uppercase tracking-wider block">
            {t.ledger.totalOwed}
          </h2>
          <div className="amount-hero text-owed tracking-tight">
            {formatINR(totalOwed)}
          </div>
          <p className="text-xs text-rose-600 font-semibold mt-0.5">
            {customers.filter((c) => c.balance_owed > 0).length} {t.ledger.customerBalanceOwed}
          </p>
        </div>

        <div className="flex items-center space-x-2.5 sm:self-center">
          {/* CSV Export */}
          <motion.button
            whileHover={{ scale: 1.04 }}
            whileTap={{ scale: 0.96 }}
            onClick={() => {
              triggerHaptic('start');
              playAudioCue('start');
              exportLedgerToCSV(transactions, customers, shop.name);
            }}
            className="px-3.5 py-2 bg-white hover:bg-slate-50 text-slate-800 border border-slate-200 rounded-xl font-bold text-xs flex items-center space-x-1.5 shadow-2xs"
            title="Export CSV"
          >
            <FileSpreadsheet className="w-4 h-4 text-emerald-700" />
            <span>CSV</span>
          </motion.button>

          {/* Recovery Reminder Alert - Subordinate visual weight */}
          {over1000Count > 0 && (
            <motion.button
              whileHover={{ scale: 1.04 }}
              whileTap={{ scale: 0.96 }}
              onClick={() => {
                triggerHaptic('start');
                playAudioCue('start');
                onOpenRecovery();
              }}
              className="px-3.5 py-2 bg-amber-50 hover:bg-amber-100 text-amber-900 border border-amber-200 font-bold rounded-xl shadow-2xs text-xs flex items-center space-x-1.5"
              title="Open Reminders"
            >
              <BellRing className="w-4 h-4 text-amber-700 flex-shrink-0" />
              <span>{t.reminders.title} ({over1000Count})</span>
            </motion.button>
          )}
        </div>
      </motion.div>

      {/* Main Responsive Layout: Master-Detail Split on Desktop (lg:), Linear on Mobile */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        {/* Left Column: Search, Filters & Customer List */}
        <div className="lg:col-span-5 space-y-4">
          {/* Search and Filter Pills */}
          <div className="space-y-2.5">
            <div className="relative">
              <Search className="w-5 h-5 absolute left-3.5 top-3.5 text-slate-400" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder={t.ledger.searchPlaceholder}
                className="w-full pl-11 pr-4 py-3 rounded-2xl border border-gray-200 bg-white text-sm font-bold text-slate-900 focus:outline-none focus:ring-2 focus:ring-primary shadow-xs"
              />
              {search && (
                <button
                  onClick={() => setSearch('')}
                  className="absolute right-3.5 top-3.5 text-slate-400 hover:text-slate-600"
                >
                  <X className="w-5 h-5" />
                </button>
              )}
            </div>

            {/* Filter Pills & Add Customer Button */}
            <div className="flex items-center justify-between gap-2 w-full">
              <div className="flex items-center space-x-1.5 sm:space-x-2 overflow-x-auto no-scrollbar flex-1 py-0.5">
                {(['all', 'owed', 'settled'] as const).map((mode) => (
                  <motion.button
                    key={mode}
                    whileTap={{ scale: 0.94 }}
                    onClick={() => {
                      triggerHaptic('light');
                      setFilter(mode);
                    }}
                    className={`px-3 sm:px-4 py-2 rounded-xl text-xs font-black transition-all flex-shrink-0 ${
                      filter === mode
                        ? 'bg-primary text-white shadow-xs'
                        : 'bg-white text-slate-600 border border-gray-200 hover:bg-gray-50'
                    }`}
                  >
                    {mode === 'all'
                      ? t.ledger.filterAll
                      : mode === 'owed'
                      ? t.ledger.filterOwed
                      : t.ledger.filterSettled}
                  </motion.button>
                ))}
              </div>
              <motion.button
                whileTap={{ scale: 0.92 }}
                onClick={() => {
                  triggerHaptic('start');
                  setIsAddModalOpen(true);
                }}
                className="h-9 w-9 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white shadow-xs flex items-center justify-center transition-all flex-shrink-0 ml-auto relative before:absolute before:-inset-2 before:content-['']"
                title="Add Customer"
                aria-label="Add Customer"
              >
                <UserPlus className="w-3.5 h-3.5 stroke-[2.3]" />
              </motion.button>
            </div>
          </div>

          {/* Customer Khata Cards List */}
          <div className="space-y-3">
            {filteredCustomers.length === 0 ? (
              <div className="bg-white rounded-3xl p-8 text-center text-slate-400 border border-gray-200 shadow-xs">
                <UserCheck className="w-12 h-12 mx-auto text-slate-300 mb-2" />
                <p className="font-bold text-sm text-slate-700">{t.ledger.noCustomersFound}</p>
                <p className="text-xs text-slate-400 mt-1">{t.ledger.startKhataWithVoice}</p>
              </div>
            ) : (
              filteredCustomers.map((cust) => {
                const hasBalance = cust.balance_owed > 0;
                const isSelectedInDesktop = activeCustomer?.id === cust.id;
                const recentProofTx = transactions.find(
                  (tx) => tx.customer_id === cust.id && tx.proof_clip_path
                );
                const recentUdhaarTx = transactions.find(
                  (tx) => tx.customer_id === cust.id && tx.type === 'credit'
                );

                return (
                  <motion.div
                    key={cust.id}
                    whileHover={{ y: -2 }}
                    className={`bg-white rounded-2xl p-4 shadow-card border space-y-3 transition-all card-hover-elevate cursor-pointer ${
                      isSelectedInDesktop
                        ? 'border-primary ring-2 ring-primary/20 bg-emerald-50/20'
                        : 'border-gray-100 hover:border-gray-200'
                    }`}
                    onClick={() => {
                      triggerHaptic('light');
                      setSelectedCustomer(cust);
                      onSelectCustomer?.(cust);
                      const openMsg =
                        language === 'pa'
                          ? `${cust.name} ਦਾ ਖਾਤਾ ਖੋਲ੍ਹਿਆ ਗਿਆ`
                          : language === 'en'
                          ? `Opening ${cust.name}'s ledger record.`
                          : `${cust.name} का खाता खोला गया`;
                      speechSynthesizer.speak(openMsg, language);
                    }}
                  >
                    <div className="flex items-start justify-between">
                      <div className="flex items-start space-x-3">
                        <CustomerAvatar
                          name={getLocalizedCustomerName(cust.name, language)}
                          size="md"
                          trustScore={calculateCustomerTrustScore(cust, transactions).score}
                          showBadge
                        />

                        <div>
                          <h3 className="font-black text-lg text-slate-900 leading-tight flex items-center space-x-1.5">
                            <span>{getLocalizedCustomerName(cust.name, language)}</span>
                          </h3>

                          <div className="flex items-center space-x-2 mt-1">
                            <span className="text-[10px] font-black px-2 py-0.5 rounded-lg bg-emerald-100 text-emerald-800">
                              {t.ledger.trustLabel}: {calculateCustomerTrustScore(cust, transactions).score}%
                            </span>

                            {cust.address_note && (
                              <span className="text-xs text-slate-500 flex items-center font-medium">
                                <MapPin className="w-3 h-3 mr-0.5 text-slate-400 flex-shrink-0" />
                                <span>{cust.address_note}</span>
                              </span>
                            )}
                          </div>
                        </div>
                      </div>

                      {/* Balance Display (>=32px per design tokens) */}
                      <div className="text-right flex-shrink-0">
                        <div
                          className={`amount-card font-black ${
                            hasBalance ? 'text-owed' : 'text-received'
                          }`}
                        >
                          {formatINR(cust.balance_owed)}
                        </div>
                        <span
                          className={`text-[10px] font-black uppercase tracking-wider block mt-0.5 ${
                            hasBalance ? 'text-rose-500' : 'text-emerald-600'
                          }`}
                        >
                          {hasBalance ? t.ledger.customerBalanceOwed : t.ledger.accountSettled}
                        </span>
                      </div>
                    </div>

                    {/* Bottom Action Bar */}
                    <div className="flex items-center justify-between pt-2.5 border-t border-gray-100 text-xs" onClick={(e) => e.stopPropagation()}>
                      <div className="flex items-center space-x-2">
                        {cust.phone && (
                          <motion.a
                            whileHover={{ scale: 1.08 }}
                            whileTap={{ scale: 0.92 }}
                            href={`tel:${cust.phone}`}
                            className="p-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 shadow-2xs"
                            title="Call Customer"
                          >
                            <PhoneCall className="w-3.5 h-3.5" />
                          </motion.a>
                        )}

                        {recentProofTx?.proof_clip_path ? (
                          <motion.button
                            whileTap={{ scale: 0.94 }}
                            onClick={() => handlePlayProof(recentProofTx)}
                            className={`btn-action-proof ${
                              playingTxId === recentProofTx.id
                                ? 'bg-slate-800 text-white border-slate-800 shadow-xs'
                                : ''
                            }`}
                            title="Play Voice Proof"
                          >
                            {playingTxId === recentProofTx.id ? (
                              <div className="flex items-center space-x-0.5 h-3.5">
                                <span className="w-1 bg-white rounded-full soundbar-anim" style={{ animationDelay: '0ms' }} />
                                <span className="w-1 bg-white rounded-full soundbar-anim" style={{ animationDelay: '200ms' }} />
                                <span className="w-1 bg-white rounded-full soundbar-anim" style={{ animationDelay: '400ms' }} />
                              </div>
                            ) : (
                              <Volume2 className="w-3.5 h-3.5 text-slate-600" />
                            )}
                            <span>
                              {playingTxId === recentProofTx.id
                                ? t.ledger.playing
                                : t.ledger.listenProof}
                            </span>
                          </motion.button>
                        ) : (
                          hasBalance &&
                          recentUdhaarTx &&
                          onRecordProofForTransaction && (
                            <motion.button
                              whileTap={{ scale: 0.94 }}
                              onClick={() => {
                                triggerHaptic('start');
                                playAudioCue('start');
                                onRecordProofForTransaction(recentUdhaarTx, cust);
                              }}
                              className="btn-action-proof"
                              title="Record Customer Proof"
                            >
                              <Mic className="w-3 h-3 text-slate-600" />
                              <span>{t.ledger.recordProof}</span>
                            </motion.button>
                          )
                        )}
                      </div>

                      <div className="flex items-center space-x-2">
                        <motion.button
                          whileHover={{ scale: 1.04 }}
                          whileTap={{ scale: 0.94 }}
                          onClick={() => handleCreditAction(cust)}
                          className="btn-action-credit"
                        >
                          <PlusCircle className="w-3.5 h-3.5 stroke-[2.5]" />
                          <span>{t.ledger.giveCreditBtn}</span>
                        </motion.button>

                        <motion.button
                          whileHover={{ scale: 1.04 }}
                          whileTap={{ scale: 0.94 }}
                          onClick={() => handlePaymentAction(cust)}
                          className="btn-action-payment"
                        >
                          <MinusCircle className="w-3.5 h-3.5 stroke-[2.5]" />
                          <span>{t.ledger.receivePaymentBtn}</span>
                        </motion.button>
                      </div>
                    </div>
                  </motion.div>
                );
              })
            )}
          </div>
        </div>

        {/* Right Column on Laptop: Active Customer's Passbook Details (Master-Detail View) */}
        <div className="hidden lg:block lg:col-span-7 lg:sticky lg:top-20">
          <div className="bg-white rounded-3xl p-6 shadow-card border border-gray-100">
            {activeCustomer ? (
              renderPassbookContent(activeCustomer, false)
            ) : (
              <div className="py-20 text-center text-slate-400">
                <UserCheck className="w-16 h-16 mx-auto text-slate-300 mb-3" />
                <p className="font-bold text-base text-slate-700">{t.ledger.selectCustomerPrompt}</p>
                <p className="text-xs text-slate-400 mt-1">
                  {t.ledger.selectCustomerHint}
                </p>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Mobile Drawer (Only visible on screens < lg when customer is clicked) */}
      <AnimatePresence>
        {selectedCustomer && (
          <div className="lg:hidden fixed inset-0 z-50 flex items-end justify-center p-0 select-none">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setSelectedCustomer(null)}
              className="fixed inset-0 bg-slate-950/65 backdrop-blur-xs"
            />

            <motion.div
              drag="y"
              dragConstraints={{ top: 0 }}
              dragElastic={0.2}
              onDragEnd={(_, info) => {
                if (info.offset.y > 100) {
                  setSelectedCustomer(null);
                }
              }}
              initial={{ y: '100%', opacity: 0 }}
              animate={{ y: 0, opacity: 1 }}
              exit={{ y: '100%', opacity: 0 }}
              transition={{ type: 'spring', damping: 26, stiffness: 300 }}
              className="relative z-10 bg-white w-full max-w-md rounded-t-[36px] p-6 shadow-sheet max-h-[85vh] overflow-y-auto border-t-4 border-primary"
            >
              <div className="w-12 h-1.5 bg-gray-300 rounded-full mx-auto mb-3 cursor-grab" />
              {renderPassbookContent(selectedCustomer, true)}
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Add Customer Modal with Preferred Language Option */}
      {isAddModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-surface w-full max-w-md rounded-3xl p-6 shadow-2xl animate-slide-up border border-gray-100">
            <div className="flex items-center justify-between pb-3 border-b border-gray-100">
              <div className="flex items-center space-x-2">
                <div className="p-2 rounded-xl bg-emerald-100 text-emerald-800">
                  <UserPlus className="w-5 h-5" />
                </div>
                <h3 className="text-lg font-black text-slate-900">
                  + Add Customer
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setIsAddModalOpen(false)}
                className="p-2 text-gray-400 hover:text-gray-700 rounded-full"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form
              onSubmit={async (e) => {
                e.preventDefault();
                if (!newCustName.trim()) return;
                triggerHaptic('success');
                playAudioCue('success');

                const created = await addCustomer({
                  name: newCustName.trim(),
                  phone: newCustPhone.trim() || undefined,
                  address_note: newCustAddress.trim() || undefined,
                  credit_limit: Number(newCustLimit) || 5000,
                  balance_owed: 0,
                  trust_score: 80,
                  preferred_language: (newCustLang as CustomerLanguage) || undefined,
                });

                setNewCustName('');
                setNewCustPhone('');
                setNewCustAddress('');
                setNewCustLimit('5000');
                setNewCustLang('');
                setIsAddModalOpen(false);
                setSelectedCustomer(created);
              }}
              className="mt-4 space-y-3.5"
            >
              <div>
                <label className="text-xs font-bold text-slate-600 block mb-1">
                  Customer Name *
                </label>
                <input
                  type="text"
                  required
                  value={newCustName}
                  onChange={(e) => setNewCustName(e.target.value)}
                  placeholder="e.g. Ramesh Kumar"
                  className="w-full px-3 py-2.5 rounded-xl border border-gray-200 text-sm font-bold text-slate-900 focus:outline-none focus:ring-2 focus:ring-primary"
                />
              </div>

              <div>
                <label className="text-xs font-bold text-slate-600 block mb-1">
                  Phone Number
                </label>
                <input
                  type="tel"
                  value={newCustPhone}
                  onChange={(e) => setNewCustPhone(e.target.value)}
                  placeholder="e.g. 9811100001"
                  className="w-full px-3 py-2.5 rounded-xl border border-gray-200 text-sm font-bold text-slate-900 focus:outline-none focus:ring-2 focus:ring-primary"
                />
              </div>

              <div>
                <label className="text-xs font-bold text-slate-600 block mb-1">
                  Address / Landmark
                </label>
                <input
                  type="text"
                  value={newCustAddress}
                  onChange={(e) => setNewCustAddress(e.target.value)}
                  placeholder="e.g. Near Temple"
                  className="w-full px-3 py-2.5 rounded-xl border border-gray-200 text-sm font-bold text-slate-900 focus:outline-none focus:ring-2 focus:ring-primary"
                />
              </div>

              <div>
                <label className="text-xs font-bold text-slate-600 block mb-1">
                  Credit Limit (₹)
                </label>
                <input
                  type="number"
                  value={newCustLimit}
                  onChange={(e) => setNewCustLimit(e.target.value)}
                  className="w-full px-3 py-2.5 rounded-xl border border-gray-200 text-sm font-bold text-slate-900 focus:outline-none focus:ring-2 focus:ring-primary"
                />
              </div>

              <div>
                <label className="text-xs font-bold text-slate-600 block mb-1">
                  {t.ledger.preferredLanguageLabel || 'Preferred Language'}
                </label>
                <select
                  value={newCustLang}
                  onChange={(e) => setNewCustLang(e.target.value as CustomerLanguage | '')}
                  className="w-full px-3 py-2.5 rounded-xl border border-gray-200 text-sm font-bold text-slate-900 focus:outline-none focus:ring-2 focus:ring-primary cursor-pointer"
                >
                  <option value="">
                    {t.ledger.sameAsShopLanguage || 'Same as shop language'} ({language.toUpperCase()})
                  </option>
                  {availableLanguages.map((l) => (
                    <option key={l.code} value={l.code}>
                      {l.nativeLabel} ({l.label})
                    </option>
                  ))}
                </select>
              </div>

              <div className="pt-2 flex items-center justify-end space-x-2">
                <button
                  type="button"
                  onClick={() => setIsAddModalOpen(false)}
                  className="px-4 py-2.5 rounded-xl text-xs font-bold text-slate-600 hover:bg-gray-100"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-5 py-2.5 rounded-xl text-xs font-black bg-emerald-600 hover:bg-emerald-700 text-white shadow-xs"
                >
                  Save Customer
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Edit Transaction Modal (Tap Parity -> Diff Confirmation) */}
      <EditTransactionModal
        transaction={editingTx}
        customers={customers}
        onClose={() => setEditingTx(null)}
        onReviewEdit={(tx, patch) => {
          setEditingTx(null);
          if (onEditTransaction) {
            onEditTransaction(tx, patch);
          }
        }}
      />

      {/* Correction History Modal */}
      {historyTxId && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4">
          <div className="bg-white w-full max-w-md rounded-t-3xl sm:rounded-3xl p-5 sm:p-6 shadow-2xl max-h-[85vh] overflow-y-auto space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-gray-100">
              <h3 className="text-lg font-black text-slate-900 flex items-center space-x-2">
                <History className="w-5 h-5 text-amber-600" />
                <span>{t.editing.historyTitle}</span>
              </h3>
              <button
                onClick={() => setHistoryTxId(null)}
                className="p-2 rounded-full hover:bg-gray-100 text-slate-400"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="space-y-2.5">
              {auditLogs.filter((l) => l.entity_id === historyTxId).length === 0 ? (
                <p className="text-xs text-slate-500 text-center py-4">{t.editing.noHistory}</p>
              ) : (
                auditLogs
                  .filter((l) => l.entity_id === historyTxId)
                  .map((log) => (
                    <div key={log.id} className="p-3 rounded-2xl bg-gray-50 border border-gray-200 text-xs space-y-1">
                      <div className="flex justify-between font-black text-slate-800">
                        <span>{log.actor_name} ({log.action.toUpperCase()})</span>
                        <span className="px-2 py-0.5 rounded bg-slate-200 text-slate-700 text-[10px]">
                          {log.source === 'voice' ? t.editing.sourceVoice : t.editing.sourceTap}
                        </span>
                      </div>
                      <div className="text-slate-600">
                        {t.editing.beforeLabel}: ₹{log.before_value?.amount ?? '-'} ➔ {t.editing.afterLabel}: ₹{log.after_value?.amount ?? '-'}
                      </div>
                      <div className="text-[10px] text-slate-400">
                        {new Date(log.created_at).toLocaleString()}
                      </div>
                    </div>
                  ))
              )}
            </div>
          </div>
        </div>
      )}

      {/* Edit Customer Details Modal (Tap Parity) */}
      {editingCustomer && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4">
          <div className="bg-white w-full max-w-md rounded-t-3xl sm:rounded-3xl p-5 sm:p-6 shadow-2xl space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-gray-100">
              <h3 className="text-lg font-black text-slate-900">{t.editing.editCustomerTitle}</h3>
              <button
                onClick={() => setEditingCustomer(null)}
                className="p-2 rounded-full hover:bg-gray-100 text-slate-400"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (!editCustName.trim()) return;
                updateCustomer(editingCustomer.id, {
                  name: editCustName.trim(),
                  phone: editCustPhone.trim() || undefined,
                  preferred_language: editCustLang || undefined,
                });
                setEditingCustomer(null);
              }}
              className="space-y-3"
            >
              <div>
                <label className="text-xs font-bold text-slate-600 block mb-1">{t.slips.customer}</label>
                <input
                  type="text"
                  value={editCustName}
                  onChange={(e) => setEditCustName(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-gray-200 text-sm font-bold"
                  required
                />
              </div>
              <div>
                <label className="text-xs font-bold text-slate-600 block mb-1">{t.editing.customerPhoneLabel}</label>
                <input
                  type="tel"
                  value={editCustPhone}
                  onChange={(e) => setEditCustPhone(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-gray-200 text-sm font-bold"
                />
              </div>
              <div>
                <label className="text-xs font-bold text-slate-600 block mb-1">{t.ledger.preferredLanguageLabel}</label>
                <select
                  value={editCustLang}
                  onChange={(e) => setEditCustLang(e.target.value as CustomerLanguage | '')}
                  className="w-full px-3 py-2 rounded-xl border border-gray-200 text-sm font-bold bg-white"
                >
                  <option value="">{t.ledger.sameAsShopLanguage} ({language.toUpperCase()})</option>
                  {availableLanguages.map((l) => (
                    <option key={l.code} value={l.code}>
                      {l.nativeLabel} ({l.label})
                    </option>
                  ))}
                </select>
              </div>
              <button
                type="submit"
                className="w-full touch-target-64 bg-primary text-white font-black rounded-2xl shadow-md"
              >
                {t.settings.saveSettings}
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
