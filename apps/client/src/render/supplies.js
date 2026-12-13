import {drawGlove} from './field-art.js';
import {LEGENDARY,LEGENDARY_KINDS} from '../../../../packages/content/src/legendary-config.js';

export const supplyTypes = {
    haste: {icon: '🌪️', name: '질풍', color: '#67e8f9', duration: 600},
    gauntlet: {icon:'✊', name:'인피니티 건틀렛', color:'#ffcf63', duration:LEGENDARY.gauntlet.ticks},
    hourglass: {icon:'⏳', name:'존야의 모래시계', color:'#ffcf63', duration:LEGENDARY.hourglass.ticks},
    shinra: {icon:'🪐', name:'신라천정', color:'#ffcf63', duration:LEGENDARY.shinra.ticks},
    giant: {icon:'🧪', name:'거인화 물약', color:'#ffcf63', duration:LEGENDARY.giant.ticks}
};

// The same silhouettes on the control, supply, minimap and world badge.
export function legendaryIcon(kind,size=44) {
    if(kind==='gauntlet')return gloveIcon(size);
    const canvas=document.createElement('canvas');
    canvas.width=canvas.height=size;
    canvas.setAttribute('aria-hidden','true');
    const c=canvas.getContext('2d');
    c.translate(size/2,size/2);c.scale(size/28,size/28);c.lineJoin='round';
    function fill(color,edge,width=1.5){
        c.fillStyle=color;c.fill();
        if(edge){c.strokeStyle=edge;c.lineWidth=width;c.stroke();}
    }
    function disk(x,y,r,color,edge){
        c.beginPath();c.arc(x,y,r,0,2*Math.PI);fill(color,edge);
    }
    function line(x,y,u,v,color,width){
        c.beginPath();c.moveTo(x,y);c.lineTo(u,v);
        c.lineWidth=width;c.strokeStyle=color;c.stroke();
    }
    if(kind==='hourglass'){
        c.beginPath();c.moveTo(-7,-9);c.lineTo(7,-9);c.lineTo(1,0);
        c.lineTo(7,9);c.lineTo(-7,9);c.lineTo(-1,0);c.closePath();
        fill('#fff3c4','#89511b');
        c.beginPath();c.moveTo(-4,-7);c.lineTo(4,-7);c.lineTo(0,0);
        c.moveTo(-5,8);c.lineTo(5,8);c.lineTo(0,2);fill('#e08b16');
        for(const y of [-10,10]){
            line(-10,y,10,y,'#894417',5);line(-9,y,9,y,'#ffda75',2.5);
        }
    }else if(kind==='giant'){
        c.rotate(.28);c.beginPath();c.roundRect(-3.5,-10,7,9,2);fill('#adffda','#136061');
        disk(0,3.5,8.6,'#54e6ac','#104c46');
        c.beginPath();c.roundRect(-5,-12,10,4,1);fill('#e19450','#5c3513');
        line(-7,1,7,1,'#146f61',1.7);line(0,2,0,9,'#fff',2);line(-3.5,5.5,3.5,5.5,'#fff',2);
    }else if(kind==='shinra'){
        disk(0,0,9,'#d58835','#764016');disk(-2,-2,6,'#ffd280');
        c.beginPath();c.ellipse(0,0,12,4,-.42,0,Math.PI*2);
        c.strokeStyle='#7f4519';c.lineWidth=3.5;c.stroke();
        c.strokeStyle='#fffbdd';c.lineWidth=1.8;c.stroke();disk(-3,-5,1.6,'#fff9ce');
    }
    return canvas;
}

export function legendarySource(r,kind){
    if(kind==='gauntlet')return gloveSource(r);
    return (r.legendaryIcons??={})[kind]??=legendaryIcon(kind,96);
}

export function badgeSource(r,kind,active){
    const key=kind+(active?'-active':'');
    const cache=r.legendaryBadges??={};
    if(cache[key])return cache[key];
    const c=document.createElement('canvas');c.width=c.height=96;
    const ctx=c.getContext('2d');
    ctx.beginPath();ctx.arc(48,48,43,0,2*Math.PI);
    ctx.fillStyle=active?'#fff3bc':'#101c30';ctx.fill();
    ctx.strokeStyle='#081524';ctx.lineWidth=10;ctx.stroke();
    ctx.strokeStyle=active?'#e99627':'#ffd37a';ctx.lineWidth=5;ctx.stroke();
    ctx.drawImage(legendarySource(r,kind),12,12,72,72);
    return cache[key]=c;
}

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
    if (LEGENDARY_KINDS.includes(kind)) {
        const seconds = Math.max(0,Math.ceil((row[landed ? 5 : 4]-tick)/60));
        const size = Math.max(36,10/zoom), labelSize = Math.max(19,10/zoom);
        painter.circle(x,y,43,'#30281e',landed ? .9 : .45);
        painter[landed ? 'circle' : 'dashedCircle'](x,y,43,color,1,Math.max(4,1.6/zoom));
        renderer.image(legendarySource(renderer,kind),x,y,size,key);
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
