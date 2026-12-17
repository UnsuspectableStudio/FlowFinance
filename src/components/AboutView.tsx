import React, { useState } from 'react';
import {
  Info,
  Calendar,
  User,
  Mail,
  Globe,
  BookOpen,
  FileText,
  Bookmark,
  Heart,
  RefreshCw,
  Download,
  CheckCircle2,
} from 'lucide-react';
import { APP_INFO } from '../appInfo';
import { useLanguage } from '../utils/LanguageContext';

export const AboutView: React.FC = () => {
  const { lang, tr } = useLanguage();
  const [checking, setChecking] = useState(false);
  const [downloading, setDownloading] = useState(false);
  const [checkResult, setCheckResult] = useState<{
    hasUpdate: boolean;
    latestVersion?: string;
    releaseUrl?: string;
    downloadUrl?: string;
    assetName?: string;
    offline?: boolean;
  } | null>(null);

  const handleCheckUpdates = async () => {
    setChecking(true);
    try {
      const res = await fetch(`/api/updates/check?current=${encodeURIComponent(APP_INFO.version)}`);
      const json = await res.json();
      setCheckResult(json);
    } catch {
      setCheckResult({ hasUpdate: false, offline: true });
    } finally {
      setChecking(false);
    }
  };

  const handleDownloadUpdate = async () => {
    if (!checkResult?.downloadUrl) {
      if (checkResult?.releaseUrl) window.open(checkResult.releaseUrl, '_blank', 'noreferrer');
      return;
    }
    setDownloading(true);
    try {
      const res = await fetch('/api/updates/download-and-run', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          downloadUrl: checkResult.downloadUrl,
          assetName: checkResult.assetName,
        }),
      });
      if (!res.ok) window.open(checkResult.downloadUrl, '_blank', 'noreferrer');
    } catch {
      window.open(checkResult.downloadUrl, '_blank', 'noreferrer');
    } finally {
      setDownloading(false);
    }
  };

  return (
    <div className="space-y-6 max-w-4xl">
      <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-2xs space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3.5">
            <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-indigo-600 text-white shadow-xs">
              <Info className="h-6 w-6" />
            </div>
            <div>
              <h2 className="text-lg font-bold text-slate-900">{APP_INFO.appName}</h2>
              <p className="text-xs text-slate-500">
                {tr('Informazioni di versione, contatti e documentazione', 'Version info, contacts, and documentation')}
              </p>
            </div>
          </div>
          <button
            type="button"
            disabled={checking}
            onClick={handleCheckUpdates}
            className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-indigo-700 disabled:opacity-60 transition"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${checking ? 'animate-spin' : ''}`} />
            {checking ? tr('Verifica in corso...', 'Checking...') : tr('Verifica aggiornamenti', 'Check for updates')}
          </button>
        </div>

        {checkResult && (
          <div
            className={`flex flex-wrap items-center justify-between gap-3 rounded-xl border px-4 py-3 text-xs ${
              checkResult.hasUpdate
                ? 'border-indigo-200 bg-indigo-50 text-indigo-900'
                : checkResult.offline
                  ? 'border-amber-200 bg-amber-50 text-amber-800'
                  : 'border-emerald-200 bg-emerald-50 text-emerald-800'
            }`}
          >
            <div className="flex items-center gap-2 font-medium">
              <CheckCircle2 className="h-4 w-4 shrink-0" />
              {checkResult.hasUpdate
                ? tr(
                    `Nuova versione disponibile: v${checkResult.latestVersion} (attuale v${APP_INFO.version})`,
                    `New version available: v${checkResult.latestVersion} (current v${APP_INFO.version})`
                  )
                : checkResult.offline
                  ? tr('Impossibile contattare GitHub al momento (verifica la connessione).', 'Unable to reach GitHub right now.')
                  : tr(`Sei già aggiornato all'ultima versione (v${APP_INFO.version}).`, `You are up to date (v${APP_INFO.version}).`)}
            </div>
            {checkResult.hasUpdate && (
              <button
                type="button"
                disabled={downloading}
                onClick={handleDownloadUpdate}
                className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-indigo-700 disabled:opacity-60"
              >
                <Download className="h-3.5 w-3.5" />
                {downloading ? tr('Download...', 'Downloading...') : tr('Scarica e Aggiorna (.exe)', 'Download & Update (.exe)')}
              </button>
            )}
          </div>
        )}
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div className="rounded-2xl border border-slate-200 bg-white p-4 space-y-1">
          <div className="flex items-center gap-2 text-xs font-medium text-slate-500">
            <Info className="h-4 w-4 text-indigo-600" />
            {tr('Versione', 'Version')}
          </div>
          <div className="text-base font-bold text-slate-900 tabular-nums">v{APP_INFO.version}</div>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-4 space-y-1">
          <div className="flex items-center gap-2 text-xs font-medium text-slate-500">
            <Calendar className="h-4 w-4 text-indigo-600" />
            Data di Uscita
          </div>
          <div className="text-base font-bold text-slate-900 tabular-nums">{APP_INFO.releaseDate}</div>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-4 space-y-1">
          <div className="flex items-center gap-2 text-xs font-medium text-slate-500">
            <User className="h-4 w-4 text-indigo-600" />
            Sviluppatore
          </div>
          <div className="text-sm font-semibold text-slate-900">{APP_INFO.developer}</div>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-4 space-y-1">
          <div className="flex items-center gap-2 text-xs font-medium text-slate-500">
            <Mail className="h-4 w-4 text-indigo-600" />
            Email di Contatto
          </div>
          <a
            href={`mailto:${APP_INFO.contactEmail}`}
            className="text-sm font-semibold text-indigo-700 hover:underline break-all"
          >
            {APP_INFO.contactEmail}
          </a>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-4 space-y-1">
          <div className="flex items-center gap-2 text-xs font-medium text-slate-500">
            <Globe className="h-4 w-4 text-indigo-600" />
            Sito Web Ufficiale
          </div>
          <a
            href={APP_INFO.websiteUrl}
            target="_blank"
            rel="noreferrer"
            className="text-sm font-semibold text-indigo-700 hover:underline break-all"
          >
            {APP_INFO.websiteUrl.replace(/^https?:\/\//, '').replace(/\/$/, '')}
          </a>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-4 space-y-1">
          <div className="flex items-center gap-2 text-xs font-medium text-slate-500">
            <BookOpen className="h-4 w-4 text-indigo-600" />
            {tr('Manuale Utente', 'User Manual')}
          </div>
          <a
            href={`/api/manual/${lang}`}
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1.5 text-sm font-semibold text-indigo-700 hover:underline break-all"
          >
            {tr('Apri Manuale Utente (IT)', 'Open User Manual (EN)')}
          </a>
        </div>

        <div className="sm:col-span-2 rounded-2xl border border-rose-200 bg-rose-50/40 p-4 space-y-1">
          <div className="flex items-center gap-2 text-xs font-medium text-rose-700">
            <Heart className="h-4 w-4 text-rose-600" />
            Sostieni il Programma
          </div>
          <a
            href={APP_INFO.supportUrl}
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1.5 text-sm font-semibold text-rose-700 hover:underline break-all"
          >
            {APP_INFO.supportUrl.replace(/^https?:\/\//, '').replace(/\/$/, '')}
          </a>
        </div>
      </div>

      <div className="rounded-2xl border border-slate-200 bg-white p-5 space-y-2">
        <div className="flex items-center gap-2 text-xs font-semibold text-slate-700">
          <FileText className="h-4 w-4 text-indigo-600" />
          Descrizione del Programma
        </div>
        <p className="text-xs leading-relaxed text-slate-600 whitespace-pre-line">{APP_INFO.description}</p>
      </div>

      <div className="rounded-2xl border border-slate-200 bg-white p-5 space-y-2">
        <div className="flex items-center gap-2 text-xs font-semibold text-slate-700">
          <Bookmark className="h-4 w-4 text-indigo-600" />
          {tr('Riferimenti & Reference', 'Credits & References')}
        </div>
        <p className="text-xs leading-relaxed text-slate-600 whitespace-pre-line">{APP_INFO.references}</p>
      </div>

      <div className="rounded-2xl border border-emerald-200 bg-emerald-50/40 p-5 space-y-2">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-xs font-semibold text-emerald-900">
            <FileText className="h-4 w-4 text-emerald-600" />
            {tr('Copyright & Licenza', 'Copyright & License')} ({APP_INFO.license})
          </div>
          <div className="flex items-center gap-4">
            <a
              href="/api/privacy"
              target="_blank"
              rel="noreferrer"
              className="text-xs font-semibold text-indigo-700 hover:underline"
            >
              {tr('Apri PRIVACY_POLICY.txt', 'Open PRIVACY_POLICY.txt')}
            </a>
            <a
              href="/api/license"
              target="_blank"
              rel="noreferrer"
              className="text-xs font-semibold text-emerald-700 hover:underline"
            >
              {tr('Apri LICENSE.txt', 'Open LICENSE.txt')}
            </a>
          </div>
        </div>
        <p className="text-xs leading-relaxed text-emerald-900">{APP_INFO.copyright}</p>
        <p className="text-[11px] leading-relaxed text-emerald-800/90">
          {tr(
            'Privacy: tutti i dati finanziari sono salvati esclusivamente in locale sul tuo dispositivo (SQLite), senza telemetria né invio a server esterni.',
            'Privacy: all financial data is stored exclusively locally on your device (SQLite), with zero telemetry or external server transmission.'
          )}
        </p>
      </div>

      {APP_INFO.releaseNotes && (
        <div className="rounded-2xl border border-indigo-200 bg-indigo-50/40 p-5 space-y-2">
          <div className="flex items-center gap-2 text-xs font-semibold text-indigo-900">
            <FileText className="h-4 w-4 text-indigo-600" />
            {tr('Note di Rilascio (Release Notes)', 'Release Notes')}
          </div>
          <pre className="text-xs leading-relaxed text-slate-700 whitespace-pre-wrap font-sans max-h-72 overflow-y-auto">
            {APP_INFO.releaseNotes}
          </pre>
        </div>
      )}
    </div>
  );
};
