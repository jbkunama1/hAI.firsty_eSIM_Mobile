import { useCallback, useEffect, useState } from 'react';
import {
  Check,
  Copy,
  Link2,
  RefreshCw,
  Send,
  ShieldCheck,
  Trash2,
  AlertTriangle,
} from 'lucide-react';
import {
  ApiClientError,
  fetchTelegramStatus,
  registerTelegramWebhook,
  removeTelegramWebhook,
  sendTelegramTestMessage,
} from '../lib/api';
import type { TelegramBotStatus } from '../types/firsty';

export function TelegramBotCard() {
  const [status, setStatus] = useState<TelegramBotStatus | null>(null);
  const [loading, setLoading] = useState(true);
  const [busyAction, setBusyAction] = useState<'register' | 'remove' | 'send' | null>(null);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const [chatIdInput, setChatIdInput] = useState('');
  const [messageInput, setMessageInput] = useState(
    'highfish AI Firsty Bot: test notification from the web console.'
  );
  const [copiedUrl, setCopiedUrl] = useState(false);

  const loadStatus = useCallback(async () => {
    setLoading(true);
    setFeedback(null);
    try {
      const data = await fetchTelegramStatus();
      setStatus(data);
      if (data.allowedChatIds.length > 0) {
        setChatIdInput((prev) => prev || data.allowedChatIds[0]);
      }
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof ApiClientError ? err.message : 'Failed to load Telegram bot status.',
      });
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadStatus();
  }, [loadStatus]);

  const handleRegisterWebhook = async () => {
    setBusyAction('register');
    setFeedback(null);
    try {
      const res = await registerTelegramWebhook();
      setStatus(res.status);
      setFeedback({
        type: 'success',
        text: `Telegram webhook registered at ${res.webhookUrl}`,
      });
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof ApiClientError ? err.message : 'Could not register Telegram webhook.',
      });
    } finally {
      setBusyAction(null);
    }
  };

  const handleRemoveWebhook = async () => {
    setBusyAction('remove');
    setFeedback(null);
    try {
      const res = await removeTelegramWebhook();
      setStatus(res.status);
      setFeedback({
        type: 'success',
        text: 'Telegram webhook removed.',
      });
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof ApiClientError ? err.message : 'Could not remove Telegram webhook.',
      });
    } finally {
      setBusyAction(null);
    }
  };

  const handleSendTest = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!chatIdInput.trim()) return;
    setBusyAction('send');
    setFeedback(null);
    try {
      await sendTelegramTestMessage(chatIdInput.trim(), messageInput.trim());
      setFeedback({
        type: 'success',
        text: `Test message sent to chat ${chatIdInput.trim()}.`,
      });
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof ApiClientError ? err.message : 'Failed to send Telegram test message.',
      });
    } finally {
      setBusyAction(null);
    }
  };

  const webhookUrlDisplay =
    status?.recommendedWebhookUrl || `${window.location.origin}/api/telegram/webhook`;

  const handleCopyWebhook = async () => {
    try {
      await navigator.clipboard.writeText(webhookUrlDisplay);
      setCopiedUrl(true);
      setTimeout(() => setCopiedUrl(false), 1800);
    } catch {
      setCopiedUrl(false);
    }
  };

  return (
    <div className="space-y-5">
      {/* Connection & Security Overview */}
      <section className="bg-surface border border-line rounded-2xl lg:rounded-md overflow-hidden">
        <div className="px-5 py-4 border-b border-line flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-sm font-semibold text-ink">Telegram Bot Integration</h2>
            <p className="mt-0.5 text-xs text-ink-muted">
              Control highfish AI Firsty eSIMs directly from Telegram via signed webhook updates.
            </p>
          </div>
          <button
            type="button"
            onClick={() => void loadStatus()}
            disabled={loading}
            className="inline-flex items-center gap-1.5 px-3 py-2 min-h-[40px] lg:min-h-0 text-xs font-medium text-ink-secondary bg-surface border border-line rounded-lg lg:rounded hover:bg-surface-muted disabled:opacity-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>Refresh</span>
          </button>
        </div>

        <div className="p-5 space-y-5">
          {feedback && (
            <div
              className={`rounded-xl lg:rounded-md border px-4 py-3 text-xs ${
                feedback.type === 'success'
                  ? 'bg-success-bg border-success-border text-success'
                  : 'bg-danger-bg border-danger-border text-danger'
              }`}
            >
              {feedback.text}
            </div>
          )}

          {/* Status Metrics Grid */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="bg-surface-muted border border-line-subtle rounded-xl lg:rounded-md p-3.5">
              <p className="text-[11px] font-medium uppercase tracking-wider text-ink-muted">
                Bot Account
              </p>
              <p className="mt-1 text-sm font-semibold text-ink font-mono truncate">
                {loading
                  ? 'Checking...'
                  : status?.connected && status.bot
                    ? `@${status.bot.username}`
                    : status?.configured
                      ? 'Connection error'
                      : 'Not configured'}
              </p>
              <p className="mt-0.5 text-[11px] text-ink-muted">
                {status?.connected && status.bot
                  ? `${status.bot.firstName} (ID ${status.bot.id})`
                  : 'Requires TELEGRAM_BOT_TOKEN'}
              </p>
            </div>

            <div className="bg-surface-muted border border-line-subtle rounded-xl lg:rounded-md p-3.5">
              <p className="text-[11px] font-medium uppercase tracking-wider text-ink-muted">
                Webhook Secret
              </p>
              <p
                className={`mt-1 text-sm font-semibold ${
                  status?.webhookSecretConfigured ? 'text-success' : 'text-warning'
                }`}
              >
                {status?.webhookSecretConfigured ? 'Configured' : 'Missing'}
              </p>
              <p className="mt-0.5 text-[11px] text-ink-muted">
                Verified via X-Telegram-Bot-Api-Secret-Token
              </p>
            </div>

            <div className="bg-surface-muted border border-line-subtle rounded-xl lg:rounded-md p-3.5">
              <p className="text-[11px] font-medium uppercase tracking-wider text-ink-muted">
                Allowed Chats
              </p>
              <p
                className={`mt-1 text-sm font-semibold tabular-nums ${
                  (status?.allowedChatCount ?? 0) > 0 ? 'text-ink' : 'text-warning'
                }`}
              >
                {status ? `${status.allowedChatCount} allowlisted` : '—'}
              </p>
              <p className="mt-0.5 text-[11px] text-ink-muted">
                Controlled by TELEGRAM_ALLOWED_CHAT_IDS
              </p>
            </div>
          </div>

          {status?.error && (
            <div className="bg-danger-bg border border-danger-border rounded-xl lg:rounded-md p-3.5 text-xs text-danger flex items-start gap-2.5">
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{status.error}</span>
            </div>
          )}

          {/* Setup Checklist when Secrets are Missing */}
          {(!status?.configured || !status?.webhookSecretConfigured || status.allowedChatCount === 0) && (
            <div className="bg-warning-bg border border-warning-border rounded-xl lg:rounded-md p-4 space-y-2 text-xs text-ink-secondary">
              <p className="font-semibold text-warning flex items-center gap-1.5">
                <ShieldCheck className="w-4 h-4 shrink-0" />
                <span>Configure Secrets in AI Studio Settings → Secrets</span>
              </p>
              <ol className="list-decimal list-inside space-y-1 text-ink-secondary">
                <li>
                  Create a bot with <span className="font-mono text-ink">@BotFather</span> and save its token as{' '}
                  <code className="font-mono text-ink">TELEGRAM_BOT_TOKEN</code>.
                </li>
                <li>
                  Add a strong random secret string as{' '}
                  <code className="font-mono text-ink">TELEGRAM_WEBHOOK_SECRET</code> to sign webhook deliveries.
                </li>
                <li>
                  Send <code className="font-mono text-ink">/myid</code> to your bot, then add your numeric Chat ID to{' '}
                  <code className="font-mono text-ink">TELEGRAM_ALLOWED_CHAT_IDS</code> (comma-separated).
                </li>
              </ol>
            </div>
          )}

          {/* Webhook Endpoint & Controls */}
          <div className="border-t border-line-subtle pt-4 space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div>
                <h3 className="text-xs font-semibold text-ink">Webhook Receiver Endpoint</h3>
                <p className="mt-0.5 text-[11px] text-ink-muted">
                  {status?.webhook?.url
                    ? `Active on Telegram: ${status.webhook.url}`
                    : 'Not registered on Telegram yet.'}
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => void handleRegisterWebhook()}
                  disabled={
                    busyAction !== null || !status?.configured || !status?.webhookSecretConfigured
                  }
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 min-h-[44px] lg:min-h-[36px] text-xs font-medium bg-accent hover:bg-accent-hover text-accent-fg rounded-xl lg:rounded-md disabled:opacity-50"
                >
                  <Link2 className="w-3.5 h-3.5" />
                  <span>{busyAction === 'register' ? 'Registering...' : 'Register Webhook'}</span>
                </button>
                {status?.webhook?.url && (
                  <button
                    type="button"
                    onClick={() => void handleRemoveWebhook()}
                    disabled={busyAction !== null}
                    className="inline-flex items-center gap-1.5 px-3 py-2 min-h-[44px] lg:min-h-[36px] text-xs font-medium text-danger bg-surface border border-danger-border rounded-xl lg:rounded-md hover:bg-danger-bg disabled:opacity-50"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>{busyAction === 'remove' ? 'Removing...' : 'Remove'}</span>
                  </button>
                )}
              </div>
            </div>

            <div className="flex items-center gap-2">
              <div className="flex-1 min-w-0 bg-code-bg text-code-ink rounded-lg lg:rounded px-3 py-2.5 text-xs font-mono truncate">
                POST {webhookUrlDisplay}
              </div>
              <button
                type="button"
                onClick={() => void handleCopyWebhook()}
                className="inline-flex items-center gap-1.5 px-3 py-2 min-h-[40px] lg:min-h-0 text-xs font-medium text-ink-secondary bg-surface border border-line rounded-lg lg:rounded hover:bg-surface-muted shrink-0"
              >
                {copiedUrl ? (
                  <Check className="w-3.5 h-3.5 text-success" />
                ) : (
                  <Copy className="w-3.5 h-3.5" />
                )}
                <span>{copiedUrl ? 'Copied' : 'Copy'}</span>
              </button>
            </div>

            {status?.webhook?.lastErrorMessage && (
              <p className="text-[11px] text-danger">
                Last Telegram delivery error: {status.webhook.lastErrorMessage}
              </p>
            )}
          </div>

          {/* Test Message Form */}
          <form
            onSubmit={(e) => void handleSendTest(e)}
            className="border-t border-line-subtle pt-4 space-y-3"
          >
            <div>
              <h3 className="text-xs font-semibold text-ink">Send Test Notification</h3>
              <p className="mt-0.5 text-[11px] text-ink-muted">
                Verify outbound Telegram delivery to an allowlisted chat ID.
              </p>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              <input
                type="text"
                value={chatIdInput}
                onChange={(e) => setChatIdInput(e.target.value)}
                placeholder="Numeric Chat ID (e.g. 123456789)"
                className="px-3 py-2.5 min-h-[44px] lg:min-h-[38px] text-xs font-mono bg-surface border border-line rounded-xl lg:rounded-md text-ink placeholder:text-ink-muted focus:outline-none focus:border-accent"
              />
              <input
                type="text"
                value={messageInput}
                onChange={(e) => setMessageInput(e.target.value)}
                placeholder="Test message"
                className="sm:col-span-2 px-3 py-2.5 min-h-[44px] lg:min-h-[38px] text-xs bg-surface border border-line rounded-xl lg:rounded-md text-ink placeholder:text-ink-muted focus:outline-none focus:border-accent"
              />
            </div>
            <div className="flex justify-end">
              <button
                type="submit"
                disabled={busyAction !== null || !status?.connected || !chatIdInput.trim()}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 min-h-[44px] lg:min-h-[36px] text-xs font-medium text-ink bg-surface border border-line rounded-xl lg:rounded-md hover:bg-surface-muted disabled:opacity-50"
              >
                <Send className="w-3.5 h-3.5" />
                <span>{busyAction === 'send' ? 'Sending...' : 'Send Test Message'}</span>
              </button>
            </div>
          </form>
        </div>
      </section>

      {/* Supported Slash Commands */}
      <section className="bg-surface border border-line rounded-2xl lg:rounded-md overflow-hidden">
        <div className="px-5 py-4 border-b border-line flex items-center justify-between gap-3">
          <div>
            <h3 className="text-sm font-semibold text-ink">Bot Slash Commands</h3>
            <p className="mt-0.5 text-xs text-ink-muted">
              Only free <code className="font-mono">sandbox</code> eSIMs with <code className="font-mono">SG050GB030DGLN</code> can be ordered via Telegram; paid <code className="font-mono">travel_ota</code> orders remain disabled.
            </p>
          </div>
        </div>
        <div className="divide-y divide-line-subtle">
          {(status?.commands || []).map((item) => (
            <div
              key={item.command}
              className="px-5 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-1 text-xs"
            >
              <code className="font-mono font-medium text-ink">{item.command}</code>
              <span className="text-ink-secondary">{item.description}</span>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
