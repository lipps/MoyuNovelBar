// 摸鱼小说栏 - 弹窗脚本
document.addEventListener('DOMContentLoaded', async () => {
  const toggleSwitch = document.getElementById('toggleSwitch');
  const novelSelect = document.getElementById('novelSelect');
  const speedRange = document.getElementById('speedRange');
  const speedDisplay = document.getElementById('speedDisplay');
  const status = document.getElementById('status');
  const manageNovelsBtn = document.getElementById('manageNovels');
  const novelModal = document.getElementById('novelModal');
  const closeModal = document.querySelector('.close');

  // 加载保存的设置和自定义小说
  const result = await chrome.storage.sync.get(['isActive', 'currentNovel', 'scrollSpeed', 'customNovels']);
  const customNovels = result.customNovels || {};
  
  toggleSwitch.checked = result.isActive || false;
  speedRange.value = result.scrollSpeed || 3000;
  
  // 初始化小说选择器
  await initNovelSelect(result.currentNovel || '三体');
  
  // 检查当前页面的实际状态
  try {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    if (tab.url.startsWith('chrome://') || tab.url.startsWith('chrome-extension://') || tab.url.startsWith('edge://')) {
      updateStatus(false);
      status.textContent = '当前页面不支持摸鱼模式';
      status.className = 'status inactive';
    } else {
      // 尝试获取内容脚本的实际状态
      try {
        const response = await chrome.tabs.sendMessage(tab.id, { action: 'getStatus' });
        if (response && response.success) {
          updateStatus(response.isActive);
          toggleSwitch.checked = response.isActive;
        } else {
          updateStatus(result.isActive || false);
        }
      } catch (error) {
        // 内容脚本可能未加载，使用存储的状态
        updateStatus(result.isActive || false);
      }
    }
  } catch (error) {
    updateStatus(result.isActive || false);
  }
  
  updateSpeedDisplay(result.scrollSpeed || 3000);

  // 开关切换事件
  toggleSwitch.addEventListener('change', async () => {
    const isActive = toggleSwitch.checked;
    
    // 获取当前活动标签页
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    
    // 检查是否是特殊页面
    if (tab.url.startsWith('chrome://') || tab.url.startsWith('chrome-extension://') || tab.url.startsWith('edge://')) {
      alert('此页面不支持摸鱼模式，请在普通网页中使用');
      toggleSwitch.checked = false;
      return;
    }
    
    // 发送消息到内容脚本
    try {
      const response = await chrome.tabs.sendMessage(tab.id, { action: 'toggle' });
      if (response && response.success) {
        updateStatus(isActive);
      } else {
        throw new Error('内容脚本响应异常');
      }
    } catch (error) {
      console.error('发送消息失败:', error);
      
      // 尝试注入内容脚本
      try {
        await chrome.scripting.executeScript({
          target: { tabId: tab.id },
          files: ['content.js']
        });
        
        // 等待一下再发送消息
        setTimeout(async () => {
          try {
            await chrome.tabs.sendMessage(tab.id, { action: 'toggle' });
            updateStatus(isActive);
          } catch (retryError) {
            console.error('重试失败:', retryError);
            alert('插件加载失败，请刷新页面后重试');
            toggleSwitch.checked = false;
          }
        }, 500);
        
      } catch (injectError) {
        console.error('注入脚本失败:', injectError);
        alert('无法在此页面使用摸鱼模式，请尝试其他网页');
        toggleSwitch.checked = false;
      }
    }
  });

  // 小说选择事件
  novelSelect.addEventListener('change', async () => {
    const novel = novelSelect.value;
    
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    
    try {
      await chrome.tabs.sendMessage(tab.id, { 
        action: 'setNovel', 
        novel: novel 
      });
    } catch (error) {
      console.error('发送消息失败:', error);
    }
  });

  // 速度调节事件
  speedRange.addEventListener('input', () => {
    const speed = parseInt(speedRange.value);
    updateSpeedDisplay(speed);
  });

  speedRange.addEventListener('change', async () => {
    const speed = parseInt(speedRange.value);
    
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    
    try {
      await chrome.tabs.sendMessage(tab.id, { 
        action: 'setSpeed', 
        speed: speed 
      });
    } catch (error) {
      console.error('发送消息失败:', error);
    }
  });

  function updateStatus(isActive) {
    if (isActive) {
      status.textContent = '当前状态：摸鱼模式已激活 🎯';
      status.className = 'status active';
    } else {
      status.textContent = '当前状态：未激活';
      status.className = 'status inactive';
    }
  }

  function updateSpeedDisplay(speed) {
    const seconds = (speed / 1000).toFixed(1);
    speedDisplay.textContent = `${seconds} 秒/句`;
  }

  // 初始化小说选择器
  async function initNovelSelect(currentNovel) {
    const result = await chrome.storage.sync.get(['customNovels']);
    const customNovels = result.customNovels || {};
    
    // 清空现有选项
    novelSelect.innerHTML = '';
    
    // 添加内置小说
    const builtInNovels = ['三体', '流浪地球', '平凡的世界'];
    builtInNovels.forEach(novel => {
      const option = document.createElement('option');
      option.value = novel;
      option.textContent = novel;
      novelSelect.appendChild(option);
    });
    
    // 添加自定义小说
    Object.keys(customNovels).forEach(novelName => {
      const option = document.createElement('option');
      option.value = novelName;
      option.textContent = `${novelName} (自定义)`;
      novelSelect.appendChild(option);
    });
    
    // 设置当前选中的小说
    novelSelect.value = currentNovel;
  }

  // 小说管理相关功能
  manageNovelsBtn.addEventListener('click', () => {
    novelModal.style.display = 'block';
    loadNovelList();
  });

  closeModal.addEventListener('click', () => {
    novelModal.style.display = 'none';
  });

  window.addEventListener('click', (event) => {
    if (event.target === novelModal) {
      novelModal.style.display = 'none';
    }
  });

  // 输入方法切换
  document.querySelectorAll('.method-tab').forEach(tab => {
    tab.addEventListener('click', () => {
      const method = tab.dataset.method;
      
      // 切换标签状态
      document.querySelectorAll('.method-tab').forEach(t => t.classList.remove('active'));
      tab.classList.add('active');
      
      // 切换输入方法
      document.querySelectorAll('.input-method').forEach(m => m.classList.remove('active'));
      document.getElementById(method + 'Method').classList.add('active');
    });
  });

  // 文件上传处理
  const uploadArea = document.getElementById('uploadArea');
  const fileInput = document.getElementById('fileInput');

  uploadArea.addEventListener('click', () => {
    fileInput.click();
  });

  uploadArea.addEventListener('dragover', (e) => {
    e.preventDefault();
    uploadArea.classList.add('dragover');
  });

  uploadArea.addEventListener('dragleave', () => {
    uploadArea.classList.remove('dragover');
  });

  uploadArea.addEventListener('drop', (e) => {
    e.preventDefault();
    uploadArea.classList.remove('dragover');
    const files = e.dataTransfer.files;
    if (files.length > 0) {
      handleFile(files[0]);
    }
  });

  fileInput.addEventListener('change', (e) => {
    if (e.target.files.length > 0) {
      handleFile(e.target.files[0]);
    }
  });

  function handleFile(file) {
    if (!file.name.endsWith('.txt')) {
      alert('请选择txt格式的文件');
      return;
    }

    const reader = new FileReader();
    reader.onload = (e) => {
      const content = e.target.result;
      document.getElementById('novelContent').value = content;
      
      // 自动填充文件名作为小说标题
      const fileName = file.name.replace('.txt', '');
      document.getElementById('novelTitle').value = fileName;
    };
    reader.readAsText(file, 'UTF-8');
  }

  // 添加小说
  document.getElementById('addNovel').addEventListener('click', async () => {
    const title = document.getElementById('novelTitle').value.trim();
    const content = document.getElementById('novelContent').value.trim();

    if (!title) {
      alert('请输入小说名称');
      return;
    }

    if (!content) {
      alert('请输入小说内容');
      return;
    }

    // 分句处理
    const sentences = processSentences(content);
    
    if (sentences.length === 0) {
      alert('未能识别到有效的句子，请检查内容格式');
      return;
    }

    if (sentences.length > 500) {
      if (!confirm(`检测到${sentences.length}句内容，建议每次添加不超过500句以保证性能。是否继续？`)) {
        return;
      }
    }

    // 保存到存储
    const result = await chrome.storage.sync.get(['customNovels']);
    const customNovels = result.customNovels || {};
    
    customNovels[title] = sentences;
    
    await chrome.storage.sync.set({ customNovels });

    // 更新界面
    await initNovelSelect(title);
    loadNovelList();
    
    // 清空输入
    document.getElementById('novelTitle').value = '';
    document.getElementById('novelContent').value = '';
    
    alert(`小说"${title}"添加成功！共${sentences.length}句内容。`);
  });

  function processSentences(content) {
    // 按行分割
    let lines = content.split('
').map(line => line.trim()).filter(line => line.length > 0);
    
    let sentences = [];
    
    lines.forEach(line => {
      // 按句号、感叹号、问号分割
      const parts = line.split(/[。！？.!?]+/).map(part => part.trim()).filter(part => part.length > 0);
      sentences.push(...parts);
    });
    
    // 过滤掉太短的句子
    sentences = sentences.filter(sentence => sentence.length >= 5 && sentence.length <= 200);
    
    return sentences;
  }

  async function loadNovelList() {
    const result = await chrome.storage.sync.get(['customNovels']);
    const customNovels = result.customNovels || {};
    
    const novelList = document.getElementById('novelList');
    novelList.innerHTML = '';
    
    if (Object.keys(customNovels).length === 0) {
      novelList.innerHTML = '<p style="text-align: center; color: #a0aec0; padding: 20px;">暂无自定义小说</p>';
      return;
    }
    
    Object.entries(customNovels).forEach(([name, sentences]) => {
      const item = document.createElement('div');
      item.className = 'novel-item';
      item.innerHTML = `
        <div class="novel-info">
          <div class="novel-name">${name}</div>
          <div class="novel-stats">${sentences.length} 句内容</div>
        </div>
        <div class="novel-actions">
          <button class="btn-small btn-edit" onclick="editNovel('${name}')">编辑</button>
          <button class="btn-small btn-delete" onclick="deleteNovel('${name}')">删除</button>
        </div>
      `;
      novelList.appendChild(item);
    });
  }

  // 全局函数，供HTML调用
  window.editNovel = async (name) => {
    const result = await chrome.storage.sync.get(['customNovels']);
    const customNovels = result.customNovels || {};
    
    if (customNovels[name]) {
      document.getElementById('novelTitle').value = name;
      document.getElementById('novelContent').value = customNovels[name].join('
');
      
      // 切换到粘贴模式
      document.querySelector('.method-tab[data-method="paste"]').click();
    }
  };

  window.deleteNovel = async (name) => {
    if (!confirm(`确定要删除小说"${name}"吗？`)) {
      return;
    }
    
    const result = await chrome.storage.sync.get(['customNovels', 'currentNovel']);
    const customNovels = result.customNovels || {};
    
    delete customNovels[name];
    
    await chrome.storage.sync.set({ customNovels });
    
    // 如果删除的是当前选中的小说，切换到默认小说
    if (result.currentNovel === name) {
      await chrome.storage.sync.set({ currentNovel: '三体' });
      await initNovelSelect('三体');
    } else {
      await initNovelSelect(result.currentNovel);
    }
    
    loadNovelList();
    alert(`小说"${name}"已删除`);
  };
});