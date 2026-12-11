import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import assert from 'node:assert/strict';
import { illustrate, removeVisuals } from './visuals.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const site = path.resolve(here, '../..');
const semester = path.resolve(site, '../26-2');
const names = { ml: '머신러닝', dl: '딥러닝' };
const questionRefs = JSON.parse(fs.readFileSync(path.join(here, 'question-references.json'), 'utf8'));
const methods = JSON.parse(fs.readFileSync(path.join(here, 'method-patterns.json'), 'utf8'));
const methodStyle = fs.readFileSync(path.join(here, 'method-practice.css'), 'utf8');
const methodScript = fs.readFileSync(path.join(here, 'method-practice.js'), 'utf8');
const catalog = Object.fromEntries(Object.keys(names).map(course => [
  course, JSON.parse(fs.readFileSync(path.join(here, course + '.json'), 'utf8'))
]));
const text = s => s.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;');

for (const {lessons, entries} of Object.values(catalog)) {
  assert.deepEqual(lessons.map(x => x.n).sort((a,b) => a-b), Array.from({length:15}, (_,i) => i+1));
  const byId = new Map(entries.map(x => [x.id,x]));
  assert.equal(byId.size,entries.length,'Duplicate glossary ID');
  for (const e of entries) {
    assert.match(e.id,/^[a-z0-9]+(?:-[a-z0-9]+)*$/);
    for (const k of ['term','full','def','example','basis']) assert.ok(typeof e[k]==='string' && e[k].trim(), e.id+' '+k);
    assert.match(e.full,/[A-Za-z]/);
    if (e.reference) assert.equal(new URL(e.reference).protocol, 'https:', e.id);
    if (e.family) assert.ok(e.id!==e.family && byId.get(e.family)?.abbr, e.id+' model family');
    if (e.abbr) assert.notEqual(e.abbr.toLowerCase(), e.full.toLowerCase(), e.id);
    assert.ok(e.at.length && e.at.every(n => Number.isInteger(n) && n>=1 && n<=15),e.id);
    assert.ok(!e.aliases || e.aliases.every(a => typeof a==='string' && a.trim()),e.id);
  }
  for (const l of lessons) {
    assert.ok(l.lead && l.foundation.length && new Set(l.foundation).size===l.foundation.length, 'Lesson '+l.n);
    for (const id of l.foundation) assert.ok(byId.get(id)?.at.includes(l.n), 'Lesson '+l.n+' '+id);
  }
}

const begin = name => '<!-- exam-glossary-'+name+' -->';
const end = name => '<!-- /exam-glossary-'+name+' -->';
const mark = (name,html) => begin(name) + html + end(name);
function methodAssets(course) {
  const books = course ? {[course]:methods[course]} : methods;
  for (const [key,groups] of Object.entries(books)) {
    const groupIds = new Set(), assigned = new Set();
    for (const group of groups) {
      assert.match(group.id,/^[a-z]+(?:-[a-z]+)*$/);
      assert.ok(!groupIds.has(group.id) && !group.id.endsWith('-all'));
      groupIds.add(group.id);
      assert.ok(group.questions.length >= 2 && group.steps.length >= 2);
      assert.ok([group.title,group.when,group.example,...group.steps].every(s => typeof s === 'string' && s.trim()),group.id);
      for (const id of group.questions) {
        assert.ok(Object.hasOwn(questionRefs[key],id) && !assigned.has(id),key+' '+id);
        assigned.add(id);
      }
    }
  }
  return mark('methods','<style>' + methodStyle + '</style><script id="method-data" type="application/json">' +
    JSON.stringify(books).replaceAll('<','\\u003c') + '</script><script>' + methodScript + '</script>');
}
function removeBlock(source,name) {
  return source.replace(new RegExp(begin(name)+'[\\s\\S]*?'+end(name),'g'),'');
}
const styles = fs.readFileSync(path.join(here,'glossary.css'),'utf8');
const script = fs.readFileSync(path.join(here,'glossary.js'),'utf8');
const figureStyle = fs.readFileSync(path.join(here,'visuals.css'),'utf8');
const figureScript = fs.readFileSync(path.join(here,'visuals.js'),'utf8');
const payload = JSON.stringify(Object.fromEntries(Object.entries(catalog).map(([k,v])=>[k,v.entries]))).replaceAll('<','\\u003c');
const assets = mark('assets','\n<style id="glossary-style">'+styles+'</style>\n<style id="concept-visual-style">'+figureStyle+'</style>\n<script type="application/json" id="glossary-data">'+payload+'</script>\n<script>'+script+'</script>\n<script>'+figureScript+'</script>\n');
const byCourse = Object.fromEntries(Object.entries(catalog).map(([k,v])=>[k,new Map(v.entries.map(e=>[e.id,e]))]));
const referenceStyle = mark('reference-style', '<style>' +
  '.answer-references{margin:1rem 0;padding:.72rem 0;border-top:1px solid #c2ccd0;break-inside:avoid}' +
  '.answer-references h3{margin:0 0 .25rem;font-size:.94rem;line-height:1.5}' +
  '.answer-references ul{margin:0;padding-left:1.2rem;font-size:.92rem;line-height:1.65;overflow-wrap:anywhere}' +
  '</style>');

function answerReferences(html, subject, dataId) {
  const dataset = html.match(new RegExp('<script\\b[^>]*\\bid="' + dataId + '"[^>]*>([\\s\\S]*?)</script>'));
  assert.ok(dataset, subject + ' 문항 데이터');
  const {questions} = JSON.parse(dataset[1]);
  const refs = questionRefs[subject];
  assert.deepEqual(Object.keys(refs).sort(), questions.map(q => q.id).sort(), subject + ' 풀이 근거 문항');
  const sections = questions.map(q => {
    const labels = refs[q.id];
    assert.ok(Array.isArray(labels) && labels.length && labels.every(label => typeof label === 'string' && label.trim()), subject + ' ' + q.id);
    const items = labels.map(label => '<li>' + text(label) + '</li>').join('');
    return '<section id="ref-' + text(q.id) + '" class="answer-references"><h3>풀이 근거</h3><ul>' + items + '</ul></section>';
  });
  // 채점 전에는 표시되지 않는 템플릿을 과목별 풀이 화면에 둔다.
  return mark('references', '<template id="answerReferences">' + sections.join('\n') + '</template>');
}

function foundations(course, n, notePrefix = null) {
  const l=catalog[course].lessons.find(item=>item.n===n);
  const byId=byCourse[course];
  const first=l.foundation.map(id=>byId.get(id));
  const more=catalog[course].entries.filter(e=>e.at.includes(n) && !l.foundation.includes(e.id))
    .sort((a,b)=>a.term.localeCompare(b.term,'ko'));
  function row(e) {
    const anchor=notePrefix===null?'':' id="'+notePrefix+'lesson-'+n+'-gloss-'+e.id+'" tabindex="-1"';
    const abbr=e.abbr&&!e.term.toLowerCase().includes(e.abbr.toLowerCase())?' · '+text(e.abbr):'';
    const family=byId.get(e.family);
    const familyLabel=family?'<span>계열 명칭 · <span lang="en">'+text(family.abbr)+' ('+text(family.full)+')</span></span>':'';
    return '<div class="gl-row"'+anchor+'><dt><button class="gl-word gl-name" type="button" data-gl-key="'+course+'/'+e.id+'" aria-haspopup="dialog">'+text(e.term)+'</button><span lang="en">'+text(e.full)+abbr+'</span>'+familyLabel+'</dt><dd>'+text(e.def)+'</dd></div>';
  }
  const other=notePrefix===null||!more.length?'':'<details class="gl-more"><summary>이 강의 용어 더 보기 ('+more.length+')</summary><dl>'+more.map(row).join('')+'</dl></details>';
  return mark('foundation','<section class="gl-foundation" data-gl-lesson="'+n+'"><h3>먼저 익힐 용어</h3><p class="gl-lead">'+text(l.lead)+'</p><dl>'+first.map(row).join('')+'</dl>'+other+'</section>');
}
function addNotes(html, course) {
  const coverage={ml:new Set(),dl:new Set()};
  const patched=html.replace(/<article\b[^>]*class="leaf"[^>]*>[\s\S]*?<\/article>/g, article=>{
    const m=article.match(/^<article\b[^>]*\bid="(offline-(ml|dl)-)?lesson-(\d+)"/);
    if(!m)return article;
    const subject=m[2]||course,n=Number(m[3]);
    assert.ok(names[subject] && !coverage[subject].has(n),subject+' '+n);
    coverage[subject].add(n);
    const index=article.indexOf('</h2>');
    assert.ok(index>=0);
    return illustrate(article.slice(0,index+5)+foundations(subject,n,m[1]||'')+article.slice(index+5),subject,n,m[1]||'');
  });
  for(const k of course?[course]:Object.keys(names))assert.equal(coverage[k].size,15,k+' note pages');
  const marker='entries.unshift(...quick);';
  const extension="entries.unshift(...Array.from(page.querySelectorAll('.gl-row'), row=>({id:row.id,name:row.querySelector('.gl-name').textContent,definition:normalize(row.textContent)})));";
  assert.equal(patched.split(marker).length,2,'reader index');
  const indexed=patched.includes(extension)?patched:patched.replace(marker,marker+'\n  '+extension);
  // 인쇄 시 단원 상세는 펼치고, 추가 용어 목록은 독자가 고른 펼침 상태를 유지한다.
  return indexed.replace("document.querySelectorAll('.leaf details')","document.querySelectorAll('.leaf details:not(.gl-more)')");
}
function addBook(html, course) {
  let index=0;
  const out=removeBlock(html,'references').replace(/<template id="examSheets">[\s\S]*?<\/template>/g, template=>{
    const subject=course||['ml','dl'][index];
    index++;
    let count=0;
    const after=template.replace(/(<div data-sheet-no="(\d+)">)(<section class="exam-keys"[^>]*>[\s\S]*?<\/section>)/g,(all,open,num,section)=>{
      if(num==='0')return all;
      count++;return open+foundations(subject,Number(num))+illustrate(section,subject,Number(num),null);
    });
    assert.equal(count,15,subject+' workbook concepts');
    return after + answerReferences(html, subject, course ? 'study-data' : 'data-' + subject);
  });
  assert.equal(index,course?1:2);
  const reasonTag='<ol class="reason-list" data-gl-lesson="${q.lecture || q.lesson}">';
  const scoped=out.replaceAll('<ol class="reason-list">',reasonTag);
  assert.equal(scoped.split(reasonTag).length-1,course?1:2,'선지별 해설의 강의 번호');
  return scoped;
}

function machineLearningFeedback(html, course) {
  const dataId = course === 'ml' ? 'study-data' : 'data-ml';
  const element = new RegExp('(<script\\b[^>]*\\bid="' + dataId + '"[^>]*>)([\\s\\S]*?)(</script>)');
  assert.ok(element.test(html), '머신러닝 문항 데이터');
  return html.replace(element, (original, open, json, close) => {
    const data = JSON.parse(json);
    const official = data.questions.filter(q => q.source === 'official');
    // 배포 저장소에는 HTML만 있다. 원본 저장소에서는 강의별 채점 기록과 문항 번호·정답을 맞춘다.
    if (!fs.existsSync(master)) {
      for (const q of official) assert.ok(q.campusSummary?.trim(), q.id + ' 학교 채점 해설 요지');
      return original;
    }
    const notes = path.join(semester, names.ml, '정리하기');
    for (const {no} of data.lessons) {
      const file = fs.readFileSync(path.join(notes, no + '강.md'), 'utf8');
      const section = file.split(/^## 공식 채점 해설 요지\s*$/m)[1]?.split(/^## /m)[0];
      assert.ok(section, no + '강 학교 채점 기록');
      const questions = official.filter(q => q.lecture === no);
      const rows = [...section.matchAll(/^- \*\*Q(\d+) 정답 (\d+)번\*\*:\s*(\S[^\r\n]*)$/gm)];
      assert.deepEqual(rows.map(m => Number(m[1])).sort((a,b) => a-b),
        questions.map(q => q.no).sort((a,b) => a-b), no + '강 공식 문항 번호');
      for (const [,num,answer,summary] of rows) {
        const q = questions.find(item => item.no === Number(num));
        assert.equal(q.correct + 1, Number(answer), q.id + ' 공식 채점 정답');
        q.campusSummary = summary.trim();
      }
    }
    return open + '\n' + JSON.stringify(data, null, 1).replaceAll('<', '\\u003c') + '\n' + close;
  });
}

function build(source,course,view) {
  let html=removeVisuals(removeBlock(removeBlock(source,'assets'),'foundation'));
  if(view!=='notes' && course!=='dl')html=machineLearningFeedback(html,course);
  if(view!=='book')html=addNotes(html,course);
  if(view!=='notes')html=addBook(html,course);
  assert.equal(html.split('</head>').length,2);
  const before = html.includes('<style id="cram-style">') ? '<style id="cram-style">' : '</head>';
  const extra = view === 'notes' ? '' : referenceStyle + methodAssets(course);
  return removeBlock(removeBlock(html,'reference-style'),'methods').replace(before,()=>assets+extra+before);
}
const master=path.join(semester,'머신러닝_딥러닝_통합학습.html');
const targets=new Map();
function stage(file,course,view) {
  const before=fs.readFileSync(file,'utf8');
  const after=build(before,course,view);
  targets.set(file,{before,after});
  return after;
}
const publicFile=path.join(site,'public/exam-prep/workbook.html');
if (fs.existsSync(master)) {
  for (const [course,subject] of Object.entries(names)) {
    for(const [view,suffix] of [['notes','핵심_학습노트'],['book','개념학습_문제집']])
      stage(path.join(semester,subject,'정리하기',subject+'_'+suffix+'.html'),course,view);
  }
  const joined=stage(master,null,'combined');
  const published=joined.replace('id="cram-data" type="application/json">{"summary":"벼락치기/총정리.html"',
    'id="cram-data" type="application/json">{"summary":"final/cram.html"');
  targets.set(publicFile,{before:fs.readFileSync(publicFile,'utf8'),after:published});
} else {
  stage(publicFile,null,'combined');
}
for(const [file,{before,after}] of targets) {
  if(after===before)continue;
  if(process.argv.includes('--check'))throw Error('Regenerate '+file);
  assert.equal(fs.readFileSync(file,'utf8'),before,'Source changed while rendering');
  const temp=file+'.glossary-'+process.pid+'.tmp';
  try {
    fs.writeFileSync(temp,after,{flag:'wx',mode:fs.statSync(file).mode});
    fs.renameSync(temp,file);
  } finally {if(fs.existsSync(temp))fs.unlinkSync(temp);}
}
console.log(Object.entries(catalog).map(([k,v])=>names[k]+' '+v.lessons.length+'강 · '+v.entries.length+'개 용어').join(' / '));
