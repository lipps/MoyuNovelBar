// 摸鱼小说栏 - 后台脚本
chrome.runtime.onInstalled.addListener(() => {
  console.log('摸鱼小说栏插件已安装');
  
  // 设置默认配置
  chrome.storage.sync.set({
    isActive: false,
    currentNovel: '三体',
    scrollSpeed: 3000
  });
});

// 监听来自内容脚本的消息
chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
  if (request.action === 'contentScriptReady') {
    console.log('内容脚本已准备就绪', sender.tab?.id);
    sendResponse({ success: true });
  }
});

// 监听标签页更新，确保内容脚本正常工作
chrome.tabs.onUpdated.addListener((tabId, changeInfo, tab) => {
  if (changeInfo.status === 'complete' && tab.url && 
      !tab.url.startsWith('chrome://') && 
      !tab.url.startsWith('chrome-extension://') && 
      !tab.url.startsWith('edge://')) {
    
    // 检查是否需要重新激活摸鱼模式
    chrome.storage.sync.get(['isActive'], (result) => {
      if (result.isActive) {
        // 延迟一下确保页面完全加载
        setTimeout(() => {
          chrome.tabs.sendMessage(tabId, { action: 'getStatus' }).then((response) => {
            if (!response || !response.success) {
              // 内容脚本可能未加载，尝试重新激活
              chrome.tabs.sendMessage(tabId, { action: 'toggle' }).catch(() => {
                console.log('无法在标签页激活摸鱼模式:', tabId);
              });
            }
          }).catch(() => {
            console.log('内容脚本未响应:', tabId);
          });
        }, 1500);
      }
    });
  }
});

// 处理插件图标点击 - 快速切换功能
chrome.action.onClicked.addListener(async (tab) => {
  // 检查是否是特殊页面
  if (tab.url.startsWith('chrome://') || tab.url.startsWith('chrome-extension://') || tab.url.startsWith('edge://')) {
    return;
  }

  try {
    const result = await chrome.storage.sync.get(['isActive']);
    const newState = !result.isActive;
    
    // 更新存储状态
    await chrome.storage.sync.set({ isActive: newState });
    
    // 发送切换消息
    try {
      await chrome.tabs.sendMessage(tab.id, { action: 'toggle' });
    } catch (error) {
      // 如果内容脚本未加载，尝试注入
      if (newState) {
        try {
          await chrome.scripting.executeScript({
            target: { tabId: tab.id },
            files: ['content.js']
          });
          
          // 等待一下再发送消息
          setTimeout(async () => {
            try {
              await chrome.tabs.sendMessage(tab.id, { action: 'toggle' });
            } catch (retryError) {
              console.error('快速切换失败:', retryError);
            }
          }, 500);
        } catch (injectError) {
          console.error('注入脚本失败:', injectError);
        }
      }
    }
  } catch (error) {
    console.error('快速切换处理失败:', error);
  }
});