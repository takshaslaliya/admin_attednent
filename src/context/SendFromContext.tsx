import { createContext, ReactNode, useContext, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Send } from 'lucide-react';
import apiClient from '../services/apiClient';
import { Account, accountName } from '../services/whatsappAccounts';
import './ConfirmationModal.css';
import './SendFrom.css';

export interface SendFromRequest {
  title: string;
  message: string;
  confirmText?: string;
  /** Number to have selected at first, when it is online. */
  preselect?: string;
  /** The number a queued send already uses. A leader may keep it even if it is not their own (Main). */
  current?: string;
  /** Resuming a paused send: how much went out, and whether it can start again from the beginning. */
  resume?: { sent: number; total: number; canRestart: boolean };
}
export interface SendFromChoice {
  /** Undefined = keep the number the server uses without a choice. */
  accountId?: string;
  restart: boolean;
}
type Ask = (request: SendFromRequest) => Promise<SendFromChoice | null>;

const Context = createContext<Ask>(async () => null);
/** Asks which connected WhatsApp number to send from. Null when cancelled. */
export const useSendFrom = () => useContext(Context);

export function SendFromProvider({ children }: { children: ReactNode }) {
  const [request, setRequest] = useState<SendFromRequest | null>(null);
  const resolver = useRef<((choice: SendFromChoice | null) => void) | null>(null);
  const ask = useRef<Ask>(next => new Promise(resolve => {
    resolver.current?.(null);
    resolver.current = resolve;
    setRequest({ ...next });
  })).current;
  const close = (choice: SendFromChoice | null) => {
    resolver.current?.(choice);
    resolver.current = null;
    setRequest(null);
  };
  return <Context.Provider value={ask}>
    {children}
    {request && createPortal(<SendFromDialog request={request} onClose={close}/>, document.body)}
  </Context.Provider>;
}

function SendFromDialog({ request, onClose }: { request: SendFromRequest; onClose: (choice: SendFromChoice | null) => void }) {
  const { current, preselect, resume } = request;
  const [accounts, setAccounts] = useState<Account[] | null>(null);
  const [error, setError] = useState('');
  const [chosen, setChosen] = useState('');
  const [restart, setRestart] = useState(false);
  const box = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let stopped = false;
    apiClient.get('/whatsapp/accounts', { skipCache: true } as any).then(res => {
      if (stopped) return;
      const list: Account[] = res.data?.data?.accounts || [];
      const online = list.filter(a => a.status === 'open');
      setAccounts(list);
      const kept = current && !list.some(a => a.id === current) ? current : undefined;
      setChosen(kept || [current, preselect].find(id => online.some(a => a.id === id)) || (online.length === 1 ? online[0].id : ''));
    }).catch((e: any) => {
      if (stopped) return;
      setAccounts([]);
      if (current) setChosen(current);
      // Not allowed to see numbers: the send still goes from its current one.
      if (!current || e.response?.status !== 403) setError(e.response?.data?.message || 'Could not load the WhatsApp numbers.');
    });
    return () => { stopped = true; };
  }, [current, preselect]);
  useEffect(() => {
    const before = document.activeElement as HTMLElement | null;
    box.current?.focus();
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(null); };
    document.addEventListener('keydown', onKey);
    return () => { document.removeEventListener('keydown', onKey); before?.focus?.(); };
  }, []);

  const listed = accounts?.some(a => a.id === chosen);
  const changed = Boolean(resume && chosen && chosen !== current);
  const option = (id: string, name: string, online: boolean, note: string) =>
    <label key={id} className="send-from-option" data-disabled={!online || undefined}>
      <input type="radio" name="send-from" value={id} checked={chosen === id} disabled={!online}
        onChange={() => { setChosen(id); setRestart(false); }}/>
      <span><b>{name}</b><small>{note}</small></span>
    </label>;

  return <div className="confirm-modal-overlay" onClick={() => onClose(null)}>
    <div className="confirm-modal-box send-from" role="dialog" aria-modal="true" aria-labelledby="send-from-title"
      tabIndex={-1} ref={box} onClick={e => e.stopPropagation()}>
      <h3 id="send-from-title" className="confirm-modal-title">{request.title}</h3>
      <p>{request.message}</p>
      <fieldset>
        <legend>Send from which WhatsApp number?</legend>
        {!accounts && <p role="status">Loading numbers…</p>}
        {current && accounts && !accounts.some(a => a.id === current) &&
          option(current, current === 'default' ? 'Main hostel number' : 'Number ' + current, true, resume ? 'Current number' : 'Default')}
        {accounts?.map(a => option(a.id, accountName(a), a.status === 'open',
          (a.status === 'open' ? 'Online' : 'Not connected') + (resume && a.id === current ? ' · current number' : '')))}
        {accounts && !error && !current && !accounts.some(a => a.status === 'open') &&
          <p role="alert">No WhatsApp number is connected. Connect one in WhatsApp Messaging first.</p>}
        {error && <p role="alert">{error}</p>}
      </fieldset>
      {changed && resume && (resume.canRestart
        ? <fieldset>
          <legend>You changed the number. Where should it start?</legend>
          <label className="send-from-option">
            <input type="radio" name="send-start" checked={!restart} onChange={() => setRestart(false)}/>
            <span><b>Continue from where it stopped</b><small>Sends only the messages still pending</small></span>
          </label>
          <label className="send-from-option">
            <input type="radio" name="send-start" checked={restart} onChange={() => setRestart(true)}/>
            <span><b>Start again from the beginning</b>
              <small>Sends to everyone{resume.sent > 0 && `. ${resume.sent} already sent will get the message twice`}</small></span>
          </label>
        </fieldset>
        : <p>This send can only continue from where it stopped.</p>)}
      <div className="confirm-modal-footer">
        <button type="button" className="confirm-btn-cancel" onClick={() => onClose(null)}>Cancel</button>
        <button type="button" className="confirm-btn-action primary" disabled={!accounts || !chosen}
          onClick={() => onClose({ accountId: listed ? chosen : undefined, restart })}>
          <Send size={15}/> {request.confirmText || 'Send'}
        </button>
      </div>
    </div>
  </div>;
}
