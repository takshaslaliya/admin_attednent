import { useEffect, useRef, useState } from 'react';
import { ChevronDown, History, Pause, Play, RefreshCw } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { ResendReports } from '../services/resendReports';
import { useSendFrom } from '../context/SendFromContext';
import { accountName } from '../services/whatsappAccounts';
import { useNumbers } from './WhatsAppAccounts';
import apiClient from '../services/apiClient';
import './MessageHistory.css';

interface Job {
  id: number; kind: string; account_id: string; created_at: string; status: string;
  total: number; sent: number; failed: number; pending: number; received: number;
  skipped: number; retryable: number; uncertain: number;
  can_restart: boolean;
}
interface Item {
  position_no: number; label: string; phone: string; body: string; status: string;
  attempts: number; last_error?: string; account_id?: string | null;
  can_retry?: boolean;
  report?: { student_id: number; recipient: string; session_type: string; start_date: string; end_date: string } | null;
}
/** Failed reports that never got a picture or text: they have to be made again. Grouped by who gets them. */
function reportsToRemake(job: Job, items: Item[]): ResendReports[] {
  const known = items.find(i=>i.report)?.report;
  if (job.kind !== 'attendance' || !known) return [];
  return (['parent','student'] as const).map(recipient => ({
    recipient, session_type: known.session_type, start_date: known.start_date, end_date: known.end_date,
    students: items.filter(i=>i.status==='failed' && i.phone && i.can_retry === false && i.label.endsWith(' · ' + recipient))
      .map(i=>({ id: i.report?.student_id, name: i.label.slice(0,-(' · ' + recipient).length), phone: i.phone }))
  })).filter(g=>g.students.length);
}
const labels: Record<string,string> = {
  pending:'Pending', preparing:'Preparing', running:'Running', paused:'Paused', completed:'Completed',
  skipped:'Skipped', incomplete:'Upload interrupted', failed:'Failed', unknown:'Unconfirmed',
  sending:'Sending', sent:'Sent'
};
const kinds: Record<string,string> = { attendance:'Attendance report', alert:'Session alert' };
const nameOf = (j: Job) => (kinds[j.kind] || 'WhatsApp message') + ' #' + j.id;
// Right after a pause the last message may still be going out.
const active = (j: Job & {items?: Item[]}) => ['preparing','pending','running'].includes(j.status) ||
  Boolean(j.items?.some(i=>i.status==='sending'));

export function MessageHistory({ latest }: { latest: number | null }) {
  const [jobs,setJobs] = useState<Job[]>([]);
  const [pages,setPages] = useState<number[]>([]);
  const [open,setOpen] = useState<number | null>(null);
  const [detail,setDetail] = useState<(Job & {items: Item[]}) | null>(null);
  const [error,setError] = useState('');
  const [busy,setBusy] = useState(false);
  const [actionError,setActionError] = useState('');
  const navigate = useNavigate();
  const askSender = useSendFrom();
  const {data:{accounts}} = useNumbers();
  const numberName = (id: string) => {
    const a = accounts.find(n=>n.id===id);
    return a ? accountName(a) : id === 'default' ? 'Main' : id;
  };
  const [refresh,setRefresh] = useState(0);
  const [failedOnly,setFailedOnly] = useState(false);
  const box = useRef<HTMLElement>(null);
  useEffect(() => {
    if (!latest) return;
    setOpen(latest);
    setPages([]);
    setFailedOnly(false);
    box.current?.scrollIntoView({behavior:'smooth',block:'start'});
  },[latest]);
  useEffect(() => {
    let stopped = false;
    let timer: ReturnType<typeof setTimeout>;
    setDetail(null);
    async function poll() {
      try {
        const [list,selected] = await Promise.all([
          apiClient.get('/whatsapp/history',{skipCache:true,params:{before:pages[pages.length-1]}}),
          open ? apiClient.get('/whatsapp/history/' + open,{skipCache:true}) : null
        ]);
        if (stopped) return;
        const rows: Job[] = list.data.data;
        setJobs(rows);
        setDetail(selected?.data.data || null);
        setError('');
        if (rows.some(active) || (selected && active(selected.data.data))) timer = setTimeout(poll,4000);
      } catch {
        if (!stopped) setError('Could not update history. Refresh to try again.');
      }
    }
    void poll();
    return () => { stopped = true; clearTimeout(timer); };
  },[open,pages,refresh]);

  async function act(job: Job, action: 'pause' | 'resume' | 'retry', body?: object) {
    setBusy(true);
    setError('');
    let failure = '';
    try {
      await apiClient.post('/whatsapp/history/' + job.id + '/' + action, body);
      if (action === 'retry') setFailedOnly(false);
    } catch (e: any) { failure = e.response?.data?.message || 'Could not ' + action + ' this send.'; }
    setBusy(false);
    setActionError(failure);
    setRefresh(n=>n+1);
  }
  async function resume(job: Job) {
    const picked = await askSender({
      title: 'Resume ' + nameOf(job), confirmText: 'Resume', current: job.account_id,
      message: job.sent + ' of ' + job.total + ' sent, ' + job.pending + ' still pending. Keep the same number or change it.',
      resume: { sent: job.sent, total: job.total, canRestart: job.can_restart }
    });
    if (picked) await act(job,'resume',picked);
  }
  async function retry(job: Job) {
    const picked = await askSender({
      title: 'Send failed messages again', confirmText: 'Send again to ' + job.retryable, current: job.account_id,
      message: 'Only the ' + job.retryable + ' failed messages of ' + nameOf(job) + ' are sent again.'
    });
    if (picked) await act(job,'retry',{accountId:picked.accountId});
  }

  return <section className="wa-history" ref={box} aria-label="WhatsApp message history">
    <header><strong><History size={18}/> Message history</strong>
      <button type="button" onClick={()=>{setActionError('');setRefresh(n=>n+1);}}><RefreshCw size={14}/> Refresh</button>
    </header>
    <p>WhatsApp sends one message at a time with a 2–3 second pause. Sent means WhatsApp accepted the message. Pause a send to stop it or change the number.</p>
    {actionError && <p role="alert">{actionError}</p>}
    {error && <p role="alert">{error}</p>}
    {!jobs.length && !error && <p>No sends on this page.</p>}
    {jobs.map(job=>{
      const show = open === job.id;
      const current = show && detail?.id === job.id ? detail : null;
      const j = current || job;
      const remake = current && j.received===j.total ? reportsToRemake(j,current.items) : [];
      const remakeCount = remake.reduce((n,g)=>n+g.students.length,0);
      return <div key={j.id} className="wa-job">
        <div className="wa-line">
        <button type="button" className="wa-summary" aria-expanded={show} onClick={()=>{
          setOpen(show ? null : job.id); setFailedOnly(false);
        }}>
          <span><b>{nameOf(j)}</b>
            <small>{new Date(j.created_at).toLocaleString()} · {numberName(j.account_id)}</small></span>
          <span aria-live="polite">{j.sent}/{j.total} sent{j.failed > 0 && ' · ' + j.failed + ' failed'}</span>
          <span className="wa-state" data-state={j.status}>{j.status === 'skipped' ? 'With skips' : labels[j.status]}</span>
          <ChevronDown size={16} style={{transform:show?'rotate(180deg)':undefined}}/>
        </button>
        {['pending','running'].includes(j.status) &&
          <button type="button" disabled={busy} aria-label={'Pause ' + nameOf(j)} onClick={()=>act(j,'pause')}><Pause size={14}/> Pause</button>}
        {j.status==='paused' &&
          <button type="button" className="wa-retry" disabled={busy} aria-label={'Resume or change number of ' + nameOf(j)} onClick={()=>resume(j)}><Play size={14}/> Resume / change number</button>}
        </div>
        {show && !current && !error && <p>Loading recipients…</p>}
        {current && <div className="wa-detail">
          <progress max={j.total} value={j.sent+j.failed+j.skipped+j.uncertain}/>
          <div className="wa-actions">
            <span>{j.pending} pending · {j.sent} sent · {j.failed} failed · {j.skipped} skipped · {j.uncertain} unconfirmed</span>
            {j.failed>0 && <label><input type="checkbox" checked={failedOnly} onChange={e=>setFailedOnly(e.target.checked)}/> Failed only</label>}
            {j.status==='failed' && j.retryable>0 &&
              <button type="button" className="wa-retry" disabled={busy} onClick={()=>retry(j)}><RefreshCw size={14}/> Send again ({j.retryable})</button>}
            {j.status==='failed' && remake.map(g=>
              <button key={g.recipient} type="button" className="wa-retry" disabled={busy}
                onClick={()=>navigate('/attendance-reports',{state:{resend:g}})}><RefreshCw size={14}/> Send again to {g.students.length} {g.recipient}{g.students.length>1 && 's'}</button>)}
          </div>
          {j.received<j.total && <p>{j.received} of {j.total} prepared. Sending starts only after the full upload.</p>}
          {remakeCount>0 && <p>{remakeCount} {remakeCount>1 ? 'reports have' : 'report has'} no image. Send again opens Attendance Reports with {remakeCount>1 ? 'these students' : 'this student'} selected, so you can check and send.</p>}
          {j.failed>j.retryable+remakeCount && <p>Recipients without a valid message or phone need a new send after correction.</p>}
          <div className="wa-items">{current.items.filter(i=>!failedOnly || i.status==='failed').map(i=>
            <details key={i.position_no}>
              <summary><span>{i.label} · {i.phone || 'No number'}</span>
                <span className="wa-state" data-state={i.status}>{labels[i.status]}</span></summary>
              <small>{i.attempts} attempts{i.account_id && ' · from ' + numberName(i.account_id)}</small>
              {i.last_error && <p role="alert">{i.last_error}</p>}
              <p className="wa-text">{i.body || (i.phone && !i.last_error ? 'Image only, no text' : '')}</p>
            </details>)}</div>
        </div>}
      </div>;
    })}
    {(pages.length>0 || jobs.length===20) && <footer>
      <button type="button" disabled={!pages.length} onClick={()=>{setPages(p=>p.slice(0,-1));setOpen(null);}}>Newer</button>
      <button type="button" disabled={jobs.length<20} onClick={()=>{setPages(p=>[...p,jobs[jobs.length-1].id]);setOpen(null);}}>Older</button>
    </footer>}
  </section>;
}
