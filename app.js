/* ==========================================================================
   JavaScript Journal — Digital Garden Application Logic
   Synced in real time with Firebase Cloud Firestore + local offline cache.
   ========================================================================== */

import {
  OWNER_EMAIL,
  subscribeAuth,
  signInWithGoogle,
  signOutUser,
  subscribeEntries,
  saveEntryToCloud,
  deleteEntryFromCloud,
  batchSaveEntriesToCloud,
} from './firebase-db.js';

  const STORAGE_KEY = 'js_digital_garden_entries_v1';
  const THEME_KEY = 'js_digital_garden_theme_v1';

  const STAGES = {
    seedling: { label: 'Seedling', icon: '🌱', badgeClass: 'badge-seedling' },
    budding: { label: 'Budding', icon: '🌿', badgeClass: 'badge-budding' },
    evergreen: { label: 'Evergreen', icon: '🌳', badgeClass: 'badge-evergreen' },
  };

  const MUTATION_META = {
    pure: { label: 'Pure (does not mutate)', short: 'Pure', badgeClass: 'badge-mutation-pure' },
    mutates: { label: 'Mutates original in place', short: 'Mutates', badgeClass: 'badge-mutation-mutates' },
    'side-effect': { label: 'Side effect (DOM / I/O)', short: 'Side effect', badgeClass: 'badge-mutation-side-effect' },
    na: { label: 'Not applicable', short: '', badgeClass: '' },
  };

  const ENTRY_TYPES = {
    function: { label: 'Function', icon: 'ƒ', badgeClass: 'badge-type-function' },
    concept: { label: 'Concept', icon: '✦', badgeClass: 'badge-type-concept' },
  };

  // Application State
  const state = {
    entries: [],
    user: null,
    isOwner: false,
    pendingNewAction: false,
    tagsExpanded: false,
    filters: {
      stage: 'all',
      type: 'all',
      category: 'all',
      tag: null,
      search: '',
      sort: 'updated',
    },
    activeReaderId: null,
    editingId: null,
  };

  // DOM References
  const dom = {
    html: document.documentElement,
    themeColorMeta: document.getElementById('themeColorMeta'),
    themeToggleBtn: document.getElementById('themeToggleBtn'),
    newEntryBtn: document.getElementById('newEntryBtn'),
    mobileFabBtn: document.getElementById('mobileFabBtn'),
    emptyNewEntryBtn: document.getElementById('emptyNewEntryBtn'),
    emptySignInBtn: document.getElementById('emptySignInBtn'),
    seedExampleBtn: document.getElementById('seedExampleBtn'),
    clearFiltersBtn: document.getElementById('clearFiltersBtn'),

    dataMenuBtn: document.getElementById('dataMenuBtn'),
    dataMenu: document.getElementById('dataMenu'),
    exportJsonBtn: document.getElementById('exportJsonBtn'),
    importJsonBtn: document.getElementById('importJsonBtn'),
    exportMdBtn: document.getElementById('exportMdBtn'),
    menuAuthBtn: document.getElementById('menuAuthBtn'),
    menuAuthTitle: document.getElementById('menuAuthTitle'),
    menuAuthSub: document.getElementById('menuAuthSub'),
    footerAuthBtn: document.getElementById('footerAuthBtn'),
    footerAuthText: document.getElementById('footerAuthText'),
    importFileInput: document.getElementById('importFileInput'),

    stagePills: document.querySelectorAll('.stage-pill'),
    countAll: document.getElementById('countAll'),
    countSeedling: document.getElementById('countSeedling'),
    countBudding: document.getElementById('countBudding'),
    countEvergreen: document.getElementById('countEvergreen'),

    searchInput: document.getElementById('searchInput'),
    typeFilter: document.getElementById('typeFilter'),
    categoryFilter: document.getElementById('categoryFilter'),
    sortSelect: document.getElementById('sortSelect'),
    tagStrip: document.getElementById('tagStrip'),

    emptyState: document.getElementById('emptyState'),
    noMatchesState: document.getElementById('noMatchesState'),
    gardenGrid: document.getElementById('gardenGrid'),

    // Reader Drawer
    readerOverlay: document.getElementById('readerOverlay'),
    readerBadges: document.getElementById('readerBadges'),
    readerContent: document.getElementById('readerContent'),
    readerDates: document.getElementById('readerDates'),
    closeReaderBtn: document.getElementById('closeReaderBtn'),
    editEntryBtn: document.getElementById('editEntryBtn'),
    deleteEntryBtn: document.getElementById('deleteEntryBtn'),
    copyMdEntryBtn: document.getElementById('copyMdEntryBtn'),

    // Editor Drawer
    editorOverlay: document.getElementById('editorOverlay'),
    editorHeading: document.getElementById('editorHeading'),
    editorJumpPills: document.querySelectorAll('.jump-pill'),
    secMiddleJumpPill: document.getElementById('secMiddleJumpPill'),
    secParams: document.getElementById('secParams'),
    secConceptRules: document.getElementById('secConceptRules'),
    closeEditorBtn: document.getElementById('closeEditorBtn'),
    cancelEditorBtn: document.getElementById('cancelEditorBtn'),
    entryForm: document.getElementById('entryForm'),
    codeQuickbar: document.getElementById('codeQuickbar'),
    entryId: document.getElementById('entryId'),
    entryNameLabel: document.getElementById('entryNameLabel'),
    entryName: document.getElementById('entryName'),
    nameError: document.getElementById('nameError'),
    entryCategory: document.getElementById('entryCategory'),
    entrySummaryLabel: document.getElementById('entrySummaryLabel'),
    entrySummary: document.getElementById('entrySummary'),
    paramsList: document.getElementById('paramsList'),
    addParamBtn: document.getElementById('addParamBtn'),
    entryReturnType: document.getElementById('entryReturnType'),
    entryMutation: document.getElementById('entryMutation'),
    entryReturnDesc: document.getElementById('entryReturnDesc'),
    entryKeyRules: document.getElementById('entryKeyRules'),
    entryWhenToUse: document.getElementById('entryWhenToUse'),
    entrySyntax: document.getElementById('entrySyntax'),
    entryExample: document.getElementById('entryExample'),
    entryOutput: document.getElementById('entryOutput'),
    entryGotchas: document.getElementById('entryGotchas'),
    entryNotes: document.getElementById('entryNotes'),
    entryScrimba: document.getElementById('entryScrimba'),
    entryScrimbaUrl: document.getElementById('entryScrimbaUrl'),
    entryMdnUrl: document.getElementById('entryMdnUrl'),
    entryTags: document.getElementById('entryTags'),
    relatedField: document.getElementById('relatedField'),
    relatedPicker: document.getElementById('relatedPicker'),

    toast: document.getElementById('toast'),
    syncStatus: document.getElementById('syncStatus'),
    syncAlert: document.getElementById('syncAlert'),
  };

  let toastTimer = null;

  /* ========================================================================
     Utilities
     ======================================================================== */
  function generateId() {
    if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
      return crypto.randomUUID();
    }
    return `note_${Date.now()}_${Math.random().toString(36).slice(2, 9)}`;
  }

  function escapeHtml(value) {
    return String(value ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function sanitizeUrl(raw) {
    const trimmed = String(raw || '').trim();
    if (!trimmed) return '';
    try {
      const parsed = new URL(trimmed);
      if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
        return parsed.href;
      }
    } catch {
      return '';
    }
    return '';
  }

  function formatDate(isoString) {
    if (!isoString) return '';
    const date = new Date(isoString);
    if (Number.isNaN(date.getTime())) return '';
    return date.toLocaleDateString(undefined, {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
    });
  }

  function showToast(message) {
    dom.toast.textContent = message;
    dom.toast.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      dom.toast.hidden = true;
    }, 2600);
  }

  /**
   * Single-pass lightweight JavaScript syntax highlighter.
   * Escapes raw text cleanly while wrapping JS tokens in calm themed spans.
   */
  function highlightJS(code) {
    const source = String(code || '');
    const tokenPattern =
      /(\/\/[^\n]*|\/\*[\s\S]*?\*\/|`(?:\\[\s\S]|[^`\\])*`|'(?:\\.|[^'\\])*'|"(?:\\.|[^"\\])*"|\b(?:const|let|var|function|return|if|else|for|of|in|while|do|switch|case|break|continue|default|try|catch|finally|throw|new|class|extends|super|import|export|from|async|await|typeof|instanceof|void|delete|this|true|false|null|undefined)\b|\b(?:Array|Object|String|Number|Boolean|Math|Date|JSON|Promise|Map|Set|RegExp|Error|console|document|window|fetch|localStorage)\b|\b\d+(?:\.\d+)?\b|\b([a-zA-Z_$][\w$]*)(?=\s*\())/g;

    const keywords = new Set([
      'const', 'let', 'var', 'function', 'return', 'if', 'else', 'for', 'of',
      'in', 'while', 'do', 'switch', 'case', 'break', 'continue', 'default',
      'try', 'catch', 'finally', 'throw', 'new', 'class', 'extends', 'super',
      'import', 'export', 'from', 'async', 'await', 'typeof', 'instanceof',
      'void', 'delete', 'this', 'true', 'false', 'null', 'undefined',
    ]);

    const builtins = new Set([
      'Array', 'Object', 'String', 'Number', 'Boolean', 'Math', 'Date', 'JSON',
      'Promise', 'Map', 'Set', 'RegExp', 'Error', 'console', 'document',
      'window', 'fetch', 'localStorage',
    ]);

    let result = '';
    let lastIndex = 0;
    let match;

    while ((match = tokenPattern.exec(source)) !== null) {
      if (match.index > lastIndex) {
        result += escapeHtml(source.slice(lastIndex, match.index));
      }

      const token = match[0];
      const escaped = escapeHtml(token);

      if (token.startsWith('//') || token.startsWith('/*')) {
        result += `<span class="tok-comment">${escaped}</span>`;
      } else if (token.startsWith("'") || token.startsWith('"') || token.startsWith('`')) {
        result += `<span class="tok-string">${escaped}</span>`;
      } else if (/^\d/.test(token)) {
        result += `<span class="tok-number">${escaped}</span>`;
      } else if (keywords.has(token)) {
        result += `<span class="tok-keyword">${escaped}</span>`;
      } else if (builtins.has(token)) {
        result += `<span class="tok-builtin">${escaped}</span>`;
      } else if (match[2]) {
        result += `<span class="tok-func">${escaped}</span>`;
      } else {
        result += escaped;
      }

      lastIndex = tokenPattern.lastIndex;
    }

    if (lastIndex < source.length) {
      result += escapeHtml(source.slice(lastIndex));
    }

    return result;
  }

  /* ========================================================================
     Persistence & Firebase Cloud Sync
     ======================================================================== */
  function loadLocalCache() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return [];
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  }

  function saveLocalCache() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state.entries));
    } catch {
      // Ignore storage quota issues for mirror cache
    }
  }

  function setSyncState(mode, label) {
    if (!dom.syncStatus) return;
    dom.syncStatus.dataset.state = mode;
    const textEl = dom.syncStatus.querySelector('.sync-text');
    if (textEl) textEl.textContent = label;
  }

  function showSyncErrorAlert(error) {
    if (!dom.syncAlert) return;
    const isPermission = error && (error.code === 'permission-denied' || String(error.message || '').includes('permission'));
    if (isPermission) {
      dom.syncAlert.innerHTML =
        '<strong>Firebase Firestore rules are currently blocking reads/writes.</strong> ' +
        'In Firebase Console → <em>Firestore Database → Rules</em>, allow access to the <code>entries</code> collection (for quick personal use, allow read/write on <code>/entries/{entryId}</code>), then reload.';
      setSyncState('error', 'Check Firestore Rules');
    } else {
      dom.syncAlert.textContent =
        'Could not reach Firebase right now — changes are cached locally until the connection returns.';
      setSyncState('offline', 'Offline · local cache');
    }
    dom.syncAlert.hidden = false;
  }

  function hideSyncErrorAlert() {
    if (dom.syncAlert) {
      dom.syncAlert.hidden = true;
      dom.syncAlert.innerHTML = '';
    }
  }

  async function persistEntry(entry) {
    saveLocalCache();
    setSyncState('syncing', 'Saving to Firebase…');
    try {
      await saveEntryToCloud(entry);
      hideSyncErrorAlert();
      setSyncState('synced', 'Synced with Firebase');
    } catch (err) {
      console.error('Firebase save failed:', err);
      showSyncErrorAlert(err);
      showToast('Saved locally — Firebase sync needs attention');
    }
  }

  function startCloudSync() {
    setSyncState('connecting', 'Connecting to Firebase…');
    subscribeEntries(
      (cloudEntries, meta) => {
        state.entries = cloudEntries;
        saveLocalCache();
        hideSyncErrorAlert();
        render();

        if (state.activeReaderId) {
          const active = state.entries.find((e) => e.id === state.activeReaderId);
          if (active) {
            renderReader(active);
          } else {
            closeReader();
          }
        }

        if (meta.hasPendingWrites) {
          setSyncState('syncing', 'Syncing changes…');
        } else if (meta.fromCache && !navigator.onLine) {
          setSyncState('offline', 'Offline · cached locally');
        } else {
          setSyncState('synced', 'Synced with Firebase');
        }
      },
      (error) => {
        console.error('Firebase subscription error:', error);
        showSyncErrorAlert(error);
      }
    );
  }

  function syncThemeColorMeta() {
    if (!dom.themeColorMeta) return;
    dom.themeColorMeta.setAttribute(
      'content',
      dom.html.dataset.theme === 'dark' ? '#181d1a' : '#f7f4ee'
    );
  }

  function initTheme() {
    const saved = localStorage.getItem(THEME_KEY);
    if (saved === 'dark' || saved === 'light') {
      dom.html.dataset.theme = saved;
    } else if (window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches) {
      dom.html.dataset.theme = 'dark';
    }
    syncThemeColorMeta();
  }

  function toggleTheme() {
    const next = dom.html.dataset.theme === 'dark' ? 'light' : 'dark';
    dom.html.dataset.theme = next;
    localStorage.setItem(THEME_KEY, next);
    syncThemeColorMeta();
  }

  function syncBodyDrawerState() {
    const anyOpen = !dom.readerOverlay.hidden || !dom.editorOverlay.hidden;
    document.body.style.overflow = anyOpen ? 'hidden' : '';
    document.body.classList.toggle('drawer-open', anyOpen);
  }

  /* ========================================================================
     Filtering & Sorting
     ======================================================================== */
  function getEntryType(entry) {
    return entry && entry.entryType === 'concept' ? 'concept' : 'function';
  }

  function parseKeyRules(raw) {
    return String(raw || '')
      .split('\n')
      .map((line) => line.trim().replace(/^[-*•]\s*/, ''))
      .filter(Boolean);
  }

  function getFilteredEntries() {
    const { stage, type, category, tag, search, sort } = state.filters;
    const query = search.trim().toLowerCase();

    const filtered = state.entries.filter((entry) => {
      if (stage !== 'all' && entry.stage !== stage) return false;
      if (type !== 'all' && getEntryType(entry) !== type) return false;
      if (category !== 'all' && entry.category !== category) return false;
      if (tag && !(entry.tags || []).includes(tag)) return false;

      if (query) {
        const paramText = (entry.parameters || [])
          .map((p) => `${p.name} ${p.type} ${p.description}`)
          .join(' ');
        const haystack = [
          entry.name,
          entry.category,
          entry.summary,
          entry.syntax,
          entry.returnType,
          entry.returnDesc,
          entry.keyRules,
          entry.whenToUse,
          entry.example,
          entry.gotchas,
          entry.notes,
          entry.scrimbaModule,
          paramText,
          (entry.tags || []).join(' '),
        ]
          .join(' ')
          .toLowerCase();

        if (!haystack.includes(query)) return false;
      }

      return true;
    });

    return filtered.sort((a, b) => {
      if (sort === 'name') {
        return (a.name || '').localeCompare(b.name || '');
      }
      if (sort === 'created') {
        return new Date(b.createdAt) - new Date(a.createdAt);
      }
      return new Date(b.updatedAt) - new Date(a.updatedAt);
    });
  }

  function getAllTags() {
    const counts = new Map();
    for (const entry of state.entries) {
      for (const tag of entry.tags || []) {
        counts.set(tag, (counts.get(tag) || 0) + 1);
      }
    }
    return [...counts.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
  }

  /* ========================================================================
     Rendering
     ======================================================================== */
  function render() {
    renderCounts();
    renderTags();
    renderGarden();
  }

  function renderCounts() {
    const counts = { all: state.entries.length, seedling: 0, budding: 0, evergreen: 0 };
    for (const entry of state.entries) {
      if (counts[entry.stage] !== undefined) counts[entry.stage] += 1;
    }
    dom.countAll.textContent = counts.all;
    dom.countSeedling.textContent = counts.seedling;
    dom.countBudding.textContent = counts.budding;
    dom.countEvergreen.textContent = counts.evergreen;

    dom.stagePills.forEach((pill) => {
      const isActive = pill.dataset.stage === state.filters.stage;
      pill.classList.toggle('is-active', isActive);
      pill.setAttribute('aria-selected', String(isActive));
    });
  }

  const COLLAPSED_TAG_LIMIT = 6;

  function renderTags() {
    const allTags = getAllTags();
    if (allTags.length === 0) {
      dom.tagStrip.hidden = true;
      dom.tagStrip.classList.remove('is-expanded');
      dom.tagStrip.innerHTML = '';
      return;
    }

    dom.tagStrip.hidden = false;

    // Pin the currently active tag to the front so it's always visible & 1-click clearable
    const orderedTags = [...allTags];
    if (state.filters.tag) {
      const activeIdx = orderedTags.findIndex(([tag]) => tag === state.filters.tag);
      if (activeIdx > 0) {
        const [activePair] = orderedTags.splice(activeIdx, 1);
        orderedTags.unshift(activePair);
      }
    }

    const hasOverflow = orderedTags.length > COLLAPSED_TAG_LIMIT;
    if (!hasOverflow) state.tagsExpanded = false;

    const visibleTags = state.tagsExpanded
      ? orderedTags
      : orderedTags.slice(0, COLLAPSED_TAG_LIMIT);

    dom.tagStrip.classList.toggle('is-expanded', state.tagsExpanded);

    const chipsHtml = visibleTags
      .map(([tag, count]) => {
        const isActive = state.filters.tag === tag;
        const activeClass = isActive ? ' is-active' : '';
        const clearMark = isActive ? '<span class="tag-chip-clear" aria-hidden="true">×</span>' : '';
        return `<button type="button" class="tag-chip${activeClass}" data-tag="${escapeHtml(tag)}" aria-pressed="${isActive}">#${escapeHtml(tag)} <span aria-hidden="true">(${count})</span>${clearMark}</button>`;
      })
      .join('');

    const hiddenCount = orderedTags.length - COLLAPSED_TAG_LIMIT;
    const toggleHtml = hasOverflow
      ? `<button type="button" class="tag-toggle-btn" data-toggle-tags aria-expanded="${state.tagsExpanded}">${state.tagsExpanded ? 'Show fewer ▴' : `+ ${hiddenCount} more ▾`}</button>`
      : '';

    dom.tagStrip.innerHTML = `<span class="tag-strip-label">Tags:</span>${chipsHtml}${toggleHtml}`;
  }

  function renderGarden() {
    if (state.entries.length === 0) {
      dom.emptyState.hidden = false;
      dom.noMatchesState.hidden = true;
      dom.gardenGrid.hidden = true;
      dom.gardenGrid.innerHTML = '';
      return;
    }

    dom.emptyState.hidden = true;
    const items = getFilteredEntries();

    if (items.length === 0) {
      dom.noMatchesState.hidden = false;
      dom.gardenGrid.hidden = true;
      dom.gardenGrid.innerHTML = '';
      return;
    }

    dom.noMatchesState.hidden = true;
    dom.gardenGrid.hidden = false;

    dom.gardenGrid.innerHTML = items.map(renderEntryCard).join('');
  }

  function renderEntryCard(entry) {
    const stage = STAGES[entry.stage] || STAGES.seedling;
    const typeKey = getEntryType(entry);
    const typeMeta = ENTRY_TYPES[typeKey];
    const mutation = MUTATION_META[entry.mutation] || MUTATION_META.na;
    const paramsCount = (entry.parameters || []).filter((p) => p.name).length;
    const rulesCount = parseKeyRules(entry.keyRules).length;

    const snippetLines = (entry.example || '')
      .split('\n')
      .filter((line) => line.trim() !== '')
      .slice(0, 3)
      .join('\n');

    const facts = [
      `<span class="badge ${typeMeta.badgeClass}">${typeMeta.icon} ${typeMeta.label}</span>`,
    ];

    if (typeKey === 'concept') {
      if (rulesCount > 0) {
        facts.push(`<span class="card-fact">${rulesCount} ${rulesCount === 1 ? 'key rule' : 'key rules'}</span>`);
      }
    } else {
      if (paramsCount > 0) {
        facts.push(`<span class="card-fact">${paramsCount} ${paramsCount === 1 ? 'param' : 'params'}</span>`);
      }
      if (entry.returnType) {
        facts.push(`<span class="card-fact">returns <code>${escapeHtml(entry.returnType)}</code></span>`);
      }
      if (mutation.short) {
        facts.push(`<span class="badge ${mutation.badgeClass}">${escapeHtml(mutation.short)}</span>`);
      }
    }

    const titleClass = typeKey === 'concept' ? 'card-title card-title-concept' : 'card-title';

    return `
      <article class="entry-card" tabindex="0" role="button" data-entry-id="${escapeHtml(entry.id)}" aria-label="Open ${escapeHtml(entry.name)}">
        <div class="card-top">
          <span class="badge ${stage.badgeClass}">${stage.icon} ${stage.label}</span>
          <span class="badge badge-category">${escapeHtml(entry.category || 'General JS')}</span>
        </div>

        <h3 class="${titleClass}">${escapeHtml(entry.name)}</h3>

        ${entry.summary ? `<p class="card-summary">${escapeHtml(entry.summary)}</p>` : ''}

        ${snippetLines ? `<pre class="card-snippet"><code>${highlightJS(snippetLines)}</code></pre>` : ''}

        ${facts.length ? `<div class="card-facts">${facts.join('')}</div>` : ''}

        <div class="card-footer">
          <span class="card-scrimba">${entry.scrimbaModule ? escapeHtml(entry.scrimbaModule) : (entry.tags || []).slice(0, 2).map((t) => `#${escapeHtml(t)}`).join(' ')}</span>
          <span>Tended ${escapeHtml(formatDate(entry.updatedAt))}</span>
        </div>
      </article>
    `;
  }

  /* ========================================================================
     Reader Drawer
     ======================================================================== */
  function openReader(id) {
    const entry = state.entries.find((item) => item.id === id);
    if (!entry) return;

    state.activeReaderId = id;
    renderReader(entry);
    dom.readerOverlay.hidden = false;
    syncBodyDrawerState();
    dom.readerContent.scrollTop = 0;
    dom.closeReaderBtn.focus();
  }

  function closeReader() {
    dom.readerOverlay.hidden = true;
    state.activeReaderId = null;
    syncBodyDrawerState();
  }

  function renderReader(entry) {
    const typeKey = getEntryType(entry);
    const typeMeta = ENTRY_TYPES[typeKey];
    const stageMeta = STAGES[entry.stage] || STAGES.seedling;
    const mutation = MUTATION_META[entry.mutation] || MUTATION_META.na;

    // Top badges: interactive stage switcher for owner; clean read-only stage pill for visitors
    let stageHtml;
    if (state.isOwner) {
      const stageButtons = Object.entries(STAGES)
        .map(([key, meta]) => {
          const active = entry.stage === key ? ' is-active' : '';
          return `<button type="button" class="stage-switch-btn${active}" data-quick-stage="${key}" title="Mark as ${meta.label}">${meta.icon} ${meta.label}</button>`;
        })
        .join('');
      stageHtml = `<div class="stage-switcher" aria-label="Change growth stage">${stageButtons}</div>`;
    } else {
      stageHtml = `<span class="badge ${stageMeta.badgeClass}">${stageMeta.icon} ${stageMeta.label}</span>`;
    }

    dom.readerBadges.innerHTML = `
      ${stageHtml}
      <span class="badge ${typeMeta.badgeClass}">${typeMeta.icon} ${typeMeta.label}</span>
      <span class="badge badge-category">${escapeHtml(entry.category || 'General JS')}</span>
    `;

    // Build sections
    const sections = [];
    const readerTitleClass = typeKey === 'concept' ? 'reader-title reader-title-concept' : 'reader-title';

    sections.push(`
      <h2 class="${readerTitleClass}" id="readerTitle">${escapeHtml(entry.name)}</h2>
      ${entry.summary ? `<p class="reader-summary">${escapeHtml(entry.summary)}</p>` : ''}
    `);

    if (entry.syntax) {
      sections.push(`
        <section class="reader-section">
          <h3 class="reader-section-title">Syntax</h3>
          <div class="syntax-box">${highlightJS(entry.syntax)}</div>
        </section>
      `);
    }

    if (typeKey === 'concept') {
      const rules = parseKeyRules(entry.keyRules);
      if (rules.length > 0) {
        sections.push(`
          <section class="reader-section">
            <h3 class="reader-section-title">Key Rules &amp; Behavior</h3>
            <ul class="rules-list">
              ${rules.map((rule) => `<li>${escapeHtml(rule)}</li>`).join('')}
            </ul>
          </section>
        `);
      }

      if (entry.whenToUse) {
        sections.push(`
          <section class="reader-section">
            <h3 class="reader-section-title">When to Use (vs. Alternatives)</h3>
            <div class="return-card">
              <p class="notes-prose">${escapeHtml(entry.whenToUse)}</p>
            </div>
          </section>
        `);
      }
    } else {
      const validParams = (entry.parameters || []).filter((p) => p.name || p.type || p.description);
      if (validParams.length > 0) {
        const rows = validParams
          .map(
            (param) => `
            <tr>
              <td class="param-name-cell">
                ${escapeHtml(param.name || '—')}
                ${param.optional ? '<span class="param-opt-badge">(optional)</span>' : ''}
              </td>
              <td class="param-type-cell">${param.type ? `<code>${escapeHtml(param.type)}</code>` : '—'}</td>
              <td class="param-desc-cell">${escapeHtml(param.description || '—')}</td>
            </tr>
          `
          )
          .join('');

        sections.push(`
          <section class="reader-section">
            <h3 class="reader-section-title">Input Parameters</h3>
            <table class="params-table">
              <thead>
                <tr>
                  <th>Parameter</th>
                  <th>Type</th>
                  <th>Description</th>
                </tr>
              </thead>
              <tbody>${rows}</tbody>
            </table>
          </section>
        `);
      }

      if (entry.returnType || entry.returnDesc || (entry.mutation && entry.mutation !== 'na')) {
        sections.push(`
          <section class="reader-section">
            <h3 class="reader-section-title">Return Value &amp; Behavior</h3>
            <div class="return-card">
              <div class="return-header">
                ${entry.returnType ? `<span class="return-type-pill">${escapeHtml(entry.returnType)}</span>` : ''}
                ${mutation.short ? `<span class="badge ${mutation.badgeClass}">${escapeHtml(mutation.label)}</span>` : ''}
              </div>
              ${entry.returnDesc ? `<p class="notes-prose">${escapeHtml(entry.returnDesc)}</p>` : ''}
            </div>
          </section>
        `);
      }
    }

    if (entry.example) {
      sections.push(`
        <section class="reader-section">
          <h3 class="reader-section-title">Example</h3>
          <div class="code-block-wrapper">
            <div class="code-block-bar">
              <span>JavaScript</span>
              <button type="button" class="btn btn-ghost btn-xs" id="copyCodeBtn">Copy code</button>
            </div>
            <pre class="code-block"><code>${highlightJS(entry.example)}</code></pre>
            ${entry.output ? `<div class="output-strip"><strong>Output</strong>${escapeHtml(entry.output)}</div>` : ''}
          </div>
        </section>
      `);
    }

    if (entry.gotchas) {
      sections.push(`
        <section class="reader-section">
          <h3 class="reader-section-title">Common Gotchas &amp; Edge Cases</h3>
          <div class="gotcha-box">${escapeHtml(entry.gotchas)}</div>
        </section>
      `);
    }

    if (entry.notes) {
      sections.push(`
        <section class="reader-section">
          <h3 class="reader-section-title">Personal Notes &amp; Reflections</h3>
          <p class="notes-prose">${escapeHtml(entry.notes)}</p>
        </section>
      `);
    }

    // Scrimba & MDN links
    const scrimbaHref = sanitizeUrl(entry.scrimbaUrl);
    const mdnHref = sanitizeUrl(entry.mdnUrl);
    if (entry.scrimbaModule || scrimbaHref || mdnHref) {
      const linkItems = [];
      if (scrimbaHref) {
        linkItems.push(`<a class="link-pill" href="${escapeHtml(scrimbaHref)}" target="_blank" rel="noopener noreferrer">Scrimba: ${escapeHtml(entry.scrimbaModule || 'Open lesson')} ↗</a>`);
      } else if (entry.scrimbaModule) {
        linkItems.push(`<span class="link-pill">Scrimba: ${escapeHtml(entry.scrimbaModule)}</span>`);
      }
      if (mdnHref) {
        linkItems.push(`<a class="link-pill" href="${escapeHtml(mdnHref)}" target="_blank" rel="noopener noreferrer">MDN / Reference ↗</a>`);
      }

      sections.push(`
        <section class="reader-section">
          <h3 class="reader-section-title">Sources</h3>
          <div class="links-row">${linkItems.join('')}</div>
        </section>
      `);
    }

    // Related notes + automatic backlinks
    const explicitRelated = (entry.relatedIds || [])
      .map((relId) => state.entries.find((e) => e.id === relId))
      .filter(Boolean);

    const backlinks = state.entries.filter(
      (other) =>
        other.id !== entry.id &&
        (other.relatedIds || []).includes(entry.id) &&
        !explicitRelated.some((r) => r.id === other.id)
    );

    if (explicitRelated.length > 0 || backlinks.length > 0) {
      const renderRelButtons = (list) =>
        list
          .map(
            (rel) =>
              `<button type="button" class="related-link-btn" data-open-related="${escapeHtml(rel.id)}">${(STAGES[rel.stage] || STAGES.seedling).icon} ${escapeHtml(rel.name)}</button>`
          )
          .join('');

      sections.push(`
        <section class="reader-section">
          <h3 class="reader-section-title">Garden Connections</h3>
          <div class="links-row">
            ${renderRelButtons(explicitRelated)}
            ${renderRelButtons(backlinks)}
          </div>
        </section>
      `);
    }

    if ((entry.tags || []).length > 0) {
      const tagButtons = entry.tags
        .map((t) => `<button type="button" class="tag-chip" data-reader-tag="${escapeHtml(t)}">#${escapeHtml(t)}</button>`)
        .join('');
      sections.push(`
        <section class="reader-section">
          <h3 class="reader-section-title">Tags</h3>
          <div class="links-row">${tagButtons}</div>
        </section>
      `);
    }

    dom.readerContent.innerHTML = sections.join('');
    dom.readerDates.textContent = `Planted ${formatDate(entry.createdAt)} · Last tended ${formatDate(entry.updatedAt)}`;
  }

  /* ========================================================================
     Editor Drawer
     ======================================================================== */
  function createParamRow(param = { name: '', type: '', description: '', optional: false }) {
    const row = document.createElement('div');
    row.className = 'param-row';
    row.innerHTML = `
      <input type="text" class="input mono-input param-name-input" placeholder="name" value="${escapeHtml(param.name)}" aria-label="Parameter name" autocapitalize="off" autocorrect="off" spellcheck="false" />
      <input type="text" class="input mono-input param-type-input" placeholder="type" value="${escapeHtml(param.type)}" aria-label="Parameter type" autocapitalize="off" autocorrect="off" spellcheck="false" />
      <input type="text" class="input param-desc-input" placeholder="What does this parameter do?" value="${escapeHtml(param.description)}" aria-label="Parameter description" />
      <label class="param-opt-toggle" title="Mark parameter as optional">
        <input type="checkbox" class="param-opt-input" ${param.optional ? 'checked' : ''} />
        <span>opt</span>
      </label>
      <button type="button" class="param-remove-btn" aria-label="Remove parameter" title="Remove parameter">
        <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
          <line x1="18" y1="6" x2="6" y2="18" />
          <line x1="6" y1="6" x2="18" y2="18" />
        </svg>
      </button>
    `;
    return row;
  }

  function renderRelatedPicker(currentId, selectedIds = []) {
    const others = state.entries
      .filter((e) => e.id !== currentId)
      .sort((a, b) => (a.name || '').localeCompare(b.name || ''));

    if (others.length === 0) {
      dom.relatedField.hidden = true;
      dom.relatedPicker.innerHTML = '';
      return;
    }

    dom.relatedField.hidden = false;
    const selectedSet = new Set(selectedIds);
    dom.relatedPicker.innerHTML = others
      .map(
        (other) => `
        <label class="related-option">
          <input type="checkbox" name="relatedIds" value="${escapeHtml(other.id)}" ${selectedSet.has(other.id) ? 'checked' : ''} />
          <span>${escapeHtml(other.name)}</span>
        </label>
      `
      )
      .join('');
  }

  function applyEditorEntryType(type, { autoAdjustCategory = false } = {}) {
    const isConcept = type === 'concept';
    dom.secParams.hidden = isConcept;
    dom.secConceptRules.hidden = !isConcept;

    if (dom.secMiddleJumpPill) {
      dom.secMiddleJumpPill.textContent = isConcept ? 'Key Rules' : 'Params & Return';
      dom.secMiddleJumpPill.dataset.jumpTarget = isConcept ? 'secConceptRules' : 'secParams';
    }

    dom.entryNameLabel.textContent = isConcept ? 'Concept / Pattern Name' : 'Function / Method Name';
    dom.entryName.placeholder = isConcept ? 'e.g., Arrow Functions (=>)' : 'e.g., Array.prototype.map()';
    dom.entryName.classList.toggle('mono-input', !isConcept);

    dom.entrySummaryLabel.textContent = isConcept
      ? 'In One Sentence (Core Mental Model)'
      : 'In One Sentence (What does it do?)';
    dom.entrySummary.placeholder = isConcept
      ? 'e.g., A concise way to write function expressions with implicit returns and lexical `this`.'
      : 'e.g., Creates a new array by transforming every element with a callback function.';

    dom.entrySyntax.placeholder = isConcept
      ? 'e.g., const add = (a, b) => a + b'
      : 'e.g., array.map((element, index, array) => newValue)';

    dom.entryExample.placeholder = isConcept
      ? '// Regular function\nfunction double(n) { return n * 2; }\n\n// Arrow function\nconst double = n => n * 2;'
      : 'const prices = [10, 20, 30];\nconst doubled = prices.map(price => price * 2);\nconsole.log(doubled); // [20, 40, 60]';

    if (autoAdjustCategory && !state.editingId) {
      if (isConcept && dom.entryCategory.value === 'Array Methods') {
        dom.entryCategory.value = 'Functions & Scope';
      } else if (!isConcept && dom.entryCategory.value === 'Functions & Scope') {
        dom.entryCategory.value = 'Array Methods';
      }
      syncCustomSelect(dom.entryCategory);
    }
  }

  function openEditor(entry = null) {
    if (!state.isOwner) {
      showToast('Read-only mode — sign in as owner to edit');
      return;
    }
    state.editingId = entry ? entry.id : null;
    dom.editorHeading.textContent = entry ? 'Tend Entry' : 'Plant a New Entry';
    dom.nameError.hidden = true;

    const targetType = entry ? getEntryType(entry) : 'function';
    const typeRadio = dom.entryForm.querySelector(`input[name="entryType"][value="${targetType}"]`);
    if (typeRadio) typeRadio.checked = true;

    dom.entryId.value = entry ? entry.id : '';
    dom.entryName.value = entry ? entry.name : '';
    dom.entryCategory.value = entry ? entry.category : (targetType === 'concept' ? 'Functions & Scope' : 'Array Methods');
    dom.entrySummary.value = entry ? entry.summary : '';
    dom.entryReturnType.value = entry ? entry.returnType : '';
    dom.entryMutation.value = entry ? entry.mutation : 'pure';
    dom.entryReturnDesc.value = entry ? entry.returnDesc : '';
    dom.entryKeyRules.value = entry ? (entry.keyRules || '') : '';
    dom.entryWhenToUse.value = entry ? (entry.whenToUse || '') : '';
    dom.entrySyntax.value = entry ? entry.syntax : '';
    dom.entryExample.value = entry ? entry.example : '';
    dom.entryOutput.value = entry ? entry.output : '';
    dom.entryGotchas.value = entry ? entry.gotchas : '';
    dom.entryNotes.value = entry ? entry.notes : '';
    dom.entryScrimba.value = entry ? entry.scrimbaModule : '';
    dom.entryScrimbaUrl.value = entry ? entry.scrimbaUrl : '';
    dom.entryMdnUrl.value = entry ? entry.mdnUrl : '';
    dom.entryTags.value = entry ? (entry.tags || []).join(', ') : '';

    applyEditorEntryType(targetType);
    syncCustomSelect(dom.entryCategory);
    syncCustomSelect(dom.entryMutation);

    // Stage radio
    const targetStage = entry ? entry.stage : 'seedling';
    const radio = dom.entryForm.querySelector(`input[name="stage"][value="${targetStage}"]`);
    if (radio) radio.checked = true;

    // Parameters
    dom.paramsList.innerHTML = '';
    const params = entry && entry.parameters && entry.parameters.length > 0
      ? entry.parameters
      : [{ name: '', type: '', description: '', optional: false }];
    params.forEach((p) => dom.paramsList.appendChild(createParamRow(p)));

    // Related notes picker
    renderRelatedPicker(state.editingId, entry ? entry.relatedIds : []);

    dom.editorOverlay.hidden = false;
    syncBodyDrawerState();
    dom.entryForm.scrollTop = 0;
    setActiveJumpPill('secConcept');

    // Avoid popping the mobile virtual keyboard unexpectedly until the user taps a field
    if (window.innerWidth > 720) {
      setTimeout(() => dom.entryName.focus(), 40);
    }
  }

  function closeEditor() {
    closeAllCustomSelects();
    dom.editorOverlay.hidden = true;
    state.editingId = null;
    syncBodyDrawerState();
  }

  function setActiveJumpPill(targetId) {
    dom.editorJumpPills.forEach((pill) => {
      pill.classList.toggle('is-active', pill.dataset.jumpTarget === targetId);
    });
  }

  function insertSnippetAtCursor(textarea, text, cursorOffset = 0) {
    const start = textarea.selectionStart ?? textarea.value.length;
    const end = textarea.selectionEnd ?? textarea.value.length;
    const selected = textarea.value.slice(start, end);

    let inserted = text;
    let nextPos = start + text.length + cursorOffset;

    // If user selected text and clicked a pair like (), {}, [], ``, wrap the selection
    if (selected && cursorOffset === -1 && text.length === 2) {
      inserted = `${text[0]}${selected}${text[1]}`;
      nextPos = start + inserted.length;
    }

    textarea.value = `${textarea.value.slice(0, start)}${inserted}${textarea.value.slice(end)}`;
    textarea.focus();
    textarea.selectionStart = textarea.selectionEnd = nextPos;
  }

  function collectParameters() {
    const rows = dom.paramsList.querySelectorAll('.param-row');
    const result = [];
    rows.forEach((row) => {
      const name = row.querySelector('.param-name-input').value.trim();
      const type = row.querySelector('.param-type-input').value.trim();
      const description = row.querySelector('.param-desc-input').value.trim();
      const optional = row.querySelector('.param-opt-input').checked;
      if (name || type || description) {
        result.push({ name, type, description, optional });
      }
    });
    return result;
  }

  function handleSaveEntry(event) {
    event.preventDefault();
    if (!state.isOwner) {
      showToast('Only the garden owner can save changes');
      return;
    }

    const name = dom.entryName.value.trim();
    if (!name) {
      dom.nameError.hidden = false;
      dom.entryName.focus();
      return;
    }
    dom.nameError.hidden = true;

    const typeInput = dom.entryForm.querySelector('input[name="entryType"]:checked');
    const entryType = typeInput && typeInput.value === 'concept' ? 'concept' : 'function';

    const stageInput = dom.entryForm.querySelector('input[name="stage"]:checked');
    const stage = stageInput ? stageInput.value : 'seedling';

    const tags = [...new Set(
      dom.entryTags.value
        .split(',')
        .map((t) => t.trim().toLowerCase().replace(/^#/, ''))
        .filter(Boolean)
    )];

    const relatedIds = [...dom.relatedPicker.querySelectorAll('input[name="relatedIds"]:checked')].map(
      (cb) => cb.value
    );

    const now = new Date().toISOString();
    const existing = state.editingId
      ? state.entries.find((e) => e.id === state.editingId)
      : null;

    const entryData = {
      id: existing ? existing.id : generateId(),
      entryType,
      name,
      category: dom.entryCategory.value,
      stage,
      summary: dom.entrySummary.value.trim(),
      parameters: entryType === 'function' ? collectParameters() : [],
      returnType: entryType === 'function' ? dom.entryReturnType.value.trim() : '',
      mutation: entryType === 'function' ? dom.entryMutation.value : 'na',
      returnDesc: entryType === 'function' ? dom.entryReturnDesc.value.trim() : '',
      keyRules: entryType === 'concept' ? dom.entryKeyRules.value.trim() : '',
      whenToUse: entryType === 'concept' ? dom.entryWhenToUse.value.trim() : '',
      syntax: dom.entrySyntax.value.trim(),
      example: dom.entryExample.value.replace(/\s+$/, ''),
      output: dom.entryOutput.value.trim(),
      gotchas: dom.entryGotchas.value.trim(),
      notes: dom.entryNotes.value.trim(),
      scrimbaModule: dom.entryScrimba.value.trim(),
      scrimbaUrl: dom.entryScrimbaUrl.value.trim(),
      mdnUrl: dom.entryMdnUrl.value.trim(),
      tags,
      relatedIds,
      createdAt: existing ? existing.createdAt : now,
      updatedAt: now,
    };

    if (existing) {
      const idx = state.entries.findIndex((e) => e.id === existing.id);
      state.entries[idx] = entryData;
      showToast('Entry updated');
    } else {
      state.entries.unshift(entryData);
      showToast('Entry planted in your garden');
    }

    render();
    closeEditor();

    // If we were reading this entry, refresh the reader pane
    if (state.activeReaderId === entryData.id) {
      renderReader(entryData);
    }

    persistEntry(entryData);
  }

  async function handleDeleteEntry(id) {
    if (!state.isOwner) {
      showToast('Only the garden owner can delete entries');
      return;
    }
    const entry = state.entries.find((e) => e.id === id);
    if (!entry) return;

    const confirmed = window.confirm(`Remove "${entry.name}" from your journal? This cannot be undone.`);
    if (!confirmed) return;

    const updatedRelatedEntries = [];
    state.entries = state.entries
      .filter((e) => e.id !== id)
      .map((e) => {
        if ((e.relatedIds || []).includes(id)) {
          const cleaned = {
            ...e,
            relatedIds: e.relatedIds.filter((relId) => relId !== id),
          };
          updatedRelatedEntries.push(cleaned);
          return cleaned;
        }
        return e;
      });

    saveLocalCache();
    closeReader();
    render();
    showToast('Entry removed');

    setSyncState('syncing', 'Syncing deletion…');
    try {
      await deleteEntryFromCloud(id, updatedRelatedEntries);
      hideSyncErrorAlert();
      setSyncState('synced', 'Synced with Firebase');
    } catch (err) {
      console.error('Firebase delete failed:', err);
      showSyncErrorAlert(err);
      showToast('Removed locally — Firebase sync needs attention');
    }
  }

  /* ========================================================================
     Sample Entry (Optional Preview from Empty State)
     ======================================================================== */
  function plantSampleEntry() {
    if (!state.isOwner) return;
    const now = new Date().toISOString();
    const sample = {
      id: generateId(),
      entryType: 'function',
      name: 'Array.prototype.map()',
      category: 'Array Methods',
      stage: 'seedling',
      summary: 'Creates a brand-new array populated with the results of calling a function on every element.',
      parameters: [
        { name: 'callbackFn', type: 'Function', description: 'Runs once for each element: (element, index, array) => newValue', optional: false },
        { name: 'thisArg', type: 'Object', description: 'Value to use as `this` when executing callbackFn', optional: true },
      ],
      returnType: 'Array',
      mutation: 'pure',
      returnDesc: 'A new array of the exact same length with each element transformed by the callback.',
      syntax: 'const newArr = arr.map((item, index, array) => transformedItem)',
      example:
        'const prices = [12, 25, 40];\n' +
        'const withTax = prices.map((price) => {\n' +
        '  return Number((price * 1.1).toFixed(2));\n' +
        '});\n' +
        'console.log(withTax);',
      output: '[13.2, 27.5, 44]',
      gotchas: 'If you use curly braces {} in the arrow function, you must explicitly write `return` — otherwise map() fills the new array with `undefined`.',
      notes: 'Reach for .map() whenever I want to transform every item 1-to-1 (like turning an array of strings into HTML elements in Scrimba projects). Use .forEach() instead if I do not need a new array.',
      scrimbaModule: 'Learn JavaScript — Sample Entry (feel free to edit or delete)',
      scrimbaUrl: 'https://scrimba.com/',
      mdnUrl: 'https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Global_Objects/Array/map',
      tags: ['arrays', 'higher-order', 'functional'],
      relatedIds: [],
      createdAt: now,
      updatedAt: now,
    };

    state.entries.unshift(sample);
    render();
    showToast('Sample entry added — click it to explore or edit');
    persistEntry(sample);
  }

  /* ========================================================================
     Markdown & JSON Export / Import
     ======================================================================== */
  function entryToMarkdown(entry) {
    const typeKey = getEntryType(entry);
    const typeMeta = ENTRY_TYPES[typeKey];
    const stage = STAGES[entry.stage] || STAGES.seedling;
    const mutation = MUTATION_META[entry.mutation] || MUTATION_META.na;
    const heading = typeKey === 'concept' ? `# ${entry.name}` : `# \`${entry.name}\``;
    const lines = [
      heading,
      '',
      `- **Type:** ${typeMeta.icon} ${typeMeta.label}`,
      `- **Stage:** ${stage.icon} ${stage.label}`,
      `- **Category:** ${entry.category || 'General JS'}`,
      entry.scrimbaModule ? `- **Scrimba:** ${entry.scrimbaModule}${entry.scrimbaUrl ? ` (${entry.scrimbaUrl})` : ''}` : null,
      entry.mdnUrl ? `- **Reference:** ${entry.mdnUrl}` : null,
      (entry.tags || []).length ? `- **Tags:** ${entry.tags.map((t) => `#${t}`).join(', ')}` : null,
      `- **Planted:** ${formatDate(entry.createdAt)} · **Last tended:** ${formatDate(entry.updatedAt)}`,
      '',
    ].filter((line) => line !== null);

    if (entry.summary) {
      lines.push(entry.summary, '');
    }

    if (entry.syntax) {
      lines.push('## Syntax', '', '```js', entry.syntax, '```', '');
    }

    if (typeKey === 'concept') {
      const rules = parseKeyRules(entry.keyRules);
      if (rules.length > 0) {
        lines.push('## Key Rules & Behavior', '', ...rules.map((r) => `- ${r}`), '');
      }
      if (entry.whenToUse) {
        lines.push('## When to Use', '', entry.whenToUse, '');
      }
    } else {
      const params = (entry.parameters || []).filter((p) => p.name || p.type || p.description);
      if (params.length > 0) {
        lines.push('## Input Parameters', '', '| Parameter | Type | Optional | Description |', '| --- | --- | --- | --- |');
        params.forEach((p) => {
          lines.push(`| \`${p.name || '—'}\` | \`${p.type || '—'}\` | ${p.optional ? 'Yes' : 'No'} | ${(p.description || '—').replace(/\|/g, '\\|')} |`);
        });
        lines.push('');
      }

      if (entry.returnType || entry.returnDesc || mutation.short) {
        lines.push('## Return Value', '');
        if (entry.returnType) lines.push(`- **Type:** \`${entry.returnType}\``);
        if (mutation.short) lines.push(`- **Behavior:** ${mutation.label}`);
        if (entry.returnDesc) lines.push('', entry.returnDesc);
        lines.push('');
      }
    }

    if (entry.example) {
      lines.push('## Example', '', '```js', entry.example, '```', '');
      if (entry.output) {
        lines.push(`**Output:** \`${entry.output}\``, '');
      }
    }

    if (entry.gotchas) {
      lines.push('## Common Gotchas', '', entry.gotchas, '');
    }

    if (entry.notes) {
      lines.push('## Personal Notes', '', entry.notes, '');
    }

    return lines.join('\n').trim() + '\n';
  }

  function downloadFile(filename, content, mimeType) {
    const blob = new Blob([content], { type: mimeType });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
  }

  function exportJson() {
    const dateStamp = new Date().toISOString().slice(0, 10);
    const payload = {
      exportedAt: new Date().toISOString(),
      version: 1,
      entries: state.entries,
    };
    downloadFile(`javascript-journal-${dateStamp}.json`, JSON.stringify(payload, null, 2), 'application/json');
    showToast('JSON backup downloaded');
  }

  function exportAllMarkdown() {
    if (state.entries.length === 0) {
      showToast('Your garden is empty — plant an entry first');
      return;
    }
    const dateStamp = new Date().toISOString().slice(0, 10);
    const header = `# JavaScript Journal\n\n_Exported on ${formatDate(new Date().toISOString())} · ${state.entries.length} entries_\n\n---\n\n`;
    const body = state.entries.map(entryToMarkdown).join('\n---\n\n');
    downloadFile(`javascript-journal-${dateStamp}.md`, header + body, 'text/markdown');
    showToast('Markdown journal exported');
  }

  function handleImportFile(event) {
    if (!state.isOwner) return;
    const file = event.target.files && event.target.files[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result));
        const incoming = Array.isArray(parsed) ? parsed : parsed.entries;
        if (!Array.isArray(incoming)) {
          throw new Error('Invalid format');
        }

        const existingIds = new Set(state.entries.map((e) => e.id));
        const newlyAdded = [];

        incoming.forEach((raw) => {
          if (!raw || typeof raw.name !== 'string' || !raw.name.trim()) return;
          const id = raw.id && !existingIds.has(raw.id) ? String(raw.id) : generateId();
          existingIds.add(id);
          const now = new Date().toISOString();
          const normalized = {
            id,
            entryType: raw.entryType === 'concept' ? 'concept' : 'function',
            name: raw.name.trim(),
            category: raw.category || 'General JS',
            stage: STAGES[raw.stage] ? raw.stage : 'seedling',
            summary: raw.summary || '',
            parameters: Array.isArray(raw.parameters) ? raw.parameters : [],
            returnType: raw.returnType || '',
            mutation: MUTATION_META[raw.mutation] ? raw.mutation : 'pure',
            returnDesc: raw.returnDesc || '',
            keyRules: raw.keyRules || '',
            whenToUse: raw.whenToUse || '',
            syntax: raw.syntax || '',
            example: raw.example || '',
            output: raw.output || '',
            gotchas: raw.gotchas || '',
            notes: raw.notes || '',
            scrimbaModule: raw.scrimbaModule || '',
            scrimbaUrl: raw.scrimbaUrl || '',
            mdnUrl: raw.mdnUrl || '',
            tags: Array.isArray(raw.tags) ? raw.tags : [],
            relatedIds: Array.isArray(raw.relatedIds) ? raw.relatedIds : [],
            createdAt: raw.createdAt || now,
            updatedAt: raw.updatedAt || now,
          };
          state.entries.push(normalized);
          newlyAdded.push(normalized);
        });

        saveLocalCache();
        render();
        showToast(`Imported ${newlyAdded.length} ${newlyAdded.length === 1 ? 'entry' : 'entries'}`);

        if (newlyAdded.length > 0) {
          setSyncState('syncing', 'Uploading imported notes…');
          batchSaveEntriesToCloud(newlyAdded)
            .then(() => {
              hideSyncErrorAlert();
              setSyncState('synced', 'Synced with Firebase');
            })
            .catch((err) => {
              console.error('Firebase batch import failed:', err);
              showSyncErrorAlert(err);
            });
        }
      } catch {
        showToast('Could not import file — expected a valid Journal JSON backup');
      } finally {
        dom.importFileInput.value = '';
      }
    };
    reader.readAsText(file);
  }

  /* ========================================================================
     Event Binding
     ======================================================================== */
  function bindEvents() {
    dom.themeToggleBtn.addEventListener('click', toggleTheme);
    dom.newEntryBtn.addEventListener('click', () => openEditor(null));
    if (dom.mobileFabBtn) {
      dom.mobileFabBtn.addEventListener('click', () => openEditor(null));
    }
    dom.emptyNewEntryBtn.addEventListener('click', () => openEditor(null));
    dom.seedExampleBtn.addEventListener('click', plantSampleEntry);

    dom.clearFiltersBtn.addEventListener('click', () => {
      state.filters.stage = 'all';
      state.filters.type = 'all';
      state.filters.category = 'all';
      state.filters.tag = null;
      state.filters.search = '';
      dom.searchInput.value = '';
      if (dom.typeFilter) {
        dom.typeFilter.value = 'all';
        syncCustomSelect(dom.typeFilter);
      }
      dom.categoryFilter.value = 'all';
      syncCustomSelect(dom.categoryFilter);
      render();
    });

    // Data Dropdown
    dom.dataMenuBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      const willOpen = dom.dataMenu.hidden;
      dom.dataMenu.hidden = !willOpen;
      dom.dataMenuBtn.setAttribute('aria-expanded', String(willOpen));
    });

    document.addEventListener('click', (e) => {
      if (!dom.dataMenu.hidden && !dom.dataMenu.contains(e.target) && e.target !== dom.dataMenuBtn) {
        dom.dataMenu.hidden = true;
        dom.dataMenuBtn.setAttribute('aria-expanded', 'false');
      }
    });

    dom.exportJsonBtn.addEventListener('click', () => {
      dom.dataMenu.hidden = true;
      exportJson();
    });

    dom.importJsonBtn.addEventListener('click', () => {
      dom.dataMenu.hidden = true;
      dom.importFileInput.click();
    });

    dom.exportMdBtn.addEventListener('click', () => {
      dom.dataMenu.hidden = true;
      exportAllMarkdown();
    });

    dom.importFileInput.addEventListener('change', handleImportFile);

    // Stage Filter Pills
    dom.stagePills.forEach((pill) => {
      pill.addEventListener('click', () => {
        state.filters.stage = pill.dataset.stage;
        render();
      });
    });

    // Search, Type, Category, Sort
    dom.searchInput.addEventListener('input', (e) => {
      state.filters.search = e.target.value;
      renderGarden();
    });

    if (dom.typeFilter) {
      dom.typeFilter.addEventListener('change', (e) => {
        state.filters.type = e.target.value;
        renderGarden();
      });
    }

    dom.categoryFilter.addEventListener('change', (e) => {
      state.filters.category = e.target.value;
      renderGarden();
    });

    dom.sortSelect.addEventListener('change', (e) => {
      state.filters.sort = e.target.value;
      renderGarden();
    });

    // Tag Filter & Expand/Collapse Clicks
    dom.tagStrip.addEventListener('click', (e) => {
      if (e.target.closest('[data-toggle-tags]')) {
        state.tagsExpanded = !state.tagsExpanded;
        renderTags();
        return;
      }
      const btn = e.target.closest('[data-tag]');
      if (!btn) return;
      const clicked = btn.dataset.tag;
      state.filters.tag = state.filters.tag === clicked ? null : clicked;
      render();
    });

    // Card Clicks & Keyboard Open
    dom.gardenGrid.addEventListener('click', (e) => {
      const card = e.target.closest('[data-entry-id]');
      if (card) openReader(card.dataset.entryId);
    });

    dom.gardenGrid.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ') {
        const card = e.target.closest('[data-entry-id]');
        if (card) {
          e.preventDefault();
          openReader(card.dataset.entryId);
        }
      }
    });

    // Reader Drawer Events
    dom.closeReaderBtn.addEventListener('click', closeReader);
    dom.readerOverlay.addEventListener('click', (e) => {
      if (e.target === dom.readerOverlay) closeReader();
    });

    dom.editEntryBtn.addEventListener('click', () => {
      const entry = state.entries.find((item) => item.id === state.activeReaderId);
      if (entry) openEditor(entry);
    });

    dom.deleteEntryBtn.addEventListener('click', () => {
      if (state.activeReaderId) handleDeleteEntry(state.activeReaderId);
    });

    dom.copyMdEntryBtn.addEventListener('click', async () => {
      const entry = state.entries.find((item) => item.id === state.activeReaderId);
      if (!entry) return;
      try {
        await navigator.clipboard.writeText(entryToMarkdown(entry));
        showToast('Copied note as Markdown');
      } catch {
        showToast('Clipboard permission unavailable');
      }
    });

    // Quick Stage Change inside Reader (owner only)
    dom.readerBadges.addEventListener('click', (e) => {
      if (!state.isOwner) return;
      const btn = e.target.closest('[data-quick-stage]');
      if (!btn || !state.activeReaderId) return;
      const entry = state.entries.find((item) => item.id === state.activeReaderId);
      if (!entry) return;
      entry.stage = btn.dataset.quickStage;
      entry.updatedAt = new Date().toISOString();
      render();
      renderReader(entry);
      showToast(`Marked as ${STAGES[entry.stage].icon} ${STAGES[entry.stage].label}`);
      persistEntry(entry);
    });

    // Reader Internal Actions (Copy code, Related entry, Tag click)
    dom.readerContent.addEventListener('click', async (e) => {
      const copyBtn = e.target.closest('#copyCodeBtn');
      if (copyBtn && state.activeReaderId) {
        const entry = state.entries.find((item) => item.id === state.activeReaderId);
        if (entry && entry.example) {
          try {
            await navigator.clipboard.writeText(entry.example);
            showToast('Code copied');
          } catch {
            showToast('Clipboard permission unavailable');
          }
        }
        return;
      }

      const relBtn = e.target.closest('[data-open-related]');
      if (relBtn) {
        openReader(relBtn.dataset.openRelated);
        return;
      }

      const tagBtn = e.target.closest('[data-reader-tag]');
      if (tagBtn) {
        state.filters.tag = tagBtn.dataset.readerTag;
        closeReader();
        render();
      }
    });

    // Editor Drawer Events
    dom.closeEditorBtn.addEventListener('click', closeEditor);
    dom.cancelEditorBtn.addEventListener('click', closeEditor);
    dom.editorOverlay.addEventListener('click', (e) => {
      if (e.target === dom.editorOverlay) closeEditor();
    });

    dom.addParamBtn.addEventListener('click', () => {
      const row = createParamRow();
      dom.paramsList.appendChild(row);
      row.querySelector('.param-name-input').focus();
    });

    dom.paramsList.addEventListener('click', (e) => {
      const removeBtn = e.target.closest('.param-remove-btn');
      if (!removeBtn) return;
      const row = removeBtn.closest('.param-row');
      if (dom.paramsList.children.length > 1) {
        row.remove();
      } else {
        row.querySelectorAll('input[type="text"]').forEach((inp) => { inp.value = ''; });
        row.querySelector('.param-opt-input').checked = false;
      }
    });

    // Editor Section Jump Bar
    let jumpScrollLockUntil = 0;
    dom.editorJumpPills.forEach((pill) => {
      pill.addEventListener('click', () => {
        const targetId = pill.dataset.jumpTarget;
        const section = document.getElementById(targetId);
        if (section) {
          jumpScrollLockUntil = Date.now() + 450;
          setActiveJumpPill(targetId);
          section.scrollIntoView({ behavior: 'smooth', block: 'start' });
        }
      });
    });

    // Entry Type radio switch in Editor
    dom.entryForm.querySelectorAll('input[name="entryType"]').forEach((radio) => {
      radio.addEventListener('change', (e) => {
        applyEditorEntryType(e.target.value, { autoAdjustCategory: true });
      });
    });

    // Update active jump pill as user scrolls through editor sections
    dom.entryForm.addEventListener('scroll', () => {
      if (Date.now() < jumpScrollLockUntil) return;
      const sections = dom.entryForm.querySelectorAll('.form-section[id]');
      let currentId = 'secConcept';
      const containerTop = dom.entryForm.getBoundingClientRect().top;
      sections.forEach((sec) => {
        if (sec.hidden) return;
        if (sec.getBoundingClientRect().top - containerTop <= 110) {
          currentId = sec.id;
        }
      });
      setActiveJumpPill(currentId);
    });

    // Mobile-friendly JS Quick-Insert Symbol Bar
    if (dom.codeQuickbar) {
      dom.codeQuickbar.addEventListener('click', (e) => {
        const keyBtn = e.target.closest('.quick-key');
        if (!keyBtn) return;
        const snippet = keyBtn.dataset.insert || '';
        const offset = Number(keyBtn.dataset.cursor || 0);
        insertSnippetAtCursor(dom.entryExample, snippet, offset);
      });
    }

    // Tab indentation inside code example textarea
    dom.entryExample.addEventListener('keydown', (e) => {
      if (e.key === 'Tab') {
        e.preventDefault();
        insertSnippetAtCursor(dom.entryExample, '  ', 0);
      }
    });

    dom.entryName.addEventListener('input', () => {
      if (dom.entryName.value.trim()) dom.nameError.hidden = true;
    });

    dom.entryForm.addEventListener('submit', handleSaveEntry);

    // Global Keyboard Shortcuts
    document.addEventListener('keydown', (e) => {
      const tagName = (document.activeElement && document.activeElement.tagName) || '';
      const isTyping = ['INPUT', 'TEXTAREA', 'SELECT'].includes(tagName);

      if (e.key === 'Escape') {
        if (closeAllCustomSelects({ restoreFocus: true })) {
          return;
        }
        if (!dom.editorOverlay.hidden) {
          closeEditor();
        } else if (!dom.readerOverlay.hidden) {
          closeReader();
        }
        return;
      }

      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 's' && !dom.editorOverlay.hidden) {
        e.preventDefault();
        dom.entryForm.requestSubmit();
        return;
      }

      if (isTyping) return;

      if (e.key === '/' && dom.editorOverlay.hidden && dom.readerOverlay.hidden) {
        e.preventDefault();
        dom.searchInput.focus();
      } else if (e.key.toLowerCase() === 'n' && state.isOwner && dom.editorOverlay.hidden && dom.readerOverlay.hidden) {
        e.preventDefault();
        openEditor(null);
      }
    });
  }

  /* ========================================================================
     Accessible Custom Digital Garden Selects
     Replaces native OS-white dropdown popups with themed parchment/evening menus.
     ======================================================================== */
  const customSelects = new Map();

  function syncCustomSelect(selectEl) {
    const api = customSelects.get(selectEl);
    if (api) api.sync();
  }

  function closeAllCustomSelects({ except = null, restoreFocus = false } = {}) {
    let closedAny = false;
    customSelects.forEach((api, selectEl) => {
      if (selectEl !== except && api.isOpen()) {
        api.close({ restoreFocus });
        closedAny = true;
      }
    });
    return closedAny;
  }

  function enhanceCustomSelect(selectEl) {
    if (!selectEl || customSelects.has(selectEl)) return;

    const isFilter = selectEl.classList.contains('select-input');
    const wrapper = document.createElement('div');
    wrapper.className = `garden-select ${isFilter ? 'is-filter' : 'is-form'}`;
    if (selectEl.classList.contains('select-sort')) {
      wrapper.classList.add('select-sort');
    }

    selectEl.parentNode.insertBefore(wrapper, selectEl);
    wrapper.appendChild(selectEl);
    selectEl.classList.add('garden-select-native');
    selectEl.tabIndex = -1;
    selectEl.setAttribute('aria-hidden', 'true');

    const labelEl = selectEl.id ? document.querySelector(`label[for="${selectEl.id}"]`) : null;
    const ariaLabel = labelEl ? labelEl.textContent.trim() : 'Select option';

    const trigger = document.createElement('button');
    trigger.type = 'button';
    trigger.className = 'garden-select-trigger';
    trigger.setAttribute('aria-haspopup', 'listbox');
    trigger.setAttribute('aria-expanded', 'false');
    trigger.setAttribute('aria-label', ariaLabel);

    const valueSpan = document.createElement('span');
    valueSpan.className = 'garden-select-value';

    const chevron = document.createElement('span');
    chevron.className = 'garden-select-chevron';
    chevron.setAttribute('aria-hidden', 'true');
    chevron.innerHTML =
      '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="6 9 12 15 18 9"/></svg>';

    trigger.append(valueSpan, chevron);

    const menu = document.createElement('div');
    menu.className = 'garden-select-menu';
    menu.setAttribute('role', 'listbox');
    menu.setAttribute('aria-label', ariaLabel);
    menu.hidden = true;

    const optionButtons = [];
    [...selectEl.options].forEach((opt) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'garden-select-option';
      btn.setAttribute('role', 'option');
      btn.dataset.value = opt.value;
      btn.innerHTML =
        `<span>${escapeHtml(opt.textContent)}</span>` +
        '<svg class="garden-select-check" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="20 6 9 17 4 12"/></svg>';
      menu.appendChild(btn);
      optionButtons.push(btn);
    });

    wrapper.append(trigger, menu);

    let open = false;
    let highlightedIndex = 0;

    function sync() {
      const selectedOpt = selectEl.options[selectEl.selectedIndex];
      valueSpan.textContent = selectedOpt ? selectedOpt.textContent : '';
      optionButtons.forEach((btn, idx) => {
        const isSelected = btn.dataset.value === selectEl.value;
        btn.classList.toggle('is-selected', isSelected);
        btn.setAttribute('aria-selected', String(isSelected));
        if (isSelected) highlightedIndex = idx;
      });
    }

    function setHighlight(index) {
      if (optionButtons.length === 0) return;
      highlightedIndex = (index + optionButtons.length) % optionButtons.length;
      optionButtons.forEach((btn, idx) => {
        btn.classList.toggle('is-highlighted', idx === highlightedIndex);
      });
      optionButtons[highlightedIndex].scrollIntoView({ block: 'nearest' });
    }

    function openMenu() {
      closeAllCustomSelects({ except: selectEl });
      sync();
      open = true;
      wrapper.classList.add('is-open');
      menu.hidden = false;
      trigger.setAttribute('aria-expanded', 'true');

      // Flip upward if there isn't enough room below in the viewport
      const rect = trigger.getBoundingClientRect();
      const spaceBelow = window.innerHeight - rect.bottom;
      const spaceAbove = rect.top;
      wrapper.classList.toggle('is-dropup', spaceBelow < 240 && spaceAbove > spaceBelow);

      setHighlight(highlightedIndex);
    }

    function closeMenu({ restoreFocus = false } = {}) {
      if (!open) return;
      open = false;
      wrapper.classList.remove('is-open', 'is-dropup');
      menu.hidden = true;
      trigger.setAttribute('aria-expanded', 'false');
      optionButtons.forEach((btn) => btn.classList.remove('is-highlighted'));
      if (restoreFocus) trigger.focus();
    }

    function selectValue(val) {
      if (selectEl.value !== val) {
        selectEl.value = val;
        selectEl.dispatchEvent(new Event('change', { bubbles: true }));
      }
      sync();
      closeMenu({ restoreFocus: true });
    }

    trigger.addEventListener('click', (e) => {
      e.stopPropagation();
      if (open) closeMenu();
      else openMenu();
    });

    trigger.addEventListener('keydown', (e) => {
      if (e.key === 'ArrowDown') {
        e.preventDefault();
        if (!open) openMenu();
        else setHighlight(highlightedIndex + 1);
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        if (!open) openMenu();
        else setHighlight(highlightedIndex - 1);
      } else if (e.key === 'Enter' || e.key === ' ') {
        if (open) {
          e.preventDefault();
          const chosen = optionButtons[highlightedIndex];
          if (chosen) selectValue(chosen.dataset.value);
        }
      } else if (e.key === 'Tab' && open) {
        closeMenu();
      }
    });

    menu.addEventListener('click', (e) => {
      e.stopPropagation();
      const optBtn = e.target.closest('.garden-select-option');
      if (optBtn) selectValue(optBtn.dataset.value);
    });

    if (labelEl) {
      labelEl.addEventListener('click', (e) => {
        e.preventDefault();
        trigger.focus();
        if (!open) openMenu();
      });
    }

    selectEl.addEventListener('change', sync);
    sync();

    customSelects.set(selectEl, {
      sync,
      open: openMenu,
      close: closeMenu,
      isOpen: () => open,
    });
  }

  function initCustomSelects() {
    [
      dom.typeFilter,
      dom.categoryFilter,
      dom.sortSelect,
      dom.entryCategory,
      dom.entryMutation,
    ].forEach(enhanceCustomSelect);

    document.addEventListener('click', (e) => {
      if (!e.target.closest('.garden-select')) {
        closeAllCustomSelects();
      }
    });
  }

  /* ========================================================================
     PWA: Service Worker, Install Prompt, Splash Screen & Shortcuts
     ======================================================================== */
  function dismissSplashScreen() {
    const splash = document.getElementById('appSplash');
    if (!splash || splash.hidden) return;
    setTimeout(() => {
      splash.classList.add('is-leaving');
      setTimeout(() => {
        splash.hidden = true;
      }, 400);
    }, 600);
  }

  function initPWA() {
    dismissSplashScreen();

    // Register Service Worker for offline app-shell caching
    if ('serviceWorker' in navigator) {
      window.addEventListener('load', () => {
        navigator.serviceWorker.register('./sw.js').catch((err) => {
          console.warn('Service worker registration skipped:', err);
        });
      });
    }

    // Handle native PWA install prompt when supported
    let deferredInstallPrompt = null;
    const installBtn = document.getElementById('installAppBtn');

    window.addEventListener('beforeinstallprompt', (e) => {
      e.preventDefault();
      deferredInstallPrompt = e;
      if (installBtn) installBtn.hidden = false;
    });

    if (installBtn) {
      installBtn.addEventListener('click', async () => {
        if (!deferredInstallPrompt) return;
        deferredInstallPrompt.prompt();
        const { outcome } = await deferredInstallPrompt.userChoice;
        deferredInstallPrompt = null;
        installBtn.hidden = true;
        if (outcome === 'accepted') {
          showToast('Installing JavaScript Journal…');
        }
      });
    }

    window.addEventListener('appinstalled', () => {
      deferredInstallPrompt = null;
      if (installBtn) installBtn.hidden = true;
      showToast('JavaScript Journal installed');
    });

    // Support Home Screen long-press shortcut (?action=new) once owner auth resolves
    const params = new URLSearchParams(window.location.search);
    if (params.get('action') === 'new') {
      state.pendingNewAction = true;
      if (state.isOwner) {
        state.pendingNewAction = false;
        openEditor(null);
      }
      if (window.history && window.history.replaceState) {
        const cleanUrl = `${window.location.pathname}${window.location.hash || ''}`;
        window.history.replaceState({}, '', cleanUrl);
      }
    }
  }

  /* ========================================================================
     Owner Authentication (Firebase Google Sign-In)
     ======================================================================== */
  function updateAuthUI() {
    document.body.classList.toggle('is-owner', state.isOwner);

    if (state.isOwner) {
      if (dom.footerAuthBtn) dom.footerAuthBtn.classList.add('is-signed-in');
      if (dom.footerAuthText) dom.footerAuthText.textContent = 'Owner · Sign out';
      if (dom.menuAuthTitle) dom.menuAuthTitle.textContent = 'Sign Out';
      if (dom.menuAuthSub) dom.menuAuthSub.textContent = `Signed in as ${state.user.email}`;
    } else if (state.user) {
      if (dom.footerAuthBtn) dom.footerAuthBtn.classList.remove('is-signed-in');
      if (dom.footerAuthText) dom.footerAuthText.textContent = 'Read-only · Sign out';
      if (dom.menuAuthTitle) dom.menuAuthTitle.textContent = 'Sign Out';
      if (dom.menuAuthSub) dom.menuAuthSub.textContent = `${state.user.email} (read-only)`;
    } else {
      if (dom.footerAuthBtn) dom.footerAuthBtn.classList.remove('is-signed-in');
      if (dom.footerAuthText) dom.footerAuthText.textContent = 'Owner Sign In';
      if (dom.menuAuthTitle) dom.menuAuthTitle.textContent = 'Owner Sign In';
      if (dom.menuAuthSub) dom.menuAuthSub.textContent = 'Sign in with Google to edit';
    }

    // Refresh reader view so stage switcher / read-only badge stays in sync
    if (state.activeReaderId) {
      const active = state.entries.find((e) => e.id === state.activeReaderId);
      if (active) renderReader(active);
    }

    // Close editor if user signs out while editing
    if (!state.isOwner && !dom.editorOverlay.hidden) {
      closeEditor();
    }
  }

  async function handleAuthClick() {
    if (dom.dataMenu) dom.dataMenu.hidden = true;

    if (state.user) {
      try {
        await signOutUser();
        showToast('Signed out — read-only mode');
      } catch (err) {
        console.error('Sign out failed:', err);
        showToast('Could not sign out');
      }
      return;
    }

    try {
      const result = await signInWithGoogle();
      if (result && result.user) {
        if (result.user.email && result.user.email.toLowerCase() === OWNER_EMAIL.toLowerCase()) {
          showToast('Welcome back — owner editing enabled');
        } else {
          showToast(`Signed in as ${result.user.email} (read-only)`);
        }
      }
    } catch (err) {
      if (err && (err.code === 'auth/popup-closed-by-user' || err.code === 'auth/cancelled-popup-request')) {
        return;
      }
      console.error('Google Sign-In failed:', err);
      if (err && err.code === 'auth/unauthorized-domain') {
        showToast('Add this domain under Firebase Auth → Authorized domains');
      } else if (err && err.code === 'auth/operation-not-allowed') {
        showToast('Enable Google Sign-In in Firebase Console → Authentication');
      } else {
        showToast('Sign-in failed — check Firebase Auth settings');
      }
    }
  }

  function startAuthSync() {
    if (dom.footerAuthBtn) dom.footerAuthBtn.addEventListener('click', handleAuthClick);
    if (dom.menuAuthBtn) dom.menuAuthBtn.addEventListener('click', handleAuthClick);
    if (dom.emptySignInBtn) dom.emptySignInBtn.addEventListener('click', handleAuthClick);

    subscribeAuth((user, isOwner) => {
      state.user = user;
      state.isOwner = isOwner;
      updateAuthUI();

      if (isOwner && state.pendingNewAction) {
        state.pendingNewAction = false;
        openEditor(null);
      }
    });
  }

  /* ========================================================================
     Initialize
     ======================================================================== */
  function init() {
    initTheme();
    state.entries = loadLocalCache();
    initCustomSelects();
    bindEvents();
    updateAuthUI();
    render();
    initPWA();
    startAuthSync();
    startCloudSync();

    window.addEventListener('online', () => setSyncState('syncing', 'Reconnecting to Firebase…'));
    window.addEventListener('offline', () => setSyncState('offline', 'Offline · cached locally'));
  }

  init();
