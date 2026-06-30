const DB_NAME = 'SmartSOPDB';
const DB_VERSION = 1;

let db = null;
let currentTabId = null;

function openDB() {
  return new Promise((resolve, reject) => {
    if (db) {
      resolve(db);
      return;
    }
    const request = indexedDB.open(DB_NAME, DB_VERSION);
    request.onerror = () => reject(request.error);
    request.onsuccess = () => {
      db = request.result;
      resolve(db);
    };
    request.onupgradeneeded = (event) => {
      const database = event.target.result;
      if (!database.objectStoreNames.contains('tabs')) {
        const store = database.createObjectStore('tabs', { keyPath: 'id' });
        store.createIndex('createdAt', 'createdAt', { unique: false });
      }
    };
  });
}

function generateId() {
  return Date.now().toString(36) + Math.random().toString(36).substr(2);
}

function createNewTab(name = '未命名记录') {
  return {
    id: generateId(),
    name,
    createdAt: Date.now(),
    updatedAt: Date.now(),
    groups: [{
      id: generateId(),
      name: '默认分组',
      steps: []
    }],
    currentGroupId: null,
    isRecording: false
  };
}

async function saveTab(tab) {
  await openDB();
  return new Promise((resolve, reject) => {
    const transaction = db.transaction(['tabs'], 'readwrite');
    const store = transaction.objectStore('tabs');
    const request = store.put(tab);
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

async function getTab(id) {
  await openDB();
  return new Promise((resolve, reject) => {
    const transaction = db.transaction(['tabs'], 'readonly');
    const store = transaction.objectStore('tabs');
    const request = store.get(id);
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

async function getAllTabs() {
  await openDB();
  return new Promise((resolve, reject) => {
    const transaction = db.transaction(['tabs'], 'readonly');
    const store = transaction.objectStore('tabs');
    const request = store.getAll();
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

async function deleteTab(id) {
  await openDB();
  return new Promise((resolve, reject) => {
    const transaction = db.transaction(['tabs'], 'readwrite');
    const store = transaction.objectStore('tabs');
    const request = store.delete(id);
    request.onsuccess = () => resolve();
    request.onerror = () => reject(request.error);
  });
}

async function clearAllTabs() {
  await openDB();
  return new Promise((resolve, reject) => {
    const transaction = db.transaction(['tabs'], 'readwrite');
    const store = transaction.objectStore('tabs');
    const request = store.clear();
    request.onsuccess = () => resolve();
    request.onerror = () => reject(request.error);
  });
}

async function addStepToTab(tabId, step) {
  const tab = await getTab(tabId);
  if (!tab) return null;

  let targetGroup = tab.groups.find(g => g.id === tab.currentGroupId);
  if (!targetGroup) {
    targetGroup = tab.groups[0];
  }

  step.groupId = targetGroup.id;
  step.index = targetGroup.steps.length + 1;
  targetGroup.steps.push(step);
  
  tab.updatedAt = Date.now();
  await saveTab(tab);
  return tab;
}

async function updateStep(tabId, stepId, updates) {
  const tab = await getTab(tabId);
  if (!tab) return null;

  for (const group of tab.groups) {
    const step = group.steps.find(s => s.id === stepId);
    if (step) {
      Object.assign(step, updates);
      tab.updatedAt = Date.now();
      await saveTab(tab);
      return tab;
    }
  }
  return null;
}

async function deleteStep(tabId, stepId) {
  const tab = await getTab(tabId);
  if (!tab) return null;

  for (const group of tab.groups) {
    const index = group.steps.findIndex(s => s.id === stepId);
    if (index !== -1) {
      group.steps.splice(index, 1);
      group.steps.forEach((s, i) => s.index = i + 1);
      tab.updatedAt = Date.now();
      await saveTab(tab);
      return tab;
    }
  }
  return null;
}

async function addGroup(tabId, name) {
  const tab = await getTab(tabId);
  if (!tab) return null;

  const newGroup = {
    id: generateId(),
    name,
    steps: []
  };
  tab.groups.push(newGroup);
  tab.updatedAt = Date.now();
  await saveTab(tab);
  return tab;
}

async function updateGroupName(tabId, groupId, name) {
  const tab = await getTab(tabId);
  if (!tab) return null;

  const group = tab.groups.find(g => g.id === groupId);
  if (group) {
    group.name = name;
    tab.updatedAt = Date.now();
    await saveTab(tab);
  }
  return tab;
}

async function deleteGroup(tabId, groupId) {
  const tab = await getTab(tabId);
  if (!tab) return null;

  const index = tab.groups.findIndex(g => g.id === groupId);
  if (index !== -1) {
    if (tab.groups.length === 1) {
      throw new Error('至少保留一个分组');
    }
    tab.groups.splice(index, 1);
    tab.updatedAt = Date.now();
    await saveTab(tab);
  }
  return tab;
}

async function moveStepToGroup(tabId, stepId, targetGroupId) {
  const tab = await getTab(tabId);
  if (!tab) return null;

  let step = null;

  for (const group of tab.groups) {
    const index = group.steps.findIndex(s => s.id === stepId);
    if (index !== -1) {
      step = group.steps.splice(index, 1)[0];
      group.steps.forEach((s, i) => s.index = i + 1);
      break;
    }
  }

  if (step) {
    const targetGroup = tab.groups.find(g => g.id === targetGroupId);
    if (targetGroup) {
      step.groupId = targetGroupId;
      step.index = targetGroup.steps.length + 1;
      targetGroup.steps.push(step);
      tab.updatedAt = Date.now();
      await saveTab(tab);
    }
  }
  return tab;
}

async function updateTabName(tabId, name) {
  const tab = await getTab(tabId);
  if (!tab) return null;

  tab.name = name;
  tab.updatedAt = Date.now();
  await saveTab(tab);
  return tab;
}

async function setTabRecording(tabId, isRecording) {
  const tab = await getTab(tabId);
  if (!tab) return null;

  tab.isRecording = isRecording;
  tab.updatedAt = Date.now();
  await saveTab(tab);
  return tab;
}

async function clearGroupSteps(tabId, groupId) {
  const tab = await getTab(tabId);
  if (!tab) return null;

  const group = tab.groups.find(g => g.id === groupId);
  if (group) {
    group.steps = [];
    tab.updatedAt = Date.now();
    await saveTab(tab);
  }
  return tab;
}

async function setCurrentGroup(tabId, groupId) {
  const tab = await getTab(tabId);
  if (!tab) return null;

  tab.currentGroupId = groupId;
  tab.updatedAt = Date.now();
  await saveTab(tab);
  return tab;
}

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (message.action === 'recordStep') {
    chrome.tabs.captureVisibleTab(sender.tab.windowId, {
      format: 'jpeg',
      quality: 90
    }, async (screenshotUrl) => {
      if (chrome.runtime.lastError) {
        console.error('截图失败:', chrome.runtime.lastError);
        sendResponse({ success: false });
        return;
      }

      let targetTabId = message.data.tabId || currentTabId;

      if (currentTabId) {
        try {
          const currentTab = await getTab(currentTabId);
          if (currentTab && currentTab.isRecording && currentTab.currentGroupId) {
            targetTabId = currentTabId;
            message.data.tabId = currentTabId;
          }
        } catch (e) {
          console.error('recordStep 获取当前记录失败:', e);
        }
      }

      const step = {
        id: generateId(),
        description: message.data.description,
        screenshot: screenshotUrl,
        timestamp: message.data.timestamp,
        x: message.data.x,
        y: message.data.y
      };

      try {
        console.log('[SmartSOP] 保存步骤到记录:', targetTabId, 'currentTabId:', currentTabId);
        if (!targetTabId) {
          console.error('recordStep: 没有目标 tabId');
          sendResponse({ success: false });
          return;
        }
        const tab = await addStepToTab(targetTabId, step);
        console.log('[SmartSOP] 步骤保存成功:', tab);
        sendResponse({ success: true, step, tab });
      } catch (error) {
        console.error('保存步骤失败:', error);
        sendResponse({ success: false });
      }
    });
    return true;
  } else if (message.action === 'getAllTabs') {
    getAllTabs().then(tabs => {
      sendResponse({ tabs });
    }).catch(error => {
      sendResponse({ error: error.message });
    });
    return true;
  } else if (message.action === 'getTab') {
    getTab(message.tabId).then(tab => {
      sendResponse({ tab });
    }).catch(error => {
      sendResponse({ error: error.message });
    });
    return true;
  } else if (message.action === 'createTab') {
    const newTab = createNewTab(message.name);
    saveTab(newTab).then(() => {
      sendResponse({ tab: newTab });
    }).catch(error => {
      sendResponse({ error: error.message });
    });
    return true;
  } else if (message.action === 'updateTabName') {
    updateTabName(message.tabId, message.name).then(tab => {
      sendResponse({ tab });
    }).catch(error => {
      sendResponse({ error: error.message });
    });
    return true;
  } else if (message.action === 'deleteTab') {
    deleteTab(message.tabId).then(() => {
      sendResponse({ success: true });
    }).catch(error => {
      sendResponse({ error: error.message });
    });
    return true;
  } else if (message.action === 'clearAllTabs') {
    clearAllTabs().then(() => {
      sendResponse({ success: true });
    }).catch(error => {
      sendResponse({ error: error.message });
    });
    return true;
  } else if (message.action === 'updateStep') {
    updateStep(message.tabId, message.stepId, message.updates).then(tab => {
      sendResponse({ tab });
    }).catch(error => {
      sendResponse({ error: error.message });
    });
    return true;
  } else if (message.action === 'deleteStep') {
    deleteStep(message.tabId, message.stepId).then(tab => {
      sendResponse({ tab });
    }).catch(error => {
      sendResponse({ error: error.message });
    });
    return true;
  } else if (message.action === 'addGroup') {
    addGroup(message.tabId, message.name).then(tab => {
      sendResponse({ tab });
    }).catch(error => {
      sendResponse({ error: error.message });
    });
    return true;
  } else if (message.action === 'updateGroupName') {
    updateGroupName(message.tabId, message.groupId, message.name).then(tab => {
      sendResponse({ tab });
    }).catch(error => {
      sendResponse({ error: error.message });
    });
    return true;
  } else if (message.action === 'deleteGroup') {
    deleteGroup(message.tabId, message.groupId).then(tab => {
      sendResponse({ tab });
    }).catch(error => {
      sendResponse({ error: error.message });
    });
    return true;
  } else if (message.action === 'moveStepToGroup') {
    moveStepToGroup(message.tabId, message.stepId, message.targetGroupId).then(tab => {
      sendResponse({ tab });
    }).catch(error => {
      sendResponse({ error: error.message });
    });
    return true;
  } else if (message.action === 'setCurrentGroup') {
    setCurrentGroup(message.tabId, message.groupId).then(tab => {
      sendResponse({ tab });
    }).catch(error => {
      sendResponse({ error: error.message });
    });
    return true;
  } else if (message.action === 'startRecording') {
    currentTabId = message.tabId;
    setTabRecording(message.tabId, true).then(() => {
      chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
        if (!tabs[0]) {
          sendResponse({ error: '没有找到活动标签页' });
          return;
        }
        const url = tabs[0].url || '';
        if (!url.startsWith('http://') && !url.startsWith('https://')) {
          sendResponse({ error: '只能在普通网页上录制，请切换到 http/https 页面' });
          return;
        }
        chrome.tabs.sendMessage(tabs[0].id, { action: 'startRecording', tabId: message.tabId }, (response) => {
          if (chrome.runtime.lastError) {
            console.error('startRecording 发送失败:', chrome.runtime.lastError.message);
            sendResponse({ error: '无法连接到页面，请刷新页面后重试' });
          } else {
            sendResponse(response || { status: 'started' });
          }
        });
      });
    }).catch(error => {
      sendResponse({ error: error.message });
    });
    return true;
  } else if (message.action === 'stopRecording') {
    const recordingTabId = message.tabId || currentTabId;
    if (!recordingTabId) {
      sendResponse({ error: '没有正在录制的记录' });
      return true;
    }
    currentTabId = recordingTabId;
    setTabRecording(recordingTabId, false).then(() => {
      chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
        if (tabs[0]) {
          chrome.tabs.sendMessage(tabs[0].id, { action: 'stopRecording' }, (response) => {
            if (chrome.runtime.lastError) {
              console.error('stopRecording 发送失败:', chrome.runtime.lastError.message);
            }
            sendResponse(response || { status: 'stopped' });
          });
        } else {
          sendResponse({ status: 'stopped' });
        }
      });
    }).catch(error => {
      sendResponse({ error: error.message });
    });
    return true;
  } else if (message.action === 'getCurrentTabId') {
    sendResponse({ tabId: currentTabId });
  } else if (message.action === 'saveTabDirect') {
    saveTab(message.tab).then(() => {
      sendResponse({ success: true });
    }).catch(error => {
      sendResponse({ error: error.message });
    });
    return true;
  } else if (message.action === 'clearGroupSteps') {
    clearGroupSteps(message.tabId, message.groupId).then(tab => {
      sendResponse({ tab });
    }).catch(error => {
      sendResponse({ error: error.message });
    });
    return true;
  } else if (message.action === 'webdavTest') {
    webdavTest(message.config).then(result => {
      sendResponse(result);
    }).catch(error => {
      sendResponse({ success: false, error: error.message });
    });
    return true;
  } else if (message.action === 'webdavUpload') {
    webdavUpload(message.config, message.tabIds).then(result => {
      sendResponse(result);
    }).catch(error => {
      sendResponse({ success: false, error: error.message });
    });
    return true;
  } else if (message.action === 'webdavList') {
    webdavList(message.config).then(result => {
      sendResponse(result);
    }).catch(error => {
      sendResponse({ success: false, error: error.message });
    });
    return true;
  } else if (message.action === 'webdavDownload') {
    webdavDownload(message.config, message.files).then(result => {
      sendResponse(result);
    }).catch(error => {
      sendResponse({ success: false, error: error.message });
    });
    return true;
  } else if (message.action === 'webdavDelete') {
    webdavDelete(message.config, message.fileHref).then(result => {
      sendResponse(result);
    }).catch(error => {
      sendResponse({ success: false, error: error.message });
    });
    return true;
  }
});

chrome.runtime.onInstalled.addListener(() => {
  openDB();
});

function normalizeWebdavPath(path) {
  if (!path) return '/';
  let normalized = path.replace(/\\/g, '/');
  if (!normalized.startsWith('/')) normalized = '/' + normalized;
  if (!normalized.endsWith('/')) normalized += '/';
  return normalized;
}

function joinWebdavUrl(baseUrl, path) {
  let url = baseUrl.trim();
  if (url.endsWith('/')) url = url.slice(0, -1);
  return url + normalizeWebdavPath(path);
}

function joinWebdavFileUrl(baseUrl, path) {
  let url = baseUrl.trim();
  if (url.endsWith('/')) url = url.slice(0, -1);
  let normalized = path.replace(/\\/g, '/');
  if (!normalized.startsWith('/')) normalized = '/' + normalized;
  if (normalized.endsWith('/')) normalized = normalized.slice(0, -1);
  return url + normalized;
}

function encodeBasicAuth(username, password) {
  const str = username + ':' + password;
  try {
    return btoa(unescape(encodeURIComponent(str)));
  } catch (e) {
    return btoa(str);
  }
}

async function webdavRequest(url, method, config, body = null) {
  const auth = encodeBasicAuth(config.username, config.password);
  const headers = {
    'Authorization': 'Basic ' + auth
  };
  if (method === 'PROPFIND') {
    headers['Depth'] = '1';
    headers['Content-Type'] = 'text/xml; charset=utf-8';
  }
  if (method === 'PUT') {
    headers['Content-Type'] = 'application/json; charset=utf-8';
  }

  const response = await fetch(url, {
    method,
    headers,
    body
  });

  if (!response.ok && response.status !== 207) {
    const text = await response.text().catch(() => '');
    throw new Error(`HTTP ${response.status}: ${text || response.statusText}`);
  }

  return response;
}

async function webdavTest(config) {
  try {
    const url = joinWebdavUrl(config.url, config.path);
    await webdavRequest(url, 'PROPFIND', config);
    return { success: true };
  } catch (error) {
    try {
      const url = config.url.trim();
      await webdavRequest(url, 'PROPFIND', config);
      return { success: true, warning: '远程目录不存在，上传时会自动创建' };
    } catch (fallbackError) {
      return { success: false, error: error.message };
    }
  }
}

async function webdavEnsureDirectory(config) {
  const normalizedPath = normalizeWebdavPath(config.path);
  const segments = normalizedPath.split('/').filter(Boolean);
  let currentPath = '/';
  for (const segment of segments) {
    currentPath += segment + '/';
    const url = joinWebdavUrl(config.url, currentPath);
    try {
      const response = await webdavRequest(url, 'PROPFIND', config);
      if (response.status === 207) continue;
    } catch (e) {
      try {
        await webdavRequest(url, 'MKCOL', config);
      } catch (mkcolError) {
        console.error('创建目录失败:', url, mkcolError.message);
      }
    }
  }
}

async function webdavList(config) {
  await webdavEnsureDirectory(config);
  const url = joinWebdavUrl(config.url, config.path);
  const response = await webdavRequest(url, 'PROPFIND', config);
  const text = await response.text();

  const files = [];
  const responseRegex = /<(?:[Dd]:)?response[^>]*>([\s\S]*?)<\/(?:[Dd]:)?response>/g;
  const hrefRegex = /<(?:[Dd]:)?href[^>]*>([\s\S]*?)<\/(?:[Dd]:)?href>/i;
  const displayNameRegex = /<(?:[Dd]:)?displayname[^>]*>([\s\S]*?)<\/(?:[Dd]:)?displayname>/i;
  const modifiedRegex = /<(?:[Dd]:)?getlastmodified[^>]*>([\s\S]*?)<\/(?:[Dd]:)?getlastmodified>/i;

  let match;
  while ((match = responseRegex.exec(text)) !== null) {
    const block = match[1];
    const hrefMatch = block.match(hrefRegex);
    if (!hrefMatch) continue;

    const href = hrefMatch[1].trim() || '';
    const displayNameMatch = block.match(displayNameRegex);
    const rawName = displayNameMatch ? displayNameMatch[1].trim() : href.split('/').filter(Boolean).pop() || '';
    const name = decodeURIComponent(rawName);

    if (!name || name.endsWith('/')) continue;
    if (!name.endsWith('.json')) continue;

    const modifiedMatch = block.match(modifiedRegex);
    const modifiedAt = modifiedMatch ? modifiedMatch[1].trim() : '';

    files.push({ name, href, modifiedAt });
  }

  return { success: true, files };
}

async function webdavDelete(config, fileHref) {
  let url = fileHref;
  if (!url.startsWith('http')) {
    url = new URL(fileHref, config.url).href;
  }
  await webdavRequest(url, 'DELETE', config);
  return { success: true };
}

async function webdavUpload(config, tabIds) {
  await webdavEnsureDirectory(config);
  const db = await openDB();
  const transaction = db.transaction('tabs', 'readonly');
  const store = transaction.objectStore('tabs');

  const tabsToUpload = [];
  for (const tabId of tabIds) {
    const tab = await new Promise((resolve, reject) => {
      const request = store.get(tabId);
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    if (tab) tabsToUpload.push(tab);
  }

  const uploaded = [];
  for (const tab of tabsToUpload) {
    const safeName = tab.name.replace(/[\\/:*?"<>|]/g, '_');
    const filename = `${safeName}_${tab.id}.json`;
    const url = joinWebdavFileUrl(config.url, config.path + filename);
    const content = JSON.stringify(tab, null, 2);
    await webdavRequest(url, 'PUT', config, content);
    uploaded.push(filename);
  }

  return { success: true, uploaded };
}

async function webdavDownload(config, files) {
  const downloaded = [];
  for (const file of files) {
    let url = file.href;
    if (!url.startsWith('http')) {
      url = new URL(file.href, config.url).href;
    }
    const response = await webdavRequest(url, 'GET', config);
    const text = await response.text();
    const data = JSON.parse(text);

    data.id = generateId();
    data.createdAt = Date.now();
    data.updatedAt = Date.now();
    if (data.groups) {
      data.groups.forEach(group => {
        group.id = group.id || generateId();
        if (group.steps) {
          group.steps.forEach(step => {
            step.id = step.id || generateId();
          });
        }
      });
    }

    await saveTab(data);
    downloaded.push(data.name || file.name);
  }

  return { success: true, downloaded };
}