import { useEffect, useRef, useState } from 'react';
import { ChevronDown, History, RefreshCw } from 'lucide-react';
import apiClient from '../services/apiClient';
import './MessageHistory.css';

interface Job {
  id: number; kind: string; account_id: string; created_at: string; status: string;
  total: number; sent: number; failed: number; pending: number; received: number;
  skipped: number; retryable: number; uncertain: number;
}
interface Item {
  position_no: number; label: string; phone: string; body: string; status: string;
  attempts: number; last_error?: string;
}
const labels: Record<string,string> = {
  pending:'Pending', preparing:'Preparing', running:'Running', completed:'Completed',
  skipped:'Skipped', incomplete:'Upload interrupted', failed:'Failed', unknown:'Unconfirmed',
  sending:'Sending', sent:'Sent'
};
const active = (j: Job) => ['preparing','pending','running'].includes(j.status);

export function MessageHistory({ latest }: { latest: number | null }) {
  const [jobs,setJobs] = useState<Job[]>([]);
  const [pages,setPages] = useState<number[]>([]);
  const [open,setOpen] = useState<number | null>(null);
  const [detail,setDetail] = useState<(Job & {items: Item[]}) | null>(null);
  const [error,setError] = useState('');
  const [retrying,setRetrying] = useState(false);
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

  async function retry(job: Job) {
    if (!window.confirm('Retry ' + job.retryable + ' failed messages from the original WhatsApp number?')) return;
    setRetrying(true);
    setError('');
    try {
      await apiClient.post('/whatsapp/history/' + job.id + '/retry');
      setDetail(null);
      setFailedOnly(false);
      setRefresh(n=>n+1);
    } catch (e: any) { setError(e.response?.data?.message || 'Could not queue retry.'); }
    finally { setRetrying(false); }
  }

  return <section className="wa-history" ref={box} aria-label="WhatsApp message history">
    <header><strong><History size={18}/> Message history</strong>
      <button type="button" onClick={()=>setRefresh(n=>n+1)}><RefreshCw size={14}/> Refresh</button>
    </header>
    <p>WhatsApp sends one message at a time with a 2–3 second pause. Sent means WhatsApp accepted the message.</p>
    {error && <p role="alert">{error}</p>}
    {!jobs.length && !error && <p>No sends on this page.</p>}
    {jobs.map(job=>{
      const show = open === job.id;
      const current = show && detail?.id === job.id ? detail : null;
      const j = current || job;
      return <div key={j.id} className="wa-job">
        <button type="button" className="wa-summary" aria-expanded={show} onClick={()=>{
          setOpen(show ? null : job.id); setFailedOnly(false);
        }}>
          <span><b>{j.kind === 'attendance' ? 'Attendance report' : 'WhatsApp message'} #{j.id}</b>
            <small>{new Date(j.created_at).toLocaleString()} · {j.account_id}</small></span>
          <span aria-live="polite">{j.sent}/{j.total} sent{j.failed > 0 && ' · ' + j.failed + ' failed'}</span>
          <span className="wa-state" data-state={j.status}>{j.status === 'skipped' ? 'With skips' : labels[j.status]}</span>
          <ChevronDown size={16} style={{transform:show?'rotate(180deg)':undefined}}/>
        </button>
        {show && !current && !error && <p>Loading recipients…</p>}
        {current && <div className="wa-detail">
          <progress max={j.total} value={j.sent+j.failed+j.skipped+j.uncertain}/>
          <div className="wa-actions">
            <span>{j.pending} pending · {j.sent} sent · {j.failed} failed · {j.skipped} skipped · {j.uncertain} unconfirmed</span>
            {j.failed>0 && <label><input type="checkbox" checked={failedOnly} onChange={e=>setFailedOnly(e.target.checked)}/> Failed only</label>}
            {j.status==='failed' && j.retryable>0 &&
              <button type="button" className="wa-retry" disabled={retrying} onClick={()=>retry(j)}>Retry failed only ({j.retryable})</button>}
          </div>
          {j.received<j.total && <p>{j.received} of {j.total} prepared. Sending starts only after the full upload.</p>}
          {j.failed>j.retryable && <p>Recipients without a valid message or phone need a new send after correction.</p>}
          <div className="wa-items">{current.items.filter(i=>!failedOnly || i.status==='failed').map(i=>
            <details key={i.position_no}>
              <summary><span>{i.label} · {i.phone || 'No number'}</span>
                <span className="wa-state" data-state={i.status}>{labels[i.status]}</span></summary>
              <small>{i.attempts} attempts</small>
              {i.last_error && <p role="alert">{i.last_error}</p>}
              <p className="wa-text">{i.body}</p>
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
