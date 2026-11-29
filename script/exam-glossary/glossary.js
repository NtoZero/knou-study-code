(() => {
  'use strict';
  function start() {
    const payload = document.getElementById('glossary-data');
    const context=document.getElementById('gl-review-context');
    const review=context && JSON.parse(context.textContent);
    const switcher = document.querySelector('.subject-switch');
    const course = review?.course || document.body.dataset.activeCourse || document.body.dataset.course || switcher?.dataset.course;
    if (!payload || !['ml','dl'].includes(course)) return;
    const combined = Boolean(document.body.dataset.activeCourse);
    const notes = Boolean(document.querySelector('#reading .leaf'));
    const subjects = {ml:'머신러닝',dl:'딥러닝'};
    const catalog = JSON.parse(payload.textContent);
    const normalize = s => s.normalize('NFKC').toLowerCase().replace(/[\s_\-‐‑–·]/g,'');
    const entries = [];
    const byKey = new Map();
    const spellings = new Map();
    for (const [c,terms] of Object.entries(catalog)) {
      for (const t of terms) {
        const names = [...new Set([t.term,t.full,t.abbr,...(t.aliases || [])].filter(Boolean))];
        const entry = {...t, course:c, key:c+'/'+t.id, names, normalized:names.map(normalize)};
        entries.push(entry);
        byKey.set(entry.key,entry);
        for (const name of names) {
          const key = normalize(name);
          if (!spellings.has(key)) spellings.set(key,[]);
          if (!spellings.get(key).includes(entry)) spellings.get(key).push(entry);
        }
      }
    }
    function el(tag,cls,value) {
      const node = document.createElement(tag);
      if (cls) node.className = cls;
      if (value!==undefined) node.textContent=value;
      return node;
    }
    function button(label,cls) {
      const b=el('button',cls,label);
      b.type='button';
      return b;
    }
    function labeledSelect(title,options) {
      const label=el('label','gl-select-label',title),select=el('select');
      for (const [value,caption] of options) select.add(new Option(caption,value));
      label.append(select);
      return {label,select};
    }
    function fullName(e) {
      return e.full + (e.abbr && normalize(e.abbr)!==normalize(e.full)?' ('+e.abbr+')':'');
    }
    function familyOf(e) { return e.family && byKey.get(e.course+'/'+e.family); }
    function addFamily(parent,e) {
      const f=familyOf(e);
      if(f)parent.append(el('span','gl-family','계열 명칭 · '+f.abbr+' ('+f.full+')'));
    }
    const bank=review && document.getElementById('bankData');
    const bankLessons=bank ? JSON.parse(bank.textContent).bank.map(q=>Number(q.l)) : [];
    function currentLesson(node) {
      if(review) {
        const card=node?.closest('article.item,article.question,.xq[data-b]');
        if(card){
          if(card.matches('.xq[data-b]'))return bankLessons[Number(card.dataset.b)]||0;
          return Number(review.lessons?.[card.dataset.id||card.id] || card.dataset.lesson)||0;
        }
      }
      const found = node?.closest('.leaf')?.id.match(/^lesson-(\d+)/);
      if (found) return Number(found[1]);
      const local = node?.closest('[data-gl-lesson]');
      if (local) return Number(local.dataset.glLesson);
      const active = document.getElementById('reading-jump');
      if (document.body.dataset.readingMode==='stream' && active) return Number(active.value.split('-')[1]) || 0;
      const leaf = document.querySelector('.leaf:not([hidden])');
      const sheet = document.querySelector('#workspace .gl-foundation');
      return leaf ? Number(leaf.id.split('-')[1])||0 : Number(sheet?.dataset.glLesson)||0;
    }

    // 같은 철자가 여러 개념이면 현재 과목·강의에서 쓰는 뜻을 우선한다.
    const nchar=/[가-힣]/;
    const oneLetterContexts = new Set(['Q','K','V','쿼리','키','값']);
    const grammar=/^(?:은|는|이|가|을|를|의|에|와|과|로|으|만|도|들|인|일|임|라|란|보|처|부|까|마|별|적|화|간|씩|되|하|했|한|할|해|였|뿐|란)/u;
    function inlineName(s) {
      if (s.length>1) return true;
      return oneLetterContexts.has(s);
    }
    function asPattern(s) {
      return s.split(/([ \t\u00a0]+|[-‐‑–]+)/).map(part=>{
        if (/^[ \t\u00a0]+$/.test(part)) return '[ \\t\\u00a0]*';
        if (/^[-‐‑–]+$/.test(part)) return '[-‐‑– ]?';
        return Array.from(part,c=>'\\^$.*+?()[]{}|'.includes(c)?'\\'+c:c).join('');
      }).join('');
    }
    const forms=[...new Set(entries.flatMap(e=>e.names).filter(inlineName))].sort((a,b)=>normalize(b).length-normalize(a).length || b.length-a.length);
    const pattern=new RegExp([...new Set(forms.map(asPattern))].join('|'),'giu');
    function entryAt(match,lesson,subject,context) {
      const forms=spellings.get(normalize(match)) || [];
      // 수식의 ln과 계층 정규화의 LN처럼 대소문자로 갈리는 표기는 원문을 따른다.
      const exact=forms.filter(e=>e.names.includes(match));
      const candidates=exact.length?exact:forms;
      const local=candidates.filter(e=>e.course===subject);
      const inLesson=local.filter(e=>e.at.includes(lesson));
      if (match.length===1 && !inLesson.length) return null;
      // '값'은 수치 일반에도 쓰이므로, 어텐션의 V를 뜻할 때만 연결한다.
      if (match==='값' && !/(?:어텐션|쿼리|(?:^|[^A-Za-z])[QKV](?![A-Za-z])|키[를와의]|값\s*벡터|값의\s*가중합|값[을도]\s*(?:크게\s*)?섞)/u.test(context)) return null;
      if (match==='가중치' && subject==='dl' && [12,13,14].includes(lesson)
        && /정렬|소프트맥스|어텐션|문맥\s*벡터|위치의\s*가중치/.test(context)
        && !/가중치\s*행렬|서로\s*다른\s*가중치|투영|학습된\s*가중치/.test(context)) return byKey.get('dl/alignment-weight');
      if (inLesson.length) return inLesson.find(e=>normalize(e.term)===normalize(match)) || inLesson[0];
      if (local.length>1 && new Set(local.map(e=>normalize(e.full))).size>1) return null;
      return local[0] || candidates[0];
    }
    function matches(text,lesson,subject,context=text) {
      const found=[];
      pattern.lastIndex=0;
      for (let m; (m=pattern.exec(text));) {
        const word=m[0],start=m.index,end=start+word.length;
        const prev=text[start-1]||'',next=text[end]||'';
        if (/[A-Za-z0-9_]/.test(prev) && /[A-Za-z0-9_]/.test(word[0])) continue;
        if (/[A-Za-z0-9_]/.test(next) && /[A-Za-z0-9_]/.test(word.at(-1))) continue;
        if (nchar.test(prev) && nchar.test(word[0])) continue;
        if (nchar.test(next) && !grammar.test(text.slice(end))) continue;
        const entry=entryAt(word,lesson,subject,context);
        if (entry) found.push({start,end,word,entry});
      }
      return found;
    }
    function textButton(key,word) {
      const b=button(word,'gl-word');
      b.dataset.glKey=key;
      b.setAttribute('aria-haspopup','dialog');
      return b;
    }
    const ignore='a,button,label,input,textarea,select,pre,code,kbd,svg,math,script,style,summary,nav,h1,h2,.gl-row dt,.cv-drawing,.cv-source,.mobile-col,.bridge-source,.place,.eyebrow,.source,.caption,[aria-hidden="true"]';
    const annotated=new WeakSet();
    function annotate(root,lesson) {
      if (!root || annotated.has(root)) return;
      annotated.add(root);
      const walker=document.createTreeWalker(root,NodeFilter.SHOW_TEXT);
      const chunks=[];
      for(let node; (node=walker.nextNode());) {
        if (!node.textContent.trim() || node.parentElement.closest(ignore)) continue;
        chunks.push(node);
      }
      // 문단에서 같은 용어가 반복되면 첫 언급을 연결해 본문의 읽기 흐름을 지킨다.
      const seen=new WeakMap();
      for (const node of chunks) {
        const parent=node.parentElement, paragraph=parent.closest('p,li,dd,dt,td,th,h3,h4,figcaption')||parent;
        const used=seen.get(paragraph)||new Set(Array.from(paragraph.querySelectorAll('button.gl-word'),b=>b.dataset.glKey));
        seen.set(paragraph,used);
        const ownKey=paragraph.closest('.gl-row')?.querySelector('.gl-name')?.dataset.glKey;
        const here=Number(paragraph.closest('[data-gl-lesson]')?.dataset.glLesson)||lesson;
        const s=node.textContent,hits=matches(s,here,course,paragraph.textContent);
        const out=document.createDocumentFragment();
        let cursor=0;
        for (const hit of hits) {
          if (hit.entry.key===ownKey || used.has(hit.entry.key)) continue;
          used.add(hit.entry.key);
          out.append(s.slice(cursor,hit.start),textButton(hit.entry.key,hit.word));
          cursor=hit.end;
        }
        if (cursor) {out.append(s.slice(cursor));node.replaceWith(out);}
      }
    }
    if (notes) {
      const pages=[...document.querySelectorAll('#reading .leaf')];
      const process=p=>annotate(p.querySelector('.note-content'),currentLesson(p));
      if ('IntersectionObserver' in window) {
        const observer=new IntersectionObserver(records=>{
          for (const r of records) if(r.isIntersecting){process(r.target);observer.unobserve(r.target);}
        },{rootMargin:'300px 0px'});
        for (const p of pages) {observer.observe(p);if (!p.hidden && document.body.dataset.readingMode!=='stream') process(p);}
      } else {for (const p of pages) process(p);}
    } else {
      const workspace=review ? document.body : document.getElementById('workspace');
      if (workspace) {
        const eligible=review
          ? '.choice-reason,.choice-body,.study-choice-reason,.study-question-review,.solution-body,.formula-panel,.ground-part'
          : '.gl-foundation,.exam-keys,.cv-insight,.easy-work,.unit-detail,.concept-bridge,.review-concept,.reading-head,.exam-help,.solution,.explanation,.reason-list li > p,.reason-list li > strong,.answer-option,.solution-steps,.feedback-body';
        function decorate(container){
          const roots=container.matches(eligible)?[container]:container.querySelectorAll(eligible);
          for(const root of roots)annotate(root,currentLesson(root)||Number(location.hash.match(/question-L(\d+)Q/)?.[1] || 0));
        }
        const observer=new MutationObserver(records=>{
          for(const r of records)for(const n of r.addedNodes){
            if(n.nodeType===1 && !n.matches('.gl-word') && !n.closest('.gl-index,.gl-pop'))decorate(n);
          }
        });
        observer.observe(workspace,{childList:true,subtree:true});
        decorate(workspace);
      }
    }

    const launch=button('용어집','gl-launch');
    launch.setAttribute('aria-label','전체 강의 용어집 열기');
    launch.setAttribute('aria-haspopup','dialog');
    launch.setAttribute('aria-controls','gl-index');
    const pop=el('section','gl-pop');
    pop.id='gl-preview';pop.hidden=true;pop.tabIndex=-1;
    pop.setAttribute('role','dialog');pop.setAttribute('aria-label','용어 미리보기');
    const drawer=el('dialog','gl-index');
    drawer.id='gl-index';drawer.setAttribute('aria-labelledby','gl-title');
    const head=el('div','gl-head'),heading=el('h2','','용어집'),close=button('닫기','gl-close');
    heading.id='gl-title';head.append(heading,close);
    const browse=el('section','gl-browse'), detail=el('section','gl-detail');
    const form=el('div','gl-filters'),searchLabel=el('label','gl-search-label','용어 검색');
    const input=el('input');input.type='search';input.autocomplete='off';input.id='gl-search';
    input.placeholder='한국어 · 약어 · 영문 풀 명칭';searchLabel.append(input);
    const courseFilter=labeledSelect('과목',[['','두 과목 전체'],['ml','머신러닝'],['dl','딥러닝']]);
    const lessonFilter=labeledSelect('강의',[['','전체 강의'],...Array.from({length:15},(_,i)=>[String(i+1),(i+1)+'강'])]);
    form.append(searchLabel,courseFilter.label,lessonFilter.label);
    const status=el('p','gl-count');status.setAttribute('role','status');
    const list=el('ul','gl-list'),more=button('더 보기','gl-more-results');
    browse.append(form,status,list,more);detail.hidden=true;
    drawer.append(head,browse,detail);document.body.append(launch,pop,drawer);

    function equivalent(e) {
      return entries.filter(t=>t.course!==e.course && (normalize(t.full)===normalize(e.full)
        || (t.abbr && e.abbr && normalize(t.abbr)===normalize(e.abbr) && normalize(t.term)===normalize(e.term))));
    }
    function noteUrl(e,n) {
      const id='lesson-'+n+'-gloss-'+e.id;
      if(review)return review.notes+'#'+e.course+'/notes/'+id;
      const stream=document.body.dataset.readingMode==='stream';
      const scope=n<4 && e.course==='dl'?'all':(document.getElementById('reading-scope')?.value || 'all');
      const target=stream?'read-'+scope+'-'+id:id;
      if(notes && e.course===course) {
        if(stream && window.CourseReader) return window.CourseReader.linkTo(id);
        return window.StudyRoute?window.StudyRoute.anchor(id):'#'+id;
      }
      if(combined) return '#'+e.course+'/notes/'+target;
      if(e.course===course) return './'+subjects[course]+'_핵심_학습노트.html#'+id;
      return '../../머신러닝_딥러닝_통합학습.html#'+e.course+'/notes/'+target;
    }
    function reference(e,n) {
      const a=el('a','gl-ref',subjects[e.course]+' '+n+'강');a.href=noteUrl(e,n);
      if(review){a.target='_blank';a.rel='noopener';}
      return a;
    }
    function nearby(e,lesson) {
      const result=new Map();
      const family=familyOf(e);
      if(family)result.set(family.key,family);
      for (const hit of matches(e.def+' '+e.example,lesson||e.at[0],e.course)) {
        if(hit.entry.key!==e.key && hit.entry.course===e.course)result.set(hit.entry.key,hit.entry);
        if(result.size===5)break;
      }
      return [...result.values()];
    }
    function labeledGroup(label,content) {
      const block=el('div','gl-group');block.append(el('h4','',label),content);return block;
    }
    let resultLimit=45, opener=null, listScroll=0, previousRow=null, activeTerm=null;
    function rank(e,q) {
      if(!q)return 1;
      if(e.normalized.includes(q))return 5;
      if(e.normalized.some(n=>n.startsWith(q)))return 4;
      if(e.normalized.some(n=>n.includes(q)))return 3;
      if(familyOf(e)?.normalized.some(n=>n.includes(q)))return 2;
      if(normalize(e.def).includes(q))return 1;
      return 0;
    }
    function results() {
      const q=normalize(input.value),f=courseFilter.select.value,n=Number(lessonFilter.select.value);
      const rows=entries.filter(e=>(!f||e.course===f)&&(!n||e.at.includes(n)))
        .map(e=>[e,rank(e,q)]).filter(([,score])=>score)
        .sort(([a,ra],[b,rb])=>rb-ra || a.term.localeCompare(b.term,'ko') || Number(b.course===course)-Number(a.course===course) || a.key.localeCompare(b.key));
      const fragment=document.createDocumentFragment();
      for(const [e] of rows.slice(0,resultLimit)) {
        const item=el('li'),b=button('','gl-result');
        b.dataset.glResult=e.key;
        b.append(el('strong','',e.term),el('span','gl-en',fullName(e)),el('small','gl-meta',subjects[e.course]+' · '+e.at.map(i=>i+'강').join(', ')));
        addFamily(b,e);
        item.append(b);fragment.append(item);
      }
      list.replaceChildren(fragment);
      status.textContent=rows.length?'용어 '+rows.length+'개':'검색 결과가 없습니다. 검색어나 강의 범위를 바꿔 보세요.';
      more.hidden=rows.length<=resultLimit;
    }
    function showList(focus) {
      activeTerm=null;detail.hidden=true;browse.hidden=false;heading.textContent='용어집';
      results();
      if(focus) {
        const row=previousRow && Array.from(list.querySelectorAll('button')).find(b=>b.dataset.glResult===previousRow);
        (row||input).focus({preventScroll:true});drawer.scrollTop=listScroll;
      }
    }
    function showDetail(e) {
      if(!activeTerm)listScroll=drawer.scrollTop;
      activeTerm=e;detail.replaceChildren();browse.hidden=true;detail.hidden=false;
      const back=button('← 용어 목록','gl-back');
      back.addEventListener('click',()=>showList(true));
      const title=el('h3','gl-term-title',e.term);title.tabIndex=-1;
      const english=el('p','gl-en',fullName(e));english.lang='en';
      const definition=el('p','gl-definition',e.def);
      detail.append(back,title,english);addFamily(detail,e);
      detail.append(definition,labeledGroup('예로 이해하기',el('p','',e.example)));
      const refs=el('div','gl-links');
      for(const item of [e,...equivalent(e)]) for(const n of item.at)refs.append(reference(item,n));
      detail.append(labeledGroup('관련 강의에서 읽기',refs));
      const related=nearby(e,currentLesson());
      if(related.length) {
        const group=el('div','gl-links');
        for(const other of related) {
          const b=button(other.term,'gl-related');b.addEventListener('click',()=>showDetail(other));group.append(b);
        }
        detail.append(labeledGroup('함께 쓰는 용어',group));
      }
      const sources=el('div','gl-source');
      sources.append(el('p','',e.basis));
      if(e.reference){
        const a=el('a','','모델 발표 자료');
        a.href=e.reference;a.target='_blank';a.rel='noopener noreferrer';sources.append(a);
      }
      detail.append(labeledGroup('수업 자료',sources));
      drawer.scrollTop=0;title.focus({preventScroll:true});
    }

    let trigger=null,pinned=false,hideTimer=0,returning=false,restoreDrawerFocus=true;
    function hidePop(restore=false) {
      clearTimeout(hideTimer);const old=trigger;trigger=null;pinned=false;pop.hidden=true;
      if(old){old.setAttribute('aria-expanded','false');if(restore && old.isConnected){returning=true;old.focus({preventScroll:true});returning=false;}}
    }
    function positionPop() {
      if(pop.hidden || !trigger)return;
      const r=trigger.getBoundingClientRect();
      if(!trigger.isConnected || r.bottom<0 || r.top>innerHeight) {hidePop();return;}
      const width=pop.offsetWidth,height=pop.offsetHeight,margin=10;
      const below=r.bottom+7;
      const top=below+height<=innerHeight-margin?below:Math.max(margin,r.top-height-7);
      pop.style.left=Math.max(margin,Math.min(r.left,innerWidth-width-margin))+'px';
      pop.style.top=top+'px';
    }
    function openDrawer(entry,from) {
      opener=from||trigger||launch;hidePop();previousRow=null;listScroll=0;
      drawer.showModal();
      if(entry){showDetail(entry);}else {showList(false);drawer.scrollTop=0;input.focus();}
    }
    function showPop(b,lock=false) {
      clearTimeout(hideTimer);
      if(drawer.open||returning||(!lock && pinned && trigger!==b))return;
      if(trigger===b && !pop.hidden){if(lock){pinned=true;pop.focus({preventScroll:true});}return;}
      const e=byKey.get(b.dataset.glKey);
      if(!e)return;
      hidePop();trigger=b;pinned=lock;
      b.setAttribute('aria-controls',pop.id);b.setAttribute('aria-expanded','true');
      const title=el('h3','gl-term-title',e.term);
      const en=el('p','gl-en',fullName(e));en.lang='en';
      const x=button('닫기','gl-x');x.setAttribute('aria-label','용어 미리보기 닫기');
      x.addEventListener('click',()=>hidePop(true));
      const bar=el('div','gl-pop-head');bar.append(title,x);
      const actions=el('div','gl-links');
      const n=currentLesson(b);actions.append(reference(e,e.at.includes(n)?n:e.at[0]));
      const browseTerm=button('용어집에서 보기','gl-related');browseTerm.addEventListener('click',()=>openDrawer(e,b));actions.append(browseTerm);
      pop.replaceChildren(bar,en);addFamily(pop,e);
      pop.append(el('p','gl-description',e.def),actions);
      pop.hidden=false;positionPop();if(lock)pop.focus({preventScroll:true});
    }
    function delayClose() {
      if(!pinned) {clearTimeout(hideTimer);hideTimer=setTimeout(()=>hidePop(),230);}
    }
    document.addEventListener('pointerover',event=>{
      if(event.pointerType==='touch')return;
      if(pop.contains(event.target)){clearTimeout(hideTimer);return;}
      const b=event.target.closest('.gl-word');if(b)showPop(b);
    });
    document.addEventListener('pointerout',event=>{
      if(!trigger || pinned || event.pointerType==='touch')return;
      if(trigger.contains(event.target)||pop.contains(event.target)){
        if(event.relatedTarget && (trigger.contains(event.relatedTarget)||pop.contains(event.relatedTarget)))return;
        delayClose();
      }
    });
    document.addEventListener('focusin',event=>{
      const b=event.target.closest('.gl-word');
      if(b)showPop(b);else if(trigger && !pop.contains(event.target))hidePop();
    });
    document.addEventListener('click',event=>{
      const b=event.target.closest('.gl-word');
      if(b){if(trigger===b && pinned)hidePop(true);else showPop(b,true);return;}
      if(trigger && !pop.contains(event.target))hidePop();
    });
    document.addEventListener('keydown',event=>{
      if(event.key==='Escape'&&!pop.hidden){event.preventDefault();hidePop(pinned || trigger===document.activeElement || pop.contains(document.activeElement));}
    });
    let sizeFrame=0;
    function reposition(){if(!pop.hidden&&!sizeFrame)sizeFrame=requestAnimationFrame(()=>{sizeFrame=0;positionPop();});}
    window.addEventListener('scroll',reposition,{passive:true,capture:true});
    window.addEventListener('resize',reposition);
    window.addEventListener('hashchange',()=>hidePop());
    launch.addEventListener('click',()=>openDrawer(null,launch));
    close.addEventListener('click',()=>drawer.close());
    drawer.addEventListener('close',()=>{
      if(restoreDrawerFocus){returning=true;(opener?.isConnected?opener:launch).focus({preventScroll:true});returning=false;}
      restoreDrawerFocus=true;
    });
    drawer.addEventListener('click',event=>{
      if(event.target!==drawer)return;
      const r=drawer.getBoundingClientRect();
      if(event.clientX<r.left||event.clientX>r.right||event.clientY<r.top||event.clientY>r.bottom)drawer.close();
    });
    for(const field of [input,courseFilter.select,lessonFilter.select])field.addEventListener(field===input?'input':'change',()=>{resultLimit=45;results();});
    more.addEventListener('click',()=>{
      const prior=list.children.length;resultLimit+=45;results();list.children[prior]?.querySelector('button')?.focus();
    });
    list.addEventListener('click',event=>{
      const row=event.target.closest('[data-gl-result]');if(row){previousRow=row.dataset.glResult;showDetail(byKey.get(previousRow));}
    });
    for(const box of [pop,drawer])box.addEventListener('click',event=>{
      const link=event.target.closest('a.gl-ref');
      if(!link||event.button!==0||event.metaKey||event.ctrlKey||event.shiftKey||event.altKey)return;
      if(drawer.open){restoreDrawerFocus=false;drawer.close();}
      hidePop();
    });
  }
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',start,{once:true});else start();
})();
