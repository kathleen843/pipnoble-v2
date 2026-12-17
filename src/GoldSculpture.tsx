import { useEffect, useRef, useState } from 'react'
import * as T from 'three'
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js'

const forms = ['Liquid metal', 'Financial globe', 'Market flow', 'Trading mark']
const curve = new T.CatmullRomCurve3([
  [-1.75,-.96,0],[-1.1,-.44,.12],[-.65,-.65,.08],[-.03,.35,-.12],[.54,.1,.06],[1.48,1.04,.14],
].map(([x,y,z])=>new T.Vector3(x,y,z)), false, 'centripetal')
const mark = new T.CatmullRomCurve3([[0,1.52,0],[1.28,0,.15],[0,-1.52,0],[-1.28,0,-.15]].map(([x,y,z])=>new T.Vector3(x,y,z)),true,'catmullrom',.21)
const vertex = new T.Vector3(), direction = new T.Vector3(), cross = new T.Vector3(), axis = new T.Vector3(0,0,1)
function formShape(index:number, u:number,v:number,t:number){
  const a=u*Math.PI*2, b=v*Math.PI, s=Math.sin(b)
  if(index===0||index===1){
    const wave=.16*Math.cos(a*3+b*4+t*.9)+.08*Math.sin(a*7-b*5+t*.45)+.055*Math.cos(a*13+b*9)
    const grid=.019*Math.pow(Math.abs(Math.cos(a*10)),24)*s+.017*Math.pow(Math.abs(Math.cos(b*12)),24)
    const r=index===0?1.31+s*wave:1.29+grid
    return vertex.set(Math.cos(a)*s*r,Math.cos(b)*r*(index===0?1.07:1),Math.sin(a)*s*r)
  }
  const line=index===2?curve:mark
  const p=index===2?v:u, angle=index===2?a:b*2
  line.getPoint(p,vertex)
  line.getTangent(p,direction)
  cross.crossVectors(direction,axis).normalize()
  const radius=index===2 ? .27*Math.pow(Math.max(0,s),.38) : .23
  const detail=index===3?1+.07*Math.cos(angle*6):1+.11*Math.cos(angle*4+v*13)
  return vertex.addScaledVector(cross,Math.cos(angle)*radius*detail).addScaledVector(axis,Math.sin(angle)*radius*detail)
}
function Fallback(){
  return <svg aria-hidden="true" className="absolute inset-0 size-full" viewBox="0 0 600 560" fill="none">
    <defs><linearGradient id="pip-fallback-gold" x1="100" y1="100" x2="460" y2="455" gradientUnits="userSpaceOnUse"><stop stopColor="#241610"/><stop offset=".23" stopColor="#98622f"/><stop offset=".39" stopColor="#F5DC9F"/><stop offset=".51" stopColor="#633a18"/><stop offset=".66" stopColor="#D8B875"/><stop offset=".84" stopColor="#472a12"/><stop offset="1" stopColor="#D8B875"/></linearGradient></defs>
    <path d="M282 95c116-17 210 68 222 158 14 109-64 206-182 210-105 4-193-48-214-142-23-103 69-210 174-226Z" fill="url(#pip-fallback-gold)"/>
    {Array.from({length:16},(_,i)=><path key={i} opacity={.22+i*.026} stroke="url(#pip-fallback-gold)" strokeWidth={3+i*.4} d={`M${111+i*6} ${275-i*7} C${161+i*12} ${406-i*17},${372-i*7} ${531-i*13},${494-i*2} ${288-i*7}`}/>)}
  </svg>
}
export default function GoldSculpture({closing=false,paused=false}:{closing?:boolean;paused?:boolean}){
  const host=useRef<HTMLDivElement>(null), name=useRef<HTMLSpanElement>(null)
  const isPaused=useRef(paused), resume=useRef<()=>void>(()=>{})
  const [ready,setReady]=useState(false)
  useEffect(()=>{isPaused.current=paused;if(!paused)resume.current()},[paused])
  useEffect(()=>{
    const node=host.current
    if(!node)return
    let renderer:T.WebGLRenderer
    try{renderer=new T.WebGLRenderer({alpha:true,antialias:true,powerPreference:'low-power'})}catch{return}
    renderer.setPixelRatio(Math.min(1.6,window.devicePixelRatio||1))
    renderer.setClearColor(0,0)
    renderer.toneMapping=T.ACESFilmicToneMapping
    renderer.toneMappingExposure=1.36
    const ctx=renderer.domElement
    node.appendChild(ctx)
    const scene=new T.Scene(), camera=new T.PerspectiveCamera(36,1,.1,50)
    camera.position.set(0,0,6.35)
    const room=new RoomEnvironment(), pmrem=new T.PMREMGenerator(renderer), environment=pmrem.fromScene(room,.09)
    scene.environment=environment.texture
    room.dispose();pmrem.dispose()
    const addLight=(color:number,intensity:number,x:number,y:number,z:number)=>{const l=new T.DirectionalLight(color,intensity);l.position.set(x,y,z);scene.add(l)}
    addLight(0xffe2a0,3.6,-3,5,4);addLight(0xffc565,2.9,3,2,-4);addLight(0xb8c7f9,1.0,-4,-3,2)
    const meshGeo=new T.SphereGeometry(1,88,60)
    const positions=meshGeo.getAttribute('position'), uv=meshGeo.getAttribute('uv')
    const cached=[null,...[1,2,3].map(index=>{
      const data=new Float32Array(positions.count*3)
      for(let i=0;i<positions.count;i++)formShape(index,1-uv.getX(i),1-uv.getY(i),0).toArray(data,i*3)
      return data
    })]
    const material=new T.MeshPhysicalMaterial({color:0xd49a46,metalness:.94,roughness:.29,envMapIntensity:1.16,clearcoat:.31,clearcoatRoughness:.23,side:T.DoubleSide})
    const mesh=new T.Mesh(meshGeo,material)
    mesh.frustumCulled=false
    scene.add(mesh)
    const dustCount=135, dust=new Float32Array(dustCount*3)
    for(let i=0;i<dustCount;i++){const a=i*2.39996,r=1.75+(i%19)*.075;dust[i*3]=Math.cos(a)*r;dust[i*3+1]=Math.sin(a)*r*.75;dust[i*3+2]=Math.sin(i*9.7)*1.6}
    const grains=new T.BufferGeometry();grains.setAttribute('position',new T.BufferAttribute(dust,3))
    const grainMaterial=new T.PointsMaterial({color:0xd8b875,size:.017,transparent:true,opacity:.55,depthWrite:false})
    const points=new T.Points(grains,grainMaterial)
    scene.add(points)
    const pref=window.matchMedia('(prefers-reduced-motion: reduce)')
    let frame=0, time=0, previous=0, shown=-1, visible=true, px=0,py=0,cx=0,cy=0
    function render(now:number){
      frame=0
      if(!visible||document.hidden)return
      if(!pref.matches&&!isPaused.current&&previous)time+=Math.min(.055,(now-previous)/1000)
      previous=now
      const play=time+(closing?12:0), index=Math.floor(play/5.5)%4
      const fraction=(play%5.5-2.4)/3.1
      const blend=T.MathUtils.smootherstep(fraction,0,1)
      if(index!==shown){shown=index;if(name.current)name.current.textContent=forms[index]}
      const next=(index+1)%4
      const from=cached[index],to=cached[next]
      for(let i=0;i<positions.count;i++){
        const u=1-uv.getX(i),v=1-uv.getY(i)
        const offset=i*3
        const p=from?vertex.fromArray(from,offset):formShape(index,u,v,play),x=p.x,y=p.y,z=p.z
        const q=to?vertex.fromArray(to,offset):formShape(next,u,v,play)
        positions.setXYZ(i,T.MathUtils.lerp(x,q.x,blend),T.MathUtils.lerp(y,q.y,blend),T.MathUtils.lerp(z,q.z,blend))
      }
      positions.needsUpdate=true;meshGeo.computeVertexNormals()
      mesh.position.y=.04+Math.sin(play*.9)*.09
      cx+=(px-cx)*.045;cy+=(py-cy)*.045
      mesh.rotation.set(.13+cy*.14,-.26+Math.sin(play*.40)*.43+cx*.25,-.12+Math.sin(play*.39)*.14)
      points.rotation.z=play*.021
      renderer.render(scene,camera)
      if(!pref.matches&&!isPaused.current)frame=requestAnimationFrame(render)
    }
    function wake(){if(!frame){previous=0;frame=requestAnimationFrame(render)}}
    resume.current=wake
    const resize=new ResizeObserver(()=>{
      const w=node!.clientWidth,h=node!.clientHeight
      if(!w||!h)return
      camera.aspect=w/h
      camera.position.z=Math.max(6.35,5.15/camera.aspect)
      camera.updateProjectionMatrix()
      renderer.setSize(w,h,false);wake()
    })
    const intersection=new IntersectionObserver(([entry])=>{visible=entry.isIntersecting;if(visible)wake()})
    const pointer=(e:PointerEvent)=>{if(pref.matches)return;const r=node!.getBoundingClientRect();px=T.MathUtils.clamp((e.clientX-r.left)/r.width*2-1,-1,1);py=T.MathUtils.clamp((e.clientY-r.top)/r.height*2-1,-1,1)}
    const reset=()=>{px=0;py=0}
    const area=node.closest('section')
    const lost=(e:Event)=>{e.preventDefault();visible=false;setReady(false)}
    const restored=()=>{visible=true;setReady(true);wake()}
    ctx.addEventListener('webglcontextlost',lost);ctx.addEventListener('webglcontextrestored',restored)
    area?.addEventListener('pointermove',pointer);area?.addEventListener('pointerleave',reset)
    resize.observe(node);intersection.observe(node);pref.addEventListener('change',wake);document.addEventListener('visibilitychange',wake)
    setReady(true);wake()
    return ()=>{
      resume.current=()=>{}
      cancelAnimationFrame(frame);resize.disconnect();intersection.disconnect();pref.removeEventListener('change',wake);document.removeEventListener('visibilitychange',wake)
      area?.removeEventListener('pointermove',pointer);area?.removeEventListener('pointerleave',reset)
      ctx.removeEventListener('webglcontextlost',lost);ctx.removeEventListener('webglcontextrestored',restored)
      environment.dispose();meshGeo.dispose();material.dispose();grains.dispose();grainMaterial.dispose();renderer.dispose();ctx.remove()
    }
  },[closing])
  return <div aria-hidden="true" className="pointer-events-none relative size-full">
    {!ready&&<Fallback/>}
    <div ref={host} className="absolute inset-0 [&>canvas]:block [&>canvas]:size-full"/>
    {!closing&&<div className="absolute right-[7%] bottom-[9%] hidden border-r border-gold/45 pr-3 text-right sm:block"><span className="eyebrow block">Form study</span><span ref={name} className="mono text-sm text-(--ivory)">Liquid metal</span></div>}
  </div>
}
