let tabs = [];
let currentTabId = null;
let currentGroupId = null;
let isRecording = false;

let startBtn, stopBtn, clearBtn, exportBtn;
let tabsSelect, groupsList, addTabBtn, editTabBtn, deleteTabBtn, addGroupBtn;
let stepsContainer, countDisplay;
let modalOverlay, modalTitle, modalBody, modalFooter;
let settingsBtn, settingsDropdown;

let webdavConfig = {
  url: '',
  username: '',
  password: '',
  path: '/SmartSOP/'
};

function initElements() {
  startBtn = document.getElementById('startBtn');
  stopBtn = document.getElementById('stopBtn');
  clearBtn = document.getElementById('clearBtn');
  exportBtn = document.getElementById('exportBtn');
  tabsSelect = document.getElementById('tabsSelect');
  groupsList = document.getElementById('groupsList');
  addTabBtn = document.getElementById('addTabBtn');
  editTabBtn = document.getElementById('editTabBtn');
  deleteTabBtn = document.getElementById('deleteTabBtn');
  addGroupBtn = document.getElementById('addGroupBtn');
  stepsContainer = document.getElementById('stepsContainer');
  countDisplay = document.getElementById('countDisplay');
  modalOverlay = document.getElementById('modalOverlay');
  modalTitle = document.getElementById('modalTitle');
  modalBody = document.getElementById('modalBody');
  modalFooter = document.getElementById('modalFooter');
  settingsBtn = document.getElementById('settingsBtn');
  settingsDropdown = document.getElementById('settingsDropdown');
}

window.closeModal = function() {
  if (modalOverlay) {
    modalOverlay.classList.add('hidden');
    modalBody.innerHTML = '';
    modalFooter.innerHTML = '';
  }
};

function showModal(title, body, footer) {
  modalTitle.textContent = title;
  modalBody.innerHTML = body;
  modalFooter.innerHTML = footer;
  modalOverlay.classList.remove('hidden');
}

async function sendMessage(message) {
  try {
    return await chrome.runtime.sendMessage(message);
  } catch (error) {
    console.error('发送消息失败:', message, error);
    throw error;
  }
}

async function loadTabs() {
  try {
    const response = await sendMessage({ action: 'getAllTabs' });
    tabs = response.tabs || [];

    if (tabs.length === 0) {
      await doCreateNewTab();
      return;
    }

    if (!currentTabId || !tabs.find(t => t.id === currentTabId)) {
      currentTabId = tabs[0].id;
    }

    renderTabs();
    await loadCurrentTab();
  } catch (error) {
    console.error('加载记录失败:', error);
  }
}

async function loadCurrentTab() {
  try {
    const response = await sendMessage({ action: 'getTab', tabId: currentTabId });
    const tab = response.tab;
    if (!tab) return;

    currentGroupId = tab.currentGroupId || tab.groups[0]?.id;
    renderGroups(tab);
    renderSteps(tab);
    updateControls(tab);
  } catch (error) {
    console.error('加载当前记录失败:', error);
  }
}

function renderTabs() {
  if (!tabsSelect) return;
  tabsSelect.innerHTML = tabs.map(tab => `
    <option value="${tab.id}" ${tab.id === currentTabId ? 'selected' : ''}>
      ${escapeHtml(tab.name)}
    </option>
  `).join('');
}

function renderGroups(tab) {
  if (!groupsList) return;
  groupsList.innerHTML = tab.groups.map(group => `
    <div class="group-item ${group.id === currentGroupId ? 'active' : ''}" data-group-id="${group.id}">
      <span class="group-name" title="${escapeHtml(group.name)}">${escapeHtml(group.name)}</span>
      <span class="group-actions">
        <button class="group-edit" data-action="editGroupName" data-group-id="${group.id}" title="编辑名称">✎</button>
        ${tab.groups.length > 1 ? `<button class="group-delete" data-action="deleteGroup" data-group-id="${group.id}" title="删除">×</button>` : ''}
      </span>
    </div>
  `).join('');
}

function escapeHtml(text) {
  const div = document.createElement('div');
  div.textContent = text;
  return div.innerHTML;
}

function formatWebdavDate(dateString) {
  if (!dateString) return '';
  try {
    const date = new Date(dateString);
    if (isNaN(date.getTime())) return '';
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, '0');
    const day = String(date.getDate()).padStart(2, '0');
    const hours = String(date.getHours()).padStart(2, '0');
    const minutes = String(date.getMinutes()).padStart(2, '0');
    return `${year}-${month}-${day} ${hours}:${minutes}`;
  } catch (e) {
    return '';
  }
}

function renderSteps(tab) {
  const targetGroup = tab.groups.find(g => g.id === currentGroupId) || tab.groups[0];
  const steps = targetGroup ? targetGroup.steps : [];

  countDisplay.textContent = `共 ${steps.length} 个步骤`;

  if (steps.length === 0) {
    stepsContainer.innerHTML = `
      <div class="empty-state">
        <p>暂无操作记录</p>
        <p class="hint">选择分组后点击"开始录制"开始记录</p>
      </div>
    `;
    return;
  }

  stepsContainer.innerHTML = steps.map((step, index) => `
    <div class="step-item" data-step-id="${step.id}">
      <div class="step-header">
        <div class="step-index">${index + 1}</div>
        <div class="step-actions">
          <button class="step-action-btn edit" data-action="editStep" data-step-id="${step.id}" title="编辑说明">✎</button>
          <button class="step-action-btn delete" data-action="deleteStep" data-step-id="${step.id}" title="删除步骤">×</button>
        </div>
      </div>
      <div class="group-label">${escapeHtml(targetGroup.name)}</div>
      <p class="step-description" id="desc-${step.id}">${escapeHtml(step.description)}</p>
      <textarea class="step-description-input" id="input-${step.id}" rows="2"></textarea>
      <div class="step-image-container">
        <img src="${step.screenshot}" class="step-screenshot" alt="步骤截图">
      </div>
    </div>
  `).join('');
}

function updateControls(tab) {
  isRecording = tab.isRecording;
  if (startBtn) startBtn.disabled = isRecording;
  if (stopBtn) stopBtn.disabled = !isRecording;

  if (startBtn) {
    startBtn.textContent = isRecording ? '录制中...' : '开始录制';
  }
}

async function doCreateNewTab() {
  try {
    await sendMessage({ action: 'createTab', name: '未命名记录' });
    const loadResponse = await sendMessage({ action: 'getAllTabs' });
    if (loadResponse && loadResponse.tabs) {
      tabs = loadResponse.tabs;
      if (tabs.length > 0) {
        currentTabId = tabs[tabs.length - 1].id;
        renderTabs();
        await loadCurrentTab();
      }
    }
  } catch (error) {
    console.error('创建记录失败:', error);
  }
}

window.selectTab = async function(tabId) {
  currentTabId = tabId;
  renderTabs();
  await loadCurrentTab();
};

window.editTabName = async function(tabId) {
  try {
    const tab = tabs.find(t => t.id === tabId);
    if (!tab) {
      console.error('找不到选项卡:', tabId);
      return;
    }

    showModal('编辑记录名称', `
      <label>记录名称</label>
      <input type="text" id="tabNameInput" value="${escapeHtml(tab.name)}">
    `, `
      <button class="btn btn-secondary" data-action="closeModal">取消</button>
      <button class="btn btn-primary" data-action="saveTabName" data-tab-id="${tabId}">确定</button>
    `);

    const input = document.getElementById('tabNameInput');
    if (input) {
      input.focus();
      input.select();
    }
  } catch (error) {
    console.error('编辑选项卡名称异常:', error);
  }
};

window.saveTabName = async function(tabId) {
  try {
    const nameInput = document.getElementById('tabNameInput');
    const name = nameInput ? nameInput.value.trim() : '';
    if (!name) {
      alert('请输入记录名称');
      return;
    }

    const response = await sendMessage({ action: 'updateTabName', tabId, name });
    if (response && response.tab) {
      tabs = tabs.map(t => t.id === tabId ? response.tab : t);
      renderTabs();
    } else {
      console.error('更新选项卡名称失败:', response);
    }
  } catch (error) {
    console.error('保存选项卡名称异常:', error);
  } finally {
    closeModal();
  }
};

window.deleteTab = async function(tabId) {
  try {
    if (tabs.length <= 1) {
      alert('至少保留一个记录');
      return;
    }

    if (!confirm('确定要删除此记录吗？这将清空本地存储中的所有记录！')) {
      return;
    }

    const response = await sendMessage({ action: 'deleteTab', tabId });
    if (response.success) {
      tabs = tabs.filter(t => t.id !== tabId);
      if (currentTabId === tabId) {
        currentTabId = tabs[0].id;
      }
      renderTabs();
      await loadCurrentTab();
    }
  } catch (error) {
    console.error('删除选项卡失败:', error);
  }
};

window.selectGroup = async function(groupId) {
  try {
    currentGroupId = groupId;
    const response = await sendMessage({ action: 'setCurrentGroup', tabId: currentTabId, groupId });
    if (response.tab) {
      renderGroups(response.tab);
      renderSteps(response.tab);
    }
  } catch (error) {
    console.error('选择分组失败:', error);
  }
};

window.addGroup = async function() {
  if (!currentTabId) {
    await doCreateNewTab();
  }

  showModal('新建分组', `
    <label>分组名称</label>
    <input type="text" id="groupNameInput" placeholder="例如：用户登录">
  `, `
    <button class="btn btn-secondary" data-action="closeModal">取消</button>
    <button class="btn btn-primary" data-action="saveNewGroup">确定</button>
  `);

  const input = document.getElementById('groupNameInput');
  if (input) {
    input.focus();
  }
};

window.saveNewGroup = async function() {
  try {
    const nameInput = document.getElementById('groupNameInput');
    const name = nameInput ? nameInput.value.trim() : '';
    if (!name) {
      alert('请输入分组名称');
      return;
    }

    const response = await sendMessage({ action: 'addGroup', tabId: currentTabId, name });
    if (response && response.tab) {
      const newGroupId = response.tab.groups[response.tab.groups.length - 1].id;
      currentGroupId = newGroupId;
      await sendMessage({ action: 'setCurrentGroup', tabId: currentTabId, groupId: newGroupId });
      renderGroups(response.tab);
      renderSteps(response.tab);
    } else {
      console.error('新建分组失败:', response);
    }
  } catch (error) {
    console.error('保存分组失败:', error);
  } finally {
    closeModal();
  }
};

window.editGroupName = async function(groupId) {
  try {
    const response = await sendMessage({ action: 'getTab', tabId: currentTabId });
    const tab = response.tab;
    if (!tab) return;

    const group = tab.groups.find(g => g.id === groupId);
    if (!group) return;

    showModal('编辑分组名称', `
      <label>分组名称</label>
      <input type="text" id="groupNameInput" value="${escapeHtml(group.name)}">
    `, `
      <button class="btn btn-secondary" data-action="closeModal">取消</button>
      <button class="btn btn-primary" data-action="saveGroupName" data-group-id="${groupId}">确定</button>
    `);

    const input = document.getElementById('groupNameInput');
    if (input) {
      input.focus();
      input.select();
    }
  } catch (error) {
    console.error('编辑分组名称异常:', error);
  }
};

window.saveGroupName = async function(groupId) {
  try {
    const nameInput = document.getElementById('groupNameInput');
    const name = nameInput ? nameInput.value.trim() : '';
    if (!name) {
      alert('请输入分组名称');
      return;
    }

    const response = await sendMessage({ action: 'updateGroupName', tabId: currentTabId, groupId, name });
    if (response && response.tab) {
      renderGroups(response.tab);
      await loadCurrentTab();
    } else {
      console.error('更新分组名称失败:', response);
    }
  } catch (error) {
    console.error('保存分组名称失败:', error);
  } finally {
    closeModal();
  }
};

window.deleteGroup = async function(groupId) {
  try {
    const response = await sendMessage({ action: 'getTab', tabId: currentTabId });
    const tab = response.tab;
    if (!tab) return;

    if (tab.groups.length <= 1) {
      alert('至少保留一个分组');
      return;
    }

    if (!confirm('确定要删除此分组吗？分组中的步骤将被移除！')) {
      return;
    }

    const result = await sendMessage({ action: 'deleteGroup', tabId: currentTabId, groupId });
    if (result && result.tab) {
      if (currentGroupId === groupId) {
        currentGroupId = result.tab.groups[0].id;
      }
      renderGroups(result.tab);
      renderSteps(result.tab);
    }
  } catch (error) {
    console.error('删除分组失败:', error);
  }
};

window.editStepDescription = function(stepId) {
  const descElement = document.getElementById(`desc-${stepId}`);
  const inputElement = document.getElementById(`input-${stepId}`);
  if (!descElement || !inputElement) return;

  inputElement.value = descElement.textContent;
  descElement.classList.add('editing');
  inputElement.classList.add('active');
  inputElement.focus();
};

window.saveStepDescription = async function(stepId) {
  try {
    const descElement = document.getElementById(`desc-${stepId}`);
    const inputElement = document.getElementById(`input-${stepId}`);
    if (!descElement || !inputElement) return;

    const newDescription = inputElement.value.trim();
    if (newDescription) {
      const response = await sendMessage({
        action: 'updateStep',
        tabId: currentTabId,
        stepId,
        updates: { description: newDescription }
      });
      if (response && response.tab) {
        descElement.textContent = newDescription;
      }
    }

    descElement.classList.remove('editing');
    inputElement.classList.remove('active');
  } catch (error) {
    console.error('保存步骤说明失败:', error);
  }
};

window.deleteStep = async function(stepId) {
  try {
    if (!confirm('确定要删除此步骤吗？')) {
      return;
    }

    const response = await sendMessage({ action: 'deleteStep', tabId: currentTabId, stepId });
    if (response && response.tab) {
      renderSteps(response.tab);
    }
  } catch (error) {
    console.error('删除步骤失败:', error);
  }
};

window.confirmStartRecording = async function() {
  try {
    const modeRadio = document.querySelector('input[name="recordMode"]:checked');
    const mode = modeRadio ? modeRadio.value : 'new';

    if (mode === 'new') {
      const response = await sendMessage({ action: 'getTab', tabId: currentTabId });
      const tab = response.tab;
      if (!tab) {
        closeModal();
        return;
      }

      if (!confirm('确定要重新录制吗？当前分组中的已有步骤将被清空。')) {
        return;
      }

      const targetGroupId = currentGroupId || tab.groups[0]?.id;
      await sendMessage({ action: 'clearGroupSteps', tabId: currentTabId, groupId: targetGroupId });
    }

    const startResponse = await sendMessage({ action: 'startRecording', tabId: currentTabId });
    if (startResponse && startResponse.error) {
      alert(startResponse.error);
      return;
    }
    closeModal();

    const response = await sendMessage({ action: 'getTab', tabId: currentTabId });
    if (response && response.tab) {
      updateControls(response.tab);
      await loadCurrentTab();
    }
  } catch (error) {
    console.error('开始录制失败:', error);
    closeModal();
  }
};

function generateId() {
  return Date.now().toString(36) + Math.random().toString(36).substr(2);
}

async function startRecording() {
  try {
    if (!currentTabId) {
      await doCreateNewTab();
    }

    const response = await sendMessage({ action: 'getTab', tabId: currentTabId });
    const tab = response.tab;
    if (!tab) return;

    if (tab.isRecording) return;

    showModal('开始录制', `
      <p style="margin-bottom: 12px; color: #666;">请选择录制方式：</p>
      <div class="record-mode-options">
        <label class="record-mode-option">
          <input type="radio" name="recordMode" value="new" checked>
          <span class="option-title">重新录制</span>
          <span class="option-desc">清空当前分组中的步骤</span>
        </label>
        <label class="record-mode-option">
          <input type="radio" name="recordMode" value="continue">
          <span class="option-title">继续录制</span>
          <span class="option-desc">在当前分组追加步骤</span>
        </label>
      </div>
    `, `
      <button class="btn btn-secondary" data-action="closeModal">取消</button>
      <button class="btn btn-primary" data-action="confirmStartRecording">确定</button>
    `);
  } catch (error) {
    console.error('开始录制异常:', error);
  }
}

async function stopRecording() {
  try {
    const response = await sendMessage({ action: 'stopRecording', tabId: currentTabId });
    if (response && response.error) {
      console.error('停止录制失败:', response.error);
    }

    const tabResponse = await sendMessage({ action: 'getTab', tabId: currentTabId });
    if (tabResponse && tabResponse.tab) {
      updateControls(tabResponse.tab);
      renderTabs();
    }
  } catch (error) {
    console.error('停止录制失败:', error);
  }
}

async function clearRecords() {
  try {
    const response = await sendMessage({ action: 'getTab', tabId: currentTabId });
    const tab = response.tab;
    if (!tab) return;

    const targetGroupId = currentGroupId || tab.groups[0]?.id;
    const targetGroup = tab.groups.find(g => g.id === targetGroupId);

    if (!targetGroup || targetGroup.steps.length === 0) {
      alert('当前分组没有步骤可清空');
      return;
    }

    if (!confirm(`确定要清空“${targetGroup.name}”分组的 ${targetGroup.steps.length} 个步骤吗？`)) {
      return;
    }

    await sendMessage({ action: 'clearGroupSteps', tabId: currentTabId, groupId: targetGroupId });
    await loadCurrentTab();
  } catch (error) {
    console.error('清空步骤失败:', error);
  }
}

async function exportRecords() {
  try {
    const response = await sendMessage({ action: 'getTab', tabId: currentTabId });
    const tab = response.tab;
    if (!tab) return;

    let totalSteps = 0;
    for (const group of tab.groups) {
      totalSteps += group.steps.length;
    }

    if (totalSteps === 0) {
      alert('没有可导出的步骤记录');
      return;
    }

    exportBtn.disabled = true;
    exportBtn.textContent = '导出中...';

    try {
      await exportToWord(tab);
    } catch (error) {
      console.error('导出失败:', error);
      alert('导出失败，请重试');
    } finally {
      exportBtn.disabled = false;
      exportBtn.textContent = '导出Word';
    }
  } catch (error) {
    console.error('导出记录异常:', error);
  }
}

async function exportToWord(tab) {
  let exportImageWidth = 680;
  try {
    const stored = await chrome.storage.local.get(['exportImageWidth']);
    if (stored.exportImageWidth && !isNaN(parseInt(stored.exportImageWidth, 10))) {
      exportImageWidth = parseInt(stored.exportImageWidth, 10);
    }
  } catch (error) {
    console.error('读取导出图片宽度失败:', error);
  }

  let htmlContent = `
    <!DOCTYPE html>
    <html xmlns:o='urn:schemas-microsoft-com:office:office' xmlns:w='urn:schemas-microsoft-com:office:word' xmlns='http://www.w3.org/TR/REC-html40'>
    <head>
      <meta charset="UTF-8">
      <style>
        body { font-family: 'Microsoft YaHei', 'SimHei', sans-serif; margin: 20px; font-size: 10.5pt; }
        h1 { mso-outline-level: 1; text-align: center; font-size: 24px; color: #333; margin-bottom: 20px; }
        h2 { mso-outline-level: 2; font-size: 20px; color: #667eea; border-bottom: 2px solid #667eea; padding-bottom: 5px; margin: 30px 0 15px; }
        .meta { text-align: center; color: #666; margin-bottom: 30px; }
        .step-content { margin: 15px 0; padding: 12px; background: #f8f9fa; border-radius: 8px; }
        .step-header-table { width: 100%; border-collapse: collapse; margin-bottom: 10px; }
        .step-index-cell { width: 28px; background: #667eea; color: #fff; text-align: center; vertical-align: middle; font-weight: bold; font-size: 12px; }
        .step-description-cell { vertical-align: middle; font-size: 10.5pt; color: #333; line-height: 1.6; padding-left: 10px; }
        .step-image { width: ${exportImageWidth}px; height: auto; }
      </style>
    </head>
    <body>
      <h1>${escapeHtml(tab.name)}</h1>
      <div class="meta">
        <p>生成时间：${new Date().toLocaleString('zh-CN')}</p>
        <p>创建时间：${new Date(tab.createdAt).toLocaleString('zh-CN')}</p>
      </div>
  `;

  for (const group of tab.groups) {
    htmlContent += `<h2>${escapeHtml(group.name)}</h2>`;
    let groupStepIndex = 1;

    for (const step of group.steps) {
      htmlContent += `
        <div class="step-content">
          <table class="step-header-table">
            <tr>
              <td class="step-index-cell">${groupStepIndex++}</td>
              <td class="step-description-cell">${escapeHtml(step.description)}</td>
            </tr>
          </table>
          <img class="step-image" src="${step.screenshot}" alt="步骤截图" width="${exportImageWidth}">
        </div>
      `;
    }
  }

  htmlContent += `
    </body>
    </html>
  `;

  const blob = htmlDocx.asBlob(htmlContent);
  downloadBlob(blob, `${tab.name}_操作记录_${new Date().toLocaleDateString('zh-CN').replace(/\//g, '-')}.docx`);
}

function downloadBlob(blob, filename) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

function bindEvents() {
  if (addTabBtn) addTabBtn.addEventListener('click', doCreateNewTab);
  if (addGroupBtn) addGroupBtn.addEventListener('click', addGroup);
  if (startBtn) startBtn.addEventListener('click', startRecording);
  if (stopBtn) stopBtn.addEventListener('click', stopRecording);
  if (clearBtn) clearBtn.addEventListener('click', clearRecords);
  if (exportBtn) exportBtn.addEventListener('click', exportRecords);

  if (modalOverlay) {
    modalOverlay.addEventListener('click', (e) => {
      if (e.target === modalOverlay) {
        closeModal();
      }
    });
  }

  if (tabsSelect) {
    tabsSelect.addEventListener('change', (e) => {
      selectTab(e.target.value);
    });
  }

  if (editTabBtn) {
    editTabBtn.addEventListener('click', () => {
      if (currentTabId) editTabName(currentTabId);
    });
  }

  if (deleteTabBtn) {
    deleteTabBtn.addEventListener('click', () => {
      if (currentTabId) deleteTab(currentTabId);
    });
  }

  if (groupsList) {
    groupsList.addEventListener('click', (e) => {
      const target = e.target.closest('[data-action], .group-item');
      if (!target) return;
      if (target.dataset.action === 'editGroupName') {
        e.stopPropagation();
        editGroupName(target.dataset.groupId);
      } else if (target.dataset.action === 'deleteGroup') {
        e.stopPropagation();
        deleteGroup(target.dataset.groupId);
      } else if (target.classList.contains('group-item')) {
        selectGroup(target.dataset.groupId);
      }
    });
  }

  if (stepsContainer) {
    stepsContainer.addEventListener('click', (e) => {
      const target = e.target.closest('[data-action]');
      if (!target) return;
      if (target.dataset.action === 'editStep') {
        editStepDescription(target.dataset.stepId);
      } else if (target.dataset.action === 'deleteStep') {
        deleteStep(target.dataset.stepId);
      }
    });

    stepsContainer.addEventListener('keydown', (e) => {
      if (e.target.classList.contains('step-description-input') && e.key === 'Enter' && e.ctrlKey) {
        const stepId = e.target.id.replace('input-', '');
        saveStepDescription(stepId);
      }
    });

    stepsContainer.addEventListener('blur', (e) => {
      if (e.target.classList.contains('step-description-input')) {
        const stepId = e.target.id.replace('input-', '');
        saveStepDescription(stepId);
      }
    }, true);
  }

  if (modalFooter || modalBody || modalOverlay) {
    const modalContainer = modalOverlay || document;
    modalContainer.addEventListener('click', (e) => {
      const target = e.target.closest('[data-action]');
      if (!target) return;
      if (target.dataset.action === 'closeModal') {
        closeModal();
      } else if (target.dataset.action === 'saveTabName') {
        saveTabName(target.dataset.tabId);
      } else if (target.dataset.action === 'saveGroupName') {
        saveGroupName(target.dataset.groupId);
      } else if (target.dataset.action === 'saveNewGroup') {
        saveNewGroup();
      } else if (target.dataset.action === 'confirmStartRecording') {
        confirmStartRecording();
      } else if (target.dataset.action === 'saveWebdavConfig') {
        saveWebdavConfig();
      } else if (target.dataset.action === 'testWebdavConfig') {
        testWebdavConfig();
      } else if (target.dataset.action === 'saveScreenshotSettings') {
        saveScreenshotSettings();
      } else if (target.dataset.action === 'saveExportSettings') {
        saveExportSettings();
      } else if (target.dataset.action === 'uploadWebdav') {
        uploadWebdav();
      } else if (target.dataset.action === 'listWebdavFiles') {
        listWebdavFiles();
      } else if (target.dataset.action === 'downloadWebdav') {
        downloadWebdav();
      } else if (target.dataset.action === 'deleteWebdavFile') {
        deleteWebdavFile(parseInt(target.dataset.index));
      }
    });
  }

  if (settingsBtn) {
    settingsBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      if (settingsDropdown) {
        settingsDropdown.classList.toggle('hidden');
      }
    });
  }

  if (settingsDropdown) {
    settingsDropdown.addEventListener('click', (e) => {
      e.stopPropagation();
      const target = e.target.closest('[data-action]');
      if (!target) return;
      const action = target.dataset.action;
      if (action === 'openWebdavSettings') {
        openWebdavSettings();
      } else if (action === 'openWebdavUpload') {
        openWebdavUpload();
      } else if (action === 'openWebdavDownload') {
        openWebdavDownload();
      } else if (action === 'openScreenshotSettings') {
        openScreenshotSettings();
      } else if (action === 'openExportSettings') {
        openExportSettings();
      } else if (action === 'clearLocalCache') {
        clearLocalCache();
      }
      settingsDropdown.classList.add('hidden');
    });
  }

  document.addEventListener('click', () => {
    if (settingsDropdown) {
      settingsDropdown.classList.add('hidden');
    }
  });
}

function init() {
  initElements();
  loadWebdavConfig();
  bindEvents();
  loadTabs();

  setInterval(async () => {
    if (isRecording && currentTabId) {
      try {
        const response = await sendMessage({ action: 'getTab', tabId: currentTabId });
        if (response && response.tab) {
          renderSteps(response.tab);
        }
      } catch (error) {
        console.error('轮询更新步骤失败:', error);
      }
    }
  }, 2000);
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', init);
} else {
  init();
}

async function loadWebdavConfig() {
  try {
    const config = await chrome.storage.local.get(['webdavUrl', 'webdavUsername', 'webdavPassword', 'webdavPath']);
    webdavConfig = {
      url: config.webdavUrl || '',
      username: config.webdavUsername || '',
      password: config.webdavPassword || '',
      path: config.webdavPath || '/SmartSOP/'
    };
  } catch (error) {
    console.error('加载 WebDAV 配置失败:', error);
  }
}

function openWebdavSettings() {
  showModal('WebDAV 设置', `
    <div class="webdav-form">
      <label>服务器地址</label>
      <input type="text" id="webdavUrl" value="${escapeHtml(webdavConfig.url)}" placeholder="https://dav.jianguoyun.com/dav/">
      <div class="hint">例如坚果云：https://dav.jianguoyun.com/dav/</div>

      <label>用户名</label>
      <input type="text" id="webdavUsername" value="${escapeHtml(webdavConfig.username)}" placeholder="邮箱或用户名">

      <label>密码 / 应用密码</label>
      <input type="password" id="webdavPassword" value="${escapeHtml(webdavConfig.password)}" placeholder="密码">
      <div class="hint">坚果云请使用第三方应用授权密码</div>

      <label>远程目录</label>
      <input type="text" id="webdavPath" value="${escapeHtml(webdavConfig.path)}" placeholder="/SmartSOP/">

      <div id="webdavStatus"></div>
    </div>
  `, `
    <button class="btn btn-secondary" data-action="closeModal">取消</button>
    <button class="btn btn-primary" data-action="testWebdavConfig">测试连接</button>
    <button class="btn btn-success" data-action="saveWebdavConfig">保存</button>
  `);
}

function readWebdavForm() {
  return {
    url: document.getElementById('webdavUrl').value.trim(),
    username: document.getElementById('webdavUsername').value.trim(),
    password: document.getElementById('webdavPassword').value,
    path: document.getElementById('webdavPath').value.trim() || '/SmartSOP/'
  };
}

function showWebdavStatus(message, isError = false) {
  const statusEl = document.getElementById('webdavStatus');
  if (!statusEl) return;
  statusEl.textContent = message;
  statusEl.className = 'webdav-status ' + (isError ? 'error' : 'success');
}

async function testWebdavConfig() {
  const config = readWebdavForm();
  if (!config.url || !config.username || !config.password) {
    showWebdavStatus('请填写完整的 WebDAV 参数', true);
    return;
  }
  showWebdavStatus('正在测试连接...');
  try {
    const response = await sendMessage({ action: 'webdavTest', config });
    if (response.success) {
      showWebdavStatus('连接成功');
    } else {
      showWebdavStatus('连接失败：' + (response.error || '未知错误'), true);
    }
  } catch (error) {
    showWebdavStatus('连接异常：' + error.message, true);
  }
}

async function saveWebdavConfig() {
  const config = readWebdavForm();
  if (!config.url || !config.username || !config.password) {
    showWebdavStatus('请填写完整的 WebDAV 参数', true);
    return;
  }
  try {
    await chrome.storage.local.set({
      webdavUrl: config.url,
      webdavUsername: config.username,
      webdavPassword: config.password,
      webdavPath: config.path
    });
    webdavConfig = config;
    showWebdavStatus('保存成功');
    setTimeout(closeModal, 500);
  } catch (error) {
    showWebdavStatus('保存失败：' + error.message, true);
  }
}

async function openScreenshotSettings() {
  let mode = 'intercept';
  let delay = 100;
  try {
    const stored = await chrome.storage.local.get(['screenshotMode']);
    if (stored.screenshotMode) {
      mode = stored.screenshotMode.mode || 'intercept';
      delay = stored.screenshotMode.delay || 100;
    }
  } catch (error) {
    console.error('加载截图设置失败:', error);
  }

  showModal('截图设置', `
    <div class="screenshot-settings-form">
      <label class="screenshot-option ${mode === 'intercept' ? 'active' : ''}">
        <input type="radio" name="screenshotMode" value="intercept" ${mode === 'intercept' ? 'checked' : ''}>
        <div class="screenshot-option-content">
          <div class="screenshot-option-title">拦截回放模式（推荐）</div>
          <div class="screenshot-option-desc">点击后先截图，再让页面执行跳转，确保不截到下一页</div>
        </div>
      </label>
      <label class="screenshot-option ${mode === 'delay' ? 'active' : ''}">
        <input type="radio" name="screenshotMode" value="delay" ${mode === 'delay' ? 'checked' : ''}>
        <div class="screenshot-option-content">
          <div class="screenshot-option-title">延迟截图模式</div>
          <div class="screenshot-option-desc">点击后等待指定毫秒再截图，页面跳转快时可能截不到</div>
        </div>
      </label>
      <div class="screenshot-delay-row">
        <label>延迟时间（毫秒）</label>
        <input type="number" id="screenshotDelay" value="${delay}" min="0" max="5000" step="10">
      </div>
      <div id="screenshotSettingsStatus"></div>
    </div>
  `, `
    <button class="btn btn-secondary" data-action="closeModal">取消</button>
    <button class="btn btn-success" data-action="saveScreenshotSettings">保存</button>
  `);

  // 选项卡切换样式
  const radios = document.querySelectorAll('input[name="screenshotMode"]');
  radios.forEach(radio => {
    radio.addEventListener('change', () => {
      document.querySelectorAll('.screenshot-option').forEach(option => {
        option.classList.remove('active');
      });
      radio.closest('.screenshot-option').classList.add('active');
    });
  });
}

function showScreenshotSettingsStatus(message, isError = false) {
  const statusEl = document.getElementById('screenshotSettingsStatus');
  if (!statusEl) return;
  statusEl.textContent = message;
  statusEl.className = 'webdav-status ' + (isError ? 'error' : 'success');
}

async function saveScreenshotSettings() {
  const checkedRadio = document.querySelector('input[name="screenshotMode"]:checked');
  const mode = checkedRadio ? checkedRadio.value : 'intercept';
  const delayInput = document.getElementById('screenshotDelay');
  const delay = parseInt(delayInput ? delayInput.value : '100', 10) || 100;

  try {
    await chrome.storage.local.set({
      screenshotMode: { mode, delay }
    });
    showScreenshotSettingsStatus('保存成功');
    setTimeout(closeModal, 500);
  } catch (error) {
    showScreenshotSettingsStatus('保存失败：' + error.message, true);
  }
}

async function openExportSettings() {
  let exportImageWidth = 680;
  try {
    const stored = await chrome.storage.local.get(['exportImageWidth']);
    if (stored.exportImageWidth && !isNaN(parseInt(stored.exportImageWidth, 10))) {
      exportImageWidth = parseInt(stored.exportImageWidth, 10);
    }
  } catch (error) {
    console.error('加载导出配置失败:', error);
  }

  showModal('导出配置', `
    <div class="export-settings-form">
      <label for="exportImageWidth">Word 导出图片宽度（像素）</label>
      <input type="number" id="exportImageWidth" value="${exportImageWidth}" min="100" max="2000" step="10">
      <div class="hint">默认 680px，数值越大 Word 中图片越宽。A4 页面内容宽度约 680-720px。</div>
      <div id="exportSettingsStatus"></div>
    </div>
  `, `
    <button class="btn btn-secondary" data-action="closeModal">取消</button>
    <button class="btn btn-success" data-action="saveExportSettings">保存</button>
  `);
}

function showExportSettingsStatus(message, isError = false) {
  const statusEl = document.getElementById('exportSettingsStatus');
  if (!statusEl) return;
  statusEl.textContent = message;
  statusEl.className = 'webdav-status ' + (isError ? 'error' : 'success');
}

async function saveExportSettings() {
  const widthInput = document.getElementById('exportImageWidth');
  const width = parseInt(widthInput ? widthInput.value : '680', 10) || 680;

  if (width < 100 || width > 2000) {
    showExportSettingsStatus('请输入 100-2000 之间的数值', true);
    return;
  }

  try {
    await chrome.storage.local.set({
      exportImageWidth: width
    });
    showExportSettingsStatus('保存成功');
    setTimeout(closeModal, 500);
  } catch (error) {
    showExportSettingsStatus('保存失败：' + error.message, true);
  }
}

function openWebdavUpload() {
  if (!webdavConfig.url) {
    alert('请先配置 WebDAV');
    openWebdavSettings();
    return;
  }

  const items = tabs.map(tab => `
    <div class="webdav-list-item">
      <input type="checkbox" id="upload-${tab.id}" value="${tab.id}" checked>
      <div class="webdav-file-info">
        <label for="upload-${tab.id}" class="webdav-file-name">${escapeHtml(tab.name)}</label>
      </div>
    </div>
  `).join('');

  showModal('上传记录到 WebDAV', `
    <div class="webdav-list">
      ${items || '<p style="color:#999;text-align:center;padding:10px;">暂无记录</p>'}
    </div>
    <div id="webdavStatus"></div>
  `, `
    <button class="btn btn-secondary" data-action="closeModal">取消</button>
    <button class="btn btn-success" data-action="uploadWebdav">开始上传</button>
  `);
}

async function uploadWebdav() {
  const checkboxes = document.querySelectorAll('.webdav-list-item input[type="checkbox"]:checked');
  const selectedIds = Array.from(checkboxes).map(cb => cb.value);
  if (selectedIds.length === 0) {
    showWebdavStatus('请至少选择一条记录', true);
    return;
  }

  showWebdavStatus('正在上传...');
  try {
    const response = await sendMessage({ action: 'webdavUpload', config: webdavConfig, tabIds: selectedIds });
    if (response.success) {
      showWebdavStatus(`上传成功：${response.uploaded.length} 条`);
      setTimeout(closeModal, 800);
    } else {
      showWebdavStatus('上传失败：' + (response.error || '未知错误'), true);
    }
  } catch (error) {
    showWebdavStatus('上传异常：' + error.message, true);
  }
}

function openWebdavDownload() {
  if (!webdavConfig.url) {
    alert('请先配置 WebDAV');
    openWebdavSettings();
    return;
  }

  showModal('从 WebDAV 下载记录', `
    <div id="webdavFileList" class="webdav-list">
      <p style="color:#999;text-align:center;padding:10px;">点击“获取列表”加载远程记录</p>
    </div>
    <div id="webdavStatus"></div>
  `, `
    <button class="btn btn-secondary" data-action="closeModal">取消</button>
    <button class="btn btn-primary" data-action="listWebdavFiles">获取列表</button>
    <button class="btn btn-success" data-action="downloadWebdav">下载选中</button>
  `);
}

let remoteFiles = [];

async function listWebdavFiles() {
  showWebdavStatus('正在获取列表...');
  try {
    const response = await sendMessage({ action: 'webdavList', config: webdavConfig });
    if (response.success) {
      remoteFiles = response.files || [];
      const listEl = document.getElementById('webdavFileList');
      if (remoteFiles.length === 0) {
        listEl.innerHTML = '<p style="color:#999;text-align:center;padding:10px;">远程暂无记录</p>';
      } else {
        listEl.innerHTML = remoteFiles.map((file, index) => `
          <div class="webdav-list-item">
            <input type="checkbox" id="download-${index}" value="${index}">
            <div class="webdav-file-info">
              <label for="download-${index}" class="webdav-file-name" title="${escapeHtml(file.name)}">${escapeHtml(file.name)}</label>
              ${file.modifiedAt ? `<span class="webdav-file-time">${escapeHtml(formatWebdavDate(file.modifiedAt))}</span>` : ''}
            </div>
            <button class="webdav-file-delete" data-action="deleteWebdavFile" data-index="${index}" title="删除">×</button>
          </div>
        `).join('');
      }
      showWebdavStatus(`共 ${remoteFiles.length} 条远程记录`);
    } else {
      showWebdavStatus('获取列表失败：' + (response.error || '未知错误'), true);
    }
  } catch (error) {
    showWebdavStatus('获取列表异常：' + error.message, true);
  }
}

async function downloadWebdav() {
  const checkboxes = document.querySelectorAll('#webdavFileList input[type="checkbox"]:checked');
  const selectedIndexes = Array.from(checkboxes).map(cb => parseInt(cb.value));
  if (selectedIndexes.length === 0) {
    showWebdavStatus('请至少选择一条远程记录', true);
    return;
  }

  const selectedFiles = selectedIndexes.map(i => remoteFiles[i]).filter(Boolean);
  showWebdavStatus('正在下载...');
  try {
    const response = await sendMessage({ action: 'webdavDownload', config: webdavConfig, files: selectedFiles });
    if (response.success) {
      await loadTabs();
      showWebdavStatus(`下载成功：${response.downloaded.length} 条`);
      setTimeout(closeModal, 800);
    } else {
      showWebdavStatus('下载失败：' + (response.error || '未知错误'), true);
    }
  } catch (error) {
    showWebdavStatus('下载异常：' + error.message, true);
  }
}

async function deleteWebdavFile(index) {
  const file = remoteFiles[index];
  if (!file) return;

  if (!confirm(`确定要删除远程文件“${file.name}”吗？删除后无法恢复。`)) {
    return;
  }

  showWebdavStatus('正在删除...');
  try {
    const response = await sendMessage({ action: 'webdavDelete', config: webdavConfig, fileHref: file.href });
    if (response.success) {
      remoteFiles.splice(index, 1);
      const listEl = document.getElementById('webdavFileList');
      if (remoteFiles.length === 0) {
        listEl.innerHTML = '<p style="color:#999;text-align:center;padding:10px;">远程暂无记录</p>';
      } else {
        listWebdavFiles();
      }
      showWebdavStatus(`删除成功，共 ${remoteFiles.length} 条远程记录`);
    } else {
      showWebdavStatus('删除失败：' + (response.error || '未知错误'), true);
    }
  } catch (error) {
    showWebdavStatus('删除异常：' + error.message, true);
  }
}

async function clearLocalCache() {
  const firstConfirm = confirm('确定要清除所有本地记录吗？此操作会删除 IndexedDB 中的所有数据（包括截图），且无法恢复。');
  if (!firstConfirm) return;

  const secondConfirm = confirm('再次确认：本地数据删除后无法恢复，是否继续？');
  if (!secondConfirm) return;

  try {
    const response = await sendMessage({ action: 'clearAllTabs' });
    if (response.success) {
      tabs = [];
      currentTabId = null;
      currentGroupId = null;
      await loadTabs();
      alert('本地缓存已清除');
    } else {
      alert('清除失败：' + (response.error || '未知错误'));
    }
  } catch (error) {
    alert('清除异常：' + error.message);
  }
}
