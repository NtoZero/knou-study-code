// 세 과목의 기존 문제·노트·풀이 기록을 같은 문항 ID로 연결한다.
function createConceptReview({ questions, lessons, notesFile, resultFor }) {
  const panel = document.getElementById('review');
  const find = id => panel.querySelector('#' + id);
  const source = find('review-source');
  const scope = find('review-scope');
  const search = find('review-query');
  const status = find('review-state');
  const order = find('review-order');
  const works = find('review-list');
  const normalize = text => String(text ?? '').normalize('NFC').toLowerCase().replace(/\s+/g, '');
  const inScope = q => q.scope === '시험 범위' || q.scope === '현 강의 연계';

  function element(tag, text) {
    const node = document.createElement(tag);
    node.textContent = text;
    return node;
  }
  function anchor(label, href) {
    const node = element('a', label);
    node.href = href;
    return node;
  }
  for (const kind of new Set(questions.map(q => q.kind))) {
    source.add(new Option(kind, kind));
  }
  if (questions.every(inScope)) scope.closest('label').hidden = true;
  if (source.options.length === 2) source.closest('label').hidden = true;

  function matches(q) {
    if (source.value && source.value !== q.kind) return false;
    if (scope.value === 'current' && !inScope(q)) return false;
    if (scope.value === 'other' && inScope(q)) return false;
    if (status.value && resultFor(q) !== status.value) return false;
    const note = lessons.get(q.lesson);
    const text = [q.paper, q.number + '번', q.lesson + '강', q.topic, q.stem, q.accessibleText,
      note?.title, ...(note?.terms || []).map(term => term[0])].join(' ');
    return normalize(text).includes(normalize(search.value));
  }
  function sourceSummary(rows) {
    const counts = new Map();
    for (const q of rows) counts.set(q.kind, (counts.get(q.kind) || 0) + 1);
    const totals = [...counts].map(([kind, count]) => kind + ' ' + count + '문항');
    const years = new Set(rows.filter(q => q.kind === '기출').map(q => q.year));
    if (years.size) totals.push(years.size + '개 연도 출제');
    return totals.join(' · ');
  }
  function render() {
    const rows = questions.filter(matches);
    find('review-count').textContent = rows.length ? sourceSummary(rows) : '조건에 맞는 문항이 없습니다.';
    const groups = new Map();
    const byLesson = order.value === 'lesson';
    for (const q of rows) {
      const key = byLesson ? q.lesson : q.paper;
      if (!groups.has(key)) groups.set(key, []);
      groups.get(key).push(q);
    }
    works.replaceChildren();
    const ordered = [...groups];
    if (byLesson) ordered.sort(([a], [b]) => (a || 99) - (b || 99));
    for (const [key, group] of ordered) {
      const note = byLesson && lessons.get(key);
      const box = document.createElement('details');
      const summary = document.createElement('summary');
      const label = byLesson ? (key ? key + '강 · ' : '') + (note?.head || group[0].topic) : key;
      summary.append(element('strong', label),
        element('span', sourceSummary(group)));
      box.append(summary);
      if (note) {
        box.append(element('p', note.guide), anchor('핵심 노트에서 예제 보기', notesFile + '#n' + key));
      } else if (byLesson) {
        box.append(element('p', group[0].scope));
      }
      const list = document.createElement('ul');
      for (const q of group) {
        const row = document.createElement('li');
        const state = resultFor(q);
        const candidate = q.stem || '';
        const prompt = candidate && !candidate.includes('�') ? candidate : q.topic;
        row.append(anchor((byLesson ? q.paper + ' ' : '') + q.number + '번', '#' + q.id), element('span', prompt));
        if (!byLesson && lessons.has(q.lesson)) {
          row.append(anchor(q.lesson + '강 · ' + q.topic, notesFile + '#n' + q.lesson));
        }
        if (state !== 'new') row.append(element('small', state === 'wrong' ? '오답' : '정답'));
        list.append(row);
      }
      box.append(list);
      box.open = groups.size === 1;
      works.append(box);
    }
  }
  for (const input of [source, scope, status, order]) input.addEventListener('change', render);
  search.addEventListener('input', render);
  return render;
}
