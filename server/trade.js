// виртуальные сделки: реальных денег, биржи и счёта нет. Правила в /mnt/project-files/research/live-score-plan.md
import{isOpen,swingsM5,atrM5}from"./rules.js";
export const NEED=7,SPR=.4,VARS={"3_3h":[3,true],"5_3h":[5,true],"3_day":[3,false],"5_day":[5,false]};
// стоп: последний подтверждённый экстремум M5 (или более дальняя цена после него) плюс спред, но не ближе одного среднего размаха M5
export function plan(side,mid,c5){const W=swingsM5(c5),a=side>0?W.L:W.H,z=a[a.length-1];if(!z)return null;const e=mid+side*SPR/2,seg=c5.slice(z.i),x=side>0?Math.min(...seg.map(c=>c.l)):Math.max(...seg.map(c=>c.h)),d=Math.max(side*(e-x)+SPR,atrM5(c5));return{entry:e,stop:e-side*d,risk:d}}
// m1: минутные свечи по возрастанию. В одной свече и стоп, и тейк: считаем стоп
export function walk(t,m1){const s=t.side,h=SPR/2,t0=Date.parse(t.ts),res={...(t.res||{})};for(const[k,[n,lim]]of Object.entries(VARS)){if(res[k])continue;const tp=t.entry+s*n*t.risk,out=(c,px,why)=>res[k]={t:new Date(c.t).toISOString(),px,why,r:+(s*(px-t.entry)/t.risk).toFixed(3)};
  for(const c of m1){if(c.t<t0)continue;if(!isOpen(c.t)){out(c,c.o-s*h,"конец дня");break}if(lim&&c.t>=t0+108e5){out(c,c.o-s*h,"3 часа");break}
    const bad=(s>0?c.l:c.h)-s*h,good=(s>0?c.h:c.l)-s*h,op=c.o-s*h;if(s*(bad-t.stop)<=0){out(c,s*(op-t.stop)<0?op:t.stop,"стоп");break}if(s*(good-tp)>=0){out(c,tp,"тейк");break}}}return res}
