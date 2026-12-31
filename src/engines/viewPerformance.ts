export function approach(current:number,target:number,damping:number,dt:number){
  const next=current+(target-current)*(1-Math.exp(-Math.max(0,dt)*damping));
  return Math.abs(next-target)<.0001?target:next;
}
export function angleTarget(current:number,target:number){
  return current+Math.atan2(Math.sin(target-current),Math.cos(target-current));
}
export function renderInterval(active:boolean,cost:number){
  // High refresh during interaction; lower the budget when measured work is expensive.
  if(!active)return 1000/30;
  return cost>25?1000/30:cost>16?1000/45:1000/60;
}
export function cameraCacheValid(old:{yaw:number;pitch:number;scale:number;cx:number;cy:number}|null,now:{yaw:number;pitch:number;scale:number;cx:number;cy:number},margin:number){
  return !!old&&Math.abs(old.yaw-now.yaw)<.0001&&Math.abs(old.pitch-now.pitch)<.0001&&Math.abs(old.scale-now.scale)<.0001&&Math.abs(old.cx-now.cx)<=margin&&Math.abs(old.cy-now.cy)<=margin;
}
