const NOISE = `
float hash(vec3 p){p=fract(p*0.3183099+vec3(.1,.2,.3));p*=17.;return fract(p.x*p.y*p.z*(p.x+p.y+p.z));}
float noise(vec3 x){vec3 i=floor(x),f=fract(x);f=f*f*(3.-2.*f);
return mix(mix(mix(hash(i),hash(i+vec3(1,0,0)),f.x),mix(hash(i+vec3(0,1,0)),hash(i+vec3(1,1,0)),f.x),f.y),
mix(mix(hash(i+vec3(0,0,1)),hash(i+vec3(1,0,1)),f.x),mix(hash(i+vec3(0,1,1)),hash(i+vec3(1,1,1)),f.x),f.y),f.z);}
float fbm(vec3 p){float a=.5,s=0.;for(int i=0;i<5;i++){s+=a*noise(p);p=p*2.03+vec3(1.7,9.2,3.1);a*=.5;}return s;}
vec3 hash33(vec3 p){p=fract(p*vec3(.1031,.1030,.0973));p+=dot(p,p.yxz+33.33);return fract((p.xxy+p.yxx)*p.zyx);}
vec2 worley(vec3 p,float t){vec3 i=floor(p),f=fract(p);float d1=9.,d2=9.;
 for(int x=-1;x<=1;x++)for(int y=-1;y<=1;y++)for(int z=-1;z<=1;z++){vec3 g=vec3(x,y,z);vec3 h=hash33(i+g);
  vec3 r=g+.5+.5*sin(t+6.2831*h)-f;float d=dot(r,r);if(d<d1){d2=d1;d1=d;}else if(d<d2)d2=d;}
 return sqrt(vec2(d1,d2));}
`;
const HEAD = `#version 300 es
precision highp float;
precision highp int;
`;
export const MESH_VS = HEAD + `
layout(location=0) in vec3 aPos; layout(location=1) in vec3 aNormal; layout(location=2) in vec3 aColor;
layout(location=3) in vec4 iOffset; layout(location=4) in vec2 iRot;
uniform mat4 uModel,uViewProj; uniform bool uInstanced;
out vec3 vWorld,vNormal,vObj,vColor;
void main(){
  vec3 p=aPos,n=aNormal;
  vec4 w;
  if(uInstanced){
    float c=cos(iRot.x),s=sin(iRot.x),c2=cos(iRot.y),s2=sin(iRot.y);
    mat3 R=mat3(c,0,-s, 0,1,0, s,0,c)*mat3(1,0,0, 0,c2,s2, 0,-s2,c2);
    w=uModel*vec4(R*(p*iOffset.w)+iOffset.xyz,1.); vNormal=normalize(mat3(uModel)*(R*n));
  }else{ w=uModel*vec4(p,1.); vNormal=normalize(transpose(inverse(mat3(uModel)))*n); }
  vWorld=w.xyz; vObj=aPos; vColor=aColor; gl_Position=uViewProj*w;
}`;

export const MESH_FS = HEAD + `
in vec3 vWorld,vNormal,vObj,vColor; out vec4 outColor;
uniform vec3 uColor,uColor2,uCam,uAmbSky,uAmbGround;
uniform float uEmissive,uMetal,uRough,uOpacity,uTime,uSeed; uniform int uSurface;
uniform vec4 uLightPos[3]; uniform vec3 uLightColor[3]; uniform int uLights; uniform vec3 uRim; uniform vec4 uOcc; uniform mat4 uModel;
${NOISE}
vec3 env(vec3 r){ float h=r.y*.5+.5; vec3 c=mix(uAmbGround,uAmbSky,smoothstep(.2,.9,h));
  c+=vec3(.5,.65,1.)*pow(max(0.,1.-abs(r.y-.55)*3.5),3.)*.35; c+=vec3(.35,.25,.7)*pow(max(0.,dot(r,normalize(vec3(-.7,.25,.5)))),8.)*.5; return c; }
float crater(vec3 p,float f){vec3 i=floor(p*f),q=fract(p*f);float m=0.;
  for(int x=0;x<2;x++)for(int y=0;y<2;y++)for(int z=0;z<2;z++){vec3 o=vec3(x,y,z);vec3 c=i+o;float h=hash(c+uSeed);
  if(h>.55){float r=.18+.3*fract(h*7.3);float d=length(q-o)/r;m+=smoothstep(1.15,.9,d)*(smoothstep(.55,1.,d)*1.6-.6);}}return m;}

float landF(vec3 p){ return fbm(p*2.1+fbm(p*4.)*.55); }
float earthH(vec3 p,float c){ float e=smoothstep(.5,.64,c); float mt=1.-abs(noise(p*8.)*2.-1.); mt*=mt;
  return e*(.3+.55*mt*smoothstep(.56,.78,c)+.3*fbm(p*15.)); }
float cloudD(vec3 p){ float a=uTime*.006; p=vec3(p.x*cos(a)-p.z*sin(a),p.y,p.x*sin(a)+p.z*cos(a));
  vec3 w=vec3(fbm(p*2.2+3.),fbm(p*2.2+11.),fbm(p*2.2+19.))-.5;
  vec3 s=p*vec3(2.5,4.8,2.5)+w*2.6; float d=fbm(s)*.78+fbm(s*3.1)*.3;
  float lat=abs(p.y); d+=.1*exp(-pow((lat-.12)*7.,2.))+.12*exp(-pow((lat-.6)*6.,2.))-.05*exp(-pow((lat-.3)*8.,2.));
  return smoothstep(.5,.76,d); }
vec3 bumpN(vec3 N,float h){ vec3 dpx=dFdx(vWorld),dpy=dFdy(vWorld); float dhx=dFdx(h),dhy=dFdy(h);
  vec3 r1=cross(dpy,N),r2=cross(N,dpx); float det=dot(dpx,r1); vec3 g=sign(det)*(dhx*r1+dhy*r2); return normalize(abs(det)*N-g); }
vec3 plasma(float x){ vec3 a=vec3(.16,.015,0.),b=vec3(.8,.17,.015),c=vec3(1.,.46,.06),d=vec3(1.,.74,.26),e=vec3(1.,.93,.7);
  x=clamp(x,0.,1.)*4.; return x<1.?mix(a,b,x):x<2.?mix(b,c,x-1.):x<3.?mix(c,d,x-2.):mix(d,e,x-3.); }
void main(){
  vec3 N=normalize(vNormal),V=normalize(uCam-vWorld);
  if(!gl_FrontFacing && uSurface!=14) N=-N;
  vec3 albedo=uColor; float rough=uRough,metal=uMetal,alpha=uOpacity; vec3 emit=uColor*uEmissive;
  vec3 o=vObj+uSeed*3.17; float PR=length(uModel[0].xyz);
  vec3 Ls=uLights>0?normalize(uLightPos[0].w>.5?uLightPos[0].xyz-vWorld:uLightPos[0].xyz):vec3(0,1,0);
  float sh=1.;
  if(uOcc.w>0.&&uLights>0){ float t=dot(uOcc.xyz-vWorld,Ls); if(t>0.){ float dd=length(vWorld+Ls*t-uOcc.xyz); sh=smoothstep(uOcc.w*.95,uOcc.w*1.1,dd); } }
  if(uSurface==1){ float a=fbm(o*3.2),b=fbm(o*11.); albedo=mix(uColor,uColor2,smoothstep(.3,.72,a*.75+b*.35)); albedo*=.8+.4*b; albedo*=1.+.22*crater(o,4.5); rough=.92; }
  else if(uSurface==2){
    vec3 q=normalize(vObj); float R=length(uModel[0].xyz); float lat=abs(q.y);
    float c=landF(o); float land=smoothstep(.5,.516,c); float h=earthH(o,c);
    float det=fbm(o*9.), det2=noise(o*42.), moist=fbm(o*3.3+vec3(4.,1.,8.));
    float temp=1.-smoothstep(.12,.95,lat+(det-.5)*.22);
    vec3 grass=vec3(.12,.14,.04),forest=vec3(.03,.075,.022),jungle=vec3(.02,.065,.022),desert=vec3(.42,.27,.13),tundra=vec3(.17,.16,.12),rock=vec3(.15,.125,.105);
    vec3 veg=mix(grass,forest,smoothstep(.36,.62,moist)); veg=mix(veg,jungle,smoothstep(.72,1.,temp)*smoothstep(.45,.66,moist));
    float dry=smoothstep(.52,.38,moist)*smoothstep(.08,.22,lat)*smoothstep(.62,.4,lat);
    vec3 ground=mix(veg,desert,dry); ground=mix(ground,tundra,smoothstep(.55,.76,lat+(det-.5)*.15));
    float el=smoothstep(.5,.95,h); ground=mix(ground,rock*(.7+.6*det),el*.85);
    float snow=smoothstep(.72,.95,h+(lat-.25)*.45); ground=mix(ground,vec3(.8,.82,.86),snow);
    ground*=.78+.45*det+.2*(det2-.5);
    float depth=smoothstep(.516,.36,c); vec3 sea=mix(vec3(.02,.17,.2),vec3(.005,.04,.14),pow(depth,.55)); sea=mix(sea,vec3(.03,.2,.17),smoothstep(.512,.5,c)*.4);
    sea*=.88+.2*fbm(o*30.);
    albedo=mix(sea,ground,land); rough=mix(.09,.86,land);
    float ice=smoothstep(.8,.87,lat+(det-.5)*.16); albedo=mix(albedo,vec3(.78,.84,.88),ice); rough=mix(rough,.6,ice);
    vec3 Lo=normalize(transpose(mat3(uModel))*Ls); vec3 tl=Lo-q*dot(q,Lo);
    float cl=cloudD(o); float cs=cloudD(o+tl*(.014/max(dot(q,Lo),.25)));
    sh*=1.-.55*cs;
    float hb=h*R*.11*land*(1.-ice*.6); N=bumpN(N,hb);
    if(land<.5){ vec3 pw=vWorld*34.; float t2=uTime*.5; N=normalize(N+.045*(vec3(noise(pw+t2),noise(pw+7.+t2*.8),noise(pw+13.))-.5)); }
    float night=smoothstep(.04,-.2,dot(normalize(vNormal),Ls));
    float pop=smoothstep(.45,.72,fbm(o*6.5+3.)); float city=smoothstep(.5,.78,noise(o*64.))*smoothstep(.4,.68,fbm(o*19.))+.45*smoothstep(.62,.82,noise(o*150.));
    emit+=vec3(1.,.6,.24)*night*land*(1.-ice)*(1.-cl*.96)*pop*city*1.5;
    emit+=vec3(.03,.1,.2)*0.;
  }
  else if(uSurface==3){ float t=fbm(o*vec3(3.,9.,3.)); float y=vObj.y*9.+t*2.2+uSeed; float b=.5+.5*sin(y)*.7+.3*sin(y*2.7);
    albedo=mix(uColor*.82,uColor2,smoothstep(.1,.9,clamp(b,0.,1.))); albedo*=.8+.4*fbm(o*vec3(8.,26.,8.)); rough=.95; }
  else if(uSurface==16){
    vec3 q=normalize(vObj); float t=uTime; float shr=t*.025*cos(q.y*7.); vec3 p=vec3(q.x*cos(shr)-q.z*sin(shr),q.y,q.x*sin(shr)+q.z*cos(shr));
    vec3 bp=vec3(p.x*3.,p.y*8.,p.z*3.)+uSeed; vec3 w=vec3(fbm(bp+t*.01),fbm(bp+9.),fbm(bp+17.))-.5;
    float yy=q.y*11.+w.x*2.8+(fbm(vec3(p.x*4.,p.y*16.,p.z*4.))-.5)*1.2; float bd=.5+.5*(sin(yy*1.6)*.6+.4*sin(yy*4.1+1.3));
    vec3 belt=mix(uColor*.62,vec3(.55,.28,.16),smoothstep(.3,.8,fbm(vec3(p.x*3.,p.y*12.,p.z*3.)+w*2.)));
    albedo=mix(belt,uColor2,smoothstep(.15,.85,bd));
    float eddy=fbm(vec3(p.x*9.+w.y*5.,p.y*38.,p.z*9.+w.z*5.)+t*.02); float edge=1.-abs(2.*bd-1.);
    albedo*=.78+.5*eddy; albedo=mix(albedo,vec3(.97,.92,.82),smoothstep(.62,.8,eddy)*edge*.45);
    vec3 sp=normalize(vec3(.92,-.3,.25)); vec3 dv=(q-sp)*vec3(1.,2.3,1.); float ds=length(dv);
    float swirl=.5+.5*sin(atan(dv.y,dv.z)*3.-t*.6+ds*40.); float spot=smoothstep(.19,.07,ds);
    albedo=mix(albedo,vec3(.74,.27,.14)*(.85+.3*swirl),spot*.9); albedo=mix(albedo,uColor2*1.05,smoothstep(.27,.19,ds)*(1.-spot)*.55);
    vec3 s2=normalize(vec3(-.85,-.34,.4)); albedo=mix(albedo,vec3(.95,.9,.82),smoothstep(.07,.03,length((q-s2)*vec3(1.,2.6,1.)))*.8);
    albedo*=.9; rough=.95; }
  else if(uSurface==18){
    float h=.55*crater(o,3.2)+.42*crater(o,8.5)+.3*crater(o,21.)+.22*fbm(o*6.);
    float sc=1.-abs(noise(o*4.5)*2.-1.); h+=.45*pow(sc,12.);
    albedo=mix(uColor,uColor2,smoothstep(.3,.7,fbm(o*3.5))); albedo*=.78+.4*fbm(o*18.);
    albedo*=1.+.35*smoothstep(0.,.8,crater(o,8.5))+.2*crater(o,21.);
    N=bumpN(N,h*PR*.09); rough=.92; }
  else if(uSurface==19){
    float a=fbm(o*3.),b=fbm(o*9.); albedo=mix(uColor,uColor2,smoothstep(.3,.7,a));
    albedo=mix(albedo,vec3(.7,.28,.08),smoothstep(.6,.78,fbm(o*5.+3.))*.7);
    albedo=mix(albedo,vec3(.95,.95,.88),smoothstep(.7,.82,fbm(o*4.+9.))*.5);
    vec2 wc=worley(o*6.,0.); float vm=step(.5,fbm(o*2.+1.)); float cal=smoothstep(.1,.05,wc.x)*vm;
    albedo=mix(albedo,vec3(.8,.2,.05),smoothstep(.26,.1,wc.x)*(1.-cal)*vm*.6); albedo=mix(albedo,vec3(.04,.03,.025),cal);
    albedo*=.85+.3*b; emit+=vec3(1.,.3,.05)*cal*.25;
    N=bumpN(N,(.3*fbm(o*14.)-cal*.4)*PR*.06); rough=.8; }
  else if(uSurface==20){
    vec3 q=normalize(vObj); float ang=uTime*.02*(1.-q.y*q.y*.5); vec3 p=vec3(q.x*cos(ang)-q.z*sin(ang),q.y,q.x*sin(ang)+q.z*cos(ang));
    vec3 w=vec3(fbm(q*2.+vec3(0,uTime*.01,0)),fbm(q*2.+7.),fbm(q*2.+13.))-.5;
    vec3 s2=p*vec3(2.,5.,2.)+w*2.8+uSeed; float d=fbm(s2)*.7+fbm(s2*2.7)*.3; float st=fbm(vec3(s2.x*.6,s2.y*2.,s2.z*.6)+4.);
    albedo=mix(uColor*.8,uColor2,smoothstep(.25,.75,d)); albedo*=.88+.22*st;
    albedo=mix(albedo,uColor2*1.05,smoothstep(.75,.95,abs(q.y))); rough=1.; }
  else if(uSurface==21){
    vec3 q=normalize(vObj); float shr=uTime*.02*cos(q.y*6.); vec3 p=vec3(q.x*cos(shr)-q.z*sin(shr),q.y,q.x*sin(shr)+q.z*cos(shr));
    float w=fbm(vec3(p.x*3.,p.y*10.,p.z*3.)+uSeed); float yy=q.y*15.+(w-.5)*1.6; float bd=.5+.5*(sin(yy)*.55+.45*sin(yy*2.3+.7));
    albedo=mix(uColor*.9,uColor2,smoothstep(.2,.8,bd)); albedo*=.9+.18*fbm(vec3(p.x*6.,p.y*46.,p.z*6.)+w);
    float storm=smoothstep(.62,.8,fbm(vec3(p.x*8.,p.y*30.,p.z*8.)+uTime*.01+5.))*(1.-abs(2.*bd-1.)); albedo=mix(albedo,vec3(.98,.93,.8),storm*.35);
    albedo=mix(albedo,albedo*vec3(.72,.82,.95),smoothstep(.7,.92,abs(q.y)));
    float an=atan(q.z,q.x); float hex=smoothstep(.02,.0,abs(q.y-(.88+.012*cos(6.*an)))); albedo=mix(albedo,albedo*vec3(.6,.7,.85),hex*step(0.,q.y)*.7);
    if(uOcc.w<0.){ vec3 C=uModel[3].xyz; float dn=dot(Ls,uOcc.xyz); if(abs(dn)>.02){ float tt=dot(C-vWorld,uOcc.xyz)/dn; if(tt>0.){ vec3 H=vWorld+Ls*tt; float ru=length(H-C)/(PR*2.45);
      float dens=smoothstep(.55,.6,ru)*mix(.35,1.,smoothstep(.6,.66,ru))*(ru>.7?1.:.62)*smoothstep(1.,.95,ru)*(1.-.9*smoothstep(.012,0.,abs(ru-.815)-.012)); sh*=1.-.8*dens; } } }
    rough=.95; }
  else if(uSurface==22){
    vec3 q=normalize(vObj); float isN=step(uColor.g,.4); float shr=uTime*.02*cos(q.y*5.); vec3 p=vec3(q.x*cos(shr)-q.z*sin(shr),q.y,q.x*sin(shr)+q.z*cos(shr));
    float w=fbm(vec3(p.x*2.5,p.y*7.,p.z*2.5)+uSeed); float yy=q.y*(7.+isN*3.)+(w-.5)*1.3; float bd=.5+.5*sin(yy*1.5+.6*sin(yy*3.));
    albedo=mix(uColor,uColor2,.2+.55*bd*mix(.35,1.,isN)); albedo*=.92+.14*fbm(vec3(p.x*5.,p.y*30.,p.z*5.));
    float cir=smoothstep(.6,.8,fbm(vec3(p.x*3.,p.y*16.,p.z*3.)+w*3.+uTime*.01))*isN; albedo=mix(albedo,vec3(.92,.96,1.),cir*.65);
    vec3 sp=normalize(vec3(.78,-.34,.52)); float d=length((q-sp)*vec3(1.,2.2,1.)); albedo*=1.-.5*smoothstep(.2,.07,d)*isN;
    albedo=mix(albedo,uColor2*1.1,smoothstep(.65,.95,abs(q.y))*(1.-isN)*.4); albedo*=mix(.72,1.,isN); rough=.9; }
  else if(uSurface==4){
    vec3 q=normalize(vObj); float t=uTime; float mu=max(dot(N,V),0.);
    vec3 w1=vec3(fbm(q*2.6+vec3(0,t*.05,0)),fbm(q*2.6+vec3(5.2,1.3,t*.05)),fbm(q*2.6+vec3(2.1,t*.04,7.7)))-.5;
    vec3 qa=q*5.+w1*2.6;
    float large=fbm(qa*.9+vec3(t*.03,0,-t*.02));
    vec2 wc=worley(q*22.+w1*5.5*(.6+large),t*.4); float lane=1.-smoothstep(.0,.34,wc.y-wc.x); float core=1.-smoothstep(.0,.7,wc.x);
    vec2 wb=worley(q*7.+w1*1.4,t*.15); float sg=smoothstep(.0,.16,wb.y-wb.x);
    float ridge=1.-abs(fbm(qa*3.+vec3(t*.06))*2.-1.);
    float T=.28+.3*large+.13*core-.13*lane+.07*(sg-.5)+.1*pow(ridge,5.);
    float msk=smoothstep(.62,.28,abs(q.y));
    float sp=fbm(q*2.3+w1*.55+vec3(9.,t*.004,2.)); float umbra=smoothstep(.63,.69,sp)*msk, pen=smoothstep(.56,.64,sp)*msk;
    T-=.2*pen+.3*umbra;
    T+=.14*smoothstep(.5,.58,sp)*(1.-smoothstep(.58,.66,sp))*msk*(1.-mu);
    T*=mix(.55,1.,pow(mu,.45));
    vec3 c=plasma(T)*1.02;
    c+=vec3(1.,.28,.06)*pow(1.-mu,6.)*.35;
    outColor=vec4(c*(.9+uEmissive),1.); return; }
  else if(uSurface==5){
    vec3 q=normalize(vObj); float lat=abs(q.y); float a=fbm(o*2.2),b=fbm(o*9.),dk=fbm(o*2.9+vec3(4.,1.,2.));
    vec3 ov=normalize(vec3(-.55,.28,.78)); float ol=smoothstep(.26,.0,length(q-ov));
    float cy=abs(q.y+.09+.035*sin(q.x*10.+q.z*4.)); float can=smoothstep(.03,.0,cy)*smoothstep(.62,.18,abs(q.x-.15))*step(0.,q.z);
    float th=smoothstep(.55,.0,length(q-normalize(vec3(-.4,.1,.8))))*.35;
    float h=.5*fbm(o*3.5)+.3*fbm(o*14.)+.35*crater(o,5.)+.25*crater(o,13.)+ol*1.1+th-can*1.3;
    albedo=mix(uColor,uColor2,smoothstep(.35,.66,a)); albedo=mix(albedo,vec3(.2,.11,.08),smoothstep(.58,.72,dk)*smoothstep(.75,.2,lat)*.8);
    albedo*=.8+.4*b; albedo=mix(albedo,albedo*.55,can*.8); albedo=mix(albedo,vec3(.5,.3,.2)*.9,ol*.4);
    float dust=smoothstep(.6,.8,fbm(o*vec3(2.,6.,2.)+vec3(uTime*.01,0,0))); albedo=mix(albedo,vec3(.78,.5,.32),dust*.22);
    float cap=smoothstep(.86,.92,lat+(b-.5)*.1); albedo=mix(albedo,vec3(.9,.88,.86),cap);
    N=bumpN(N,h*PR*.14*(1.-cap*.7)); rough=.93; }
  else if(uSurface==6){
    vec2 wc=worley(o*5.,0.); vec2 wd=worley(o*13.+3.,0.); float l1=1.-smoothstep(0.,.06,wc.y-wc.x), l2=1.-smoothstep(0.,.045,wd.y-wd.x);
    float chaos=smoothstep(.55,.7,fbm(o*3.+5.)); albedo=mix(uColor2,uColor,.25+.3*fbm(o*6.));
    albedo=mix(albedo,vec3(.45,.25,.14),clamp((l1*.8+l2*.5)*.8+chaos*.3,0.,1.));
    float hE=-(l1+.6*l2)*.5+.25*fbm(o*10.)+chaos*.3*fbm(o*30.); N=bumpN(N,hE*PR*.05); rough=.42; }
  else if(uSurface==7){
    float a=fbm(o*1.9+vec3(2.)); float mare=smoothstep(.5,.58,a);
    float hh=(1.-mare*.85)*(.6*crater(o,3.)+.45*crater(o,8.)+.3*crater(o,20.))+mare*.15*crater(o,6.)+.2*fbm(o*8.);
    vec3 hl=mix(uColor2*.78,uColor*1.15,fbm(o*9.)*.5); albedo=mix(hl,uColor*.55,mare); albedo*=.82+.3*fbm(o*22.); albedo*=1.+.3*(1.-mare)*crater(o,8.);
    vec3 ty=normalize(vec3(.3,-.8,.5)); albedo+=vec3(.25)*smoothstep(.09,.02,length(normalize(vObj)-ty));
    N=bumpN(N,hh*PR*.08); rough=.97; }
  else if(uSurface==8){ vec2 g=vWorld.xz; vec2 w=max(fwidth(g),vec2(1e-4));
    vec2 a=1.-smoothstep(vec2(0.),w*1.3,abs(fract(g+.5)-.5)); vec2 b=1.-smoothstep(vec2(0.),w*.35,abs(fract(g/5.+.5)-.5));
    float line=max(max(a.x,a.y)*.35,max(b.x,b.y)); float fade=smoothstep(1.,.35,length(vObj.xz));
    albedo=uColor*(.85+.3*noise(vWorld*1.7)); emit+=uColor2*line*.15*fade; rough=.38; alpha=fade*uOpacity; }
  else if(uSurface==9){ float f=pow(1.-abs(dot(N,V)),3.); vec3 R=reflect(-V,N);
    vec3 c=env(R)*(.35+1.6*f)+uColor*.08+emit;
    for(int i=0;i<3;i++){ if(i>=uLights)break; vec3 L=normalize(uLightPos[i].w>.5?uLightPos[i].xyz-vWorld:uLightPos[i].xyz);
      c+=uLightColor[i]*pow(max(dot(R,L),0.),90.)*.5; }
    outColor=vec4(c,clamp(uOpacity+f*.55,0.,1.)); return; }
  else if(uSurface==10){ vec3 p=vWorld*2.4; float e=.08; float h=noise(p+vec3(0,uTime*.7,0));
    N=normalize(N+(vec3(noise(p+vec3(e,uTime*.7,0)),h,noise(p+vec3(0,uTime*.7,e)))-h)*1.3*vec3(1,0,1));
    float f=pow(1.-abs(dot(N,V)),2.5); vec3 c=uColor*(.32+.25*max(N.y,0.))+env(reflect(-V,N))*(.18+f)+emit;
    outColor=vec4(c,clamp(uOpacity+f*.4,0.,1.)); return; }
  else if(uSurface==11){ float r=length(vObj.xz); float b=noise(vec3(r*38.,uSeed,0.))*.6+noise(vec3(r*130.,1.,2.))*.4;
    float gap=1.-smoothstep(.012,0.,abs(r-.815)-.012); float fine=noise(vec3(r*260.,3.,1.))*.5+noise(vec3(r*520.,7.,5.))*.5;
    float dens=smoothstep(.55,.6,r)*mix(.35,1.,smoothstep(.6,.66,r))*(r>.7?1.:.62)*smoothstep(1.,.95,r);
    alpha=uOpacity*gap*(.2+.75*b+.35*fine)*dens;
    albedo=mix(uColor,uColor2,b*.8+.2*fine); albedo=pow(albedo,vec3(1.2));
    float bl=smoothstep(0.,-.35,dot(normalize(vNormal),Ls)*dot(normalize(vNormal),V)); emit=albedo*(.03+.55*bl*sh); alpha*=1.+.35*bl; rough=1.; N=faceforward(N,-Ls,N); }
  else if(uSurface==12){ outColor=vec4(uColor*(1.+uEmissive),uOpacity); return; }
  else if(uSurface==13){ albedo=vColor; emit=vColor*uEmissive; }
  else if(uSurface==14){ float d=dot(normalize(vNormal),V); float f=pow(clamp(-d*2.6,0.,1.),2.2);
    vec3 L=normalize(uLightPos[0].w>.5?uLightPos[0].xyz-vWorld:uLightPos[0].xyz); float nl=dot(normalize(vNormal),L); float day=smoothstep(-.35,.5,nl);
    float ss=exp(-pow(nl*3.2,2.)); vec3 sc=mix(uColor,vec3(1.,.42,.16),ss*.7);
    outColor=vec4(sc*f*(.1+.95*day+ss*.45)*uOpacity,1.); return; }
  else if(uSurface==17){ if(!gl_FrontFacing) discard;
    float d=cloudD(o); if(d<.01) discard; vec3 Nw=normalize(vNormal); float nl=dot(Nw,Ls); float NV2=max(dot(Nw,V),0.);
    float lit=smoothstep(-.1,.5,nl); vec3 sun=mix(vec3(1.,.5,.3),vec3(1.),smoothstep(.0,.4,nl));
    float dens=fbm(o*14.); float edge=d*(1.-d)*4.;
    vec3 col=vec3(.92,.94,.97)*(.72+.38*dens)*(1.-.22*smoothstep(.55,1.,d))*uLightColor[0]*sun*lit*.88+vec3(.012,.018,.03)*d;
    col+=vec3(.45,.62,1.)*pow(1.-NV2,3.)*lit*.12*d+vec3(1.,.8,.6)*edge*lit*.05;
    outColor=vec4(col,d*.93); return; }
  else if(uSurface==15){ float b=noise(vObj*vec3(60.,2.,60.)); albedo=uColor*(.9+.2*b); }
  if(((uSurface>=1&&uSurface<=7)||uSurface==16||(uSurface>=18&&uSurface<=22))&&uSurface!=4&&uSurface!=2)albedo=pow(max(albedo,vec3(0)),vec3(1.5));
  vec3 F0=mix(vec3(.04),albedo,metal); float NV=max(dot(N,V),1e-3);
  vec3 col=albedo*mix(uAmbGround,uAmbSky,N.y*.5+.5)*(1.-metal*.8);
  vec3 R=reflect(-V,N); col+=env(R)*F0*(1.-rough)*(.35+metal*.9);
  for(int i=0;i<3;i++){ if(i>=uLights)break;
    vec3 L=normalize(uLightPos[i].w>.5?uLightPos[i].xyz-vWorld:uLightPos[i].xyz); vec3 H=normalize(L+V);
    float NL=max(dot(N,L),0.),NH=max(dot(N,H),0.),VH=max(dot(V,H),0.);
    float a=max(rough*rough,.03),a2=a*a; float d=NH*NH*(a2-1.)+1.; float D=a2/(3.14159*d*d);
    float k=(rough+1.)*(rough+1.)/8.; float G=NL/(NL*(1.-k)+k)*NV/(NV*(1.-k)+k);
    vec3 F=F0+(1.-F0)*pow(1.-VH,5.);
    vec3 spec=D*G*F/max(4.*NL*NV,1e-3);
    col+=((1.-F)*(1.-metal)*albedo+min(spec*3.14159,vec3(8.)))*uLightColor[i]*NL*(i==0?sh:1.);
  }
  if(uLights>0&&dot(uRim,uRim)>0.){ float nl=dot(N,Ls); float fr=pow(1.-NV,3.2); col+=uRim*fr*smoothstep(-.2,.6,nl)*1.7; col+=uRim*exp(-pow(nl*4.5,2.))*.1*(.4+fr); }
  outColor=vec4(col+emit,alpha);
}`;

export const LINE_VS = HEAD + `
layout(location=0) in vec3 iA; layout(location=1) in vec3 iB; layout(location=2) in vec4 iColor; layout(location=3) in float iWidth;
uniform mat4 uViewProj; uniform vec2 uViewport; uniform float uPx;
out vec4 vColor; out float vSide;
void main(){
  vec4 a=uViewProj*vec4(iA,1.),b=uViewProj*vec4(iB,1.); float near=.0008;
  if(a.w<near&&b.w<near){gl_Position=vec4(2,2,2,1);return;}
  if(a.w<near)a=mix(a,b,(near-a.w)/(b.w-a.w)); if(b.w<near)b=mix(b,a,(near-b.w)/(a.w-b.w));
  vec2 d=(b.xy/b.w-a.xy/a.w)*uViewport; d=length(d)>1e-5?normalize(d):vec2(1,0); vec2 n=vec2(-d.y,d.x);
  float end=float(gl_VertexID/2), side=float(gl_VertexID%2)*2.-1.;
  vec4 p=mix(a,b,end); float w=iWidth*uPx+1.;
  p.xy+=(n*side*w+d*(end*2.-1.)*w*.35)/uViewport*p.w;
  vColor=iColor; vSide=side; gl_Position=p;
}`;
export const LINE_FS = HEAD + `
in vec4 vColor; in float vSide; out vec4 outColor;
void main(){ float a=vColor.a*(1.-smoothstep(.35,1.,abs(vSide))); outColor=vec4(vColor.rgb,a); }`;

export const SPRITE_VS = HEAD + `
layout(location=0) in vec3 iPos; layout(location=1) in vec4 iColor; layout(location=2) in float iSize;
uniform mat4 uViewProj; uniform vec3 uRight,uUp;
out vec4 vColor; out vec2 vUv;
void main(){ vec2 c=vec2(float(gl_VertexID%2),float(gl_VertexID/2))*2.-1.; vUv=c; vColor=iColor;
  gl_Position=uViewProj*vec4(iPos+(uRight*c.x+uUp*c.y)*iSize,1.); }`;
export const SPRITE_FS = HEAD + `
in vec4 vColor; in vec2 vUv; out vec4 outColor; uniform float uTime;
${NOISE}
void main(){ float r=length(vUv); if(r>1.)discard;
 if(vColor.a<0.){ float x=max(r-.1667,0.)/.8333; float an=atan(vUv.y,vUv.x); vec2 cs=vec2(cos(an),sin(an));
  float st=noise(vec3(cs*4.,uTime*.03))*.4+noise(vec3(cs*9.,3.+uTime*.05))*.35+noise(vec3(cs*22.,9.-uTime*.04))*.25;
  float ray=pow(clamp(st*1.4,0.,1.),2.2)*1.3;
  float g=exp(-x*(20.-9.*ray))*(.14+.5*ray)+exp(-x*26.)*.4;
  outColor=vec4(vColor.rgb*g*(1.-smoothstep(.8,1.,r)),-vColor.a); return; }
 float a=pow(1.-r,2.2)+smoothstep(.28,.0,r)*.6; outColor=vec4(vColor.rgb,vColor.a*a); }`;

export const FULL_VS = HEAD + `
out vec2 vUv; void main(){ vec2 p=vec2((gl_VertexID<<1)&2,gl_VertexID&2); vUv=p; gl_Position=vec4(p*2.-1.,0,1); }`;

export const BAKE_FS = HEAD + `
in vec2 vUv; out vec4 outColor; uniform int uFace;
${NOISE}
vec3 dir(vec2 uv){vec2 c=uv*2.-1.; if(uFace==0)return vec3(1,-c.y,-c.x); if(uFace==1)return vec3(-1,-c.y,c.x);
 if(uFace==2)return vec3(c.x,1,c.y); if(uFace==3)return vec3(c.x,-1,-c.y); if(uFace==4)return vec3(c.x,-c.y,1); return vec3(-c.x,-c.y,-1);}
vec3 stars(vec3 d,float f,float th){vec3 p=d*f,i=floor(p);float h=hash(i);if(h<th)return vec3(0);
 vec3 c=i+.5+(vec3(hash(i+1.),hash(i+2.),hash(i+3.))-.5)*.6;float r=length(p-c);
 float b=pow((h-th)/(1.-th),3.)*1.9+.1;vec3 t=mix(vec3(1.,.74,.52),vec3(.62,.75,1.),hash(i+7.));return t*b*smoothstep(.26,0.,r)*(1.+2.*smoothstep(.07,0.,r));}
void main(){ vec3 d=normalize(dir(vUv));
 vec3 col=vec3(.0007,.0009,.0018);
 vec3 axis=normalize(vec3(.35,.82,-.45)); vec3 gc=normalize(cross(axis,vec3(0.,0.,1.))); vec3 gp=normalize(cross(axis,gc));
 float lat=dot(d,axis); float lon=atan(dot(d,gp),dot(d,gc));
 float bulge=exp(-pow(lon*.85,2.));
 float wv=fbm(d*3.+fbm(d*7.)*.8);
 float band=exp(-pow((lat+(wv-.5)*.12)*(3.6-1.5*bulge),2.));
 float cloud=fbm(d*vec3(5.,5.,5.)+vec3(wv*2.)); float fine=fbm(d*16.+4.); float fine2=fbm(d*40.+9.);
 float rift=smoothstep(.5,.72,fbm(d*vec3(6.,6.,6.)+vec3(3.,wv*3.,1.))) * exp(-pow((lat-.012+(wv-.5)*.05)*10.,2.));
 float dustA=smoothstep(.46,.7,fbm(d*11.+vec3(wv*2.,1.,6.)))*band*.65;
 float glow=band*(.35+.9*cloud)*(.55+.9*bulge)*(.7+.6*fine);
 glow*=1.-.92*rift; glow*=1.-dustA*.75; glow*=.75+.5*fine2;
 vec3 warm=vec3(1.,.8,.55), cool=vec3(.62,.72,1.);
 vec3 tint=mix(cool,warm,clamp(bulge*1.1+.15*fine,0.,1.));
 col+=tint*glow*.115;
 col+=vec3(.55,.12,.1)*smoothstep(.62,.82,fbm(d*9.+vec3(2.,8.,1.)))*band*(1.-rift)*.006;
 // faint outer glow and Andromeda
 col+=vec3(.5,.6,1.)*band*.004;
 vec3 am=normalize(vec3(-.5,.55,.67)); vec3 u1=normalize(cross(am,vec3(0,1,0))); vec3 u2=cross(am,u1); vec3 dd=d-am*dot(d,am);
 float ax=dot(dd,u1)/.075, ay=dot(dd,u2)/.022; col+=vec3(.95,.85,.7)*exp(-(ax*ax+ay*ay))*dot(d,am)*.03*step(0.,dot(d,am));
 outColor=vec4(col,1.); }`;


export const STARFIELD = `
vec3 starTemp(float t){ return t<.2?mix(vec3(.62,.75,1.),vec3(.85,.9,1.),t/.2):t<.6?mix(vec3(.85,.9,1.),vec3(1.,.96,.88),(t-.2)/.4):t<.85?mix(vec3(1.,.96,.88),vec3(1.,.8,.55),(t-.6)/.25):mix(vec3(1.,.8,.55),vec3(1.,.55,.38),(t-.85)/.15); }
vec3 starLayer(vec3 d,float f,float p,float bmin,float bmax,float px,float seed,float halo){
  vec3 q=d*f,i=floor(q); vec3 h=hash33(i+seed); if(h.x>p) return vec3(0.);
  vec3 c=i+.3+.4*hash33(i+seed+3.1); vec3 dd=q-c; float r2=dot(dd,dd);
  float u=h.y; float k=1.-u*(1.-pow(bmin/bmax,1.5)); float B=bmin*pow(k,-1./1.5);
  float sg=max(px*f*.5,.02); float core=exp(-r2/(2.*sg*sg));
  vec3 col=starTemp(h.z)*B*core;
  if(halo>0.) col+=starTemp(h.z)*B*halo*.035/(r2*60.+.04)*smoothstep(.45,0.,sqrt(r2));
  return col; }
vec3 starfield(vec3 d,float px){
  vec3 axis=normalize(vec3(.35,.82,-.45)); float band=exp(-pow(dot(d,axis)*3.4,2.));
  vec3 c=starLayer(d,38.,.0016,1.6,14.,px,1.,1.)+starLayer(d,105.,.011,.4,3.,px,7.,.6)+starLayer(d,250.,.02,.12,1.1,px,13.,0.)
   +starLayer(d,560.,.022*(1.+band*3.),.04,.34,px,29.,0.)+starLayer(d,1000.,.03*(1.+band*4.),.025,.2,px,43.,0.);
  return c; }
`;

export const SKY_FS = HEAD + `
in vec2 vUv; out vec4 outColor; uniform mat4 uInvViewProj; uniform samplerCube uCube; uniform int uMode; uniform vec3 uTint; uniform float uTime;
${NOISE}
${STARFIELD}
void main(){ vec2 n=vUv*2.-1.; vec4 a=uInvViewProj*vec4(n,-1,1),b=uInvViewProj*vec4(n,1,1); vec3 d=normalize(b.xyz/b.w-a.xyz/a.w);
 if(uMode==0){ float px=max(length(fwidth(d)),2e-5); outColor=vec4(texture(uCube,d).rgb+starfield(d,px),1.); return; }
 float h=d.y; vec3 col=mix(vec3(.0025,.0035,.009),vec3(.008,.012,.028),smoothstep(-.1,.5,h)); vec3 tint=mix(vec3(.24,.34,1.),uTint,.3);
 col+=tint*.058*exp(-pow((h+.02)*4.2,2.));
 float ang=atan(d.z,d.x);
 float ribs=smoothstep(.985,1.,cos(ang*24.))*smoothstep(-.05,.1,h)*smoothstep(.62,.12,h);
 col+=tint*ribs*.045;
 float rings=exp(-pow((h-.3)*70.,2.))+exp(-pow((h-.58)*55.,2.))*.6; col+=tint*rings*.04;
 float shaft=pow(max(0.,noise(vec3(ang*5.,uTime*.05,0.))-.35),2.)*smoothstep(0.,.6,h)*smoothstep(1.,.5,h); col+=tint*shaft*.055;
 col+=(hash(floor(d*190.))>.996?tint*.12:vec3(0))*smoothstep(.1,.5,h);
 outColor=vec4(col,1.); }`;

/** Educational black-hole view. Lengths are in Schwarzschild radii. */
export const HOLE_FS = HEAD + `
in vec2 vUv; out vec4 outColor; uniform mat4 uInvViewProj; uniform samplerCube uCube; uniform float uTime,uScale,uDisk,uLens,uSteps;
${NOISE}
${STARFIELD}
void main(){ vec2 n=vUv*2.-1.; vec4 a=uInvViewProj*vec4(n,-1,1),b=uInvViewProj*vec4(n,1,1);
 vec3 ro=a.xyz/a.w/uScale, d=normalize(b.xyz/b.w-a.xyz/a.w);
 vec3 p=ro; vec3 hv=cross(p,d); float h2=dot(hv,hv); vec3 col=vec3(0); float trans=1.; bool captured=false;
 float far=max(34.,length(ro)*1.15);
 p+=d*hash(vec3(gl_FragCoord.xy,1.))*.06;
 for(int i=0;i<420;i++){ if(float(i)>=uSteps)break;
  float r2=dot(p,p), r=sqrt(r2); if(r<1.){captured=true;break;} if(r>far&&dot(p,d)>0.)break;
  float dt=clamp(.085*(r-.55),.035,2.4);
  vec3 acc=-1.5*h2*p/(r2*r2*r)*uLens;
  vec3 np=p+d*dt+.5*acc*dt*dt; float nr2=dot(np,np);
  vec3 nacc=-1.5*h2*np/(nr2*nr2*sqrt(nr2))*uLens; d+=.5*(acc+nacc)*dt;
  if(uDisk>0.&&p.y*np.y<0.){ vec3 x=mix(p,np,p.y/(p.y-np.y)); float rr=length(x.xz);
   if(rr>3.&&rr<12.){ float ang=atan(x.z,x.x); float w=uTime*2.2*pow(rr,-1.5);
    float s=fbm(vec3(cos(ang+w)*rr*1.3,sin(ang+w)*rr*1.3,rr*.4))*.65+noise(vec3(rr*7.,(ang+w)*1.6,0.))*.35;
    float edge=smoothstep(3.,3.5,rr)*smoothstep(12.,7.,rr); float temp=pow(3./rr,.75);
    vec3 c=mix(vec3(.55,.07,.01),vec3(1.,.42,.08),smoothstep(.2,.65,temp)); c=mix(c,vec3(1.,.9,.72),smoothstep(.65,1.,temp));
    float beta=sqrt(.5/(rr-1.)); vec3 tang=normalize(vec3(-x.z,0.,x.x)); float dop=sqrt(1.-beta*beta)/(1.+beta*dot(tang,normalize(d)));
    float boost=pow(dop,2.6)*sqrt(1.-1./rr);
    float alpha=clamp(edge*(.25+1.1*s),0.,1.); col+=trans*c*alpha*boost*(.35+3.2*temp*temp)*(.35+1.25*s*s)*uDisk; trans*=1.-alpha*.88; } }
  p=np; if(trans<.02)break; }
 if(!captured&&dot(p,p)>4.) col+=trans*(texture(uCube,normalize(d)).rgb+starfield(normalize(d),.0011))*1.35;
 outColor=vec4(col,1.); }`;

export const BRIGHT_FS = HEAD + `
in vec2 vUv; out vec4 outColor; uniform sampler2D uTex; uniform vec2 uTexel; uniform bool uFirst;
void main(){ vec3 c=texture(uTex,vUv).rgb*.25;
 c+=(texture(uTex,vUv+uTexel*vec2(-1,-1)).rgb+texture(uTex,vUv+uTexel*vec2(1,-1)).rgb+texture(uTex,vUv+uTexel*vec2(-1,1)).rgb+texture(uTex,vUv+uTexel*vec2(1,1)).rgb)*.1875;
 if(uFirst){ float l=max(c.r,max(c.g,c.b)); c*=max(l-.72,0.)/max(l,1e-4); c=min(c,vec3(12.)); }
 outColor=vec4(c,1.); }`;
export const BLUR_UP_FS = HEAD + `
in vec2 vUv; out vec4 outColor; uniform sampler2D uTex; uniform vec2 uTexel;
void main(){ vec3 c=texture(uTex,vUv).rgb*4.;
 for(int x=-1;x<=1;x++)for(int y=-1;y<=1;y++){ if(x==0&&y==0)continue; c+=texture(uTex,vUv+uTexel*vec2(x,y)).rgb*((x==0||y==0)?2.:1.); }
 outColor=vec4(c/16.,1.); }`;
export const COMPOSITE_FS = HEAD + `
in vec2 vUv; out vec4 outColor; uniform sampler2D uScene,uBloom; uniform float uBloomK,uWarp,uTime;
vec3 aces(vec3 x){return clamp((x*(2.51*x+.03))/(x*(2.43*x+.59)+.14),0.,1.);}
void main(){ vec2 c=vUv-.5; float ca=.0014*dot(c,c)*4.; vec3 col=vec3(texture(uScene,vUv-c*ca*1.6).r,texture(uScene,vUv).g,texture(uScene,vUv+c*ca*1.6).b);
 if(uWarp>.001){ vec3 s=vec3(0); for(int i=0;i<10;i++){ float k=1.-uWarp*.22*float(i)/10.; s+=texture(uScene,.5+c*k).rgb; } col=s/10.*(1.+uWarp*.6); }
 col+=texture(uBloom,vUv).rgb*uBloomK;
 col=aces(col*1.04); col=pow(col,vec3(1./2.2));
 float lum=dot(col,vec3(.299,.587,.114)); col=mix(col,col*vec3(1.05,1.0,.94),smoothstep(.45,.95,lum)); col=mix(col,col*vec3(.9,.97,1.1)+vec3(0.,.003,.012),smoothstep(.4,0.,lum));
 col=mix(vec3(lum),col,1.1); col=col*col*(3.-2.*col)*.35+col*.65;
 col*=1.-.4*smoothstep(.3,.9,length(c));
 col=mix(col,vec3(.008,.012,.03),smoothstep(.35,1.,uWarp));
 col+=(fract(sin(dot(vUv*1000.+fract(uTime),vec2(12.99,78.23)))*43758.5)-.5)/255.;
 outColor=vec4(col,1.); }`;
