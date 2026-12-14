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
function snapshot(){return{o:pages.map(p=>p.id),s:[...sel],m:pages.map(p=>({id:p.id,rot:p.rot,sk:p.sk||0,size:p.size,_dim:p._dim,scan:p.scan||null,texts:clone(p.texts),rects:clone(p.rects),imgs:clone(p.imgs)}))}}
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
  pages.forEach(p=>{const x=mm[p.id];if(x){const scChg=p.scan!==x.scan;p.rot=x.rot;p.sk=x.sk||0;p.size=x.size;p._dim=x._dim;p.scan=x.scan;p.texts=clone(x.texts);p.rects=clone(x.rects);p.imgs=clone(x.imgs);if(scChg)syncScanThumb(p)}});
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
    const b=[`hal. ${p.n}`];if(p.size)b.push(p.size);if(p.rot)b.push(p.rot+'°');if(p.sk)b.push('diluruskan '+(p.sk>0?'+':'')+p.sk.toFixed(1)+'°');if(p._ragu)b.push('⚠ cek arah');if(p.scan)b.push('edit scan');if(p.texts.length||p.rects.length||p.imgs.length)b.push('diedit');
    p.el.querySelector('.bd').textContent=b.join(', ');
    p.el.classList.toggle('sel',sel.has(p.id));const cv=p.el.querySelector('canvas');
    const vr=p.scan?((p.rot-(p.scan.rot||0))%360+360)%360:p.rot;
    cv.style.transform=`rotate(${vr-(p.sk||0)}deg)`;p.el.classList.toggle('ragu',!!p._ragu);cv.style.maxWidth=vr%180?'66%':'100%';
    p.el.querySelector('.ed').textContent=curTool==='scan'?'Edit Scan':'Edit halaman';
    p.el.querySelector('input').checked=sel.has(p.id);
  });
  const has=pages.length>0,nf=new Set(pages.filter(p=>p.f).map(p=>p.f)).size;
  $('#empty').style.display=has?'none':'';
  ['#all','#sz','#rs','#dl','#cp','#rl','#rr','#r180','#lr','#sk0','#sp','#openScan','#cPv'].forEach(s=>{const el=$(s);if(el)el.disabled=!has});
  $('#del').disabled=$('#ex').disabled=!sel.size;
  $('#all').textContent=sel.size===pages.length&&has?'Batal pilih':'Pilih semua';
  if(has)status(`${pages.length} halaman${nf?` dari ${nf} file`:''}${sel.size?`, ${sel.size} dipilih`:''}`);
  else status('Belum ada PDF');
  $('#reset').disabled=!has;upUndo();updChips();/* updChips juga memperbarui tanda cap di kartu */
}
const esc=s=>s.replace(/[&<>"]/g,m=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[m]));
function updChips(){
  const c=$('#chips');if(!c)return;const ch=[];
  const wm=$('#wm').value.trim();if(wm)ch.push(['wm','Watermark: '+wm.slice(0,18)]);
  if($('#pn').value)ch.push(['pn','Nomor halaman']);
  const n=pages.filter(p=>p.size).length;if(n)ch.push(['sz',`Ukuran diubah (${n} hal.)`]);
  if($('#cOn')&&$('#cOn').checked)ch.push(['cap','Cap: '+($('#cTx').value.trim()||'Salinan sesuai asli').slice(0,22)]);
  const cp=$('#cOn')&&$('#cOn').checked;pages.forEach(p=>p.el.classList.toggle('dicap',cp&&capFor(p)));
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
  if(k==='wm')$('#wm').value='';else if(k==='pn')$('#pn').value='';else if(k==='cap')$('#cOn').checked=false;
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
  if($('#pn').value||$('#wm').value.trim()||capOn())return null;
  if(!list.length)return null;
  const fid=list[0].f;if(!fid)return null;
  const src=files[fid];if(!src||!src.buf||!src.doc)return null;
  if(list.length!==src.doc.numPages)return null;
  for(let i=0;i<list.length;i++){const p=list[i];
    if(p.f!==fid||p.n!==i+1||p.rot||p.sk||p.size||p._dim||p.scan||p.texts.length||p.rects.length||p.imgs.length)return null;}
  return src.buf;
}
/* Ratakan halaman menjadi gambar: tulisan di baliknya BENAR-BENAR hilang (sensor permanen). Juga jalur aman
   untuk file terkunci yang gagal disalin, halaman berotasi yang diubah ukurannya, dan halaman hasil Edit Scan. */
async function flatten(out,p,dpi=150){
  let c=document.createElement('canvas');let sc=dpi/72;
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
  if(p.sk){/* luruskan: putar berlawanan jarum jam sebesar p.sk, sudut kosong diisi putih */
    const c2=document.createElement('canvas');c2.width=c.width;c2.height=c.height;const y=c2.getContext('2d');
    y.fillStyle='#fff';y.fillRect(0,0,c2.width,c2.height);y.translate(c2.width/2,c2.height/2);y.rotate(-p.sk*Math.PI/180);
    y.drawImage(c,-c.width/2,-c.height/2);y.setTransform(1,0,0,1,0,0);c.width=c.height=0;c=c2;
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
  const pn=$('#pn').value,pf=$('#pf').value,wm=WA($('#wm').value.trim());let capImg;
  if(wm.includes('?')&&!$('#wm').value.includes('?'))lastBad=1;
  for(const [i,p] of list.entries()){
    let fp;
    const hasRed=p.rects.some(r=>r.k==='x'),totRot=((p.r0||0)+p.rot)%360;
    /* Halaman diratakan jadi gambar bila: hasil Edit Scan, ada sensor hitam (permanen), ATAU diubah ukurannya padahal berotasi. */
    const needF=!!p.scan||(p.f!==0&&(hasRed||!!p.sk||(p._dim&&totRot)));
    if(needF){try{fp=await flatten(out,p,p.sk?200:150);flatN++}catch(e){if(hasRed||p.scan||p.sk)throw new Error('Gagal memproses halaman gambar: '+(e.message||e))}}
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
    if(capOn()&&capFor(p)){capImg=capImg===undefined?(CAP.paraf?await out.embedPng(CAP.paraf):null):capImg;drawCap(fp,mp,a,vw,vh,fb,font,capImg)}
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
/* ---------- Cap "SALINAN SESUAI ASLI" ---------- */
const CAP={paraf:null,url:null};/* paraf: PNG bytes (latar transparan); hanya di memori, tidak disimpan */
const CAPW={b:[.09,.2,.62],m:[.75,.08,.1],h:[.1,.1,.1],u:[.4,.12,.55]};
const BULAN=['Januari','Februari','Maret','April','Mei','Juni','Juli','Agustus','September','Oktober','November','Desember'];
const capOn=()=>$('#cOn').checked;
const capFor=p=>$('#cHl').value!=='sel'||!sel.size||sel.has(p.id);
function capTanggal(){const v=$('#cTg').value;if(!v)return '';const [y,m,d]=v.split('-').map(Number);return `${d} ${BULAN[m-1]} ${y}`}
/* Gambar cap di halaman fp. mp memetakan koordinat tampilan (vw x vh, titik asal kiri bawah) ke halaman berotasi a. */
function drawCap(fp,mp,a,vw,vh,fb,font,img){
  const k={s:.8,m:1,l:1.25}[$('#cUk').value]||1,col=rgb(...(CAPW[$('#cWr').value]||CAPW.b)),R=degrees(a);
  const judul=WA(($('#cTx').value.trim()||'SALINAN SESUAI ASLI').toUpperCase()),tgl=$('#cTgOn').checked?WA(capTanggal()):'',ket=WA($('#cKt').value.trim());
  const bw=Math.min(vw*.45,165*k),pad=6*k;
  let fj=11*k;while(fb.widthOfTextAtSize(judul,fj)>bw-2*pad&&fj>5)fj-=.25;
  const ft=8*k,fk=7*k,ph=img?30*k:0;
  const rows=[['j',fj+2*k]];if(tgl)rows.push(['t',ft+3*k]);if(img)rows.push(['p',ph+2*k]);if(ket)rows.push(['k',fk+3*k]);
  const bh=pad*2+rows.reduce((t,r)=>t+r[1],0),m=18,pos=$('#cPs').value;
  const X=pos.endsWith('l')?m:vw-m-bw,Y=pos.startsWith('t')?vh-m-bh:m;
  const rect=(x0,y0,w,h,bwid)=>{const [x,y]=mp(x0,y0);fp.drawRectangle({x,y,width:w,height:h,rotate:R,borderColor:col,borderWidth:bwid,opacity:0,borderOpacity:.9})};
  {const [x,y]=mp(X,Y);fp.drawRectangle({x,y,width:bw,height:bh,rotate:R,color:rgb(1,1,1),opacity:.85})}/* latar agar isi cap terbaca di atas tulisan */
  rect(X,Y,bw,bh,1.6*k);rect(X+2.2*k,Y+2.2*k,bw-4.4*k,bh-4.4*k,.6*k);
  const txt=(t,f,sz,cy)=>{const w=f.widthOfTextAtSize(t,sz),[x,y]=mp(X+(bw-w)/2,cy);fp.drawText(t,{x,y,size:sz,font:f,color:col,rotate:R,opacity:.95})};
  let top=Y+bh-pad;
  for(const [t,h] of rows){
    if(t==='j')txt(judul,fb,fj,top-fj*.8);
    else if(t==='t')txt('Tgl. '+tgl,font,ft,top-h+3*k);
    else if(t==='p'){const ih=ph,iw=Math.min(bw-2*pad,ih*img.width/img.height),[x,y]=mp(X+(bw-iw)/2,top-h+1*k);fp.drawImage(img,{x,y,width:iw,height:ih,rotate:R})}
    else if(t==='k')txt(ket,font,fk,top-h+3*k);
    top-=h;
  }
}
/* Paraf: ubah gambar (PNG/JPG/goresan) menjadi PNG dengan latar putih dibuat transparan. */
async function setParaf(src){
  const im=await loadImg(src);if(!im){status('Gambar paraf tidak bisa dibaca.');return}
  const k=Math.min(1,600/Math.max(im.naturalWidth,im.naturalHeight)),c=document.createElement('canvas');
  c.width=Math.max(1,Math.round(im.naturalWidth*k));c.height=Math.max(1,Math.round(im.naturalHeight*k));
  const x=c.getContext('2d');x.drawImage(im,0,0,c.width,c.height);
  const d=x.getImageData(0,0,c.width,c.height),p=d.data;let x0=c.width,y0=c.height,x1=-1,y1=-1;
  for(let i=0;i<p.length;i+=4){const l=p[i]*.299+p[i+1]*.587+p[i+2]*.114;if(p[i+3]<20||l>200)p[i+3]=0;else{const q=i/4,X=q%c.width,Y=(q/c.width)|0;if(X<x0)x0=X;if(X>x1)x1=X;if(Y<y0)y0=Y;if(Y>y1)y1=Y}}
  if(x1<0){status('Paraf kosong. Coba gambar/unggah lagi.');return}
  x.putImageData(d,0,0);
  const t=document.createElement('canvas');t.width=x1-x0+1;t.height=y1-y0+1;t.getContext('2d').drawImage(c,x0,y0,t.width,t.height,0,0,t.width,t.height);
  const blob=await new Promise(r=>t.toBlob(r,'image/png'));
  if(CAP.url)URL.revokeObjectURL(CAP.url);
  CAP.paraf=new Uint8Array(await blob.arrayBuffer());CAP.url=URL.createObjectURL(blob);
  $('#cPimg').src=CAP.url;$('#cPimg').hidden=false;$('#cPdel').hidden=false;$('#cOn').checked=true;updChips();status('Paraf siap dipakai di cap.');
}
$('#cPup').onclick=()=>$('#cPfi').click();
$('#cPfi').onchange=async e=>{const f=e.target.files[0];e.target.value='';if(!f)return;const u=URL.createObjectURL(f);await setParaf(u);URL.revokeObjectURL(u)};
$('#cPdel').onclick=()=>{if(CAP.url)URL.revokeObjectURL(CAP.url);CAP.paraf=CAP.url=null;$('#cPimg').hidden=true;$('#cPdel').hidden=true;status('Paraf dihapus dari cap.')};
/* Papan gambar paraf (mouse / jari / pena) */
const pad=$('#pdCv'),pctx=pad.getContext('2d');let pdDown=false,pdLast=null,pdAny=false;
function pdClear(){pctx.clearRect(0,0,pad.width,pad.height);pdAny=false}
$('#cPdraw').onclick=()=>{pdClear();$('#pdDlg').hidden=false};
$('#pdClr').onclick=pdClear;$('#pdNo').onclick=()=>$('#pdDlg').hidden=true;
$('#pdOk').onclick=async()=>{if(!pdAny){status('Papan paraf masih kosong.');return}$('#pdDlg').hidden=true;await setParaf(pad.toDataURL('image/png'))};
const pdPos=e=>{const r=pad.getBoundingClientRect();return [(e.clientX-r.left)*pad.width/r.width,(e.clientY-r.top)*pad.height/r.height]};
pad.addEventListener('pointerdown',e=>{pdDown=true;pdLast=pdPos(e);pad.setPointerCapture(e.pointerId);e.preventDefault()});
pad.addEventListener('pointermove',e=>{if(!pdDown)return;const p=pdPos(e);pctx.strokeStyle='#14233c';pctx.lineWidth=5;pctx.lineCap=pctx.lineJoin='round';pctx.beginPath();pctx.moveTo(...pdLast);pctx.lineTo(...p);pctx.stroke();pdLast=p;pdAny=true});
['pointerup','pointercancel'].forEach(ev=>pad.addEventListener(ev,()=>pdDown=false));
/* Isian cap */
$('#cTg').value=(()=>{const d=new Date();return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`})();
['#cOn','#cTx','#cTg','#cTgOn','#cKt','#cPs','#cWr','#cUk','#cHl'].forEach(id=>{$(id).addEventListener('input',updChips);$(id).addEventListener('change',updChips)});
['#cTx','#cKt','#cTg','#cPs','#cWr','#cUk','#cHl','#cTgOn'].forEach(id=>$(id).addEventListener('change',()=>{if(!$('#cOn').checked){$('#cOn').checked=true;updChips()}}));
/* Pratinjau: susun halaman pertama yang kena cap, lalu tampilkan */
$('#cPv').onclick=async()=>{
  const p=pages.find(q=>capFor(q));if(!p)return;
  const was=$('#cOn').checked;$('#cOn').checked=true;
  try{
    status('Menyusun pratinjau…');const bytes=await build([p]);
    const doc=await pdfjsLib.getDocument({data:bytes,isEvalSupported:false}).promise,pg=await doc.getPage(1);
    const v1=pg.getViewport({scale:1}),vp=pg.getViewport({scale:Math.min(innerWidth*.9,900)/v1.width*(devicePixelRatio>1?1.5:1)}),c=$('#pvCv');
    c.width=vp.width;c.height=vp.height;await pg.render({canvasContext:c.getContext('2d'),viewport:vp}).promise;
    $('#pvDlg').hidden=false;status('Pratinjau halaman '+(pages.indexOf(p)+1));
  }catch(e){status('Gagal pratinjau: '+(e.message||e))}
  finally{$('#cOn').checked=was}
};
$('#pvNo').onclick=()=>$('#pvDlg').hidden=true;

/* ---------- Perkecil ukuran file ---------- */
const fmt=n=>n>=1048576?(n/1048576).toFixed(2)+' MB':Math.round(n/1024)+' KB';
const toJpg=(c,q)=>new Promise(r=>c.toBlob(r,'image/jpeg',q));
/* sc = piksel per poin (2 = ~144 dpi, 1.5 = ~108 dpi). Batas bawah tiap mode menjaga tulisan tetap terbaca. */
const PRESET={
  j:{sc:[2,1.75,1.5],q:[.8,.7,.6]},
  s:{sc:[1.75,1.5,1.25,1.1],q:[.75,.6,.5]},
  k:{sc:[1.5,1.2,1,.8,.65],q:[.7,.55,.4,.3]}
};
/* Target ukuran: "auto" = terkecil yang masih jelas; angka = batas unggah dalam KB; "c" = isi sendiri. Pilihan diingat di perangkat ini. */
const tp=$('#tp');
try{const v=localStorage.getItem('mejapdf.target');if(v&&[...tp.options].some(o=>o.value===v))tp.value=v;const c=localStorage.getItem('mejapdf.targetKB');if(c)$('#tg').value=c}catch(e){}
tp.onchange=()=>{$('#tgw').hidden=tp.value!=='c';try{localStorage.setItem('mejapdf.target',tp.value)}catch(e){}};tp.onchange();
$('#tg').onchange=()=>{try{localStorage.setItem('mejapdf.targetKB',$('#tg').value)}catch(e){}};
function targetBytes(){if(tp.value==='auto')return Infinity;const kb=tp.value==='c'?Math.max(20,+$('#tg').value||500):+tp.value;return kb*1024}
/* Perkecil satu PDF (bytes) ke bawah target. Bila preset belum cukup, resolusi terus diturunkan sampai ±40 dpi. */
async function kecilkan(orig,target,label=''){
  const auto=target===Infinity,pr=PRESET[$('#qm').value],gray=$('#gr').checked;
  const Q=auto?[pr.q[pr.q.length-1]]:pr.q;
  let scs=auto?[pr.sc[pr.sc.length-1]]:[...pr.sc];
  if(!auto){let s=scs[scs.length-1];while(s*.85>=.55){s=Math.round(s*.85*100)/100;scs.push(s)}}
  if(!auto&&orig.length<=target)return {bytes:orig,kept:true};
  const doc=await pdfjsLib.getDocument({data:orig.slice(),isEvalSupported:false}).promise;
  let best=null;
  for(const [si,sc] of scs.entries()){
    const per=[],sz={};Q.forEach(k=>sz[k]=0);
    for(let i=1;i<=doc.numPages;i++){
      status(`${label}Memampatkan halaman ${i}/${doc.numPages} (${Math.round(sc*72)} dpi)…`);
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
      /* hemat waktu: bila separuh halaman saja sudah melewati target pada kualitas terendah, langsung turun resolusi */
      if(!auto&&si<scs.length-1&&i<doc.numPages&&sz[Q[Q.length-1]]*doc.numPages/i>target*1.3)break;
    }
    if(per.length<doc.numPages)continue;
    const fit=Q.find(k=>sz[k]<=target*.97);
    best={per,q:fit||Q[Q.length-1],sc,fit:!!fit};
    if(fit)break;
  }
  status(label+'Menyusun PDF hasil…');
  const out=await PDFDocument.create();
  for(const p of best.per){
    const img=await out.embedJpg(await p.bl[best.q].arrayBuffer()),pg=out.addPage([p.w,p.h]);
    pg.drawImage(img,{x:0,y:0,width:p.w,height:p.h});
  }
  let bytes=await out.save();
  if(bytes.length>=orig.length)bytes=orig;
  return {bytes,best,same:bytes===orig};
}
$('#cp').onclick=async()=>{
  const target=targetBytes(),auto=target===Infinity;
  const fids=[...new Set(pages.filter(p=>p.f).map(p=>p.f))],perFile=$('#pf2').checked&&fids.length>1;
  $('#cp').disabled=$('#dl').disabled=true;
  try{
    const dl=await getSaver();if(!dl){status('Unduhan tidak tersedia di tampilan ini.');return}
    if(perFile){
      /* tiap file sumber diperkecil sendiri-sendiri, diunduh sebagai satu ZIP */
      const zip=new JSZip(),cache={},hasil=[];
      for(const [i,f] of fids.entries()){
        const nm=files[f].name.replace(/\.pdf$/i,''),lb=`File ${i+1}/${fids.length} (${nm}): `;
        status(lb+'Menyusun PDF…');
        const orig=await build(pages.filter(p=>p.f===f),cache),r=await kecilkan(orig,target,lb);
        zip.file(nm+'-kecil.pdf',r.bytes);
        hasil.push(`${nm} ${fmt(orig.length)}→${fmt(r.bytes.length)}${!auto&&r.bytes.length>target?' ⚠ masih di atas batas':''}`);
      }
      await dl('berkas-kecil.zip',await zip.generateAsync({type:'uint8array'}));
      status(`${fids.length} file dalam ZIP: `+hasil.join(' · ')+(pages.some(p=>!p.f)?' (halaman kosong sisipan tidak ikut)':''));
      return;
    }
    status('Menyusun PDF…');
    const orig=await build(),r=await kecilkan(orig,target);
    if(r.kept){await dl(outName('edit'),orig);status(`Ukuran ${fmt(orig.length)} sudah di bawah batas ${fmt(target)}, file disimpan apa adanya (tulisan tetap asli).`);return}
    const bytes=r.bytes,best=r.best;
    await dl(outName('kecil'),bytes);
    if(auto&&r.same)status(`Tidak bisa diperkecil lagi: ${fmt(orig.length)} sudah optimal. PDF ini kemungkinan hasil scan yang sudah terkompres, sehingga menurunkan ukurannya hanya akan membuat tulisan kabur. File disimpan apa adanya.`);
    else if(auto)status(`Otomatis: ${fmt(orig.length)} → ${fmt(bytes.length)}, ukuran terkecil yang masih jelas (${Math.round(best.sc*72)} dpi, kualitas ${Math.round(best.q*100)}%). Teks menjadi gambar.`);
    else if(bytes.length>target)status(`Hasil ${fmt(bytes.length)}, masih di atas batas ${fmt(target)} walau resolusi sudah diturunkan sampai ${Math.round(best.sc*72)} dpi. Coba centang "Abu-abu", pilih mode "Sekecil mungkin", atau pisah file menjadi beberapa bagian (menu Pisah).`);
    else status(`✓ ${fmt(orig.length)} → ${fmt(bytes.length)} (di bawah batas ${fmt(target)}; ${Math.round(best.sc*72)} dpi, kualitas ${Math.round(best.q*100)}%). Teks menjadi gambar.`+(best.sc<1?' Resolusi cukup rendah: periksa apakah tulisan masih terbaca.':''));
  }catch(e){status(e&&e.code==='declined'?'Unduhan dibatalkan.':'Gagal memperkecil PDF: '+(e.message||e))}
  finally{$('#cp').disabled=$('#dl').disabled=!pages.length}
};
const TOOLS={
  gabung:['Gabung','Gabung PDF','Gabungkan beberapa file PDF menjadi satu.'],
  hapus:['Hapus halaman','Hapus halaman PDF','Centang halaman yang tidak diperlukan, lalu hapus.'],
  atur:['Atur urutan','Atur urutan halaman PDF','Seret kartu halaman untuk mengubah urutan.'],
  pisah:['Pisah','Pisah PDF jadi banyak file','Pecah PDF menjadi beberapa file, diunduh sekaligus sebagai satu ZIP.'],
  ekstrak:['Ekstrak','Ekstrak halaman PDF','Pilih halaman yang ingin diambil, lalu unduh sebagai PDF baru.'],
  putar:['Putar & luruskan','Putar & luruskan halaman PDF','Luruskan otomatis halaman hasil scan yang menyamping, terbalik, atau miring. Atau putar manual halaman terpilih (semua halaman bila tidak ada yang dipilih).'],
  ukuran:['Ukuran halaman','Ubah ukuran halaman PDF','Samakan halaman ke A4, A5, A3, Letter, atau Legal.'],
  teks:['Edit halaman','Edit PDF: teks, gambar, sorot','Tambah teks, sorot, sisipkan gambar/TTD, tutup tulisan lama, atau sensor permanen data rahasia.'],
  scan:['Edit Scan','Edit PDF hasil scan','Hapus tulisan sesuai warna kertas, samakan gaya tulisan scan, pindah/salin, atau tukar potongan.'],
  nomor:['Nomor halaman','Tambah nomor halaman PDF','Pilih posisi nomor, lalu unduh.'],
  watermark:['Watermark','Tambah watermark PDF','Ketik teks watermark, lalu unduh.'],
  cap:['Cap salinan','Cap "Salinan sesuai asli"','Bubuhkan cap SALINAN SESUAI ASLI beserta tanggal dan paraf di setiap halaman, lalu unduh.'],
  kecil:['Perkecil','Perkecil ukuran file PDF','Kecilkan sampai di bawah batas unggah (mis. 2 MB) dengan tulisan tetap terbaca.']
};
let curTool='gabung';
function setTool(t){
  curTool=t;
  $('#nav').querySelectorAll('button').forEach(b=>b.classList.toggle('on',b.dataset.t===t));
  {const nv=$('#nav'),b=nv.querySelector('button.on');if(b&&nv.scrollWidth>nv.clientWidth)nv.scrollTo({left:b.offsetLeft-nv.clientWidth/2+b.offsetWidth/2,behavior:'smooth'})}
  document.querySelectorAll('.g').forEach(g=>{const l=g.dataset.t.split(' ');g.hidden=!(l.includes('*')||l.includes(t))});
  $('#ht').textContent=TOOLS[t][1];$('#hd').textContent=TOOLS[t][2];
  if(pages.length){const nf=new Set(pages.filter(p=>p.f).map(p=>p.f)).size;status(`${pages.length} halaman${nf?` dari ${nf} file`:''}${sel.size?`, ${sel.size} dipilih`:''}`)}/* pesan lama tidak terbawa ke menu lain */
  grid.querySelectorAll('.card .ed').forEach(b=>b.textContent=t==='scan'?'Edit Scan':'Edit halaman');
}
$('#nav').innerHTML=Object.entries(TOOLS).map(([k,v])=>`<button data-t="${k}">${v[0]}</button>`).join('');
$('#nav').onclick=e=>{const b=e.target.closest('button');if(b)setTool(b.dataset.t)};
$('#openScan').onclick=()=>{if(!pages.length||!window.openScanEd)return;const target=pages.find(p=>sel.has(p.id))||pages[0];openScanEd(target)};
/* Putar satu halaman d derajat (kelipatan 90, + = searah jarum jam); hasil edit ikut berputar. */
function turnPage(p,d){
  d=((d%360)+360)%360;
  for(let k=0;k<d/90;k++){
    p.rot=(p.rot+90)%360;
    p.rects=p.rects.map(r=>({...r,x:Math.max(0,1-r.y-r.h),y:r.x,w:r.h,h:r.w}));
    p.texts=p.texts.map(t=>({...t,x:Math.min(1,Math.max(0,1-t.y)),y:t.x}));
    p.imgs=p.imgs.map(it=>({...it,x:Math.min(1,Math.max(0,1-it.y)),y:it.x}));
  }
}
const turn=d=>{
  pushHist();
  pages.filter(p=>!sel.size||sel.has(p.id)).forEach(p=>{turnPage(p,d);p._ragu=false});
  render();
};
/* ---------- Luruskan otomatis ---------- */
/* Gambar halaman seperti yang tampak sekarang (abu-abu, sisi terpanjang 900 px) untuk dideteksi. */
async function grayOf(p){
  const c=document.createElement('canvas');
  if(p.scan){
    const im=await loadImg(p.scan.url);if(!im)return null;
    const dr=((p.rot-(p.scan.rot||0))%360+360)%360,sw=dr%180!==0,iw=im.naturalWidth,ih=im.naturalHeight,k=900/Math.max(iw,ih);
    c.width=Math.round((sw?ih:iw)*k);c.height=Math.round((sw?iw:ih)*k);const x=c.getContext('2d');
    x.fillStyle='#fff';x.fillRect(0,0,c.width,c.height);x.translate(c.width/2,c.height/2);x.rotate(dr*Math.PI/180);x.drawImage(im,-iw*k/2,-ih*k/2,iw*k,ih*k);
  }else{
    const pg=await files[p.f].doc.getPage(p.n),v1=pg.getViewport({scale:1,rotation:((p.r0||0)+p.rot)%360});
    const vp=pg.getViewport({scale:900/Math.max(v1.width,v1.height),rotation:((p.r0||0)+p.rot)%360});
    c.width=Math.ceil(vp.width);c.height=Math.ceil(vp.height);const x=c.getContext('2d');
    x.fillStyle='#fff';x.fillRect(0,0,c.width,c.height);await pg.render({canvasContext:x,viewport:vp}).promise;
  }
  const W=c.width,H=c.height,d=c.getContext('2d').getImageData(0,0,W,H).data,g=new Uint8Array(W*H);
  for(let i=0,j=0;i<g.length;i++,j+=4)g[i]=(d[j]*.299+d[j+1]*.587+d[j+2]*.114)|0;
  c.width=c.height=0;return {g,W,H};
}
$('#lr').onclick=async()=>{
  if(!window.Luruskan){status('Modul luruskan.js gagal dimuat. Muat ulang halaman.');return}
  const target=pages.filter(p=>p.f&&(!sel.size||sel.has(p.id)));if(!target.length)return;
  const b=$('#lr');b.disabled=true;pushHist();
  try{
    const hasil=new Map();
    for(const [i,p] of target.entries()){
      status(`Memeriksa arah halaman ${i+1}/${target.length}…`);
      await new Promise(r=>setTimeout(r));/* beri kesempatan layar diperbarui */
      const im=await grayOf(p);if(im)hasil.set(p,Luruskan.detect(im.g,im.W,im.H));
    }
    /* Halaman yang ragu atas/bawah mengikuti arah mayoritas halaman yakin dari FILE YANG SAMA dengan sumbu yang sama
       (satu file biasanya dipindai dengan arah yang sama). */
    const ikut=(p,axis)=>{const c={};for(const [q,r] of hasil)if(q.f===p.f&&r.status==='ok'&&r.axis===axis)c[r.rot]=(c[r.rot]||0)+1;
      const e=Object.entries(c).sort((x,y)=>y[1]-x[1]);return e.length&&e[0][1]>=2&&(e.length===1||e[0][1]>=2*e[1][1])?+e[0][0]:null};
    let diputar=0,dimiring=0,diikutkan=0;const ragu=[];
    for(const [p,r] of hasil){
      const no=pages.indexOf(p)+1;p._ragu=false;
      if(r.status==='kosong')continue;
      if(r.status==='ragu-sumbu'){p._ragu=true;ragu.push(no);continue}
      let rot=r.rot;
      /* ragu atas/bawah: ikut halaman lain di file yang sama; bila tidak ada yang bisa diikuti, JANGAN diputar */
      if(r.status==='ragu-atas'){const m=ikut(p,r.axis);if(m!==null){rot=m;diikutkan++}else{rot=0;p._ragu=true;ragu.push(no)}}
      if(rot){turnPage(p,rot);diputar++}
      const sk=Math.abs(r.skew)>=0.3?r.skew:0;if(sk)dimiring++;p.sk=sk;
    }
    render();
    status(`Luruskan: ${target.length} halaman diperiksa — ${diputar} diputar, ${dimiring} diluruskan kemiringannya`+(diikutkan?`, ${diikutkan} mengikuti arah halaman lain di file yang sama`:'')+(ragu.length?`. Arah kurang yakin di halaman ${ragu.join(', ')} (ditandai ⚠): cek, lalu pakai "Balik 180°" atau putar bila perlu.`:'. Periksa hasilnya; Ctrl+Z untuk membatalkan.'));
  }catch(e){status('Gagal meluruskan: '+(e.message||e))}
  finally{b.disabled=!pages.length}
};
$('#r180').onclick=()=>turn(180);
$('#sk0').onclick=()=>{pushHist();pages.filter(p=>!sel.size||sel.has(p.id)).forEach(p=>p.sk=0);render();status('Kemiringan dikembalikan seperti semula.')};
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
/* ---------- Bantuan ---------- */
const hl=$('#hlDlg');
$('#hlToc').innerHTML=[...document.querySelectorAll('#hlBody section')].map(s=>`<button type="button" data-h="${s.id}">${s.dataset.j}</button>`).join('');
function openHelp(id){
  hl.hidden=false;const s=document.getElementById(id)||document.getElementById('h-mulai');
  $('#hlToc').querySelectorAll('button').forEach(b=>b.classList.toggle('on',b.dataset.h===s.id));
  document.querySelectorAll('#hlBody section').forEach(x=>x.classList.toggle('now',x===s));
  $('#hlBody').scrollTop=s.offsetTop-$('#hlBody').offsetTop-8;$('#hlNo').focus();
  const tb=$('#hlToc button.on'),tc=$('#hlToc');if(tb){tc.scrollLeft=tb.offsetLeft-tc.clientWidth/2+tb.offsetWidth/2;tc.scrollTop=tb.offsetTop-tc.clientHeight/2}
}
$('#help').onclick=()=>openHelp(pages.length?'h-'+curTool:'h-mulai');
$('#help2').onclick=()=>openHelp('h-mulai');
$('#hlNo').onclick=()=>hl.hidden=true;
hl.addEventListener('click',e=>{if(e.target===hl)hl.hidden=true});
$('#hlToc').onclick=e=>{const b=e.target.closest('button');if(b)openHelp(b.dataset.h)};
window.addEventListener('keydown',e=>{
  if(e.key==='F1'){e.preventDefault();hl.hidden?$('#help').click():hl.hidden=true}
  else if(e.key==='Escape'){for(const d of ['#hlDlg','#pvDlg','#pdDlg'])if(!$(d).hidden){$(d).hidden=true;e.stopPropagation();break}}
},true);
setTool('gabung');
render();
