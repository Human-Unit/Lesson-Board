// Single source of truth for tool categories and search. No drawing engine dependencies.
const aliasesRU = {
  pen: 'ручка перо карандаш рисовать',
  eraser: 'ластик стереть',
  objecteraser: 'ластик объект удалить',
  highlighter: 'маркер',
  laser: 'указка лазер',
  select: 'выбор выделение',
  pan: 'рука перемещение',
  text: 'текст',
  sticky: 'заметка стикер',
  image: 'картинка изображение',
  latex: 'формулы формула',
  'math:fraction': 'дроби доли',
  'math:pie': 'дроби круг',
  'math:numberline': 'числовая прямая',
  'math:percent': 'процент',
  'math:timer': 'таймер',
  'math:answer': 'ответ',
  'shape:triangle': 'треугольник',
  'math:triangle': 'треугольник',
  'shape:rect': 'прямоугольник',
  'shape:circle': 'окружность круг',
  'shape:square': 'квадрат',
  'lesson-frame': 'рамка урок',
  'student-area': 'ученик',
  history: 'история',
  snapshot: 'сохранить',
  minimap: 'карта',
  line: 'линия',
  arrow: 'стрелка'
};
const item = (id, label, icon, key = '', aliases = '') => ({
  id,
  label,
  icon,
  key,
  aliases: aliases + ' ' + (aliasesRU[id] || '')
});
export const groups = [
  {
    id: 'select',
    label: 'Selection & navigation',
    icon: 'mouse-pointer-2',
    defaultId: 'select',
    items: [
      item('select', 'Select / move', 'mouse-pointer-2', 'Q', 'pointer object'),
      item('pan', 'Pan canvas', 'hand', 'V / H', 'drag move view space')
    ]
  },
  {
    id: 'draw',
    label: 'Drawing',
    icon: 'pencil',
    defaultId: 'pen',
    items: [
      item('pen', 'Pen', 'pencil', 'P', 'draw pencil ink'),
      item('highlighter', 'Highlighter', 'highlighter', '', 'marker highlight'),
      item('laser', 'Laser pointer', 'crosshair', '', 'pointer highlight'),
      item('recognition', 'Recognize lines / circles', 'scan', '', 'automatic shape recognition')
    ]
  },
  {
    id: 'erase',
    label: 'Eraser',
    icon: 'eraser',
    defaultId: 'eraser',
    items: [
      item('eraser', 'Stroke eraser', 'eraser', 'E', 'rubber'),
      item('objecteraser', 'Object eraser', 'box-select', '', 'delete drawing')
    ]
  },
  {
    id: 'geometry',
    label: 'Geometry',
    icon: 'shapes',
    items: [
      item('shape:rect', 'Rectangle', 'square', 'S'),
      item('shape:square', 'Square', 'square'),
      item('shape:ellipse', 'Ellipse', 'circle'),
      item('shape:circle', 'Circle', 'circle'),
      item('shape:triangle', 'Triangle · outline', 'triangle'),
      item(
        'math:triangle',
        'Triangle · measured',
        'triangle',
        '',
        'interactive triangle measured vertices angle side'
      ),
      item('shape:right', 'Right triangle', 'triangle'),
      item('shape:rhombus', 'Rhombus', 'diamond'),
      item('shape:trapezoid', 'Trapezoid', 'shapes'),
      item('shape:parallelogram', 'Parallelogram', 'shapes'),
      item('shape:polygon', 'Polygon', 'pentagon'),
      item('line', 'Line', 'minus', 'L'),
      item('arrow', 'Arrow', 'arrow-up-right', 'A'),
      item('shape:axes', 'Coordinate axes', 'axis-3d', '', 'coordinate plane'),
      item('shape:frame', 'Frame', 'frame')
    ]
  },
  {
    id: 'math',
    label: 'Mathematics',
    icon: 'chart-spline',
    items: [
      item('latex', 'LaTeX formula', 'square-function', 'M', 'content math equation formula'),
      item(
        'shape:angle',
        'Adjustable angle',
        'drafting-compass',
        '',
        'geometry degree ray angle measure угол'
      ),
      item(
        'math:plot',
        'Function plotter',
        'chart-spline',
        '',
        'graph plot builder equation function график функция'
      ),
      item(
        'math:fraction',
        'Fractions',
        'chart-bar',
        '',
        'fraction bar numerator denominator square grid vertical horizontal дробь'
      ),
      item('math:pie', 'Fraction circle', 'chart-pie', '', 'pie fraction'),
      item('math:numberline', 'Number line', 'ruler', '', 'axis integers'),
      item('math:percent', 'Percentage bar', 'percent', '', 'percent percentage')
    ]
  },
  {
    id: 'instruments',
    label: 'Instruments',
    icon: 'drafting-compass',
    items: [
      item('math:ruler', 'Ruler', 'ruler', '', 'measure scale линейка'),
      item('math:protractor', 'Protractor', 'drafting-compass', '', 'angle degrees транспортир'),
      item('math:compass', 'Compass & arcs', 'drafting-compass', '', 'compass циркуль'),
      item('math:setsquare', 'Set square', 'triangle', '', 'triangle ruler')
    ]
  },
  {
    id: 'content',
    label: 'Content',
    icon: 'type',
    defaultId: 'text',
    items: [
      item('text', 'Text', 'type', 'T'),
      item('sticky', 'Sticky note', 'sticky-note', 'N', 'note'),
      item('gifs', 'GIFs', 'image', '', 'search animated images гиф'),
      item('image', 'Image', 'image', 'I', 'picture upload paste gif animation гиф')
    ]
  },
  {
    id: 'teaching',
    label: 'Teaching',
    icon: 'book-open',
    items: [
      item('lesson-frame', 'Lesson frame', 'frame', '', 'exercise section'),
      item('student-area', 'Student working area', 'layout-template', '', 'student workspace'),
      item('math:timer', 'Exercise timer', 'timer', '', 'countdown clock'),
      item('math:answer', 'Reveal answer card', 'eye-off', '', 'hide solution reveal answer')
    ]
  },
  {
    id: 'board',
    label: 'Board management',
    icon: 'layers',
    items: [
      item('minimap', 'Minimap', 'map', '', 'navigation overview'),
      item('history', 'Lesson history', 'history', '', 'saved lessons'),
      item('snapshot', 'Save lesson snapshot', 'save', '', 'backup local'),
      item('arrange', 'Arrange selection', 'layers', '', 'layer group lock order front back'),
      item('frames', 'Navigate lesson frames', 'list', '', 'jump lesson section')
    ]
  }
];
export function searchTools(query, catalog = groups) {
  const q = String(query || '')
    .toLowerCase()
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  let out = [];
  for (const g of catalog)
    for (const t of g.items) {
      const hay = (t.label + ' ' + t.aliases + ' ' + t.key + ' ' + g.label).toLowerCase();
      if (q.every((s) => hay.includes(s)))
        out.push({
          ...t,
          group: g.id,
          groupLabel: g.label,
          rank: q.length
            ? t.label.toLowerCase() === q.join(' ')
              ? 0
              : t.label.toLowerCase().startsWith(q.join(' '))
                ? 1
                : 2
            : 0
        });
    }
  return out.sort((a, b) => a.rank - b.rank);
}
export function groupForTool(tool, shape) {
  if (tool === 'shapes') tool = 'shape:' + shape;
  for (const g of groups) if (g.items.some((t) => t.id === tool)) return { group: g.id, id: tool };
  return null;
}
