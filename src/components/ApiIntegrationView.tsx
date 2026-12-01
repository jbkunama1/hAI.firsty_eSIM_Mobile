import { useState } from 'react';
import { Bot, Check, Copy, Cpu, ExternalLink, Webhook } from 'lucide-react';
import {
  SANDBOX_PLAN_REFERENCE,
  TEST_API_BASE_URL,
  TOP_UP_URL,
  type FirstyErrorPayload,
  type WebhookEndpoint,
} from '../types/firsty';
import { TelegramBotCard } from './TelegramBotCard';
import { McpServerCard } from './McpServerCard';

type IntegrationSubTab = 'telegram' | 'mcp' | 'http';

interface ApiIntegrationViewProps {
  webhooks: WebhookEndpoint[];
  loading: boolean;
  error: FirstyErrorPayload | null;
}

const SNIPPETS = [
  {
    id: 'token',
    title: '1. Exchange Client Credentials for a Bearer Token (24h TTL)',
    method: 'POST',
    endpoint: `${TEST_API_BASE_URL}/auth/token`,
    code: `curl -X POST "${TEST_API_BASE_URL}/auth/token" \\
  -H "Content-Type: application/x-www-form-urlencoded" \\
  --data-urlencode "grant_type=client_credentials" \\
  --data-urlencode "client_id=$FIRSTY_CLIENT_ID" \\
  --data-urlencode "client_secret=$FIRSTY_CLIENT_SECRET"`,
  },
  {
    id: 'order-esim',
    title: '2. Order a Free Sandbox eSIM (Always Name esimVariant)',
    method: 'POST',
    endpoint: `${TEST_API_BASE_URL}/esims`,
    code: `curl -X POST "${TEST_API_BASE_URL}/esims" \\
  -H "Authorization: Bearer $ACCESS_TOKEN" \\
  -H "Content-Type: application/json" \\
  -H "X-Idempotency-Key: $(uuidgen)" \\
  -d '{
    "esimVariant": "sandbox",
    "externalProfileId": "highfish-customer-001"
  }'`,
  },
  {
    id: 'order-package',
    title: `3. Attach the 50 GB Test Package (${SANDBOX_PLAN_REFERENCE})`,
    method: 'POST',
    endpoint: `${TEST_API_BASE_URL}/profiles/{profileReference}/esims/{esimReference}/packages`,
    code: `curl -X POST "${TEST_API_BASE_URL}/profiles/$PROFILE_REF/esims/$ESIM_REF/packages" \\
  -H "Authorization: Bearer $ACCESS_TOKEN" \\
  -H "Content-Type: application/json" \\
  -H "X-Idempotency-Key: $(uuidgen)" \\
  -d '{
    "planReference": "${SANDBOX_PLAN_REFERENCE}",
    "externalTransactionId": "order-10001"
  }'`,
  },
];

const SUB_TABS: Array<{ id: IntegrationSubTab; label: string; icon: typeof Bot }> = [
  { id: 'telegram', label: 'Telegram Bot', icon: Bot },
  { id: 'mcp', label: 'MCP Server', icon: Cpu },
  { id: 'http', label: 'Firsty HTTP & Webhooks', icon: Webhook },
];

export function ApiIntegrationView({ webhooks, loading, error }: ApiIntegrationViewProps) {
  const [subTab, setSubTab] = useState<IntegrationSubTab>('telegram');
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const handleCopy = async (id: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
      setTimeout(() => setCopiedId(null), 1800);
    } catch {
      setCopiedId(null);
    }
  };

  return (
    <div className="space-y-6">
      {/* Section Switcher */}
      <div
        role="tablist"
        aria-label="Integration sections"
        className="border-b border-line flex items-center gap-1 overflow-x-auto"
      >
        {SUB_TABS.map((tab) => {
          const Icon = tab.icon;
          const active = subTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setSubTab(tab.id)}
              className={`inline-flex items-center gap-2 px-4 py-3 min-h-[44px] text-xs font-semibold border-b-2 transition-colors whitespace-nowrap shrink-0 -mb-px ${
                active
                  ? 'border-accent text-accent'
                  : 'border-transparent text-ink-secondary hover:text-ink'
              }`}
            >
              <Icon className="w-4 h-4 shrink-0" />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      {subTab === 'telegram' && <TelegramBotCard />}

      {subTab === 'mcp' && <McpServerCard />}

      {subTab === 'http' && (
        <div className="space-y-6">
          {/* Configured Webhooks */}
          <section className="bg-surface border border-line rounded-2xl lg:rounded-md overflow-hidden">
            <div className="px-5 py-4 border-b border-line flex items-center justify-between gap-4">
              <div>
                <h2 className="text-sm font-semibold text-ink">Registered Webhook Endpoints</h2>
                <p className="mt-0.5 text-xs text-ink-muted">
                  Live response from <code className="font-mono">GET /management/webhooks</code>. Add or delete endpoints inside the Admin tab.
                </p>
              </div>
              <span className="text-xs font-mono text-ink-muted tabular-nums shrink-0">
                {webhooks.length} configured
              </span>
            </div>

            {error ? (
              <div className="p-5 text-xs text-danger">
                {error.title} (HTTP {error.status}){error.detail ? ` — ${error.detail}` : ''}
              </div>
            ) : loading && webhooks.length === 0 ? (
              <div className="p-5">
                <div className="h-4 bg-surface-muted animate-pulse rounded w-1/2" />
              </div>
            ) : webhooks.length === 0 ? (
              <div className="p-5 text-xs text-ink-secondary">
                No webhook endpoints are registered on this test account yet. Open the Admin Console to create an HTTPS webhook listener.
              </div>
            ) : (
              <div className="divide-y divide-line-subtle">
                {webhooks.map((wh, idx) => (
                  <div
                    key={wh.webhookEndpointReference || idx}
                    className="px-5 py-3.5 text-xs flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                  >
                    <div className="min-w-0">
                      <p className="font-mono font-medium text-ink truncate">{wh.url || '—'}</p>
                      <p className="mt-0.5 text-ink-muted">
                        {wh.eventTypes?.length ? wh.eventTypes.join(' · ') : 'All subscribed events'}
                      </p>
                    </div>
                    <span
                      className={`font-medium whitespace-nowrap ${
                        wh.enabled === false ? 'text-ink-muted' : 'text-success'
                      }`}
                    >
                      {wh.enabled === false ? 'Disabled' : 'Enabled'}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </section>

          {/* Server-side HTTP integration guide */}
          <section className="bg-surface border border-line rounded-2xl lg:rounded-md divide-y divide-line">
            <div className="px-5 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div>
                <h2 className="text-sm font-semibold text-ink">
                  Server-Side HTTP v3 Reference (highfish AI Backend)
                </h2>
                <p className="mt-0.5 text-xs text-ink-muted">
                  All calls run from <code className="font-mono">src/server/firstyClient.ts</code> so secrets and Bearer tokens never reach the browser.
                </p>
              </div>
              <a
                href={TOP_UP_URL}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 text-xs font-medium text-accent hover:underline whitespace-nowrap"
              >
                <span>Top up credit for real eSIMs</span>
                <ExternalLink className="w-3.5 h-3.5" />
              </a>
            </div>

            {SNIPPETS.map((item) => (
              <div key={item.id} className="p-5 space-y-2.5">
                <div className="flex items-start sm:items-center justify-between gap-4">
                  <div className="min-w-0">
                    <h3 className="text-xs font-semibold text-ink">{item.title}</h3>
                    <p className="mt-0.5 font-mono text-[11px] text-ink-muted break-all">
                      {item.method} {item.endpoint}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => void handleCopy(item.id, item.code)}
                    className="inline-flex items-center gap-1.5 px-3 py-2 min-h-[40px] lg:min-h-0 text-xs font-medium text-ink-secondary bg-surface border border-line rounded-lg lg:rounded hover:bg-surface-muted whitespace-nowrap shrink-0"
                  >
                    {copiedId === item.id ? (
                      <Check className="w-3.5 h-3.5 text-success" />
                    ) : (
                      <Copy className="w-3.5 h-3.5" />
                    )}
                    <span>{copiedId === item.id ? 'Copied' : 'Copy'}</span>
                  </button>
                </div>
                <pre className="bg-code-bg text-code-ink rounded-lg lg:rounded-md p-3.5 text-xs font-mono overflow-x-auto leading-relaxed">
                  <code>{item.code}</code>
                </pre>
              </div>
            ))}
          </section>
        </div>
      )}
    </div>
  );
}

