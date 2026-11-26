'use strict';
const byId = id => document.getElementById(id);
const storageKey = 'brik.prototype.v1.projects';
const samples = [
  {id:'sample-1',name:'MurmurCheck',status:'Planning',tasks:[{id:'s1',text:'Sketch recording workflow',done:false}],notes:'Sample project · Outline the heart-sound recording workflow.'},
  {id:'sample-2',name:'StageKart',status:'Active',tasks:[{id:'s2',text:'Define audience',done:true},{id:'s3',text:'Compare booking options',done:false}],notes:'Sample project · Compare booking options for local performers.'}
];
function readProjects() {
  const saved = localStorage.getItem(storageKey);
  if (saved === null) return structuredClone(samples);
  const items = JSON.parse(saved);
  if (!Array.isArray(items) || !items.every(p => p && ['id','name','status','notes'].every(key => typeof p[key] === 'string'))) throw Error('Invalid saved data');
  return items;
}
let projects = [], editing = null, original = null;
function refresh() {
  try { projects = readProjects(); render(); }
  catch { byId('alert').textContent = 'Saved projects could not be opened. Check browser storage permissions.'; }
}
function render() {
  byId('summary').textContent = projects.length+' projects · '+projects.filter(p => p.status === 'Active').length+' active';
  const journal = byId('log'); journal.replaceChildren();
  const entries = projects.flatMap(p => (p.log || []).map(entry => ({...entry, name:p.name}))).sort((a,b) => b.time.localeCompare(a.time));
  for (const entry of entries.slice(0,20)) {
    const li = document.createElement('li'), when = document.createElement('time');
    when.dateTime = entry.time; when.textContent = new Date(entry.time).toLocaleString(undefined,{month:'short',day:'numeric',hour:'2-digit',minute:'2-digit'});
    li.append(when, document.createTextNode(entry.name+' · '+entry.message)); journal.append(li);
  }
  if (!entries.length) journal.textContent = 'Project updates and completed tasks will appear here.';
  const list = byId('cards');
  list.replaceChildren();
  const query = byId('search').value.trim().toLowerCase();
  const visible = projects.filter(p => Boolean(p.archived) === byId('archived').checked &&
    (p.name+' '+(p.tags || '')).toLowerCase().includes(query) &&
    (byId('filter').value === 'All statuses' || p.status === byId('filter').value));
  const mode = byId('sort').value, ranks = {High:0,Normal:1,Low:2};
  visible.sort((a,b) => Number(!!b.pinned)-Number(!!a.pinned) ||
    (mode === 'name' ? a.name.localeCompare(b.name) : mode === 'date' ? (a.due || '9999').localeCompare(b.due || '9999') :
    mode === 'priority' ? (ranks[a.priority] ?? 1)-(ranks[b.priority] ?? 1) : 0));
  const lanes = {};
  list.classList.toggle('board', board);
  if (board && visible.length) {
    for (const status of ['Planning','Active','Completed']) {
      lanes[status] = element('section'); lanes[status].className='lane';
      lanes[status].append(element('h3',status+' · '+visible.filter(p => p.status===status).length));
      list.append(lanes[status]);
    }
  }
  drawAgenda();
  for (const project of visible) {
    const card = document.createElement('article'), head = document.createElement('div');
    head.className = 'cardhead';
    const badge = document.createElement('span'), edit = document.createElement('button');
    badge.className = 'tag'; badge.textContent = project.status;
    edit.className = 'secondary'; edit.textContent = 'Edit'; edit.setAttribute('aria-label','Edit '+project.name);
    edit.onclick = () => openEditor(project);
    const title = document.createElement('h2'), notes = document.createElement('p');
    title.textContent = project.name; notes.textContent = project.notes;
    head.append(badge,edit); card.append(head,title,notes);
    const tasks = project.tasks || [];
    if (tasks.length) {
      const detail = document.createElement('details'), summary = document.createElement('summary');
      detail.open = true;
      summary.textContent = 'Tasks · '+tasks.filter(t => t.done).length+'/'+tasks.length;
      detail.append(summary);
      for (const task of tasks) {
        const label = document.createElement('label'), box = document.createElement('input');
        box.type = 'checkbox'; box.checked = task.done; label.className = 'task';
        box.onchange = () => toggleTask(project.id,task.id,box.checked);
        label.append(box,document.createTextNode(task.text)); detail.append(label);
      }
      card.append(detail);
    }
    const meta = [project.pinned ? '★ Pinned' : '',project.priority ? project.priority+' priority' : '',project.due ? 'Due '+project.due : '',project.tags].filter(Boolean);
    if (meta.length) { const line = element('p',meta.join('  ·  ')); line.className='metadata'; card.append(line); }
    if (/^https?:\/\//i.test(project.resource || '')) {
      const link = element('a','Open resource ↗'); link.href=project.resource; link.target='_blank'; link.rel='noopener noreferrer'; card.append(link);
    }
    const menu=element('details'); menu.className='menu'; menu.append(element('summary','Project actions'));
    const actions=element('div'); actions.className='cardactions';
    for (const [label,action] of [[project.pinned?'Unpin':'Pin','pin'],[project.archived?'Restore':'Archive','archive'],['Duplicate','duplicate'],['Download brief','brief']]) {
      const btn=element('button',label); btn.className='secondary'; btn.onclick=()=>projectAction(project.id,action); actions.append(btn);
    }
    menu.append(actions); card.append(menu);
    (board ? lanes[project.status] : list).append(card);
  }
  if (!list.childElementCount) list.textContent = 'No matching projects.';
}
function record(project,message) {
  project.log = [{time:new Date().toISOString(),message}, ...(project.log || [])].slice(0,30);
}
function toggleTask(projectId,taskId,done) {
  try {
    const latest = readProjects(), project = latest.find(p => p.id === projectId);
    const task = project?.tasks?.find(t => t.id === taskId);
    if (task && task.done !== done) {
      task.done = done; record(project,(done ? 'Completed: ' : 'Reopened: ')+task.text);
      localStorage.setItem(storageKey,JSON.stringify(latest));
    }
    refresh();
  } catch { refresh(); byId('alert').textContent = 'Task could not be saved.'; }
}
function openEditor(project) {
  byId('templateLabel').hidden=!!project; byId('template').value='';
  for(const key of ['due','tags','resource']) byId(key).value=project?.[key] || '';
  byId('priority').value=project?.priority || 'Normal';
  byId('newTasks').value = '';
  editing = project?.id ?? null; original = JSON.stringify(project);
  byId('dialogTitle').textContent = project ? 'Edit project' : 'New project';
  byId('name').value = project?.name ?? ''; byId('name').setCustomValidity('');
  byId('status').value = project?.status ?? 'Planning';
  byId('notes').value = project?.notes ?? ''; byId('dialog').showModal(); byId('name').focus();
}
byId('new').onclick = () => openEditor();
byId('cancel').onclick = () => byId('dialog').close();
byId('search').oninput = render; byId('filter').onchange = render;
byId('name').oninput = () => byId('name').setCustomValidity('');
byId('form').onsubmit = event => {
  event.preventDefault();
  const name = byId('name').value.trim();
  if (!name) { byId('name').setCustomValidity('Enter a project name.'); byId('name').reportValidity(); return; }
  try {
    const latest = readProjects();
    if (editing && JSON.stringify(latest.find(p => p.id === editing)) !== original) {
      window.alert('This project changed in another tab. Reopen it to edit the latest version.');
      byId('dialog').close(); refresh(); return;
    }
    const previous = latest.find(p => p.id === editing);
    const project = {...previous,id:editing ?? crypto.randomUUID(),name,status:byId('status').value,notes:byId('notes').value};
    for(const key of ['due','priority','tags','resource']) project[key]=byId(key).value.trim();
    const added = byId('newTasks').value.split(/\r?\n/).map(line => line.trim()).filter(Boolean).map(text => ({id:crypto.randomUUID(),text,done:false}));
    project.tasks = [...(previous?.tasks || []), ...added];
    record(project,previous ? (previous.status !== project.status ? 'Status changed to '+project.status : 'Project updated') : 'Project created');
    const next = editing ? latest.map(p => p.id === editing ? project : p) : [project,...latest];
    localStorage.setItem(storageKey,JSON.stringify(next)); projects = next;
    byId('dialog').close(); byId('search').value = ''; byId('filter').value = 'All statuses';
    byId('archived').checked=!!project.archived; render(); byId('alert').textContent = 'Project saved.';
  } catch { window.alert('Could not save on this device. Check available space and browser storage permissions.'); }
};
let board=false;
function element(tag,text) {
  const node=document.createElement(tag);
  if(text !== undefined) node.textContent=text;
  return node;
}
function drawAgenda() {
  const agenda=byId('agenda'); agenda.replaceChildren();
  const upcoming=projects.filter(p=>p.due && !p.archived && p.status!=='Completed').sort((a,b)=>a.due.localeCompare(b.due));
  for(const p of upcoming) {
    const item=element('li'),button=element('button',p.name); button.onclick=()=>openEditor(p);
    item.append(element('time',p.due),button); agenda.append(item);
  }
  if(!upcoming.length) agenda.append(element('li','Add a due date to see a project here.'));
}
function downloadFile(name,content,type) {
  const url=URL.createObjectURL(new Blob([content],{type}));
  const link=element('a'); link.href=url; link.download=name; link.click();
  setTimeout(()=>URL.revokeObjectURL(url),3000);
}
function projectAction(id,action) {
  try {
    const latest=readProjects(), p=latest.find(item=>item.id===id);
    if(!p) {refresh();return;}
    if(action==='brief') {
      const lines=[p.name,'Status: '+p.status,'Priority: '+(p.priority || 'Normal'),'Due: '+(p.due || 'Unscheduled'),p.tags,p.resource,'',p.notes,'','Tasks',...(p.tasks || []).map(t=>(t.done?'[x] ':'[ ] ')+t.text)];
      downloadFile('Brik-project-brief.txt',lines.filter(x=>x!==undefined).join('\n'),'text/plain');return;
    }
    if(action==='duplicate') {
      const copy=structuredClone(p);copy.id=crypto.randomUUID();copy.name='Copy of '+p.name;
      copy.log=[];copy.archived=false;copy.pinned=false;record(copy,'Duplicated project');latest.unshift(copy);
      byId('archived').checked=false;byId('search').value='';byId('filter').value='All statuses';
    } else if(action==='pin') {p.pinned=!p.pinned;record(p,p.pinned?'Pinned':'Unpinned');}
    else {p.archived=!p.archived;record(p,p.archived?'Archived':'Restored');}
    localStorage.setItem(storageKey,JSON.stringify(latest));refresh();
  } catch {byId('alert').textContent='Could not complete the project action.';}
}
for(const [id,value] of [['gridView',false],['boardView',true]]) byId(id).onclick=()=>{
  board=value;byId('gridView').setAttribute('aria-pressed',String(!board));byId('boardView').setAttribute('aria-pressed',String(board));render();
};
byId('sort').onchange=render;byId('archived').onchange=render;
const templates={Hackathon:['Define the problem','Build a prototype','Rehearse the pitch'],Coursework:['Read the brief','Complete the draft','Review and submit'],Research:['Choose a question','Compare sources','Summarise findings']};
byId('template').onchange=()=>{const tasks=templates[byId('template').value];if(tasks) byId('newTasks').value=[byId('newTasks').value,...tasks].filter(Boolean).join('\n');};
byId('backup').onclick=()=>downloadFile('Brik-workspace.json',JSON.stringify(readProjects(),null,2),'application/json');
let remaining=25*60,ends=0,ticker;
function displayClock() {
  if(ends) remaining=Math.max(0,Math.ceil((ends-Date.now())/1000));
  byId('clock').value=String(Math.floor(remaining/60)).padStart(2,'0')+':'+String(remaining%60).padStart(2,'0');
  if(!remaining && ends) {stopClock();byId('alert').textContent='Focus session complete.';}
}
function stopClock(){clearInterval(ticker);ends=0;byId('start').textContent='Start';}
function resetClock(){stopClock();remaining=Number(byId('minutes').value)*60;displayClock();}
byId('minutes').onchange=resetClock;byId('reset').onclick=resetClock;
byId('start').onclick=()=>{
  if(ends){displayClock();stopClock();return;}
  if(!remaining)resetClock();
  ends=Date.now()+remaining*1000;byId('start').textContent='Pause';ticker=setInterval(displayClock,250);
};

window.addEventListener('storage', refresh);
refresh();
