/* GitHub-backed shared plans. Tokens live only in this page's memory. */
(() => {
  'use strict';
  const core = window.AtlasSyncCore;
  const repo = 'brown97-ops/minecraft-atlas', branch = 'main', path = 'restored-plan.json';
  const repoURL = `https://api.github.com/repos/${repo}`;
  const fileURL = `${repoURL}/contents/${path}`;
  const draftKey = `${key}:shared:${repo}:${branch}`;
  let token = '', busy = false, base = core.normalizePlan(initial), lastAttempt = 0;
  let ready = false, error = '', conflictCount = 0, storageFailed = false;
  let connectionFocus = null;

  // Each tab keeps its own draft; a local copy also survives closing the tab.
  try {
    const cached = sessionStorage.getItem(draftKey) || localStorage.getItem(draftKey);
    if (cached) {
      const draft = JSON.parse(cached);
      const nextBase = core.normalizePlan(draft.base), nextNodes = core.normalizePlan(draft.nodes);
      base = nextBase;
      nodes = nextNodes;
    }
  } catch (_) { /* Keep the original browser backup if the shared draft is invalid. */ }

  function dirty() { return !core.samePlan(base, nodes); }
  function persist() {
    const value = JSON.stringify({version: 1, base, nodes});
    storageFailed = false;
    for (const type of ['sessionStorage', 'localStorage']) {
      try { window[type].setItem(draftKey, value); } catch (_) { storageFailed = true; }
    }
    try { localStorage.setItem(key, JSON.stringify(nodes)); } catch (_) { storageFailed = true; }
    $('saved').textContent = storageFailed ? '브라우저 백업 실패 · 계획을 복사해주세요' : '✓ 이 브라우저에 저장됨';
  }

  function status() {
    $('sync-publish').disabled = busy;
    $('sync-refresh').disabled = busy;
    $('sync-connect').disabled = busy;
    $('sync-connect').textContent = token ? '편집 연결됨' : '편집 연결';
    $('sync-disconnect').hidden = !token;
    let text, hint;
    if (busy) [text, hint] = ['공동 계획 확인·저장 중…', '잠시만 기다려주세요.'];
    else if (error) [text, hint] = ['공동 연결을 확인해주세요', error + ' 내 수정은 화면에 남아 있어요.'];
    else if (conflictCount) [text, hint] = [`동시에 바뀐 항목 ${conflictCount}개`, '‘새 변경 불러오기’에서 양쪽 내용을 비교해 선택해주세요.'];
    else if (dirty()) [text, hint] = ['공동 저장 전 수정이 있어요', '‘공동 저장’을 눌러야 친구에게도 보여요.'];
    else if (ready) [text, hint] = ['✓ 공동 계획과 같아요', '저장된 변경을 약 2분마다 확인해요. 바로 보려면 ‘새 변경 불러오기’를 누르세요.'];
    else [text, hint] = ['공동 계획을 확인하고 있어요', '수정은 브라우저에 보관하고, ‘공동 저장’으로 공유해요.'];
    if (storageFailed) hint += ' 브라우저 백업이 안 돼요. ‘계획 복사 · 백업’으로 보관해주세요.';
    $('sync-status').textContent = text;
    $('sync-hint').textContent = hint;
    $('sync-status').dataset.warning = String(!!error || !!conflictCount || storageFailed);
  }

  function replaceLocal(nextBase, nextNodes) {
    const changed = !core.samePlan(nodes, nextNodes);
    base = structuredClone(nextBase);
    nodes = structuredClone(nextNodes);
    selected = nodes.some(n => n.id === selected) ? selected : nodes[0]?.id;
    persist();
    if (changed) render();
  }

  async function request(url, options = {}, auth = token) {
    const abort = new AbortController(), timeout = setTimeout(() => abort.abort(), 15000);
    try {
      const headers = {Accept: 'application/vnd.github+json', 'X-GitHub-Api-Version': '2022-11-28'};
      if (auth) headers.Authorization = `Bearer ${auth}`;
      if (options.body) headers['Content-Type'] = 'application/json';
      const response = await fetch(url, {credentials: 'omit', cache: 'no-store', redirect: 'error',
        referrerPolicy: 'no-referrer', ...options, headers, signal: abort.signal});
      if (!response.ok) {
        const failure = new Error(response.status === 401 ? '토큰이 만료되었거나 올바르지 않아요. 편집 연결에서 다시 입력해주세요.' :
          response.status === 403 && response.headers.get('x-ratelimit-remaining') === '0' ? 'GitHub 요청 한도에 도달했어요. 잠시 후 다시 시도해주세요.' :
          response.status === 403 ? '저장소 편집 권한과 토큰 권한을 확인해주세요.' :
          response.status === 404 ? '공동 계획 파일이나 토큰의 저장소 접근 권한을 확인해주세요.' :
          response.status === 409 ? '다른 사람이 먼저 저장했어요. 최신 계획을 다시 확인해주세요.' :
          response.status === 422 ? 'GitHub에서 저장을 거절했어요. 저장소의 브랜치 규칙과 요청 한도를 확인해주세요.' : 'GitHub에 연결하지 못했어요. 잠시 후 다시 시도해주세요.');
        failure.status = response.status;
        throw failure;
      }
      return await response.json();
    } catch (failure) {
      if (failure.status) throw failure;
      throw new Error('인터넷 연결이 불안정하거나 응답이 늦어요. 다시 시도해주세요.');
    } finally { clearTimeout(timeout); }
  }

  function encodePlan(zones) {
    const text = JSON.stringify({title: '마인크래프트 테마 아틀라스', version: 4, zones}, null, 2) + '\n';
    const bytes = new TextEncoder().encode(text);
    return btoa(Array.from(bytes, byte => String.fromCharCode(byte)).join(''));
  }

  async function fetchRemote() {
    lastAttempt = Date.now();
    const file = await request(`${fileURL}?ref=${branch}`);
    if (file.type !== 'file' || file.encoding !== 'base64' || typeof file.sha !== 'string' || typeof file.content !== 'string') {
      throw new Error('공동 계획 파일을 읽을 수 없어요.');
    }
    const bytes = Uint8Array.from(atob(file.content.replace(/\s/g, '')), c => c.charCodeAt(0));
    const plan = JSON.parse(new TextDecoder('utf-8', {fatal: true}).decode(bytes));
    if ((!plan?.version || plan.version < 4) && base.some(z => z.materials.length)) throw new Error('공동 파일이 재료를 지원하지 않는 이전 형식으로 바뀌었어요. 내 재료를 백업하고 공동 파일의 변경 이력을 확인해주세요.');
    return {sha: file.sha, zones: core.normalizePlan(plan)};
  }

  function conflictText(value, field) {
    if (value === undefined) return field.startsWith('material') ? '재료 삭제' : '구역 삭제';
    if (value === null) return '미정';
    if (field === 'material') return JSON.stringify(value, null, 2);
    if (field === 'material.target' || field === 'material.acquired') return value.toLocaleString('ko-KR') + '개';
    if (field === 'zone') return JSON.stringify(value, null, 2);
    if (field === 'position') return `가로 ${value.x.toFixed(2)}% · 세로 ${value.y.toFixed(2)}%`;
    if (field === 'hidden') return value ? '지도에서 숨김' : '지도에 표시';
    if (field === 'status') return value === 'confirmed' ? '정한 테마' : '후보 · 검토 중';
    return String(value) || '(비어 있음)';
  }

  function resolveConflicts(conflicts) {
    return new Promise(resolve => {
      const dialog = $('sync-conflicts'), list = $('sync-conflict-list'), previous = document.activeElement;
      list.replaceChildren();
      const choices = new Map();
      $('sync-apply-conflicts').disabled = true;
      for (const conflict of conflicts) {
        const box = document.createElement('section');
        box.className = 'sync-conflict';
        const title = document.createElement('h4');
        title.textContent = `${conflict.name} · ${conflict.label}`;
        box.append(title);
        for (const [label, value] of [['내 수정', conflict.local], ['공동 계획의 수정', conflict.remote]]) {
          const heading = document.createElement('strong'), content = document.createElement('pre');
          heading.textContent = label;
          content.textContent = conflictText(value, conflict.field);
          box.append(heading, content);
        }
        const label = document.createElement('label'), select = document.createElement('select');
        label.textContent = '남길 내용 선택';
        select.setAttribute('aria-label', `${conflict.name} ${conflict.label} 남길 내용`);
        for (const [value, text] of [['', '선택해주세요'], ['local', '내 수정 남기기'], ['remote', '공동 계획의 수정 남기기']]) {
          const option = document.createElement('option');
          option.value = value;
          option.textContent = text;
          select.append(option);
        }
        select.onchange = () => {
          if (select.value) choices.set(conflict.key, select.value);
          else choices.delete(conflict.key);
          $('sync-apply-conflicts').disabled = choices.size !== conflicts.length;
        };
        label.append(select);
        box.append(label);
        list.append(box);
      }
      const finish = result => {
        dialog.close();
        dialog.oncancel = null;
        previous?.focus();
        resolve(result);
      };
      $('sync-cancel-conflicts').onclick = () => finish(null);
      $('sync-apply-conflicts').onclick = () => finish(choices);
      dialog.oncancel = event => { event.preventDefault(); finish(null); };
      dialog.showModal();
    });
  }

  async function mergeRemote(remote, interactive) {
    let merged = core.mergePlans(base, nodes, remote.zones);
    conflictCount = merged.conflicts.length;
    if (conflictCount) {
      if (!interactive) return false;
      const choices = await resolveConflicts(merged.conflicts);
      if (!choices) return false;
      merged = core.mergePlans(base, nodes, remote.zones, choices);
    }
    replaceLocal(remote.zones, merged.zones);
    conflictCount = 0;
    ready = true;
    return true;
  }

  async function refresh(interactive = false) {
    if (busy || drag || (interactive && window.AtlasMaterialUI && !window.AtlasMaterialUI.canProceed())) return;
    busy = true;
    error = '';
    if (interactive) lockEditor(true);
    status();
    try {
      const remote = await fetchRemote();
      // Wait until the user finishes typing or dragging before replacing the UI.
      if (!interactive && (drag || document.activeElement?.matches('input, textarea, select') || document.querySelector('dialog[open], .modal:not([hidden])'))) return;
      const applied = await mergeRemote(remote, interactive);
      if (applied && interactive) toast(dirty() ? '공동 변경을 합쳤어요. 내 수정은 공동 저장을 눌러 공유해주세요.' : '최신 공동 계획을 불러왔어요.');
    } catch (failure) { error = failure.message; }
    finally { busy = false; if (interactive) lockEditor(false); status(); }
  }

  function lockEditor(locked) {
    for (const element of document.querySelectorAll('main, header, .intro')) element.inert = locked;
  }

  async function publish() {
    if (busy || (window.AtlasMaterialUI && !window.AtlasMaterialUI.canProceed())) return;
    if (!token) { openConnection(); return; }
    busy = true;
    error = '';
    lockEditor(true);
    status();
    try {
      for (let attempt = 0; attempt < 3; attempt++) {
        const remote = await fetchRemote();
        if (!await mergeRemote(remote, true)) return;
        if (!dirty()) { toast('공동 계획과 이미 같아요.'); return; }
        const publishing = core.normalizePlan(nodes);
        try {
          await request(fileURL, {method: 'PUT', body: JSON.stringify({
            message: 'Update shared atlas plan', branch, sha: remote.sha, content: encodePlan(publishing)
          })});
          replaceLocal(publishing, publishing);
          toast('공동 저장했어요. 친구도 새 변경을 불러오면 볼 수 있어요.');
          return;
        } catch (failure) {
          // A fresh SHA and a fresh merge are required after every rejected write.
          if (failure.status !== 409 || attempt === 2) throw failure;
        }
      }
    } catch (failure) { error = failure.message; }
    finally { busy = false; lockEditor(false); status(); }
  }

  function openConnection() {
    connectionFocus = document.activeElement;
    $('sync-token').value = '';
    $('sync-connection-error').textContent = '';
    $('sync-disconnect').hidden = !token;
    $('sync-connection').showModal();
    $('sync-token').focus();
  }
  function closeConnection() {
    $('sync-token').value = '';
    $('sync-connection').close();
    connectionFocus?.focus();
  }
  async function connect() {
    let candidate = $('sync-token').value.trim();
    if (!candidate) { $('sync-connection-error').textContent = 'GitHub 토큰을 입력해주세요.'; return; }
    $('sync-token').value = '';
    $('sync-connection-submit').disabled = true;
    $('sync-connection-close').disabled = true;
    $('sync-disconnect').disabled = true;
    $('sync-connection-error').textContent = 'GitHub 연결을 확인하고 있어요…';
    try {
      const repository = await request(repoURL, {}, candidate);
      if (!repository.permissions?.push) throw new Error('이 계정에 저장소 편집 권한이 없어요. 초대를 수락했는지 확인해주세요.');
      token = candidate;
      candidate = '';
      closeConnection();
      toast('편집을 연결했어요. 수정 후 공동 저장을 눌러주세요.');
      await refresh();
    } catch (failure) { $('sync-connection-error').textContent = failure.message; }
    finally {
      candidate = '';
      $('sync-connection-submit').disabled = false;
      $('sync-connection-close').disabled = false;
      $('sync-disconnect').disabled = false;
      status();
    }
  }

  $('sync-publish').onclick = publish;
  $('sync-refresh').onclick = () => refresh(true);
  $('sync-connect').onclick = openConnection;
  $('sync-connection-close').onclick = closeConnection;
  $('sync-connection-submit').onclick = connect;
  $('sync-token').onkeydown = event => { if (event.key === 'Enter' && !$('sync-connection-submit').disabled) { event.preventDefault(); connect(); } };
  $('sync-connection').oncancel = event => { event.preventDefault(); if (!$('sync-connection-close').disabled) closeConnection(); };
  $('sync-disconnect').onclick = () => { token = ''; closeConnection(); status(); toast('편집 연결을 해제했어요. 내 수정은 그대로 보관해요.'); };
  window.addEventListener('atlas:change', () => { error = ''; persist(); status(); });
  window.addEventListener('beforeunload', event => { if (dirty()) { event.preventDefault(); event.returnValue = ''; } });
  function poll() {
    const idle = !document.hidden && !drag && !document.activeElement?.matches('input, textarea, select') && !document.querySelector('dialog[open], .modal:not([hidden])');
    if (idle && Date.now() - lastAttempt >= (token ? 30000 : 120000)) refresh();
  }
  setInterval(poll, 15000);
  document.addEventListener('visibilitychange', poll);
  window.addEventListener('online', () => refresh());
  render();
  persist();
  status();
  refresh();
})();
