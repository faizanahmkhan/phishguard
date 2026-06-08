// PhishGuard - Popup controller

const settingsView = document.getElementById('settingsView');
const mainView = document.getElementById('mainView');
const toggleBtn = document.getElementById('toggleSettings');
const apiKeyInput = document.getElementById('apiKeyInput');
const saveKeyBtn = document.getElementById('saveKey');
const analyseBtn = document.getElementById('analyseBtn');
const noKeyWarning = document.getElementById('noKeyWarning');
const loadingState = document.getElementById('loadingState');
const errorState = document.getElementById('errorState');
const resultState = document.getElementById('resultState');
const keyError = document.getElementById('keyError');

let currentView = 'main';

// ── Init ──────────────────────────────────────────────────────────────────

chrome.storage.local.get(['apiKey'], ({ apiKey }) => {
  if (!apiKey) {
    noKeyWarning.style.display = 'block';
    analyseBtn.disabled = true;
  } else {
    apiKeyInput.value = apiKey;
  }
});

// ── Settings toggle ───────────────────────────────────────────────────────

toggleBtn.addEventListener('click', () => {
  if (currentView === 'main') {
    mainView.classList.remove('active');
    settingsView.classList.add('active');
    keyError.style.display = 'none';
    toggleBtn.textContent = '← Back';
    currentView = 'settings';
  } else {
    settingsView.classList.remove('active');
    mainView.classList.add('active');
    toggleBtn.textContent = 'API key';
    currentView = 'main';
  }
});

// ── Save API key ──────────────────────────────────────────────────────────

apiKeyInput.addEventListener('input', () => {
  keyError.style.display = 'none';
});

saveKeyBtn.addEventListener('click', () => {
  const key = apiKeyInput.value.trim();
  if (!key || !key.startsWith('sk-ant-')) {
    keyError.textContent = 'Please enter a valid Anthropic API key (starts with sk-ant-).';
    keyError.style.display = 'block';
    return;
  }
  keyError.style.display = 'none';
  chrome.storage.local.set({ apiKey: key }, () => {
    noKeyWarning.style.display = 'none';
    analyseBtn.disabled = false;
    // Switch back to main
    settingsView.classList.remove('active');
    mainView.classList.add('active');
    toggleBtn.textContent = 'API key';
    currentView = 'main';
  });
});

// ── Analyse email ─────────────────────────────────────────────────────────

analyseBtn.addEventListener('click', async () => {
  setUIState('loading');

  try {
    // 1. Get active Gmail tab
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });

    if (!tab?.url?.includes('mail.google.com')) {
      throw new Error('PhishGuard only works on Gmail. Please open an email in Gmail.');
    }

    // 2. Inject content script if not already injected (handles edge cases)
    await chrome.scripting.executeScript({
      target: { tabId: tab.id },
      files: ['src/content.js'],
    }).catch(() => {}); // silently ignore if already injected

    // 3. Extract email data from DOM
    const emailData = await new Promise((resolve, reject) => {
      chrome.tabs.sendMessage(tab.id, { type: 'EXTRACT_EMAIL' }, (response) => {
        if (chrome.runtime.lastError) {
          reject(new Error('Could not reach Gmail page. Try refreshing Gmail.'));
        } else if (response?.error) {
          reject(new Error(response.error));
        } else {
          resolve(response);
        }
      });
    });

    // 4. Send to background for Claude API call (key read from storage there)
    const result = await new Promise((resolve, reject) => {
      chrome.runtime.sendMessage(
        { type: 'ANALYSE_EMAIL', emailData },
        (response) => {
          if (chrome.runtime.lastError) {
            reject(new Error(chrome.runtime.lastError.message));
          } else if (!response.success) {
            reject(new Error(response.error));
          } else {
            resolve(response.result);
          }
        }
      );
    });

    setUIState('result', result);

  } catch (err) {
    setUIState('error', err.message);
  }
});

// ── UI state machine ──────────────────────────────────────────────────────

function setUIState(state, data) {
  analyseBtn.style.display = 'block';
  loadingState.style.display = 'none';
  errorState.style.display = 'none';
  resultState.style.display = 'none';
  resultState.innerHTML = '';

  switch (state) {
    case 'loading':
      analyseBtn.style.display = 'none';
      loadingState.style.display = 'flex';
      break;

    case 'error':
      errorState.style.display = 'flex';
      document.getElementById('errorText').textContent = data;
      break;

    case 'result':
      resultState.style.display = 'block';
      resultState.innerHTML = renderResult(data);
      break;
  }
}

// ── Result renderer ───────────────────────────────────────────────────────

function renderResult(r) {
  const { riskLevel, riskScore, verdict, signals = [], recommendation } = r;
  const safeLevel = ['LOW', 'MEDIUM', 'HIGH'].includes(riskLevel) ? riskLevel : 'MEDIUM';

  const riskLabels = { LOW: 'Low risk', MEDIUM: 'Medium risk', HIGH: 'High risk' };
  const riskSubtitles = {
    LOW: 'No significant threats detected',
    MEDIUM: 'Some suspicious patterns found',
    HIGH: 'Serious phishing indicators detected',
  };

  const signalsHTML = signals.length > 0
    ? signals.map(s => {
        const severity = ['LOW', 'MEDIUM', 'HIGH'].includes(s.severity) ? s.severity : 'MEDIUM';
        return `
        <div class="signal-item ${severity}">
          <div class="signal-name">${escapeHtml(s.signal)}</div>
          <div class="signal-detail">${escapeHtml(s.detail)}</div>
        </div>
      `;
      }).join('')
    : '<div class="no-signals">No suspicious signals detected.</div>';

  const safeScore = Math.min(100, Math.max(0, Number(riskScore) || 0));

  return `
    <div class="risk-hero ${safeLevel}">
      <div class="score-ring">
        <span class="score-value">${safeScore}</span>
        <span class="score-max">/ 100</span>
      </div>
      <div class="risk-info">
        <div class="risk-label">${riskLabels[safeLevel] || safeLevel}</div>
        <div class="risk-subtitle">${riskSubtitles[safeLevel] || ''}</div>
      </div>
    </div>

    <div class="verdict">${escapeHtml(verdict)}</div>

    <div class="section-header">Detected signals</div>
    <div class="signals-list">${signalsHTML}</div>

    ${recommendation ? `
      <div class="recommendation">
        <span class="recommendation-icon">!</span>
        <span>${escapeHtml(recommendation)}</span>
      </div>
    ` : ''}
  `;
}

function escapeHtml(str) {
  if (!str) return '';
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}
