// 유형 풀이의 진도와 채점 결과는 각 과목의 기존 문항 저장소를 사용한다.
window.createMethodPractice = function createMethodPractice(host) {
  const {course, workspace, byId, esc} = host;
  const groups = JSON.parse(document.getElementById('method-data').textContent)[course];
  const groupsById = new Map(groups.map(g => [g.id,g]));
  const forQuestion = new Map(groups.flatMap(g => g.questions.map(id => [id,g])));
  const notesBase = document.getElementById('coreNotesLink').getAttribute('href');
  const normalized = s => s.normalize('NFKC').toLocaleLowerCase('ko').replace(/[\s·._-]/g,'');
  const searchText = new Map(groups.map(g => [g.id,normalized([g.title,g.when,...g.steps,g.example,...g.questions.map(id => {
    const q = byId.get(id);
    return label(q) + ' ' + host.short(q);
  })].join(' '))]));
  const anchor = target => window.StudyRoute ? window.StudyRoute.anchor(target) : '#' + target;
  const hashTarget = () => window.StudyRoute ? window.StudyRoute.target() : location.hash.slice(1);
  const link = (target, label, attrs='') => '<a href="' + anchor(target) + '"' + attrs + '>' + esc(label) + '</a>';
  function lesson(q) {return q.lecture || q.lesson;}
  const inScope = (id, all) => course === 'ml' || all || lesson(byId.get(id)) >= 4;
  const members = (g, all) => g.questions.filter(id => inScope(id,all));
  const directory = all => all ? 'patterns-all' : 'patterns';
  const groupRoute = (g, all) => 'pattern-' + g.id + (all ? '-all' : '');
  const isRoute = target => target === 'patterns' || target === 'patterns-all' || target.startsWith('pattern-');
  const cache = new Map();

  function locationInfo() {
    const target = hashTarget();
    const all = course === 'dl' && target.endsWith('-all');
    const slug = target.replace(/^pattern-/,'').replace(/-all$/,'');
    const group = groupsById.get(slug);
    return {all, group:group && members(group,all).length >= 2 ? group : null};
  }
  function label(q) {
    const source = q.source === 'official' ? '공식 연습 ' + (q.no || q.n) + '번' : (q.reference || '워크북 실습 ' + q.no + '번');
    return lesson(q) + '강 · ' + source;
  }
  function entry(q) {
    const g = forQuestion.get(q.id);
    if (!g) return '';
    const all = !inScope(q.id,false) || members(g,false).length < 2;
    return '<p class="method-question-link">' + link(groupRoute(g,all),g.title + ' · ' + members(g,all).length + '문항 함께 풀기') + '</p>';
  }
  function stateFor(key) {
    if (!cache.has(key)) {
      let saved;
      try {saved = JSON.parse(sessionStorage.getItem('knou.methods.' + course + '.' + key));} catch {}
      cache.set(key,{graded:saved?.graded === true, inputs:{...saved?.inputs}});
    }
    return cache.get(key);
  }
  function saveState(key, state) {
    cache.set(key,state);
    try {sessionStorage.setItem('knou.methods.' + course + '.' + key,JSON.stringify(state));} catch {}
  }
  function index(all) {
    const included = new Set();
    const items = [];
    for (const g of groups) {
      const ids = members(g,all);
      if (ids.length < 2) continue;
      ids.forEach(id => included.add(id));
      const lessons = [...new Set(ids.map(id => lesson(byId.get(id))))].sort((a,b) => a-b);
      items.push('<li data-method-match="' + g.id + '"><a href="' + anchor(groupRoute(g,all)) + '"><strong>' + esc(g.title) +
        '</strong><span>' + lessons.join('·') + '강　' + ids.length + '문항</span></a></li>');
    }
    const single = [...byId.values()].filter(q => inScope(q.id,all) && !included.has(q.id));
    const scope = course === 'dl' ? '<nav class="method-scope" aria-label="유형 풀이 범위">' +
      link(directory(false),'기말 4~15강',all ? '' : ' aria-current="true"') +
      link(directory(true),'기초 1~3강 포함',all ? ' aria-current="true"' : '') + '</nav>' : '';
    return '<section class="method-page"><h2 id="viewTitle" tabindex="-1">유형별 묶음 풀이</h2>' +
      '<p>같은 방법으로 풀 수 있는 문제를 한 화면에서 풉니다. 풀이법과 예제를 읽고 묶음을 한 번에 채점하세요.</p>' + scope +
      '<label class="method-search">풀이 유형 찾기 <input type="search" data-method-search placeholder="풀이법이나 강의 번호" autocomplete="off"></label>' +
      '<p class="method-meta" data-method-count aria-live="polite">' + items.length + '개 유형 · ' + included.size + '문항</p>' +
      '<ul class="method-directory">' + items.join('') + '</ul>' +
      (single.length ? '<details class="method-solo"><summary>개별 연습 · ' + single.length + '문항</summary><ul>' +
        single.map(q => {
          const prompt = host.short(q);
          return '<li>' + link('question-' + q.id,label(q) + ' · ' + (prompt.length > 75 ? prompt.slice(0,75) + '…' : prompt)) + '</li>';
        }).join('') + '</ul></details>' : '') + '</section>';
  }
  function fields(q,v,locked) {
    const off = locked ? ' disabled' : '';
    const id = q.id;
    if (q.choices?.length) return '<fieldset class="method-options" aria-labelledby="method-question-' + id + ' method-stem-' + id + '"><legend class="method-sr">보기 선택</legend>' +
      q.choices.map((c,i) => '<label class="method-option choice" data-option="' + (i+1) + '"><input type="radio" name="method-' + id + '" value="' + i + '"' +
        (v === i ? ' checked' : '') + off + '><span>' + (i+1) + '</span><span>' + host.choice(c) + '</span></label>').join('') + '</fieldset>';
    if (q.form === 'grid') return '<fieldset class="method-grid"><legend>출력 행렬 2×2</legend>' +
      ['1행 1열','1행 2열','2행 1열','2행 2열'].map((name,i) => '<label>' + name + '<input type="text" inputmode="numeric" data-method-cell="' + i + '" maxlength="4" value="' + esc(v?.[i] ?? '') + '"' + off + '></label>').join('') + '</fieldset>';
    const hint = q.form === 'shape' ? '축의 크기를 × 또는 쉼표로 구분' : q.form === 'number' ? '숫자 입력' : '용어나 코드 입력';
    return '<label class="method-entry">내 답' + (q.unit ? ' (' + esc(q.unit) + ')' : '') + '<input type="text" data-method-answer' +
      (q.form === 'number' ? ' inputmode="decimal"' : '') + ' maxlength="160" autocomplete="off" spellcheck="false" placeholder="' + hint + '" value="' + esc(v ?? '') + '"' + off + '></label>';
  }
  function feedback(q,v) {
    const right = host.correct(q,v);
    const details = q.choices?.length ? '<ol class="reason-list" data-gl-lesson="' + lesson(q) + '">' +
      q.reasons.map((s,i) => '<li><b>' + (i+1) + '번' + (i === (q.correct ?? q.answer) ? ' · 정답' : '') + '</b><p>' + esc(s) + '</p></li>').join('') + '</ol>' :
      q.steps?.length ? '<ol>' + q.steps.map(s => '<li>' + (Array.isArray(s) ? '<b>' + esc(s[0]) + '</b> ' + esc(s[1]) : esc(s)) + '</li>').join('') + '</ol>' : '';
    const refs = document.getElementById('answerReferences').content.getElementById('ref-' + q.id).outerHTML;
    return '<div class="method-feedback" data-right="' + right + '"><strong>' + (right ? '정답' : '오답') + '</strong>　내 답 ' + esc(host.answer(q,v)) +
      (right ? '' : '　·　정답 ' + esc(host.key(q))) + '</div><details class="method-detail"><summary>' +
      (q.choices?.length ? '선지별 해설과 근거' : '문항 풀이와 근거') + '</summary><p>' + esc(q.summary || q.explanation) + '</p>' +
      details + refs + link('answer-' + q.id,'이 문항의 전체 해설') + '</details>';
  }
  function reading(ids) {
    const refs = document.getElementById('answerReferences').content;
    const labels = new Set(ids.flatMap(id => [...refs.getElementById('ref-' + id).querySelectorAll('li')].map(li => li.textContent))
      .filter(s => s.startsWith('교재') || s.includes('강의록')));
    const lessons = [...new Set(ids.map(id => lesson(byId.get(id))))].sort((a,b) => a-b);
    const notes = lessons.map(n => '<a href="' + esc(notesBase + (notesBase.startsWith('#') ? '/' : '#') + 'lesson-' + n) + '">' + n + '강 핵심 노트</a>');
    return '<details class="method-reading"><summary>공통 개념의 교재·강의 근거</summary><ul>' +
      [...labels].map(s => '<li>' + esc(s) + '</li>').join('') + '</ul>' + notes.join(' · ') + '</details>';
  }
  function worksheet(g,all) {
    const ids = members(g,all);
    const key = groupRoute(g,all);
    const state = stateFor(key);
    const graded = state.graded && ids.every(id => host.valid(byId.get(id),host.saved(id)));
    const guide = '<aside class="method-guide" aria-label="공통 풀이법"><h3>공통 풀이법</h3><p>' + esc(g.when) + '</p><ol>' +
      g.steps.map(s => '<li>' + esc(s) + '</li>').join('') + '</ol><div class="method-example"><strong>다른 예로 적용하기</strong><p>' + esc(g.example) + '</p></div>' + reading(ids) + '</aside>';
    const questions = ids.map(id => {
      const q = byId.get(id);
      const v = graded ? host.saved(id) : state.inputs[id];
      return '<article class="method-item" data-method-id="' + id + '"><h3 id="method-question-' + id + '">' + esc(label(q)) + '</h3><div data-illustrations>' +
        '<div id="method-stem-' + id + '">' + host.prompt(q) + '</div>' + fields(q,v,graded) + host.media(q) + '</div>' + (graded ? feedback(q,v) : '') + '</article>';
    }).join('');
    const n = graded ? ids.filter(id => host.correct(byId.get(id),host.saved(id))).length : ids.filter(id => host.valid(byId.get(id),state.inputs[id])).length;
    const status = graded ? ids.length + '문항 중 ' + n + '문항 정답' : '응답 ' + n + ' / ' + ids.length;
    return '<section class="method-page">' + link(directory(all),'← 풀이 유형 목록') + '<h2 id="viewTitle" tabindex="-1">' + esc(g.title) +
      '</h2>' + guide + '<form id="method-form"><h3 class="method-practice-title">묶음 연습 · ' + ids.length + '문항</h3>' + questions +
      '<div class="method-submit"><strong data-method-status role="status">' + status + '</strong>' +
      (graded ? '<button type="button" data-method-retry>묶음 다시 풀기</button>' : '<button type="submit">묶음 채점하기</button>') +
      '</div></form>' + link(directory(all),'다른 유형 풀기') + '</section>';
  }
  workspace.addEventListener('input',event => {
    const field = event.target;
    if (field.matches('[data-method-search]')) {
      const query = normalized(field.value);
      const rows = [...workspace.querySelectorAll('[data-method-match]')];
      rows.forEach(li => {li.hidden = !searchText.get(li.dataset.methodMatch).includes(query);});
      const shown = rows.filter(li => !li.hidden).length;
      const count = workspace.querySelector('[data-method-count]');
      if (!count.dataset.initial) count.dataset.initial = count.textContent;
      count.textContent = query ? (shown ? shown + '개 유형' : '해당하는 유형이 없습니다.') : count.dataset.initial;
      return;
    }
    const article = field.closest('[data-method-id]');
    if (!article || !field.matches('input')) return;
    const {group,all} = locationInfo();
    if (!group) return;
    const key = groupRoute(group,all), state = stateFor(key), id = article.dataset.methodId;
    const q = byId.get(id);
    state.inputs[id] = field.type === 'radio' ? Number(field.value) : q.form === 'grid' ?
      [...article.querySelectorAll('[data-method-cell]')].map(el => el.value) : field.value;
    saveState(key,state);
    const ids = members(group,all);
    workspace.querySelector('[data-method-status]').textContent = '응답 ' + ids.filter(k => host.valid(byId.get(k),state.inputs[k])).length + ' / ' + ids.length;
  });
  workspace.addEventListener('submit',event => {
    if (event.target.id !== 'method-form') return;
    event.preventDefault();
    const {group,all} = locationInfo();
    if (!group) return;
    const key = groupRoute(group,all), state = stateFor(key), ids = members(group,all);
    if (state.graded && ids.every(id => host.valid(byId.get(id),host.saved(id)))) return;
    for (const id of ids) {
      if (!host.valid(byId.get(id),state.inputs[id])) {
        workspace.querySelector('[data-method-status]').textContent = label(byId.get(id)) + '의 답을 확인하세요.';
        workspace.querySelector('[data-method-id="' + id + '"] input').focus();
        return;
      }
    }
    for (const id of ids) host.record(byId.get(id),state.inputs[id]);
    saveState(key,{graded:true,inputs:{}});
    host.refresh();
    const status = workspace.querySelector('[data-method-status]');
    status.tabIndex = -1; status.focus();
  });
  workspace.addEventListener('click',event => {
    if (!event.target.closest('[data-method-retry]')) return;
    const {group,all} = locationInfo();
    if (!group) return;
    saveState(groupRoute(group,all),{graded:false,inputs:{}});
    host.refresh();
    workspace.querySelector('[data-method-id] input')?.focus();
  });
  function page() {
    const {group,all} = locationInfo();
    return group ? worksheet(group,all) : index(all);
  }
  function focus() {
    workspace.querySelector('#viewTitle')?.focus({preventScroll:true});
    const bar = document.querySelector('.course-header');
    const inset = bar && getComputedStyle(bar).position === 'sticky' ? bar.offsetHeight : 0;
    window.scrollBy({top:workspace.getBoundingClientRect().top - inset - 10,behavior:'instant'});
  }
  // 통합 HTML에서 과목을 전환하면 브라우저가 직전 과목의 스크롤 위치를 복원할 수 있다.
  window.addEventListener('pageshow',event => {
    if (!event.persisted && isRoute(hashTarget())) requestAnimationFrame(() => {
      if (workspace.querySelector('.method-page') && isRoute(hashTarget())) focus();
    });
  },{once:true});
  function sync(active) {
    const a = document.querySelector('[data-method-entry]');
    if (a) {
      if (active) a.setAttribute('aria-current','page');
      else a.removeAttribute('aria-current');
    }
    if (!active && isRoute(hashTarget())) {
      if (window.StudyRoute) window.StudyRoute.replaceTarget('');
      else history.replaceState(history.state,'',location.pathname + location.search);
    }
  }
  return {page,entry,sync,isRoute,focus,indexLink:() => link('patterns','같은 풀이법으로 여러 문항 함께 풀기')};
};
