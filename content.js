// 摸鱼小说栏 - 内容脚本
class MoyuNovelBar {
  constructor() {
    this.isActive = false;
    this.currentNovel = '';
    this.currentChapter = 0;
    this.currentSentence = 0;
    this.scrollSpeed = 3000; // 3秒切换一句
    this.originalNavs = new Map();
    this.intervalId = null;
    this.novels = {
      '三体': [
        '文明的毁灭与重生，在宇宙中不过是一个普通的现象。',
        '给岁月以文明，而不是给文明以岁月。',
        '弱小和无知不是生存的障碍，傲慢才是。',
        '我们都是阴沟里的虫子，但总还是得有人仰望星空。',
        '死神永生，但生命更加永恒。'
      ],
      '流浪地球': [
        '太阳即将毁灭，人类开始了流浪之旅。',
        '希望是这个时代像钻石一样珍贵的东西。',
        '无论最终结果将人类历史导向何处，我们选择希望。',
        '前进！前进！不择手段地前进！',
        '地球，我的流浪地球。'
      ],
      '平凡的世界': [
        '人生就是永不休止的奋斗！',
        '只有在无比沉重的劳动中，人才活得更为充实。',
        '生活不能等待别人来安排，要自己去争取和奋斗。',
        '人们宁愿去关心一个蹩脚电影演员的吃喝拉撒和鸡毛蒜皮。',
        '命运总是不如人愿，但往往是在无数的痛苦中，在重重的矛盾和艰辛中，才使人成熟起来。'
      ]
    };
    
    this.init();
  }

  async init() {
    try {
      // 从存储中获取设置和自定义小说
      const result = await chrome.storage.sync.get(['isActive', 'currentNovel', 'scrollSpeed', 'customNovels']);
      this.isActive = result.isActive || false;
      this.currentNovel = result.currentNovel || '三体';
      this.scrollSpeed = result.scrollSpeed || 3000;
      
      // 合并自定义小说
      const customNovels = result.customNovels || {};
      this.novels = { ...this.novels, ...customNovels };

      console.log('摸鱼小说栏：初始化完成', { isActive: this.isActive, novel: this.currentNovel, totalNovels: Object.keys(this.novels).length });

      if (this.isActive) {
        setTimeout(() => this.startNovelMode(), 500);
      }

      // 监听来自popup的消息
      chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
        console.log('摸鱼小说栏：收到消息', request);
        
        try {
          if (request.action === 'toggle') {
            this.toggle();
          } else if (request.action === 'setNovel') {
            this.setNovel(request.novel);
          } else if (request.action === 'setSpeed') {
            this.setSpeed(request.speed);
          } else if (request.action === 'getStatus') {
            sendResponse({ success: true, isActive: this.isActive });
            return;
          }
          sendResponse({ success: true });
        } catch (error) {
          console.error('摸鱼小说栏：处理消息时出错', error);
          sendResponse({ success: false, error: error.message });
        }
      });

      // 通知后台脚本内容脚本已加载
      chrome.runtime.sendMessage({ action: 'contentScriptReady' }).catch(() => {
        // 忽略错误，后台脚本可能还未准备好
      });

    } catch (error) {
      console.error('摸鱼小说栏：初始化失败', error);
    }
  }

  findNavigationElements() {
    const selectors = [
      'nav',
      '.nav',
      '.navbar',
      '.navigation',
      '.menu',
      '.header-nav',
      '.main-nav',
      '.top-nav',
      '[role="navigation"]',
      'ul.nav',
      '.nav-list'
    ];

    const navElements = [];
    
    selectors.forEach(selector => {
      const elements = document.querySelectorAll(selector);
      elements.forEach(el => {
        // 检查元素是否可见且包含导航链接
        if (this.isVisibleNav(el)) {
          navElements.push(el);
        }
      });
    });

    return navElements;
  }

  isVisibleNav(element) {
    const rect = element.getBoundingClientRect();
    const style = window.getComputedStyle(element);
    
    // 检查元素是否可见
    if (rect.width === 0 || rect.height === 0 || 
        style.display === 'none' || 
        style.visibility === 'hidden' ||
        style.opacity === '0') {
      return false;
    }

    // 检查是否包含导航链接
    const links = element.querySelectorAll('a');
    return links.length > 0;
  }

  startNovelMode() {
    const navElements = this.findNavigationElements();
    
    if (navElements.length === 0) {
      console.log('摸鱼小说栏：未找到合适的导航栏');
      return;
    }

    // 保存原始导航内容
    navElements.forEach((nav, index) => {
      if (!this.originalNavs.has(nav)) {
        this.originalNavs.set(nav, nav.innerHTML);
      }
      this.replaceNavContent(nav, index);
    });

    this.startScrolling();
    this.isActive = true;
    this.saveSettings();
  }

  replaceNavContent(nav, index) {
    const novelSentences = this.novels[this.currentNovel];
    const sentence = novelSentences[this.currentSentence % novelSentences.length];
    
    // 创建小说显示容器
    const novelContainer = document.createElement('div');
    novelContainer.className = 'moyu-novel-container';
    novelContainer.innerHTML = `
      <span class="moyu-novel-text">${sentence}</span>
      <span class="moyu-novel-info">《${this.currentNovel}》</span>
    `;
    
    nav.innerHTML = '';
    nav.appendChild(novelContainer);
  }

  startScrolling() {
    if (this.intervalId) {
      clearInterval(this.intervalId);
    }

    this.intervalId = setInterval(() => {
      this.currentSentence++;
      const navElements = this.findNavigationElements();
      navElements.forEach((nav, index) => {
        if (this.originalNavs.has(nav)) {
          this.replaceNavContent(nav, index);
        }
      });
    }, this.scrollSpeed);
  }

  stopNovelMode() {
    if (this.intervalId) {
      clearInterval(this.intervalId);
      this.intervalId = null;
    }

    // 恢复原始导航内容
    this.originalNavs.forEach((originalContent, nav) => {
      if (document.contains(nav)) {
        nav.innerHTML = originalContent;
      }
    });

    this.isActive = false;
    this.saveSettings();
  }

  toggle() {
    if (this.isActive) {
      this.stopNovelMode();
    } else {
      this.startNovelMode();
    }
  }

  async setNovel(novel) {
    // 重新加载自定义小说以确保最新数据
    const result = await chrome.storage.sync.get(['customNovels']);
    const customNovels = result.customNovels || {};
    this.novels = {
      '三体': [
        '文明的毁灭与重生，在宇宙中不过是一个普通的现象。',
        '给岁月以文明，而不是给文明以岁月。',
        '弱小和无知不是生存的障碍，傲慢才是。',
        '我们都是阴沟里的虫子，但总还是得有人仰望星空。',
        '死神永生，但生命更加永恒。'
      ],
      '流浪地球': [
        '太阳即将毁灭，人类开始了流浪之旅。',
        '希望是这个时代像钻石一样珍贵的东西。',
        '无论最终结果将人类历史导向何处，我们选择希望。',
        '前进！前进！不择手段地前进！',
        '地球，我的流浪地球。'
      ],
      '平凡的世界': [
        '人生就是永不休止的奋斗！',
        '只有在无比沉重的劳动中，人才活得更为充实。',
        '生活不能等待别人来安排，要自己去争取和奋斗。',
        '人们宁愿去关心一个蹩脚电影演员的吃喝拉撒和鸡毛蒜皮。',
        '命运总是不如人愿，但往往是在无数的痛苦中，在重重的矛盾和艰辛中，才使人成熟起来。'
      ],
      ...customNovels
    };
    
    this.currentNovel = novel;
    this.currentSentence = 0;
    this.saveSettings();
    
    if (this.isActive) {
      // 重新开始显示新小说
      this.startScrolling();
    }
  }

  setSpeed(speed) {
    this.scrollSpeed = speed;
    this.saveSettings();
    
    if (this.isActive) {
      this.startScrolling();
    }
  }

  saveSettings() {
    chrome.storage.sync.set({
      isActive: this.isActive,
      currentNovel: this.currentNovel,
      scrollSpeed: this.scrollSpeed
    });
  }
}

// 页面加载完成后初始化
if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', () => {
    new MoyuNovelBar();
  });
} else {
  new MoyuNovelBar();
}