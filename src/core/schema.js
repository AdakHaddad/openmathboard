// OpenMathBoard v3 — Board and SceneObject Schemas
// Version 1.0.0 — PR-101

/**
 * Current schema version for board serialization.
 * Increment when making breaking changes to the data model.
 */
export const SCHEMA_VERSION = 1;

/**
 * Supported scene object types.
 * Each type must have a corresponding renderer, anchor handler, and hit test.
 */
export const SceneObjectType = {
  FREEHAND: 'freehand',
  LINE: 'line',
  CIRCLE: 'circle',
  ELLIPSE: 'ellipse',
  PARABOLA: 'parabola',
  SINE: 'sine',
  COSINE: 'cosine',
  ARROW: 'arrow',
  AXES: 'axes',
  IMAGE: 'image',
  TEXT: 'text',
  LATEX: 'latex',
};

/**
 * Default style values for new objects.
 */
export const DEFAULT_STYLE = {
  color: '#000000',
  width: 4,
  dash: false,
  fill: 'none',
};

/**
 * Create a new board with empty state.
 */
export function createBoard(title = 'Untitled Board') {
  const now = Date.now();
  return {
    meta: {
      id: crypto.randomUUID(),
      title,
      createdAt: now,
      updatedAt: now,
      schemaVersion: SCHEMA_VERSION,
    },
    objects: [],
    camera: { x: 0, y: 0, zoom: 1 },
  };
}

/**
 * Validate a board object against the current schema.
 * Returns { valid: true } or { valid: false, errors: string[] }.
 */
export function validateBoard(board) {
  const errors = [];

  if (!board || typeof board !== 'object') {
    return { valid: false, errors: ['Board must be an object'] };
  }

  const b = board;

  // Check meta
  if (!b.meta || typeof b.meta !== 'object') {
    errors.push('Missing or invalid meta');
  } else {
    const m = b.meta;
    if (typeof m.id !== 'string') errors.push('meta.id must be string');
    if (typeof m.title !== 'string') errors.push('meta.title must be string');
    if (typeof m.createdAt !== 'number') errors.push('meta.createdAt must be number');
    if (typeof m.updatedAt !== 'number') errors.push('meta.updatedAt must be number');
    if (typeof m.schemaVersion !== 'number') errors.push('meta.schemaVersion must be number');
    if (m.schemaVersion !== SCHEMA_VERSION) {
      errors.push(`Schema version mismatch: expected ${SCHEMA_VERSION}, got ${m.schemaVersion}`);
    }
  }

  // Check objects array
  if (!Array.isArray(b.objects)) {
    errors.push('objects must be an array');
  } else {
    b.objects.forEach((obj, i) => {
      if (!obj || typeof obj !== 'object') {
        errors.push(`objects[${i}]: must be an object`);
        return;
      }
      const o = obj;
      if (typeof o.id !== 'string') errors.push(`objects[${i}].id must be string`);
      if (typeof o.type !== 'string') errors.push(`objects[${i}].type must be string`);
      if (typeof o.createdAt !== 'number') errors.push(`objects[${i}].createdAt must be number`);
      if (typeof o.updatedAt !== 'number') errors.push(`objects[${i}].updatedAt must be number`);
      if (typeof o.color !== 'string') errors.push(`objects[${i}].color must be string`);
      if (typeof o.width !== 'number') errors.push(`objects[${i}].width must be number`);
      if (typeof o.dash !== 'boolean') errors.push(`objects[${i}].dash must be boolean`);
      if (typeof o.fill !== 'string') errors.push(`objects[${i}].fill must be string`);

      // Type-specific validation
      switch (o.type) {
        case 'freehand':
          if (!Array.isArray(o.points)) errors.push(`objects[${i}].points must be array`);
          break;
        case 'line':
          if (typeof o.x1 !== 'number' || typeof o.y1 !== 'number' ||
              typeof o.x2 !== 'number' || typeof o.y2 !== 'number') {
            errors.push(`objects[${i}]: line requires x1,y1,x2,y2 numbers`);
          }
          break;
        case 'circle':
          if (typeof o.cx !== 'number' || typeof o.cy !== 'number' || typeof o.r !== 'number') {
            errors.push(`objects[${i}]: circle requires cx,cy,r numbers`);
          }
          break;
        case 'ellipse':
          if (typeof o.cx !== 'number' || typeof o.cy !== 'number' ||
              typeof o.rx !== 'number' || typeof o.ry !== 'number' || typeof o.rotation !== 'number') {
            errors.push(`objects[${i}]: ellipse requires cx,cy,rx,ry,rotation numbers`);
          }
          break;
        case 'parabola':
          if (typeof o.h !== 'number' || typeof o.k !== 'number' ||
              typeof o.a !== 'number' || typeof o.xMin !== 'number' || typeof o.xMax !== 'number') {
            errors.push(`objects[${i}]: parabola requires h,k,a,xMin,xMax numbers`);
          }
          break;
        case 'sine':
        case 'cosine':
          if (typeof o.A !== 'number' || typeof o.B !== 'number' ||
              typeof o.C !== 'number' || typeof o.D !== 'number' ||
              typeof o.xMin !== 'number' || typeof o.xMax !== 'number') {
            errors.push(`objects[${i}]: sine/cosine requires A,B,C,D,xMin,xMax numbers`);
          }
          break;
        case 'arrow':
          if (typeof o.x1 !== 'number' || typeof o.y1 !== 'number' ||
              typeof o.x2 !== 'number' || typeof o.y2 !== 'number') {
            errors.push(`objects[${i}]: arrow requires x1,y1,x2,y2 numbers`);
          }
          break;
        case 'axes':
          if (typeof o.ox !== 'number' || typeof o.oy !== 'number' ||
              typeof o.xLen !== 'number' || typeof o.yLen !== 'number') {
            errors.push(`objects[${i}]: axes requires ox,oy,xLen,yLen numbers`);
          }
          break;
        case 'image':
          if (typeof o.src !== 'string' || typeof o.x !== 'number' || typeof o.y !== 'number' ||
              typeof o.width !== 'number' || typeof o.height !== 'number' ||
              typeof o.naturalWidth !== 'number' || typeof o.naturalHeight !== 'number') {
            errors.push(`objects[${i}]: image requires src,x,y,width,height,naturalWidth,naturalHeight`);
          }
          break;
        case 'text':
          if (typeof o.x !== 'number' || typeof o.y !== 'number' ||
              typeof o.text !== 'string' || typeof o.fontSize !== 'number' ||
              typeof o.fontFamily !== 'string' || typeof o.align !== 'string') {
            errors.push(`objects[${i}]: text requires x,y,text,fontSize,fontFamily,align`);
          }
          break;
        case 'latex':
          if (typeof o.x !== 'number' || typeof o.y !== 'number' ||
              typeof o.latex !== 'string' || typeof o.fontSize !== 'number') {
            errors.push(`objects[${i}]: latex requires x,y,latex,fontSize`);
          }
          break;
        default:
          errors.push(`objects[${i}]: unknown type "${o.type}"`);
      }
    });
  }

  // Check camera
  if (!b.camera || typeof b.camera !== 'object') {
    errors.push('camera must be an object');
  } else {
    const c = b.camera;
    if (typeof c.x !== 'number' || typeof c.y !== 'number' || typeof c.zoom !== 'number') {
      errors.push('camera requires x,y,zoom numbers');
    }
  }

  return errors.length === 0 ? { valid: true } : { valid: false, errors };
}

/**
 * Migrate a board from an older schema version to current.
 * Currently only handles v1 (no migration needed yet).
 * Returns migrated board or throws if migration not supported.
 */
export function migrateBoard(board) {
  const validation = validateBoard(board);
  if (validation.valid) {
    return board;
  }

  // Future: add migration logic for older versions
  throw new Error(`Board migration not supported: ${validation.errors?.join(', ')}`);
}

/**
 * Create a base object with common properties.
 */
function createBaseObject(type) {
  const now = Date.now();
  return {
    id: crypto.randomUUID(),
    type,
    createdAt: now,
    updatedAt: now,
    ...DEFAULT_STYLE,
  };
}

/**
 * Factory functions for each object type.
 */
export const factories = {
  freehand: (points) => ({
    ...createBaseObject('freehand'),
    points,
  }),

  line: (x1, y1, x2, y2) => ({
    ...createBaseObject('line'),
    x1, y1, x2, y2,
  }),

  circle: (cx, cy, r) => ({
    ...createBaseObject('circle'),
    cx, cy, r,
  }),

  ellipse: (cx, cy, rx, ry, rotation = 0) => ({
    ...createBaseObject('ellipse'),
    cx, cy, rx, ry, rotation,
  }),

  parabola: (h, k, a, xMin, xMax) => ({
    ...createBaseObject('parabola'),
    h, k, a, xMin, xMax,
  }),

  sine: (A, B, C, D, xMin, xMax, type = 'sine') => ({
    ...createBaseObject(type),
    A, B, C, D, xMin, xMax,
  }),

  arrow: (x1, y1, x2, y2) => ({
    ...createBaseObject('arrow'),
    x1, y1, x2, y2,
  }),

  axes: (ox, oy, xLen, yLen) => ({
    ...createBaseObject('axes'),
    ox, oy, xLen, yLen,
  }),

  image: (src, x, y, width, height, naturalWidth, naturalHeight) => ({
    ...createBaseObject('image'),
    src, x, y, width, height, naturalWidth, naturalHeight,
  }),

  text: (x, y, text, fontSize = 24, fontFamily = 'system-ui', align = 'left') => ({
    ...createBaseObject('text'),
    x, y, text, fontSize, fontFamily, align,
  }),

  latex: (x, y, latex, fontSize = 24) => ({
    ...createBaseObject('latex'),
    x, y, latex, fontSize,
  }),
};

/**
 * Update an object's updatedAt timestamp (call after any mutation).
 */
export function touchObject(obj) {
  obj.updatedAt = Date.now();
}

/**
 * Compute bounding box of an object in world coordinates.
 * Returns { x, y, width, height } or null if not computable.
 */
export function getObjectBounds(obj) {
  switch (obj.type) {
    case 'freehand':
      if (obj.points.length === 0) return null;
      let minX = obj.points[0].x, maxX = obj.points[0].x;
      let minY = obj.points[0].y, maxY = obj.points[0].y;
      for (const p of obj.points) {
        minX = Math.min(minX, p.x); maxX = Math.max(maxX, p.x);
        minY = Math.min(minY, p.y); maxY = Math.max(maxY, p.y);
      }
      return { x: minX, y: minY, width: maxX - minX, height: maxY - minY };

    case 'line':
    case 'arrow':
      return {
        x: Math.min(obj.x1, obj.x2),
        y: Math.min(obj.y1, obj.y2),
        width: Math.abs(obj.x2 - obj.x1),
        height: Math.abs(obj.y2 - obj.y1),
      };

    case 'circle':
      return { x: obj.cx - obj.r, y: obj.cy - obj.r, width: obj.r * 2, height: obj.r * 2 };

    case 'ellipse': {
      // Approximate bounds for rotated ellipse
      const w = obj.rx * Math.abs(Math.cos(obj.rotation)) + obj.ry * Math.abs(Math.sin(obj.rotation));
      const h = obj.rx * Math.abs(Math.sin(obj.rotation)) + obj.ry * Math.abs(Math.cos(obj.rotation));
      return { x: obj.cx - w, y: obj.cy - h, width: w * 2, height: h * 2 };
    }

    case 'parabola': {
      // Evaluate at vertex and endpoints
      const ys = [obj.k, obj.a * (obj.xMin - obj.h) ** 2 + obj.k, obj.a * (obj.xMax - obj.h) ** 2 + obj.k];
      const minY = Math.min(...ys), maxY = Math.max(...ys);
      return { x: Math.min(obj.xMin, obj.xMax), y: minY, width: Math.abs(obj.xMax - obj.xMin), height: maxY - minY };
    }

    case 'sine':
    case 'cosine': {
      const amp = Math.abs(obj.A);
      return { x: Math.min(obj.xMin, obj.xMax), y: obj.D - amp, width: Math.abs(obj.xMax - obj.xMin), height: amp * 2 };
    }

    case 'axes':
      return { x: obj.ox - obj.xLen, y: obj.oy - obj.yLen, width: obj.xLen * 2, height: obj.yLen * 2 };

    case 'image':
      return { x: obj.x, y: obj.y, width: obj.width, height: obj.height };

    case 'text':
    case 'latex':
      // Bounds require text measurement - return approximate
      return { x: obj.x, y: obj.y - obj.fontSize, width: obj.fontSize * 10, height: obj.fontSize * 1.5 };

    default:
      return null;
  }
}

/**
 * Check if a point (world coordinates) is near an object.
 * Used for hit testing during selection.
 */
export function isPointNearObject(px, py, obj, threshold = 10) {
  const bounds = getObjectBounds(obj);
  if (!bounds) return false;

  // Quick bounding box check with threshold
  if (px < bounds.x - threshold || px > bounds.x + bounds.width + threshold ||
      py < bounds.y - threshold || py > bounds.y + bounds.height + threshold) {
    return false;
  }

  // Type-specific precise hit test (simplified for now)
  switch (obj.type) {
    case 'freehand':
      // Check distance to any segment
      for (let i = 1; i < obj.points.length; i++) {
        const x1 = obj.points[i - 1].x, y1 = obj.points[i - 1].y;
        const x2 = obj.points[i].x, y2 = obj.points[i].y;
        const dist = pointToSegmentDistance(px, py, x1, y1, x2, y2);
        if (dist <= threshold) return true;
      }
      return false;

    case 'line':
    case 'arrow':
      return pointToSegmentDistance(px, py, obj.x1, obj.y1, obj.x2, obj.y2) <= threshold;

    case 'circle': {
      const dx = px - obj.cx, dy = py - obj.cy;
      const dist = Math.hypot(dx, dy);
      return Math.abs(dist - obj.r) <= threshold;
    }

    case 'ellipse': {
      // Transform point to ellipse local space
      const cos = Math.cos(-obj.rotation), sin = Math.sin(-obj.rotation);
      const dx = px - obj.cx, dy = py - obj.cy;
      const lx = dx * cos - dy * sin;
      const ly = dx * sin + dy * cos;
      const dist = Math.hypot(lx / obj.rx, ly / obj.ry);
      return Math.abs(dist - 1) <= threshold / Math.max(obj.rx, obj.ry);
    }

    case 'parabola': {
      // Check distance to curve
      const x = Math.max(obj.xMin, Math.min(obj.xMax, px));
      const y = obj.a * (x - obj.h) ** 2 + obj.k;
      return Math.hypot(px - x, py - y) <= threshold;
    }

    case 'sine':
    case 'cosine': {
      if (px < obj.xMin || px > obj.xMax) return false;
      const t = (px - obj.xMin) / (obj.xMax - obj.xMin);
      const y = obj.A * Math.sin(obj.B * (px - obj.C)) + obj.D;  // Works for both with phase shift
      return Math.abs(py - y) <= threshold;
    }

    case 'image':
      return px >= obj.x && px <= obj.x + obj.width && py >= obj.y && py <= obj.y + obj.height;

    default:
      return false;
  }
}

/**
 * Distance from point to line segment.
 */
function pointToSegmentDistance(px, py, x1, y1, x2, y2) {
  const dx = x2 - x1, dy = y2 - y1;
  if (dx === 0 && dy === 0) return Math.hypot(px - x1, py - y1);
  const t = Math.max(0, Math.min(1, ((px - x1) * dx + (py - y1) * dy) / (dx * dx + dy * dy)));
  const closestX = x1 + t * dx;
  const closestY = y1 + t * dy;
  return Math.hypot(px - closestX, py - closestY);
}

/**
 * Get all anchor definitions for an object.
 * Returns array of { id, x, y, type } in world coordinates.
 */
export function getAnchors(obj) {
  switch (obj.type) {
    case 'line':
    case 'arrow':
      return [
        { id: 'p1', x: obj.x1, y: obj.y1, type: 'endpoint' },
        { id: 'p2', x: obj.x2, y: obj.y2, type: 'endpoint' },
      ];
    case 'circle':
      return [
        { id: 'center', x: obj.cx, y: obj.cy, type: 'center' },
        { id: 'radius', x: obj.cx + obj.r, y: obj.cy, type: 'scale' },
      ];
    case 'ellipse':
      return [
        { id: 'center', x: obj.cx, y: obj.cy, type: 'center' },
        { id: 'rx', x: obj.cx + obj.rx, y: obj.cy, type: 'scale' },
        { id: 'ry', x: obj.cx, y: obj.cy + obj.ry, type: 'scale' },
      ];
    case 'parabola': {
      const leftY = obj.a * (obj.xMin - obj.h) ** 2 + obj.k;
      const rightY = obj.a * (obj.xMax - obj.h) ** 2 + obj.k;
      return [
        { id: 'vertex', x: obj.h, y: obj.k, type: 'center' },
        { id: 'left', x: obj.xMin, y: leftY, type: 'curve' },
        { id: 'right', x: obj.xMax, y: rightY, type: 'curve' },
      ];
    }
    case 'sine':
    case 'cosine': {
      const period = 2 * Math.PI / obj.B;
      const midX = (obj.xMin + obj.xMax) / 2;
      const midY = obj.A * Math.sin(obj.B * (midX - obj.C)) + obj.D;
      const leftY = obj.A * Math.sin(obj.B * (obj.xMin - obj.C)) + obj.D;
      const rightY = obj.A * Math.sin(obj.B * (obj.xMax - obj.C)) + obj.D;
      return [
        { id: 'left', x: obj.xMin, y: leftY, type: 'endpoint' },
        { id: 'right', x: obj.xMax, y: rightY, type: 'endpoint' },
        { id: 'peak', x: midX, y: midY, type: 'curve' },
        { id: 'midline', x: midX, y: obj.D, type: 'scale' },
      ];
    }
    case 'axes':
      return [
        { id: 'origin', x: obj.ox, y: obj.oy, type: 'center' },
        { id: 'xEnd', x: obj.ox + obj.xLen, y: obj.oy, type: 'scale' },
        { id: 'yEnd', x: obj.ox, y: obj.oy + obj.yLen, type: 'scale' },
      ];
    case 'image':
      return [
        { id: 'tl', x: obj.x, y: obj.y, type: 'endpoint' },
        { id: 'tr', x: obj.x + obj.width, y: obj.y, type: 'endpoint' },
        { id: 'br', x: obj.x + obj.width, y: obj.y + obj.height, type: 'endpoint' },
        { id: 'bl', x: obj.x, y: obj.y + obj.height, type: 'endpoint' },
      ];
    default:
      return [];
  }
}

/**
 * Handle anchor drag for an object.
 * Mutates the object in place based on anchor movement.
 */
export function onAnchorDrag(obj, anchorId, newX, newY) {
  touchObject(obj);

  switch (obj.type) {
    case 'line':
    case 'arrow':
      if (anchorId === 'p1') { obj.x1 = newX; obj.y1 = newY; }
      else if (anchorId === 'p2') { obj.x2 = newX; obj.y2 = newY; }
      break;

    case 'circle':
      if (anchorId === 'center') { obj.cx = newX; obj.cy = newY; }
      else if (anchorId === 'radius') { obj.r = Math.hypot(newX - obj.cx, newY - obj.cy); }
      break;

    case 'ellipse':
      if (anchorId === 'center') { obj.cx = newX; obj.cy = newY; }
      else if (anchorId === 'rx') { obj.rx = Math.hypot(newX - obj.cx, newY - obj.cy); }
      else if (anchorId === 'ry') { obj.ry = Math.hypot(newX - obj.cx, newY - obj.cy); }
      break;

    case 'parabola':
      if (anchorId === 'vertex') { obj.h = newX; obj.k = newY; }
      else if (anchorId === 'left') {
        obj.xMin = newX;
        const dx = obj.xMin - obj.h;
        if (dx !== 0) obj.a = (newY - obj.k) / (dx * dx);
      }
      else if (anchorId === 'right') {
        obj.xMax = newX;
        const dx = obj.xMax - obj.h;
        if (dx !== 0) obj.a = (newY - obj.k) / (dx * dx);
      }
      break;

    case 'sine':
    case 'cosine':
      if (anchorId === 'left') {
        obj.xMin = newX;
        // Adjust phase C to keep curve passing through point
        const dx = newX - obj.C;
        if (dx !== 0) obj.C = newX - Math.asin((newY - obj.D) / obj.A) / obj.B;
      }
      else if (anchorId === 'right') {
        obj.xMax = newX;
        const dx = newX - obj.C;
        if (dx !== 0) obj.C = newX - Math.asin((newY - obj.D) / obj.A) / obj.B;
      }
      else if (anchorId === 'peak') {
        obj.A = newY - obj.D;  // Amplitude
      }
      else if (anchorId === 'midline') {
        obj.D = newY;  // Vertical shift
      }
      break;

    case 'axes':
      if (anchorId === 'origin') { obj.ox = newX; obj.oy = newY; }
      else if (anchorId === 'xEnd') { obj.xLen = newX - obj.ox; }
      else if (anchorId === 'yEnd') { obj.yLen = newY - obj.oy; }
      break;

    case 'image':
      // Corner drag - resize
      if (anchorId === 'tl') { obj.width = obj.x + obj.width - newX; obj.height = obj.y + obj.height - newY; obj.x = newX; obj.y = newY; }
      else if (anchorId === 'tr') { obj.width = newX - obj.x; obj.height = obj.y + obj.height - newY; obj.y = newY; }
      else if (anchorId === 'br') { obj.width = newX - obj.x; obj.height = newY - obj.y; }
      else if (anchorId === 'bl') { obj.width = obj.x + obj.width - newX; obj.height = newY - obj.y; obj.x = newX; }
      break;
  }
}
