import { Play, Mic, ShieldCheck, MessageSquareShare } from 'lucide-react';
import type { Language } from '../types';
import type { Translations } from '../lib/i18n';
import { SPLASH_INTRO_CONFIG } from './SplashIntro';

interface AboutScreenProps {
  t: Translations;
  lang: Language;
  onReplayIntro: () => void;
}

export function AboutScreen({ t, lang, onReplayIntro }: AboutScreenProps) {
  return (
    <div className="space-y-6 max-w-4xl">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1
            className={`font-display text-2xl font-bold text-[#1C1B18] text-balance ${
              lang === 'ur' ? 'font-urdu-nastaliq' : ''
            }`}
          >
            {t.aboutTitle}
          </h1>
          <p className="text-sm text-[#57534E] mt-1">{t.aboutSubtitle}</p>
        </div>

        <button
          type="button"
          onClick={onReplayIntro}
          className="min-h-[44px] px-4 py-2 rounded-xl border border-[#0B4A45]/25 bg-white text-sm font-semibold text-[#0B4A45] hover:bg-[#F0FDFA] inline-flex items-center gap-2 underline underline-offset-4 self-start sm:self-auto whitespace-nowrap shrink-0 transition-colors"
        >
          <Play className="w-4 h-4 shrink-0" aria-hidden="true" />
          <span>{t.replayIntro}</span>
        </button>
      </div>

      {/* Identity Card with Exact Attached Logo */}
      <section className="bg-white border border-[#E6E1D6] rounded-3xl p-6 sm:p-8 flex flex-col sm:flex-row items-center gap-6">
        <div className="w-24 h-24 sm:w-28 sm:h-28 rounded-full overflow-hidden border border-[#E6E1D6] bg-white shrink-0 flex items-center justify-center">
          <img
            src={SPLASH_INTRO_CONFIG.logoSrc}
            alt={`${SPLASH_INTRO_CONFIG.brandName} logo`}
            referrerPolicy="no-referrer"
            className="w-full h-full object-contain"
          />
        </div>

        <div className="space-y-2 text-center sm:text-start">
          <div className="flex flex-wrap items-center justify-center sm:justify-start gap-2.5">
            <h2 className="font-splash-brand text-2xl text-[#0B4A45] dark:text-[#6FD8C0]">
              {SPLASH_INTRO_CONFIG.brandName}
            </h2>
            <span className="text-xs text-[#57534E]" aria-hidden="true">
              ·
            </span>
            <span className="text-sm font-medium text-[#57534E]">
              {SPLASH_INTRO_CONFIG.taglineEn}
            </span>
          </div>

          <p
            dir="rtl"
            lang="ur"
            className="font-urdu-nastaliq text-lg text-[#0B4A45] dark:text-[#6FD8C0]"
          >
            {SPLASH_INTRO_CONFIG.taglineUr}
          </p>

          <p className="text-sm text-[#44403C] leading-relaxed max-w-2xl">
            {lang === 'ur'
              ? 'آواز دکانداروں کے لیے ایک تیز اور قابلِ اعتماد کھاتہ اسسٹنٹ ہے۔ آپ اردو، رومن اردو یا انگریزی میں اندراج بولیں اور تصدیق کے بعد محفوظ کریں۔'
              : 'Awaaz turns spoken Urdu, Roman Urdu, and English counter notes into structured credit and payment entries—always waiting for your confirmation before saving.'}
          </p>
        </div>
      </section>

      {/* Core Pillars */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <article className="bg-white border border-[#E6E1D6] rounded-2xl p-5 space-y-2">
          <div className="w-9 h-9 rounded-xl bg-[#0B4A45]/10 text-[#0B4A45] flex items-center justify-center">
            <Mic className="w-4 h-4" aria-hidden="true" />
          </div>
          <h3 className="font-display text-sm font-semibold text-[#1C1B18]">
            {lang === 'ur' ? 'آواز سے فوری اندراج' : 'Voice to Action'}
          </h3>
          <p className="text-xs text-[#57534E] leading-relaxed">
            {lang === 'ur'
              ? 'براؤزر کی آواز شناسی اور مفت فوری پارسر کے ذریعے رقم، اشیاء اور گاہک خودکار الگ ہوتے ہیں۔'
              : 'Live browser speech recognition and deterministic local parsing extract customer, items, and PKR amount.'}
          </p>
        </article>

        <article className="bg-white border border-[#E6E1D6] rounded-2xl p-5 space-y-2">
          <div className="w-9 h-9 rounded-xl bg-[#0B4A45]/10 text-[#0B4A45] flex items-center justify-center">
            <ShieldCheck className="w-4 h-4" aria-hidden="true" />
          </div>
          <h3 className="font-display text-sm font-semibold text-[#1C1B18]">
            {lang === 'ur' ? 'آپ کی تصدیق لازمی' : 'Confirmation First'}
          </h3>
          <p className="text-xs text-[#57534E] leading-relaxed">
            {lang === 'ur'
              ? 'کوئی بھی اندراج آپ کی منظوری کے بغیر محفوظ نہیں ہوتا اور ہر ریکارڈ آڈٹ لاگ میں رہتا ہے۔'
              : 'Every entry goes through a confirmation card before hitting your append-only ledger and audit trail.'}
          </p>
        </article>

        <article className="bg-white border border-[#E6E1D6] rounded-2xl p-5 space-y-2">
          <div className="w-9 h-9 rounded-xl bg-[#F4B73F]/20 text-[#0B4A45] flex items-center justify-center">
            <MessageSquareShare className="w-4 h-4" aria-hidden="true" />
          </div>
          <h3 className="font-display text-sm font-semibold text-[#1C1B18]">
            {lang === 'ur' ? 'شائستہ وصولی یاددہانی' : 'Polite Collections'}
          </h3>
          <p className="text-xs text-[#57534E] leading-relaxed">
            {lang === 'ur'
              ? 'زائد المیعاد کھاتوں کے لیے اردو، رومن اردو یا انگریزی میں شائستہ پیغام تیار کریں۔'
              : 'Identify overdue accounts and review polite WhatsApp collection drafts with a single tap.'}
          </p>
        </article>
      </div>
    </div>
  );
}
