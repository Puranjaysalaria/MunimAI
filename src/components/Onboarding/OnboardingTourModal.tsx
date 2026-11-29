import React, { useEffect, useState } from 'react';
import {
  Mic,
  BookOpen,
  Package,
  TrendingUp,
  Lock,
  ArrowRight,
  ArrowLeft,
  Check,
  X,
  Sparkles,
  ShieldCheck,
} from 'lucide-react';
import { LanguageCode } from '../../i18n/types';
import type { TabKey } from '../Navigation/BottomTabBar';

interface OnboardingTourModalProps {
  isOpen: boolean;
  shopName: string;
  existingPin?: string;
  language: LanguageCode;
  onNavigateTab?: (tab: TabKey) => void;
  onSavePin: (pin: string) => void;
  onComplete: () => void;
}

export const OnboardingTourModal: React.FC<OnboardingTourModalProps> = ({
  isOpen,
  shopName,
  existingPin,
  language,
  onNavigateTab,
  onSavePin,
  onComplete,
}) => {
  const [step, setStep] = useState(0);
  const [enableLock, setEnableLock] = useState(Boolean(existingPin));
  const [pin, setPin] = useState(existingPin || '');
  const [pinError, setPinError] = useState<string | null>(null);

  const isHi = language === 'hi';
  const isPa = language === 'pa';

  const steps: Array<{
    tab: TabKey;
    icon: React.FC<{ className?: string }>;
    color: string;
    title: string;
    subtitle: string;
    body: string;
    tip: string;
  }> = [
    {
      tab: 'home',
      icon: Mic,
      color: 'bg-amber-100 text-amber-700',
      title: isHi
        ? `${shopName || 'आपकी दुकान'} में स्वागत है`
        : isPa
        ? `${shopName || 'ਤੁਹਾਡੀ ਦੁਕਾਨ'} ਵਿੱਚ ਜੀ ਆਇਆਂ ਨੂੰ`
        : `Welcome to ${shopName || 'Munim AI'}`,
      subtitle: isHi
        ? '1. होम स्क्रीन — बोलकर तुरंत हिसाब लिखें'
        : isPa
        ? '1. ਹੋਮ ਸਕ੍ਰੀਨ — ਬੋਲ ਕੇ ਤੁਰੰਤ ਹਿਸਾਬ ਲਿਖੋ'
        : '1. Home — Record Entries Just by Speaking',
      body: isHi
        ? 'माइक दबाएँ या "Munim" बोलकर कहें: "रमेश को 500 उधार", "2 पैकेट दूध 60 नकद", या "रमेश का आखिरी हिसाब क्या था?"'
        : isPa
        ? 'ਮਾਈਕ ਦਬਾਓ ਜਾਂ "Munim" ਬੋਲ ਕੇ ਕਹੋ: "ਰਮੇਸ਼ ਨੂੰ 500 ਉਧਾਰ", "2 ਪੈਕੇਟ ਦੁੱਧ 60 ਨਕਦ", ਜਾਂ "ਰਮੇਸ਼ ਦਾ ਆਖਰੀ ਹਿਸਾਬ ਕੀ ਸੀ?"'
        : 'Tap the Mic (or say "Munim") and speak naturally: "Ramesh 500 credit", "2 packets milk 60 cash", or "What was Ramesh\'s last record?"',
      tip: isHi
        ? 'गलत सुनाई दे तो कार्ड पर पेंसिल बटन से या बोलकर सुधार सकते हैं।'
        : 'If anything is misheard, edit by voice or tap the Pencil button.',
    },
    {
      tab: 'ledger',
      icon: BookOpen,
      color: 'bg-emerald-100 text-emerald-700',
      title: isHi ? '2. बही-खाता (Ledger)' : isPa ? '2. ਖਾਤਾ (Ledger)' : '2. Ledger & Customer Passbook',
      subtitle: isHi
        ? 'हर ग्राहक का उधार, पेमेंट और पासबुक'
        : isPa
        ? 'ਹਰ ਗਾਹਕ ਦਾ ਉਧਾਰ, ਪੇਮੈਂਟ ਅਤੇ ਪਾਸਬੁੱਕ'
        : 'Track every customer balance, passbook & reminders',
      body: isHi
        ? 'यहाँ हर ग्राहक का कुल उधार, पेमेंट इतिहास और WhatsApp रिमाइंडर देखें। नए ग्राहक बोलने पर अपने-आप जुड़ जाते हैं।'
        : isPa
        ? 'ਇੱਥੇ ਹਰ ਗਾਹਕ ਦਾ ਉਧਾਰ, ਪੇਮੈਂਟ ਇਤਿਹਾਸ ਅਤੇ WhatsApp ਰਿਮਾਈਂਡਰ ਵੇਖੋ।'
        : 'View each customer\'s balance, transaction history, and send UPI payment reminders. New customers are auto-created on voice entries.',
      tip: isHi
        ? 'बोलें: "रमेश का खाता दिखाओ" या "रमेश का आखिरी हिसाब क्या था?"'
        : 'Try asking: "Open Ramesh\'s ledger" or "Who owes me money?"',
    },
    {
      tab: 'stock',
      icon: Package,
      color: 'bg-teal-100 text-teal-700',
      title: isHi ? '3. स्टॉक और बिल स्कैन (Stock)' : isPa ? '3. ਸਟਾਕ ਅਤੇ ਬਿੱਲ ਸਕੈਨ' : '3. Stock & Photo Bill Scan',
      subtitle: isHi
        ? 'इन्वेंट्री अलर्ट और फोटो से बिल अपडेट'
        : isPa
        ? 'ਸਟਾਕ ਅਲਰਟ ਅਤੇ ਫੋਟੋ ਨਾਲ ਬਿੱਲ ਅਪਡੇਟ'
        : 'Inventory tracking & AI Receipt OCR',
      body: isHi
        ? 'ऊपर "बिल स्कैन" बटन से सप्लायर बिल की फोटो लें—रेट और स्टॉक अपने-आप अपडेट हो जाते हैं। आप बोलकर भी दाम बदल सकते हैं।'
        : isPa
        ? '"ਬਿੱਲ ਸਕੈਨ" ਬਟਨ ਨਾਲ ਬਿੱਲ ਦੀ ਫੋਟੋ ਖਿੱਚੋ—ਰੇਟ ਅਤੇ ਸਟਾਕ ਆਪਣੇ-ਆਪ ਅਪਡੇਟ ਹੋ ਜਾਂਦੇ ਹਨ।'
        : 'Tap "Scan Bill" above to snap supplier receipts and update prices & stock by voice, even for brand-new items.',
      tip: isHi
        ? 'पूछें: "कम स्टॉक दिखाओ" या "स्टॉक में क्या-क्या है?"'
        : 'Try asking: "List low running items" or "List items in stock".',
    },
    {
      tab: 'today',
      icon: TrendingUp,
      color: 'bg-sky-100 text-sky-700',
      title: isHi ? '4. आज का हिसाब और Undo (Today)' : isPa ? '4. ਅੱਜ ਦਾ ਹਿਸਾਬ ਅਤੇ Undo' : '4. Daily Profit & Safe Undo',
      subtitle: isHi
        ? 'मुनाफ़ा, बिक्री और डबल-चेक Undo सुरक्षा'
        : isPa
        ? 'ਮੁਨਾਫ਼ਾ, ਵਿਕਰੀ ਅਤੇ ਡਬਲ-ਚੈੱਕ Undo ਸੁਰੱਖਿਆ'
        : 'Real-Time Profit & Double-Warning Undo',
      body: isHi
        ? 'यहाँ आज की बिक्री, उधार, वसूली और अनुमानित मुनाफ़ा देखें। गलती सुधारने के लिए बोलें: "पिछली बिक्री Undo करो"।'
        : isPa
        ? 'ਇੱਥੇ ਅੱਜ ਦੀ ਵਿਕਰੀ, ਉਧਾਰ ਅਤੇ ਮੁਨਾਫ਼ਾ ਵੇਖੋ। ਗਲਤੀ ਸੁਧਾਰਨ ਲਈ ਬੋਲੋ: "ਆਖਰੀ ਸੇਲ Undo ਕਰੋ"।'
        : 'Check Today for live sales, credit, recovery, and profit. Say "Undo the last sale transaction" anytime — a double-warning confirms first.',
      tip: isHi ? 'आपका डेटा क्लाउड में सुरक्षित सिंक रहता है।' : 'Your data stays synced and private to your shop.',
    },
    {
      tab: 'home',
      icon: Lock,
      color: 'bg-purple-100 text-purple-700',
      title: isHi ? '5. ऐप लॉक (वैकल्पिक PIN)' : isPa ? '5. ਐਪ ਲੌਕ (ਵਿਕਲਪਿਕ PIN)' : '5. Optional App Passcode Lock',
      subtitle: isHi
        ? 'दुकान की सुरक्षा के लिए 4 अंकों का PIN चुनें'
        : isPa
        ? 'ਦੁਕਾਨ ਦੀ ਸੁਰੱਖਿਆ ਲਈ 4 ਅੰਕਾਂ ਦਾ PIN ਚੁਣੋ'
        : 'Protect your ledger with an optional 4-digit PIN',
      body: isHi
        ? 'अगर आप चाहते हैं कि लॉक बटन दबाने पर PIN पूछे, तो नीचे 4 अंकों का पासकोड सेट करें या इसे अभी छोड़ दें।'
        : isPa
        ? 'ਜੇ ਤੁਸੀਂ ਚਾਹੁੰਦੇ ਹੋ ਕਿ ਲੌਕ ਬਟਨ ਦਬਾਉਣ ਤੇ PIN ਪੁੱਛੇ, ਤਾਂ ਹੇਠਾਂ 4 ਅੰਕਾਂ ਦਾ PIN ਸੈੱਟ ਕਰੋ ਜਾਂ ਛੱਡ ਦਿਓ।'
        : 'Choose whether to set a 4-digit PIN lock for your shop ledger. You can always change or turn this off later in Settings.',
      tip: '',
    },
  ];

  // Travel to the corresponding screen/tab as the user steps through the tour
  useEffect(() => {
    if (isOpen && onNavigateTab && steps[step]) {
      onNavigateTab(steps[step].tab);
    }
  }, [isOpen, step]);

  if (!isOpen) return null;

  const current = steps[step];
  const Icon = current.icon;
  const isLastStep = step === steps.length - 1;

  const handleFinish = () => {
    if (enableLock) {
      const clean = pin.trim();
      if (!/^\d{4}$/.test(clean)) {
        setPinError(
          isHi ? 'कृपया 4 अंकों का PIN डालें।' : 'Please enter a 4-digit numeric PIN.'
        );
        return;
      }
      onSavePin(clean);
    } else {
      onSavePin('');
    }
    setPinError(null);
    onNavigateTab?.('home');
    onComplete();
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/35 flex items-end justify-center p-0 sm:p-4 pointer-events-auto">
      <div className="bg-surface w-full max-w-md rounded-t-3xl sm:rounded-3xl p-5 sm:p-6 shadow-2xl border border-slate-200 space-y-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center space-x-1.5">
            {steps.map((_, idx) => (
              <span
                key={idx}
                className={`h-2 rounded-full transition-all ${
                  idx === step ? 'w-6 bg-primary' : idx < step ? 'w-2 bg-emerald-400' : 'w-2 bg-slate-200'
                }`}
              />
            ))}
          </div>
          <button
            type="button"
            onClick={() => {
              onNavigateTab?.('home');
              onComplete();
            }}
            className="text-xs font-bold text-slate-500 hover:text-slate-800 flex items-center space-x-1 px-2 py-1 rounded-lg hover:bg-slate-100"
          >
            <span>{isHi ? 'छोड़ें' : isPa ? 'ਛੱਡੋ' : 'Skip'}</span>
            <X className="w-3.5 h-3.5" />
          </button>
        </div>

        <div className="space-y-2.5">
          <div className="flex items-center space-x-3">
            <div className={`w-10 h-10 rounded-xl ${current.color} flex items-center justify-center shrink-0`}>
              <Icon className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-base font-black text-app-text leading-tight">{current.title}</h3>
              <p className="text-xs font-bold text-primary mt-0.5">{current.subtitle}</p>
            </div>
          </div>
          <p className="text-sm text-slate-700 leading-relaxed">{current.body}</p>
          {current.tip && (
            <div className="flex items-start space-x-2 bg-emerald-50 border border-emerald-200 rounded-xl p-2.5 text-xs text-emerald-900 font-semibold">
              <Sparkles className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
              <span>{current.tip}</span>
            </div>
          )}

          {isLastStep && (
            <div className="bg-slate-50 border border-slate-200 rounded-2xl p-3.5 space-y-2.5">
              <label className="flex items-center justify-between cursor-pointer">
                <span className="text-sm font-bold text-slate-800 flex items-center space-x-2">
                  <ShieldCheck className="w-4 h-4 text-primary" />
                  <span>{isHi ? '4-अंक PIN लॉक चालू करें' : 'Enable 4-Digit PIN Lock'}</span>
                </span>
                <input
                  type="checkbox"
                  checked={enableLock}
                  onChange={(e) => {
                    setEnableLock(e.target.checked);
                    setPinError(null);
                  }}
                  className="w-5 h-5 accent-primary rounded"
                />
              </label>

              {enableLock && (
                <div>
                  <input
                    type="password"
                    inputMode="numeric"
                    maxLength={4}
                    value={pin}
                    onChange={(e) => {
                      setPin(e.target.value.replace(/\D/g, '').slice(0, 4));
                      setPinError(null);
                    }}
                    placeholder="Enter 4-digit PIN (e.g. 1234)"
                    className="w-full px-3.5 py-2 rounded-xl border border-slate-300 bg-white font-mono text-center text-lg tracking-widest font-bold focus:outline-none focus:ring-2 focus:ring-primary"
                  />
                  {pinError && <p className="text-xs font-bold text-rose-600 mt-1">{pinError}</p>}
                </div>
              )}
            </div>
          )}
        </div>

        <div className="flex items-center justify-between pt-1">
          <button
            type="button"
            disabled={step === 0}
            onClick={() => setStep((s) => Math.max(0, s - 1))}
            className="px-4 py-2 rounded-xl border border-slate-200 text-xs font-bold text-slate-600 hover:bg-slate-50 disabled:opacity-40 flex items-center space-x-1"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>{isHi ? 'पीछे' : 'Back'}</span>
          </button>

          {!isLastStep ? (
            <button
              type="button"
              onClick={() => setStep((s) => Math.min(steps.length - 1, s + 1))}
              className="px-5 py-2 rounded-xl bg-primary hover:bg-primary-dark text-white text-xs font-bold flex items-center space-x-1.5 shadow-sm"
            >
              <span>{isHi ? 'आगे' : 'Next'}</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          ) : (
            <button
              type="button"
              onClick={handleFinish}
              className="px-5 py-2 rounded-xl bg-primary hover:bg-primary-dark text-white text-xs font-bold flex items-center space-x-1.5 shadow-sm"
            >
              <Check className="w-4 h-4" />
              <span>{isHi ? 'शुरू करें' : 'Get Started'}</span>
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
