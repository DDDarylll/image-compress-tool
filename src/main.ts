import './style.css';

type OutputFormat = 'image/jpeg' | 'image/webp' | 'image/png';

interface CompressionPreset {
  id: string;
  label: string;
  description: string;
  maxEdge: number | null;
  format: OutputFormat;
  quality: number;
}

interface ResultItem {
  preset: CompressionPreset;
  blob: Blob;
  width: number;
  height: number;
  objectUrl: string;
}

const PRESETS: CompressionPreset[] = [
  {
    id: 'jpeg-q92',
    label: 'JPEG · 高质量',
    description: '尺寸不变，品质 92%',
    maxEdge: null,
    format: 'image/jpeg',
    quality: 0.92,
  },
  {
    id: 'jpeg-q78',
    label: 'JPEG · 均衡',
    description: '尺寸不变，品质 78%',
    maxEdge: null,
    format: 'image/jpeg',
    quality: 0.78,
  },
  {
    id: 'jpeg-q62',
    label: 'JPEG · 体积优先',
    description: '尺寸不变，品质 62%',
    maxEdge: null,
    format: 'image/jpeg',
    quality: 0.62,
  },
  {
    id: 'resize-1920-jpeg',
    label: '长边 1920 · JPEG',
    description: '适合大屏展示',
    maxEdge: 1920,
    format: 'image/jpeg',
    quality: 0.82,
  },
  {
    id: 'resize-1280-jpeg',
    label: '长边 1280 · JPEG',
    description: '网页配图常用',
    maxEdge: 1280,
    format: 'image/jpeg',
    quality: 0.8,
  },
  {
    id: 'resize-800-jpeg',
    label: '长边 800 · JPEG',
    description: '缩略图 / 移动端',
    maxEdge: 800,
    format: 'image/jpeg',
    quality: 0.78,
  },
  {
    id: 'webp-q80',
    label: 'WebP · 高质量',
    description: '现代浏览器，品质 80%',
    maxEdge: null,
    format: 'image/webp',
    quality: 0.8,
  },
  {
    id: 'resize-1280-webp',
    label: '长边 1280 · WebP',
    description: '体积通常更小',
    maxEdge: 1280,
    format: 'image/webp',
    quality: 0.78,
  },
];

const PRESET_ORDER = new Map(PRESETS.map((p, i) => [p.id, i] as const));

type ResultSortMode = 'default' | 'savings';

function orderResultsForDisplay(
  results: ResultItem[],
  mode: ResultSortMode,
  originalSize: number | null
): ResultItem[] {
  if (mode === 'default') {
    return [...results].sort(
      (a, b) =>
        (PRESET_ORDER.get(a.preset.id) ?? 999) -
        (PRESET_ORDER.get(b.preset.id) ?? 999)
    );
  }
  if (originalSize == null || originalSize <= 0) {
    return orderResultsForDisplay(results, 'default', originalSize);
  }
  return [...results].sort((a, b) => {
    const sa = (originalSize - a.blob.size) / originalSize;
    const sb = (originalSize - b.blob.size) / originalSize;
    if (sb !== sa) return sb - sa;
    return (
      (PRESET_ORDER.get(a.preset.id) ?? 0) - (PRESET_ORDER.get(b.preset.id) ?? 0)
    );
  });
}

function supportsWebP(): boolean {
  const c = document.createElement('canvas');
  c.width = 1;
  c.height = 1;
  return c.toDataURL('image/webp').startsWith('data:image/webp');
}

function formatBytes(n: number): string {
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`;
  return `${(n / (1024 * 1024)).toFixed(2)} MB`;
}

function getScaledSize(
  w: number,
  h: number,
  maxEdge: number
): { width: number; height: number } {
  const long = Math.max(w, h);
  if (long <= maxEdge) return { width: w, height: h };
  const scale = maxEdge / long;
  return {
    width: Math.round(w * scale),
    height: Math.round(h * scale),
  };
}

function canvasToBlob(
  canvas: HTMLCanvasElement,
  type: OutputFormat,
  quality: number
): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (b) => {
        if (b) resolve(b);
        else reject(new Error('无法导出图片'));
      },
      type,
      quality
    );
  });
}

async function renderToCanvas(
  img: HTMLImageElement,
  preset: CompressionPreset
): Promise<{ canvas: HTMLCanvasElement; width: number; height: number }> {
  const naturalW = img.naturalWidth;
  const naturalH = img.naturalHeight;
  let targetW = naturalW;
  let targetH = naturalH;

  if (preset.maxEdge != null) {
    const s = getScaledSize(naturalW, naturalH, preset.maxEdge);
    targetW = s.width;
    targetH = s.height;
  }

  const canvas = document.createElement('canvas');
  canvas.width = targetW;
  canvas.height = targetH;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('无法创建画布上下文');

  if (preset.format === 'image/jpeg') {
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, targetW, targetH);
  }

  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(img, 0, 0, targetW, targetH);

  return { canvas, width: targetW, height: targetH };
}

function extensionForFormat(format: OutputFormat): string {
  if (format === 'image/jpeg') return 'jpg';
  if (format === 'image/webp') return 'webp';
  return 'png';
}

function baseNameFromFile(name: string): string {
  const i = name.lastIndexOf('.');
  return i > 0 ? name.slice(0, i) : name;
}

function getModalPanel(): HTMLElement | null {
  return document.getElementById('modal-panel');
}

function isModalPanelFullscreen(): boolean {
  const panel = getModalPanel();
  if (!panel) return false;
  const doc = document as Document & {
    webkitFullscreenElement?: Element | null;
    msFullscreenElement?: Element | null;
  };
  return (
    document.fullscreenElement === panel ||
    doc.webkitFullscreenElement === panel ||
    doc.msFullscreenElement === panel
  );
}

function requestModalFullscreen(): void {
  const panel = getModalPanel();
  if (!panel) return;
  const el = panel as HTMLElement & {
    webkitRequestFullscreen?: () => Promise<void>;
    msRequestFullscreen?: () => Promise<void>;
  };
  const p =
    panel.requestFullscreen?.() ??
    el.webkitRequestFullscreen?.() ??
    el.msRequestFullscreen?.();
  if (p) void p.catch(() => {});
}

function exitModalFullscreen(): Promise<void> {
  if (!isModalPanelFullscreen()) return Promise.resolve();
  const doc = document as Document & {
    webkitExitFullscreen?: () => Promise<void>;
    msExitFullscreen?: () => Promise<void>;
  };
  const p =
    document.exitFullscreen?.() ??
    doc.webkitExitFullscreen?.() ??
    doc.msExitFullscreen?.();
  return p ?? Promise.resolve();
}

function syncModalFullscreenButton(): void {
  const btn = document.getElementById('modal-fullscreen');
  if (!btn) return;
  const on = isModalPanelFullscreen();
  btn.textContent = on ? '退出全屏' : '全屏';
  btn.setAttribute('aria-label', on ? '退出全屏' : '全屏查看');
  btn.classList.toggle('is-on', on);
}

const app = document.querySelector<HTMLDivElement>('#app')!;

/** 弹窗挂在 body 下，避免 #app/.shell 等祖先影响 fixed 定位，始终相对视口居中 */
function ensureModalRoot(): HTMLElement {
  let root = document.getElementById('modal-root');
  if (!root) {
    root = document.createElement('div');
    root.id = 'modal-root';
    document.body.appendChild(root);
  }
  return root;
}

/** 仅依赖 preview / 原图 URL / 对比开关，用于整页 render 或弹窗内局部更新（保留全屏节点） */
function buildModalBodyHtml(state: {
  preview: ResultItem | null;
  originalPreviewUrl: string | null;
  previewCompare: boolean;
}): string {
  const hasOrig = Boolean(state.originalPreviewUrl);
  const showCompare =
    state.preview != null && hasOrig && state.previewCompare;

  if (state.preview == null) return '';

  if (showCompare && state.originalPreviewUrl) {
    return `
        <div class="modal-body modal-body-compare">
          <div class="modal-compare" style="--cmp-split: 50%">
            <div class="modal-compare-stage">
              <img class="modal-compare-base" src="${state.originalPreviewUrl}" alt="" />
              <img class="modal-compare-over" src="${state.preview.objectUrl}" alt="" />
              <div class="modal-compare-divider" aria-hidden="true"></div>
            </div>
            <input type="range" class="modal-compare-range" id="modal-compare-split" min="0" max="100" step="1" value="50" aria-label="拖动调整分界，左侧为压缩图，右侧为原图" />
            <p class="modal-compare-legend"><span>压缩（左）</span><span>原图（右）</span></p>
          </div>
        </div>`;
  }

  return `
        <div class="modal-body">
          <img src="${state.preview.objectUrl}" alt="预览" />
        </div>`;
}

/** 切换对比时不整包替换 modal-root，避免销毁全屏元素 */
function patchModalBodyAfterCompareToggle(): void {
  const panel = getModalPanel();
  if (!panel) return;
  const html = buildModalBodyHtml(currentState);
  const oldBody = panel.querySelector('.modal-body');
  if (oldBody) {
    oldBody.outerHTML = html;
  }
  const btn = document.getElementById('modal-compare-toggle');
  if (btn) {
    const hasOrig = Boolean(currentState.originalPreviewUrl);
    const showCompare =
      currentState.preview != null &&
      hasOrig &&
      currentState.previewCompare;
    btn.classList.toggle('is-on', showCompare);
    btn.setAttribute('aria-pressed', String(showCompare));
    btn.textContent = showCompare ? '关闭对比' : '对比原图';
  }
  syncModalFullscreenButton();
}

function render(
  state: {
    error: string | null;
    loading: boolean;
    originalName: string | null;
    originalSize: number | null;
    originalW: number | null;
    originalH: number | null;
    mime: string | null;
    results: ResultItem[];
    preview: ResultItem | null;
    resultSort: ResultSortMode;
    /** 原图 blob URL，仅用于弹窗对比，更换/清空时 revoke */
    originalPreviewUrl: string | null;
    /** 弹窗内是否开启原图 vs 当前预览对比 */
    previewCompare: boolean;
  }
): void {
  const originalBar =
    state.originalName && state.originalSize != null
      ? `
    <div class="source-bar">
      <div class="source-meta">
        <dl><dt>原图</dt><dd>${escapeHtml(state.originalName)}</dd></dl>
        <dl><dt>分辨率</dt><dd>${state.originalW} × ${state.originalH} px</dd></dl>
        <dl><dt>体积</dt><dd>${formatBytes(state.originalSize)}</dd></dl>
        <dl><dt>MIME</dt><dd>${escapeHtml(state.mime ?? '—')}</dd></dl>
      </div>
      <button type="button" class="btn-ghost" id="btn-clear">更换图片</button>
    </div>
    `
      : '';

  const orderedResults =
    state.results.length > 0
      ? orderResultsForDisplay(
          state.results,
          state.resultSort,
          state.originalSize
        )
      : [];

  const resultsSection =
    state.results.length > 0
      ? `
    <div class="result-toolbar">
      <span class="result-toolbar-label">排序</span>
      <div class="sort-chips" role="group" aria-label="压缩结果排序">
        <button type="button" class="sort-chip ${state.resultSort === 'default' ? 'is-active' : ''}" id="sort-default" data-sort="default" aria-pressed="${state.resultSort === 'default'}">默认顺序</button>
        <button type="button" class="sort-chip ${state.resultSort === 'savings' ? 'is-active' : ''}" id="sort-savings" data-sort="savings" aria-pressed="${state.resultSort === 'savings'}">按节省（从高到低）</button>
      </div>
    </div>
    <h2 class="section-title section-title-tight">压缩结果 · 点击卡片预览 · 下载所选版本</h2>
    <div class="grid" id="result-grid">
      ${orderedResults
        .map((r) => {
          const pctRaw =
            state.originalSize && state.originalSize > 0
              ? Math.round((1 - r.blob.size / state.originalSize) * 100)
              : 0;
          const ratioLabel =
            pctRaw >= 0
              ? `节省约 ${pctRaw}%`
              : `体积约 +${Math.abs(pctRaw)}%（与原格式有关）`;
          const ratioClass =
            pctRaw >= 40 ? 'ratio-good' : pctRaw >= 15 ? 'ratio-warn' : '';
          const ext = extensionForFormat(r.preset.format);
          return `
        <article class="card" data-id="${escapeHtml(r.preset.id)}">
          <div class="card-thumb-wrap" data-action="preview" data-id="${escapeHtml(r.preset.id)}" role="button" tabindex="0" aria-label="预览 ${escapeHtml(r.preset.label)}">
            <span class="card-badge">${ext.toUpperCase()}</span>
            <img src="${r.objectUrl}" alt="" loading="lazy" />
          </div>
          <div class="card-body">
            <h3 class="card-title">${escapeHtml(r.preset.label)}</h3>
            <p style="margin:0;font-size:0.8rem;color:var(--text-muted)">${escapeHtml(r.preset.description)}</p>
            <div class="stats">
              <div class="stats-row"><span>输出分辨率</span><span>${r.width} × ${r.height}</span></div>
              <div class="stats-row"><span>文件大小</span><span>${formatBytes(r.blob.size)}</span></div>
              <div class="stats-row"><span>相对原图</span><span class="${ratioClass}">${ratioLabel}</span></div>
            </div>
            <div class="card-actions">
              <button type="button" class="btn btn-secondary" data-action="preview" data-id="${escapeHtml(r.preset.id)}">查看</button>
              <button type="button" class="btn btn-primary" data-action="download" data-id="${escapeHtml(r.preset.id)}">下载</button>
            </div>
          </div>
        </article>`;
        })
        .join('')}
    </div>
    `
      : '';

  const loadingBlock = state.loading
    ? `<div class="loading"><div class="spinner" aria-hidden="true"></div><span>正在生成各版本预览…</span></div>`
    : '';

  const errorBlock = state.error
    ? `<div class="error-box" role="alert">${escapeHtml(state.error)}</div>`
    : '';

  const hasOrig = Boolean(state.originalPreviewUrl);
  const showCompare =
    state.preview != null &&
    hasOrig &&
    state.previewCompare;

  const modalBodyMarkup =
    state.preview != null ? buildModalBodyHtml(state) : '';

  const modal =
    state.preview != null
      ? `
    <div class="modal-backdrop" id="modal-backdrop" role="dialog" aria-modal="true" aria-labelledby="modal-title">
      <div class="modal" id="modal-panel">
        <div class="modal-head">
          <div class="modal-head-main">
            <h2 id="modal-title">${escapeHtml(state.preview.preset.label)}</h2>
            <p class="modal-meta">${state.preview.width} × ${state.preview.height} px · ${formatBytes(state.preview.blob.size)} · ${extensionForFormat(state.preview.preset.format).toUpperCase()}</p>
          </div>
          <div class="modal-head-actions">
            <button type="button" class="btn-modal-fs" id="modal-fullscreen" aria-label="全屏查看">全屏</button>
            ${
              hasOrig
                ? `<button type="button" class="btn-modal-compare ${showCompare ? 'is-on' : ''}" id="modal-compare-toggle" aria-pressed="${showCompare}" aria-label="与原图对比">${showCompare ? '关闭对比' : '对比原图'}</button>`
                : ''
            }
            <button type="button" class="modal-close" id="modal-close" aria-label="关闭">×</button>
          </div>
        </div>
        ${modalBodyMarkup}
        <div class="modal-foot">
          <button type="button" class="btn btn-secondary" id="modal-close-foot">关闭</button>
          <button type="button" class="btn btn-primary" id="modal-download">下载此版本</button>
        </div>
      </div>
    </div>
    `
      : '';

  app.innerHTML = `
    <div class="shell">
      <header class="header">
        <h1>图片压缩实验室</h1>
        <p>上传一张图片，自动生成多种 JPEG / WebP 规格，对比分辨率与体积后下载最合适的版本。</p>
      </header>

      <div
        class="dropzone"
        id="dropzone"
        role="button"
        tabindex="0"
        aria-label="选择要压缩的图片，或拖放图片到此处"
      >
        <div class="dropzone-inner">
          <div class="drop-icon" aria-hidden="true">
            <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
              <path d="M12 16V4M12 4l-4 4M12 4l4 4"/>
              <path d="M4 14v4a2 2 0 002 2h12a2 2 0 002-2v-4"/>
            </svg>
          </div>
          <strong>点击或拖放图片到此处</strong>
          <span class="hint">支持 PNG、JPEG、WebP、GIF、BMP 等常见格式</span>
        </div>
      </div>

      ${errorBlock}
      ${loadingBlock}
      ${originalBar}
      ${resultsSection}
    </div>
  `;

  ensureModalRoot().innerHTML = modal;

  const lockScroll = state.preview != null;
  document.documentElement.classList.toggle('modal-scroll-lock', lockScroll);
  document.body.classList.toggle('modal-scroll-lock', lockScroll);

  if (state.preview != null) {
    syncModalFullscreenButton();
  }
}

function escapeHtml(s: string): string {
  return s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

let currentState: Parameters<typeof render>[0] = {
  error: null,
  loading: false,
  originalName: null,
  originalSize: null,
  originalW: null,
  originalH: null,
  mime: null,
  results: [],
  preview: null,
  resultSort: 'default',
  originalPreviewUrl: null,
  previewCompare: false,
};

function revokeAllUrls(items: ResultItem[]): void {
  for (const r of items) URL.revokeObjectURL(r.objectUrl);
}

function findResult(id: string): ResultItem | undefined {
  return currentState.results.find((r) => r.preset.id === id);
}

function closeModal(): void {
  if (!currentState.preview) return;
  if (isModalPanelFullscreen()) {
    void exitModalFullscreen().finally(() => {
      currentState = { ...currentState, preview: null, previewCompare: false };
      render(currentState);
    });
    return;
  }
  currentState = { ...currentState, preview: null, previewCompare: false };
  render(currentState);
}

function setupUiOnce(): void {
  document.addEventListener('click', (e) => {
    const t = e.target as HTMLElement;

    if (t.id === 'btn-clear') {
      revokeAllUrls(currentState.results);
      if (currentState.originalPreviewUrl) {
        URL.revokeObjectURL(currentState.originalPreviewUrl);
      }
      currentState = {
        error: null,
        loading: false,
        originalName: null,
        originalSize: null,
        originalW: null,
        originalH: null,
        mime: null,
        results: [],
        preview: null,
        resultSort: 'default',
        originalPreviewUrl: null,
        previewCompare: false,
      };
      render(currentState);
      return;
    }

    const sortChip = t.closest<HTMLElement>('[data-sort]');
    if (sortChip?.dataset.sort === 'default' || sortChip?.dataset.sort === 'savings') {
      currentState = {
        ...currentState,
        resultSort: sortChip.dataset.sort,
      };
      render(currentState);
      return;
    }

    const backdrop = t.id === 'modal-backdrop' ? t : null;
    if (backdrop) {
      closeModal();
      return;
    }
    if (t.id === 'modal-close' || t.id === 'modal-close-foot') {
      closeModal();
      return;
    }
    if (t.id === 'modal-download') {
      const p = currentState.preview;
      if (p) downloadResult(p, currentState.originalName ?? 'image');
      return;
    }

    if (t.id === 'modal-compare-toggle') {
      currentState = {
        ...currentState,
        previewCompare: !currentState.previewCompare,
      };
      patchModalBodyAfterCompareToggle();
      return;
    }

    if (t.id === 'modal-fullscreen') {
      if (isModalPanelFullscreen()) {
        void exitModalFullscreen();
      } else {
        requestModalFullscreen();
      }
      return;
    }

    if (t.closest('#dropzone')) {
      e.preventDefault();
      openFilePicker();
      return;
    }

    const actionEl = t.closest<HTMLElement>('[data-action]');
    if (!actionEl) return;
    const id = actionEl.dataset.id;
    if (!id) return;
    const r = findResult(id);
    if (!r) return;
    if (actionEl.dataset.action === 'preview') {
      currentState = { ...currentState, preview: r, previewCompare: false };
      render(currentState);
    }
    if (actionEl.dataset.action === 'download') {
      downloadResult(r, currentState.originalName ?? 'image');
    }
  });

  app.addEventListener('keydown', (e) => {
    const t = e.target as HTMLElement;
    if (t.closest('#dropzone') && (e.key === 'Enter' || e.key === ' ')) {
      e.preventDefault();
      openFilePicker();
      return;
    }
    if (t.dataset.action !== 'preview' || t.getAttribute('role') !== 'button') return;
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      t.click();
    }
  });

  app.addEventListener('dragover', (e) => {
    const dz = (e.target as HTMLElement).closest('#dropzone');
    if (!dz) return;
    e.preventDefault();
    dz.classList.add('dragover');
  });
  app.addEventListener('dragleave', (e) => {
    const dz = (e.target as HTMLElement).closest('#dropzone');
    if (!dz) return;
    dz.classList.remove('dragover');
  });
  app.addEventListener('drop', (e) => {
    const dz = (e.target as HTMLElement).closest('#dropzone');
    if (!dz) return;
    e.preventDefault();
    dz.classList.remove('dragover');
    const f = e.dataTransfer?.files?.[0];
    if (f?.type.startsWith('image/')) void processFile(f);
  });

  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && currentState.preview) closeModal();
  });

  let compareSplitRaf = 0;
  document.addEventListener('input', (e) => {
    const el = e.target as HTMLInputElement;
    if (el.id !== 'modal-compare-split') return;
    const wrap = el.closest('.modal-compare') as HTMLElement | null;
    if (!wrap) return;
    if (compareSplitRaf) cancelAnimationFrame(compareSplitRaf);
    compareSplitRaf = requestAnimationFrame(() => {
      compareSplitRaf = 0;
      wrap.style.setProperty('--cmp-split', `${el.value}%`);
    });
  });

  document.addEventListener('fullscreenchange', syncModalFullscreenButton);
  document.addEventListener(
    'webkitfullscreenchange',
    syncModalFullscreenButton as EventListener
  );
}

function downloadResult(item: ResultItem, originalFileName: string): void {
  const base = baseNameFromFile(originalFileName);
  const ext = extensionForFormat(item.preset.format);
  const name = `${base}-${item.preset.id}.${ext}`;
  const a = document.createElement('a');
  a.href = item.objectUrl;
  a.download = name;
  a.rel = 'noopener';
  a.click();
}

async function processFile(file: File): Promise<void> {
  revokeAllUrls(currentState.results);
  if (currentState.originalPreviewUrl) {
    URL.revokeObjectURL(currentState.originalPreviewUrl);
  }

  let fileObjectUrl: string | null = URL.createObjectURL(file);

  currentState = {
    ...currentState,
    error: null,
    loading: true,
    originalName: file.name,
    originalSize: file.size,
    originalW: null,
    originalH: null,
    mime: file.type || 'application/octet-stream',
    results: [],
    preview: null,
    originalPreviewUrl: null,
    previewCompare: false,
  };
  render(currentState);

  try {
    const img = new Image();
    img.decoding = 'async';
    await new Promise<void>((resolve, reject) => {
      img.onload = () => resolve();
      img.onerror = () => reject(new Error('无法解析图片文件'));
      img.src = fileObjectUrl!;
    });

    const webpOk = supportsWebP();
    const presets = PRESETS.filter((p) => p.format !== 'image/webp' || webpOk);

    const results: ResultItem[] = [];
    for (const preset of presets) {
      try {
        const { canvas, width, height } = await renderToCanvas(img, preset);
        const blob = await canvasToBlob(canvas, preset.format, preset.quality);
        const objectUrl = URL.createObjectURL(blob);
        results.push({ preset, blob, width, height, objectUrl });
      } catch {
        // skip failed preset
      }
    }

    currentState = {
      ...currentState,
      loading: false,
      originalW: img.naturalWidth,
      originalH: img.naturalHeight,
      mime: file.type || currentState.mime,
      results,
      preview: null,
      originalPreviewUrl: fileObjectUrl,
      previewCompare: false,
    };
    fileObjectUrl = null;
  } catch (err) {
    currentState = {
      ...currentState,
      loading: false,
      error: err instanceof Error ? err.message : '处理失败',
      originalName: null,
      originalSize: null,
      originalW: null,
      originalH: null,
      results: [],
      originalPreviewUrl: null,
      previewCompare: false,
    };
  } finally {
    if (fileObjectUrl) URL.revokeObjectURL(fileObjectUrl);
    render(currentState);
  }
}

/** 不在 #app 内挂载原生 file，首次选图时再挂到 body 且 display:none，杜绝界面残影 */
let hiddenFileInput: HTMLInputElement | null = null;

function getHiddenFileInput(): HTMLInputElement {
  if (!hiddenFileInput) {
    const el = document.createElement('input');
    el.type = 'file';
    el.accept = 'image/*';
    el.id = 'image-compress-file-input';
    el.tabIndex = -1;
    el.setAttribute('aria-hidden', 'true');
    el.style.cssText = 'display:none!important';
    el.addEventListener('change', () => {
      const f = el.files?.[0];
      if (f) void processFile(f);
      el.value = '';
    });
    document.body.appendChild(el);
    hiddenFileInput = el;
  }
  return hiddenFileInput;
}

function openFilePicker(): void {
  getHiddenFileInput().click();
}

setupUiOnce();
render(currentState);
