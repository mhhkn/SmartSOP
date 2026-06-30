document.addEventListener('DOMContentLoaded', () => {
  const openSidePanelBtn = document.getElementById('openSidePanelBtn');
  
  openSidePanelBtn.addEventListener('click', async () => {
    try {
      await chrome.sidePanel.open({ windowId: (await chrome.windows.getCurrent()).id });
    } catch (error) {
      console.error('打开侧边栏失败:', error);
      alert('无法打开侧边栏，请确保您使用的是Edge浏览器（版本114+）');
    }
  });
});