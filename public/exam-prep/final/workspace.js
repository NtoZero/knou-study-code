(() => {
  if (customElements.get('exam-workspace')) return;
  class ExamWorkspace extends HTMLElement {
    connectedCallback() {
      this.tabs = [...this.querySelectorAll('[role=tab]')];
      this.abort = new AbortController();
      const options = {signal:this.abort.signal};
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
      this.selectLocation();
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
      for(const [index,topic] of topics.entries()){
        if(list.children[index]===topic)continue;
        if(list.moveBefore)list.moveBefore(topic,list.children[index]||null);
        else list.insertBefore(topic,list.children[index]||null);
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
      this.observer?.disconnect();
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
    read(link){
      const group=link.closest('.ws-set');
      const oldFrame=this.reader?.querySelector('iframe');
      const sameBook=group && group===this.activeLink?.closest('.ws-set') && oldFrame?.contentWindow && this.activeLink.pathname===link.pathname;
      if(sameBook)this.activeLink.removeAttribute('aria-current');
      else this.removeReader();
      const items=group?[...group.querySelectorAll('[data-cram-link]')]:[];
      const i=items.indexOf(link);
      this.activeLink=link;link.setAttribute('aria-current','true');
      const reader=this.reader || document.createElement('section');reader.className='ws-reader';this.reader=reader;
      if(!sameBook)reader.innerHTML='<header><strong></strong><button type="button">닫기</button></header><iframe></iframe><nav aria-label="문제 이어 풀기"></nav>';
      const title=link.textContent.trim()+(group?' · '+(i+1)+' / '+items.length:'');
      reader.querySelector('strong').textContent=title;
      reader.querySelector('header button').onclick=()=>{this.removeReader();link.focus();};
      const nav=reader.querySelector('nav');nav.replaceChildren();
      const add=(name,act,disabled=false)=>{const b=document.createElement('button');b.type='button';b.textContent=name;b.disabled=disabled;b.onclick=act;nav.append(b);};
      if(group){
        add('이전 문제',()=>this.read(items[i-1]),i===0);
        add('다음 문제',()=>this.read(items[i+1]),i===items.length-1);
        const next=link.closest('.ws-topic').nextElementSibling;
        if(next)add('다음 유형',()=>{this.removeReader();this.openTopic(next);history.replaceState(null,'','#'+next.id);next.querySelector('summary').focus();});
      }
      const frame=reader.querySelector('iframe');frame.title=this.panel.querySelector('h2').textContent+' · '+title;
      const href=new URL(link.href);
      if(sameBook){
        oldFrame.contentWindow.location.replace(href.href);
        reader.scrollIntoView({block:'start'});return;
      }
      frame.addEventListener('load',()=>{
        this.observer?.disconnect();
        let doc;try{doc=frame.contentDocument;}catch{return;}
        if(!doc?.body)return;
        const style=doc.createElement('style');
        style.textContent='html{scroll-behavior:auto!important}body{min-height:0!important}body>header,.top,.masthead{display:none!important}body>main{padding-top:.45rem!important}';
        if(group && doc.querySelector('#exercise')) style.textContent+='#book> :not(#exercise):not(#answer):not(#opening){display:none!important}#prompt>.cram-card,#exercise #next,#exercise #prev{display:none}';
        if(group && /workbook\.html|통합학습\.html/.test(decodeURI(href.pathname))){
          style.textContent+=`
            .tag-shell,.course-cover,.progress-strip,.cover,.sidebar,.rail,.mobile-lessons,.mobile-lesson,
            .stage-nav,.stages,.selectors,.selects,.breadcrumbs,.provenance,#insideNoteIndex,.footer,
            .method-question-link,.related,[data-action=back-concept],[data-action=back-notes],[data-action=next]{display:none!important}
            .layout{display:block!important}.layout,.body-wrap,.workspace,#main,#top{margin-top:0!important;padding-top:.25rem!important}
          `;
        }
        doc.head.append(style);
        doc.addEventListener('click',e=>{
          const a=e.target.closest('a[href]');if(!a)return;
          const dest=new URL(a.href,doc.URL);
          if(dest.origin===href.origin && /(?:cram|guide)\.html$|총정리\.html$/.test(decodeURI(dest.pathname))){
            e.preventDefault();this.removeReader();
            if(dest.hash){history.replaceState(null,'',dest.hash);this.selectLocation();}
            else link.focus();
          }
        });
        const resize=()=>{if(frame.isConnected){const height=Math.ceil(doc.body.getBoundingClientRect().height);if(height>0)frame.style.height=Math.max(145,group?height+16:Math.min(height+28,940))+'px';}};
        this.observer=new ResizeObserver(resize);this.observer.observe(doc.body);resize();
      });
      frame.src=href.href;
      (group || link.closest('.ws-extra,.ws-tools')).after(reader);
      reader.scrollIntoView({block:'start'});
    }
  }
  customElements.define('exam-workspace',ExamWorkspace);
})();
