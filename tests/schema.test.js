// Schema validation tests for PR-101
import { describe, it, expect } from 'vitest';
import {
  SCHEMA_VERSION,
  createBoard,
  validateBoard,
  migrateBoard,
  factories,
  getObjectBounds,
  isPointNearObject,
  getAnchors,
  onAnchorDrag,
  DEFAULT_STYLE,
} from '../src/core/schema.js';

describe('Schema v1', () => {
  describe('createBoard', () => {
    it('creates a valid board with defaults', () => {
      const board = createBoard('Test Board');
      expect(board.meta.title).toBe('Test Board');
      expect(board.meta.schemaVersion).toBe(SCHEMA_VERSION);
      expect(board.objects).toEqual([]);
      expect(board.camera).toEqual({ x: 0, y: 0, zoom: 1 });
      expect(board.meta.id).toBeDefined();
      expect(board.meta.createdAt).toBeGreaterThan(0);
    });

    it('generates unique IDs', () => {
      const b1 = createBoard();
      const b2 = createBoard();
      expect(b1.meta.id).not.toBe(b2.meta.id);
    });
  });

  describe('validateBoard', () => {
    it('accepts a valid board', () => {
      const board = createBoard();
      const result = validateBoard(board);
      expect(result.valid).toBe(true);
    });

    it('rejects null', () => {
      const result = validateBoard(null);
      expect(result.valid).toBe(false);
      expect(result.errors).toContain('Board must be an object');
    });

    it('rejects missing meta', () => {
      const result = validateBoard({ objects: [], camera: { x: 0, y: 0, zoom: 1 } });
      expect(result.valid).toBe(false);
      expect(result.errors).toContain('Missing or invalid meta');
    });

    it('rejects wrong schema version', () => {
      const board = createBoard();
      board.meta.schemaVersion = 999;
      const result = validateBoard(board);
      expect(result.valid).toBe(false);
      expect(result.errors.some(e => e.includes('Schema version mismatch'))).toBe(true);
    });

    it('rejects invalid object array', () => {
      const result = validateBoard({ meta: createBoard().meta, objects: 'not array', camera: { x: 0, y: 0, zoom: 1 } });
      expect(result.valid).toBe(false);
      expect(result.errors).toContain('objects must be an array');
    });

    it('validates each object type', () => {
      const board = createBoard();
      board.objects.push(factories.line(0, 0, 100, 100));
      board.objects.push(factories.circle(50, 50, 25));
      board.objects.push(factories.freehand([{ x: 0, y: 0 }, { x: 10, y: 10 }]));

      const result = validateBoard(board);
      expect(result.valid).toBe(true);
    });

    it('detects missing required fields', () => {
      const board = createBoard();
      board.objects.push({ id: 'test', type: 'line', color: '#000', width: 2, dash: false, fill: 'none', createdAt: 0, updatedAt: 0 });
      // missing x1, y1, x2, y2
      const result = validateBoard(board);
      expect(result.valid).toBe(false);
      expect(result.errors.some(e => e.includes('line requires'))).toBe(true);
    });

    it('detects unknown object type', () => {
      const board = createBoard();
      board.objects.push({ id: 'test', type: 'unknown', color: '#000', width: 2, dash: false, fill: 'none', createdAt: 0, updatedAt: 0 });
      const result = validateBoard(board);
      expect(result.valid).toBe(false);
      expect(result.errors.some(e => e.includes('unknown type'))).toBe(true);
    });
  });

  describe('migrateBoard', () => {
    it('returns valid board unchanged', () => {
      const board = createBoard();
      const migrated = migrateBoard(board);
      expect(migrated).toBe(board);
    });

    it('throws on invalid board', () => {
      expect(() => migrateBoard({})).toThrow('Board migration not supported');
    });
  });

  describe('factories', () => {
    it('creates freehand with points', () => {
      const obj = factories.freehand([{ x: 0, y: 0 }, { x: 10, y: 10 }]);
      expect(obj.type).toBe('freehand');
      expect(obj.points).toHaveLength(2);
      expect(obj.color).toBe(DEFAULT_STYLE.color);
      expect(obj.width).toBe(DEFAULT_STYLE.width);
    });

    it('creates line with endpoints', () => {
      const obj = factories.line(0, 0, 100, 100);
      expect(obj.type).toBe('line');
      expect(obj.x1).toBe(0);
      expect(obj.y1).toBe(0);
      expect(obj.x2).toBe(100);
      expect(obj.y2).toBe(100);
    });

    it('creates circle with center and radius', () => {
      const obj = factories.circle(50, 50, 25);
      expect(obj.type).toBe('circle');
      expect(obj.cx).toBe(50);
      expect(obj.cy).toBe(50);
      expect(obj.r).toBe(25);
    });

    it('creates ellipse with axes', () => {
      const obj = factories.ellipse(0, 0, 50, 25, Math.PI / 4);
      expect(obj.type).toBe('ellipse');
      expect(obj.rx).toBe(50);
      expect(obj.ry).toBe(25);
      expect(obj.rotation).toBe(Math.PI / 4);
    });

    it('creates parabola with vertex form', () => {
      const obj = factories.parabola(0, 0, 0.01, -100, 100);
      expect(obj.type).toBe('parabola');
      expect(obj.h).toBe(0);
      expect(obj.k).toBe(0);
      expect(obj.a).toBe(0.01);
      expect(obj.xMin).toBe(-100);
      expect(obj.xMax).toBe(100);
    });

    it('creates sine curve', () => {
      const obj = factories.sine(1, 1, 0, 0, -Math.PI, Math.PI);
      expect(obj.type).toBe('sine');
      expect(obj.A).toBe(1);
      expect(obj.B).toBe(1);
    });

    it('creates cosine curve', () => {
      const obj = factories.sine(1, 1, 0, 0, -Math.PI, Math.PI, 'cosine');
      expect(obj.type).toBe('cosine');
    });

    it('creates arrow', () => {
      const obj = factories.arrow(0, 0, 100, 0);
      expect(obj.type).toBe('arrow');
    });

    it('creates axes', () => {
      const obj = factories.axes(0, 0, 100, 100);
      expect(obj.type).toBe('axes');
    });

    it('creates image', () => {
      const obj = factories.image('data:image/png;base64,...', 0, 0, 100, 100, 200, 200);
      expect(obj.type).toBe('image');
      expect(obj.src).toBe('data:image/png;base64,...');
    });

    it('creates text', () => {
      const obj = factories.text(0, 0, 'Hello');
      expect(obj.type).toBe('text');
      expect(obj.text).toBe('Hello');
      expect(obj.fontSize).toBe(24);
    });

    it('creates latex', () => {
      const obj = factories.latex(0, 0, 'x^2');
      expect(obj.type).toBe('latex');
      expect(obj.latex).toBe('x^2');
    });
  });

  describe('getObjectBounds', () => {
    it('returns bounds for freehand', () => {
      const obj = factories.freehand([{ x: 0, y: 0 }, { x: 100, y: 50 }, { x: 50, y: 100 }]);
      const bounds = getObjectBounds(obj);
      expect(bounds).toEqual({ x: 0, y: 0, width: 100, height: 100 });
    });

    it('returns bounds for line', () => {
      const obj = factories.line(10, 20, 110, 70);
      const bounds = getObjectBounds(obj);
      expect(bounds).toEqual({ x: 10, y: 20, width: 100, height: 50 });
    });

    it('returns bounds for circle', () => {
      const obj = factories.circle(50, 50, 25);
      const bounds = getObjectBounds(obj);
      expect(bounds).toEqual({ x: 25, y: 25, width: 50, height: 50 });
    });

    it('returns bounds for image', () => {
      const obj = factories.image('src', 10, 20, 100, 50, 200, 100);
      const bounds = getObjectBounds(obj);
      expect(bounds).toEqual({ x: 10, y: 20, width: 100, height: 50 });
    });

    it('returns null for empty freehand', () => {
      const obj = factories.freehand([]);
      const bounds = getObjectBounds(obj);
      expect(bounds).toBeNull();
    });
  });

  describe('isPointNearObject', () => {
    it('detects point on line', () => {
      const obj = factories.line(0, 0, 100, 0);
      expect(isPointNearObject(50, 0, obj, 5)).toBe(true);
      expect(isPointNearObject(50, 10, obj, 5)).toBe(false);
    });

    it('detects point on circle', () => {
      const obj = factories.circle(0, 0, 50);
      expect(isPointNearObject(50, 0, obj, 5)).toBe(true);
      expect(isPointNearObject(0, 0, obj, 5)).toBe(false);
    });

    it('detects point in image', () => {
      const obj = factories.image('src', 0, 0, 100, 100, 100, 100);
      expect(isPointNearObject(50, 50, obj, 5)).toBe(true);
      expect(isPointNearObject(150, 50, obj, 5)).toBe(false);
    });

    it('detects point on freehand segment', () => {
      const obj = factories.freehand([{ x: 0, y: 0 }, { x: 100, y: 0 }]);
      expect(isPointNearObject(50, 0, obj, 5)).toBe(true);
      expect(isPointNearObject(50, 10, obj, 5)).toBe(false);
    });
  });

  describe('getAnchors', () => {
    it('returns endpoints for line', () => {
      const obj = factories.line(0, 0, 100, 100);
      const anchors = getAnchors(obj);
      expect(anchors).toHaveLength(2);
      expect(anchors[0]).toEqual({ id: 'p1', x: 0, y: 0, type: 'endpoint' });
      expect(anchors[1]).toEqual({ id: 'p2', x: 100, y: 100, type: 'endpoint' });
    });

    it('returns center and radius for circle', () => {
      const obj = factories.circle(50, 50, 25);
      const anchors = getAnchors(obj);
      expect(anchors).toHaveLength(2);
      expect(anchors[0]).toEqual({ id: 'center', x: 50, y: 50, type: 'center' });
      expect(anchors[1]).toEqual({ id: 'radius', x: 75, y: 50, type: 'scale' });
    });

    it('returns center, rx, ry for ellipse', () => {
      const obj = factories.ellipse(0, 0, 50, 25);
      const anchors = getAnchors(obj);
      expect(anchors).toHaveLength(3);
      expect(anchors[0].id).toBe('center');
      expect(anchors[1].id).toBe('rx');
      expect(anchors[2].id).toBe('ry');
    });

    it('returns vertex and ends for parabola', () => {
      const obj = factories.parabola(0, 0, 0.01, -10, 10);
      const anchors = getAnchors(obj);
      expect(anchors).toHaveLength(3);
      expect(anchors[0].id).toBe('vertex');
      expect(anchors[1].id).toBe('left');
      expect(anchors[2].id).toBe('right');
    });

    it('returns 4 corners for image', () => {
      const obj = factories.image('src', 0, 0, 100, 100, 100, 100);
      const anchors = getAnchors(obj);
      expect(anchors).toHaveLength(4);
      expect(anchors.map(a => a.id)).toEqual(['tl', 'tr', 'br', 'bl']);
    });
  });

  describe('onAnchorDrag', () => {
    it('moves line endpoint', () => {
      const obj = factories.line(0, 0, 100, 100);
      onAnchorDrag(obj, 'p1', 10, 20);
      expect(obj.x1).toBe(10);
      expect(obj.y1).toBe(20);
      expect(obj.x2).toBe(100);
      expect(obj.y2).toBe(100);
    });

    it('moves circle center', () => {
      const obj = factories.circle(0, 0, 50);
      onAnchorDrag(obj, 'center', 100, 100);
      expect(obj.cx).toBe(100);
      expect(obj.cy).toBe(100);
      expect(obj.r).toBe(50);
    });

    it('resizes circle via radius handle', () => {
      const obj = factories.circle(0, 0, 50);
      onAnchorDrag(obj, 'radius', 30, 40); // distance = 50
      expect(obj.r).toBe(50);
    });

    it('moves parabola vertex', () => {
      const obj = factories.parabola(0, 0, 0.01, -10, 10);
      onAnchorDrag(obj, 'vertex', 50, 50);
      expect(obj.h).toBe(50);
      expect(obj.k).toBe(50);
    });

    it('updates parabola a when dragging left end', () => {
      const obj = factories.parabola(0, 0, 0.01, -10, 10);
      onAnchorDrag(obj, 'left', -10, 10); // xMin=-10, y=10 => a = 10/100 = 0.1
      expect(obj.xMin).toBe(-10);
      expect(obj.a).toBeCloseTo(0.1);
    });

    it('moves image corner and resizes', () => {
      const obj = factories.image('src', 0, 0, 100, 100, 100, 100);
      onAnchorDrag(obj, 'br', 150, 150);
      expect(obj.width).toBe(150);
      expect(obj.height).toBe(150);
    });
  });
});
