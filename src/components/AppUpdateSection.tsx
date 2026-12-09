import React, { useState } from 'react';
import {
  Check,
  Download,
  ExternalLink,
  HardDrive,
  Link2,
  RefreshCw,
  ShieldCheck,
  Upload,
} from 'lucide-react';
import { ShopSettings } from '../types';

const APP_VERSION = '1.0.0';
const DEFAULT_RELEASE_PAGE =
  'https://ais-pre-m4hruwlje3hfyciq4mwnga-813003210067.europe-west2.run.app';

interface Props {
  settings: ShopSettings;
  onUpdateSettings: (updates: Partial<ShopSettings>) => void;
  onExportBackup: () => void;
  onUploadBackup: (e: React.ChangeEvent<HTMLInputElement>) => void;
  onNotify: (text: string, isError?: boolean) => void;
}

function isSafeHttpUrl(url: string): boolean {
  try {
    const parsed = new URL(url.trim());
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

export const AppUpdateSection: React.FC<Props> = ({
  settings,
  onUpdateSettings,
  onExportBackup,
  onUploadBackup,
  onNotify,
}) => {
  const [editingLink, setEditingLink] = useState(false);
  const [urlDraft, setUrlDraft] = useState(settings.exeDownloadUrl || '');

  const isDesktopApp = Boolean(
    typeof window !== 'undefined' && window.bunnDesktop?.isDesktop
  );

  const savedUrl = settings.exeDownloadUrl?.trim() || '';
  const hasValidCustomUrl = Boolean(savedUrl && isSafeHttpUrl(savedUrl));
  const activeDownloadUrl = hasValidCustomUrl ? savedUrl : DEFAULT_RELEASE_PAGE;

  const handleSaveDownloadUrl = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = urlDraft.trim();
    if (trimmed && !isSafeHttpUrl(trimmed)) {
      onNotify('يرجى إدخال رابط يبدأ بـ https:// أو http://', true);
      return;
    }
    onUpdateSettings({ exeDownloadUrl: trimmed });
    setEditingLink(false);
    onNotify(
      trimmed
        ? 'تم حفظ رابط تحميل أحدث نسخة (.exe) بنجاح'
        : 'تمت إعادة الرابط إلى الصفحة الافتراضية'
    );
  };

  return (
    <div className="lg:col-span-2 bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 rounded-xl p-5 space-y-5">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-stone-200 dark:border-stone-800 pb-3.5">
        <div className="flex items-center gap-2.5">
          <div className="w-9 h-9 rounded-lg bg-amber-100 dark:bg-amber-950/60 text-amber-800 dark:text-amber-400 flex items-center justify-center shrink-0">
            <RefreshCw className="w-5 h-5" />
          </div>
          <div>
            <h3 className="text-sm font-bold text-stone-900 dark:text-stone-100">
              تحديث البرنامج واستبدال النسخة التنفيذية (.exe) بدون فقدان البيانات
            </h3>
            <p className="text-xs text-stone-500 dark:text-stone-400">
              الإصدار الحالي:{' '}
              <strong className="font-num text-stone-800 dark:text-stone-200">
                v{APP_VERSION}
              </strong>{' '}
              · {isDesktopApp ? 'نسخة ويندوز مستقلة (.exe)' : 'نسخة الويب / المتصفح'}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <a
            href={activeDownloadUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-stone-900 dark:bg-amber-600 hover:bg-stone-800 dark:hover:bg-amber-500 text-white dark:text-stone-950 text-xs font-bold transition-colors whitespace-nowrap"
          >
            <Download className="w-4 h-4 shrink-0" />
            <span>
              {hasValidCustomUrl
                ? 'تحميل أحدث نسخة (.exe)'
                : 'فتح صفحة أحدث نسخة (.exe)'}
            </span>
            <ExternalLink className="w-3.5 h-3.5 shrink-0 opacity-80" />
          </a>

          <button
            type="button"
            onClick={() => {
              setUrlDraft(settings.exeDownloadUrl || '');
              setEditingLink((v) => !v);
            }}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-800 hover:bg-stone-100 dark:hover:bg-stone-700 text-stone-800 dark:text-stone-100 text-xs font-semibold cursor-pointer whitespace-nowrap"
          >
            <Link2 className="w-3.5 h-3.5" />
            <span>{editingLink ? 'إلغاء' : 'تعيين رابط الـ .exe'}</span>
          </button>
        </div>
      </div>

      {/* Optional Editable Direct EXE Download Link */}
      {editingLink && (
        <form
          onSubmit={handleSaveDownloadUrl}
          className="rounded-lg border border-stone-200 dark:border-stone-800 bg-stone-50 dark:bg-stone-950/60 p-4 space-y-2.5"
        >
          <label className="block text-xs font-bold text-stone-800 dark:text-stone-200">
            رابط التحميل المباشر لأحدث ملف تثبيت (Bunn-Esketo-Setup.exe)
          </label>
          <p className="text-[11px] text-stone-500 dark:text-stone-400">
            يمكنك وضع رابط مباشر من Google Drive أو GitHub Releases أو موقعك ليقوم الزر بالأعلى بتحميل أحدث ملف تنفيذي مباشرة.
          </p>
          <div className="flex flex-wrap items-center gap-2">
            <input
              type="url"
              dir="ltr"
              value={urlDraft}
              onChange={(e) => setUrlDraft(e.target.value)}
              placeholder="https://example.com/Bunn-Esketo-Setup.exe"
              className="flex-1 min-w-[240px] rounded-lg border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-900 text-stone-900 dark:text-stone-100 px-3 py-2 text-xs font-num"
            />
            <button
              type="submit"
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-amber-700 dark:bg-amber-600 hover:bg-amber-800 dark:hover:bg-amber-500 text-white dark:text-stone-950 text-xs font-bold cursor-pointer"
            >
              <Check className="w-3.5 h-3.5" />
              <span>حفظ الرابط</span>
            </button>
          </div>
        </form>
      )}

      {/* Step-by-Step Safe Upgrade Guide */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
        <div className="rounded-lg border border-stone-200 dark:border-stone-800 bg-stone-50/70 dark:bg-stone-950/50 p-4 space-y-2">
          <div className="flex items-center gap-2">
            <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md bg-stone-900 dark:bg-amber-600 text-xs font-bold text-white dark:text-stone-950 font-num">
              1
            </span>
            <h4 className="text-xs font-bold text-stone-900 dark:text-stone-100">
              خذ نسخة احتياطية للأمان قبل التحديث
            </h4>
          </div>
          <p className="text-xs text-stone-600 dark:text-stone-400 leading-relaxed">
            احفظ نسخة من كل الفواتير والمخزن والأسعار واللوجو وحسابات الآجل في ملف واحد على جهازك قبل تثبيت الإصدار الجديد.
          </p>
          <div className="pt-1 flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={onExportBackup}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-stone-900 dark:bg-stone-800 hover:bg-stone-800 dark:hover:bg-stone-700 text-white text-xs font-semibold cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              <span>تصدير نسخة احتياطية الآن</span>
            </button>
            <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-900 hover:bg-stone-100 dark:hover:bg-stone-800 text-stone-800 dark:text-stone-200 text-xs font-semibold cursor-pointer">
              <Upload className="w-3.5 h-3.5" />
              <span>استعادة نسخة</span>
              <input
                type="file"
                accept="application/json"
                onChange={onUploadBackup}
                className="hidden"
              />
            </label>
          </div>
        </div>

        <div className="rounded-lg border border-stone-200 dark:border-stone-800 bg-stone-50/70 dark:bg-stone-950/50 p-4 space-y-2">
          <div className="flex items-center gap-2">
            <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md bg-stone-900 dark:bg-amber-600 text-xs font-bold text-white dark:text-stone-950 font-num">
              2
            </span>
            <h4 className="text-xs font-bold text-stone-900 dark:text-stone-100">
              تحميل النسخة الأحدث من الملف التنفيذي (.exe)
            </h4>
          </div>
          <p className="text-xs text-stone-600 dark:text-stone-400 leading-relaxed">
            اضغط على زر <strong>«تحميل أحدث نسخة (.exe)»</strong> بالأعلى لتحميل ملف التثبيت الجديد{' '}
            <span className="font-num font-semibold text-stone-800 dark:text-stone-200">
              Bunn-Esketo-Setup.exe
            </span>{' '}
            (أو قم ببنائه عبر تشغيل{' '}
            <span className="font-num font-semibold text-stone-800 dark:text-stone-200">
              BUILD-WINDOWS-EXE.bat
            </span>{' '}
            بعد تحميل أحدث نسخة من المشروع).
          </p>
        </div>

        <div className="rounded-lg border border-stone-200 dark:border-stone-800 bg-stone-50/70 dark:bg-stone-950/50 p-4 space-y-2">
          <div className="flex items-center gap-2">
            <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md bg-stone-900 dark:bg-amber-600 text-xs font-bold text-white dark:text-stone-950 font-num">
              3
            </span>
            <h4 className="text-xs font-bold text-stone-900 dark:text-stone-100">
              إغلاق البرنامج القديم وتثبيت الجديد فوقه مباشرة
            </h4>
          </div>
          <p className="text-xs text-stone-600 dark:text-stone-400 leading-relaxed">
            أغلق نافذة «بن اسكتو» تماماً، ثم شغّل{' '}
            <span className="font-num font-semibold text-stone-800 dark:text-stone-200">
              Bunn-Esketo-Setup.exe
            </span>{' '}
            الجديد واتركه يثبّت في نفس المسار الافتراضي لاستبدال ملفات التشغيل القديمة تلقائياً بدون إزالة البيانات.
          </p>
        </div>

        <div className="rounded-lg border border-stone-200 dark:border-stone-800 bg-stone-50/70 dark:bg-stone-950/50 p-4 space-y-2">
          <div className="flex items-center gap-2">
            <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md bg-stone-900 dark:bg-amber-600 text-xs font-bold text-white dark:text-stone-950 font-num">
              4
            </span>
            <h4 className="text-xs font-bold text-stone-900 dark:text-stone-100">
              افتح البرنامج — كل بياناتك محفوظة تلقائياً
            </h4>
          </div>
          <p className="text-xs text-stone-600 dark:text-stone-400 leading-relaxed">
            تُحفظ قاعدة البيانات محلياً في مجلد بيانات الويندوز المنفصل عن ملفات البرنامج، لذلك ستجد جميع الفواتير والمخزن واللوجو كما هي. وعند النقل لجهاز جديد، استخدم زر <strong>«استعادة نسخة»</strong> لاستيراد ملف النسخة الاحتياطية.
          </p>
        </div>
      </div>

      {/* Data Safety & Browser PWA Reassurance Footer */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
        <div className="flex items-start gap-2.5 rounded-lg border border-emerald-200 dark:border-emerald-900/60 bg-emerald-50/70 dark:bg-emerald-950/25 p-3 text-xs text-emerald-950 dark:text-emerald-200 leading-relaxed">
          <ShieldCheck className="w-4 h-4 text-emerald-700 dark:text-emerald-400 shrink-0 mt-0.5" />
          <span>
            <strong>ضمان بقاء البيانات:</strong> لا تقم بمسح مجلد بيانات المستخدم في الويندوز عند التحديث — تثبيت الملف التنفيذي الجديد فوق القديم يستبدل واجهة البرنامج فقط ويُبقي كل حساباتك سليمة.
          </span>
        </div>

        <div className="flex items-start gap-2.5 rounded-lg border border-stone-200 dark:border-stone-800 bg-stone-50/70 dark:bg-stone-950/40 p-3 text-xs text-stone-700 dark:text-stone-300 leading-relaxed">
          <HardDrive className="w-4 h-4 text-amber-700 dark:text-amber-400 shrink-0 mt-0.5" />
          <span>
            <strong>لمستخدمي Chrome / Microsoft Edge:</strong> إذا كنت مثبّتاً البرنامج عبر المتصفح (PWA)، يكفي توصيل الإنترنت وإعادة فتح البرنامج ليتم التحديث تلقائياً في الخلفية بدون إعادة تثبيت.
          </span>
        </div>
      </div>
    </div>
  );
};
