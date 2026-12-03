const CHART_SIZE = 240;
const CHART_DURATION = 600;
const CHART_OUTER_RADIUS = 110;
const CHART_INNER_RADIUS = 66;
const CHART_HOVER_OFFSET = 8;

const CHART_CATEGORY_COLORS = {
  'tag--food': '#d97706',
  'tag--transport': '#2563eb',
  'tag--entertainment': '#7c3aed',
  'tag--housing': '#0891b2',
};

const CHART_PALETTE = ['#db2777', '#65a30d', '#ea580c', '#4f46e5', '#0d9488', '#9333ea', '#ca8a04'];

function categoryColor(category, tagClass) {
  if (CHART_CATEGORY_COLORS[tagClass]) {
    return CHART_CATEGORY_COLORS[tagClass];
  }

  let hash = 0;
  for (const char of category.toLowerCase()) {
    hash = (hash * 31 + char.codePointAt(0)) >>> 0;
  }
  return CHART_PALETTE[hash % CHART_PALETTE.length];
}

class PieChart {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.scale = canvas.width / CHART_SIZE;
    this.sectors = [];
    this.total = 0;
    this.hovered = null;
    this.frameId = null;
    this.startTime = null;
    this.visible = true;
    this.reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');

    this.tick = this.tick.bind(this);
    this.onPointerMove = this.onPointerMove.bind(this);
    this.onPointerLeave = this.onPointerLeave.bind(this);
    this.onVisibilityChange = this.onVisibilityChange.bind(this);

    canvas.addEventListener('pointermove', this.onPointerMove);
    canvas.addEventListener('pointerleave', this.onPointerLeave);
    document.addEventListener('visibilitychange', this.onVisibilityChange);

    this.observer = new IntersectionObserver(([entry]) => {
      this.visible = entry.isIntersecting;
      if (!this.visible) {
        this.finish();
      }
    });
    this.observer.observe(canvas);

    this.draw();
  }

  update(items) {
    const total = items.reduce((sum, item) => sum + item.total, 0);
    const previous = new Map(this.sectors.map((sector) => [sector.category, sector]));
    const target = new Map(items.map((item) => [item.category, item]));

    const next = this.sectors.map((sector) => {
      const item = target.get(sector.category);
      return {
        category: sector.category,
        color: item ? item.color : sector.color,
        amount: item ? item.total : 0,
        from: sector.value,
        to: item ? item.total / total : 0,
        value: sector.value,
      };
    });

    for (const item of items) {
      if (!previous.has(item.category)) {
        next.push({
          category: item.category,
          color: item.color,
          amount: item.total,
          from: 0,
          to: item.total / total,
          value: 0,
        });
      }
    }

    this.sectors = next;
    this.total = total;
    this.hovered = next.find((sector) => sector.category === this.hovered?.category && sector.to > 0) || null;

    if (this.reducedMotion.matches || !this.visible || document.hidden) {
      this.finish();
      return;
    }

    this.startTime = null;
    if (this.frameId === null) {
      this.frameId = requestAnimationFrame(this.tick);
    }
  }

  tick(now) {
    if (this.startTime === null) {
      this.startTime = now;
    }

    const progress = Math.min((now - this.startTime) / CHART_DURATION, 1);
    const eased = 1 - (1 - progress) ** 3;

    for (const sector of this.sectors) {
      sector.value = sector.from + (sector.to - sector.from) * eased;
    }

    if (progress < 1) {
      this.draw();
      this.frameId = requestAnimationFrame(this.tick);
    } else {
      this.frameId = null;
      this.settle();
    }
  }

  finish() {
    if (this.frameId !== null) {
      cancelAnimationFrame(this.frameId);
      this.frameId = null;
    }

    for (const sector of this.sectors) {
      sector.value = sector.to;
    }
    this.settle();
  }

  settle() {
    this.sectors = this.sectors.filter((sector) => sector.to > 0);
    if (!this.sectors.includes(this.hovered)) {
      this.hovered = null;
    }
    this.draw();
  }

  draw() {
    const { ctx } = this;
    const center = CHART_SIZE / 2;

    ctx.setTransform(this.scale, 0, 0, this.scale, 0, 0);
    ctx.clearRect(0, 0, CHART_SIZE, CHART_SIZE);

    ctx.beginPath();
    ctx.arc(center, center, CHART_OUTER_RADIUS, 0, Math.PI * 2);
    ctx.arc(center, center, CHART_INNER_RADIUS, Math.PI * 2, 0, true);
    ctx.fillStyle = '#e2e8f0';
    ctx.fill();

    let start = -Math.PI / 2;
    for (const sector of this.sectors) {
      const end = start + sector.value * Math.PI * 2;
      sector.startAngle = start;
      sector.endAngle = end;

      if (end > start) {
        const radius = sector === this.hovered
          ? CHART_OUTER_RADIUS + CHART_HOVER_OFFSET
          : CHART_OUTER_RADIUS;

        ctx.beginPath();
        ctx.arc(center, center, radius, start, end);
        ctx.arc(center, center, CHART_INNER_RADIUS, end, start, true);
        ctx.closePath();
        ctx.fillStyle = sector.color;
        ctx.fill();

        if (sector.value < 1) {
          ctx.lineWidth = 2;
          ctx.strokeStyle = '#ffffff';
          ctx.stroke();
        }
      }

      start = end;
    }

    this.drawCenterText(center);
  }

  drawCenterText(center) {
    const { ctx } = this;
    const maxWidth = CHART_INNER_RADIUS * 2 - 16;
    const sector = this.hovered;

    const caption = sector ? sector.category : 'Усього';
    const value = sector
      ? `${Math.round((sector.amount / this.total) * 100)}%`
      : `${this.total.toFixed(2)} грн`;
    const note = sector ? `${sector.amount.toFixed(2)} грн` : 'витрат';

    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    ctx.fillStyle = '#475569';
    ctx.font = '600 12px Inter, system-ui, sans-serif';
    ctx.fillText(caption, center, center - 20, maxWidth);

    ctx.fillStyle = '#1e293b';
    ctx.font = '800 18px Manrope, system-ui, sans-serif';
    ctx.fillText(value, center, center, maxWidth);

    ctx.fillStyle = '#475569';
    ctx.font = '400 12px Inter, system-ui, sans-serif';
    ctx.fillText(note, center, center + 20, maxWidth);
  }

  sectorAt(event) {
    const rect = this.canvas.getBoundingClientRect();
    const x = ((event.clientX - rect.left) / rect.width) * CHART_SIZE - CHART_SIZE / 2;
    const y = ((event.clientY - rect.top) / rect.height) * CHART_SIZE - CHART_SIZE / 2;
    const distance = Math.hypot(x, y);

    if (distance < CHART_INNER_RADIUS || distance > CHART_OUTER_RADIUS + CHART_HOVER_OFFSET) {
      return null;
    }

    let angle = Math.atan2(y, x);
    if (angle < -Math.PI / 2) {
      angle += Math.PI * 2;
    }

    return this.sectors.find((sector) => angle >= sector.startAngle && angle < sector.endAngle) || null;
  }

  setHovered(sector) {
    if (sector === this.hovered) {
      return;
    }

    this.hovered = sector;
    this.canvas.style.cursor = sector ? 'pointer' : '';
    if (this.frameId === null) {
      this.draw();
    }
  }

  onPointerMove(event) {
    this.setHovered(this.sectorAt(event));
  }

  onPointerLeave() {
    this.setHovered(null);
  }

  onVisibilityChange() {
    if (document.hidden) {
      this.finish();
    }
  }

  destroy() {
    this.finish();
    this.observer.disconnect();
    this.canvas.removeEventListener('pointermove', this.onPointerMove);
    this.canvas.removeEventListener('pointerleave', this.onPointerLeave);
    document.removeEventListener('visibilitychange', this.onVisibilityChange);
  }
}
