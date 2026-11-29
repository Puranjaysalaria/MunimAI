import React, { useState } from 'react';
import {
  Mic,
  BookOpen,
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

interface OnboardingTourModalProps {
  isOpen: boolean;
  shopName: string;
  existingPin?: string;
  language: LanguageCode;
  onSavePin: (pin: string) => void;
  onComplete: () => void;
}

export const OnboardingTourModal: React.FC<OnboardingTourModalProps> = ({
  isOpen,
  shopName,
  existingPin,
  language,
  onSavePin,
  onComplete,
}) => {
  const [step, setStep] = useState(0);
  const [enableLock, setEnableLock] = useState(Boolean(existingPin));
  const [pin, setPin] = useState(existingPin || '');
  const [pinError, setPinError] = useState<string | null>(null);

  if (!isOpen) return null;

  const isHi = language === 'hi';
  const isPa = language === 'pa';

  const steps = [
    {
      icon: Mic,
      color: 'bg-amber-100 text-amber-700',
      title: isHi
        ? `${shopName || 'आपकी दुकान'} में स्वागत है`
        : isPa
        ? `${shopName || 'ਤੁਹਾਡੀ ਦੁਕਾਨ'} ਵਿੱਚ ਜੀ ਆਇਆਂ ਨੂੰ`
        : `Welcome to ${shopName || 'Munim AI'}`,
      subtitle: isHi
        ? '1. बोलकर तुरंत हिसाब लिखें'
        : isPa
        ? '1. ਬੋਲ ਕੇ ਤੁਰੰਤ ਹਿਸਾਬ ਲਿਖੋ'
        : '1. Record Entries Just by Speaking',
      body: isHi
        ? 'माइक दबाएँ या "Munim" बोलकर सीधे कहें: "रमेश को 500 उधार", "2 पैकेट दूध 60 नकद", या "रमेश का आखिरी हिसाब क्या था?"'
        : isPa
        ? 'ਮਾਈਕ ਦਬਾਓ ਜਾਂ "Munim" ਬੋਲ ਕੇ ਕਹੋ: "ਰਮੇਸ਼ ਨੂੰ 500 ਉਧਾਰ", "2 ਪੈਕੇਟ ਦੁੱਧ 60 ਨਕਦ", ਜਾਂ "ਰਮੇਸ਼ ਦਾ ਆਖਰੀ ਹਿਸਾਬ ਕੀ ਸੀ?"'
        : 'Tap the Mic (or say "Munim") and speak naturally: "Ramesh 500 credit", "2 packets milk 60 cash", or "What was Ramesh\'s last record?"',
      tip: isHi
        ? 'गलत सुनाई दे तो कार्ड पर पेंसिल बटन से या बोलकर सुधार सकते हैं।'
        : 'If anything is misheard, edit by voice or tap the Pencil button.',
    },
    {
      icon: BookOpen,
      color: 'bg-emerald-100 text-emerald-700',
      title: isHi ? 'बही-खाता और बिल स्कैन' : isPa ? 'ਖਾਤਾ ਅਤੇ ਬਿੱਲ ਸਕੈਨ' : '2. Smart Ledger, Stock & Bill Scan',
      subtitle: isHi
        ? 'ग्राहक पासबुक, स्टॉक और फोटो से बिल अपडेट'
        : isPa
        ? 'ਗਾਹਕ ਪਾਸਬੁੱਕ, ਸਟਾਕ ਅਤੇ ਫੋਟੋ ਨਾਲ ਬਿੱਲ ਅਪਡੇਟ'
        : 'Customer Passbook, Inventory & Photo OCR',
      body: isHi
        ? 'Ledger में हर ग्राहक का उधार और पेमेंट देखें। Stock में Bill Scan से रसीद की फोटो खींचकर रेट और स्टॉक तुरंत अपडेट करें।'
        : isPa
        ? 'Ledger ਵਿੱਚ ਹਰ ਗਾਹਕ ਦਾ ਹਿਸਾਬ ਵੇਖੋ। Stock ਵਿੱਚ Bill Scan ਨਾਲ ਰਸੀਦ ਦੀ ਫੋਟੋ ਖਿੱਚ ਕੇ ਰੇਟ ਅਤੇ ਸਟਾਕ ਅਪਡੇਟ ਕਰੋ।'
        : 'Track every customer in Ledger. In Stock, use Scan Bill to snap supplier receipts and update prices & stock by voice.',
      tip: isHi
        ? 'पूछें: "कम स्टॉक दिखाओ" या "स्टॉक में क्या-क्या है?"'
        : 'Try asking: "List low running items" or "List items in stock".',
    },
    {
      icon: TrendingUp,
      color: 'bg-sky-100 text-sky-700',
      title: isHi ? 'आज का हिसाब और सुरक्षित Undo' : isPa ? 'ਅੱਜ ਦਾ ਹਿਸਾਬ ਅਤੇ Undo ਸੁਰੱਖਿਆ' : '3. Daily Profit & Safe Undo',
      subtitle: isHi
        ? 'मुनाफ़ा, बिक्री और डबल-चेक Undo सुरक्षा'
        : isPa
        ? 'ਮੁਨਾਫ਼ਾ, ਵਿਕਰੀ ਅਤੇ ਡਬਲ-ਚੈੱਕ Undo ਸੁਰੱਖਿਆ'
        : 'Real-Time Profit & Double-Warning Undo',
      body: isHi
        ? 'Today टैब में आज की बिक्री, उधार, वसूली और अनुमानित मुनाफ़ा देखें। गलती से हुई एंट्री हटाने के लिए बोलें: "पिछली बिक्री Undo करो"।'
        : isPa
        ? 'Today ਟੈਬ ਵਿੱਚ ਅੱਜ ਦੀ ਵਿਕਰੀ, ਉਧਾਰ ਅਤੇ ਮੁਨਾਫ਼ਾ ਵੇਖੋ। ਗਲਤੀ ਸੁਧਾਰਨ ਲਈ ਬੋਲੋ: "ਆਖਰੀ ਸੇਲ Undo ਕਰੋ"।'
        : 'Check Today for live sales, credit, recovery, and profit. Say "Undo the last sale transaction" anytime — a double-warning confirms before removing.',
      tip: isHi ? 'आपका डेटा क्लाउड में सुरक्षित सिंक रहता है।' : 'Your data stays synced and private to your shop.',
    },
    {
      icon: Lock,
      color: 'bg-purple-100 text-purple-700',
      title: isHi ? '4. ऐप लॉक (वैकल्पिक PIN)' : isPa ? '4. ਐਪ ਲੌਕ (ਵਿਕਲਪਿਕ PIN)' : '4. Optional App Passcode Lock',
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
    onComplete();
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/65 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4">
      <div className="bg-surface w-full max-w-md rounded-t-3xl sm:rounded-3xl p-6 shadow-2xl border border-slate-200 space-y-5">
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
            onClick={onComplete}
            className="text-xs font-bold text-slate-500 hover:text-slate-800 flex items-center space-x-1 px-2 py-1 rounded-lg hover:bg-slate-100"
          >
            <span>{isHi ? 'छोड़ें' : isPa ? 'ਛੱਡੋ' : 'Skip'}</span>
            <X className="w-3.5 h-3.5" />
          </button>
        </div>

        <div className="space-y-3">
          <div className={`w-12 h-12 rounded-2xl ${current.color} flex items-center justify-center`}>
            <Icon className="w-6 h-6" />
          </div>
          <div>
            <h3 className="text-lg font-black text-app-text">{current.title}</h3>
            <p className="text-xs font-bold text-primary mt-0.5">{current.subtitle}</p>
          </div>
          <p className="text-sm text-slate-700 leading-relaxed">{current.body}</p>
          {current.tip && (
            <div className="flex items-start space-x-2 bg-emerald-50 border border-emerald-200 rounded-xl p-3 text-xs text-emerald-900 font-semibold">
              <Sparkles className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
              <span>{current.tip}</span>
            </div>
          )}

          {isLastStep && (
            <div className="bg-slate-50 border border-slate-200 rounded-2xl p-4 space-y-3">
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
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 bg-white font-mono text-center text-lg tracking-widest font-bold focus:outline-none focus:ring-2 focus:ring-primary"
                  />
                  {pinError && <p className="text-xs font-bold text-rose-600 mt-1">{pinError}</p>}
                </div>
              )}
            </div>
          )}
        </div>

        <div className="flex items-center justify-between pt-2">
          <button
            type="button"
            disabled={step === 0}
            onClick={() => setStep((s) => Math.max(0, s - 1))}
            className="px-4 py-2.5 rounded-xl border border-slate-200 text-xs font-bold text-slate-600 hover:bg-slate-50 disabled:opacity-40 flex items-center space-x-1"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>{isHi ? 'पीछे' : 'Back'}</span>
          </button>

          {!isLastStep ? (
            <button
              type="button"
              onClick={() => setStep((s) => Math.min(steps.length - 1, s + 1))}
              className="px-5 py-2.5 rounded-xl bg-primary hover:bg-primary-dark text-white text-xs font-bold flex items-center space-x-1.5 shadow-sm"
            >
              <span>{isHi ? 'आगे' : 'Next'}</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          ) : (
            <button
              type="button"
              onClick={handleFinish}
              className="px-5 py-2.5 rounded-xl bg-primary hover:bg-primary-dark text-white text-xs font-bold flex items-center space-x-1.5 shadow-sm"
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
