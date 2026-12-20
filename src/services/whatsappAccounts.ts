export const purposes = ['birthday','anniversary'] as const;
export type Purpose = typeof purposes[number];
export interface Account {
  id: string;
  label: string;
  status: 'open' | 'disconnected' | 'connecting' | 'qr' | 'pairing';
  qr?: string | null;
  user?: {phone?: string; name?: string} | null;
}
export interface Directory {
  accounts: Account[];
  defaults: Record<Purpose, string | null> | null;
}
export function permissions(role?: string) {
  const normalized = role?.toLowerCase() || '';
  const sharedAdmin = ['admin','platform-admin'].includes(normalized);
  const personal = ['leader','floor_leader','wing_leader','wing-leader','student'].includes(normalized);
  return {sharedAdmin, personal, manage: sharedAdmin || personal};
}
export function selectedAccount(data: Directory, personal: boolean, purpose?: Purpose, id?: string) {
  if (personal) return data.accounts[0];
  const key = id || (purpose && data.defaults?.[purpose]) || 'default';
  return data.accounts.find(a => a.id === key);
}
export function accountName(a: Account) {
  return a.label + (a.user?.phone ? ' · +' + a.user.phone.replace(/^\+/, '') : '');
}
export function wishResult(result?: {skipped?: boolean; reason?: string; count?: number; message?: string}) {
  if (result?.skipped) return {warning:true, text:result.reason || 'The server skipped this send.'};
  const count = result?.count;
  if (typeof count !== 'number' || !Number.isInteger(count) || count < 0)
    return {warning:true, text:'Delivery count was not confirmed. Check history before retrying.'};
  if (!count) return {warning:true, text:result?.reason || result?.message || 'No wishes were sent.'};
  return {warning:false,text:count + (count === 1 ? ' wish sent.' : ' wishes sent.')};
}
export function defaultWarning(data: Directory, a: Account, remove: boolean) {
  const affected = purposes.filter(p => selectedAccount(data,false,p)?.id === a.id);
  if (!affected.length) return '';
  return ' Scheduled ' + affected.join(' and ') + ' wishes ' +
    (remove ? 'will switch to Main.' : 'will wait for this number to reconnect. There is no automatic fallback.');
}
