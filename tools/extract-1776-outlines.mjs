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
    else if (mn > 225) k = 7                       // pure white: ocean lettering, leader arrows
    else if (mx - mn < 42 && mx > 110) {
      // Grey British-territory land is warm (r >= b). The anti-aliased fringe of the white
      // ocean lettering is a cool blue-grey (b > r): it is water, not land, or every word in
      // the sea becomes an island.
      k = (b > r + 6) ? 8 : 6   // 8 = cool fringe; resolved below
    }
    else if (mx > 200) k = 7
    cls[i] = k
  }
  // Resolve the cool-grey fringe (8): water if it sits over water, i.e. no colony colour nearby.
  // (White lettering printed ON land keeps its land colour.)
  {
    const fix=new Uint8Array(W*H)
    for(let y=0;y<H;y++)for(let x=0;x<W;x++){
      if(cls[y*W+x]!==8)continue
      let col=0
      for(let dy=-5;dy<=5&&!col;dy++)for(let dx=-5;dx<=5;dx++){const nx=x+dx,ny=y+dy
        if(nx<0||ny<0||nx>=W||ny>=H)continue
        const k=cls[ny*W+nx]; if(k===3||k===4||k===5){col=1;break}}
      fix[y*W+x]=col?6:1
    }
    for(let i=0;i<W*H;i++) if(cls[i]===8) cls[i]=fix[i]
  }
  // barrier = black strokes (dilated 1px) so a thin line still separates regions
  // Dilate the black strokes by one pixel. Read from a separate source array:
  // writing into the array being scanned makes the dilation feed back on
  // itself and swallow the whole image.
  // Close small gaps in the drawn ink lines before using them as barriers.
  // A morphological closing (dilate, then erode) bridges a one or two pixel
  // break in a line without eroding the colony fills around it. A plain wider
  // dilation would chip the colonies apart instead.
  const black = new Uint8Array(W*H)
  for (let i=0;i<W*H;i++) if (cls[i]===2) black[i]=1
  const dil = new Uint8Array(W*H)
  for (let y=0;y<H;y++) for (let x=0;x<W;x++) {
    if (!black[y*W+x]) continue
    for (let dy=-2;dy<=2;dy++) for (let dx=-2;dx<=2;dx++) {
      const nx=x+dx, ny=y+dy
      if (nx<0||ny<0||nx>=W||ny>=H) continue
      dil[ny*W+nx]=1
    }
  }
  // The stroke that separates Rhode Island from Connecticut / Massachusetts is BROKEN in the
  // owner's drawing: its two halves stop ~10 px short of each other (see
  // refs/reference-crops/ref-RI2.png), so the flood leaked from Massachusetts into the wedge.
  // Close the gap LOCALLY: a morphological closing (dilate r, erode r) of the ink in a small
  // window around the break only - never a carved polygon, never a long straight barrier.
  {
    const WX0=612,WX1=655,WY0=754,WY1=772,R=6
    const inWin=(x,y)=>x>=WX0&&x<WX1&&y>=WY0&&y<WY1
    const d2=new Uint8Array(W*H)
    for(let y=WY0-R;y<WY1+R;y++)for(let x=WX0-R;x<WX1+R;x++){
      if(!black[y*W+x])continue
      for(let dy=-R;dy<=R;dy++)for(let dx=-R;dx<=R;dx++) if(dx*dx+dy*dy<=R*R) d2[(y+dy)*W+x+dx]=1
    }
    const closed=new Uint8Array(W*H)
    for(let y=WY0;y<WY1;y++)for(let x=WX0;x<WX1;x++){
      let all=1
      for(let dy=-R;dy<=R&&all;dy++)for(let dx=-R;dx<=R;dx++) if(dx*dx+dy*dy<=R*R&&!d2[(y+dy)*W+x+dx]){all=0;break}
      if(all)closed[y*W+x]=1
    }
    for(let y=WY0;y<WY1;y++)for(let x=WX0;x<WX1;x++) if(closed[y*W+x]&&inWin(x,y)) black[y*W+x]=1
    for(let i=0;i<W*H;i++) dil[i]=0
    for (let y=0;y<H;y++) for (let x=0;x<W;x++) {
      if (!black[y*W+x]) continue
      for (let dy=-2;dy<=2;dy++) for (let dx=-2;dx<=2;dx++) {
        const nx=x+dx, ny=y+dy
        if (nx<0||ny<0||nx>=W||ny>=H) continue
        dil[ny*W+nx]=1
      }
    }
  }
  const barrier = new Uint8Array(W*H)
  for (let y=0;y<H;y++) for (let x=0;x<W;x++) {
    let all = 1
    for (let dy=-2;dy<=2 && all;dy++) for (let dx=-2;dx<=2;dx++) {
      const nx=x+dx, ny=y+dy
      if (nx<0||ny<0||nx>=W||ny>=H) { all = 0; break }
      if (!dil[ny*W+nx]) { all = 0; break }
    }
    if (all) barrier[y*W+x]=1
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
  function isSimple(p){
    const n=p.length
    const ccw=(a,b,c)=>(c[1]-a[1])*(b[0]-a[0])-(b[1]-a[1])*(c[0]-a[0])
    for(let i=0;i<n;i++){const a=p[i],b=p[(i+1)%n]
      for(let j=i+2;j<n;j++){ if(i===0&&j===n-1)continue
        const c=p[j],d=p[(j+1)%n]
        if(ccw(a,c,d)*ccw(b,c,d)<0&&ccw(a,b,c)*ccw(a,b,d)<0)return false }}
    return true
  }
  const DIAG=[]
  // Printed lettering that runs into a colony's edge (the spaced letters along Georgia's southern
  // border) leaves a notch in the flood: ink with the SAME colony directly above and below it.
  // Fill such ink back into that colony (a stroke between two different colonies has different
  // colonies on its two sides, so borders are untouched).
  for (const col of colonies) {
    if (!col.mask || col.name!=='Georgia') continue   // only Georgia carries lettering along its edge
    const add=[]
    for(let y=14;y<H-14;y++)for(let x=0;x<W;x++){
      const i=y*W+x
      if(col.mask[i]||cls[i]!==2)continue
      let up=0,dn=0
      for(let t=1;t<=14;t++){ if(col.mask[i-t*W]){up=1;break} if(cls[i-t*W]!==2&&0)break }
      if(!up)continue
      for(let t=1;t<=14;t++){ if(col.mask[i+t*W]){dn=1;break} if(cls[i+t*W]!==2&&0)break }
      if(dn)add.push(i)
    }
    for(const i of add)col.mask[i]=1
  }
  // The printed colony names are holes in each colony's fill. Fill them, or
  // the traced outline carries the lettering as an interior ring and the game
  // draws a line through the middle of the colony.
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
    for (let i=0;i<W*H;i++) if(!col.mask[i]&&!outside[i]) col.mask[i]=1
  }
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
    // The smoothed ring must be SIMPLE. Chaikin + RDP on a thin spur (Georgia's drawn hook)
    // folds it into a there-and-back sliver that cancels its own winding and shows up as a hole.
    // Walk down from heavy to light smoothing and keep the first ring with no crossing edges.
    let smooth=null
    for(const [rounds,eps] of [[3,1.2],[2,1.0],[2,0.6],[1,0.5],[1,0.3],[0,0.3],[0,0]]){
      const cand=rounds?rdp(chaikin(outer,rounds),eps):(eps?rdp(outer,eps):outer)
      if(isSimple(cand)){smooth=cand;break}
    }
    if(!smooth) smooth=outer
    // tiny colonies (Rhode Island) lose their shape at the default tolerance
    if(smooth.length<24&&col.n<1500){const c2=rdp(chaikin(outer,2),0.35);if(isSimple(c2))smooth=c2}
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
    const strokeInterior=()=>{
      if(cls[i]!==2) return false
      for(const [ax,ay] of [[1,0],[0,1],[1,1],[1,-1]]){
        const side=(sg)=>{ for(let t=1;t<=10;t++){const nx=x+sg*ax*t,ny=y+sg*ay*t
          if(nx<0||ny<0||nx>=W||ny>=H)return 0
          const k=cls[ny*W+nx]
          if(k===2||k===0)continue
          return (k>=3&&k<=6)?1:0 } return 0 }
        if(side(1)&&side(-1)) return true
      }
      return false
    }
    if(!touchesWater && strokeInterior()){ land[i]=1; continue }
    if(touchesWater){
      // Near the coast every stroke is within 2 px of water, so a blanket exemption left the
      // owner's drawn border strokes as small holes. Fill the stroke when it is genuinely
      // INTERIOR: across the stroke (some axis) coloured land continues on BOTH sides. A stroke that
      // is the shoreline itself has water on one side along every axis and stays as it was.
      if(cls[i]!==2) continue
      let interior=false
      for(const [ax,ay] of [[1,0],[0,1],[1,1],[1,-1]]){
        const side=(sg)=>{ for(let t=1;t<=9;t++){const nx=x+sg*ax*t,ny=y+sg*ay*t
          if(nx<0||ny<0||nx>=W||ny>=H)return 0
          const k=cls[ny*W+nx]
          if(k===2||k===0)continue
          return (k>=3&&k<=6)?1:0 } return 0 }
        if(side(1)&&side(-1)){interior=true;break}
      }
      if(!interior) continue
    }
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

  // A stray hairline in the reference near Lake Superior turns into a long
  // thin channel of water. Fill it back in.
  for (let y=600;y<680;y++) for (let x=20;x<55;x++) {
    if (x<0||y<0||x>=W||y>=H) continue
    land[y*W+x]=1
  }
  // The legend box sits in open ocean; clear it and its swatches completely.
  for (let y=1400;y<1655;y++) for (let x=490;x<840;x++) {
    if (x<0||y<0||x>=W||y>=H) continue
    land[y*W+x]=0
  }

  // Close thin cracks in the land: the reference map's ink strokes are a few
  // pixels wide and would otherwise become hairline canals in the terrain.
  // This is a two dimensional closing (dilate, then erode), so a diagonal
  // stroke is closed too - a row-wise scan misses those, and the game then
  // draws a broken, dashed border wherever one runs. The Gulf and Florida
  // coast are left alone: closing there seals the bays.
  {
    const dil = new Uint8Array(W*H)
    for (let y=0;y<H;y++) for (let x=0;x<W;x++) {
      if (!land[y*W+x]) continue
      for (let dy=-2;dy<=2;dy++) for (let dx=-2;dx<=2;dx++) {
        const nx=x+dx, ny=y+dy
        if (nx<0||ny<0||nx>=W||ny>=H) continue
        if (ny > 1490) continue       // leave the Gulf and Florida coast alone
        dil[ny*W+nx]=1
      }
    }
    for (let y=0;y<H;y++) for (let x=0;x<W;x++) {
      let all = 1
      for (let dy=-2;dy<=2 && all;dy++) for (let dx=-2;dx<=2;dx++) {
        const nx=x+dx, ny=y+dy
        if (nx<0||ny<0||nx>=W||ny>=H) { all = 0; break }
        if (!dil[ny*W+nx]) { all = 0; break }
      }
      if (all) land[y*W+x]=1
    }
  }

  // Crop to the sheet region the game will show, and build the land mask PNG.
  const CX0=0, CY0=0, CX1=850, CY1=1990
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
