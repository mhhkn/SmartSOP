let isRecording = false;
let recordingTabId = null;
let screenshotSettings = { mode: 'intercept', delay: 100 };
let isReplayingClick = false;
let isCapturingScreenshot = false;
let marker = null;

console.log('[SmartSOP] content.js 已加载');

// 加载截图设置
function loadScreenshotSettings() {
  chrome.storage.local.get(['screenshotMode'], (result) => {
    if (chrome.runtime.lastError) {
      console.error('[SmartSOP] 加载截图设置失败:', chrome.runtime.lastError.message);
      return;
    }
    if (result.screenshotMode) {
      screenshotSettings = {
        mode: result.screenshotMode.mode === 'delay' ? 'delay' : 'intercept',
        delay: typeof result.screenshotMode.delay === 'number' ? result.screenshotMode.delay : 100
      };
      console.log('[SmartSOP] 截图设置已加载:', screenshotSettings);
    }
  });
}

loadScreenshotSettings();

// 监听设置变化
chrome.storage.onChanged.addListener((changes, area) => {
  if (area === 'local' && changes.screenshotMode) {
    const newValue = changes.screenshotMode.newValue || { mode: 'intercept', delay: 100 };
    screenshotSettings = {
      mode: newValue.mode === 'delay' ? 'delay' : 'intercept',
      delay: typeof newValue.delay === 'number' ? newValue.delay : 100
    };
    console.log('[SmartSOP] 截图设置已更新:', screenshotSettings);
  }
});

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  console.log('[SmartSOP] content 收到消息:', message);
  if (message.action === 'startRecording') {
    isRecording = true;
    recordingTabId = message.tabId || null;
    console.log('[SmartSOP] 开始录制，tabId:', recordingTabId);
    sendResponse({ status: 'started' });
  } else if (message.action === 'stopRecording') {
    isRecording = false;
    recordingTabId = null;
    removeMarker();
    console.log('[SmartSOP] 停止录制');
    sendResponse({ status: 'stopped' });
  } else if (message.action === 'getRecordingStatus') {
    sendResponse({ isRecording, recordingTabId });
  } else if (message.action === 'updateScreenshotSettings') {
    screenshotSettings = {
      mode: message.mode === 'delay' ? 'delay' : 'intercept',
      delay: typeof message.delay === 'number' ? message.delay : 100
    };
    sendResponse({ status: 'updated' });
  }
  return true;
});

function getClickDescription(target) {
  let text = target.textContent?.trim() || '';
  if (!text) text = target.getAttribute('alt') || '';
  if (!text) text = target.getAttribute('placeholder') || '';
  if (!text) text = target.getAttribute('aria-label') || '';
  if (!text) text = target.tagName.toLowerCase();

  return text.length > 0
    ? `鼠标点击"${text}"`
    : `鼠标点击 ${target.tagName.toLowerCase()} 元素`;
}

function sendRecordStep(target, x, y, description, onComplete) {
  chrome.runtime.sendMessage({
    action: 'recordStep',
    data: {
      x,
      y,
      description,
      timestamp: Date.now(),
      tabId: recordingTabId
    }
  }, (response) => {
    if (chrome.runtime.lastError) {
      console.error('[SmartSOP] recordStep 发送失败:', chrome.runtime.lastError.message);
    } else {
      console.log('[SmartSOP] recordStep 响应:', response);
    }
    removeMarker();
    if (typeof onComplete === 'function') {
      onComplete();
    }
  });
}

function handleInterceptClick(event) {
  const target = event.target;
  const x = event.clientX;
  const y = event.clientY;
  const description = getClickDescription(target);

  console.log('[SmartSOP] 拦截点击:', description, 'recordingTabId:', recordingTabId);

  event.preventDefault();
  event.stopImmediatePropagation();

  drawMarker(x, y);

  // 等浏览器完成下一帧绘制（确保红圈已渲染到屏幕）后再触发截图
  requestAnimationFrame(() => {
    sendRecordStep(target, x, y, description, () => {
      // 截图完成后回放点击
      console.log('[SmartSOP] 回放点击:', description);
      isReplayingClick = true;
      try {
        target.click();
      } catch (e) {
        console.error('[SmartSOP] 回放点击失败:', e);
      }
      isReplayingClick = false;
      isCapturingScreenshot = false;
    });
  });
}

function handleDelayClick(event) {
  const target = event.target;
  const x = event.clientX;
  const y = event.clientY;
  const description = getClickDescription(target);

  console.log('[SmartSOP] 延迟截图点击:', description, 'delay:', screenshotSettings.delay, 'recordingTabId:', recordingTabId);

  drawMarker(x, y);

  setTimeout(() => {
    chrome.runtime.sendMessage({
      action: 'recordStep',
      data: {
        x,
        y,
        description,
        timestamp: Date.now(),
        tabId: recordingTabId
      }
    }, (response) => {
      if (chrome.runtime.lastError) {
        console.error('[SmartSOP] recordStep 发送失败:', chrome.runtime.lastError.message);
      } else {
        console.log('[SmartSOP] recordStep 响应:', response);
      }
      removeMarker();
    });
  }, screenshotSettings.delay);
}

document.addEventListener('click', (event) => {
  if (!isRecording || isReplayingClick) return;

  // 避免并发拦截
  if (isCapturingScreenshot) return;

  if (screenshotSettings.mode === 'intercept') {
    isCapturingScreenshot = true;
    handleInterceptClick(event);
  } else {
    handleDelayClick(event);
  }
}, true);

function drawMarker(x, y) {
  removeMarker(true);

  marker = document.createElement('div');
  marker.style.position = 'fixed';
  marker.style.left = '0';
  marker.style.top = '0';
  marker.style.width = '100%';
  marker.style.height = '100%';
  marker.style.pointerEvents = 'none';
  marker.style.zIndex = '9999999';
  marker.style.background = 'transparent';
  marker.style.transition = 'opacity 0.3s';

  marker.innerHTML = `
    <svg width="100%" height="100%" style="position: absolute; top: 0; left: 0;">
      <defs>
        <radialGradient id="markerGlow" cx="50%" cy="50%" r="50%">
          <stop offset="0%" stop-color="#FF0000" stop-opacity="0.6"/>
          <stop offset="100%" stop-color="#FF0000" stop-opacity="0"/>
        </radialGradient>
      </defs>

      <circle cx="${x}" cy="${y}" r="40" fill="url(#markerGlow)" />

      <circle cx="${x}" cy="${y}" r="20" fill="none" stroke="#FF0000" stroke-width="3" stroke-opacity="0.9" />
      <circle cx="${x}" cy="${y}" r="28" fill="none" stroke="#FF4444" stroke-width="2" stroke-opacity="0.6" style="animation: pulse 0.8s ease-in-out infinite;" />
      <circle cx="${x}" cy="${y}" r="36" fill="none" stroke="#FF8888" stroke-width="1" stroke-opacity="0.4" style="animation: pulse 0.8s ease-in-out infinite 0.2s;" />

      <circle cx="${x}" cy="${y}" r="5" fill="#FF0000" />
    </svg>
    <style>
      @keyframes pulse {
        0%, 100% { r: 28; opacity: 0.6; }
        50% { r: 36; opacity: 0.2; }
      }
    </style>
  `;
  document.body.appendChild(marker);
}

function removeMarker(immediate = false) {
  if (marker && marker.parentNode) {
    if (immediate) {
      marker.parentNode.removeChild(marker);
      marker = null;
      return;
    }
    marker.style.opacity = '0';
    setTimeout(() => {
      if (marker && marker.parentNode) {
        marker.parentNode.removeChild(marker);
        marker = null;
      }
    }, 300);
  }
}
