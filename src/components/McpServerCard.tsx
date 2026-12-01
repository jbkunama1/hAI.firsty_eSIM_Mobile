import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Check,
  Copy,
  Play,
  RefreshCw,
  ShieldCheck,
  Terminal,
} from 'lucide-react';
import { ApiClientError, callMcpJsonRpc, fetchMcpStatus } from '../lib/api';
import type { McpServerStatus, McpToolInfo } from '../types/firsty';

interface LiveMcpTool {
  name: string;
  description?: string;
  inputSchema?: Record<string, unknown>;
}

export function McpServerCard() {
  const [status, setStatus] = useState<McpServerStatus | null>(null);
  const [liveTools, setLiveTools] = useState<LiveMcpTool[] | null>(null);
  const [loading, setLoading] = useState(true);
  const [selectedToolName, setSelectedToolName] = useState<string>('firsty_get_status');
  const [argsJson, setArgsJson] = useState<string>('{}');
  const [running, setRunning] = useState(false);
  const [resultText, setResultText] = useState<string | null>(null);
  const [resultIsError, setResultIsError] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const loadMcp = useCallback(async () => {
    setLoading(true);
    try {
      const [meta, toolsListResp] = await Promise.all([
        fetchMcpStatus(),
        callMcpJsonRpc('tools/list').catch(() => null),
      ]);
      setStatus(meta);
      const parsedTools = (toolsListResp?.result as { tools?: LiveMcpTool[] } | undefined)?.tools;
      if (Array.isArray(parsedTools)) {
        setLiveTools(parsedTools);
      }
    } catch (err) {
      setResultIsError(true);
      setResultText(
        err instanceof ApiClientError ? err.message : 'Could not load MCP server status.'
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadMcp();
  }, [loadMcp]);

  const selectedToolMeta: McpToolInfo | undefined = useMemo(
    () => status?.tools.find((t) => t.name === selectedToolName),
    [status, selectedToolName]
  );

  const handleSelectTool = (tool: McpToolInfo) => {
    setSelectedToolName(tool.name);
    setArgsJson(JSON.stringify(tool.defaultArgs, null, 2));
    setResultText(null);
    setResultIsError(false);
  };

  const handleRunTool = async () => {
    setRunning(true);
    setResultText(null);
    setResultIsError(false);

    let parsedArgs: Record<string, unknown> = {};
    try {
      const trimmed = argsJson.trim();
      parsedArgs = trimmed ? (JSON.parse(trimmed) as Record<string, unknown>) : {};
      if (!parsedArgs || typeof parsedArgs !== 'object' || Array.isArray(parsedArgs)) {
        throw new Error('Arguments must be a JSON object.');
      }
    } catch (err) {
      setResultIsError(true);
      setResultText(err instanceof Error ? err.message : 'Invalid JSON arguments.');
      setRunning(false);
      return;
    }

    try {
      const resp = await callMcpJsonRpc('tools/call', {
        name: selectedToolName,
        arguments: parsedArgs,
      });

      if (resp.error) {
        setResultIsError(true);
        setResultText(JSON.stringify(resp.error, null, 2));
      } else {
        const resultObj = resp.result as
          | { isError?: boolean; content?: Array<{ type: string; text?: string }> }
          | undefined;
        setResultIsError(Boolean(resultObj?.isError));
        const firstText = resultObj?.content?.find((c) => typeof c.text === 'string')?.text;
        setResultText(firstText || JSON.stringify(resp.result, null, 2));
      }
    } catch (err) {
      setResultIsError(true);
      setResultText(err instanceof ApiClientError ? err.message : 'Failed to execute MCP tool.');
    } finally {
      setRunning(false);
    }
  };

  const endpointUrl = status?.endpointUrl || `${window.location.origin}/mcp`;

  const clientConfigSnippet = useMemo(
    () =>
      JSON.stringify(
        {
          mcpServers: {
            'highfish-firsty': {
              url: endpointUrl,
              headers: {
                Authorization: 'Bearer <YOUR_MCP_API_KEY>',
              },
            },
          },
        },
        null,
        2
      ),
    [endpointUrl]
  );

  const handleCopy = async (id: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
      setTimeout(() => setCopiedId(null), 1800);
    } catch {
      setCopiedId(null);
    }
  };

  const activeToolCount = liveTools?.length ?? status?.tools.length ?? 0;

  return (
    <div className="space-y-5">
      {/* MCP Endpoint & Client Config */}
      <section className="bg-surface border border-line rounded-2xl lg:rounded-md overflow-hidden">
        <div className="px-5 py-4 border-b border-line flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-sm font-semibold text-ink">MCP Server (Streamable HTTP)</h2>
            <p className="mt-0.5 text-xs text-ink-muted">
              Connect AI agents (Cursor, Claude Desktop, custom MCP clients) to live highfish AI Firsty tools over JSON-RPC 2.0.
            </p>
          </div>
          <button
            type="button"
            onClick={() => void loadMcp()}
            disabled={loading}
            className="inline-flex items-center gap-1.5 px-3 py-2 min-h-[40px] lg:min-h-0 text-xs font-medium text-ink-secondary bg-surface border border-line rounded-lg lg:rounded hover:bg-surface-muted disabled:opacity-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>Refresh</span>
          </button>
        </div>

        <div className="p-5 space-y-5">
          {/* Status Metrics */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="bg-surface-muted border border-line-subtle rounded-xl lg:rounded-md p-3.5">
              <p className="text-[11px] font-medium uppercase tracking-wider text-ink-muted">
                MCP Transport
              </p>
              <p className="mt-1 text-sm font-semibold text-ink">Streamable HTTP</p>
              <p className="mt-0.5 text-[11px] font-mono text-ink-muted">
                {status ? `${status.serverName} v${status.serverVersion}` : 'Checking...'}
              </p>
            </div>

            <div className="bg-surface-muted border border-line-subtle rounded-xl lg:rounded-md p-3.5">
              <p className="text-[11px] font-medium uppercase tracking-wider text-ink-muted">
                External API Key
              </p>
              <p
                className={`mt-1 text-sm font-semibold ${
                  status?.apiKeyConfigured ? 'text-success' : 'text-warning'
                }`}
              >
                {status?.apiKeyConfigured ? 'MCP_API_KEY active' : 'MCP_API_KEY not set'}
              </p>
              <p className="mt-0.5 text-[11px] text-ink-muted">
                In-app explorer uses your active session token
              </p>
            </div>

            <div className="bg-surface-muted border border-line-subtle rounded-xl lg:rounded-md p-3.5">
              <p className="text-[11px] font-medium uppercase tracking-wider text-ink-muted">
                Registered Tools
              </p>
              <p className="mt-1 text-sm font-semibold text-ink tabular-nums">
                {activeToolCount} live tools
              </p>
              <p className="mt-0.5 text-[11px] text-ink-muted">
                {liveTools ? 'Verified via live tools/list' : 'Sandbox-safe write guards active'}
              </p>
            </div>
          </div>

          {!status?.apiKeyConfigured && (
            <div className="bg-warning-bg border border-warning-border rounded-xl lg:rounded-md p-4 text-xs text-ink-secondary flex items-start gap-2.5">
              <ShieldCheck className="w-4 h-4 text-warning shrink-0 mt-0.5" />
              <div>
                <p className="font-semibold text-warning">
                  Set MCP_API_KEY for external MCP clients
                </p>
                <p className="mt-0.5">
                  Add a strong random secret named <code className="font-mono text-ink">MCP_API_KEY</code> in AI Studio Settings → Secrets so external clients can authenticate via <code className="font-mono text-ink">Authorization: Bearer &lt;MCP_API_KEY&gt;</code>. You can already test all tools below using your current site session.
                </p>
              </div>
            </div>
          )}

          {/* Endpoint URL */}
          <div className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-xs font-semibold text-ink">MCP Endpoint URL</h3>
              <button
                type="button"
                onClick={() => void handleCopy('endpoint', endpointUrl)}
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-ink-secondary bg-surface border border-line rounded-lg lg:rounded hover:bg-surface-muted"
              >
                {copiedId === 'endpoint' ? (
                  <Check className="w-3.5 h-3.5 text-success" />
                ) : (
                  <Copy className="w-3.5 h-3.5" />
                )}
                <span>{copiedId === 'endpoint' ? 'Copied' : 'Copy URL'}</span>
              </button>
            </div>
            <div className="bg-code-bg text-code-ink rounded-lg lg:rounded px-3 py-2.5 text-xs font-mono break-all">
              POST {endpointUrl}
            </div>
          </div>

          {/* Client Config JSON */}
          <div className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-xs font-semibold text-ink">
                MCP Client Configuration (Cursor / Claude Desktop / Remote MCP)
              </h3>
              <button
                type="button"
                onClick={() => void handleCopy('config', clientConfigSnippet)}
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-ink-secondary bg-surface border border-line rounded-lg lg:rounded hover:bg-surface-muted"
              >
                {copiedId === 'config' ? (
                  <Check className="w-3.5 h-3.5 text-success" />
                ) : (
                  <Copy className="w-3.5 h-3.5" />
                )}
                <span>{copiedId === 'config' ? 'Copied' : 'Copy JSON'}</span>
              </button>
            </div>
            <pre className="bg-code-bg text-code-ink rounded-lg lg:rounded-md p-3.5 text-xs font-mono overflow-x-auto leading-relaxed">
              <code>{clientConfigSnippet}</code>
            </pre>
          </div>
        </div>
      </section>

      {/* Interactive Live MCP Tool Explorer */}
      <section className="bg-surface border border-line rounded-2xl lg:rounded-md overflow-hidden">
        <div className="px-5 py-4 border-b border-line flex items-center justify-between gap-3">
          <div>
            <h3 className="text-sm font-semibold text-ink flex items-center gap-2">
              <Terminal className="w-4 h-4 text-accent" />
              <span>Live MCP Tool Explorer</span>
            </h3>
            <p className="mt-0.5 text-xs text-ink-muted">
              Invoke any registered tool directly through <code className="font-mono">POST /mcp</code> (JSON-RPC <code className="font-mono">tools/call</code>).
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 divide-y lg:divide-y-0 lg:divide-x divide-line">
          {/* Tool List */}
          <div className="lg:col-span-5 divide-y divide-line-subtle max-h-[460px] overflow-y-auto">
            {(status?.tools || []).map((tool) => {
              const isSelected = tool.name === selectedToolName;
              return (
                <button
                  key={tool.name}
                  type="button"
                  onClick={() => handleSelectTool(tool)}
                  className={`w-full text-left px-4 py-3.5 min-h-[52px] transition-colors ${
                    isSelected
                      ? 'bg-accent-soft text-ink'
                      : 'bg-surface hover:bg-surface-muted text-ink-secondary'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-xs font-semibold text-ink break-all">
                      {tool.name}
                    </span>
                    <span
                      className={`text-[10px] font-medium uppercase tracking-wider shrink-0 ${
                        tool.readOnly ? 'text-ink-muted' : 'text-warning'
                      }`}
                    >
                      {tool.readOnly ? 'Read' : 'Sandbox Write'}
                    </span>
                  </div>
                  <p className="mt-1 text-[11px] text-ink-muted line-clamp-2">{tool.description}</p>
                </button>
              );
            })}
          </div>

          {/* Tool Runner */}
          <div className="lg:col-span-7 p-5 space-y-4">
            {selectedToolMeta && (
              <div>
                <h4 className="text-xs font-semibold text-ink font-mono">
                  {selectedToolMeta.name}
                </h4>
                <p className="mt-1 text-xs text-ink-secondary">{selectedToolMeta.description}</p>
              </div>
            )}

            {selectedToolMeta && !selectedToolMeta.readOnly && (
              <div className="bg-warning-bg border border-warning-border rounded-xl lg:rounded-md p-3 text-xs text-warning flex items-start gap-2">
                <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>
                  This write tool operates strictly on free <code className="font-mono">sandbox</code> eSIMs (which do not work on phones) and counts toward your 25-eSIM test quota. Paid <code className="font-mono">travel_ota</code> orders are disabled via MCP.
                </span>
              </div>
            )}

            <div className="space-y-1.5">
              <label
                htmlFor="mcp-tool-args"
                className="block text-[11px] font-medium uppercase tracking-wider text-ink-muted"
              >
                JSON Arguments
              </label>
              <textarea
                id="mcp-tool-args"
                rows={5}
                value={argsJson}
                onChange={(e) => setArgsJson(e.target.value)}
                spellCheck={false}
                className="w-full px-3 py-2.5 text-xs font-mono bg-code-bg text-code-ink border border-line rounded-xl lg:rounded-md focus:outline-none focus:border-accent"
              />
            </div>

            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => void handleRunTool()}
                disabled={running || !selectedToolName}
                className="inline-flex items-center gap-1.5 px-4 py-2.5 min-h-[44px] lg:min-h-[38px] text-xs font-medium bg-accent hover:bg-accent-hover text-accent-fg rounded-xl lg:rounded-md disabled:opacity-50"
              >
                <Play className="w-3.5 h-3.5" />
                <span>{running ? 'Running...' : 'Run Tool via /mcp'}</span>
              </button>
            </div>

            {resultText !== null && (
              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <span
                    className={`text-[11px] font-semibold uppercase tracking-wider ${
                      resultIsError ? 'text-danger' : 'text-success'
                    }`}
                  >
                    {resultIsError ? 'Tool Error Response' : 'Live JSON-RPC Result'}
                  </span>
                  <button
                    type="button"
                    onClick={() => void handleCopy('result', resultText)}
                    className="inline-flex items-center gap-1 text-[11px] text-ink-muted hover:text-ink"
                  >
                    {copiedId === 'result' ? (
                      <Check className="w-3 h-3 text-success" />
                    ) : (
                      <Copy className="w-3 h-3" />
                    )}
                    <span>{copiedId === 'result' ? 'Copied' : 'Copy'}</span>
                  </button>
                </div>
                <pre
                  className={`rounded-xl lg:rounded-md p-3.5 text-xs font-mono overflow-x-auto max-h-[320px] leading-relaxed border ${
                    resultIsError
                      ? 'bg-danger-bg text-danger border-danger-border'
                      : 'bg-code-bg text-code-ink border-line'
                  }`}
                >
                  <code>{resultText}</code>
                </pre>
              </div>
            )}
          </div>
        </div>
      </section>
    </div>
  );
}
