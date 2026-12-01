import { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import { Check, Copy, Download, ExternalLink } from 'lucide-react';
import { SANDBOX_VARIANT, TOP_UP_URL, type EsimInstallLinks } from '../types/firsty';

interface QrCodeCanvasProps {
  activationCode: string | null;
  esimVariant: string | null;
  installLinks?: EsimInstallLinks | null;
  compact?: boolean;
}

const ALLOWED_INSTALL_PREFIXES = [
  'https://esimsetup.apple.com/esim_qrcode_provisioning?',
  'https://esimsetup.android.com/esim_qrcode_provisioning?',
];

function isSafeInstallUrl(url: string | null | undefined): url is string {
  if (!url) return false;
  return ALLOWED_INSTALL_PREFIXES.some((prefix) => url.startsWith(prefix));
}

export function QrCodeCanvas({
  activationCode,
  esimVariant,
  installLinks,
  compact = false,
}: QrCodeCanvasProps) {
  const [dataUrl, setDataUrl] = useState<string | null>(null);
  const [copiedField, setCopiedField] = useState<string | null>(null);

  const effectiveCode = installLinks?.activationCode ?? activationCode;
  const isSandbox = (installLinks?.esimVariant ?? esimVariant) === SANDBOX_VARIANT;
  const iosUrl = isSafeInstallUrl(installLinks?.iosInstallUrl) ? installLinks?.iosInstallUrl : null;
  const androidUrl = isSafeInstallUrl(installLinks?.androidInstallUrl)
    ? installLinks?.androidInstallUrl
    : null;

  useEffect(() => {
    let active = true;
    if (!effectiveCode) {
      setDataUrl(null);
      return;
    }

    QRCode.toDataURL(effectiveCode, {
      width: compact ? 156 : 196,
      margin: 2,
      color: {
        dark: '#0f172a',
        light: '#ffffff',
      },
      errorCorrectionLevel: 'M',
    })
      .then((url) => {
        if (active) setDataUrl(url);
      })
      .catch(() => {
        if (active) setDataUrl(null);
      });

    return () => {
      active = false;
    };
  }, [effectiveCode, compact]);

  const handleCopy = async (field: string, value: string | null | undefined) => {
    if (!value) return;
    try {
      await navigator.clipboard.writeText(value);
      setCopiedField(field);
      setTimeout(() => setCopiedField((cur) => (cur === field ? null : cur)), 1800);
    } catch {
      setCopiedField(null);
    }
  };

  if (!effectiveCode) {
    return (
      <div className="border border-line bg-surface-muted rounded-lg lg:rounded-md p-4 text-sm text-ink-secondary">
        No LPA activation code has been issued for this SIM yet.
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-col sm:flex-row items-start gap-5">
        <div className="shrink-0 space-y-2 mx-auto sm:mx-0">
          {/* Keep QR quiet zone crisp white in all themes so cameras scan reliably */}
          <div className="bg-white border border-line rounded-lg lg:rounded-md p-2.5">
            {dataUrl ? (
              <img
                src={dataUrl}
                alt="eSIM LPA activation QR code"
                width={compact ? 140 : 176}
                height={compact ? 140 : 176}
                className="block"
              />
            ) : (
              <div
                style={{ width: compact ? 140 : 176, height: compact ? 140 : 176 }}
                className="bg-surface-muted animate-pulse rounded"
              />
            )}
          </div>
          {dataUrl && (
            <a
              href={dataUrl}
              download={`esim-qr-${installLinks?.iccid || 'code'}.png`}
              className="w-full inline-flex items-center justify-center gap-1.5 px-2.5 py-2 min-h-[44px] lg:min-h-0 text-xs font-medium text-ink-secondary bg-surface border border-line rounded-lg lg:rounded-md hover:bg-surface-muted transition-colors whitespace-nowrap"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Download QR</span>
            </a>
          )}
        </div>

        <div className="min-w-0 flex-1 w-full space-y-3">
          <div>
            <p className="text-xs font-medium text-ink-muted">LPA Activation String</p>
            <div className="mt-1.5 flex items-start gap-2">
              <code className="block flex-1 min-w-0 break-all font-mono text-xs leading-relaxed text-ink bg-canvas border border-line rounded-lg lg:rounded-md px-3 py-2">
                {effectiveCode}
              </code>
              <button
                type="button"
                onClick={() => void handleCopy('lpa', effectiveCode)}
                className="shrink-0 inline-flex items-center gap-1.5 px-3 py-2 min-h-[44px] lg:min-h-0 text-xs font-medium text-ink-secondary bg-surface border border-line rounded-lg lg:rounded-md hover:bg-surface-muted hover:text-ink transition-colors whitespace-nowrap"
                title="Copy LPA activation string"
              >
                {copiedField === 'lpa' ? (
                  <Check className="w-3.5 h-3.5 text-success" />
                ) : (
                  <Copy className="w-3.5 h-3.5" />
                )}
                <span>{copiedField === 'lpa' ? 'Copied' : 'Copy'}</span>
              </button>
            </div>
          </div>

          {isSandbox ? (
            <div className="bg-warning-bg border border-warning-border rounded-lg lg:rounded-md px-3.5 py-2.5 text-xs leading-relaxed text-warning">
              <p className="font-semibold">Sandbox eSIM — will not install on a phone</p>
              <p className="mt-1 opacity-90">
                This is a free sandbox eSIM for API integration testing. Its QR code and install links use mock data that cannot be installed on a physical handset, and plans on it do not provide real mobile data. To unlock real eSIMs, add credit in{' '}
                <a
                  href={TOP_UP_URL}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 font-semibold underline underline-offset-2"
                >
                  <span>Firsty Billing</span>
                  <ExternalLink className="w-3 h-3" />
                </a>
                .
              </p>
            </div>
          ) : (
            <p className="text-xs leading-relaxed text-ink-secondary">
              Deliver this QR code, install link, or manual LPA credentials to your customer so they can install the eSIM on their device.
            </p>
          )}
        </div>
      </div>

      {/* Direct QR Provisioning Install Links & Manual Entry Fields */}
      {(iosUrl || androidUrl || installLinks?.smdpAddress || installLinks?.matchingId) && (
        <div className="border-t border-line pt-4 space-y-3">
          <div>
            <h3 className="text-xs font-semibold text-ink">
              QR Code Install Links &amp; Manual Setup
            </h3>
            <p className="mt-0.5 text-xs text-ink-muted">
              Generated from <code className="font-mono text-[11px]">activationCode</code> per Firsty&apos;s eSIM installation specification (iOS 17.4+ and Android 10+).
            </p>
          </div>

          <div className="space-y-2.5">
            {iosUrl && (
              <div className="border border-line rounded-lg lg:rounded-md px-3.5 py-2.5 space-y-1.5 bg-canvas">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-medium text-ink">
                    iOS 17.4+ Direct Install Link
                  </span>
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => void handleCopy('ios', iosUrl)}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 min-h-[40px] lg:min-h-0 text-[11px] font-medium text-ink-secondary bg-surface border border-line rounded hover:bg-surface-muted whitespace-nowrap"
                    >
                      {copiedField === 'ios' ? (
                        <Check className="w-3 h-3 text-success" />
                      ) : (
                        <Copy className="w-3 h-3" />
                      )}
                      <span>{copiedField === 'ios' ? 'Copied' : 'Copy Link'}</span>
                    </button>
                    <a
                      href={iosUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 min-h-[40px] lg:min-h-0 text-[11px] font-medium text-accent-fg bg-accent hover:bg-accent-hover rounded whitespace-nowrap"
                    >
                      <span>Open</span>
                      <ExternalLink className="w-3 h-3" />
                    </a>
                  </div>
                </div>
                <p className="font-mono text-[11px] text-ink-muted break-all">{iosUrl}</p>
              </div>
            )}

            {androidUrl && (
              <div className="border border-line rounded-lg lg:rounded-md px-3.5 py-2.5 space-y-1.5 bg-canvas">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-medium text-ink">
                    Android 10+ Direct Install Link
                  </span>
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => void handleCopy('android', androidUrl)}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 min-h-[40px] lg:min-h-0 text-[11px] font-medium text-ink-secondary bg-surface border border-line rounded hover:bg-surface-muted whitespace-nowrap"
                    >
                      {copiedField === 'android' ? (
                        <Check className="w-3 h-3 text-success" />
                      ) : (
                        <Copy className="w-3 h-3" />
                      )}
                      <span>{copiedField === 'android' ? 'Copied' : 'Copy Link'}</span>
                    </button>
                    <a
                      href={androidUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 min-h-[40px] lg:min-h-0 text-[11px] font-medium text-accent-fg bg-accent hover:bg-accent-hover rounded whitespace-nowrap"
                    >
                      <span>Open</span>
                      <ExternalLink className="w-3 h-3" />
                    </a>
                  </div>
                </div>
                <p className="font-mono text-[11px] text-ink-muted break-all">{androidUrl}</p>
              </div>
            )}

            {(installLinks?.smdpAddress || installLinks?.matchingId) && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-1">
                {installLinks.smdpAddress && (
                  <div className="border border-line rounded-lg lg:rounded-md px-3 py-2 flex items-center justify-between gap-2 bg-canvas">
                    <div className="min-w-0">
                      <p className="text-[11px] text-ink-muted">SM-DP+ Address</p>
                      <p className="font-mono text-xs text-ink truncate">
                        {installLinks.smdpAddress}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => void handleCopy('smdp', installLinks.smdpAddress)}
                      className="shrink-0 min-h-[40px] min-w-[40px] lg:min-h-0 lg:min-w-0 flex items-center justify-center p-1.5 text-ink-secondary hover:text-ink border border-line rounded bg-surface hover:bg-surface-muted"
                      title="Copy SM-DP+ Address"
                    >
                      {copiedField === 'smdp' ? (
                        <Check className="w-3.5 h-3.5 text-success" />
                      ) : (
                        <Copy className="w-3.5 h-3.5" />
                      )}
                    </button>
                  </div>
                )}

                {installLinks.matchingId && (
                  <div className="border border-line rounded-lg lg:rounded-md px-3 py-2 flex items-center justify-between gap-2 bg-canvas">
                    <div className="min-w-0">
                      <p className="text-[11px] text-ink-muted">Matching ID (Activation Code)</p>
                      <p className="font-mono text-xs text-ink truncate">
                        {installLinks.matchingId}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => void handleCopy('matching', installLinks.matchingId)}
                      className="shrink-0 min-h-[40px] min-w-[40px] lg:min-h-0 lg:min-w-0 flex items-center justify-center p-1.5 text-ink-secondary hover:text-ink border border-line rounded bg-surface hover:bg-surface-muted"
                      title="Copy Matching ID"
                    >
                      {copiedField === 'matching' ? (
                        <Check className="w-3.5 h-3.5 text-success" />
                      ) : (
                        <Copy className="w-3.5 h-3.5" />
                      )}
                    </button>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
