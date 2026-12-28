import { makeWorkbook } from '/excel.mjs';

const el = id => document.getElementById(id);
const statuses = {new:'待跟进', contacted:'已跟进', closed:'已关闭', spam:'垃圾询盘'};
const mailStates = {pending:'待发送', sending:'发送中', accepted:'服务商已接收', failed:'发送失败'};
for (const [id, labels] of [['status',statuses],['follow',statuses],['mail',mailStates]]) {
  for (const [key, label] of Object.entries(labels)) el(id).add(new Option(label,key));
}

const narrow = matchMedia('(max-width: 820px)');
const nameOf = row => [row.first_name,row.last_name].filter(Boolean).join(' ').trim() || row.email;
function chinaTime(value) {
  if (!value) return '';
  const ms = typeof value === 'number' ? value * 1000 : Date.parse(value.replace(' ','T')+'Z');
  return Number.isFinite(ms) ? new Date(ms+8*3600000).toISOString().slice(0,16).replace('T',' ') : '';
}
let toastTimer;
function notice(text, duration=5000) {
  clearTimeout(toastTimer);
  el('notice').hidden = !text;
  el('notice').textContent = text;
  if (duration) toastTimer = setTimeout(() => el('notice').hidden=true,duration);
}
let filters = {}, cursors = [undefined], selected, next, total=0;
let loading=false, saving=false, exporting=false, sequence=0, session=0;
function lockScreen(message='') {
  sequence++;
  session++;
  selected=null;
  el('pair').close();
  el('link').reset();
  el('login').reset();
  el('search').reset();
  el('status').value=el('mail').value='';
  filters={};
  el('items').replaceChildren();
  for (const id of ['email','source','reply']) el(id).removeAttribute('href');
  for (const id of ['name','company','email','phone','source','message','reference','history','received']) el(id).textContent='';
  el('workspace').classList.remove('reading');
  el('workspace').hidden=el('actions').hidden=el('boot').hidden=true;
  el('auth').hidden=false;
  el('loginError').textContent=message;
  notice('');
  loading=saving=exporting=false;
  el('key').focus();
}
async function api(action, data={}) {
  const generation=session;
  let response;
  try {
    response=await fetch('/admin/api/'+action,{
      method:'POST', headers:{'Content-Type':'application/json'}, credentials:'same-origin',
      cache:'no-store', redirect:'error', signal:AbortSignal.timeout(30000),body:JSON.stringify(data)
    });
  } catch {
    throw new Error('网络连接中断，请检查网络后重试。');
  }
  if (generation !== session) throw new Error('请重新登录。');
  if (response.status===401) {
    const msg=action==='login'?'管理密钥不正确，请重新复制。':'登录已过期，请重新登录。';
    lockScreen(action==='logout'||!el('boot').hidden ? '' : msg);
    throw new Error(msg);
  }
  if (response.status===429) throw new Error('操作过于频繁，请稍后重试。');
  if (response.status===409) throw new Error('这条询盘已发生变化，请刷新后重试。');
  if (!response.ok) throw new Error('请求未完成，请稍后重试。');
  const result=await response.json();
  if (generation !== session) throw new Error('请重新登录。');
  return result;
}
function controls() {
  el('prev').disabled=loading||saving||cursors.length<2;
  el('next').disabled=loading||saving||!next;
  el('export').disabled=loading||saving||exporting||!total;
  el('follow').disabled=loading||saving;
  el('refresh').disabled=loading||saving;
  el('status').disabled=el('mail').disabled=el('query').disabled=saving;
  el('items').inert=saving;
}
function text(tag, value, cls='') {
  const item=document.createElement(tag);
  item.className=cls;
  item.textContent=value;
  return item;
}
function select(row, open=false) {
  selected=row;
  for (const button of el('items').children) {
    if (button.dataset.id) button.setAttribute('aria-current',String(button.dataset.id===String(row?.id)));
  }
  el('detail').hidden=!row;
  el('placeholder').hidden=!!row;
  if (!row) {el('workspace').classList.remove('reading');return;}
  el('reference').textContent=row.reference;
  el('received').textContent=chinaTime(row.received_at)+' 北京时间';
  el('name').textContent=nameOf(row);
  el('company').textContent=[row.company,row.country].filter(Boolean).join(' · ');
  el('follow').value=row.status;
  el('phone').textContent=row.phone||'未填写';
  el('email').textContent=row.email;
  const recipient=encodeURIComponent(row.email).replace('%40','@');
  el('email').href='mailto:'+recipient;
  el('reply').href='mailto:'+recipient+'?subject='+encodeURIComponent('Re: CNCshaft inquiry '+row.reference);
  el('source').removeAttribute('href');
  el('source').textContent=row.page;
  try {
    const url=new URL(row.page);
    if (['https://cncshaft.com','https://www.cncshaft.com'].includes(url.origin) && !url.username && !url.password) el('source').href=url.href;
  } catch { /* Show a malformed URL as plain text. */ }
  el('message').textContent=row.message;
  el('notification').textContent=mailStates[row.notification];
  el('notification').dataset.state=row.notification;
  const history=['已尝试 '+row.attempts+' 次'];
  if (row.accepted_at) history.push('受理时间 '+chinaTime(row.accepted_at));
  if (row.last_error) history.push('最近错误 '+row.last_error);
  if (row.status==='spam' && row.notification==='pending') history.push('垃圾询盘暂停通知');
  else if (row.notification==='pending') history.push(row.due*1000>Date.now()?'预计发送 '+chinaTime(row.due):'等待后台发送');
  el('history').textContent=history.join(' · ');
  if (open) {
    el('workspace').classList.add('reading');
    el('reader').scrollTop=0;
    if (narrow.matches) el('back').focus();
  }
}
function rowButton(row) {
  const button=text('button','','row');
  button.dataset.id=row.id;
  const top=text('span','','line'), bottom=text('span','','line');
  top.append(text('strong',nameOf(row)),text('time',chinaTime(row.received_at).slice(5)));
  const badge=text('span',statuses[row.status],'badge');
  badge.dataset.state=row.status;
  bottom.append(text('span',[row.country,row.company].filter(Boolean).join(' · ')||row.email,'clip'),badge);
  button.append(top,text('span',row.message,'preview clip'),bottom);
  button.onclick=()=>select(row,true);
  return button;
}
async function load(stack=[undefined],query=filters,reset=false) {
  const request=++sequence;
  loading=true;
  controls();
  el('count').textContent='加载中…';
  try {
    const page=await api('list',{...query,before:stack.at(-1)});
    if (request!==sequence) return;
    if (!page.rows.length && stack.length>1) return load(stack.slice(0,-1),query,reset);
    const oldId=selected?.id;
    filters=query;
    cursors=stack;
    total=page.total;
    next=page.next;
    const inbox=el('items'), scroll=inbox.scrollTop;
    inbox.replaceChildren(...page.rows.map(rowButton));
    if (!page.rows.length) inbox.append(text('p',Object.values(query).some(Boolean)?'没有匹配的询盘，请调整筛选条件。':'暂时没有询盘。'));
    el('count').textContent='共 '+total+' 条 · 第 '+stack.length+' 页';
    el('service').textContent=page.provider==='gmail'?'Gmail · 上次连接 '+(chinaTime(page.lastSync)||'未知')+' 北京时间':'当前通知服务为 FormSubmit';
    el('boot').hidden=el('auth').hidden=true;
    el('workspace').hidden=el('actions').hidden=false;
    const retained=!reset&&page.rows.find(row=>row.id===oldId);
    if (!retained) {
      el('workspace').classList.remove('reading');
      el('reader').scrollTop=0;
    }
    select(retained||page.rows[0]);
    inbox.scrollTop=retained?scroll:0;
  } catch(error) {
    if (request!==sequence) return;
    if (el('workspace').hidden) lockScreen(error.message);
    else {
      el('status').value=filters.status||'';
      el('mail').value=filters.mail||'';
      el('query').value=filters.q||'';
      el('count').textContent='刷新失败';
      notice(error.message);
    }
  } finally {
    if (request===sequence) {loading=false; controls();}
  }
}
el('login').onsubmit=async event=>{
  event.preventDefault();
  const button=el('login').querySelector('button');
  button.disabled=true;
  el('loginError').textContent='';
  try {
    await api('login',{key:el('key').value.trim()});
    el('login').reset();
    await load();
  } catch(error) {el('loginError').textContent=error.message;}
  finally {button.disabled=false;}
};
el('logout').onclick=async()=>{
  el('logout').disabled=true;
  try { await api('logout'); lockScreen(); }
  catch(error) { if (el('auth').hidden) notice('退出未完成，请重试。'); }
  finally {el('logout').disabled=false;}
};
function search() {
  if (!saving) load([undefined],{q:el('query').value.trim(),status:el('status').value,mail:el('mail').value},true);
}
el('search').onsubmit=event=>{event.preventDefault();search();};
el('query').oninput=()=>{if (!el('query').value) search();};
el('status').onchange=el('mail').onchange=search;
el('prev').onclick=()=>load(cursors.slice(0,-1),filters,true);
el('next').onclick=()=>load([...cursors,next],filters,true);
el('refresh').onclick=()=>load([undefined]);
el('back').onclick=()=>{
  el('workspace').classList.remove('reading');
  el('items').querySelector('[aria-current=true]')?.focus();
};
el('follow').onchange=async()=>{
  const row=selected,status=el('follow').value;
  if (saving||!row||row.status===status) return;
  saving=true;
  controls();
  try {
    await api('status',{reference:row.reference,status,previous:row.status});
    row.status=status;
    notice('已更新为“'+statuses[status]+'”');
    await load(cursors);
  } catch(error) {
    if (el('auth').hidden) {
      el('follow').value=row.status;
      notice(error.message);
    }
  } finally {saving=false;controls();}
};
el('export').onclick=async()=>{
  const filter={...filters};
  exporting=true;
  controls();
  try {
    const rows=[];
    let before;
    do {
      const page=await api('list',{...filter,before});
      rows.push(...page.rows);
      if (page.next && before && page.next>=before) throw new Error('导出中断，请刷新后重新导出。');
      before=page.next;
      notice('正在导出 '+rows.length+' / '+page.total,0);
    } while (before);
    if (!rows.length) throw new Error('没有匹配的询盘。');
    const file=new Blob([makeWorkbook(rows)],{type:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'});
    const a=document.createElement('a');
    a.download='CNCshaft-询盘-'+chinaTime(Date.now()/1000).slice(0,10)+'.xlsx';
    a.href=URL.createObjectURL(file);
    document.body.append(a);
    a.click();
    a.remove();
    setTimeout(()=>URL.revokeObjectURL(a.href),60000);
    notice('已生成 Excel，共 '+rows.length+' 条询盘。');
  } catch(error) { if (el('auth').hidden) notice(error.message); }
  finally {exporting=false; controls();}
};
el('settings').onclick=()=>{
  el('link').reset();
  el('pairResult').textContent='';
  el('pair').showModal();
};
el('cancel').onclick=()=>el('pair').close();
el('link').onsubmit=async event=>{
  event.preventDefault();
  const button=el('link').querySelector('button');
  button.disabled=true;
  try {
    await api('link',{fingerprint:el('fingerprint').value.trim()});
    el('link').reset();
    el('pairResult').textContent='已保存指纹。请稍后刷新询盘列表，重新打开邮件设置查看连接状态。';
  } catch(error) { el('pairResult').textContent=error.message; }
  finally {button.disabled=false;}
};
window.addEventListener('pageshow',event=>{if(event.persisted)location.reload();});
load();
