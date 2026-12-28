import React, { useState } from 'react';
import { Download, Share, X } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';

interface PWAInstallButtonProps {
  fallbackAction?: () => void;
  fallbackLabel?: string;
}

export const PWAInstallButton: React.FC<PWAInstallButtonProps> = ({
  fallbackAction,
  fallbackLabel = 'Export CSV',
}) => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  const btnClass =
    'tactile-press inline-flex min-h-[40px] items-center gap-2 rounded-xl bg-gradient-to-r from-[#0891B2] to-[#06B6D4] px-4 py-2 text-sm font-medium text-white shadow-sm shadow-[#0891B2]/25 hover:from-[#0E7490] hover:to-[#0891B2] whitespace-nowrap shrink-0 cursor-pointer';

  if (isInstalled) {
    if (!fallbackAction) return null;
    return (
      <button type="button" onClick={fallbackAction} className={btnClass}>
        {fallbackLabel}
      </button>
    );
  }

  if (isInstallable) {
    return (
      <button type="button" onClick={install} className={btnClass}>
        <Download className="h-4 w-4 shrink-0" />
        <span>Install App</span>
      </button>
    );
  }

  if (isIOS) {
    return (
      <>
        <button type="button" onClick={() => setShowIOSGuide(true)} className={btnClass}>
          <Download className="h-4 w-4 shrink-0" />
          <span>Install App</span>
        </button>

        {showIOSGuide && (
          <div
            className="animate-backdrop-fade fixed inset-0 z-50 flex items-end justify-center bg-[#082F3C]/45 p-4 backdrop-blur-[2px] sm:items-center"
            role="dialog"
            aria-modal="true"
            aria-labelledby="ios-install-title"
            onClick={() => setShowIOSGuide(false)}
          >
            <div
              className="animate-modal-pop w-full max-w-sm rounded-3xl border border-[#CBE8F0] bg-white p-6 shadow-xl shadow-[#0891B2]/15"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-start justify-between gap-4">
                <h3 id="ios-install-title" className="text-lg font-semibold text-[#082F3C]">
                  Install on iPhone or iPad
                </h3>
                <button
                  type="button"
                  onClick={() => setShowIOSGuide(false)}
                  aria-label="Close install instructions"
                  className="tactile-press inline-flex h-10 w-10 items-center justify-center rounded-xl text-[#2C5968] hover:bg-[#ECFEFF] cursor-pointer"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
              <p className="mt-2 text-sm leading-relaxed text-[#2C5968]">
                Save PediaScale to your home screen so it opens full-screen without internet access.
              </p>
              <ol className="mt-4 space-y-3 border-t border-[#E6F5F9] pt-4 text-sm text-[#082F3C]">
                <li className="flex items-start gap-3">
                  <span className="mt-0.5 font-mono text-xs font-semibold text-[#0891B2]">01</span>
                  <span>
                    Tap the <Share className="inline h-3.5 w-3.5 text-[#0891B2] align-text-bottom" />{' '}
                    <strong>Share</strong> button in Safari&apos;s toolbar.
                  </span>
                </li>
                <li className="flex items-start gap-3">
                  <span className="mt-0.5 font-mono text-xs font-semibold text-[#0891B2]">02</span>
                  <span>
                    Scroll down and select <strong>Add to Home Screen</strong>.
                  </span>
                </li>
                <li className="flex items-start gap-3">
                  <span className="mt-0.5 font-mono text-xs font-semibold text-[#0891B2]">03</span>
                  <span>Tap <strong>Add</strong> in the top-right corner to finish.</span>
                </li>
              </ol>
              <button
                type="button"
                onClick={() => setShowIOSGuide(false)}
                className="tactile-press mt-6 min-h-[48px] w-full rounded-xl bg-gradient-to-r from-[#0891B2] to-[#06B6D4] px-4 py-2 text-sm font-medium text-white shadow-sm shadow-[#0891B2]/25 cursor-pointer"
              >
                Done
              </button>
            </div>
          </div>
        )}
      </>
    );
  }

  if (fallbackAction) {
    return (
      <button type="button" onClick={fallbackAction} className={btnClass}>
        {fallbackLabel}
      </button>
    );
  }

  return null;
};
