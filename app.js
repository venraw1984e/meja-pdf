const $=s=>document.querySelector(s);
if(!window.PDFLib||!window.pdfjsLib){const m='Pustaka PDF gagal dimuat. Periksa koneksi internet lalu muat ulang halaman.';$('#st').textContent=m;const h=$('#hd');if(h)h.textContent=m;throw new Error(m)}
const WURL='vendor/pdf.worker.min.js';
const wready=(async()=>{
  try{const r=await fetch(WURL);if(!r.ok)throw 0;
    pdfjsLib.GlobalWorkerOptions.workerSrc=URL.createObjectURL(new Blob([await r.text()],{type:'text/javascript'}));
  }catch(e){
    await new Promise(res=>{const t=document.createElement('script');t.src=WURL;t.onload=t.onerror=res;document.head.appendChild(t)});
    pdfjsLib.GlobalWorkerOptions.workerSrc=WURL;
  }
})();
async function getSaver(){
  return async(n,b)=>{
    const u=URL.createObjectURL(new Blob([b],{type:n.endsWith('.zip')?'application/zip':'application/pdf'})),a=document.createElement('a');
    a.href=u;a.download=n;document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(u),5000);
  };
}
const {PDFDocument,StandardFonts,rgb,degrees}=PDFLib;
const files={0:{name:'Halaman kosong'}};let pages=[],sel=new Set(),uid=0,fid=0,dragId=null,q=Promise.resolve();
const grid=$('#grid');
const allP={};/* semua objek halaman yang pernah dibuat (id->p), agar Undo bisa memunculkan kembali yang terhapus */
let hist=[];/* tumpukan Undo */
const outName=sfx=>{const f=pages.find(p=>p.f);const b=f?files[f.f].name.replace(/\.pdf$/i,''):'hasil';return b+'-'+sfx+'.pdf'};
const clone=a=>a.map(o=>({...o}));
function snapshot(){return{o:pages.map(p=>p.id),s:[...sel],m:pages.map(p=>({id:p.id,rot:p.rot,size:p.size,_dim:p._dim,scan:p.scan||null,texts:clone(p.texts),rects:clone(p.rects),imgs:clone(p.imgs)}))}}
function pushHist(){hist.push(snapshot());if(hist.length>40)hist.shift();upUndo()}
function upUndo(){const b=$('#un');if(b)b.disabled=!hist.length}
function syncScanThumb(p){
  const c=p.el.querySelector('canvas');
  if(p.scan){
    const im=new Image();
    im.onload=()=>{c.width=300;c.height=Math.round(300*im.height/im.width);c.getContext('2d').drawImage(im,0,0,c.width,c.height);p.el._rendered=true;p.el._render=null};
    im.src=p.scan.url;
  }else if(p.f===0){
    const sw=p.rot%180!==0,pw=sw?p.h:p.w,ph=sw?p.w:p.h;
    c.width=300;c.height=Math.round(300*ph/pw);const x=c.getContext('2d');x.fillStyle='#fff';x.fillRect(0,0,c.width,c.height);
  }else thumb(p);
}
function undo(){
  if(!hist.length)return;
  const s=hist.pop();
  pages=s.o.map(id=>allP[id]).filter(Boolean);
  const mm={};s.m.forEach(x=>mm[x.id]=x);
  pages.forEach(p=>{const x=mm[p.id];if(x){const scChg=p.scan!==x.scan;p.rot=x.rot;p.size=x.size;p._dim=x._dim;p.scan=x.scan;p.texts=clone(x.texts);p.rects=clone(x.rects);p.imgs=clone(x.imgs);if(scChg)syncScanThumb(p)}});
  sel=new Set(s.s.filter(id=>pages.some(p=>p.id===id)));
  render();upUndo();status('Dibatalkan (Ctrl+Z lagi untuk langkah sebelumnya)');
}

function status(t){if(t!==undefined)$('#st').textContent=t;return $('#st').textContent}
async function addFiles(list){
  const pdfs=[...list].filter(f=>/pdf$/i.test(f.type)||/\.pdf$/i.test(f.name));
  if(!pdfs.length){status('Hanya file PDF yang bisa dibuka.');return}
  await wready;
  const fails=[];
  for(const f of pdfs){
    try{
      status('Membuka '+f.name+'…');
      const buf=await f.arrayBuffer();
      const doc=await pdfjsLib.getDocument({data:new Uint8Array(buf.slice(0)),isEvalSupported:false}).promise;
      const id=++fid;files[id]={name:f.name,buf,doc};
      for(let n=1;n<=doc.numPages;n++){
        const pg=await doc.getPage(n),vp=pg.getViewport({scale:1});
        const r0=(((pg.rotate||0)%360)+360)%360;
        const p={id:++uid,f:id,n,w:vp.width,h:vp.height,r0,texts:[],rects:[],imgs:[],size:null,rot:0};
        p.el=mk(p);allP[p.id]=p;pages.push(p);thumb(p);
      }
    }catch(e){fails.push(f.name)}
  }
  render();
  if(fails.length)status((pages.length?status()+' · ':'')+'Gagal dibuka: '+fails.join(', ')+' (rusak atau terkunci).');
}
function mk(p){
  const d=document.createElement('div');d.className='card';d.draggable=true;d.dataset.id=p.id;
  d.innerHTML='<label class="ck"><input type="checkbox" aria-label="Pilih halaman"></label><div class="th"><canvas></canvas></div><div class="meta"><span class="nm"></span><span class="bd"></span></div><div class="act"><button data-a="l" title="Geser ke kiri" aria-label="Geser ke kiri">◀</button><button class="ed" data-a="e">Edit halaman</button><button data-a="r" title="Geser ke kanan" aria-label="Geser ke kanan">▶</button><button data-a="d" title="Gandakan halaman" aria-label="Gandakan halaman">⧉</button><button data-a="b" title="Sisipkan halaman kosong setelah ini" aria-label="Sisipkan halaman kosong setelah ini">＋</button><button data-a="x" class="dng" title="Hapus halaman" aria-label="Hapus halaman">✕</button></div>';
  return d;
}
/* Thumbnail dibuat hanya saat kartunya terlihat (hemat memori untuk PDF besar). */
const io=new IntersectionObserver(es=>{es.forEach(e=>{if(e.isIntersecting&&e.target._render){const r=e.target._render;e.target._render=null;io.unobserve(e.target);r()}})},{rootMargin:'400px'});
function thumb(p){
  p.el._rendered=false;
  p.el._render=async()=>{
    try{
      const pg=await files[p.f].doc.getPage(p.n),c=p.el.querySelector('canvas');
      const s=300/pg.getViewport({scale:1}).width,vp=pg.getViewport({scale:s});
      c.width=vp.width;c.height=vp.height;
      await pg.render({canvasContext:c.getContext('2d'),viewport:vp}).promise;
      p.el._rendered=true;
    }catch(e){}
  };
  io.observe(p.el);
}
function render(){
  grid.replaceChildren(...pages.map(p=>p.el));
  pages.forEach((p,i)=>{
    p.el.querySelector('.nm').textContent=(i+1)+'. '+files[p.f].name;
    const b=[`hal. ${p.n}`];if(p.size)b.push(p.size);if(p.rot)b.push(p.rot+'°');if(p.scan)b.push('edit scan');if(p.texts.length||p.rects.length||p.imgs.length)b.push('diedit');
    p.el.querySelector('.bd').textContent=b.join(', ');
    p.el.classList.toggle('sel',sel.has(p.id));const cv=p.el.querySelector('canvas');
    const vr=p.scan?((p.rot-(p.scan.rot||0))%360+360)%360:p.rot;
    cv.style.transform=`rotate(${vr}deg)`;cv.style.maxWidth=vr%180?'66%':'100%';
    p.el.querySelector('.ed').textContent=curTool==='scan'?'Edit Scan':'Edit halaman';
    p.el.querySelector('input').checked=sel.has(p.id);
  });
  const has=pages.length>0,nf=new Set(pages.filter(p=>p.f).map(p=>p.f)).size;
  $('#empty').style.display=has?'none':'';
  ['#all','#sz','#rs','#dl','#cp','#rl','#rr','#sp','#openScan'].forEach(s=>{const el=$(s);if(el)el.disabled=!has});
  $('#del').disabled=$('#ex').disabled=!sel.size;
  $('#all').textContent=sel.size===pages.length&&has?'Batal pilih':'Pilih semua';
  if(has)status(`${pages.length} halaman${nf?` dari ${nf} file`:''}${sel.size?`, ${sel.size} dipilih`:''}`);
  else status('Belum ada PDF');
  $('#reset').disabled=!has;upUndo();updChips();
}
const esc=s=>s.replace(/[&<>"]/g,m=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[m]));
function updChips(){
  const c=$('#chips');if(!c)return;const ch=[];
  const wm=$('#wm').value.trim();if(wm)ch.push(['wm','Watermark: '+wm.slice(0,18)]);
  if($('#pn').value)ch.push(['pn','Nomor halaman']);
  const n=pages.filter(p=>p.size).length;if(n)ch.push(['sz',`Ukuran diubah (${n} hal.)`]);
  c.innerHTML=ch.map(([k,t])=>`<button class="chip" data-c="${k}" title="Klik untuk menonaktifkan">${esc(t)} ✕</button>`).join('');
}
function resetAll(){
  if(!pages.length)return;
  if(!confirm('Hapus semua halaman dan file dari aplikasi? Tindakan ini tidak bisa dibatalkan.'))return;
  Object.values(allP).forEach(p=>{
    (p.imgs||[]).forEach(it=>{try{URL.revokeObjectURL(it.url)}catch(e){}});
    if(p.scan&&p.scan.url)try{URL.revokeObjectURL(p.scan.url)}catch(e){}
  });
  pages=[];sel=new Set();hist=[];Object.keys(allP).forEach(k=>delete allP[k]);Object.keys(files).forEach(k=>{if(+k)delete files[k]});
  render();status('Sudah dikosongkan. Tambahkan PDF untuk mulai lagi.');
}
function removePages(ids){
  pushHist();pages=pages.filter(p=>!ids.has(p.id));ids.forEach(i=>sel.delete(i));render();
}
function move(id,d){
  const i=pages.findIndex(p=>p.id===id),j=i+d;
  if(j<0||j>=pages.length)return;
  pushHist();const [p]=pages.splice(i,1);pages.splice(j,0,p);render();
}
grid.addEventListener('click',e=>{
  const b=e.target.closest('button'),c=e.target.closest('.card');if(!b||!c)return;
  const id=+c.dataset.id,a=b.dataset.a;
  if(a==='x')removePages(new Set([id]));
  else if(a==='l')move(id,-1);
  else if(a==='r')move(id,1);
  else if(a==='e'){const pg=pages.find(p=>p.id===id);if(curTool==='scan'&&window.openScanEd)openScanEd(pg);else openEd(pg)}
  else if(a==='d')dup(id);
  else if(a==='b')blank(id);
});
grid.addEventListener('change',e=>{
  const c=e.target.closest('.card');if(!c)return;const id=+c.dataset.id;
  e.target.checked?sel.add(id):sel.delete(id);render();
});
grid.addEventListener('dragstart',e=>{const c=e.target.closest('.card');if(!c)return;dragId=+c.dataset.id;c.classList.add('drag');e.dataTransfer.effectAllowed='move';e.dataTransfer.setData('text/plain','p')});
grid.addEventListener('dragend',e=>{dragId=null;document.querySelectorAll('.drag').forEach(x=>x.classList.remove('drag'))});
grid.addEventListener('dragover',e=>{if(dragId)e.preventDefault()});
grid.addEventListener('drop',e=>{
  if(!dragId)return;e.preventDefault();e.stopPropagation();
  const c=e.target.closest('.card');if(!c)return;
  const from=pages.findIndex(p=>p.id===dragId),to=pages.findIndex(p=>p.id===+c.dataset.id);
  if(from<0||from===to)return;
  pushHist();const [p]=pages.splice(from,1);pages.splice(to,0,p);render();
});

$('#add').onclick=$('#add2').onclick=()=>$('#fi').click();
$('#fi').onchange=e=>{addFiles(e.target.files);e.target.value=''};
$('#all').onclick=()=>{sel=sel.size===pages.length?new Set():new Set(pages.map(p=>p.id));render()};
$('#del').onclick=()=>removePages(new Set(sel));
$('#un').onclick=undo;$('#reset').onclick=resetAll;
$('#chips').onclick=e=>{const b=e.target.closest('button');if(!b)return;const k=b.dataset.c;
  if(k==='wm')$('#wm').value='';else if(k==='pn')$('#pn').value='';
  else if(k==='sz'){pushHist();pages.forEach(p=>{p.size=null;p._dim=null})}
  updChips();render();
};
$('#wm').oninput=updChips;$('#pn').onchange=updChips;
$('#rs').onclick=()=>{
  pushHist();const v=$('#sz').value,t=pages.filter(p=>!sel.size||sel.has(p.id));
  t.forEach(p=>p.size=v?v.split('|')[1]:null);
  t.forEach(p=>p._dim=v?v.split('|')[0].split(',').map(Number):null);
  render();status(`Ukuran ${v?v.split('|')[1]:'asli'} diterapkan ke ${t.length} halaman`);
};
['dragenter','dragover'].forEach(ev=>window.addEventListener(ev,e=>{if(!dragId&&e.dataTransfer&&[...e.dataTransfer.types].includes('Files')){e.preventDefault();document.body.classList.add('over')}}));
window.addEventListener('dragleave',e=>{if(!e.relatedTarget)document.body.classList.remove('over')});
window.addEventListener('drop',e=>{if(dragId)return;e.preventDefault();document.body.classList.remove('over');if(e.dataTransfer.files.length)addFiles(e.dataTransfer.files)});

/* ---------- Editor halaman ---------- */
let ep=null,cur=null,mode='t',S=1,W=0,H=0,drag=null,Z=1,rtask=null,edPre=null,edSig='';
const ov=$('#ov'),stage=$('#stage');
const clampFs=v=>Math.max(6,Math.min(120,+v||16));
const pageSig=p=>JSON.stringify({t:p.texts,r:p.rects,i:p.imgs.map(m=>[m.x,m.y,m.w,m.url])});
async function layout(p){
  const sw=p.rot%180!==0,pw=sw?p.h:p.w,ph=sw?p.w:p.h;
  W=Math.min(760,innerWidth-32)*Z;S=W/pw;H=ph*S;
  stage.style.width=W+'px';stage.style.height=H+'px';
  const c=$('#cv');
  if(!p.f){c.width=W;c.height=H;const x=c.getContext('2d');x.fillStyle='#fff';x.fillRect(0,0,W,H);}
  else{
    if(rtask){try{rtask.cancel()}catch(e){}rtask=null}
    const pg=await files[p.f].doc.getPage(p.n),dpr=Math.min(devicePixelRatio||1,2),vp=pg.getViewport({scale:S*dpr,rotation:((p.r0||0)+p.rot)%360});
    c.width=vp.width;c.height=vp.height;
    rtask=pg.render({canvasContext:c.getContext('2d'),viewport:vp});
    try{await rtask.promise}catch(e){if(e&&e.name!=='RenderingCancelledException')throw e}
    rtask=null;
  }
  ov.querySelectorAll('.tx').forEach(el=>{if(el._t)el.style.fontSize=el._t.fs*S+'px'});
}
async function openEd(p){
  edPre=snapshot();edSig=pageSig(p);ep=p;cur=null;Z=1;$('#zl').textContent='100%';$('#rm').disabled=true;ov.replaceChildren();
  $('#ed').hidden=false;
  await layout(p);
  p.rects.forEach(addRect);p.texts.forEach(addText);p.imgs.forEach(addImg);
}
async function zoomTo(z){Z=Math.max(.5,Math.min(3,Math.round(z*100)/100));if(ep)await layout(ep);$('#zl').textContent=Math.round(Z*100)+'%'}
$('#zo').onclick=()=>zoomTo(Z-.25);$('#zi').onclick=()=>zoomTo(Z+.25);
function select(arr,d,el){
  ov.querySelectorAll('.sel').forEach(x=>x.classList.remove('sel'));
  cur={arr,d,el};el.classList.add('sel');$('#rm').disabled=false;
  if(d.fs){$('#fs').value=d.fs;$('#co').value=d.c;$('#ff').value=d.f||'Helvetica'}
}
function addRect(r){
  const el=document.createElement('div');el.className='rc'+(r.k==='h'?' hl':r.k==='x'?' bk':'');
  const pos=()=>{el.style.left=r.x*100+'%';el.style.top=r.y*100+'%';el.style.width=r.w*100+'%';el.style.height=r.h*100+'%'};pos();el._pos=pos;
  el.innerHTML='<i class="rs"></i>';
  el.addEventListener('pointerdown',e=>{
    e.stopPropagation();select(ep.rects,r,el);
    drag=e.target.classList.contains('rs')?{k:'cs',r,el,x:e.clientX,y:e.clientY,ow:r.w,oh:r.h}:{k:'cm',r,el,x:e.clientX,y:e.clientY,ox:r.x,oy:r.y};
    e.preventDefault();el.setPointerCapture(e.pointerId);
  });
  ov.appendChild(el);return el;
}
function addText(t){
  const el=document.createElement('div');el.className='tx';el._t=t;
  el.style.left=t.x*100+'%';el.style.top=t.y*100+'%';el.style.fontSize=t.fs*S+'px';el.style.color=t.c;fontCss(el,t.f);
  el.innerHTML='<i class="hd" title="Geser">✥</i><span class="ct" contenteditable="true" spellcheck="false"></span>';
  const ct=el.querySelector('.ct');ct.textContent=t.t;
  ct.addEventListener('input',()=>t.t=ct.innerText.replace(/\n$/,''));
  ct.addEventListener('focus',()=>select(ep.texts,t,el));
  el.addEventListener('pointerdown',e=>{e.stopPropagation();select(ep.texts,t,el)});
  el.querySelector('.hd').addEventListener('pointerdown',e=>{
    e.preventDefault();drag={k:'m',t,el,x:e.clientX,y:e.clientY,ox:t.x,oy:t.y};e.target.setPointerCapture(e.pointerId);
  });
  ov.appendChild(el);return el;
}
const fr=e=>{const b=ov.getBoundingClientRect();return[Math.min(1,Math.max(0,(e.clientX-b.left)/b.width)),Math.min(1,Math.max(0,(e.clientY-b.top)/b.height))]};
ov.addEventListener('pointerdown',e=>{
  if(e.target!==ov)return;
  const [x,y]=fr(e);
  if(mode==='t'){
    e.preventDefault();   // cegah browser memindahkan fokus keluar dari kotak teks baru
    const t={x,y,fs:clampFs($('#fs').value),c:$('#co').value,f:$('#ff').value,t:''};ep.texts.push(t);
    const el=addText(t);select(ep.texts,t,el);el.querySelector('.ct').focus();
  }else{
    const r={x,y,w:0,h:0,k:mode};ep.rects.push(r);const el=addRect(r);select(ep.rects,r,el);
    drag={k:'r',r,el,ax:x,ay:y};ov.setPointerCapture(e.pointerId);
  }
});
window.addEventListener('pointermove',e=>{
  if(!drag)return;
  if(drag.k==='cm'){const r=drag.r;r.x=Math.min(1,Math.max(0,drag.ox+(e.clientX-drag.x)/W));r.y=Math.min(1,Math.max(0,drag.oy+(e.clientY-drag.y)/H));drag.el._pos();return}
  if(drag.k==='cs'){const r=drag.r;r.w=Math.max(.02,Math.min(1,drag.ow+(e.clientX-drag.x)/W));r.h=Math.max(.02,Math.min(1,drag.oh+(e.clientY-drag.y)/H));drag.el._pos();return}
  if(drag.k==='i'){const t=drag.it;t.x=Math.min(1,Math.max(0,drag.ox+(e.clientX-drag.x)/W));t.y=Math.min(1,Math.max(0,drag.oy+(e.clientY-drag.y)/H));drag.el.style.left=t.x*100+'%';drag.el.style.top=t.y*100+'%';return}
  if(drag.k==='s'){const t=drag.it;t.w=Math.max(.03,Math.min(1,drag.ow+(e.clientX-drag.x)/W));drag.el.style.width=t.w*100+'%';return}
  if(drag.k==='m'){
    const t=drag.t;t.x=Math.min(1,Math.max(0,drag.ox+(e.clientX-drag.x)/W));t.y=Math.min(1,Math.max(0,drag.oy+(e.clientY-drag.y)/H));
    drag.el.style.left=t.x*100+'%';drag.el.style.top=t.y*100+'%';
  }else{
    const [x,y]=fr(e),r=drag.r;r.x=Math.min(x,drag.ax);r.y=Math.min(y,drag.ay);r.w=Math.abs(x-drag.ax);r.h=Math.abs(y-drag.ay);drag.el._pos();
  }
});
window.addEventListener('pointerup',()=>{
  if(drag&&drag.k==='r'&&(drag.r.w*W<4||drag.r.h*H<4)){ep.rects.splice(ep.rects.indexOf(drag.r),1);drag.el.remove();cur=null;$('#rm').disabled=true}
  drag=null;
});
function setMode(m){mode=m;$('#mH').classList.toggle('on',m==='h');$('#mT').classList.toggle('on',m==='t');$('#mR').classList.toggle('on',m==='r');$('#mX').classList.toggle('on',m==='x');ov.className='ov '+m}
$('#mT').onclick=()=>setMode('t');$('#mR').onclick=()=>setMode('r');$('#mX').onclick=()=>setMode('x');
$('#fs').oninput=()=>{if(cur&&cur.d.fs){cur.d.fs=clampFs($('#fs').value);cur.el.style.fontSize=cur.d.fs*S+'px'}};
$('#co').oninput=()=>{if(cur&&cur.d.fs){cur.d.c=$('#co').value;cur.el.style.color=cur.d.c}};
$('#rm').onclick=()=>{if(!cur)return;const i=cur.arr.indexOf(cur.d);if(i>=0)cur.arr.splice(i,1);cur.el.remove();cur=null;$('#rm').disabled=true};
$('#ok').onclick=()=>{ep.texts=ep.texts.filter(t=>t.t.trim());if(edPre&&pageSig(ep)!==edSig){hist.push(edPre);if(hist.length>40)hist.shift();upUndo()}edPre=null;$('#ed').hidden=true;ep=null;render()};
window.addEventListener('keydown',e=>{
  if(!$('#scEd').hidden)return;
  const edOpen=!$('#ed').hidden;
  if(e.key==='Escape'&&edOpen){$('#ok').click();return}
  if(edOpen&&e.key==='Delete'&&cur&&!(document.activeElement&&document.activeElement.isContentEditable)){e.preventDefault();$('#rm').click();return}
  if(!edOpen&&(e.ctrlKey||e.metaKey)&&(e.key==='z'||e.key==='Z')&&!e.shiftKey){e.preventDefault();undo()}
});

$('#mH').onclick=()=>setMode('h');
$('#mI').onclick=()=>$('#fim').click();
$('#fim').onchange=async e=>{
  const f=e.target.files[0];e.target.value='';if(!f||!ep)return;
  const bytes=await f.arrayBuffer(),url=URL.createObjectURL(new Blob([bytes],{type:f.type})),im=new Image();
  await new Promise(r=>{im.onload=r;im.onerror=r;im.src=url});
  if(!im.naturalWidth){URL.revokeObjectURL(url);return;}
  const it={x:.3,y:.4,w:.25,ar:im.naturalWidth/im.naturalHeight,url,bytes,type:f.type};
  ep.imgs.push(it);select(ep.imgs,it,addImg(it));
};
function fontCss(el,k='Helvetica'){
  el.style.fontFamily=k.startsWith('Times')?'"Times New Roman",serif':k.startsWith('Courier')?'"Courier New",monospace':'Helvetica,Arial,sans-serif';
  el.style.fontWeight=/Bold/.test(k)?700:400;
}
$('#ff').onchange=()=>{if(cur&&cur.d.fs){cur.d.f=$('#ff').value;fontCss(cur.el,cur.d.f)}};
function addImg(it){
  const el=document.createElement('div');el.className='im';el.style.aspectRatio=it.ar;
  el.style.left=it.x*100+'%';el.style.top=it.y*100+'%';el.style.width=it.w*100+'%';
  el.innerHTML='<img alt="Gambar"><i class="rs"></i>';el.querySelector('img').src=it.url;
  el.addEventListener('pointerdown',e=>{
    e.stopPropagation();e.preventDefault();select(ep.imgs,it,el);
    drag=e.target.className==='rs'?{k:'s',it,el,x:e.clientX,ow:it.w}:{k:'i',it,el,x:e.clientX,y:e.clientY,ox:it.x,oy:it.y};
    el.setPointerCapture(e.pointerId);
  });
  ov.appendChild(el);return el;
}
function dup(id){
  pushHist();const i=pages.findIndex(p=>p.id===id),o=pages[i];
  const p={...o,id:++uid,texts:o.texts.map(t=>({...t})),rects:o.rects.map(r=>({...r})),imgs:o.imgs.map(m=>({...m}))};
  p.el=mk(p);allP[p.id]=p;
  if(o.f!==0&&!o.el._rendered){thumb(p);}
  else{const a=o.el.querySelector('canvas'),b=p.el.querySelector('canvas');b.width=a.width;b.height=a.height;b.getContext('2d').drawImage(a,0,0);p.el._rendered=true;}
  pages.splice(i+1,0,p);render();
}
function blank(id){
  pushHist();const i=pages.findIndex(p=>p.id===id),o=pages[i],sw=o.rot%180!==0,pw=sw?o.h:o.w,ph=sw?o.w:o.h;
  const p={id:++uid,f:0,n:1,w:pw,h:ph,texts:[],rects:[],imgs:[],size:null,rot:0};
  p.el=mk(p);allP[p.id]=p;const c=p.el.querySelector('canvas');c.width=300;c.height=Math.round(300*ph/pw);
  const x=c.getContext('2d');x.fillStyle='#fff';x.fillRect(0,0,c.width,c.height);
  pages.splice(i+1,0,p);render();
}

/* ---------- Ekspor ---------- */
/* Huruf yang didukung font standar PDF (WinAnsi): ASCII, Latin-1, plus tanda kutip miring, pisah, elipsis, dsb. */
const WA=s=>s.replace(/[^\x20-\x7E\xA0-\xFF€‚ƒ„…†‡ˆ‰Š‹ŒŽ‘’“”•–—˜™š›œžŸ]/g,'?');
const hex=h=>rgb(parseInt(h.slice(1,3),16)/255,parseInt(h.slice(3,5),16)/255,parseInt(h.slice(5,7),16)/255);
const loadImg=u=>new Promise(r=>{const i=new Image();i.onload=()=>r(i);i.onerror=()=>r(null);i.src=u});
const fontFam=(k='Helvetica')=>k.startsWith('Times')?'"Times New Roman",serif':k.startsWith('Courier')?'"Courier New",monospace':'Helvetica,Arial,sans-serif';
let flatN=0,lastBad=0,lastPass=0;
/* Jika daftar ini persis seluruh halaman SATU file sumber, urut asli, tanpa edit/putar/ubah-ukuran,
   dan tanpa nomor/watermark, kembalikan byte file asli apa adanya — tidak menyusun ulang (hemat ukuran). */
function passthroughBytes(list){
  if($('#pn').value||$('#wm').value.trim())return null;
  if(!list.length)return null;
  const fid=list[0].f;if(!fid)return null;
  const src=files[fid];if(!src||!src.buf||!src.doc)return null;
  if(list.length!==src.doc.numPages)return null;
  for(let i=0;i<list.length;i++){const p=list[i];
    if(p.f!==fid||p.n!==i+1||p.rot||p.size||p._dim||p.scan||p.texts.length||p.rects.length||p.imgs.length)return null;}
  return src.buf;
}
/* Ratakan halaman menjadi gambar: tulisan di baliknya BENAR-BENAR hilang (sensor permanen). Juga jalur aman
   untuk file terkunci yang gagal disalin, halaman berotasi yang diubah ukurannya, dan halaman hasil Edit Scan. */
async function flatten(out,p,dpi=150){
  const c=document.createElement('canvas');let sc=dpi/72;
  if(p.scan){
    const im=await loadImg(p.scan.url);if(!im)throw new Error('Gagal memuat gambar hasil Edit Scan');
    const dr=((p.rot-(p.scan.rot||0))%360+360)%360,sw=dr%180!==0,iw=im.naturalWidth||p.scan.w,ih=im.naturalHeight||p.scan.h;
    c.width=sw?ih:iw;c.height=sw?iw:ih;sc=p.scan.dpi/72;
    const x=c.getContext('2d');
    if(dr){x.translate(c.width/2,c.height/2);x.rotate(dr*Math.PI/180);x.drawImage(im,-iw/2,-ih/2);x.setTransform(1,0,0,1,0,0)}
    else x.drawImage(im,0,0);
  }else{
    const pg=await files[p.f].doc.getPage(p.n),vp=pg.getViewport({scale:sc,rotation:((p.r0||0)+p.rot)%360});
    c.width=Math.ceil(vp.width);c.height=Math.ceil(vp.height);
    const x=c.getContext('2d');x.fillStyle='#fff';x.fillRect(0,0,c.width,c.height);
    await pg.render({canvasContext:x,viewport:vp}).promise;
  }
  const x=c.getContext('2d'),W=c.width,H=c.height;
  for(const r of p.rects){x.fillStyle=r.k==='h'?'rgba(255,235,59,.4)':r.k==='x'?'#000':'#fff';x.fillRect(r.x*W,r.y*H,r.w*W,r.h*H)}
  for(const t of p.texts){if(!t.t.trim())continue;x.fillStyle=t.c;x.textBaseline='alphabetic';x.font=(/Bold/.test(t.f||'')?'bold ':'')+(t.fs*sc)+'px '+fontFam(t.f);
    t.t.split('\n').forEach((ln,j)=>{if(ln.trim())x.fillText(ln,t.x*W,t.y*H+t.fs*sc*.9+j*t.fs*sc*1.2)})}
  for(const it of p.imgs||[]){const im=await loadImg(it.url);if(im)x.drawImage(im,it.x*W,it.y*H,it.w*W,it.w*W/it.ar)}
  const blob=await new Promise(r=>c.toBlob(r,'image/jpeg',p.scan?.92:.85)),img=await out.embedJpg(await blob.arrayBuffer());
  const vw=c.width/sc,vh=c.height/sc;
  if(p._dim){let [tw,th]=p._dim;if(vw>vh)[tw,th]=[th,tw];const k=Math.min(tw/vw,th/vh),pg2=out.addPage([tw,th]);pg2.drawImage(img,{x:(tw-vw*k)/2,y:(th-vh*k)/2,width:vw*k,height:vh*k});return pg2}
  const pg2=out.addPage([vw,vh]);pg2.drawImage(img,{x:0,y:0,width:vw,height:vh});return pg2;
}
async function build(list=pages,cache={}){
  flatN=0;lastBad=0;lastPass=0;
  const pt=passthroughBytes(list);
  if(pt){lastPass=1;return new Uint8Array(pt);}
  const out=await PDFDocument.create(),font=await out.embedFont(StandardFonts.Helvetica),fb=await out.embedFont(StandardFonts.HelveticaBold);
  const FN={};const gf=async k=>FN[k]||(FN[k]=await out.embedFont(StandardFonts[k]));
  const pn=$('#pn').value,pf=$('#pf').value,wm=WA($('#wm').value.trim());
  if(wm.includes('?')&&!$('#wm').value.includes('?'))lastBad=1;
  for(const [i,p] of list.entries()){
    let fp;
    const hasRed=p.rects.some(r=>r.k==='x'),totRot=((p.r0||0)+p.rot)%360;
    /* Halaman diratakan jadi gambar bila: hasil Edit Scan, ada sensor hitam (permanen), ATAU diubah ukurannya padahal berotasi. */
    const needF=!!p.scan||(p.f!==0&&(hasRed||(p._dim&&totRot)));
    if(needF){try{fp=await flatten(out,p);flatN++}catch(e){if(hasRed||p.scan)throw new Error('Gagal memproses halaman gambar: '+(e.message||e))}}
    if(!fp){
      let cp;
      if(p.f===0){const sw=p.rot%180!==0;cp=out.addPage(sw?[p.h,p.w]:[p.w,p.h]);}
      else{try{const src=cache[p.f]||(cache[p.f]=await PDFDocument.load(files[p.f].buf,{ignoreEncryption:true}));
        [cp]=await out.copyPages(src,[p.n-1]);out.addPage(cp);
        if(p.rot)cp.setRotation(degrees(((cp.getRotation().angle||0)+p.rot)%360));}
        catch(e){/* file terkunci/rusak: jalur aman -> jadikan gambar */try{fp=await flatten(out,p);flatN++}catch(e2){throw e}}}
      if(!fp){
        const {width:w,height:h}=cp.getSize();
        /* Halaman sumber bisa punya rotasi bawaan (/Rotate, umum pada hasil scan) atau rotasi pengguna. Editor menampilkan halaman yang
           sudah diputar, jadi koordinat hasil edit dipetakan dari tampilan ke ruang asli halaman. */
        const r0=((cp.getRotation().angle||0)%360+360)%360,ew=r0%180?h:w,eh=r0%180?w:h;
        const em=(X,Y)=>r0===0?[X,Y]:r0===90?[w-Y,X]:r0===180?[w-X,h-Y]:[Y,h-X],er=degrees(r0);
        for(const r of p.rects){const [x,y]=em(r.x*ew,eh-(r.y+r.h)*eh);cp.drawRectangle({x,y,width:r.w*ew,height:r.h*eh,rotate:er,...(r.k==='h'?{color:rgb(1,.92,.2),opacity:.4}:r.k==='x'?{color:rgb(0,0,0)}:{color:rgb(1,1,1)})})}
        for(const t of p.texts){
          const tf=await gf(t.f||'Helvetica');
          t.t.split('\n').forEach((ln,j)=>{
            const s=WA(ln);if(s.includes('?')&&!ln.includes('?'))lastBad=1;if(!s.trim())return;
            const [x,y]=em(t.x*ew,eh-t.y*eh-t.fs*.9-j*t.fs*1.2);
            cp.drawText(s,{x,y,size:t.fs,font:tf,color:hex(t.c),rotate:er});
          });
        }
        for(const it of p.imgs||[]){
          const im=it.type==='image/png'?await out.embedPng(it.bytes):await out.embedJpg(it.bytes),iw=it.w*ew,ih=iw/it.ar;
          const [x,y]=em(it.x*ew,eh-it.y*eh-ih);
          cp.drawImage(im,{x,y,width:iw,height:ih,rotate:er});
        }
        fp=cp;
        if(p._dim){
          let [tw,th]=p._dim;if(w>h)[tw,th]=[th,tw];
          const k=Math.min(tw/w,th/h),emb=await out.embedPage(cp),np=out.addPage([tw,th]);
          np.drawPage(emb,{x:(tw-w*k)/2,y:(th-h*k)/2,width:w*k,height:h*k});
          out.removePage(out.getPageCount()-2);fp=np;
        }
      }
    }
    const {width:fw,height:fh}=fp.getSize(),a=((fp.getRotation().angle||0)%360+360)%360,sw=a%180!==0,vw=sw?fh:fw,vh=sw?fw:fh;
    const mp=(X,Y)=>a===0?[X,Y]:a===90?[fw-Y,X]:a===180?[fw-X,fh-Y]:[Y,fh-X];
    const put=(t,X,Y,size,ang,ex)=>{const [x,y]=mp(X,Y);fp.drawText(t,{x,y,size,font:fb,rotate:degrees(a+ang),...ex})};
    if(pn){const t=pf==='2'?`Halaman ${i+1} dari ${list.length}`:String(i+1),tw=fb.widthOfTextAtSize(t,10);put(t,pn==='c'?(vw-tw)/2:pn==='r'?vw-tw-28:28,20,10,0,{color:rgb(.2,.2,.2)})}
    if(wm){const c=.7071,sz=Math.min(100,100*vw*.85/(fb.widthOfTextAtSize(wm,100)*c)),tw=fb.widthOfTextAtSize(wm,sz);put(wm,vw/2-tw/2*c+.35*sz*c,vh/2-tw/2*c-.35*sz*c,sz,45,{color:rgb(.5,.5,.5),opacity:.25})}
  }
  return out.save();
}
$('#dl').onclick=async()=>{
  const b=$('#dl');b.disabled=true;status('Menyusun PDF…');
  try{
    const bytes=await build(),dl=await getSaver();
    if(!dl){status('Unduhan tidak tersedia di tampilan ini.');return}
    await dl(lastPass?outName('asli'):outName('edit'),bytes);
    status(lastPass?`File asli disimpan apa adanya (${fmt(bytes.length)}, tidak ada perubahan jadi ukuran tetap).`:'PDF siap: '+pages.length+' halaman'+(flatN?` (${flatN} halaman disensor/dikunci jadi gambar, teksnya tidak bisa dicari)`:'')+(lastBad?' · sebagian karakter khusus (mis. emoji/aksara non-Latin) diganti "?"':''));
  }catch(e){status(e&&e.code==='declined'?'Unduhan dibatalkan.':'Gagal menyusun PDF: '+(e.message||e))}
  finally{b.disabled=!pages.length}
};
/* ---------- Perkecil ukuran file ---------- */
const fmt=n=>n>=1048576?(n/1048576).toFixed(2)+' MB':Math.round(n/1024)+' KB';
const toJpg=(c,q)=>new Promise(r=>c.toBlob(r,'image/jpeg',q));
/* sc = piksel per poin (2 = ~144 dpi, 1.5 = ~108 dpi). Batas bawah tiap mode menjaga tulisan tetap terbaca. */
const PRESET={
  j:{sc:[2,1.75,1.5],q:[.8,.7,.6]},
  s:{sc:[1.75,1.5,1.25,1.1],q:[.75,.6,.5]},
  k:{sc:[1.5,1.2,1,.8,.65],q:[.7,.55,.4,.3]}
};
$('#au').onchange=()=>$('#tg').disabled=$('#au').checked;
$('#cp').onclick=async()=>{
  const auto=$('#au').checked,target=auto?Infinity:Math.max(20,+$('#tg').value||500)*1024,pr=PRESET[$('#qm').value],Q=auto?[pr.q[pr.q.length-1]]:pr.q,scs=auto?[pr.sc[pr.sc.length-1]]:pr.sc,gray=$('#gr').checked;
  $('#cp').disabled=$('#dl').disabled=true;
  try{
    status('Menyusun PDF…');
    const orig=await build(),dl=await getSaver();
    if(!dl){status('Unduhan tidak tersedia di tampilan ini.');return}
    if(!auto&&orig.length<=target){
      await dl(outName('edit'),orig);
      status(`Ukuran ${fmt(orig.length)} sudah di bawah target, file disimpan apa adanya (tulisan tetap asli).`);return;
    }
    const doc=await pdfjsLib.getDocument({data:orig.slice(),isEvalSupported:false}).promise;
    let best=null;
    for(const sc of scs){
      const per=[],sz={};Q.forEach(k=>sz[k]=0);
      for(let i=1;i<=doc.numPages;i++){
        status(`Memampatkan halaman ${i}/${doc.numPages} (${Math.round(sc*72)} dpi)…`);
        const pg=await doc.getPage(i),vp=pg.getViewport({scale:sc}),c=document.createElement('canvas');
        c.width=Math.ceil(vp.width);c.height=Math.ceil(vp.height);
        const x=c.getContext('2d');x.fillStyle='#fff';x.fillRect(0,0,c.width,c.height);
        await pg.render({canvasContext:x,viewport:vp}).promise;
        if(gray){
          const im=x.getImageData(0,0,c.width,c.height),d=im.data;
          for(let j=0;j<d.length;j+=4){const g=(d[j]*.299+d[j+1]*.587+d[j+2]*.114)|0;d[j]=d[j+1]=d[j+2]=g}
          x.putImageData(im,0,0);
        }
        const v1=pg.getViewport({scale:1}),bl={};
        for(const k of Q){const b=await toJpg(c,k);bl[k]=b;sz[k]+=b.size+800}
        per.push({w:v1.width,h:v1.height,bl});c.width=c.height=0;
      }
      const fit=Q.find(k=>sz[k]<=target*.97);
      best={per,q:fit||Q[Q.length-1],sc,fit:!!fit};
      if(fit)break;
    }
    status('Menyusun PDF hasil…');
    const out=await PDFDocument.create();
    for(const p of best.per){
      const img=await out.embedJpg(await p.bl[best.q].arrayBuffer()),pg=out.addPage([p.w,p.h]);
      pg.drawImage(img,{x:0,y:0,width:p.w,height:p.h});
    }
    let bytes=await out.save();
    if(bytes.length>=orig.length)bytes=orig;
    await dl(outName('kecil'),bytes);
    if(auto&&bytes===orig)status(`Tidak bisa diperkecil lagi: ${fmt(orig.length)} sudah optimal. PDF ini kemungkinan hasil scan yang sudah terkompres, sehingga menurunkan ukurannya hanya akan membuat tulisan kabur. File disimpan apa adanya.`);
    else if(auto)status(`Otomatis: ${fmt(orig.length)} → ${fmt(bytes.length)}, ukuran terkecil yang masih jelas (${Math.round(best.sc*72)} dpi, kualitas ${Math.round(best.q*100)}%). Teks menjadi gambar.`);
    else if(bytes.length>target)status(`Hasil ${fmt(bytes.length)}. Target ${fmt(target)} terlalu kecil agar tulisan tetap terbaca. Ini ukuran terkecil yang masih jelas; naikkan target ke ${fmt(bytes.length)} atau lebih, atau pilih "Abu-abu" / mode "Seimbang".`);
    else status(`${fmt(orig.length)} → ${fmt(bytes.length)} (${Math.round(best.sc*72)} dpi, kualitas ${Math.round(best.q*100)}%). Teks menjadi gambar.`);
  }catch(e){status(e&&e.code==='declined'?'Unduhan dibatalkan.':'Gagal memperkecil PDF: '+(e.message||e))}
  finally{$('#cp').disabled=$('#dl').disabled=!pages.length}
};
const TOOLS={
  gabung:['Gabung','Gabung PDF online','Gabungkan beberapa file PDF menjadi satu.'],
  hapus:['Hapus halaman','Hapus halaman PDF','Centang halaman yang tidak diperlukan, lalu hapus.'],
  atur:['Atur urutan','Atur urutan halaman PDF','Seret kartu halaman untuk mengubah urutan.'],
  pisah:['Pisah','Pisah PDF jadi banyak file','Pecah PDF menjadi beberapa file, diunduh sekaligus sebagai satu ZIP.'],
  ekstrak:['Ekstrak','Ekstrak halaman PDF','Pilih halaman yang ingin diambil, lalu unduh sebagai PDF baru.'],
  putar:['Putar','Putar halaman PDF','Putar halaman terpilih, atau semua halaman jika tidak ada yang dipilih.'],
  ukuran:['Ukuran halaman','Ubah ukuran halaman PDF','Samakan halaman ke A4, A5, A3, Letter, atau Legal.'],
  teks:['Edit halaman','Edit PDF: teks, gambar, sorot','Tambah teks, sorot, sisipkan gambar/TTD, tutup tulisan lama, atau sensor permanen data rahasia.'],
  scan:['Edit Scan','Edit PDF hasil scan','Hapus tulisan sesuai warna kertas, samakan gaya tulisan scan, pindah/salin, atau tukar potongan.'],
  nomor:['Nomor halaman','Tambah nomor halaman PDF','Pilih posisi nomor, lalu unduh.'],
  watermark:['Watermark','Tambah watermark PDF','Ketik teks watermark, lalu unduh.'],
  kecil:['Perkecil','Perkecil ukuran file PDF','Kecilkan ukuran file dan jaga tulisan tetap terbaca.']
};
let curTool='gabung';
function setTool(t){
  curTool=t;
  $('#nav').querySelectorAll('button').forEach(b=>b.classList.toggle('on',b.dataset.t===t));
  document.querySelectorAll('.g').forEach(g=>{const l=g.dataset.t.split(' ');g.hidden=!(l.includes('*')||l.includes(t))});
  $('#ht').textContent=TOOLS[t][1];$('#hd').textContent=TOOLS[t][2];
  grid.querySelectorAll('.card .ed').forEach(b=>b.textContent=t==='scan'?'Edit Scan':'Edit halaman');
}
$('#nav').innerHTML=Object.entries(TOOLS).map(([k,v])=>`<button data-t="${k}">${v[0]}</button>`).join('');
$('#nav').onclick=e=>{const b=e.target.closest('button');if(b)setTool(b.dataset.t)};
$('#openScan').onclick=()=>{if(!pages.length||!window.openScanEd)return;const target=pages.find(p=>sel.has(p.id))||pages[0];openScanEd(target)};
const turn=d=>{
  pushHist();
  pages.filter(p=>!sel.size||sel.has(p.id)).forEach(p=>{
    p.rot=(p.rot+d+360)%360;
    const cw=d===90;
    p.rects=p.rects.map(r=>cw?{...r,x:Math.max(0,1-r.y-r.h),y:r.x,w:r.h,h:r.w}:{...r,x:r.y,y:Math.max(0,1-r.x-r.w),w:r.h,h:r.w});
    p.texts=p.texts.map(t=>cw?{...t,x:Math.min(1,Math.max(0,1-t.y)),y:t.x}:{...t,x:t.y,y:Math.min(1,Math.max(0,1-t.x))});
    p.imgs=p.imgs.map(it=>cw?{...it,x:Math.min(1,Math.max(0,1-it.y)),y:it.x}:{...it,x:it.y,y:Math.min(1,Math.max(0,1-it.x))});
  });
  render();
};
$('#rl').onclick=()=>turn(-90);$('#rr').onclick=()=>turn(90);
$('#ex').onclick=async()=>{
  if(!sel.size)return;
  $('#ex').disabled=true;
  try{status('Menyusun PDF…');const sv=await getSaver();await sv(outName('terpilih'),await build(pages.filter(p=>sel.has(p.id))));status(sel.size+' halaman diekstrak'+(flatN?` (${flatN} jadi gambar)`:''))}
  catch(e){status('Gagal: '+(e.message||e))}
  finally{$('#ex').disabled=!sel.size}
};
const sm=$('#sm');
sm.onchange=()=>{$('#sn').hidden=sm.value!=='n';$('#sr').hidden=sm.value!=='r'};sm.onchange();
$('#sp').onclick=async()=>{
  const N=pages.length,groups=[];
  try{
    if(sm.value==='p')pages.forEach(p=>groups.push([p]));
    else if(sm.value==='n'){const n=Math.max(1,+$('#sn').value||1);for(let i=0;i<N;i+=n)groups.push(pages.slice(i,i+n))}
    else{
      for(const part of $('#sr').value.split(',').map(x=>x.trim()).filter(Boolean)){
        const m=part.match(/^(\d+)(?:\s*-\s*(\d+))?$/);if(!m)throw new Error(`Rentang "${part}" tidak valid`);
        const a=+m[1],b=+(m[2]||m[1]);if(a<1||b<a||b>N)throw new Error(`Rentang "${part}" di luar 1-${N}`);
        groups.push(pages.slice(a-1,b));
      }
      if(!groups.length)throw new Error('Isi rentang halaman, contoh: 1-3, 4-6, 8');
    }
    $('#sp').disabled=true;
    const f=pages.find(p=>p.f),base=(f?files[f.f].name:'hasil').replace(/\.pdf$/i,'');
    const zip=new JSZip(),cache={};
    for(const [i,g] of groups.entries()){
      status(`Membuat file ${i+1}/${groups.length}…`);
      zip.file(`${base}-${String(i+1).padStart(2,'0')}.pdf`,await build(g,cache));
    }
    const sv=await getSaver();
    await sv(base+'-pisah.zip',await zip.generateAsync({type:'uint8array'}));
    status(`${groups.length} file PDF dalam satu ZIP`);
  }catch(e){status(e&&e.code==='declined'?'Unduhan dibatalkan.':'Gagal: '+(e.message||e))}
  finally{$('#sp').disabled=!pages.length}
};
setTool('gabung');
render();
