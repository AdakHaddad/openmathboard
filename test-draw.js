const { chromium } = require('playwright');

(async () => {
  const browser = await chromium.launch({ headless: true });
  const page = await browser.newPage();
  
  // Listen for console logs
  page.on('console', msg => console.log('BROWSER:', msg.text()));
  page.on('pageerror', err => console.log('ERROR:', err.message));
  
  await page.goto('http://localhost:8080');
  await page.waitForLoadState('networkidle');
  await page.waitForTimeout(2000);
  
  // Test direct call to setTool
  const buttonTest = await page.evaluate(async () => {
    const results = {};
    
    // Import tools module
    const tools = await import('/src/interaction/tools.js');
    const scene = await import('/src/core/scene.js');
    
    console.log('Initial tool:', scene.getCurrentTool());
    
    // Call setTool directly
    tools.setTool('eraser');
    await new Promise(r => setTimeout(r, 100));
    
    results.eraserSceneTool = scene.getCurrentTool();
    results.eraserBtnActive = document.getElementById('eraserBtn')?.classList.contains('active');
    console.log('After setTool(eraser):', results);
    
    tools.setTool('select');
    await new Promise(r => setTimeout(r, 100));
    
    results.selectSceneTool = scene.getCurrentTool();
    results.selectBtnActive = document.getElementById('selectBtn')?.classList.contains('active');
    console.log('After setTool(select):', results);
    
    tools.setTool('pen');
    await new Promise(r => setTimeout(r, 100));
    
    results.penSceneTool = scene.getCurrentTool();
    results.penBtnActive = document.getElementById('penBtn')?.classList.contains('active');
    console.log('After setTool(pen):', results);
    
    return results;
  });
  console.log('Toolbar button test:', buttonTest);
  
  await browser.close();
})();
