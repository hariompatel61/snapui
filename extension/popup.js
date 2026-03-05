// ─── Config ──────────────────────────────────────────────────────────────────
const IMGUR_CLIENT_ID = 'YOUR_IMGUR_CLIENT_ID'; // Register at https://api.imgur.com/oauth2/addclient
const BACKEND_URL = 'https://your-backend.vercel.app'; // Update after deploy

// ─── State ───────────────────────────────────────────────────────────────────
let currentScreenshotDataUrl = null;
let currentAnnotatedDataUrl = null;
let fabricCanvas = null;
let currentTool = 'arrow';
let isDrawing = false;
let recorder = null;
let recordInterval = null;
let recordSeconds = 0;
let recordedChunks = [];
let isInspecting = false;

// ─── Tabs ─────────────────────────────────────────────────────────────────────
document.querySelectorAll('.tab').forEach(tab => {
  tab.addEventListener('click', () => {
    document.querySelectorAll('.tab').forEach(t => t.classList.remove('active'));
    document.querySelectorAll('.panel').forEach(p => p.classList.remove('active'));
    tab.classList.add('active');
    document.getElementById('panel-' + tab.dataset.tab).classList.add('active');
  });
});

// ─── Toast ────────────────────────────────────────────────────────────────────
function showToast(msg, icon = '✅', duration = 2500) {
  const toast = document.getElementById('toast');
  document.getElementById('toastIcon').textContent = icon;
  document.getElementById('toastMsg').textContent = msg;
  toast.classList.add('show');
  setTimeout(() => toast.classList.remove('show'), duration);
}

// ─── Copy to Clipboard ────────────────────────────────────────────────────────
async function copyText(text, label = 'Copied!') {
  try {
    await navigator.clipboard.writeText(text);
    showToast(label);
  } catch {
    showToast('Copy failed', '❌');
  }
}

// ─── Screenshot ───────────────────────────────────────────────────────────────
document.getElementById('captureBtn').addEventListener('click', async () => {
  const btn = document.getElementById('captureBtn');
  btn.disabled = true;
  btn.innerHTML = '<span class="spinner"></span> Capturing…';

  try {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    const dataUrl = await chrome.tabs.captureVisibleTab(null, { format: 'jpeg', quality: 75 });

    currentScreenshotDataUrl = dataUrl;
    renderPreview(dataUrl);
    document.getElementById('screenshotActions').style.display = 'flex';
    showToast('Screenshot captured!');
  } catch (e) {
    showToast('Capture failed: ' + e.message, '❌');
  } finally {
    btn.disabled = false;
    btn.innerHTML = '📸 Capture Screenshot';
  }
});

function renderPreview(dataUrl) {
  const preview = document.getElementById('screenshotPreview');
  preview.innerHTML = '';
  const img = document.createElement('img');
  img.src = dataUrl;
  img.style.cursor = 'zoom-in';
  preview.appendChild(img);
}

// ── Download Screenshot ───────────────────────────────────────────────────────
document.getElementById('downloadBtn').addEventListener('click', () => {
  if (!currentScreenshotDataUrl) return;
  const a = document.createElement('a');
  a.href = currentScreenshotDataUrl;
  a.download = `snapui-${Date.now()}.jpg`;
  a.click();
  showToast('Downloaded!');
});

// ── Copy Image to Clipboard ───────────────────────────────────────────────────
document.getElementById('copyImgBtn').addEventListener('click', async () => {
  if (!currentScreenshotDataUrl) return;
  try {
    const blob = await (await fetch(currentScreenshotDataUrl)).blob();
    await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })]);
    showToast('Image copied to clipboard!');
  } catch {
    showToast('Copy failed – try downloading', '❌');
  }
});

// ── Switch to Annotate Tab with screenshot loaded ─────────────────────────────
document.getElementById('annotateFromScreenBtn').addEventListener('click', () => {
  currentAnnotatedDataUrl = currentScreenshotDataUrl;
  document.querySelector('[data-tab="annotate"]').click();
  setTimeout(() => initFabricWithImage(currentScreenshotDataUrl), 100);
});

// ── Upload to Imgur ───────────────────────────────────────────────────────────
document.getElementById('uploadBtn').addEventListener('click', () => uploadToImgur(currentScreenshotDataUrl, 'uploadResult', 'uploadUrl'));

async function uploadToImgur(dataUrl, resultId, urlId) {
  if (!dataUrl) { showToast('Nothing to upload', '⚠️'); return; }
  const btn = event.currentTarget;
  btn.disabled = true;
  btn.innerHTML = '<span class="spinner"></span>';
  try {
    const base64 = dataUrl.split(',')[1];
    const resp = await fetch('https://api.imgur.com/3/image', {
      method: 'POST',
      headers: {
        Authorization: `Client-ID ${IMGUR_CLIENT_ID}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({ image: base64, type: 'base64', title: 'SnapUI Screenshot' })
    });
    const data = await resp.json();
    if (data.success) {
      const url = data.data.link;
      document.getElementById(urlId).textContent = url;
      document.getElementById(resultId).classList.add('visible');
      chrome.storage.local.get(['uploads'], r => {
        const arr = r.uploads || [];
        arr.unshift({ url, ts: Date.now() });
        if (arr.length > 100) arr.pop();
        chrome.storage.local.set({ uploads: arr });
      });
      showToast('Uploaded! URL copied ✨', '☁️');
      copyText(url);
    } else {
      showToast('Upload failed: ' + (data.data?.error || 'Unknown'), '❌');
    }
  } catch (e) {
    showToast('Upload error: ' + e.message, '❌');
  } finally {
    btn.disabled = false;
    btn.innerHTML = '☁️ Upload';
  }
}

document.getElementById('copyUrlBtn').addEventListener('click', () => {
  copyText(document.getElementById('uploadUrl').textContent, 'URL Copied!');
});
document.getElementById('openUrlBtn').addEventListener('click', () => {
  chrome.tabs.create({ url: document.getElementById('uploadUrl').textContent });
});

// ─── Screen Recording ─────────────────────────────────────────────────────────
document.getElementById('startRecordBtn').addEventListener('click', startRecording);
document.getElementById('stopRecordBtn').addEventListener('click', stopRecording);
document.getElementById('pauseRecordBtn').addEventListener('click', pauseRecording);
document.getElementById('downloadRecordBtn').addEventListener('click', downloadRecording);

async function startRecording() {
  try {
    const source = document.getElementById('recordSource').value;
    const constraints = {
      video: {
        displaySurface: source === 'tab' ? 'browser' : source === 'window' ? 'window' : 'monitor'
      },
      audio: true
    };
    const stream = await navigator.mediaDevices.getDisplayMedia(constraints);

    recordedChunks = [];
    recorder = new MediaRecorder(stream, { mimeType: 'video/webm;codecs=vp9' });
    recorder.ondataavailable = e => { if (e.data.size > 0) recordedChunks.push(e.data); };
    recorder.onstop = onRecordingStop;
    recorder.start(1000);

    stream.getVideoTracks()[0].onended = stopRecording;

    document.getElementById('recordDot').classList.add('recording');
    document.getElementById('recordLabel').textContent = 'Recording…';
    document.getElementById('startRecordBtn').style.display = 'none';
    document.getElementById('recordActions').style.display = 'flex';

    recordSeconds = 0;
    recordInterval = setInterval(() => {
      recordSeconds++;
      const m = String(Math.floor(recordSeconds / 60)).padStart(2, '0');
      const s = String(recordSeconds % 60).padStart(2, '0');
      document.getElementById('recordTimer').textContent = `${m}:${s}`;
    }, 1000);

  } catch (e) {
    if (e.name !== 'NotAllowedError') {
      showToast('Recording failed: ' + e.message, '❌');
    }
  }
}

function stopRecording() {
  if (recorder && recorder.state !== 'inactive') recorder.stop();
  clearInterval(recordInterval);
  document.getElementById('recordDot').classList.remove('recording');
  document.getElementById('recordLabel').textContent = 'Processing…';
  document.getElementById('recordActions').style.display = 'none';
}

function pauseRecording() {
  if (!recorder) return;
  if (recorder.state === 'recording') {
    recorder.pause();
    document.getElementById('pauseRecordBtn').textContent = '▶ Resume';
    document.getElementById('recordDot').classList.remove('recording');
  } else if (recorder.state === 'paused') {
    recorder.resume();
    document.getElementById('pauseRecordBtn').textContent = '⏸ Pause';
    document.getElementById('recordDot').classList.add('recording');
  }
}

function onRecordingStop() {
  document.getElementById('recordLabel').textContent = 'Ready for download';
  document.getElementById('startRecordBtn').style.display = '';
  document.getElementById('recordingDownload').style.display = '';
  showToast('Recording complete!', '🎥');
}

function downloadRecording() {
  const blob = new Blob(recordedChunks, { type: 'video/webm' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `snapui-rec-${Date.now()}.webm`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 5000);
  showToast('Video downloaded!');
}

// ─── Annotation (Fabric.js) ───────────────────────────────────────────────────
const CANVAS_W = 388;
const CANVAS_H = 196;

function initFabricCanvas() {
  if (fabricCanvas) fabricCanvas.dispose();
  const raw = document.getElementById('annotationCanvas');
  raw.width = CANVAS_W;
  raw.height = CANVAS_H;
  fabricCanvas = new fabric.Canvas('annotationCanvas', {
    width: CANVAS_W,
    height: CANVAS_H,
    backgroundColor: '#1e2330',
    selection: currentTool === 'select'
  });
  bindFabricEvents();
}

function initFabricWithImage(dataUrl) {
  initFabricCanvas();
  fabric.Image.fromURL(dataUrl, img => {
    img.scaleToWidth(CANVAS_W);
    fabricCanvas.setBackgroundImage(img, fabricCanvas.renderAll.bind(fabricCanvas));
  });
}

function bindFabricEvents() {
  let startX, startY, activeObj;

  fabricCanvas.on('mouse:down', opt => {
    if (currentTool === 'select') return;
    isDrawing = true;
    const p = fabricCanvas.getPointer(opt.e);
    startX = p.x; startY = p.y;

    if (currentTool === 'arrow') {
      activeObj = new fabric.Line([startX, startY, startX, startY], {
        stroke: '#ff6b6b', strokeWidth: 3, selectable: false
      });
    } else if (currentTool === 'rect') {
      activeObj = new fabric.Rect({
        left: startX, top: startY, width: 0, height: 0,
        fill: 'transparent', stroke: '#6c63ff', strokeWidth: 2, selectable: false
      });
    } else if (currentTool === 'highlight') {
      activeObj = new fabric.Rect({
        left: startX, top: startY, width: 0, height: 0,
        fill: 'rgba(255, 230, 0, 0.35)', stroke: 'transparent', selectable: false
      });
    } else if (currentTool === 'blur') {
      activeObj = new fabric.Rect({
        left: startX, top: startY, width: 0, height: 0,
        fill: 'rgba(0,0,0,0.6)', selectable: false
      });
    } else if (currentTool === 'text') {
      const text = new fabric.IText('Type here…', {
        left: startX, top: startY, fill: '#fff',
        fontSize: 14, fontFamily: 'Inter, sans-serif',
        backgroundColor: 'rgba(0,0,0,0.5)',
        selectable: true
      });
      fabricCanvas.add(text);
      fabricCanvas.setActiveObject(text);
      text.enterEditing();
      return;
    }
    if (activeObj) fabricCanvas.add(activeObj);
  });

  fabricCanvas.on('mouse:move', opt => {
    if (!isDrawing || !activeObj) return;
    const p = fabricCanvas.getPointer(opt.e);
    if (currentTool === 'arrow') {
      activeObj.set({ x2: p.x, y2: p.y });
    } else if (['rect', 'highlight', 'blur'].includes(currentTool)) {
      activeObj.set({
        width: Math.abs(p.x - startX),
        height: Math.abs(p.y - startY),
        left: Math.min(startX, p.x),
        top: Math.min(startY, p.y)
      });
    }
    fabricCanvas.renderAll();
  });

  fabricCanvas.on('mouse:up', () => {
    isDrawing = false;
    activeObj = null;
  });
}

document.querySelectorAll('.tool-btn').forEach(btn => {
  btn.addEventListener('click', () => {
    document.querySelectorAll('.tool-btn').forEach(b => b.classList.remove('active'));
    btn.classList.add('active');
    currentTool = btn.dataset.tool;
    if (fabricCanvas) {
      fabricCanvas.isDrawingMode = false;
      fabricCanvas.selection = currentTool === 'select';
    }
  });
});

document.getElementById('undoBtn').addEventListener('click', () => {
  if (!fabricCanvas) return;
  const objs = fabricCanvas.getObjects();
  if (objs.length) fabricCanvas.remove(objs[objs.length - 1]);
});

document.getElementById('clearAnnotationBtn').addEventListener('click', () => {
  if (!fabricCanvas) return;
  fabricCanvas.getObjects().forEach(o => fabricCanvas.remove(o));
  fabricCanvas.renderAll();
});

document.getElementById('saveAnnotationBtn').addEventListener('click', () => {
  if (!fabricCanvas) { showToast('Nothing to save', '⚠️'); return; }
  currentAnnotatedDataUrl = fabricCanvas.toDataURL({ format: 'jpeg', quality: 0.85 });
  currentScreenshotDataUrl = currentAnnotatedDataUrl;
  renderPreview(currentAnnotatedDataUrl);
  document.querySelector('[data-tab="screenshot"]').click();
  document.getElementById('screenshotActions').style.display = 'flex';
  showToast('Annotation saved!');
});

document.getElementById('uploadAnnotationBtn').addEventListener('click', () => {
  if (!fabricCanvas) { showToast('Nothing to upload', '⚠️'); return; }
  currentAnnotatedDataUrl = fabricCanvas.toDataURL({ format: 'jpeg', quality: 0.85 });
  uploadToImgur(currentAnnotatedDataUrl, 'uploadResult', 'uploadUrl');
});

// Init fabric canvas when annotate tab is opened
document.querySelector('[data-tab="annotate"]').addEventListener('click', () => {
  setTimeout(() => {
    if (!fabricCanvas) {
      if (currentScreenshotDataUrl) {
        initFabricWithImage(currentScreenshotDataUrl);
      } else {
        initFabricCanvas();
      }
    }
  }, 100);
});

// ─── XPath Picker ─────────────────────────────────────────────────────────────
document.getElementById('pickElementBtn').addEventListener('click', async () => {
  showToast('Click any element on the page', '🔍', 3000);
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });

  await chrome.scripting.executeScript({
    target: { tabId: tab.id },
    files: ['content.js']
  }).catch(() => {});

  chrome.tabs.sendMessage(tab.id, { action: 'startInspect' });
  window.close(); // Close popup; content.js will reopen with data
});

chrome.storage.local.get(['lastXpath'], data => {
  if (data.lastXpath) populateXpath(data.lastXpath);
});

chrome.storage.onChanged.addListener((changes) => {
  if (changes.lastXpath) populateXpath(changes.lastXpath.newValue);
});

function populateXpath(data) {
  document.getElementById('xpathResults').style.display = 'block';
  document.getElementById('absoluteXpath').textContent = data.absolute || '—';
  document.getElementById('relativeXpath').textContent = data.relative || '—';
  document.getElementById('cssSelector').textContent = data.css || '—';
  document.getElementById('elemTag').textContent = data.tag?.toUpperCase() || '—';
  document.getElementById('elemId').textContent = data.id || '(none)';
  document.getElementById('elemClass').textContent = data.classes || '(none)';
}

document.getElementById('copyAbsBtn').addEventListener('click', () =>
  copyText(document.getElementById('absoluteXpath').textContent, 'Absolute XPath Copied!'));
document.getElementById('copyRelBtn').addEventListener('click', () =>
  copyText(document.getElementById('relativeXpath').textContent, 'Relative XPath Copied!'));
document.getElementById('copyCssBtn').addEventListener('click', () =>
  copyText(document.getElementById('cssSelector').textContent, 'CSS Selector Copied!'));

// ─── AI Bug Report ─────────────────────────────────────────────────────────────
document.getElementById('attachScreenBtn').addEventListener('click', async () => {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  const dataUrl = await chrome.tabs.captureVisibleTab(null, { format: 'jpeg', quality: 75 });
  currentScreenshotDataUrl = dataUrl;
  showToast('Screenshot attached!', '📷');
});

document.getElementById('generateBugBtn').addEventListener('click', async () => {
  const btn = document.getElementById('generateBugBtn');
  const note = document.getElementById('bugNote').value.trim();
  const provider = document.getElementById('aiProvider').value;
  const severity = document.getElementById('bugSeverity').value;

  btn.disabled = true;
  btn.innerHTML = '<span class="spinner"></span> Analyzing…';

  try {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    let screenshotUrl = '';

    if (currentScreenshotDataUrl) {
      const base64 = currentScreenshotDataUrl.split(',')[1];
      const resp = await fetch('https://api.imgur.com/3/image', {
        method: 'POST',
        headers: {
          Authorization: `Client-ID ${IMGUR_CLIENT_ID}`,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({ image: base64, type: 'base64' })
      });
      const imgData = await resp.json();
      if (imgData.success) screenshotUrl = imgData.data.link;
    }

    const xpathData = await new Promise(r => chrome.storage.local.get(['lastXpath'], r));

    const body = {
      provider,
      pageUrl: tab.url,
      pageTitle: tab.title,
      screenshotUrl,
      xpath: xpathData.lastXpath?.absolute || '',
      userNote: note,
      severity
    };

    const resp = await fetch(`${BACKEND_URL}/api/bug-report`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body)
    });
    const result = await resp.json();

    if (result.report) {
      const r = result.report;
      document.getElementById('bugResultBody').textContent =
        `🔴 Severity: ${r.severity?.toUpperCase() || 'UNKNOWN'}\n\n` +
        `📋 Description:\n${r.description}\n\n` +
        `🪜 Steps to Reproduce:\n${Array.isArray(r.steps) ? r.steps.map((s, i) => `${i+1}. ${s}`).join('\n') : r.steps}\n\n` +
        `🔧 Suggested Fix:\n${r.suggestedFix || 'N/A'}`;
      document.getElementById('bugResult').classList.add('visible');
      showToast('Bug report generated!', '🤖');
    } else {
      showToast('AI error: ' + (result.error || 'No response'), '❌');
    }
  } catch (e) {
    showToast('Error: ' + e.message, '❌');
  } finally {
    btn.disabled = false;
    btn.innerHTML = '🤖 Generate Bug Report';
  }
});

document.getElementById('copyReportBtn').addEventListener('click', () =>
  copyText(document.getElementById('bugResultBody').textContent, 'Report Copied!'));

document.getElementById('exportReportBtn').addEventListener('click', () => {
  const text = document.getElementById('bugResultBody').textContent;
  const blob = new Blob([text], { type: 'text/plain' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url; a.download = `bug-report-${Date.now()}.txt`;
  a.click();
});

// ─── Header Actions ────────────────────────────────────────────────────────────
document.getElementById('openDashboard').addEventListener('click', () => {
  chrome.tabs.create({ url: 'https://your-dashboard.vercel.app' });
});

// ─── Load Fabric.js dynamically ────────────────────────────────────────────────
const fabricScript = document.createElement('script');
fabricScript.src = 'libs/fabric.min.js';
document.head.appendChild(fabricScript);
