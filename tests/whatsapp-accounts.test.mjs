import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'vite';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';

let server, logic, panel, dialogs;
before(async () => {
  server = await createServer({configFile:false,server:{middlewareMode:true,hmr:false,watch:null},optimizeDeps:{noDiscovery:true}});
  logic = await server.ssrLoadModule('/src/services/whatsappAccounts.ts');
  panel = await server.ssrLoadModule('/src/components/WhatsAppAccounts.tsx');
  dialogs = await server.ssrLoadModule('/src/context/ConfirmContext.tsx');
});
after(async () => server?.close());

const main = { id:'default', label:'Main', status:'open' };
const other = { id:'wa1', label:'Office', status:'disconnected' };
const directory = { accounts:[main,other], defaults:{birthday:null,anniversary:'wa1'} };
function render(role,data=directory) {
  const numbers = {...logic.permissions(role),data,ready:true,refresh:()=>{}};
  return renderToStaticMarkup(createElement(dialogs.ConfirmProvider,null,createElement(panel.WhatsAppAccounts,{numbers})));
}
test('daily status and manual choice use the correct number',()=>{
  assert.equal(logic.selectedAccount(directory,false,'birthday'),main);
  assert.equal(logic.selectedAccount(directory,false,'anniversary'),other);
  assert.equal(logic.selectedAccount(directory,false,'anniversary','default'),main);
  assert.equal(logic.selectedAccount(directory,false,'birthday','removed'),undefined);
  assert.match(render('ADMIN'),/Office · Offline/);
});
test('skip reason takes precedence over count, absent and zero counts never claim delivery',()=>{
  assert.deepEqual(logic.wishResult({skipped:true,reason:'Disconnected',count:7}),{warning:true,text:'Disconnected'});
  for(const result of [undefined,{}, {count:0},{count:-1},{studentsCount:12}])
    assert.equal(logic.wishResult(result).warning,true);
  assert.deepEqual(logic.wishResult({count:2}),{warning:false,text:'2 wishes sent.'});
});
test('wardens can choose senders without seeing management controls or QR',()=>{
  const data={...directory,accounts:[main,{...other,status:'qr',qr:'example'}]};
  for(const role of ['WARDEN','OPERATOR']){
    const html=render(role,data);
    assert.match(html,/Send from/);
    assert.doesNotMatch(html,/Disconnect|Link by QR|Pair by phone|Rename|Remove|Add number|<svg/);
  }
  assert.match(render('ADMIN',data),/<svg/);
  assert.doesNotMatch(render('ADMIN',{...directory,accounts:[{...main,qr:'stale'}]}),/<svg/);
});
test('one disconnected account blocks test and send all for both occasions',()=>{
  const html=render('ADMIN',{accounts:[{...main,status:'disconnected'}],defaults:null});
  assert.equal((html.match(/<button[^>]* disabled=""[^>]*>(Test wish|Send all)/g)||[]).length,4);
  assert.doesNotMatch(html,/>Remove</);
});
test('personal numbers ignore shared defaults and cannot add a second account',()=>{
  const own={accounts:[{...other,status:'open'}],defaults:null};
  assert.equal(logic.selectedAccount(own,true,'birthday','default').id,'wa1');
  const html=render('LEADER',own);
  assert.match(html,/Disconnect/);
  assert.doesNotMatch(html,/Scheduled daily messages|Add number/);
});
test('shared accounts stop at ten, disconnect and removal have different default effects',()=>{
  const full=Array.from({length:10},(_,i)=>({...other,id:'wa'+i}));
  assert.doesNotMatch(render('ADMIN',{...directory,accounts:full}),/Add number/);
  assert.match(logic.defaultWarning(directory,other,false),/anniversary.*wait/);
  assert.match(logic.defaultWarning(directory,main,false),/birthday.*wait/);
  assert.match(logic.defaultWarning(directory,other,true),/switch to Main/);
});
