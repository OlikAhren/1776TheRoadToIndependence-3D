// 1776-era colony geometry from BetterMap3.jpg: black outline strokes are barriers.
import { chromium } from 'playwright'
import fs from 'fs'
const IMG = process.argv[2], OUT = process.argv[3] || '/tmp/extract3'
const b64 = fs.readFileSync(IMG).toString('base64')
const browser = await chromium.launch({ args: ['--no-sandbox'] })
const page = await browser.newPage()
await page.setContent(`<img id="i" src="data:image/jpeg;base64,${b64}">`)
await page.waitForFunction(() => document.getElementById('i').complete)

const res = await page.evaluate(() => {
  const img = document.getElementById('i'), W = img.naturalWidth, H = img.naturalHeight
  const c = document.createElement('canvas'); c.width = W; c.height = H
  const cx = c.getContext('2d'); cx.drawImage(img, 0, 0)
  const d = cx.getImageData(0, 0, W, H).data
  const cls = new Uint8Array(W * H)
  for (let i = 0, p = 0; i < W * H; i++, p += 4) {
    const r = d[p], g = d[p+1], b = d[p+2], mx = Math.max(r,g,b), mn = Math.min(r,g,b)
    let k = 0
    if (b > r + 40 && b > g + 18) k = 1
    else if (mx < 95) k = 2
    else if (r > 140 && g < r*0.50 && b < r*0.50) k = 3
    else if (g > 80 && r < g*0.60 && b < g*0.65) k = 4
    else if (r > 170 && g > r*0.55 && b < g*0.55) k = 5
    else if (mx - mn < 42 && mx > 110) k = 6
    else if (mx > 200) k = 7
    cls[i] = k
  }
  // barrier = black strokes (dilated 1px) so a thin line still separates regions
  // Dilate the black strokes by one pixel. Read from a separate source array:
  // writing into the array being scanned makes the dilation feed back on
  // itself and swallow the whole image.
  const black = new Uint8Array(W*H)
  for (let i=0;i<W*H;i++) if (cls[i]===2) black[i]=1
  const barrier = new Uint8Array(W*H)
  for (let y=0;y<H;y++) for (let x=0;x<W;x++) {
    if (!black[y*W+x]) continue
    for (let dy=-1;dy<=1;dy++) for (let dx=-1;dx<=1;dx++) {
      const nx=x+dx, ny=y+dy
      if (nx<0||ny<0||nx>=W||ny>=H) continue
      barrier[ny*W+nx]=1
    }
  }
  // Hand-added barrier lines where the drawn outline has gaps that let the
  // flood leak between neighbours: the Connecticut|Rhode Island line and the
  // Massachusetts|Rhode Island corner (read off the map at 8x zoom).
  const MANUAL_BARRIERS = [[621,753,639,800],[612,746,628,762]]
  for (const [x1,y1,x2,y2] of MANUAL_BARRIERS) {
    const steps = Math.ceil(Math.hypot(x2-x1,y2-y1)*2)
    for (let i=0;i<=steps;i++) {
      const x=Math.round(x1+(x2-x1)*i/steps), y=Math.round(y1+(y2-y1)*i/steps)
      for(let dy=-2;dy<=2;dy++)for(let dx=-2;dx<=2;dx++){
        const nx=x+dx,ny=y+dy
        if(nx<0||ny<0||nx>=W||ny>=H)continue
        barrier[ny*W+nx]=1
      }
    }
  }
  const SEEDS = [
    ['New Hampshire', 3, 576, 640], ['Massachusetts', 3, 660, 730], ['Connecticut', 3, 593, 803],
    ['Rhode Island', 3, 638, 775], ['New York', 4, 480, 700], ['Pennsylvania', 4, 416, 916],
    ['New Jersey', 4, 535, 918], ['Delaware', 4, 518, 1002], ['Maryland', 5, 452, 1022],
    ['Virginia', 5, 407, 1123], ['North Carolina', 5, 427, 1263], ['South Carolina', 5, 350, 1392],
    ['Georgia', 5, 276, 1495],
  ]
  // Seed must sit well inside the region: the printed colony names are black
  // lettering, and a seed on a letter cannot flood anywhere.
  function nearestColour(x, y, k) {
    let best=-1, bd=Infinity, fallback=-1, fd=Infinity
    for (let yy=Math.max(0,y-70); yy<Math.min(H,y+70); yy++)
      for (let xx=Math.max(0,x-70); xx<Math.min(W,x+70); xx++) {
        if (cls[yy*W+xx]!==k) continue
        const dd=(xx-x)**2+(yy-y)**2
        if (dd<fd){fd=dd;fallback=yy*W+xx}
        let same=0
        for(let dy=-2;dy<=2;dy++)for(let dx=-2;dx<=2;dx++){
          const nx=xx+dx,ny=yy+dy
          if(nx<0||ny<0||nx>=W||ny>=H)continue
          if(cls[ny*W+nx]===k)same++
        }
        if(same>=18 && dd<bd){bd=dd;best=yy*W+xx}
      }
    return best>=0?best:fallback
  }
  function flood(start, k) {
    const mask=new Uint8Array(W*H), st=[start]; mask[start]=1
    while(st.length){
      const q=st.pop(), x=q%W, y=(q/W)|0
      for(const [nx,ny] of [[x+1,y],[x-1,y],[x,y+1],[x,y-1]]){
        if(nx<0||ny<0||nx>=W||ny>=H)continue
        const m=ny*W+nx
        if(mask[m]||cls[m]!==k||barrier[m])continue
        mask[m]=1; st.push(m)
      }
    }
    return mask
  }
  const colonies=[]
  for (const [name,k,sx,sy] of SEEDS) {
    const seed=nearestColour(sx,sy,k)
    if (seed<0){colonies.push({name,error:'no seed'});continue}
    const mask=flood(seed,k)
    let n=0,sx2=0,sy2=0,x0=W,x1=0,y0=H,y1=0
    for(let i=0;i<W*H;i++) if(mask[i]){const x=i%W,y=(i/W)|0;n++;sx2+=x;sy2+=y;if(x<x0)x0=x;if(x>x1)x1=x;if(y<y0)y0=y;if(y>y1)y1=y}
    colonies.push({name, mask, n, cx:sx2/n, cy:sy2/n, x0,x1,y0,y1, seed:[seed%W,(seed/W)|0]})
  }
  // Crack following: trace the exact boundary between filled and empty pixels.
  // Marching squares through cell midpoints loses half the area on diagonals;
  // following the pixel cracks is exact, so the traced area equals the pixel
  // count and a wrong extraction is immediately visible.
  function contour(mask){
    const filled=(x,y)=>(x<0||y<0||x>=W||y>=H)?0:mask[y*W+x]
    const edges=[]
    for(let y=0;y<H;y++)for(let x=0;x<W;x++){
      if(!filled(x,y))continue
      if(!filled(x,y-1))edges.push([[x,y],[x+1,y]])
      if(!filled(x+1,y))edges.push([[x+1,y],[x+1,y+1]])
      if(!filled(x,y+1))edges.push([[x+1,y+1],[x,y+1]])
      if(!filled(x-1,y))edges.push([[x,y+1],[x,y]])
    }
    const key=p=>p[0]+','+p[1]
    const map=new Map()
    for(const e of edges){const k=key(e[0]);if(!map.has(k))map.set(k,[]);map.get(k).push(e)}
    const used=new Set(),loops=[]
    for(const e of edges){
      if(used.has(e))continue
      const loop=[e[0]];used.add(e);let cur=e[1]
      for(let g=0;g<4000000;g++){
        loop.push(cur)
        const cands=(map.get(key(cur))||[]).filter(c=>!used.has(c))
        if(!cands.length)break
        const nxt=cands[0];used.add(nxt);cur=nxt[1]
        if(key(cur)===key(loop[0])){loop.pop();break}
      }
      if(loop.length>3)loops.push(loop)
    }
    return loops
  }
  const area=p=>{let a=0;for(let i=0,j=p.length-1;i<p.length;j=i++)a+=p[j][0]*p[i][1]-p[i][0]*p[j][1];return Math.abs(a/2)}
  function rdp(pts,eps){
    if(pts.length<3)return pts
    const keep=new Uint8Array(pts.length);keep[0]=keep[pts.length-1]=1
    const stack=[[0,pts.length-1]]
    while(stack.length){
      const [a,b]=stack.pop();let max=0,idx=-1
      const [ax,ay]=pts[a],[bx,by]=pts[b]
      const dx=bx-ax,dy=by-ay,len=Math.hypot(dx,dy)
      for(let i=a+1;i<b;i++){const [px,py]=pts[i]
        const dist=len<1e-9?Math.hypot(px-ax,py-ay):Math.abs((px-ax)*dy-(py-ay)*dx)/len
        if(dist>max){max=dist;idx=i}}
      if(max>eps&&idx>0){keep[idx]=1;stack.push([a,idx]);stack.push([idx,b])}
    }
    return pts.filter((_,i)=>keep[i])
  }
  function chaikin(p,rounds){for(let r=0;r<rounds;r++){const q=[];for(let i=0;i<p.length;i++){const a=p[i],b=p[(i+1)%p.length]
    q.push([a[0]*0.75+b[0]*0.25,a[1]*0.75+b[1]*0.25]);q.push([a[0]*0.25+b[0]*0.75,a[1]*0.25+b[1]*0.75])}p=q}return p}
  const DIAG=[]
  const outColonies=[]
  for(const col of colonies){
    if(col.mask){ let cnt=0; for(let i=0;i<W*H;i++) if(col.mask[i]) cnt++;
      const dbgLoops = contour(col.mask)
      DIAG.push({ name: col.name, px: cnt, loops: dbgLoops.length, sizes: dbgLoops.slice(0,3).map(l=>l.length) }) }
    if(col.error){outColonies.push({name:col.name,error:col.error});continue}
    const loops=contour(col.mask)
    let outer=null,oa=-1
    for(const l of loops){const a=area(l);if(a>oa){oa=a;outer=l}}
    if(!outer){outColonies.push({name:col.name,error:'no contour',n:col.n,seed:col.seed,bbox:[col.x0,col.y0,col.x1,col.y1]});continue}
    const smooth=rdp(chaikin(outer,3),1.2)
    const tracedArea=area(smooth)
    const expected=col.n
    outColonies.push({name:col.name,n:col.n,cx:col.cx,cy:col.cy,bbox:[col.x0,col.y0,col.x1,col.y1],
      seed:col.seed, tracedArea:Math.round(tracedArea), areaOK:Math.abs(tracedArea-expected)/expected<0.12,
      points:smooth.map(([x,y])=>[+x.toFixed(1),+y.toFixed(1)])})
  }
  // land mask: grey land + the 13 colonies, minus the legend box
  const land=new Uint8Array(W*H)
  for(let i=0;i<W*H;i++) if(cls[i]===6) land[i]=1
  for(const col of colonies) if(col.mask) for(let i=0;i<W*H;i++) if(col.mask[i]) land[i]=1
  // legend: grey component in the lower right, not touching the mainland
  {
    const seen=new Uint8Array(W*H)
    for(let s=0;s<W*H;s++){
      if(seen[s]||cls[s]!==6)continue
      const st=[s];seen[s]=1;const pix=[]
      while(st.length){const q=st.pop();pix.push(q);const x=q%W,y=(q/W)|0
        for(const [nx,ny] of [[x+1,y],[x-1,y],[x,y+1],[x,y-1]]){if(nx<0||ny<0||nx>=W||ny>=H)continue
          const m=ny*W+nx;if(!seen[m]&&cls[m]===6){seen[m]=1;st.push(m)}}}
      let sx=0,sy=0
      for(const q of pix){sx+=q%W;sy+=(q/W)|0}
      const cx=sx/pix.length, cy=sy/pix.length
      if(cx>450&&cy>1350&&pix.length<80000) for(const q of pix) land[q]=0
    }
  }
  // Fill the printed colony names and the drawn boundary strokes back in as
  // land: a dark pixel sitting inside a coloured colony belongs to the land.
  // (A component-based fill does not work here - the strokes run into the
  // coastline, so every label ends up connected to the map edge.)
  for (let y=3;y<H-3;y++) for (let x=3;x<W-3;x++) {
    const i=y*W+x
    if (cls[i]===1) continue                 // water stays water
    // A stroke that touches water is part of the shoreline drawing; leave it.
    let touchesWater=false
    for(let dy=-2;dy<=2;dy++)for(let dx=-2;dx<=2;dx++){
      const nx=x+dx,ny=y+dy
      if(nx<0||ny<0||nx>=W||ny>=H)continue
      if(cls[ny*W+nx]===1){touchesWater=true}
    }
    if(touchesWater) continue
    let coloured=0
    for(let dy=-3;dy<=3;dy++)for(let dx=-3;dx<=3;dx++){
      const k=cls[(y+dy)*W+(x+dx)]
      if(k===3||k===4||k===5||k===6) coloured++
    }
    if (coloured>=12) land[i]=1
  }

  // Fill the printed names inside each colony. A hole is "inside" a colony if
  // it cannot be reached from outside the colony without crossing the colony's
  // own fill - so flood the outside first, then whatever is left is a hole.
  for (const col of colonies) {
    if (!col.mask) continue
    const outside = new Uint8Array(W*H)
    const st = []
    for (let x=0;x<W;x++) { st.push(x); st.push((H-1)*W+x) }
    for (let y=0;y<H;y++) { st.push(y*W); st.push(y*W+W-1) }
    for (const q of st) if (!col.mask[q]) outside[q]=1
    while (st.length) {
      const q=st.pop(), x=q%W, y=(q/W)|0
      for(const [nx,ny] of [[x+1,y],[x-1,y],[x,y+1],[x,y-1]]){
        if(nx<0||ny<0||nx>=W||ny>=H)continue
        const m=ny*W+nx
        if(!outside[m]&&!col.mask[m]){outside[m]=1;st.push(m)}
      }
    }
    for(let i=0;i<W*H;i++) if(!col.mask[i]&&!outside[i]) land[i]=1
  }

  // The legend box sits in open ocean; clear it and its swatches completely.
  for (let y=1400;y<1655;y++) for (let x=490;x<840;x++) {
    if (x<0||y<0||x>=W||y>=H) continue
    land[y*W+x]=0
  }

  // Close thin cracks in the land: the reference map's ink strokes are a few
  // pixels wide and would otherwise become hairline canals in the terrain.
  // Only short runs with land close on both sides are closed, so the narrow
  // straits and the inlets stay open.
  for (let y=0;y<H;y++) {
    let x=0
    while (x<W) {
      if (land[y*W+x]) { x++; continue }
      const s=x
      while (x<W && !land[y*W+x]) x++
      const len=x-s
      if (len>0 && len<=7) {
        let lw=false,rw=false
        for (let k=s-1;k>=Math.max(0,s-9);k--) if (land[y*W+k]) { lw=true; break }
        for (let k=x;k<Math.min(W,x+9);k++) if (land[y*W+k]) { rw=true; break }
        if (lw&&rw) for (let k=s;k<x;k++) land[y*W+k]=1
      }
    }
  }

  // Crop to the sheet region the game will show, and build the land mask PNG.
  const CX0=0, CY0=0, CX1=850, CY1=1700
  const cw=CX1-CX0, ch=CY1-CY0
  const mc=document.createElement('canvas'); mc.width=cw; mc.height=ch
  const mctx=mc.getContext('2d')
  const mid=mctx.createImageData(cw,ch)
  for(let y=0;y<ch;y++)for(let x=0;x<cw;x++){
    const o=(y*cw+x)*4
    const v=land[(y+CY0)*W+(x+CX0)]?255:0
    mid.data[o]=v;mid.data[o+1]=v;mid.data[o+2]=v;mid.data[o+3]=255
  }
  mctx.putImageData(mid,0,0)
  // label anchor per colony: pole of inaccessibility of its mask
  function pole(mask){
    const INF=1e9
    const dist=new Float32Array(W*H).fill(INF)
    for(let y=0;y<H;y++)for(let x=0;x<W;x++){
      const i=y*W+x; if(!mask[i])continue
      const edge=(x===0||y===0||x===W-1||y===H-1||!mask[i-1]||!mask[i+1]||!mask[i-W]||!mask[i+W])
      if(edge){dist[i]=1;continue}
      let m=INF
      if(x>0)m=Math.min(m,dist[i-1]); if(y>0)m=Math.min(m,dist[i-W])
      if(x>0&&y>0)m=Math.min(m,dist[i-W-1]+1.414); if(x<W-1&&y>0)m=Math.min(m,dist[i-W+1]+1.414)
      dist[i]=m===INF?INF:m+1
    }
    for(let y=H-1;y>=0;y--)for(let x=W-1;x>=0;x--){
      const i=y*W+x; if(!mask[i])continue
      let m=dist[i]
      if(x<W-1)m=Math.min(m,dist[i+1]); if(y<H-1)m=Math.min(m,dist[i+W])
      if(x<W-1&&y<H-1)m=Math.min(m,dist[i+W+1]+1.414); if(x>0&&y<H-1)m=Math.min(m,dist[i+W-1]+1.414)
      dist[i]=m
    }
    let best=-1,bx=0,by=0
    for(let i=0;i<W*H;i++) if(mask[i]&&dist[i]>best){best=dist[i];bx=i%W;by=(i/W)|0}
    return {x:bx,y:by,r:best}
  }
  for(const col of outColonies){ if(col.error) continue; const m=new Uint8Array(W*H)
    // rebuild mask from the saved polygon? no: use the flood masks directly
    const src=colonies.find(c=>c.name===col.name)
    if(src&&src.mask){ for(const q of src.mask) m[q]=1; const p=pole(m); col.anchor=[p.x,p.y,p.r] } }
  return { W, H, colonies: outColonies, land, DIAG, maskPng: mc.toDataURL('image/png'), crop:[CX0,CY0,CX1,CY1] }
})
console.log('image', res.W, 'x', res.H)
for (const d of res.DIAG) console.log('  DBG', d.name, 'px', d.px, 'loops', d.loops, JSON.stringify(d.sizes))
for (const c of res.colonies) {
  if (c.error) { console.log(`  ${c.name.padEnd(15)} ${c.error}`); continue }
  if (c.error) { console.log(`  ${c.name.padEnd(15)} ERROR ${c.error}`); continue }
  console.log(`  ${c.name.padEnd(15)} px=${String(c.n).padStart(6)} tracedArea=${String(c.tracedArea).padStart(6)} ${c.areaOK?'OK':'*** AREA MISMATCH ***'} pts=${c.points.length}`)
}
fs.writeFileSync(`${OUT}/landmask.png`, Buffer.from(res.maskPng.split(',')[1], 'base64'))
fs.writeFileSync(`${OUT}/colony-polys.json`, JSON.stringify({ W: res.W, H: res.H, crop: res.crop, colonies: res.colonies }))
console.log('wrote colony-polys.json')
await browser.close()
