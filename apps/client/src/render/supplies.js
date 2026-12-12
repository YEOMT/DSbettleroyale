import {drawGlove} from './field-art.js';

export const supplyTypes = {
    attack: {icon: '🔥', name: '광폭', color: '#fb923c', duration: 600},
    haste: {icon: '🌪️', name: '질풍', color: '#67e8f9', duration: 600},
    guard: {icon: '🛡️', name: '철벽', color: '#c4b5fd', duration: 600},
    gauntlet: {name: '인피니티 건틀렛', color: '#ffcf63', duration: 420}
};

// One raster for both hands, landing marker and minimap per renderer.
export function gloveIcon(size = 44) {
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = size;
    canvas.setAttribute('aria-hidden','true');
    drawGlove(canvas.getContext('2d'),size/2,size/2,size/66,.28);
    return canvas;
}
export function gloveSource(renderer) {
    return renderer.gloveSource ??= gloveIcon(128);
}

export function drawSupply(renderer, painter, row, zoom, solo, tick) {
    if (!row) return;
    const [x, y, landed, kind] = row;
    const type = supplyTypes[kind];
    const color = type?.color || '#67e8f9';
    const radius = solo ? 65 : 52;
    const key = type ? 'combat-supply' : 'supply';
    if (kind === 'gauntlet') {
        const seconds = Math.max(0,Math.ceil((row[landed ? 5 : 4]-tick)/60));
        const size = Math.max(36,10/zoom), labelSize = Math.max(19,10/zoom);
        painter.circle(x,y,43,'#30281e',landed ? .9 : .45);
        painter[landed ? 'circle' : 'dashedCircle'](x,y,43,color,1,Math.max(4,1.6/zoom));
        renderer.image(gloveSource(renderer),x,y,size,key);
        renderer.text(type.name + (landed ? ' · ' : ' 접근 · ') + seconds + '초',
            x,y+Math.max(48,size)+labelSize,labelSize,color,key+'-label',true);
        return;
    }
    painter.circle(x, y, radius, '#164e63', landed || !solo ? 1 : .33);
    painter[landed ? 'circle' : 'dashedCircle'](x, y, radius, color, 1, 4);
    if (solo) renderer.glyph(type?.icon || (landed ? '📦' : '↓'), x, y, Math.max(22.5, 6 / zoom), key);
    else if (zoom > .2) renderer.text(landed ? '📦' : '↓', x, y, 36, '#164e63', key);
    if (zoom > .2) renderer.text(type ? type.name + (landed ? ' 보급' : ' 접근') : 'SUPPLY +2 XP',
        x, y + radius + 21, 19, color, key + '-label');
}
