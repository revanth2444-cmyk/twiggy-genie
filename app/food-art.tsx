import { useId } from 'react';
export default function FoodArt({ variant = 0, hero = false }: {variant?:number;hero?:boolean}) {
  const palettes = [
    ['#e8aa48','#f8d67b','#bd572f','#75914d'],
    ['#d88649','#f3bd6e','#a84831','#59825a'],
    ['#d7b777','#f6e3ad','#bf6137','#698e57'],
    ['#bc774e','#e4ad67','#953f2e','#7e9c53']
  ];
  const p = palettes[variant % 4];
  const uid=useId().replace(/:/g,'');
  const rand = (n:number) => { let x=Math.imul(n ^ 0x9e3779b9,0x85ebca6b); x=Math.imul(x ^ (x>>>13),0xc2b2ae35); return ((x ^ (x>>>16))>>>0)/4294967296; };
  const round = (n:number) => Math.round(n*1000)/1000;
  return <svg className={hero ? 'food-art hero-art' : 'food-art'} viewBox="0 0 320 260" role="img" aria-label="Illustrated food bowl">
    <defs>
      <radialGradient id={'bowl'+uid}><stop stopColor="#fff6df"/><stop offset=".82" stopColor="#e4d6b6"/><stop offset="1" stopColor="#a99b7b"/></radialGradient>
      <radialGradient id={'food'+uid}><stop stopColor={p[1]}/><stop offset="1" stopColor={p[0]}/></radialGradient>
    </defs>
    <ellipse cx="161" cy="219" rx="115" ry="20" fill="#12291c" opacity=".22"/>
    <ellipse cx="160" cy="129" rx="120" ry="108" fill={'url(#bowl'+uid+')'} transform="rotate(-12 160 129)"/>
    <ellipse cx="160" cy="128" rx="104" ry="92" fill={'url(#food'+uid+')'} transform="rotate(-12 160 128)"/>
    {Array.from({length:155},(_,i) => {
      const a=rand(i+1)*Math.PI*2, r=Math.sqrt(rand(i+290));
      const x=round(160+91*r*Math.cos(a)), y=round(128+80*r*Math.sin(a));
      return <ellipse key={i} cx={x} cy={y} rx={3+rand(i+5)*4} ry={1.6+rand(i+9)*1.8} fill={[p[0],p[1],'#f5d990','#d99141'][i%4]} transform={'rotate('+rand(i+40)*180+' '+x+' '+y+')'}/>;
    })}
    {Array.from({length:15},(_,i) => {
      const a=rand(i+700)*6.28,r=Math.sqrt(rand(i+730)),x=round(160+74*r*Math.cos(a)),y=round(128+65*r*Math.sin(a));
      return <g key={i} transform={'translate('+x+' '+y+') rotate('+rand(i+900)*90+')'}>
        <rect x="-8" y="-6" width="16" height="12" rx="3" fill={i%3===0?p[2]:'#d17b37'}/>
        <path d="M-5 -3 L4 -4" stroke="#f5bc68" strokeWidth="2" opacity=".8"/>
      </g>;
    })}
    {Array.from({length:22},(_,i) => {
      const a=rand(i+1100)*6.28,r=Math.sqrt(rand(i+1200)),x=round(160+83*r*Math.cos(a)),y=round(128+71*r*Math.sin(a));
      return <ellipse key={i} cx={x} cy={y} rx="6" ry="2.8" fill={p[3]} transform={'rotate('+rand(i+1300)*180+' '+x+' '+y+')'}/>;
    })}
    <g transform="translate(213 74) rotate(25)"><path d="M-15 0 A15 15 0 0 1 15 0 Z" fill="#719943"/><path d="M-11 -2 A11 11 0 0 1 11 -2 Z" fill="#c6d96d"/></g>
    <g transform="translate(104 158) rotate(-35)"><circle r="9" fill="#a94a33"/><circle r="6" fill="#e98a58"/><path d="M-4 0 H4 M0 -4 V4" stroke="#f5b071" strokeWidth="1.5"/></g>
  </svg>;
}
