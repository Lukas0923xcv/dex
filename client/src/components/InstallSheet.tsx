import React, { useEffect, useState } from 'react';
import { CheckCircle2, Download, PlusSquare, Share, Smartphone, WifiOff, Zap } from 'lucide-react';
import {
  canPromptNativeInstall, isIOS, isRunningStandalone, isSecureConnection, subscribeToInstallPrompt, triggerNativeInstall
} from '../registerServiceWorker';
import { Sheet } from './ui';

const PERKS = [
  { icon: Smartphone, title: 'Full screen', body: 'No browser bars' },
  { icon: Zap, title: 'One tap away', body: 'Starts from your home screen' },
  { icon: WifiOff, title: 'Works offline', body: 'Track in the field' },
];

/** Install the PWA: native prompt where the browser offers one, steps otherwise */
export const InstallSheet: React.FC<{ open: boolean; onClose: () => void }> = ({ open, onClose }) => {
  const [canInstall, setCanInstall] = useState(canPromptNativeInstall());
  const [standalone, setStandalone] = useState(isRunningStandalone());
  const [installed, setInstalled] = useState(false);
  const ios = isIOS();

  useEffect(() => {
    if (!open) return;
    setStandalone(isRunningStandalone());
    return subscribeToInstallPrompt(setCanInstall);
  }, [open]);

  const install = async () => {
    const outcome = await triggerNativeInstall();
    if (outcome === 'accepted') {
      setInstalled(true);
      window.setTimeout(onClose, 1500);
    }
  };

  const step = (n: number, body: React.ReactNode) => (
    <li className="flex gap-3 items-start">
      <span className="w-6 h-6 rounded-full bg-surface-2 grid place-items-center text-[12px] font-bold tnum flex-none">{n}</span>
      <span className="text-[14px] pt-0.5">{body}</span>
    </li>
  );

  return (
    <Sheet open={open} onClose={onClose} title="Install as app" size="sm">
      <div className="flex items-center gap-3 mb-4">
        <img src="icons/icon-192x192.png" alt="" className="w-12 h-12 rounded-[12px]" />
        <p className="text-[14px] text-ink-2">Add GO Dex Tracker to your home screen. It opens like a normal app.</p>
      </div>
      <div className="grid grid-cols-3 gap-2 mb-5">
        {PERKS.map(({ icon: Icon, title, body }) => (
          <div key={title} className="rounded-[12px] bg-surface-2 p-3 text-center">
            <Icon className="w-5 h-5 mx-auto mb-1.5 text-accent-ink" />
            <div className="text-[13px] font-semibold">{title}</div>
            <div className="text-[12px] text-ink-2">{body}</div>
          </div>
        ))}
      </div>

      {standalone || installed ? (
        <div className="flex items-center gap-3 rounded-[12px] bg-accent-soft text-accent-ink p-3">
          <CheckCircle2 className="w-5 h-5 flex-none" />
          <span className="text-[14px] font-medium">{installed ? 'Installed. Find it on your home screen.' : 'You are already using the installed app.'}</span>
        </div>
      ) : canInstall ? (
        <button type="button" className="btn btn-primary w-full" onClick={install}>
          <Download className="w-4 h-4" />Install app
        </button>
      ) : ios ? (
        <ol className="space-y-3">
          {step(1, <>Open this page in <b>Safari</b>.</>)}
          {step(2, <>Tap <Share className="inline w-4 h-4 -mt-0.5" /> <b>Share</b> in the toolbar.</>)}
          {step(3, <>Choose <PlusSquare className="inline w-4 h-4 -mt-0.5" /> <b>Add to Home Screen</b>.</>)}
        </ol>
      ) : (
        <ol className="space-y-3">
          {step(1, <>Open the browser menu (⋮ or the address bar icon).</>)}
          {step(2, <>Choose <b>Install app</b> or <b>Add to Home screen</b>.</>)}
          {!isSecureConnection() && step(3, <span className="text-danger">Installing needs HTTPS. This page is served over plain HTTP.</span>)}
        </ol>
      )}
    </Sheet>
  );
};
