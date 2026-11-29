import assert from 'node:assert/strict';
import fs from 'node:fs';

const escape = value => String(value).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
const palette = new Set(['accent','dim','warm']);
const tone = item => palette.has(item.tone) ? ' cv-'+item.tone : '';
const marker = (name, html) => '<!-- exam-visual-'+name+' -->'+html+'<!-- /exam-visual-'+name+' -->';
const plain = html => html.replace(/<[^>]*>/g,'').trim();
// 이 종횡비는 CSS의 좌표 평면과 같아야 선분의 끝점이 점과 일치한다.
const plotRatio = 2.4;
const pct = n => Number(n.toFixed(4));
const tick = n => Number(n.toPrecision(5)).toString();
const pointTypes = ['dots','line','line-dots'];
const catalogs = Object.fromEntries(['ml','dl'].map(course=>{
  const data=JSON.parse(fs.readFileSync(new URL('./'+course+'-visuals.json',import.meta.url)));
  assert.deepEqual(data.map(l=>l.lesson).sort((a,b)=>a-b),Array.from({length:15},(_,i)=>i+1));
  return [course,new Map(data.map(l=>[l.lesson,l.figures]))];
}));

function flow(f) {
  assert.ok(f.nodes.length>=2 && f.nodes.length<=5);
  return '<ol class="cv-flow" style="--cv-steps:'+f.nodes.length+'">'+f.nodes.map(n=>{
    assert.ok(n.label);
    return '<li class="cv-node'+tone(n)+'"><strong>'+escape(n.label)+'</strong>'+(n.value===undefined?'':'<span>'+escape(n.value)+'</span>')+'</li>';
  }).join('')+'</ol>';
}
function numberInCell(v) {
  if (Number.isFinite(v))return v;
  if(typeof v!=='string')return NaN;
  const parts=v.match(/^([−-]?\d+(?:\.\d+)?)(?:\/(\d+(?:\.\d+)?))?$/);
  if(!parts)return NaN;
  return Number(parts[1].replace('−','-'))/Number(parts[2]||1);
}
function matrix(f) {
  const {rows,cols,cells,marks=[]}=f;
  assert.ok(rows.length && cols.length && cells.length===rows.length && cells.every(row=>row.length===cols.length));
  assert.ok(marks.every(([r,c])=>Number.isInteger(r)&&Number.isInteger(c)&&r>=0&&c>=0&&r<rows.length&&c<cols.length));
  const marked = new Set(marks.map(([r,c])=>r+','+c));
  const numeric=cells.flat().map(numberInCell).filter(Number.isFinite);
  const min=Math.min(...numeric,0), max=Math.max(...numeric,1);
  const head='<thead><tr><td aria-hidden="true"></td>'+cols.map(c=>'<th scope="col">'+escape(c)+'</th>').join('')+'</tr></thead>';
  const body=rows.map((r,i)=>'<tr><th scope="row">'+escape(r)+'</th>'+cells[i].map((c,j)=>{
    const measured=numberInCell(c);
    const markedCell=marked.has(i+','+j), value=Number.isFinite(measured)?(measured-min)/(max-min):0;
    const tint=Number.isFinite(measured)?' style="--cv-shade:'+pct(0.02+0.22*value)+'"':'';
    return '<td'+(markedCell?' class="cv-mark"':'')+tint+'>'+(markedCell?'<span class="cv-screen">강조한 칸 </span>':'')+escape(c)+'</td>';
  }).join('')+'</tr>').join('');
  return '<div class="cv-matrix-wrap" tabindex="0" role="region" aria-label="행과 열로 읽는 그림"><table class="cv-matrix">'+head+'<tbody>'+body+'</tbody></table></div>';
}
function bars(f) {
  assert.ok(Number.isFinite(f.max)&&f.max>0&&f.bars.length);
  const list=f.bars.map(b=>{
    assert.ok(b.label&&Number.isFinite(b.value)&&b.value>=0&&b.value<=f.max);
    return '<li class="cv-bar'+tone(b)+'"><span class="cv-bar-name">'+escape(b.label)+'</span><span class="cv-track" aria-hidden="true"><i style="width:'+pct(b.value/f.max*100)+'%"></i></span><strong>'+escape(b.value)+'</strong></li>';
  }).join('');
  return '<div class="cv-bars"><p class="cv-scale">눈금 0 – '+escape(f.max)+(f.unit?' · '+escape(f.unit):'')+'</p><ul>'+list+'</ul></div>';
}
function plot(f) {
  const {xRange:[x0,x1],yRange:[y0,y1]}=f;
  assert.ok([x0,x1,y0,y1].every(Number.isFinite)&&x1>x0&&y1>y0&&f.xLabel&&f.yLabel&&f.series.length);
  let marks='';
  const legend=[], coordinates=[];
  for(const [i,s] of f.series.entries()){
    assert.ok(s.label&&pointTypes.includes(s.style)&&s.points.length);
    const points=s.points.map(([x,y])=>{
      assert.ok(Number.isFinite(x)&&Number.isFinite(y)&&x>=x0-1e-7&&x<=x1+1e-7&&y>=y0-1e-7&&y<=y1+1e-7,'좌표 범위 '+s.label+' '+x+','+y);
      return [(x-x0)/(x1-x0)*100,(y-y0)/(y1-y0)*100];
    });
    let drawing='';
    if(s.style!=='dots') for(let j=1;j<points.length;j++){
      const [x,y]=points[j-1], dx=points[j][0]-x, dy=(points[j][1]-y)/plotRatio;
      const angle=Math.atan2(-dy,dx)*180/Math.PI;
      drawing+='<i class="cv-line" style="left:'+pct(x)+'%;bottom:'+pct(y)+'%;width:'+pct(Math.hypot(dx,dy))+'%;transform:rotate('+pct(angle)+'deg)"></i>';
    }
    if(s.style!=='line')for(const [x,y] of points)drawing+='<b class="cv-dot" style="left:'+pct(x)+'%;bottom:'+pct(y)+'%"></b>';
    const series='cv-series-'+i%5;
    marks+='<span class="cv-series '+series+'">'+drawing+'</span>';
    legend.push('<li class="'+series+'" data-cv-style="'+s.style+'"><i aria-hidden="true"></i>'+escape(s.label)+'</li>');
    coordinates.push('<li><b>'+escape(s.label)+'</b> '+s.points.map(p=>'('+escape(p.join(', '))+')').join(' · ')+'</li>');
  }
  const grid='<div class="cv-y-ticks"><span>'+tick(y1)+'</span><span>'+tick((y0+y1)/2)+'</span><span>'+tick(y0)+'</span></div><div class="cv-plane" style="aspect-ratio:'+plotRatio+'">'+marks+'</div><div class="cv-x-ticks"><span>'+tick(x0)+'</span><span>'+tick((x0+x1)/2)+'</span><span>'+tick(x1)+'</span></div>';
  return '<div class="cv-plot"><p class="cv-axis-y">'+escape(f.yLabel)+'</p><div class="cv-cartesian" aria-hidden="true">'+grid+'</div><p class="cv-axis-x">'+escape(f.xLabel)+'</p><ul class="cv-legend">'+legend.join('')+'</ul><details class="cv-values"><summary>좌표값 보기</summary><ul>'+coordinates.join('')+'</ul></details></div>';
}
// 넓은 화면은 층을 가로로, 좁은 화면은 세로로 배치한다. 같은 간선을 두 좌표계로 그린다.
function connector(x,y,endX,endY,ratio,prefix) {
  const dx=endX-x,dy=(endY-y)/ratio;
  return '--'+prefix+'x:'+pct(x)+'%;--'+prefix+'y:'+pct(y)+'%;--'+prefix+'w:'+pct(Math.hypot(dx,dy))+'%;--'+prefix+'a:'+pct(Math.atan2(dy,dx)*180/Math.PI)+'deg;';
}
function network(f) {
  const layers=f.layers.length, loc=new Map(), desktopRatio=2.1,mobileRatio=3/layers;
  const nodeW=100/(layers*1.42), mobileH=100/(layers*1.65);
  assert.ok(layers>=2 && layers<=4 && f.edges.length);
  let nodes='';
  for(const [i,layer] of f.layers.entries()){
    assert.ok(layer.length>=1 && layer.length<=3);
    for(const [j,n] of layer.entries()){
      assert.ok(n.id && n.label && !loc.has(n.id));
      const x=(i+.5)*100/layers,y=(j+.5)*100/layer.length;
      loc.set(n.id,{i,x,y,label:n.label});
      const pos='--nx:'+pct(x)+'%;--ny:'+pct(y)+'%;--mw:'+pct(Math.min(52,88/layer.length))+'%;';
      nodes+='<div class="cv-unit'+tone(n)+'" style="'+pos+'"><strong>'+escape(n.label)+'</strong>'+(n.value===undefined?'':'<span>'+escape(n.value)+'</span>')+'</div>';
    }
  }
  let wires='',labels='',list='';
  for(const [from,to,weight] of f.edges){
    const a=loc.get(from),b=loc.get(to);
    assert.ok(a && b && b.i===a.i+1,'연결망의 인접 층 '+from+' → '+to);
    const bounds=connector(a.x+nodeW/2,a.y,b.x-nodeW/2,b.y,desktopRatio,'wide')
      +connector(a.y,a.x+mobileH/2,b.y,b.x-mobileH/2,mobileRatio,'small');
    wires+='<i class="cv-wire" style="'+bounds+'"></i>';
    if(weight!==undefined){
      const mid='--nx:'+pct((a.x+b.x)/2)+'%;--ny:'+pct((a.y+b.y)/2)+'%;';
      labels+='<span class="cv-edge-tag" style="'+mid+'">'+escape(weight)+'</span>';
    }
    list+='<li>'+escape(a.label)+' → '+escape(b.label)+(weight===undefined?'':' · '+escape(weight))+'</li>';
  }
  const sizing='--net-ratio:'+desktopRatio+';--net-mobile:'+mobileRatio+';--nw:'+pct(nodeW)+'%;--mh:'+pct(mobileH)+'%;';
  return '<div class="cv-network" style="'+sizing+'"><div class="cv-wires" aria-hidden="true">'+wires+labels+'</div>'+nodes+'</div><details class="cv-values"><summary>연결 읽기</summary><ul>'+list+'</ul></details>';
}
const renderers={flow,matrix,bars,plot,network};
function framePanel(f,i) {
  assert.ok(f.label && f.insight && renderers[f.type]);
  return '<div class="cv-frame" data-cv-frame="'+i+'" data-cv-label="'+escape(f.label)+'"'+(i?' hidden':'')+'><div class="cv-drawing">'+renderers[f.type](f)+'</div><p class="cv-insight">'+escape(f.insight)+'</p></div>';
}
function preset(key,value,label,active) {
  return '<button type="button" data-cv-'+key+'="'+escape(value)+'" aria-pressed="'+(active?'true':'false')+'">'+escape(label)+'</button>';
}
function collection(figures,anchor,keywords,n) {
  const tabs=figures.map((f,i)=>preset('pick',f.id,f.title,i===0)).join('');
  const panels=figures.map((f,i)=>{
    assert.ok(/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(f.id) && f.title && f.basis && f.frames.length>=2);
    assert.equal(new Set(f.frames.map(frame=>frame.label)).size,f.frames.length,f.id+' 비교 조건');
    const scales=new Map();
    for(const v of f.frames){
      const key=v.type==='plot'?'plot/'+v.xLabel+'/'+v.yLabel:v.type==='bars'?'bars/'+v.unit:null;
      if(!key)continue;
      const domain=v.type==='plot'?[v.xRange,v.yRange]:v.max;
      if(scales.has(key))assert.deepEqual(domain,scales.get(key),f.id+' 비교 조건의 눈금');
      scales.set(key,domain);
    }
    const topics=f.keys.map(k=>keywords[k-1]).join(' · ');
    const states=f.frames.map((v,j)=>preset('preset',j,v.label,j===0)).join('');
    return '<figure class="cv-figure" data-cv-figure="'+f.id+'"'+(i?' hidden':'')+'><figcaption><small>'+escape(topics)+'</small><h4 tabindex="-1">'+escape(f.title)+'</h4></figcaption><div class="cv-presets" role="group" aria-label="'+escape(f.title)+' 비교 조건">'+states+'</div>'+f.frames.map(framePanel).join('')+'<p class="cv-source">'+escape(f.basis)+'</p></figure>';
  }).join('');
  return marker('gallery','<section class="concept-figures" data-cv-lesson="'+n+'"'+(anchor?' id="'+anchor+'" tabindex="-1"':'')+'><h3>그림으로 보는 핵심 개념</h3><div class="cv-picks" role="group" aria-label="개념 그림 선택">'+tabs+'</div>'+panels+'</section>');
}

// 강의마다 실제 핵심 개념표의 모든 행이 그림에 연결되어야 한다.
export function illustrate(html,course,n,prefix) {
  const figures=catalogs[course].get(n);
  assert.ok(figures?.length && new Set(figures.map(f=>f.id)).size===figures.length);
  const where=/<section\b[^>]*\bclass="exam-keys"[^>]*>[\s\S]*?<\/section>/;
  assert.ok(where.test(html),course+' '+n+'강 핵심 개념표');
  return html.replace(where,section=>{
    const keywords=[];
    const body=section.replace(/(<span class="keyword-label">)([\s\S]*?)(<\/span>)/g,(all,open,label)=>{
      const name=plain(label), row=keywords.push(name);
      const match=figures.filter(f=>f.keys.includes(row));
      assert.ok(match.length,course+' '+n+'강 '+row+' '+name+'에 연결된 그림');
      const buttons=match.map(f=>'<button type="button" class="cv-open" data-cv-open="'+f.id+'" aria-label="'+escape(name+' 그림 보기 · '+f.title)+'">그림 보기</button>').join('');
      return all+marker('link',buttons);
    });
    assert.ok(keywords.length && figures.every(f=>f.keys.length && f.keys.every(k=>Number.isInteger(k)&&k>=1&&k<=keywords.length)),course+' '+n+'강 그림 연결 범위');
    return body+collection(figures,prefix===null?'':prefix+'lesson-'+n+'-figures',keywords,n);
  });
}
export function removeVisuals(html) {
  return html.replace(/<!-- exam-visual-(gallery|link) -->[\s\S]*?<!-- \/exam-visual-\1 -->/g,'');
}
