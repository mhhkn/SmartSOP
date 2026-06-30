const DB_NAME = 'SmartSOPDB';
const DB_VERSION = 1;

class Database {
  constructor() {
    this.db = null;
  }

  async open() {
    return new Promise((resolve, reject) => {
      const request = indexedDB.open(DB_NAME, DB_VERSION);

      request.onerror = () => reject(request.error);

      request.onsuccess = () => {
        this.db = request.result;
        resolve(this.db);
      };

      request.onupgradeneeded = (event) => {
        const db = event.target.result;
        if (!db.objectStoreNames.contains('tabs')) {
          const store = db.createObjectStore('tabs', { keyPath: 'id' });
          store.createIndex('createdAt', 'createdAt', { unique: false });
        }
      };
    });
  }

  async saveTab(tab) {
    await this.ensureOpen();
    return new Promise((resolve, reject) => {
      const transaction = this.db.transaction(['tabs'], 'readwrite');
      const store = transaction.objectStore('tabs');
      const request = store.put(tab);
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
  }

  async getTab(id) {
    await this.ensureOpen();
    return new Promise((resolve, reject) => {
      const transaction = this.db.transaction(['tabs'], 'readonly');
      const store = transaction.objectStore('tabs');
      const request = store.get(id);
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
  }

  async getAllTabs() {
    await this.ensureOpen();
    return new Promise((resolve, reject) => {
      const transaction = this.db.transaction(['tabs'], 'readonly');
      const store = transaction.objectStore('tabs');
      const request = store.getAll();
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
  }

  async deleteTab(id) {
    await this.ensureOpen();
    return new Promise((resolve, reject) => {
      const transaction = this.db.transaction(['tabs'], 'readwrite');
      const store = transaction.objectStore('tabs');
      const request = store.delete(id);
      request.onsuccess = () => resolve();
      request.onerror = () => reject(request.error);
    });
  }

  async ensureOpen() {
    if (!this.db) {
      await this.open();
    }
  }
}

const db = new Database();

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

async function addStepToTab(tabId, step) {
  const tab = await db.getTab(tabId);
  if (!tab) return null;

  let targetGroup = tab.groups.find(g => g.id === tab.currentGroupId);
  if (!targetGroup) {
    targetGroup = tab.groups[0];
  }

  step.groupId = targetGroup.id;
  targetGroup.steps.push(step);
  
  tab.updatedAt = Date.now();
  await db.saveTab(tab);
  return tab;
}

async function updateStep(tabId, stepId, updates) {
  const tab = await db.getTab(tabId);
  if (!tab) return null;

  for (const group of tab.groups) {
    const step = group.steps.find(s => s.id === stepId);
    if (step) {
      Object.assign(step, updates);
      tab.updatedAt = Date.now();
      await db.saveTab(tab);
      return tab;
    }
  }
  return null;
}

async function deleteStep(tabId, stepId) {
  const tab = await db.getTab(tabId);
  if (!tab) return null;

  for (const group of tab.groups) {
    const index = group.steps.findIndex(s => s.id === stepId);
    if (index !== -1) {
      group.steps.splice(index, 1);
      tab.updatedAt = Date.now();
      await db.saveTab(tab);
      return tab;
    }
  }
  return null;
}

async function addGroup(tabId, name) {
  const tab = await db.getTab(tabId);
  if (!tab) return null;

  const newGroup = {
    id: generateId(),
    name,
    steps: []
  };
  tab.groups.push(newGroup);
  tab.updatedAt = Date.now();
  await db.saveTab(tab);
  return tab;
}

async function updateGroupName(tabId, groupId, name) {
  const tab = await db.getTab(tabId);
  if (!tab) return null;

  const group = tab.groups.find(g => g.id === groupId);
  if (group) {
    group.name = name;
    tab.updatedAt = Date.now();
    await db.saveTab(tab);
  }
  return tab;
}

async function deleteGroup(tabId, groupId) {
  const tab = await db.getTab(tabId);
  if (!tab) return null;

  const index = tab.groups.findIndex(g => g.id === groupId);
  if (index !== -1) {
    if (tab.groups.length === 1) {
      throw new Error('至少保留一个分组');
    }
    tab.groups.splice(index, 1);
    tab.updatedAt = Date.now();
    await db.saveTab(tab);
  }
  return tab;
}

async function moveStepToGroup(tabId, stepId, targetGroupId) {
  const tab = await db.getTab(tabId);
  if (!tab) return null;

  let step = null;
  let sourceGroup = null;

  for (const group of tab.groups) {
    const index = group.steps.findIndex(s => s.id === stepId);
    if (index !== -1) {
      step = group.steps.splice(index, 1)[0];
      sourceGroup = group;
      break;
    }
  }

  if (step) {
    const targetGroup = tab.groups.find(g => g.id === targetGroupId);
    if (targetGroup) {
      step.groupId = targetGroupId;
      targetGroup.steps.push(step);
      tab.updatedAt = Date.now();
      await db.saveTab(tab);
    }
  }
  return tab;
}

async function updateTabName(tabId, name) {
  const tab = await db.getTab(tabId);
  if (!tab) return null;

  tab.name = name;
  tab.updatedAt = Date.now();
  await db.saveTab(tab);
  return tab;
}

async function setTabRecording(tabId, isRecording) {
  const tab = await db.getTab(tabId);
  if (!tab) return null;

  tab.isRecording = isRecording;
  tab.updatedAt = Date.now();
  await db.saveTab(tab);
  return tab;
}

async function setCurrentGroup(tabId, groupId) {
  const tab = await db.getTab(tabId);
  if (!tab) return null;

  tab.currentGroupId = groupId;
  tab.updatedAt = Date.now();
  await db.saveTab(tab);
  return tab;
}

export {
  db,
  generateId,
  createNewTab,
  addStepToTab,
  updateStep,
  deleteStep,
  addGroup,
  updateGroupName,
  deleteGroup,
  moveStepToGroup,
  updateTabName,
  setTabRecording,
  setCurrentGroup
};