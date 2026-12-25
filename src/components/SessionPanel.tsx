import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { CLEARTEXT_WARNING, isCleartextRemoteUrl } from '../services/cleartext';
import { Note, Segmented, TermButton, TermInput, Toolbar, cn } from '../ui/primitives';
import { Empty, GutterMark, ListHead } from '../ui/panel-parts';
import { useHotkeys } from '../ui/keys';
import { RecordedSeries, SessionClient, SessionRow, sessionRowInfo, summarizeReport } from '../services/sessionClient';
import { RideSummary, useRideSummary } from './RideSummary';
import { HealthWindows } from './HealthWindows';
import { BringupCheck } from './BringupCheck';
import {
  SessionFilter,
  SessionSort,
  defaultSessionFilter,
  filterSessions,
  loadSessionFilter,
  saveSessionFilter,
  sessionStatuses,
} from '../services/sessionFilter';

interface SessionPanelProps {
  /** Shared with the WS live token (same sessionStorage key, owned by App). */
  token: string;
  onTokenChange: (token: string) => void;
  serverUrl: string;
  onServerUrlChange: (url: string) => void;
  /** Hands the fetched series to App: 'replay' = play from the start, 'all' = push everything at once. */
  onLoad: (series: RecordedSeries[], mode: 'replay' | 'all', sessionId: string) => void;
  /** Reports the selected/opened session so the Track view can use it. */
  onSelect?: (id: string | null) => void;
  selectedSessionId?: string | null;
  /** Last replay sample of the selected session in ms on the `/series` t0 axis, when E has it. */
  sessionEndMs?: number | null;
}

/** Browser for recorded vehicle-server sessions (read-only HTTP, token in the Authorization header only). */
export const SessionPanel: React.FC<SessionPanelProps> = ({ token, onTokenChange, serverUrl, onServerUrlChange, onLoad, onSelect, selectedSessionId, sessionEndMs }) => {
  const [sessions, setSessions] = useState<SessionRow[]>([]);
  const [localSelected, setLocalSelected] = useState<string | null>(null);
  const selected = selectedSessionId !== undefined ? selectedSessionId : localSelected;
  const rideSummary = useRideSummary(token, serverUrl, selected);
  const [reportNonce, setReportNonce] = useState(0);
  const [reportState, setReportState] = useState<{ key: string; report: unknown; error: string | null } | null>(null);
  const [status, setStatus] = useState<string>('');
  const [requestError, setError] = useState<string | null>(null);
  const [requestBusy, setBusy] = useState<boolean>(false);
  const [filter, setFilter] = useState<SessionFilter>(() => loadSessionFilter());

  useEffect(() => {
    saveSessionFilter(filter);
  }, [filter]);

  // Editing the URL/token inputs must not fetch: the effect reads the latest values from here.
  const connection = useRef({ serverUrl, token });
  useEffect(() => {
    connection.current = { serverUrl, token };
  }, [serverUrl, token]);

  // The report follows the selection, also when it was made in another view. An answer that is
  // no longer for the selected session is dropped, so a slow one never shows under another id.
  const reportKey = selected && serverUrl.trim() ? `${reportNonce}:${selected}` : null;
  useEffect(() => {
    if (!selected || !reportKey) return;
    let cancelled = false;
    new SessionClient(connection.current.serverUrl, connection.current.token)
      .getReport(selected)
      .then((report) => {
        if (!cancelled) setReportState({ key: reportKey, report, error: null });
      })
      .catch((e: unknown) => {
        if (!cancelled) setReportState({ key: reportKey, report: null, error: e instanceof Error ? e.message : 'Request failed.' });
      });
    return () => {
      cancelled = true;
    };
  }, [selected, reportKey]);
  const currentReport = reportState && reportState.key === reportKey ? reportState : null;
  const report = currentReport?.report ?? null;
  const error = requestError ?? currentReport?.error ?? null;
  const busy = requestBusy || (reportKey !== null && currentReport === null);

  const client = useMemo(() => new SessionClient(serverUrl, token), [serverUrl, token]);
  const reportRows = useMemo(() => (report === null ? null : summarizeReport(report)), [report]);
  const visible = useMemo(() => filterSessions(sessions, filter), [sessions, filter]);
  const statuses = useMemo(() => sessionStatuses(sessions, filter.statuses), [sessions, filter.statuses]);

  const run = useCallback(async (fn: () => Promise<void>) => {
    setBusy(true);
    setError(null);
    try {
      await fn();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Request failed.');
    } finally {
      setBusy(false);
    }
  }, []);

  const refresh = () =>
    run(async () => {
      const { rows, rejected } = await client.listSessionsChecked();
      setSessions(rows);
      setStatus(`${rows.length} session${rows.length === 1 ? '' : 's'} on the server.${rejected > 0 ? ` ${rejected} malformed entr${rejected === 1 ? 'y' : 'ies'} dropped.` : ''}`);
    });

  const select = (id: string) => {
    setLocalSelected(id);
    onSelect?.(id);
    setError(null);
    setReportNonce((value) => value + 1);
  };

  const open = (mode: 'replay' | 'all') => {
    if (!selected) return;
    onSelect?.(selected);
    void run(async () => {
      const res = await client.getSeries(selected);
      if (res.series.length === 0) {
        setStatus('The session has no usable series.');
        return;
      }
      onLoad(res.series, mode, selected);
      const pts = res.series.reduce((n, s) => n + s.v.length, 0);
      const dropped = res.rejected > 0 ? ` ${res.rejected} malformed series dropped.` : '';
      setStatus(
        (mode === 'replay'
          ? `Opened ${selected}: ${res.series.length} series, ${pts.toLocaleString()} samples, ready to replay (space).`
          : `Loaded ${selected}: ${res.series.length} series, ${pts.toLocaleString()} samples, all at once.`) + dropped
      );
    });
  };

  const toggleStatus = (status: string) =>
    setFilter((prev) => ({
      ...prev,
      statuses: prev.statuses.includes(status) ? prev.statuses.filter((value) => value !== status) : [...prev.statuses, status],
    }));

  const move = (delta: number) => {
    if (visible.length === 0) return;
    const i = visible.findIndex((s) => s.session_id === selected);
    // Nothing selected (or filtered out): the first key press lands on the first row.
    const next = visible[i < 0 ? 0 : Math.max(0, Math.min(visible.length - 1, i + delta))];
    select(next.session_id);
  };
  useHotkeys({ j: () => move(1), k: () => move(-1), r: () => void refresh() });

  return (
    <div className="flex h-full select-none flex-col bg-term-bg">
      <Toolbar>
        <TermInput value={serverUrl} onChange={(e) => onServerUrlChange(e.target.value)} aria-label="vehicle-server URL" spellCheck={false} className="w-64" />
        {isCleartextRemoteUrl(serverUrl) ? <span className="text-term-amber" role="alert" title={CLEARTEXT_WARNING}>! cleartext</span> : null}
        <TermInput
          type="password"
          value={token}
          onChange={(e) => onTokenChange(e.target.value)}
          placeholder="token"
          aria-label="vehicle-server API token"
          autoComplete="off"
          className="w-32 min-w-0"
        />
        <TermButton hotkey="R" boxed onClick={() => void refresh()} disabled={busy} title="Fetch the session list">
          Refresh
        </TermButton>
        <span className="ml-auto text-term-dim">{busy ? 'working...' : 'read-only HTTP, token in the Authorization header only'}</span>
      </Toolbar>

      {error && (
        <div role="alert" className="shrink-0 border-b border-term-rule bg-term-redBg px-[14px] leading-[24px] text-term-red">
          ■ {error}
        </div>
      )}
      {status && !error && <div className="shrink-0 border-b border-term-rule px-[14px] leading-[24px] text-term-fg">{status}</div>}

      <div className="flex min-h-0 flex-1 overflow-hidden">
        <nav aria-label="Sessions" className="flex w-[420px] shrink-0 flex-col overflow-y-auto border-r border-term-rule bg-term-raise">
          <ListHead aside={visible.length === sessions.length ? `${sessions.length}` : `${visible.length}/${sessions.length}`}>recorded sessions</ListHead>
          <div className="flex shrink-0 flex-col gap-1 border-b border-term-rule px-[6px] py-[6px]">
            <TermInput
              filter
              hotkey="/"
              value={filter.text}
              onChange={(e) => setFilter((prev) => ({ ...prev, text: e.target.value }))}
              placeholder="filter session id"
              aria-label="Filter sessions by id"
              spellCheck={false}
              className="w-full min-w-0"
              wrapClassName="w-full"
            />
            {statuses.length > 0 && (
              <div className="flex flex-wrap items-center gap-1" aria-label="Filter by status">
                {statuses.map((status) => (
                  <TermButton
                    key={status}
                    toggled={filter.statuses.includes(status)}
                    onClick={() => toggleStatus(status)}
                    title={`Show only ${status} sessions`}
                  >
                    {status}
                  </TermButton>
                ))}
              </div>
            )}
            <div className="flex flex-wrap items-center gap-1">
              <TermInput
                type="date"
                value={filter.from}
                onChange={(e) => setFilter((prev) => ({ ...prev, from: e.target.value }))}
                aria-label="Created from (UTC)"
                className="w-[136px] min-w-0"
              />
              <span className="text-term-dim">–</span>
              <TermInput
                type="date"
                value={filter.to}
                onChange={(e) => setFilter((prev) => ({ ...prev, to: e.target.value }))}
                aria-label="Created to (UTC)"
                className="w-[136px] min-w-0"
              />
              <Segmented<SessionSort>
                label="Sort sessions"
                value={filter.sort}
                onChange={(sort) => setFilter((prev) => ({ ...prev, sort }))}
                options={[
                  { value: 'newest', label: 'newest' },
                  { value: 'loss', label: 'loss' },
                ]}
              />
              {(filter.text !== '' || filter.statuses.length > 0 || filter.from !== '' || filter.to !== '') && (
                <TermButton onClick={() => setFilter(defaultSessionFilter())}>clear</TermButton>
              )}
            </div>
          </div>
          {sessions.length === 0 && <Empty>No sessions loaded. Enter the URL and token, then Refresh.</Empty>}
          {sessions.length > 0 && visible.length === 0 && <Empty>No sessions match the filter.</Empty>}
          {visible.map((s) => {
            const on = s.session_id === selected;
            return (
              <button
                key={s.session_id}
                type="button"
                onClick={() => select(s.session_id)}
                aria-current={on}
                className={cn('flex w-full items-baseline gap-[1ch] whitespace-nowrap border-b border-term-rule px-[6px] py-[3px] text-left', on ? 'bg-term-row' : 'hover:bg-term-row')}
              >
                <GutterMark cursor={on} />
                <span className={cn('min-w-0 truncate', on ? 'text-term-hi' : 'text-term-fg')}>{s.session_id}</span>
                <span className="ml-auto truncate text-term-faint">{sessionRowInfo(s)}</span>
              </button>
            );
          })}
        </nav>

        <div className="min-w-0 flex-1 overflow-auto">
          {selected ? (
            <>
              <div className="border-b border-term-rule px-[14px] pb-2 pt-[10px]">
                <div className="font-semibold text-term-hi">{selected}</div>
                <div className="mt-2 flex items-center gap-1">
                  <TermButton boxed onClick={() => open('replay')} disabled={busy} title="Fetch all series (max 2000 points each) and replay from the start">
                    Open
                  </TermButton>
                  <TermButton onClick={() => open('all')} disabled={busy} title="Fetch all series and push every sample at once for static inspection in the oscilloscope">
                    Load all
                  </TermButton>
                </div>
                <Note className="mt-1 text-term-faint">Open replays through the transport below; Oscilloscope (O) and Cluster (F) show the values as it advances.</Note>
              </div>
              <ListHead>report summary</ListHead>
              {reportRows === null ? (
                <Empty>{busy ? 'Loading report...' : 'No report.'}</Empty>
              ) : reportRows.length === 0 ? (
                <Empty>The report has no scalar fields to summarise.</Empty>
              ) : (
                <dl className="px-[14px] py-2">
                  {reportRows.map((r) => (
                    <div key={r.key} className="flex gap-[2ch]">
                      <dt className="w-[28ch] shrink-0 truncate text-term-dim">{r.key}</dt>
                      <dd className="min-w-0 truncate text-term-fg">{r.value}</dd>
                    </div>
                  ))}
                </dl>
              )}
              <ListHead>bring-up check</ListHead>
              <BringupCheck token={token} serverUrl={serverUrl} sessionId={selected} />
              <ListHead>ride summary</ListHead>
              <RideSummary serverUrl={serverUrl} sessionId={selected} state={rideSummary.state} onRetry={rideSummary.retry} />
              <ListHead>health windows</ListHead>
              <HealthWindows serverUrl={serverUrl} sessionId={selected} report={report} reportLoading={reportKey !== null && currentReport === null} summary={rideSummary.state} sessionEndMs={sessionEndMs} />
            </>
          ) : (
            <Empty>Select a session.</Empty>
          )}
        </div>
      </div>
    </div>
  );
};
