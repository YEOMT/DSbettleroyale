import {classroomContract} from './classroom-contracts.mjs';
import assert from 'node:assert/strict';
import {giveLegendary} from '../../packages/engine/src/combat/legendary.js';

export const cases=['front','rear','front-overlap','rear-overlap','center','tangent','limit','outside',
    'cross','chase','wall-front','wall-behind','crowd','boundary','concealed','latency'];
export const near=(x,y)=>assert.ok(Math.abs(x-y)<.001,x+' vs '+y);

export function prepare(w,key){
    const g=w.game,[p,q,z]=g.participants,v=(x,y=0)=>new w.Vec2(x,y),r=p.radius+q.radius;
    p.legendary=null;
    g.walls=[];g.smokes=[];
    for(const [i,a] of g.participants.entries()){
        a.pos=v(i*280,1550);a.vel=v(0);a.stunned=a.basicCooldown=a.cooldown=a.spawnProtectionUntilFrame=0;
        a.hp=a.maxHp;a.smokeRevealEnd=0;
        w.BRRework.state(a).impulse=null;
    }
    const origin=key==='boundary'?g.worldRadius-200:0;
    p.pos=v(origin);
    let dest=660,preview,hit=true;
    switch(key){
        case 'front':q.pos=v(r);dest=0;break;
        case 'rear':q.pos=v(-r);hit=false;break;
        case 'front-overlap':q.pos=v(.65*r);dest=0;break;
        case 'rear-overlap':q.pos=v(-.65*r);hit=false;break;
        case 'center':q.pos=v(0);hit=false;break;
        case 'tangent':q.pos=v(165,r);dest=165;break;
        case 'limit':q.pos=v(660+r);break;
        case 'outside':q.pos=v(661+r);hit=false;break;
        case 'cross':q.pos=v(22,r+2);preview=660;dest=null;break;
        case 'chase':q.pos=v(-r-2);preview=660;dest=null;break;
        case 'wall-front':
        case 'wall-behind':
            g.walls=[new w.Wall(280,0,2,500,0)];g.walls[0].spinSpeed=0;
            hit=key==='wall-front';q.pos=v(hit?180:360);dest=hit?180-r:279-p.radius;break;
        case 'crowd':q.pos=v(r+19);z.pos=v(r+24);dest=19;break;
        case 'boundary':dest=200-p.radius-4;hit=false;break;
        case 'concealed':g.smokes=[new w.SmokeCover(240,0,110,7)];q.pos=v(240);dest=240-r;preview=660;break;
        case 'latency':q.pos=v(240);dest=240-r;break;
        default:throw Error(key);
    }
    const start=[p,q,z].map(a=>v(a.pos.x,a.pos.y));
    let travel=0;
    g.rebuildSpatialGrid();assert.ok(giveLegendary(w,g,p,'gauntlet'));
    return {p,q,z,origin,hit,preview:preview??dest,radius:p.radius,
        beforeContact(){
            // Put even overlapping test bodies at exactly the declared coordinates
            // on the first travel tick, after the normal 15-tick separation pass.
            [p,q,z].forEach((a,i)=>{a.pos=start[i];a.vel=v(0);});
            // Measure attack travel before the independent body-separation pass.
            const punch=p.legendary.punch,resolve=punch.contact;
            punch.contact=(game,from,to)=>{
                resolve(game,from,to);
                travel+=p.pos.x-from.x;
            };
            if(key==='cross')q.vel=v(0,-25);
            if(key==='chase')w.brStartPlayerDash(q,v(1),45,45,0,0,0,'slip-dash','#fff');
            g.rebuildSpatialGrid();
        },
        check(){
            const loss=q.maxHp-q.hp;
            near(loss,hit?classroomContract().damage:0);near(z.maxHp-z.hp,0);
            assert.equal(p.legendary.charges,2);assert.equal(p.legendary.punch,null);
            if(dest!==null)near(travel,dest);
            if(dest!==null&&!['front-overlap','rear-overlap','center','crowd'].includes(key))near(p.pos.x-origin,dest);
            return {loss,travel,x:p.pos.x-origin,charges:p.legendary.charges};
        }
    };
}
