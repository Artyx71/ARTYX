export const waves = `
float lensRadius(float height){
 return 6.3*(1.-smoothstep(.26,1.4,abs(height)));
}
vec3 train(vec2 p,float t,vec2 k,float speed,float scale,float steep,float phase){
 float a=dot(k,p)-speed*t+phase;
 float h=sin(a)-steep*cos(2.*a);
 float dh=cos(a)+2.*steep*sin(2.*a);
 return scale*vec3(h,dh*k);
}
vec3 swell(vec2 p,float t) {
 return train(p,t,vec2(.27,.55),1.08,.32,.145,1.2)
      + train(p,t,vec2(-.49,.32),.91,.17,.10,.45)
      + train(p,t,vec2(.65,1.07),1.69,.105,.14,2.1)
      + train(p,t,vec2(-1.22,.81),1.86,.043,.11,.8);
}
float sightlineThroughSurface(vec3 direction,float t) {
 float radius=max(.45,lensRadius(cameraPosition.y));
 float horizontal=max(length(direction.xz),.0001);
 vec2 hit=cameraPosition.xz+direction.xz/horizontal*radius;
 return direction.y*radius/horizontal+cameraPosition.y-swell(hit,t).x;
}
`;
