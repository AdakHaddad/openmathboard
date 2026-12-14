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
  
  console.log('\n=== COMPREHENSIVE TEST ===\n');
  
  const liveCanvas = await page.$('#liveCanvas');
  const rect = await liveCanvas.boundingBox();
  
  // Test 1: Drawing with pen
  console.log('1. Pen tool - drawing...');
  if (rect) {
    await page.mouse.move(rect.x + 100, rect.y + 100);
    await page.mouse.down();
    await page.waitForTimeout(100);
    await page.mouse.move(rect.x + 200, rect.y + 200);
    await page.waitForTimeout(100);
    await page.mouse.up();
  }
  await page.waitForTimeout(500);
  
  let state = await page.evaluate(async () => {
    const scene = await import('/src/core/scene.js');
    return { objects: scene.getBoard().objects.length, tool: scene.getCurrentTool() };
  });
  console.log('   Result:', state);
  
  // Test 2: Eraser tool
  console.log('2. Eraser tool - erasing...');
  await page.evaluate(async () => {
    const tools = await import('/src/interaction/tools.js');
    tools.setTool('eraser');
  });
  await page.waitForTimeout(200);
  
  if (rect && state.objects > 0) {
    await page.mouse.move(rect.x + 120, rect.y + 120);
    await page.mouse.down();
    await page.waitForTimeout(100);
    await page.mouse.move(rect.x + 180, rect.y + 180);
    await page.waitForTimeout(100);
    await page.mouse.up();
  }
  await page.waitForTimeout(500);
  
  state = await page.evaluate(async () => {
    const scene = await import('/src/core/scene.js');
    return { objects: scene.getBoard().objects.length, tool: scene.getCurrentTool() };
  });
  console.log('   Result:', state);
  
  // Test 3: Draw again and test select/drag
  console.log('3. Pen tool - drawing again...');
  await page.evaluate(async () => {
    const tools = await import('/src/interaction/tools.js');
    tools.setTool('pen');
  });
  await page.waitForTimeout(200);
  
  if (rect) {
    await page.mouse.move(rect.x + 100, rect.y + 100);
    await page.mouse.down();
    await page.waitForTimeout(100);
    await page.mouse.move(rect.x + 200, rect.y + 200);
    await page.waitForTimeout(100);
    await page.mouse.up();
  }
  await page.waitForTimeout(500);
  
  state = await page.evaluate(async () => {
    const scene = await import('/src/core/scene.js');
    return { objects: scene.getBoard().objects.length, tool: scene.getCurrentTool() };
  });
  console.log('   Result:', state);
  
  // Test 4: Select tool - click to select
  console.log('4. Select tool - click to select...');
  await page.evaluate(async () => {
    const tools = await import('/src/interaction/tools.js');
    tools.setTool('select');
  });
  await page.waitForTimeout(200);
  
  if (rect && state.objects > 0) {
    await page.mouse.move(rect.x + 150, rect.y + 150);
    await page.waitForTimeout(50);
    await page.mouse.down();
    await page.waitForTimeout(100);
    await page.mouse.up();
  }
  await page.waitForTimeout(500);
  
  state = await page.evaluate(async () => {
    const scene = await import('/src/core/scene.js');
    return { objects: scene.getBoard().objects.length, tool: scene.getCurrentTool(), selected: scene.getSelectedObjectIds() };
  });
  console.log('   Result:', state);
  
  // Test 5: Select tool - drag selected object
  console.log('5. Select tool - drag selected...');
  if (rect && state.selected.length > 0) {
    await page.mouse.move(rect.x + 150, rect.y + 150);
    await page.waitForTimeout(50);
    await page.mouse.down();
    await page.waitForTimeout(100);
    await page.mouse.move(rect.x + 250, rect.y + 250);
    await page.waitForTimeout(100);
    await page.mouse.up();
  }
  await page.waitForTimeout(500);
  
  state = await page.evaluate(async () => {
    const scene = await import('/src/core/scene.js');
    const board = scene.getBoard();
    return { 
      objects: board.objects.length, 
      tool: scene.getCurrentTool(), 
      selected: scene.getSelectedObjectIds(),
      objectPos: board.objects[0]?.points?.[0]
    };
  });
  console.log('   Result:', JSON.stringify(state, null, 2));
  
  // Test 6: Board list button
  console.log('6. Board list button...');
  await page.evaluate(async () => {
    const boardManager = await import('/src/ui/board-manager.js');
    boardManager.showBoardList();
  });
  await page.waitForTimeout(500);
  
  const modal = await page.$('#boardListSheet');
  console.log('   Sheet exists:', !!modal);
  if (modal) {
    const isVisible = await modal.isVisible();
    console.log('   Sheet visible:', isVisible);
  }
  
  // Test 7: Shape palette
  console.log('7. Shape palette...');
  await page.evaluate(async () => {
    const palette = await import('/src/ui/palette.js');
    palette.toggleShapePaletteWithUI();
  });
  await page.waitForTimeout(300);
  
  const palette = await page.$('.shape-palette');
  console.log('   Palette exists:', !!palette);
  if (palette) {
    const isVisible = await palette.isVisible();
    console.log('   Palette visible:', isVisible);
  }
  
  // Test 8: Color picker (use evaluate)
  console.log('8. Color picker...');
  const colorResult = await page.evaluate(() => {
    const colorBtn = document.getElementById('colorBtn');
    if (colorBtn) {
      colorBtn.click();
      const dropdown = document.getElementById('colorDropdown');
      return dropdown?.classList.contains('show') || false;
    }
    return false;
  });
  console.log('   Dropdown open:', colorResult);
  
  // Test 9: Stroke width picker
  console.log('9. Stroke width picker...');
  const strokeResult = await page.evaluate(() => {
    const strokeBtn = document.getElementById('strokeBtn');
    if (strokeBtn) {
      strokeBtn.click();
      const dropdown = document.getElementById('strokeDropdown');
      return dropdown?.classList.contains('show') || false;
    }
    return false;
  });
  console.log('   Dropdown open:', strokeResult);
  
  // Test 10: Clear canvas
  console.log('10. Clear canvas...');
  await page.evaluate(async () => {
    const scene = await import('/src/core/scene.js');
    scene.getBoard().objects = [];
  });
  await page.waitForTimeout(200);
  
  state = await page.evaluate(async () => {
    const scene = await import('/src/core/scene.js');
    return { objects: scene.getBoard().objects.length };
  });
  console.log('   Result:', state);
  
  // Test 11: Save/Load board
  console.log('11. Save/Load board...');
  await page.evaluate(async () => {
    const tools = await import('/src/interaction/tools.js');
    tools.setTool('pen');
  });
  
  // Draw something
  if (rect) {
    await page.mouse.move(rect.x + 100, rect.y + 100);
    await page.mouse.down();
    await page.waitForTimeout(100);
    await page.mouse.move(rect.x + 200, rect.y + 200);
    await page.waitForTimeout(100);
    await page.mouse.up();
  }
  await page.waitForTimeout(500);
  
  // Try saving
  await page.evaluate(async () => {
    const persistence = await import('/src/core/persistence.js');
    persistence.exportBoardFile();
  });
  await page.waitForTimeout(200);
  console.log('   Save board attempted');
  
  console.log('\n=== ALL TESTS COMPLETED ===');
  await browser.close();
})();
