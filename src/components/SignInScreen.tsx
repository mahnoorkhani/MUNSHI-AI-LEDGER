import { Mic, ShieldCheck, MessageSquareShare, BookOpenCheck, Moon, Sun } from 'lucide-react';
import type { AppTheme, Language } from '../types';
import type { Translations } from '../lib/i18n';
import { SPLASH_INTRO_CONFIG } from './SplashIntro';

interface SignInScreenProps {
  t: Translations;
  lang: Language;
  theme?: AppTheme;
  onToggleTheme?: () => void;
  onReplayIntro?: () => void;
  onToggleLang: () => void;
  onSignIn: () => void;
  loading: boolean;
  error: string | null;
}

export function SignInScreen({
  t,
  lang,
  onToggleTheme,
  onReplayIntro,
  onToggleLang,
  onSignIn,
  loading,
  error,
}: SignInScreenProps) {
  const isDark = typeof document !== 'undefined' && document.documentElement.classList.contains('dark');

  return (
    <div
      className="min-h-screen bg-[#FAF8F4] flex flex-col justify-between"
      dir={lang === 'ur' ? 'rtl' : 'ltr'}
    >
      <header className="border-b border-[#E6E1D6] bg-white/90 backdrop-blur-md">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 h-14 flex items-center justify-between gap-4">
          <div className="flex items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={onReplayIntro}
              title={t.replayIntro}
              aria-label={t.replayIntro}
              data-header-logo="true"
              className="w-9 h-9 rounded-full overflow-hidden border border-[#E6E1D6] bg-white shrink-0 flex items-center justify-center hover:scale-105 active:scale-95 transition-transform cursor-pointer shadow-xs"
            >
              <img
                src={SPLASH_INTRO_CONFIG.logoSrc}
                alt={`${SPLASH_INTRO_CONFIG.brandName} logo`}
                referrerPolicy="no-referrer"
                className="w-full h-full object-contain"
              />
            </button>
            <span
              className={`font-display text-xl font-bold tracking-tight text-[#0B4A45] whitespace-nowrap shrink-0 ${
                lang === 'ur' ? 'font-urdu-nastaliq' : ''
              }`}
            >
              {t.appTitle}
            </span>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            {onToggleTheme && (
              <button
                type="button"
                onClick={onToggleTheme}
                aria-label={t.toggleTheme}
                title={t.toggleTheme}
                className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl border border-[#E6E1D6] bg-white text-sm font-medium text-[#1C1B18] hover:bg-[#F2EFE8] transition-colors shrink-0"
              >
                {isDark ? (
                  <Sun className="w-4 h-4 text-[#F4B73F]" aria-hidden="true" />
                ) : (
                  <Moon className="w-4 h-4 text-[#57534E]" aria-hidden="true" />
                )}
              </button>
            )}
            <button
              type="button"
              onClick={onToggleLang}
              className="min-h-[44px] px-3.5 py-2 rounded-xl border border-[#E6E1D6] bg-white text-sm font-medium text-[#1C1B18] hover:bg-[#F2EFE8] transition-colors whitespace-nowrap shrink-0"
              aria-label={lang === 'en' ? 'Switch to Urdu' : 'Switch to English'}
            >
              {lang === 'en' ? 'اردو' : 'English'}
            </button>
          </div>
        </div>
      </header>

      <main className="flex-1 flex items-center justify-center px-4 py-10 sm:py-16">
        <div className="max-w-4xl w-full grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
          <div className="lg:col-span-7 space-y-6">
            <div className="space-y-3">
              <p className="text-xs font-medium text-[#0B4A45] tracking-wide">
                {t.tagline}
              </p>
              <h1
                className={`font-display text-3xl sm:text-4xl font-bold text-[#1C1B18] tracking-tight leading-tight text-balance ${
                  lang === 'ur' ? 'font-urdu-nastaliq leading-loose' : ''
                }`}
              >
                {t.signInTitle}
              </h1>
              <p className="text-base text-[#57534E] leading-relaxed max-w-xl">
                {t.signInSubtitle}
              </p>
            </div>

            {error && (
              <div
                role="alert"
                className="p-4 rounded-xl border border-[#DC2626]/30 bg-[#FEF2F2] text-sm text-[#991B1B]"
              >
                {error}
              </div>
            )}

            <div className="pt-1">
              <button
                type="button"
                onClick={onSignIn}
                disabled={loading}
                className="w-full sm:w-auto min-h-[52px] px-6 py-3 rounded-2xl bg-[#0B4A45] text-white font-semibold text-base flex items-center justify-center gap-3 hover:bg-[#083A36] active:scale-[0.99] transition-all disabled:opacity-60"
              >
                <svg className="w-5 h-5 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
                  <path
                    fill="currentColor"
                    d="M21.35 11.1h-9.17v2.73h6.51c-.33 3.81-3.5 5.44-6.5 5.44C8.36 19.27 5 16.25 5 12c0-4.1 3.2-7.27 7.2-7.27 3.09 0 4.9 1.97 4.9 1.97L19 4.72S16.56 2 12.1 2C6.42 2 2.03 6.8 2.03 12c0 5.05 4.13 10 10.22 10 5.35 0 9.25-3.67 9.25-9.09 0-1.15-.15-1.81-.15-1.81Z"
                  />
                </svg>
                <span>{loading ? t.signingIn : t.signInButton}</span>
              </button>
            </div>
          </div>

          <div className="lg:col-span-5 bg-white border border-[#E6E1D6] rounded-3xl p-6 space-y-5">
            <div className="flex items-start gap-3.5">
              <div className="w-10 h-10 rounded-xl bg-[#F0FDFA] text-[#0F766E] flex items-center justify-center shrink-0">
                <Mic className="w-5 h-5" aria-hidden="true" />
              </div>
              <div>
                <h2 className="font-display text-sm font-semibold text-[#1C1B18]">
                  {lang === 'ur' ? 'اردو اور انگریزی وائس نوٹس' : 'Urdu & Roman Urdu Voice Notes'}
                </h2>
                <p className="text-xs text-[#57534E] mt-1 leading-relaxed">
                  {lang === 'ur'
                    ? 'بول کر ادھار یا واپسی درج کریں، رقم اور گاہک خودکار طور پر الگ ہو جاتے ہیں۔'
                    : 'Speak naturally at your counter; Munshi extracts customer, items, and PKR amount.'}
                </p>
              </div>
            </div>

            <div className="border-t border-[#E6E1D6]/70 pt-4 flex items-start gap-3.5">
              <div className="w-10 h-10 rounded-xl bg-[#F0FDFA] text-[#0F766E] flex items-center justify-center shrink-0">
                <ShieldCheck className="w-5 h-5" aria-hidden="true" />
              </div>
              <div>
                <h2 className="font-display text-sm font-semibold text-[#1C1B18]">
                  {lang === 'ur' ? 'محفوظ و مستقل کھاتہ' : 'Owner-Only Append-Only Khata'}
                </h2>
                <p className="text-xs text-[#57534E] mt-1 leading-relaxed">
                  {lang === 'ur'
                    ? 'کوئی اندراج آپ کی تصدیق کے بغیر محفوظ نہیں ہوتا اور غلطی صرف الٹ اندراج سے درست ہوتی ہے۔'
                    : 'Zero silent edits. Every entry requires confirmation and mistakes use reversal entries.'}
                </p>
              </div>
            </div>

            <div className="border-t border-[#E6E1D6]/70 pt-4 flex items-start gap-3.5">
              <div className="w-10 h-10 rounded-xl bg-[#F0FDFA] text-[#0F766E] flex items-center justify-center shrink-0">
                <MessageSquareShare className="w-5 h-5" aria-hidden="true" />
              </div>
              <div>
                <h2 className="font-display text-sm font-semibold text-[#1C1B18]">
                  {lang === 'ur' ? 'شائستہ واٹس ایپ یاددہانی' : 'Polite WhatsApp Collections'}
                </h2>
                <p className="text-xs text-[#57534E] mt-1 leading-relaxed">
                  {lang === 'ur'
                    ? 'زائد المیعاد کھاتوں کے لیے شائستہ پیغام تیار کریں اور منظور کر کے واٹس ایپ پر بھیجیں۔'
                    : 'Draft respectful Urdu or English payment reminders and open WhatsApp with one tap.'}
                </p>
              </div>
            </div>

            <div className="border-t border-[#E6E1D6]/70 pt-4 flex items-center gap-2 text-xs text-[#57534E]">
              <BookOpenCheck className="w-4 h-4 text-[#0F766E] shrink-0" aria-hidden="true" />
              <span>
                {lang === 'ur'
                  ? 'دکان کے کاؤنٹر پر دن کی روشنی میں صاف نظر آنے والا ڈیزائن'
                  : 'High-contrast khata ledger built for busy shop counters'}
              </span>
            </div>
          </div>
        </div>
      </main>

      <footer className="py-4 text-center text-xs text-[#57534E] border-t border-[#E6E1D6]/70">
        {t.footerPromise}
      </footer>
    </div>
  );
}
