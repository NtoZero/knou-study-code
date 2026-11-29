(() => {
  'use strict';
  function selectFigure(gallery,id) {
    const figures=Array.from(gallery.querySelectorAll('[data-cv-figure]'));
    const found=figures.find(f=>f.dataset.cvFigure===id);
    if(!found)return null;
    for(const f of figures)f.hidden=f!==found;
    for(const b of gallery.querySelectorAll('[data-cv-pick]'))b.setAttribute('aria-pressed',String(b.dataset.cvPick===id));
    return found;
  }
  function announce(gallery,message){
    let status=gallery.querySelector('.cv-status');
    if(!status){status=document.createElement('span');status.className='cv-status cv-screen';status.setAttribute('role','status');gallery.append(status);}
    status.textContent=message;
  }
  document.addEventListener('click',e=>{
    const b=e.target.closest('button[data-cv-open],button[data-cv-pick],button[data-cv-preset]');
    if(!b)return;
    if(b.hasAttribute('data-cv-open')){
      const table=b.closest('.exam-keys');
      const gallery=table?.nextElementSibling;
      if(!gallery?.matches('.concept-figures'))return;
      const fig=selectFigure(gallery,b.dataset.cvOpen);
      if(fig){gallery.scrollIntoView({block:'start'});fig.querySelector('h4').focus({preventScroll:true});}
      return;
    }
    const gallery=b.closest('.concept-figures');
    if(!gallery)return;
    if(b.hasAttribute('data-cv-pick')){
      const fig=selectFigure(gallery,b.dataset.cvPick);
      if(fig)announce(gallery,fig.querySelector('h4').textContent);
      return;
    }
    const fig=b.closest('.cv-figure');
    for(const item of fig.querySelectorAll('[data-cv-preset]'))item.setAttribute('aria-pressed',String(item===b));
    for(const panel of fig.querySelectorAll('[data-cv-frame]')){
      panel.hidden=panel.dataset.cvFrame!==b.dataset.cvPreset;
      if(!panel.hidden)announce(gallery,b.textContent+'. '+panel.querySelector('.cv-insight').textContent);
    }
  });
  document.addEventListener('keydown',e=>{
    const group=e.target.closest('.cv-picks,.cv-presets');
    if(!group||!['ArrowLeft','ArrowRight','Home','End'].includes(e.key))return;
    const buttons=[...group.querySelectorAll('button')],i=buttons.indexOf(e.target);
    if(i<0)return;
    e.preventDefault();
    const next=e.key==='Home'?0:e.key==='End'?buttons.length-1:(i+(e.key==='ArrowRight'?1:-1)+buttons.length)%buttons.length;
    buttons[next].focus();buttons[next].click();
  });
})();
