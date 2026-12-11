/* Editor PDF Scan (100% client-side di browser) */
(()=>{
const DARK=160,REF_DPI=400,MAX_SCAN_UNDO=15;
const HELP={
  geser:'Seret objek yang belum selesai (kotak biru) untuk menggesernya. Panah = 1 px, Shift+Panah = 10 px.',
  hapus:'Seret kotak di atas tulisan yang ingin dihapus. Area ditutup dengan warna kertas di sekitarnya.',
  gaya:'Seret kotak mengelilingi angka atau huruf KAPITAL yang sudah ada (hindari garis tabel). Ukuran, warna, ketebalan & kelembutan akan disalin otomatis.',
  teks:'Klik tepat di garis dasar tulisan (rata kanan: ujung kanan; rata kiri: ujung kiri), lalu ketik teks. Geser dengan mouse/panah, F2 = ubah teks, Enter = terapkan.',
  pindah:'Seret kotak mengelilingi tulisan scan, lalu seret potongannya ke tempat tujuan. Enter = terapkan, Esc = batal.',
  tukar:'Seret kotak di tulisan pertama (garis oranye), lalu seret kotak di tulisan kedua. Keduanya ditukar dan disejajarkan sesuai pilihan Rata.'
};

let scPage=null,scIdx=0,scDpi=250,scZoom=1,scTool='hapus';
let scWork=null,scCtx=null,scUndo=[],scDirty=false,scSessionDirty=false,scPre=null,scPreScans=null;
let scFloat=null,scSwapA=null,scDrag=null,scParamTimer=null;

const elEd=$('#scEd'),elView=$('#scView'),elStage=$('#scStage'),elCv=$('#scCv'),elOv=$('#scOv');
const elBand=$('#scBand'),elSwap=$('#scSwap'),elFloat=$('#scFloat'),elFloatBar=$('#scFloatBar');
const scStatus=t=>{$('#scSt').textContent=t};
const hexToRgb=h=>[parseInt(h.slice(1,3),16),parseInt(h.slice(3,5),16),parseInt(h.slice(5,7),16)];
const rgbToHex=([r,g,b])=>'#'+[r,g,b].map(v=>Math.max(0,Math.min(255,Math.round(v))).toString(16).padStart(2,'0')).join('');
const clampBox=(x0,y0,x1,y1,w,h)=>[Math.max(0,Math.min(x0,x1)),Math.max(0,Math.min(y0,y1)),Math.min(w,Math.max(x0,x1)),Math.min(h,Math.max(y0,y1))].map(v=>Math.round(v));

function parseFont(val){
  const [fam,b]=val.split('|');
  return{fam,bold:b==='1'};
}
function cssFont(val,px){
  const {fam,bold}=parseFont(val);
  return `${bold?'bold ':''}${Math.max(1,Math.round(px))}px ${fam}`;
}

/* ---------- Pengolahan gambar ---------- */
function paperColor(ctx,box,ring=6){
  const W=ctx.canvas.width,H=ctx.canvas.height;
  const [x0,y0,x1,y1]=clampBox(box[0]-ring,box[1]-ring,box[2]+ring,box[3]+ring,W,H);
  const w=x1-x0,h=y1-y0;
  if(w<=0||h<=0)return[255,255,255];
  const d=ctx.getImageData(x0,y0,w,h).data;
  const step=Math.max(1,Math.floor((w*h)/10000));
  const rs=[],gs=[],bs=[];
  for(let i=0;i<w*h;i+=step){
    const o=i*4,r=d[o],g=d[o+1],b=d[o+2];
    if((r+g+b)/3>185){rs.push(r);gs.push(g);bs.push(b)}
  }
  if(rs.length<10)return[255,255,255];
  const med=a=>{a.sort((x,y)=>x-y);return a[a.length>>1]};
  return[med(rs),med(gs),med(bs)];
}

function toGray(rgba,w,h){
  const g=new Uint8Array(w*h);
  for(let i=0;i<w*h;i++){const o=i*4;g[i]=Math.round(0.299*rgba[o]+0.587*rgba[o+1]+0.114*rgba[o+2])}
  return g;
}

function removeLines(gray,w,h){
  const g=new Uint8Array(gray);
  if(w>20){
    const rows=[];
    for(let y=0;y<h;y++){
      let c=0,off=y*w;
      for(let x=0;x<w;x++)if(g[off+x]<DARK)c++;
      if(c>=0.5*w)rows.push(y);
    }
    for(const y of rows){
      for(let yy=Math.max(0,y-2);yy<Math.min(h,y+3);yy++)g.fill(255,yy*w,(yy+1)*w);
    }
  }
  if(h>20){
    const cols=[];
    for(let x=0;x<w;x++){
      let c=0;
      for(let y=0;y<h;y++)if(g[y*w+x]<DARK)c++;
      if(c>=0.5*h)cols.push(x);
    }
    for(const x of cols){
      for(let xx=Math.max(0,x-2);xx<Math.min(w,x+3);xx++){
        for(let y=0;y<h;y++)g[y*w+xx]=255;
      }
    }
  }
  return g;
}

function inkBbox(ctx,box,thr=DARK){
  const W=ctx.canvas.width,H=ctx.canvas.height;
  const [x0,y0,x1,y1]=clampBox(box[0],box[1],box[2],box[3],W,H);
  const w=x1-x0,h=y1-y0;
  if(w<=0||h<=0)return null;
  const g=removeLines(toGray(ctx.getImageData(x0,y0,w,h).data,w,h),w,h);
  let minX=w,minY=h,maxX=-1,maxY=-1;
  for(let y=0;y<h;y++){
    for(let x=0;x<w;x++){
      if(g[y*w+x]<thr){
        if(x<minX)minX=x;if(x>maxX)maxX=x;
        if(y<minY)minY=y;if(y>maxY)maxY=y;
      }
    }
  }
  if(maxX<minX)return null;
  return[x0+minX,y0+minY,x0+maxX+1,y0+maxY+1];
}

function gaussianBlurAlpha(src,w,h,sigma){
  if(sigma<=0)return src;
  const rad=Math.max(1,Math.ceil(sigma*3));
  const ker=new Float32Array(rad*2+1);
  let sum=0;
  for(let i=-rad;i<=rad;i++){const v=Math.exp(-(i*i)/(2*sigma*sigma));ker[i+rad]=v;sum+=v}
  for(let i=0;i<ker.length;i++)ker[i]/=sum;
  const tmp=new Float32Array(w*h),out=new Uint8ClampedArray(w*h);
  for(let y=0;y<h;y++){
    const row=y*w;
    for(let x=0;x<w;x++){
      let acc=0;
      for(let k=-rad;k<=rad;k++){
        const xx=Math.max(0,Math.min(w-1,x+k));
        acc+=src[row+xx]*ker[k+rad];
      }
      tmp[row+x]=acc;
    }
  }
  for(let y=0;y<h;y++){
    const row=y*w;
    for(let x=0;x<w;x++){
      let acc=0;
      for(let k=-rad;k<=rad;k++){
        const yy=Math.max(0,Math.min(h-1,y+k));
        acc+=tmp[yy*w+x]*ker[k+rad];
      }
      out[row+x]=Math.round(acc);
    }
  }
  return out;
}

function renderTextMask(text,fontVal,pxSize,anchorXY,align,stroke,blur){
  const mc=document.createElement('canvas'),mx=mc.getContext('2d');
  const fnt=cssFont(fontVal,pxSize);
  mx.font=fnt;
  const m=mx.measureText(text);
  const asc=Math.ceil(m.actualBoundingBoxAscent||pxSize*0.8);
  const desc=Math.ceil(m.actualBoundingBoxDescent||pxSize*0.2);
  const tw=Math.max(1,Math.ceil(m.width));
  const pad=Math.ceil(stroke+blur*3+6);
  const mw=tw+pad*2,mh=asc+desc+pad*2;
  mc.width=mw;mc.height=mh;
  mx.font=fnt;
  mx.textBaseline='alphabetic';
  mx.textAlign='left';
  if(stroke>0){
    mx.lineWidth=stroke*2;mx.lineJoin='round';mx.strokeStyle='#fff';
    mx.strokeText(text,pad,pad+asc);
  }
  mx.fillStyle='#fff';
  mx.fillText(text,pad,pad+asc);
  const img=mx.getImageData(0,0,mw,mh).data;
  let alpha=new Uint8ClampedArray(mw*mh);
  for(let i=0;i<mw*mh;i++)alpha[i]=img[i*4+3];
  if(blur>0)alpha=gaussianBlurAlpha(alpha,mw,mh,blur);
  let minX=mw,minY=mh,maxX=-1,maxY=-1;
  for(let y=0;y<mh;y++){
    for(let x=0;x<mw;x++){
      if(alpha[y*mw+x]>4){if(x<minX)minX=x;if(x>maxX)maxX=x;if(y<minY)minY=y;if(y>maxY)maxY=y}
    }
  }
  if(maxX<minX){minX=0;minY=0;maxX=mw-1;maxY=mh-1}
  const ax=Math.round(anchorXY[0]),ay=Math.round(anchorXY[1]);
  const ox=align==='kiri'?ax-pad:align==='kanan'?ax-tw-pad:ax-Math.round(tw/2)-pad;
  const oy=ay-asc-pad;
  return{alpha,w:mw,h:mh,ox,oy,bbox:[ox+minX,oy+minY,ox+maxX+1,oy+maxY+1]};
}

function compositeMask(dstCtx,mask,colorRgb){
  const W=dstCtx.canvas.width,H=dstCtx.canvas.height;
  const x0=Math.max(0,mask.ox),y0=Math.max(0,mask.oy);
  const x1=Math.min(W,mask.ox+mask.w),y1=Math.min(H,mask.oy+mask.h);
  const cw=x1-x0,ch=y1-y0;
  if(cw<=0||ch<=0)return;
  const id=dstCtx.getImageData(x0,y0,cw,ch),d=id.data;
  const [cr,cg,cb]=colorRgb;
  for(let y=0;y<ch;y++){
    const sy=y0-mask.oy+y;
    for(let x=0;x<cw;x++){
      const sx=x0-mask.ox+x;
      const a=mask.alpha[sy*mask.w+sx]/255;
      if(!a)continue;
      const o=(y*cw+x)*4,ia=1-a;
      d[o]=Math.round(d[o]*ia+cr*a);
      d[o+1]=Math.round(d[o+1]*ia+cg*a);
      d[o+2]=Math.round(d[o+2]*ia+cb*a);
    }
  }
  dstCtx.putImageData(id,x0,y0);
}

function pasteDarker(dstCtx,patch,dx,dy){
  const W=dstCtx.canvas.width,H=dstCtx.canvas.height;
  const x0=Math.max(0,dx),y0=Math.max(0,dy);
  const x1=Math.min(W,dx+patch.width),y1=Math.min(H,dy+patch.height);
  const cw=x1-x0,ch=y1-y0;
  if(cw<=0||ch<=0)return;
  const dst=dstCtx.getImageData(x0,y0,cw,ch),dd=dst.data,pd=patch.data;
  for(let y=0;y<ch;y++){
    const sy=y0-dy+y;
    for(let x=0;x<cw;x++){
      const sx=x0-dx+x,doff=(y*cw+x)*4,poff=(sy*patch.width+sx)*4;
      if(pd[poff]<dd[doff])dd[doff]=pd[poff];
      if(pd[poff+1]<dd[doff+1])dd[doff+1]=pd[poff+1];
      if(pd[poff+2]<dd[doff+2])dd[doff+2]=pd[poff+2];
    }
  }
  dstCtx.putImageData(dst,x0,y0);
}

function glyphHeight(gray,w,h){
  const rows=new Int32Array(h);
  let mx=0;
  for(let y=0;y<h;y++){
    let c=0,off=y*w;
    for(let x=0;x<w;x++)if(gray[off+x]<DARK)c++;
    rows[y]=c;if(c>mx)mx=c;
  }
  if(!mx)return h;
  const lim=mx*0.15;
  let first=-1,last=-1;
  for(let y=0;y<h;y++){if(rows[y]>=lim){if(first<0)first=y;last=y}}
  return first<0?h:last-first+1;
}

function textMetricsFromGray(gray,w,h){
  let sum=0,cnt=0;
  const runs=[];
  for(let y=0;y<h;y++){
    let run=0,off=y*w;
    for(let x=0;x<w;x++){
      const v=gray[off+x];
      if(v<DARK){sum+=v;cnt++;run++}
      else if(run){runs.push(run);run=0}
    }
    if(run)runs.push(run);
  }
  if(!cnt)return null;
  runs.sort((a,b)=>a-b);
  return[sum/cnt,runs.length?runs[runs.length>>1]:1];
}

function calibrateStyle(ctx,box,fontVal){
  const W=ctx.canvas.width,H=ctx.canvas.height;
  const [bx0,by0,bx1,by1]=clampBox(box[0],box[1],box[2],box[3],W,H);
  const sw=bx1-bx0,sh=by1-by0;
  if(sw<3||sh<3)return null;
  const rgba=ctx.getImageData(bx0,by0,sw,sh).data;
  const g0=removeLines(toGray(rgba,sw,sh),sw,sh);
  let minX=sw,minY=sh,maxX=-1,maxY=-1;
  for(let y=0;y<sh;y++){
    for(let x=0;x<sw;x++){
      if(g0[y*sw+x]<DARK){if(x<minX)minX=x;if(x>maxX)maxX=x;if(y<minY)minY=y;if(y>maxY)maxY=y}
    }
  }
  if(maxX<minX)return null;
  const cw=maxX-minX+1,ch=maxY-minY+1;
  const cg=new Uint8Array(cw*ch);
  let sr=0,sg=0,sb=0,ic=0;
  for(let y=0;y<ch;y++){
    for(let x=0;x<cw;x++){
      const si=(minY+y)*sw+(minX+x),v=g0[si];
      cg[y*cw+x]=v;
      if(v<DARK){const o=si*4;sr+=rgba[o];sg+=rgba[o+1];sb+=rgba[o+2];ic++}
    }
  }
  const inkH=glyphHeight(cg,cw,ch);
  const tc=document.createElement('canvas').getContext('2d');
  tc.font=cssFont(fontVal,200);
  const m8=tc.measureText('8');
  const h8=m8.actualBoundingBoxAscent||144;
  const pxSize=Math.max(4,inkH/(h8/200));
  const target=textMetricsFromGray(cg,cw,ch);
  if(!target)return null;
  const [tDark,tRun]=target;
  const tint=ic?[sr/ic,sg/ic,sb/ic]:[0,0,0];

  let best=null;
  for(const stroke of [0,1,2,3]){
    for(const blur of [0,0.4,0.8,1.2,1.6,2.0,2.5]){
      const mask=renderTextMask('8086 2357',fontVal,pxSize,[0,pxSize],'kiri',stroke,blur);
      const mw=mask.w,mh=mask.h,ma=mask.alpha;
      for(let col=0;col<=140;col+=10){
        let dSum=0,dCnt=0;
        const runs=[];
        for(let y=0;y<mh;y++){
          let run=0,off=y*mw;
          for(let x=0;x<mw;x++){
            const a=ma[off+x]/255;
            const v=a?255*(1-a)+col*a:255;
            if(v<DARK){dSum+=v;dCnt++;run++}
            else if(run){runs.push(run);run=0}
          }
          if(run)runs.push(run);
        }
        if(!dCnt)continue;
        runs.sort((a,b)=>a-b);
        const mDark=dSum/dCnt,mRun=runs.length?runs[runs.length>>1]:1;
        const err=((mDark-tDark)/15)**2+((mRun-tRun)/Math.max(1,tRun*0.25))**2;
        if(!best||err<best.err)best={err,stroke,blur,col};
      }
    }
  }
  if(!best)return null;
  const avg=(tint[0]+tint[1]+tint[2])/3||1;
  const color=tint.map(c=>Math.max(0,Math.min(255,Math.round(best.col*(avg>5?c/avg:1)))));
  return{pxSize,stroke:best.stroke,blur:best.blur,color};
}

/* ---------- State & tampilan ---------- */
function cloneCanvas(src){
  const c=document.createElement('canvas');c.width=src.width;c.height=src.height;
  c.getContext('2d').drawImage(src,0,0);return c;
}

function pushScanUndo(){
  scUndo.push(scCtx.getImageData(0,0,scWork.width,scWork.height));
  if(scUndo.length>MAX_SCAN_UNDO)scUndo.shift();
  scDirty=true;scSessionDirty=true;
  $('#scUndo').disabled=!scUndo.length;
}

function refreshScanView(){
  if(!scWork)return;
  elCv.width=scWork.width;elCv.height=scWork.height;
  elCv.getContext('2d').drawImage(scWork,0,0);
  elStage.style.width=(scWork.width*scZoom)+'px';
  elStage.style.height=(scWork.height*scZoom)+'px';
  $('#scZl').textContent=Math.round(scZoom*100)+'%';
  redrawOverlays();
}

function boxToPct(el,b){
  const W=scWork.width,H=scWork.height;
  el.style.left=(b[0]/W*100)+'%';el.style.top=(b[1]/H*100)+'%';
  el.style.width=((b[2]-b[0])/W*100)+'%';el.style.height=((b[3]-b[1])/H*100)+'%';
}

function redrawOverlays(){
  if(scFloat&&scFloat.bbox){elFloat.hidden=false;boxToPct(elFloat,scFloat.bbox)}
  else elFloat.hidden=true;
  if(scSwapA){elSwap.hidden=false;boxToPct(elSwap,scSwapA)}
  else elSwap.hidden=true;
  elFloatBar.hidden=!scFloat;
  $('#scEditTxt').hidden=!(scFloat&&scFloat.kind==='text');
}

function setScanZoom(z){
  scZoom=Math.max(0.05,Math.min(4,z));
  refreshScanView();
}

function fitScanWidth(){
  if(!scWork)return;
  const vw=Math.max(200,elView.clientWidth-40);
  setScanZoom(vw/scWork.width);
}

function setScanTool(t){
  commitFloat();
  scSwapA=null;scTool=t;
  $('#scTools').querySelectorAll('button').forEach(b=>b.classList.toggle('on',b.dataset.st===t));
  elOv.className='scov '+t;
  $('#scHelp').textContent=HELP[t];
  scStatus(HELP[t]);
  redrawOverlays();
}

function uiParams(){
  const sizePt=Math.max(4,Math.min(120,+$('#scSize').value||11));
  const stroke=Math.max(0,Math.min(4,+$('#scStroke').value||0));
  const blur=Math.max(0,Math.min(3,+$('#scBlur').value||0));
  const k=scDpi/REF_DPI;
  return{pxSize:sizePt*scDpi/72,stroke:Math.round(stroke*k),blur:blur*k};
}

function renderFloat(){
  if(!scFloat)return;
  scCtx.putImageData(scFloat.under,0,0);
  if(scFloat.kind==='text'){
    const {pxSize,stroke,blur}=uiParams();
    const mask=renderTextMask(scFloat.text,$('#scFont').value,pxSize,scFloat.pos,$('#scAlign').value,stroke,blur);
    compositeMask(scCtx,mask,hexToRgb($('#scColor').value));
    scFloat.bbox=mask.bbox;
  }else{
    const x=Math.round(scFloat.pos[0]),y=Math.round(scFloat.pos[1]);
    pasteDarker(scCtx,scFloat.patch,x,y);
    scFloat.bbox=[x,y,x+scFloat.patch.width,y+scFloat.patch.height];
  }
  refreshScanView();
}

function commitFloat(){
  if(!scFloat)return;
  scFloat=null;
  redrawOverlays();
  scStatus('Diterapkan. '+HELP[scTool]);
}

function cancelFloat(){
  if(scFloat){
    if(scUndo.length)scCtx.putImageData(scUndo.pop(),0,0);
    else scCtx.putImageData(scFloat.under,0,0);
    scFloat=null;
    $('#scUndo').disabled=!scUndo.length;
    refreshScanView();
    scStatus('Dibatalkan.');
  }else if(scSwapA){
    scSwapA=null;redrawOverlays();scStatus('Pilihan tukar dibatalkan.');
  }
}

function undoScan(){
  if(scFloat){cancelFloat();return}
  if(!scUndo.length){scStatus('Tidak ada yang bisa diurungkan.');return}
  scCtx.putImageData(scUndo.pop(),0,0);
  scDirty=true;
  $('#scUndo').disabled=!scUndo.length;
  refreshScanView();
  scStatus('Diurungkan.');
}

function nudgeFloat(dx,dy){
  if(!scFloat)return;
  scFloat.pos=[scFloat.pos[0]+dx,scFloat.pos[1]+dy];
  renderFloat();
}

/* ---------- Modal tanya teks ---------- */
let askResolve=null;
function askText(title,init=''){
  $('#scAskTitle').textContent=title;
  $('#scAskIn').value=init;
  $('#scAsk').hidden=false;
  setTimeout(()=>{$('#scAskIn').focus();$('#scAskIn').select()},10);
  return new Promise(res=>{askResolve=res});
}
function closeAsk(val){
  $('#scAsk').hidden=true;
  const r=askResolve;askResolve=null;if(r)r(val);
}
$('#scAskOk').onclick=()=>closeAsk($('#scAskIn').value);
$('#scAskNo').onclick=()=>closeAsk(null);
$('#scAskIn').addEventListener('keydown',e=>{
  if(e.key==='Enter'){e.preventDefault();closeAsk($('#scAskIn').value)}
  else if(e.key==='Escape'){e.preventDefault();closeAsk(null)}
});

/* ---------- Muat & simpan halaman ke p.scan ---------- */
async function loadScanPage(idx){
  scIdx=idx;scPage=pages[idx];scUndo=[];scDirty=false;scFloat=null;scSwapA=null;
  $('#scUndo').disabled=true;
  $('#scPg').textContent=`Hal ${idx+1} / ${pages.length}`;
  $('#scPrev').disabled=idx<=0;
  $('#scNext').disabled=idx>=pages.length-1;
  scStatus('Memuat gambar halaman…');

  const p=scPage;
  scWork=document.createElement('canvas');
  if(p.scan){
    const im=new Image();
    await new Promise(r=>{im.onload=r;im.onerror=r;im.src=p.scan.url});
    const iw=im.naturalWidth||p.scan.w,ih=im.naturalHeight||p.scan.h;
    const dr=((p.rot-(p.scan.rot||0))%360+360)%360,sw=dr%180!==0;
    scWork.width=sw?ih:iw;scWork.height=sw?iw:ih;
    scDpi=p.scan.dpi;
    scCtx=scWork.getContext('2d',{willReadFrequently:true});
    if(dr){scCtx.translate(scWork.width/2,scWork.height/2);scCtx.rotate(dr*Math.PI/180);scCtx.drawImage(im,-iw/2,-ih/2);scCtx.setTransform(1,0,0,1,0,0)}
    else scCtx.drawImage(im,0,0);
  }else if(p.f===0){
    const sw=p.rot%180!==0,pw=sw?p.h:p.w,ph=sw?p.w:p.h;
    scDpi=Math.min(250,Math.floor(3200*72/Math.max(pw,ph)));
    const sc=scDpi/72;
    scWork.width=Math.round(pw*sc);scWork.height=Math.round(ph*sc);
    scCtx=scWork.getContext('2d',{willReadFrequently:true});
    scCtx.fillStyle='#fff';scCtx.fillRect(0,0,scWork.width,scWork.height);
  }else{
    const pg=await files[p.f].doc.getPage(p.n);
    const vp1=pg.getViewport({scale:1,rotation:((p.r0||0)+p.rot)%360});
    scDpi=Math.min(250,Math.floor(3200*72/Math.max(vp1.width,vp1.height)));
    const vp=pg.getViewport({scale:scDpi/72,rotation:((p.r0||0)+p.rot)%360});
    scWork.width=Math.ceil(vp.width);scWork.height=Math.ceil(vp.height);
    scCtx=scWork.getContext('2d',{willReadFrequently:true});
    scCtx.fillStyle='#fff';scCtx.fillRect(0,0,scWork.width,scWork.height);
    await pg.render({canvasContext:scCtx,viewport:vp}).promise;
  }
  fitScanWidth();
  scStatus(`Halaman ${idx+1}: ${scWork.width}×${scWork.height} px (±${scDpi} dpi). ${HELP[scTool]}`);
}

async function persistCurrentScanPage(){
  if(!scPage||!scDirty||!scWork)return;
  commitFloat();
  const blob=await new Promise(r=>scWork.toBlob(r,'image/jpeg',0.92));
  const bytes=new Uint8Array(await blob.arrayBuffer());
  const url=URL.createObjectURL(blob);
  scPage.scan={bytes,url,w:scWork.width,h:scWork.height,dpi:scDpi,rot:scPage.rot};
  const c=scPage.el.querySelector('canvas');
  const thW=300,thH=Math.round(300*scWork.height/scWork.width);
  c.width=thW;c.height=thH;c.getContext('2d').drawImage(scWork,0,0,thW,thH);
  scPage.el._rendered=true;scPage.el._render=null;
  scDirty=false;
}

window.openScanEd=async function(p){
  const idx=pages.indexOf(p);if(idx<0)return;
  scPre=snapshot();
  scPreScans=new Map(pages.map(pg=>[pg.id,pg.scan]));
  scSessionDirty=false;
  elEd.hidden=false;
  setScanTool(scTool);
  await loadScanPage(idx);
};

/* ---------- Aksi alat ---------- */
function trimmedBox(box){
  if(!$('#scTrim').checked)return box;
  const b=inkBbox(scCtx,box);
  if(!b)return null;
  const pad=Math.max(2,Math.round(3*scDpi/REF_DPI));
  return clampBox(b[0]-pad,b[1]-pad,b[2]+pad,b[3]+pad,scWork.width,scWork.height);
}

function doErase(box){
  pushScanUndo();
  const col=paperColor(scCtx,box);
  scCtx.fillStyle=rgbToHex(col);
  scCtx.fillRect(box[0],box[1],box[2]-box[0],box[3]-box[1]);
  refreshScanView();
  scStatus('Area dihapus dengan warna kertas. Ctrl+Z untuk urungkan.');
}

function doPick(box){
  const b=trimmedBox(box);
  if(!b){scStatus('Tidak ada tulisan di dalam kotak.');return}
  pushScanUndo();
  const patch=scCtx.getImageData(b[0],b[1],b[2]-b[0],b[3]-b[1]);
  if($('#scMove').checked){
    const col=paperColor(scCtx,b);
    scCtx.fillStyle=rgbToHex(col);
    scCtx.fillRect(b[0],b[1],b[2]-b[0],b[3]-b[1]);
  }
  const under=scCtx.getImageData(0,0,scWork.width,scWork.height);
  scFloat={kind:'patch',patch,pos:[b[0],b[1]],under};
  renderFloat();
  scStatus('Seret potongan (kotak biru) ke tujuan atau geser dengan panah. Enter = terapkan.');
}

function doSwapSelect(box){
  const b=trimmedBox(box);
  if(!b){scStatus('Tidak ada tulisan di dalam kotak.');return}
  if(!scSwapA){
    scSwapA=b;redrawOverlays();
    scStatus('Sekarang seret kotak di tulisan kedua.');
    return;
  }
  const a=scSwapA;scSwapA=null;
  pushScanUndo();
  const pa=scCtx.getImageData(a[0],a[1],a[2]-a[0],a[3]-a[1]);
  const pb=scCtx.getImageData(b[0],b[1],b[2]-b[0],b[3]-b[1]);
  for(const bx of [a,b]){
    scCtx.fillStyle=rgbToHex(paperColor(scCtx,bx));
    scCtx.fillRect(bx[0],bx[1],bx[2]-bx[0],bx[3]-bx[1]);
  }
  const align=$('#scAlign').value;
  const place=(patch,target)=>{
    const tw=target[2]-target[0];
    const x=align==='kiri'?target[0]:align==='kanan'?target[2]-patch.width:target[0]+Math.floor((tw-patch.width)/2);
    const y=target[3]-patch.height;
    pasteDarker(scCtx,patch,x,y);
  };
  place(pa,b);place(pb,a);
  refreshScanView();
  scStatus('Dua potongan ditukar. Jika kurang pas, Ctrl+Z lalu ubah Rata atau pakai Pindah.');
}

function doStyle(box){
  scStatus('Mengukur gaya tulisan…');
  const res=calibrateStyle(scCtx,box,$('#scFont').value);
  if(!res){scStatus('Tidak ada tulisan di dalam kotak.');return}
  const k=REF_DPI/scDpi;
  $('#scSize').value=Math.round(res.pxSize*72/scDpi*10)/10;
  $('#scStroke').value=Math.round(res.stroke*k);
  $('#scBlur').value=Math.round(res.blur*k*10)/10;
  $('#scColor').value=rgbToHex(res.color);
  scStatus(`Gaya disalin: ${$('#scSize').value} pt, tebal ${$('#scStroke').value}, lembut ${$('#scBlur').value}. Pilih "Tulis teks".`);
}

/* ---------- Pointer events ---------- */
function toImg(e){
  const r=elCv.getBoundingClientRect();
  return[(e.clientX-r.left)/r.width*scWork.width,(e.clientY-r.top)/r.height*scWork.height];
}

elOv.addEventListener('pointerdown',async e=>{
  if(!scWork)return;
  const [x,y]=toImg(e);
  if(scFloat&&scFloat.bbox){
    const b=scFloat.bbox,m=8/scZoom;
    if(x>=b[0]-m&&x<=b[2]+m&&y>=b[1]-m&&y<=b[3]+m){
      e.preventDefault();
      scDrag={type:'float',sx:x,sy:y,px:scFloat.pos[0],py:scFloat.pos[1],b0:[...b]};
      try{elOv.setPointerCapture(e.pointerId)}catch(err){}
      return;
    }
    commitFloat();
  }
  if(scTool==='teks'){
    const txt=await askText('Tulis teks');
    if(!txt||!txt.trim())return;
    pushScanUndo();
    const under=scCtx.getImageData(0,0,scWork.width,scWork.height);
    scFloat={kind:'text',text:txt,pos:[x,y],under};
    renderFloat();
    scStatus('Geser dengan mouse/panah. F2 = ubah teks. Enter = terapkan, Esc = batal.');
    return;
  }
  if(scTool==='geser')return;
  e.preventDefault();
  scDrag={type:'band',sx:x,sy:y};
  elBand.hidden=false;boxToPct(elBand,[x,y,x,y]);
  try{elOv.setPointerCapture(e.pointerId)}catch(err){}
});

elOv.addEventListener('dblclick',async()=>{
  if(scFloat&&scFloat.kind==='text'){
    const txt=await askText('Ubah teks',scFloat.text);
    if(txt&&txt.trim()){scFloat.text=txt;renderFloat()}
  }
});

elOv.addEventListener('pointermove',e=>{
  if(!scDrag||!scWork)return;
  const [x,y]=toImg(e);
  if(scDrag.type==='band'){
    boxToPct(elBand,clampBox(scDrag.sx,scDrag.sy,x,y,scWork.width,scWork.height));
  }else{
    const dx=x-scDrag.sx,dy=y-scDrag.sy,b=scDrag.b0;
    boxToPct(elFloat,[b[0]+dx,b[1]+dy,b[2]+dx,b[3]+dy]);
  }
});

elOv.addEventListener('pointerup',e=>{
  if(!scDrag||!scWork)return;
  const d=scDrag;scDrag=null;
  const [x,y]=toImg(e);
  if(d.type==='float'){
    const dx=Math.round(x-d.sx),dy=Math.round(y-d.sy);
    if(dx||dy){scFloat.pos=[d.px+dx,d.py+dy];renderFloat()}
    else redrawOverlays();
    return;
  }
  elBand.hidden=true;
  const box=clampBox(d.sx,d.sy,x,y,scWork.width,scWork.height);
  if(box[2]-box[0]<3||box[3]-box[1]<3)return;
  if(scTool==='hapus')doErase(box);
  else if(scTool==='pindah')doPick(box);
  else if(scTool==='tukar')doSwapSelect(box);
  else if(scTool==='gaya')doStyle(box);
});

elView.addEventListener('wheel',e=>{
  if(!(e.ctrlKey||e.metaKey))return;
  e.preventDefault();
  setScanZoom(scZoom*(e.deltaY<0?1.15:1/1.15));
},{passive:false});

/* ---------- Kontrol UI ---------- */
$('#scTools').onclick=e=>{const b=e.target.closest('button');if(b)setScanTool(b.dataset.st)};
$('#scZo').onclick=()=>setScanZoom(scZoom/1.25);
$('#scZi').onclick=()=>setScanZoom(scZoom*1.25);
$('#scFit').onclick=fitScanWidth;
$('#scZ100').onclick=()=>setScanZoom(1);
$('#scUndo').onclick=undoScan;
$('#scApply').onclick=commitFloat;
$('#scDiscard').onclick=cancelFloat;
$('#scEditTxt').onclick=async()=>{
  if(!scFloat||scFloat.kind!=='text')return;
  const t=await askText('Ubah teks',scFloat.text);
  if(t&&t.trim()){scFloat.text=t;renderFloat()}
};
['#scFont','#scAlign','#scSize','#scStroke','#scBlur','#scColor'].forEach(sel=>{
  $(sel).addEventListener('input',()=>{
    if(!scFloat||scFloat.kind!=='text')return;
    clearTimeout(scParamTimer);
    scParamTimer=setTimeout(renderFloat,80);
  });
});

async function switchPage(next){
  if(next<0||next>=pages.length||next===scIdx)return;
  await persistCurrentScanPage();
  await loadScanPage(next);
}
$('#scPrev').onclick=()=>switchPage(scIdx-1);
$('#scNext').onclick=()=>switchPage(scIdx+1);

$('#scOk').onclick=async()=>{
  await persistCurrentScanPage();
  if(scSessionDirty&&scPre){hist.push(scPre);if(hist.length>40)hist.shift();upUndo()}
  scWork=null;scCtx=null;scUndo=[];scFloat=null;scSwapA=null;scPre=null;scPreScans=null;
  elEd.hidden=true;render();
};

$('#scCancel').onclick=()=>{
  if(scSessionDirty&&!confirm('Batalkan semua perubahan di Editor Scan?'))return;
  if(scPreScans){
    pages.forEach(pg=>{
      const old=scPreScans.get(pg.id);
      if(pg.scan!==old){
        if(pg.scan&&pg.scan.url)try{URL.revokeObjectURL(pg.scan.url)}catch(e){}
        pg.scan=old||null;
        if(!pg.scan&&pg.f!==0)thumb(pg);
        else if(pg.scan){
          const im=new Image();im.onload=()=>{const c=pg.el.querySelector('canvas');c.width=300;c.height=Math.round(300*im.height/im.width);c.getContext('2d').drawImage(im,0,0,c.width,c.height)};im.src=pg.scan.url;
        }
      }
    });
  }
  scWork=null;scCtx=null;scUndo=[];scFloat=null;scSwapA=null;scPre=null;scPreScans=null;
  elEd.hidden=true;render();
};

window.addEventListener('keydown',e=>{
  if(elEd.hidden||!$('#scAsk').hidden)return;
  const tag=document.activeElement&&document.activeElement.tagName;
  if((e.ctrlKey||e.metaKey)&&(e.key==='z'||e.key==='Z')&&!e.shiftKey){e.preventDefault();undoScan();return}
  if(tag==='INPUT'||tag==='SELECT'||tag==='TEXTAREA')return;
  if(e.key==='Enter'&&scFloat){e.preventDefault();commitFloat()}
  else if(e.key==='Escape'){e.preventDefault();if(scFloat||scSwapA)cancelFloat();else $('#scOk').click()}
  else if(e.key==='F2'&&scFloat&&scFloat.kind==='text'){e.preventDefault();$('#scEditTxt').click()}
  else if(scFloat&&['ArrowLeft','ArrowRight','ArrowUp','ArrowDown'].includes(e.key)){
    e.preventDefault();const st=e.shiftKey?10:1;
    nudgeFloat(e.key==='ArrowLeft'?-st:e.key==='ArrowRight'?st:0,e.key==='ArrowUp'?-st:e.key==='ArrowDown'?st:0);
  }
});
})();
