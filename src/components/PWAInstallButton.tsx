import React, { useState } from 'react';
import { Check, Copy, Download, ExternalLink, HardDrive, Monitor, WifiOff, X } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';

export const PWAInstallButton: React.FC = () => {
  const { isInstallable, isInstalled, isIOS, isInIframe, isOfflineReady, install } = usePWAInstall();
  const [showGuide, setShowGuide] = useState(false);
  const [copied, setCopied] = useState(false);

  if (isInstalled) {
    return null;
  }

  const appUrl = typeof window !== 'undefined' ? window.location.origin : '';

  const handleClick = async () => {
    if (isInstallable) {
      const accepted = await install();
      if (!accepted) {
        setShowGuide(true);
      }
    } else {
      setShowGuide(true);
    }
  };

  const handleCopyUrl = async () => {
    if (!appUrl) return;
    try {
      await navigator.clipboard.writeText(appUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 2500);
    } catch {
      setCopied(false);
    }
  };

  return (
    <>
      <button
        type="button"
        onClick={handleClick}
        className="w-full flex items-center justify-center gap-2 rounded-lg border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-800 px-3 py-2 text-xs font-semibold text-stone-800 dark:text-stone-100 hover:bg-stone-100 dark:hover:bg-stone-700 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
      >
        <Download className="w-3.5 h-3.5 text-amber-700 dark:text-amber-400 shrink-0" />
        <span>تثبيت على الويندوز (بدون نت)</span>
      </button>

      {showGuide && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4"
          onClick={() => setShowGuide(false)}
        >
          <div
            className="w-full max-w-lg rounded-xl bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 p-6 shadow-2xl text-right max-h-[90vh] overflow-y-auto"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-stone-200 dark:border-stone-800 pb-3">
              <div className="flex items-center gap-2.5">
                <Monitor className="w-5 h-5 text-amber-700 dark:text-amber-400 shrink-0" />
                <div>
                  <h3 className="text-base font-bold text-stone-900 dark:text-stone-100">
                    تثبيت بن اسكتو على الويندوز (بدون إنترنت)
                  </h3>
                  <p className="text-xs text-stone-500 dark:text-stone-400">
                    يعمل كبرنامج مستقل على Windows 10 / 11 بأيقونة على سطح المكتب
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowGuide(false)}
                className="p-1.5 text-stone-500 dark:text-stone-400 hover:text-stone-900 dark:hover:text-white rounded-lg cursor-pointer"
                aria-label="إغلاق"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {isIOS ? (
              <div className="mt-4 space-y-2.5 text-sm text-stone-700 dark:text-stone-300 leading-relaxed">
                <p>1. اضغط على زر <strong>مشاركة (Share)</strong> أسفل متصفح Safari.</p>
                <p>2. اختر <strong>إضافة إلى الشاشة الرئيسية (Add to Home Screen)</strong>.</p>
                <p>3. سيظهر التطبيق كأيقونة مستقلة ويعمل بدون إنترنت.</p>
              </div>
            ) : (
              <div className="mt-4 space-y-4 text-sm text-stone-700 dark:text-stone-300 leading-relaxed">
                {isInIframe && (
                  <div className="rounded-lg border border-amber-300 dark:border-amber-700/70 bg-amber-50 dark:bg-amber-950/35 p-3.5 space-y-2.5">
                    <p className="text-xs font-semibold text-amber-900 dark:text-amber-200 leading-relaxed">
                      أنت تشاهد البرنامج حالياً داخل نافذة المعاينة. لتثبيته على الويندوز بضغطة واحدة، افتحه أولاً في نافذة مباشرة داخل Chrome أو Microsoft Edge:
                    </p>
                    <div className="flex flex-wrap items-center gap-2">
                      <a
                        href={appUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1.5 rounded-lg bg-amber-700 hover:bg-amber-800 dark:bg-amber-600 dark:hover:bg-amber-500 px-3 py-1.5 text-xs font-semibold text-white transition-colors"
                      >
                        <ExternalLink className="w-3.5 h-3.5" />
                        <span>فتح في نافذة جديدة للتثبيت</span>
                      </a>
                      <button
                        type="button"
                        onClick={handleCopyUrl}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-amber-300 dark:border-amber-700 bg-white dark:bg-stone-900 px-3 py-1.5 text-xs font-semibold text-stone-800 dark:text-stone-100 hover:bg-stone-100 dark:hover:bg-stone-800 transition-colors cursor-pointer"
                      >
                        {copied ? (
                          <>
                            <Check className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                            <span>تم نسخ الرابط</span>
                          </>
                        ) : (
                          <>
                            <Copy className="w-3.5 h-3.5" />
                            <span>نسخ رابط البرنامج</span>
                          </>
                        )}
                      </button>
                    </div>
                  </div>
                )}

                <div className="space-y-2.5">
                  <div className="flex items-start gap-2.5">
                    <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md bg-stone-900 dark:bg-amber-600 text-xs font-bold text-white mt-0.5">
                      1
                    </span>
                    <p>
                      افتح البرنامج في متصفح <strong>Google Chrome</strong> أو <strong>Microsoft Edge</strong> على جهاز الويندوز (تحتاج للإنترنت في هذه المرة الأولى فقط لتحميل ملفات البرنامج على الجهاز).
                    </p>
                  </div>

                  <div className="flex items-start gap-2.5">
                    <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md bg-stone-900 dark:bg-amber-600 text-xs font-bold text-white mt-0.5">
                      2
                    </span>
                    <p>
                      اضغط على أيقونة التثبيت <strong className="font-mono text-xs bg-stone-100 dark:bg-stone-800 px-1.5 py-0.5 rounded">Install</strong> في شريط العنوان بالأعلى — أو من قائمة المتصفح (⋮) اختر <strong>التطبيقات ← تثبيت بن اسكتو</strong>.
                    </p>
                  </div>

                  <div className="flex items-start gap-2.5">
                    <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md bg-stone-900 dark:bg-amber-600 text-xs font-bold text-white mt-0.5">
                      3
                    </span>
                    <p>
                      عند ظهور نافذة التأكيد، فعّل خيار <strong>إنشاء اختصار على سطح المكتب (Desktop)</strong> وتثبيته في شريط المهام، ثم اضغط <strong>تثبيت (Install)</strong>.
                    </p>
                  </div>
                </div>

                <div className="rounded-lg border border-stone-200 dark:border-stone-800 bg-stone-50 dark:bg-stone-950/60 p-3.5 space-y-2">
                  <div className="flex items-start gap-2 text-xs text-stone-700 dark:text-stone-300">
                    <WifiOff className="w-4 h-4 text-emerald-700 dark:text-emerald-400 shrink-0 mt-0.5" />
                    <span>
                      <strong>العمل بدون إنترنت 100%:</strong> بعد التثبيت يمكنك فصل الواي فاي أو كابل النت تماماً، وسيفتح البرنامج من سطح المكتب بشكل طبيعي كبرنامج ويندوز مستقل.
                      {isOfflineReady ? ' (ملفات التشغيل أوفلاين جاهزة ومخزّنة بالفعل على هذا المتصفح).' : ''}
                    </span>
                  </div>
                  <div className="flex items-start gap-2 text-xs text-stone-600 dark:text-stone-400">
                    <HardDrive className="w-4 h-4 text-stone-500 dark:text-stone-400 shrink-0 mt-0.5" />
                    <span>
                      <strong>حفظ البيانات محلياً:</strong> كل الفواتير والمخزن والحسابات واللوجو محفوظة على جهازك مباشرة. يُنصح بأخذ نسخة احتياطية دورية من <strong>الإدارة ← الحسابات</strong>.
                    </span>
                  </div>
                </div>
              </div>
            )}

            <div className="mt-5 flex items-center gap-2">
              {isInstallable && (
                <button
                  type="button"
                  onClick={() => void install()}
                  className="flex-1 rounded-lg bg-amber-700 dark:bg-amber-600 py-2.5 text-sm font-semibold text-white hover:bg-amber-800 dark:hover:bg-amber-500 transition-colors cursor-pointer"
                >
                  تثبيت الآن على الويندوز
                </button>
              )}
              <button
                type="button"
                onClick={() => setShowGuide(false)}
                className={`${isInstallable ? 'px-5' : 'w-full'} rounded-lg bg-stone-900 dark:bg-stone-800 py-2.5 text-sm font-semibold text-white hover:bg-stone-800 dark:hover:bg-stone-700 transition-colors cursor-pointer`}
              >
                فهمت
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
};
