import {useCallback, useEffect, useRef, useState} from 'react';
import {QRCodeSVG} from 'qrcode.react';
import {useAuth} from '../context/AuthContext';
import api from '../services/apiClient';
import {Account, Directory, Purpose, accountName, defaultWarning, permissions, purposes, selectedAccount, wishResult} from '../services/whatsappAccounts';
import {useSendFrom} from '../context/SendFromContext';
import {useCustomDialog} from '../context/ConfirmContext';
import './WhatsAppAccounts.css';

const path = '/whatsapp/accounts';
const errorText = (e:any) => e.response?.data?.message || e.message || 'Request failed';
const checked = (response:any) => {
  if (!response.data?.success) throw new Error(response.data?.message || 'WhatsApp request failed');
  return response.data;
};

export function useNumbers() {
  const {admin} = useAuth();
  const rights = permissions(admin?.role);
  const [data,setData] = useState<Directory>({accounts:[], defaults:null});
  const [error,setError] = useState('');
  const [ready,setReady] = useState(false);
  const sequence = useRef(0);
  const refresh = useCallback(async () => {
    const seq = ++sequence.current;
    try {
      const next = checked(await api.get(path,{skipCache:true})).data;
      if (!Array.isArray(next?.accounts)) throw new Error('Invalid WhatsApp account list');
      if (seq === sequence.current) {
        setData(next);
        setReady(true);
        setError('');
      }
    } catch(e) {
      if (seq === sequence.current) {setError(errorText(e));setReady(false);}
    }
  },[]);
  useEffect(()=>{
    setData({accounts:[], defaults:null});
    setReady(false);
    refresh();
    window.addEventListener('focus',refresh);
    return ()=>{sequence.current++;window.removeEventListener('focus',refresh)};
  },[refresh,admin?.id,admin?.role]);
  useEffect(()=>{
    if (!ready || !data.accounts.some(a=>['connecting','pairing','qr'].includes(a.status))) return;
    const timer = window.setTimeout(refresh,3000);
    return ()=>window.clearTimeout(timer);
  },[data,ready,refresh]);
  return {...rights,data,refresh,error,ready};
}
type Numbers = ReturnType<typeof useNumbers>;

export function Sender({numbers,purpose,value,onChange,disabled}:{
  numbers:Numbers;purpose?:Purpose;value:string;onChange:(id:string)=>void;disabled?:boolean
}) {
  const {data,personal,ready} = numbers;
  const active = selectedAccount(data,personal,purpose,value);
  return <label className="wa-sender">Send from
    <select disabled={disabled || !ready || personal || !data.accounts.length}
      value={active?.id || ''} onChange={e=>onChange(e.target.value)}>
      {!active && <option value="" disabled>{value?'Choose another number':'No number available'}</option>}
      {data.accounts.map(a=><option key={a.id} value={a.id}>{accountName(a)} · {a.status==='open'?'Online':a.status}</option>)}
    </select>
  </label>;
}

function Wishes({numbers,purpose}:{numbers:Numbers;purpose:Purpose}) {
  const askSender=useSendFrom();
  const dialog=useCustomDialog();
  const [choice,choose]=useState('');
  const [busy,setBusy]=useState(false);
  const [notice,setNotice]=useState<{warning:boolean;text:string}>();
  const {data,personal,refresh,ready}=numbers;
  const account=selectedAccount(data,personal,purpose,choice);
  const scheduled=selectedAccount(data,personal,purpose);
  const title=purpose==='birthday'?'Birthday':'Anniversary';
  async function send(test:boolean) {
    if (!account || account.status!=='open' || !ready || busy) return;
    const phone=test?(await dialog.prompt({title:'Test '+purpose+' wish',message:'Test recipient with country code',placeholder:'e.g. 919876543210',confirmText:'Send test'}))?.replace(/[+\s-]/g,''):undefined;
    if(test && !phone) return;
    if(phone && !/^\d{8,15}$/.test(phone)) return setNotice({warning:true,text:'Enter a phone number with country code.'});
    let accountId=account.id;
    if(!test) {
      const picked=await askSender({title:'Send '+title+' wishes',preselect:account.id,confirmText:'Send all',
        message:'Today’s '+purpose+' wishes go to all eligible recipients. This sends real WhatsApp messages.'});
      if(!picked) return;
      accountId=picked.accountId || accountId;
    }
    setBusy(true);setNotice(undefined);
    try {
      const result=checked(await api.post('/whatsapp/'+purpose+'/trigger',{accountId,testPhone:phone},{timeout:1800000}));
      setNotice(wishResult(result.data));
    } catch(e) { setNotice({warning:true,text:errorText(e)}); }
    finally {setBusy(false);refresh();}
  }
  return <section className="wa-tile">
    <strong>{title} wishes</strong>
    <span className={scheduled?.status==='open'?'wa-online':'wa-warning'}>{personal?'My number':'Daily default'} · {scheduled?accountName(scheduled):'Unavailable'} · {scheduled?.status==='open'?'Online':'Offline'}</span>
    <Sender numbers={numbers} purpose={purpose} value={choice} onChange={v=>{choose(v);setNotice(undefined)}} disabled={busy}/>
    {account?.status!=='open' && <span className="wa-warning">Choose a connected number or <a href="#wa-numbers">check WhatsApp Numbers</a>.</span>}
    <div className="wa-row">
      <button disabled={busy || account?.status!=='open'} onClick={()=>send(true)}>Test wish</button>
      <button className="wa-primary" disabled={busy || account?.status!=='open'} onClick={()=>send(false)}>Send all</button>
    </div>
    {busy && <span role="status">Sending…</span>}
    {notice && <div role="status" className={notice.warning?'wa-warning':'wa-online'}>{notice.text} {notice.warning && <a href="#wa-numbers">WhatsApp Numbers</a>}</div>}
  </section>;
}

export function WhatsAppAccounts({numbers}:{numbers:Numbers}) {
  const {data,manage,sharedAdmin,personal,refresh,ready,error}=numbers;
  const dialog=useCustomDialog();
  const [busy,setBusy]=useState('');
  const [message,setMessage]=useState('');
  const [pair,setPair]=useState<{id:string;code:string}>();
  useEffect(()=>{
    if(pair && !data.accounts.some(a=>a.id===pair.id && a.status!=='open')) setPair(undefined);
  },[pair,data]);
  useEffect(()=>{
    if (!pair || !manage) return;
    const timer=window.setTimeout(()=>setPair(undefined),180000);
    return ()=>window.clearTimeout(timer);
  },[pair,manage]);
  async function act(name:string,request:()=>Promise<any>,pairId?:string){
    if (busy || !manage) return;
    setBusy(name);setMessage('');
    try {
      const result=checked(await request());
      if(pairId && result.code) setPair({id:pairId,code:result.code});
    } catch(e) {setMessage(errorText(e));}
    finally {await refresh();setBusy('');}
  }
  async function label(a?:Account) {
    const text=(await dialog.prompt({title:a?'Rename number':'Add WhatsApp number',message:'Number label',defaultValue:a?.label,
      placeholder:'e.g. Office',confirmText:a?'Save':'Add number'}))?.trim();
    if(text && text!==a?.label) act('Saving',()=>a?api.put(path+'/'+encodeURIComponent(a.id),{label:text}):api.post(path,{label:text}));
  }
  async function pairNumber(a:Account){
    const phone=(await dialog.prompt({title:'Pair by phone',message:'Phone with country code',placeholder:'e.g. 919876543210',confirmText:'Get code'}))?.replace(/[+\s-]/g,'');
    if(!phone) return;
    if(!/^\d{8,15}$/.test(phone)) return setMessage('Enter digits including the country code.');
    act('Requesting pairing code',()=>api.post('/whatsapp/pair',{accountId:a.id,phone},{timeout:45000}),a.id);
  }
  async function unlink(a:Account,remove:boolean) {
    const word=remove?'Remove':'Disconnect';
    if(!await dialog.confirm({title:word+' number',type:'warning',confirmText:word,
      message:word+' '+accountName(a)+'?'+(personal?'':defaultWarning(data,a,remove))})) return;
    act('Updating',()=>remove?api.delete(path+'/'+encodeURIComponent(a.id)):api.post('/whatsapp/disconnect',{accountId:a.id}));
  }
  return <div className="wa-panel" id="wa-numbers">
    <div className="wa-row">
      <h2>WhatsApp Numbers</h2>
      <button disabled={!!busy} onClick={()=>refresh()}>Refresh</button>
      {ready && manage && data.accounts.length<(personal?1:10) && <button className="wa-primary" disabled={!!busy} onClick={()=>label()}>+ Add number</button>}
    </div>
    {(error || message) && <div role="alert" className="wa-warning">{error || message}</div>}
    {(!ready && !error || busy) && <div role="status">{busy || 'Loading numbers'}…</div>}
    {ready && <>
      {!personal && <small>Automatic attendance alerts and admin announcements use Main. Choose a number separately for each manual send.</small>}
      {!data.accounts.length && <p>No WhatsApp number has been added.</p>}
      <div className="wa-grid">{data.accounts.map(a=>
        <section key={a.id} className="wa-tile">
          <div className="wa-row"><strong>{accountName(a)}</strong><span className={a.status==='open'?'wa-online':'wa-warning'}>{a.status==='open'?'Online':a.status}</span></div>
          {!personal && <small>{[a.id==='default'?'Main':'',...purposes.filter(p=>selectedAccount(data,false,p)?.id===a.id).map(p=>p+' default')].filter(Boolean).join(' · ')}</small>}
          {manage && <>
            {a.status==='qr' && a.qr && pair?.id!==a.id && <QRCodeSVG value={a.qr} size={190} title={'Link '+a.label}/>}
            {pair?.id===a.id && a.status!=='open' && <div role="status">Pairing code <strong>{pair.code}</strong> <button onClick={()=>setPair(undefined)}>Dismiss</button></div>}
            <fieldset className="wa-row" disabled={!!busy}>
              {a.status==='open'?<button onClick={()=>unlink(a,false)}>Disconnect</button>:pair?.id!==a.id && <>
                {a.status==='disconnected' && <button onClick={()=>act('Connecting',()=>api.post('/whatsapp/connect',{accountId:a.id}))}>Link by QR</button>}
                <button onClick={()=>pairNumber(a)}>Pair by phone</button>
              </>}
              <button onClick={()=>label(a)}>Rename</button>
              {a.id!=='default' && <button onClick={()=>unlink(a,true)}>Remove</button>}
            </fieldset>
          </>}
        </section>)}</div>
      {!personal && <section>
        <h3>Scheduled daily messages</h3>
        <div className="wa-grid">{purposes.map(p=>{
          const a=selectedAccount(data,false,p);
          return <label key={p} className="wa-tile">{p==='birthday'?'Birthday':'Anniversary'}
            <select disabled={!sharedAdmin || !!busy} value={a?.id || ''} onChange={e=>{
              const id=e.target.value;
              act('Saving default',()=>api.put(path+'/defaults',{[p]:id==='default'?null:id}));
            }}>
              {!a && <option value="" disabled>Unavailable</option>}
              {data.accounts.map(n=><option value={n.id} key={n.id}>{accountName(n)}</option>)}
            </select>
            {a?.status!=='open' && <span className="wa-warning">Offline · Automatic wishes wait for this number to reconnect.</span>}
          </label>
        })}</div>
      </section>}
      <div className="wa-grid">{purposes.map(p=><Wishes key={p} numbers={numbers} purpose={p}/>)}</div>
    </>}
  </div>;
}
