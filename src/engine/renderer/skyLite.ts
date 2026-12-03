/**
 * Cheap sky shader. Used for lab "chamber" backdrops, and for the space sky while the full Milky Way
 * cubemap and star field are still being built in the background (or if a GPU cannot build them).
 */
export const SKY_LITE_FS = `#version 300 es
precision highp float;
precision highp int;
in vec2 vUv; out vec4 outColor; uniform mat4 uInvViewProj; uniform int uMode; uniform vec3 uTint; uniform float uTime;
float hash(vec3 p){p=fract(p*0.3183099+vec3(.1,.2,.3));p*=17.;return fract(p.x*p.y*p.z*(p.x+p.y+p.z));}
float noise(vec3 x){vec3 i=floor(x),f=fract(x);f=f*f*(3.-2.*f);
return mix(mix(mix(hash(i),hash(i+vec3(1,0,0)),f.x),mix(hash(i+vec3(0,1,0)),hash(i+vec3(1,1,0)),f.x),f.y),
mix(mix(hash(i+vec3(0,0,1)),hash(i+vec3(1,0,1)),f.x),mix(hash(i+vec3(0,1,1)),hash(i+vec3(1,1,1)),f.x),f.y),f.z);}
vec4 chamber(vec3 d){ float h=d.y; vec3 col=mix(vec3(.0025,.0035,.009),vec3(.008,.012,.028),smoothstep(-.1,.5,h)); vec3 tint=mix(vec3(.24,.34,1.),uTint,.3);
 col+=tint*.058*exp(-pow((h+.02)*4.2,2.));
 float ang=atan(d.z,d.x);
 float ribs=smoothstep(.985,1.,cos(ang*24.))*smoothstep(-.05,.1,h)*smoothstep(.62,.12,h);
 col+=tint*ribs*.045;
 float rings=exp(-pow((h-.3)*70.,2.))+exp(-pow((h-.58)*55.,2.))*.6; col+=tint*rings*.04;
 float shaft=pow(max(0.,noise(vec3(ang*5.,uTime*.05,0.))-.35),2.)*smoothstep(0.,.6,h)*smoothstep(1.,.5,h); col+=tint*shaft*.055;
 col+=(hash(floor(d*190.))>.996?tint*.12:vec3(0))*smoothstep(.1,.5,h);
 return vec4(col,1.); }
void main(){ vec2 n=vUv*2.-1.; vec4 a=uInvViewProj*vec4(n,-1,1),b=uInvViewProj*vec4(n,1,1); vec3 d=normalize(b.xyz/b.w-a.xyz/a.w);
 if(uMode==0){ vec3 col=vec3(.0025,.0035,.008)+vec3(.02,.016,.03)*exp(-pow(dot(d,normalize(vec3(.35,.82,-.45)))*3.2,2.));
  for(int k=0;k<2;k++){ float f=k==0?260.:520.; float h=hash(floor(d*f)+float(k)*7.); col+=h>.985?vec3(.85,.9,1.)*(h-.985)*(k==0?55.:30.):vec3(0); }
  outColor=vec4(col,1.); return; }
 outColor=chamber(d); }`;
