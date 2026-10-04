export function planPreviewRect(width:number,height:number,top:number,aspect:number):{left:number;top:number;width:number;height:number} {
  const sidebar=width>900?320:width>600?260:0;
  const available=Math.max(1,width-sidebar), areaWidth=width>900?available/2:available;
  const areaHeight=Math.max(1,(height-top-66)/(width>900?1:2));
  const w=Math.min(areaWidth,areaHeight*aspect),h=w/aspect;
  return {left:sidebar+(width>900?areaWidth:0)+(areaWidth-w)/2,top:top+(width>900?0:areaHeight)+(areaHeight-h)/2,width:w,height:h};
}
