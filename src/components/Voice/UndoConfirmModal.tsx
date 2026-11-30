import React, { useEffect, useRef, useState } from 'react';
import { AlertTriangle, X, RotateCcw, Mic } from 'lucide-react';
import { Customer, Transaction } from '../../types/schema';
import { LanguageCode } from '../../i18n/types';
import { formatINR } from '../../lib/utils';
import { speechSynthesizer } from '../../tts/speechSynthesizer';
import { createSTTProvider, STTProvider } from '../../stt';
import { triggerHaptic, playAudioCue } from '../../lib/sound';

interface UndoConfirmModalProps {
  transaction: Transaction | null;
  customers: Customer[];
  language: LanguageCode;
  onConfirm: () => void;
  onCancel: () => void;
}

export const UndoConfirmModal: React.FC<UndoConfirmModalProps> = ({
  transaction,
  customers,
  language,
  onConfirm,
  onCancel,
}) => {
  const sttRef = useRef<STTProvider | null>(null);
  const startListeningRef = useRef<() => void>(() => {});
  const onConfirmRef = useRef(onConfirm);
  const onCancelRef = useRef(onCancel);
  onConfirmRef.current = onConfirm;
  onCancelRef.current = onCancel;
  const [isListeningReply, setIsListeningReply] = useState(false);

  useEffect(() => {
    if (!transaction) {
      setIsListeningReply(false);
      if (sttRef.current) {
        try { sttRef.current.abortListening(); } catch {}
        sttRef.current = null;
      }
      return;
    }

    let cancelled = false;
    let handled = false;
    let retryCount = 0;

    const handleTranscript = (raw: string, isFinal: boolean) => {
      if (cancelled || handled) return;
      const lower = raw.trim().toLowerCase();
      if (
        /\b(yes|yeah|yep|ya|haan|haanji|ha|confirm|undo|ok|okay|theek|sure|remove|delete|kar\s*do|karo)\b/i.test(lower) ||
        /(हाँ|हां|ठीक|ਹਾਂ|ਕਰ\s*ਦਿਓ)/.test(raw)
      ) {
        handled = true;
        setIsListeningReply(false);
        try { sttRef.current?.abortListening(); } catch {}
        triggerHaptic('success');
        playAudioCue('cancel');
        onConfirmRef.current();
      } else if (
        isFinal &&
        (/\b(no|nahi|nah|cancel|keep|stop|ruko)\b/i.test(lower) || /(नहीं|रद्द|ਨਹੀਂ|ਰੱਦ)/.test(raw))
      ) {
        handled = true;
        setIsListeningReply(false);
        try { sttRef.current?.abortListening(); } catch {}
        onCancelRef.current();
      }
    };

    const beginListening = () => {
      if (cancelled || handled) return;
      if (sttRef.current) {
        try { sttRef.current.abortListening(); } catch {}
      }
      const provider = createSTTProvider(undefined, { language, cloudSpeechEnabled: true });
      if (!provider.isSupported) return;
      sttRef.current = provider;
      setIsListeningReply(true);
      provider.startListening(
        { language, continuous: false, interimResults: true, maxDurationMs: 10000 },
        {
          onResult: (res) => handleTranscript(res.transcript, res.isFinal),
          onError: (err) => {
            if (cancelled || handled) return;
            setIsListeningReply(false);
            if ((err.code === 'no-speech' || err.code === 'aborted') && retryCount < 3) {
              retryCount += 1;
              setTimeout(beginListening, 300);
            }
          },
          onStateChange: (st) => {
            if (cancelled || handled) return;
            if (st === 'idle') {
              setIsListeningReply(false);
              if (retryCount < 3) {
                retryCount += 1;
                setTimeout(beginListening, 300);
              }
            }
          },
        }
      );
    };
    startListeningRef.current = beginListening;

    const typeLabel =
      transaction.type === 'sale'
        ? language === 'en' ? 'sale' : 'नकद बिक्री'
        : transaction.type === 'credit'
        ? language === 'en' ? 'credit' : 'उधार'
        : transaction.type === 'payment'
        ? language === 'en' ? 'payment' : 'जमा'
        : language === 'en' ? 'expense' : 'खर्च';

    const warningMsg =
      language === 'en'
        ? `Undo ₹${transaction.amount} ${typeLabel}? Say Yes or No.`
        : language === 'pa'
        ? `₹${transaction.amount} ਦਾ ${typeLabel} ਵਾਪਸ ਲੈਣਾ ਹੈ? ਹਾਂ ਜਾਂ ਨਹੀਂ ਕਹੋ।`
        : `₹${transaction.amount} का ${typeLabel} वापस लेना है? हाँ या नहीं बोलें।`;

    // Cap TTS wait at 3.2s so Chrome speechSynthesis.onend quirks never block mic activation
    Promise.race([
      speechSynthesizer.speak(warningMsg, language),
      new Promise<void>((resolve) => setTimeout(resolve, 3200)),
    ]).then(() => {
      if (!cancelled && !handled) {
        setTimeout(beginListening, 200);
      }
    });

    return () => {
      cancelled = true;
      setIsListeningReply(false);
      if (sttRef.current) {
        try { sttRef.current.abortListening(); } catch {}
        sttRef.current = null;
      }
    };
  }, [transaction?.id, language]);

  if (!transaction) return null;

  const customerName = transaction.customer_id
    ? customers.find((c) => c.id === transaction.customer_id)?.name
    : undefined;

  const typeBadge =
    transaction.type === 'sale'
      ? 'Cash Sale'
      : transaction.type === 'credit'
      ? 'Credit (Udhaar)'
      : transaction.type === 'payment'
      ? 'Payment Received'
      : 'Expense';

  return (
    <div className="fixed inset-0 z-50 bg-black/65 backdrop-blur-xs flex items-center justify-center p-4">
      <div className="bg-surface w-full max-w-sm rounded-3xl p-6 shadow-2xl border-2 border-rose-200 space-y-4">
        <div className="flex items-start justify-between">
          <div className="flex items-center space-x-3">
            <div className="w-11 h-11 rounded-2xl bg-rose-100 text-rose-600 flex items-center justify-center shrink-0">
              <AlertTriangle className="w-6 h-6" />
            </div>
            <div>
              <h3 className="text-base font-black text-app-text">
                {language === 'en'
                  ? 'Confirm Undo Transaction?'
                  : language === 'pa'
                  ? 'ਸੌਦਾ ਵਾਪਸ ਲੈਣਾ ਹੈ?'
                  : 'लेन-देन वापस लेना है?'}
              </h3>
              <p className="text-xs text-rose-700 font-semibold">
                {language === 'en'
                  ? 'This will reverse the entry and update balances.'
                  : 'यह एंट्री हटाकर बैलेंस और स्टॉक वापस कर देगा।'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => {
              speechSynthesizer.stop();
              onCancel();
            }}
            className="p-1.5 rounded-full text-slate-400 hover:bg-slate-100"
            aria-label="Cancel"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="bg-rose-50/70 border border-rose-200 rounded-2xl p-4 space-y-1">
          <div className="flex items-center justify-between text-xs font-bold text-slate-600">
            <span>{typeBadge}</span>
            <span>{new Date(transaction.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</span>
          </div>
          <div className="text-2xl font-black text-rose-700">{formatINR(transaction.amount)}</div>
          {customerName && (
            <div className="text-xs font-bold text-slate-700">Customer: {customerName}</div>
          )}
        </div>

        <button
          type="button"
          onClick={() => {
            speechSynthesizer.stop();
            startListeningRef.current();
          }}
          className={`w-full flex items-center justify-center space-x-2 text-xs font-bold rounded-xl py-2.5 px-3 border transition-all ${
            isListeningReply
              ? 'text-blue-700 bg-blue-50 border-blue-200'
              : 'text-slate-600 bg-slate-50 hover:bg-slate-100 border-slate-200'
          }`}
        >
          <Mic className={`w-4 h-4 ${isListeningReply ? 'animate-pulse text-blue-600' : 'text-slate-500'}`} />
          <span>
            {isListeningReply
              ? language === 'en'
                ? 'Listening… Say "Yes" to undo or "No" to keep'
                : language === 'pa'
                ? 'ਸੁਣ ਰਿਹਾ ਹਾਂ… "ਹਾਂ" ਜਾਂ "ਨਹੀਂ" ਕਹੋ'
                : 'सुन रहा हूँ… "हाँ" या "नहीं" बोलें'
              : language === 'en'
              ? 'Tap here & say "Yes" to undo'
              : language === 'pa'
              ? 'ਬੋਲਣ ਲਈ ਟੈਪ ਕਰੋ: "ਹਾਂ" ਜਾਂ "ਨਹੀਂ"'
              : 'बोलने के लिए टैप करें: "हाँ" या "नहीं"'}
          </span>
        </button>

        <div className="grid grid-cols-2 gap-3 pt-1">
          <button
            type="button"
            onClick={() => {
              triggerHaptic('stop');
              speechSynthesizer.stop();
              onCancel();
            }}
            className="h-12 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 font-bold text-sm text-slate-700"
          >
            {language === 'en' ? 'Keep Entry' : 'नहीं, रहने दें'}
          </button>
          <button
            type="button"
            onClick={() => {
              triggerHaptic('warning');
              playAudioCue('cancel');
              speechSynthesizer.stop();
              onConfirm();
            }}
            className="h-12 rounded-xl bg-rose-600 hover:bg-rose-700 font-bold text-sm text-white flex items-center justify-center space-x-1.5 shadow-sm"
          >
            <RotateCcw className="w-4 h-4" />
            <span>{language === 'en' ? 'Yes, Undo' : 'हाँ, वापस लें'}</span>
          </button>
        </div>
      </div>
    </div>
  );
};
