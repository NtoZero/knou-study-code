// 개인 학습 링크의 키는 URL 조각에서만 읽고 서버로 보내지 않는다.
const accessSlot = 'knou-final-26-2-access';
const accessMatch = /^#open=([\w-]{43})$/.exec(location.hash);
let pageAccess = null;

function rememberAccess(value) {
  pageAccess = value;
  try { localStorage.setItem(accessSlot, value); } catch { /* 이 창에서 계속 사용한다. */ }
}

function savedAccess() {
  try { return localStorage.getItem(accessSlot) || pageAccess; } catch { return pageAccess; }
}

if (accessMatch) {
  rememberAccess(accessMatch[1]);
  history.replaceState(history.state, '', location.pathname + location.search);
}

async function readQuestionPack(pack, keyText) {
  const raw = Uint8Array.from(atob(keyText.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0));
  const key = await crypto.subtle.importKey('raw', raw, 'AES-GCM', false, ['decrypt']);
  const response = await fetch(pack);
  if (!response.ok) throw new Error('문항 자료를 내려받을 수 없습니다.');
  const sealed = new Uint8Array(await response.arrayBuffer());
  const clear = await crypto.subtle.decrypt({name:'AES-GCM', iv:sealed.slice(0,12)}, key, sealed.slice(12));
  const stream = new Blob([clear]).stream().pipeThrough(new DecompressionStream('gzip'));
  return new Response(stream).json();
}

function accessError(error) {
  return error.name === 'OperationError'
    ? '이 링크로 문항을 열 수 없습니다. 이번 학기 개인 학습 링크를 확인해 주세요.'
    : '문항 자료를 불러오지 못했습니다. 인터넷 연결을 확인하고 다시 시도해 주세요.';
}

function unlockQuestion(opening, pack, initialError) {
  const form = document.createElement('form');
  form.className = 'panel';
  form.innerHTML = '<h2>이 문항의 원문과 보기 열기</h2><p>컴퓨터에 보관한 <strong>기말시험_개인학습링크.html</strong> 파일에서 ‘5과목 학습 가이드 열기’의 링크 주소를 복사해 붙여 넣으세요. 이 기기에 파일이 있으면 직접 선택해도 됩니다.</p><label for="personal-url">개인 학습 링크</label><input id="personal-url" type="password" autocomplete="off" spellcheck="false"><p><button class="primary" type="submit">현재 문제 열기</button></p><label for="personal-file">개인 학습 링크 파일 선택</label><input id="personal-file" type="file" accept=".html,text/html"><p role="status" aria-live="polite"></p>';
  opening.before(form);
  opening.hidden = true;
  const input = form.querySelector('#personal-url');
  const file = form.querySelector('#personal-file');
  const status = form.querySelector('[role=status]');
  status.textContent = initialError ? accessError(initialError) : '';
  return new Promise(resolve => {
    let busy = false;
    async function unlock(value) {
      if (busy) return;
      if (!value) {
        status.textContent = '개인 학습 링크를 붙여 넣거나 파일을 선택해 주세요.';
        return;
      }
      busy = true;
      status.textContent = '문항을 여는 중입니다.';
      try {
        const data = await readQuestionPack(pack, value);
        rememberAccess(value);
        window.removeEventListener('storage', onStorage);
        form.remove();
        resolve(data);
      } catch (error) {
        status.textContent = accessError(error);
      } finally { busy = false; }
    }
    function keyFromLink(text) {
      try { return /^#open=([\w-]{43})$/.exec(new URL(text.trim()).hash)?.[1]; } catch { return null; }
    }
    function onStorage(event) {
      if (event.key === accessSlot && event.newValue) unlock(event.newValue);
    }
    form.addEventListener('submit', event => {
      event.preventDefault();
      const text = input.value.trim();
      const key = text ? keyFromLink(text) : savedAccess();
      if (text && !key) {
        status.textContent = '개인 학습 링크 파일 안의 링크 주소 전체를 복사해 주세요.';
        return;
      }
      unlock(key);
    });
    file.addEventListener('change', async () => {
      const selected = file.files[0];
      if (!selected) return;
      try {
        // HTML을 삽입하거나 실행하지 않고 기존 개인 파일의 링크 주소만 읽는다.
        const match = /href\s*=\s*["']([^"']+#open=[\w-]{43})["']/i.exec(await selected.text());
        if (!match || !keyFromLink(match[1])) {
          status.textContent = '기말시험_개인학습링크.html 파일을 선택해 주세요.';
          return;
        }
        await unlock(keyFromLink(match[1]));
      } catch {
        status.textContent = '파일을 읽을 수 없습니다. 링크 주소를 붙여 넣어 주세요.';
      } finally { file.value = ''; }
    });
    window.addEventListener('storage', onStorage);
    const current = savedAccess();
    if (current && !initialError) unlock(current);
  });
}

async function openQuestionSource(pack) {
  const key = savedAccess();
  const opening = document.getElementById('opening');
  if (key) {
    try { return await readQuestionPack(pack, key); }
    catch (error) {
      if (!opening) throw error;
      return unlockQuestion(opening, pack, error);
    }
  }
  if (opening) return unlockQuestion(opening, pack);
  throw new Error('이 기기에서 개인 학습 링크를 한 번 열어 주세요.');
}
