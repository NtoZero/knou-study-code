// 개인 학습 링크의 키는 URL 조각에서만 읽고 서버로 보내지 않는다.
const accessSlot = 'knou-final-26-2-access';
const accessMatch = /^#open=([\w-]{43})$/.exec(location.hash);
if (accessMatch) {
  try {
    localStorage.setItem(accessSlot, accessMatch[1]);
    history.replaceState(null, '', location.pathname + location.search);
  } catch {
    alert('개인 학습 링크를 사용하려면 이 사이트의 브라우저 저장소를 허용해 주세요.');
  }
}

async function openQuestionSource(pack) {
  const keyText = localStorage.getItem(accessSlot);
  if (!keyText) throw new Error('이 기기에서 개인 학습 링크를 한 번 열어 주세요.');
  const raw = Uint8Array.from(atob(keyText.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0));
  const key = await crypto.subtle.importKey('raw', raw, 'AES-GCM', false, ['decrypt']);
  const response = await fetch(pack);
  if (!response.ok) throw new Error('문항 자료를 내려받을 수 없습니다. 새로고침해 주세요.');
  const sealed = new Uint8Array(await response.arrayBuffer());
  const clear = await crypto.subtle.decrypt({name: 'AES-GCM', iv: sealed.slice(0, 12)}, key, sealed.slice(12));
  const stream = new Blob([clear]).stream().pipeThrough(new DecompressionStream('gzip'));
  return new Response(stream).json();
}
