(() => {
  if (customElements.get('exam-workspace')) return;
  class ExamWorkspace extends HTMLElement {
    connectedCallback() {
      this.tabs = [...this.querySelectorAll('[role=tab]')];
      this.abort = new AbortController();
      const options = {signal:this.abort.signal};
      this.compact=window.matchMedia('(max-width: 767px), (pointer: coarse) and (max-height: 600px)');
      this.compact.addEventListener('change',()=>this.layoutReader(),options);
      this.addEventListener('click', event => this.clickControl(event), options);
      this.addEventListener('keydown', event => {
        const idx=this.tabs.indexOf(event.target);
        if(idx<0 || !['ArrowLeft','ArrowRight','Home','End'].includes(event.key)) return;
        event.preventDefault();
        const n=this.tabs.length;
        const pos=event.key==='Home'?0:event.key==='End'?n-1:(idx+(event.key==='ArrowRight'?1:-1)+n)%n;
        this.tabs[pos].click();this.tabs[pos].focus();
      }, options);
      window.addEventListener('hashchange',()=>this.selectLocation(),options);
      this.addEventListener('toggle',event=>{
        if(event.target.matches('.ws-original[open]'))this.loadFigure(event.target);
      },{...options,capture:true});
      const url=new URL(location.href);
      const [course,question]=(url.searchParams.get('item') || '').split(':');
      const entry=question && [...this.querySelectorAll('.ws-q')].find(a=>
        a.dataset.cramLink===question && a.closest('.ws-panel').id===course);
      if(entry){
        url.searchParams.delete('item');
        url.hash=entry.closest('.ws-topic').id;
        history.replaceState(history.state,'',url);
      }
      this.selectLocation();
      if(entry)this.read(entry);
      if(location.hash==='#archive'){const archive=document.getElementById('archive');if(archive){archive.open=true;archive.scrollIntoView();}}
    }
    disconnectedCallback(){this.abort?.abort();this.removeReader();}
    selectLocation(){
      const id=location.hash.slice(1);
      const target=[...this.querySelectorAll('.ws-panel,.ws-topic')].find(el=>el.id===id);
      const panel=target?.closest('.ws-panel') || this.querySelector('.ws-panel');
      if(!panel)return;
      if(this.panel!==panel)this.removeReader();
      this.panel=panel;
      for(const tab of this.tabs){
        const active=tab.getAttribute('aria-controls')===panel.id;
        tab.setAttribute('aria-selected',String(active));tab.tabIndex=active?0:-1;
        this.querySelector('#'+tab.getAttribute('aria-controls')).hidden=!active;
      }
      const order=new URL(location.href).searchParams.get('sort')==='chapter'?'chapter':'frequency';
      this.sort(order);
      if(target?.classList.contains('ws-topic')){
        this.openTopic(target);
        target.scrollIntoView({block:'start'});
      }
    }
    sort(order){
      const list=this.panel.querySelector('.ws-topics');if(!list)return;
      for(const b of this.panel.querySelectorAll('[data-sort]'))b.setAttribute('aria-pressed',String(b.dataset.sort===order));
      const help=this.panel.querySelector('.ws-help');
      help.textContent=order==='chapter'?'유형의 대표 교재 장을 기준으로 정렬했습니다. 같은 장 안에서는 빈도가 높은 유형부터 보입니다. 현행 교재에 대응하지 않는 주제는 마지막에 모았습니다.':help.dataset.frequencyNote;
      if(list.dataset.order===order)return;
      const topics=[...list.children];
      topics.forEach((t,i)=>{if(!t.dataset.initial)t.dataset.initial=String(i+1)});
      topics.sort((a,b)=>(order==='chapter'?((+a.dataset.chapter||999)-(+b.dataset.chapter||999)):0)||b.dataset.frequency-a.dataset.frequency||a.dataset.initial-b.dataset.initial);
      // Keep the active iframe mounted on browsers without state-preserving moveBefore.
      const active=this.reader?.closest('.ws-topic');
      let before=null;
      for(const topic of topics.reverse()){
        if(topic!==active && topic.nextElementSibling!==before)list.insertBefore(topic,before);
        before=topic;
      }
      list.dataset.order=order;
    }
    openTopic(topic){
      for(const fold of this.panel.querySelectorAll('.ws-fold[open]'))if(fold.parentElement!==topic)fold.open=false;
      topic.querySelector('.ws-fold').open=true;
    }
    async loadFigure(details){
      const image=details.querySelector('img[data-sealed]:not([src])');
      if(!image)return;
      const status=details.querySelector('[role=status]');
      try{
        status.textContent='그림을 여는 중…';
        if(typeof openQuestionSource!=='function'){
          this.accessScript??=new Promise((resolve,reject)=>{
            const s=document.createElement('script');s.src='/exam-prep/final/access.js';s.onload=resolve;s.onerror=reject;document.head.append(s);
          });
          await this.accessScript;
        }
        this.figures??=openQuestionSource('/exam-prep/final/figures.bin');
        const data=await this.figures;
        image.src=data[image.dataset.sealed];
        await image.decode();status.textContent='';
      }catch{
        this.figures=null;this.accessScript=null;
        status.textContent='이 브라우저에서 개인 학습 링크를 연 뒤 원그림을 다시 펼쳐 주세요.';
      }
    }
    removeReader(){
      this.references=[];
      if(this.reader?.open)this.reader.close();
      this.reader?.remove();
      this.reader=null;
      this.activeLink?.removeAttribute('aria-current');
      this.activeLink=null;
    }
    clickControl(event){
      if(event.defaultPrevented || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey)return;
      const el=event.target.closest('a,button,summary');if(!el)return;
      if(el.matches('[role=tab]')){
        event.preventDefault();history.pushState(null,'',el.hash);this.selectLocation();
      }else if(el.dataset.sort){
        const url=new URL(location.href);url.searchParams.set('sort',el.dataset.sort);
        history.replaceState(null,'',url);this.sort(el.dataset.sort);
      }else if(el.matches('.ws-fold>summary')){
        const topic=el.closest('.ws-topic');
        if(!el.parentElement.open){event.preventDefault();this.removeReader();this.openTopic(topic);history.replaceState(null,'','#'+topic.id);}
        else {this.removeReader();history.replaceState(null,'','#'+this.panel.id);}
      }else if(el.matches('[data-cram-link],[data-reader]')){
        event.preventDefault();this.read(el);
      }else if(el.hasAttribute('data-cv-preset')){
        const f=el.closest('figure');for(const b of f.querySelectorAll('[data-cv-preset]'))b.setAttribute('aria-pressed',String(b===el));
        for(const fr of f.querySelectorAll('[data-cv-frame]'))fr.hidden=fr.dataset.cvFrame!==el.dataset.cvPreset;
      }
    }
    layoutReader(){
      const reader=this.reader;
      if(!reader)return;
      const compact=this.compact.matches;
      reader.classList.toggle('ws-screen',compact);
      if(!reader.open)reader.showModal();
    }
    closeReader(){
      const link=this.activeLink;
      this.removeReader();
      link?.focus({preventScroll:true});
      link?.scrollIntoView({block:'nearest'});
    }
    showReference(url,from,topic=this.activeLink.closest('.ws-topic')){
      const reader=this.reader;
      const previous=this.references.at(-1)?.holder || reader.querySelector('.ws-primary');
      const frame=previous.matches('iframe')?previous:previous.querySelector('iframe');
      const doc=frame?.contentDocument;
      const answered=doc?.querySelector('#answer:not([hidden]),.feedback .verdict');
      const question=answered || doc?.querySelector('#exercise:not([hidden]),#grade');
      const label=answered?'해설로 돌아가기':question?'문제로 돌아가기':'학습으로 돌아가기';
      const holder=document.createElement('section');
      holder.className='ws-reference';
      if(url){
        const next=document.createElement('iframe');
        next.title=from?.textContent.trim() || '관련 학습 자료';
        next.addEventListener('load',()=>this.wireFrame(next,false));
        next.src=url.href;
        holder.append(next);
      }else if(topic){
        holder.classList.add('ws-reference-text');
        const title=document.createElement('h3');title.textContent=topic.querySelector('summary strong').textContent;
        holder.append(title);
        for(const el of topic.querySelectorAll('.ws-body > ol,.ws-body > .ws-table,.ws-body > .ws-ref'))holder.append(el.cloneNode(true));
        if(from?.matches('.cram-body > a')){
          for(const set of topic.querySelectorAll('.ws-set')){
            const copy=set.cloneNode(true);
            for(const a of copy.querySelectorAll('a'))a.addEventListener('click',event=>{
              event.preventDefault();event.stopPropagation();
              this.openTopic(topic);this.read(set.querySelector('[data-cram-link="'+a.dataset.cramLink+'"]'));
            });
            holder.append(copy);
          }
        }
      }else return;
      this.references.push({holder,previous,frame,from,inner:doc?.defaultView?.scrollY,outer:window.scrollY,label});
      previous.hidden=true;previous.after(holder);
      const back=reader.querySelector('.ws-back');
      back.hidden=false;back.textContent=label;back.focus({preventScroll:true});
      const concept=reader.querySelector('.ws-open-concept');
      if(concept)concept.hidden=true;
    }
    backToStudy(restore=true){
      const last=this.references.pop();
      if(!last)return;
      last.holder.remove();last.previous.hidden=false;
      const prior=this.references.at(-1);
      const back=this.reader.querySelector('.ws-back');
      back.hidden=!prior;
      if(prior)back.textContent=prior.label;
      const concept=this.reader.querySelector('.ws-open-concept');
      if(concept)concept.hidden=!!prior;
      if(restore){
        const target=last.from?.isConnected?last.from:last.previous;
        target.focus({preventScroll:true});
        if(last.inner!=null)last.frame.contentWindow.scrollTo(0,last.inner);
        window.scrollTo(0,last.outer);
      }
    }
    conceptLink(doc){
      if(!doc)return null;
      const direct=doc.querySelector('.back-to-example a,#answer:not([hidden]) .links a[href*="#n"],.question-concepts a');
      if(direct)return new URL(direct.href);
      const id=this.activeLink.dataset.cramLink;
      const data=doc.getElementById('study-data');
      if(data){
        const bank=JSON.parse(data.textContent);
        const lesson=bank.questions?.find(q=>q.id===id)?.lesson;
        if(lesson && bank.notesFile)return new URL(bank.notesFile+'#n'+lesson,doc.URL);
      }
      return null;
    }
    read(link){
      const group=link.closest('.ws-set');
      const oldFrame=this.reader?.querySelector('.ws-primary');
      const sameBook=group && group===this.activeLink?.closest('.ws-set') && oldFrame?.contentWindow && this.activeLink.pathname===link.pathname;
      if(sameBook){
        while(this.references.length)this.backToStudy(false);
        this.activeLink.removeAttribute('aria-current');
      }else this.removeReader();
      const items=group?[...group.querySelectorAll('[data-cram-link]')]:[];
      const i=items.indexOf(link);
      this.activeLink=link;link.setAttribute('aria-current','true');
      if(!sameBook){
        const reader=document.createElement('dialog');
        reader.className='ws-reader';
        reader.setAttribute('aria-label','과목 학습');
        reader.innerHTML='<header><strong></strong><button type="button" class="ws-back" hidden></button><button type="button" class="ws-close" aria-label="학습 닫기">닫기</button></header><iframe class="ws-primary"></iframe><nav aria-label="문제 이어 풀기"></nav>';
        reader.querySelector('.ws-close').onclick=()=>this.closeReader();
        reader.querySelector('.ws-back').onclick=()=>this.backToStudy();
        reader.addEventListener('cancel',event=>{
          event.preventDefault();
          if(reader.querySelector('.ws-reference'))this.backToStudy();else this.closeReader();
        });
        const frame=reader.querySelector('.ws-primary');
        frame.addEventListener('load',()=>this.wireFrame(frame,true));
        this.reader=reader;
        (group || link.closest('.ws-extra,.ws-tools')).after(reader);
      }
      const reader=this.reader;
      const title=link.textContent.trim()+(group?' · '+(i+1)+' / '+items.length:'');
      reader.querySelector('strong').textContent=title;
      const nav=reader.querySelector('nav');nav.replaceChildren();nav.hidden=!group;
      const add=(name,act,disabled=false)=>{const b=document.createElement('button');b.type='button';b.textContent=name;b.disabled=disabled;b.onclick=act;nav.append(b);return b;};
      const frame=reader.querySelector('.ws-primary');
      frame.title=this.panel.querySelector('h2').textContent+' · '+title;
      if(group){
        add('이전 문제',()=>this.read(items[i-1]),i===0);
        add('관련 개념',event=>{
          const doc=frame.contentDocument;
          const concept=doc?.querySelector('.cram-concept') || doc?.querySelector('#answer:not([hidden]) .cram-card');
          if(concept){
            concept.tabIndex=-1;concept.focus({preventScroll:true});concept.scrollIntoView({block:'start'});
          }else this.showReference(this.conceptLink(doc),event.currentTarget);
        }).className='ws-open-concept';
        add('다음 문제',()=>this.read(items[i+1]),i===items.length-1);
        if(i===items.length-1){
          const next=link.closest('.ws-topic').nextElementSibling;
          if(next)add('다음 유형',()=>{
            this.openTopic(next);history.replaceState(null,'','#'+next.id);
            this.read(next.querySelector('[data-cram-link]'));
          });
        }
      }
      if(sameBook){
        frame.contentWindow.location.replace(link.href);
        frame.contentWindow.scrollTo(0,0);
      }else frame.src=link.href;
      this.layoutReader();
    }
    wireFrame(frame,primary){
      let doc;
      try{doc=frame.contentDocument;}catch{return;}
      if(!frame.isConnected || !doc?.body || doc.URL==='about:blank')return;
      const group=primary && this.activeLink?.closest('.ws-set');
      const style=doc.createElement('style');
      style.textContent='html{scroll-behavior:auto!important}body{min-height:0!important}body>main{padding-top:.45rem!important}';
      if(group)style.textContent+='body>header,.top,.masthead{display:none!important}.gl-launch{position:static!important;display:flex;margin:1rem auto}';
      if(group && doc.querySelector('#exercise'))style.textContent+='#book> :not(#exercise):not(#answer):not(#opening),#prompt>.cram-card,#exercise #next,#exercise #prev{display:none!important}';
      if(group && /workbook\.html|통합학습\.html/.test(decodeURI(frame.src))){
        style.textContent+=`
          .tag-shell,.course-cover,.progress-strip,.cover,.sidebar,.rail,.mobile-lessons,.mobile-lesson,
          .stage-nav,.stages,.selectors,.selects,.breadcrumbs,.provenance,#insideNoteIndex,.footer,
          .method-question-link,.related,[data-action=back-concept],[data-action=back-notes],[data-action=next]{display:none!important}
          .layout{display:block!important}.layout,.body-wrap,.workspace,#main,#top{margin-top:0!important;padding-top:.25rem!important}
        `;
      }
      doc.head.append(style);
      doc.addEventListener('click',event=>{
        const a=event.target.closest('a[href]');
        if(!a || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey)return;
        const dest=new URL(a.href,doc.baseURI);
        if(dest.origin!==new URL(frame.src).origin)return;
        const file=decodeURI(dest.pathname);
        if(/(?:cram|guide)\.html$|총정리\.html$/.test(file)){
          const topic=[...this.panel.querySelectorAll('.ws-topic')].find(t=>'#'+t.id===dest.hash);
          if(topic){
            event.preventDefault();event.stopPropagation();
            this.showReference(null,a,topic);
          }
          return;
        }
        const view=url=>{
          const route=url.hash.match(/^#(?:ml|dl)\/(notes|book)(?:\/|$)/);
          if(route)return route[1];
          const path=decodeURI(url.pathname);
          if(/-notes\.html$|핵심_학습노트\.html$/.test(path))return 'notes';
          if(/-book\.html$|개념학습_문제집\.html$/.test(path))return 'book';
          return '';
        };
        const current=new URL(doc.URL);
        const next=view(dest);
        if(!primary && next==='book' && view(current)==='notes' && (this.references.at(-1)?.frame?.contentDocument?.URL===dest.href || (this.references.length===1 && this.activeLink.href===dest.href))){
          event.preventDefault();event.stopPropagation();this.backToStudy();return;
        }
        if(next && (next!==view(current) || (group && a.closest('.links') && dest.href!==current.href))){
          event.preventDefault();event.stopPropagation();
          doc.querySelector('dialog[open]')?.close();
          this.showReference(dest,a);
        }
      },true);
      // Move to the visible verdict after both tap and keyboard submission.
      const reveal=()=>doc.defaultView.requestAnimationFrame(()=>{
        const result=doc.querySelector('#answer:not([hidden]),.feedback:has(.verdict)');
        if(result){
          result.tabIndex=-1;result.focus({preventScroll:true});result.scrollIntoView({block:'start'});
        }
      });
      if(group)doc.defaultView.addEventListener('hashchange',()=>doc.defaultView.requestAnimationFrame(()=>doc.defaultView.scrollTo(0,0)));
      if(group || doc.querySelector('#study-data,#workspace')){
        doc.addEventListener('submit',reveal,true);
        doc.addEventListener('click',event=>{if(event.target.closest('#submit,#grade'))reveal();},true);
      }
      doc.addEventListener('keydown',event=>{
        if(event.key!=='Escape'||event.defaultPrevented || doc.querySelector('dialog[open],.gl-pop:not([hidden])'))return;
        event.preventDefault();
        if(!primary)this.backToStudy();else this.closeReader();
      },true);
    }
  }
  customElements.define('exam-workspace',ExamWorkspace);
})();
