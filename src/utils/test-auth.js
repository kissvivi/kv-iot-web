// 用于测试认证功能的辅助脚本

/**
 * 手动设置测试token，用于调试认证问题
 */
export function setTestToken() {
  console.log('设置测试token...');
  const testToken = 'test-token-' + Date.now();
  localStorage.setItem('token', testToken);
  localStorage.setItem('username', 'test-user');
  
  // 如果store可用，更新store状态
  if (window.store) {
    window.store.commit('setToken', testToken);
    window.store.commit('setUsername', 'test-user');
    window.store.commit('setIsLoggedIn', true);
  }
  
  console.log('测试token已设置:', testToken);
  return testToken;
}

/**
 * 清除token，模拟登出
 */
export function clearToken() {
  console.log('清除token...');
  localStorage.removeItem('token');
  localStorage.removeItem('username');
  
  if (window.store) {
    window.store.commit('logout');
  }
  
  console.log('token已清除');
}

/**
 * 检查当前认证状态
 */
export function checkAuthStatus() {
  const token = localStorage.getItem('token');
  const username = localStorage.getItem('username');
  const storeState = window.store ? window.store.state : null;
  
  console.log('认证状态检查:');
  console.log('- localStorage.token:', !!token);
  console.log('- localStorage.username:', username);
  console.log('- store state:', storeState);
  
  return {
    hasToken: !!token,
    username,
    storeState
  };
}