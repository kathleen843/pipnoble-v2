import { lazy, Suspense, useLayoutEffect, useRef, useState, type ComponentType, type ReactNode } from 'react'
import { gsap } from 'gsap'
import { ScrollTrigger } from 'gsap/ScrollTrigger'

const Sculpture=lazy(()=>import('./GoldSculpture'))
const publicAsset=(name:string)=>`${import.meta.env.BASE_URL}${name}`
const journeys=[
  {label:'Advanced Trading',caption:'Forex, gold, cryptocurrencies and major indices through supported trading integrations.',id:'markets-showcase',image:publicAsset('pip-markets.webp'),icon:'M3 19h18M4 14l5-5 4 3 6-7'},
  {label:'Trading Bots',caption:'Discover automated trading systems in the PIPNOBLE marketplace.',id:'bots-showcase',image:publicAsset('pip-bot.webp'),icon:'M6 6h12v12H6zM9 2v4m6-4v4M9 18v4m6-4v4M2 9h4m-4 6h4m12-6h4m-4 6h4m-10-5h4v4h-4z'},
  {label:'Copy Trading',caption:'Explore trader profiles and strategies before deciding whom to follow.',id:'copy-showcase',image:publicAsset('finance-district.png'),icon:'M8 8h12v12H8zM16 4H4v12'},
  {label:'Pooled Trading',caption:'Explore managed pools with contributions from $500 to $100,000, subject to eligibility and terms.',id:'pools-showcase',image:publicAsset('pip-pool.webp'),icon:'m12 3 9 5-9 5-9-5zM3 12l9 5 9-5M3 16l9 5 9-5'},
  {label:'PIPNOBLE Academy',caption:'Build a stronger understanding of markets with structured education.',id:'academy-showcase',image:publicAsset('pip-academy.webp'),icon:'M3 5h6l3 2 3-2h6v13h-6l-3 2-3-2H3zM12 7v13'},
]
const sections=[
  {id:'bots-showcase',tag:'02 / AUTOMATED STRATEGIES',title:'Automation Meets Opportunity.',description:'Explore trading systems by platform, market and strategy. Review compatibility and setup requirements before choosing a bot.',cta:'Explore Trading Bots',route:'member/trading-bots',visual:'Algorithmic execution',image:publicAsset('pip-bot.webp'),flow:true},
  {id:'pools-showcase',tag:'03 / MANAGED INVESTMENT',title:'Explore a Different Approach to Trading.',description:'Explore how pooled contributions can be allocated to a defined trading mandate. Availability depends on eligibility, applicable permissions and the pool agreement.',cta:'Explore Pools',route:'member/pooled-trading',visual:'Capital allocation',image:publicAsset('pip-pool.webp'),flow:true},
  {id:'markets-showcase',tag:'04 / GLOBAL MARKETS',title:'Connected to Global Markets.',description:'Explore major currency pairs, spot gold, digital assets and global equity benchmarks from one workspace.',cta:'Explore Markets',route:'markets',visual:'Global access',image:publicAsset('pip-markets.webp'),flow:true},
  {id:'copy-showcase',tag:'05 / COPY TRADING',title:'Discover Strategies. Make Informed Decisions.',description:'Explore available traders and review their approach, risk indicators and any verified performance records. Past performance does not guarantee future results.',cta:'Discover Copy Trading',route:'copy-trading',visual:'Strategy network',image:publicAsset('finance-district.png'),flow:true},
  {id:'academy-showcase',tag:'06 / PIPNOBLE ACADEMY',title:'Knowledge Is Your Greatest Trading Tool.',description:'Build your foundation, then study how traders analyze markets, manage risk and make decisions under pressure.',cta:'Explore the Academy',route:'academy',visual:'The learning desk',image:publicAsset('pip-academy.webp'),flow:false},
]
const markets=[['Forex','FX','Major currency pairs'],['Gold','XAU','Spot precious metals'],['Cryptocurrency','CRYPTO','Digital assets'],['Global indices','INDEX','Equity benchmarks']]
const topics=['Trading fundamentals','Technical analysis','Fundamental analysis','Risk management','Trading psychology','Advanced trading strategies']
const footerGroups=[
  ['Platform',[['Markets','markets'],['Copy Trading','copy-trading'],['Trading Bots','member/trading-bots'],['Pooled Trading','member/pooled-trading'],['Academy','academy']]],
  ['Company',[['About Us','about'],['Contact','support'],['FAQs','faq']]],
  ['Legal',[['Terms and Conditions','terms'],['Privacy Policy','privacy'],['Risk Disclosure','risk'],['Refund Policy','refund']]],
] as const
const legal: Record<string,[string,string]> = {
  terms:['Terms and Conditions','This site is a product preview, not a live brokerage or an offer to invest. No trades, payments or contributions are executed here. Review the applicable signed agreements and eligibility requirements before using any live service.'],
  privacy:['Privacy Policy','This preview does not provide live account registration. Do not enter personal, financial or broker credentials in demo forms. Demo activity is held in the current session.'],
  risk:['Risk Disclosure','Trading and investing involve risk, including loss of capital. Automated and copy trading may amplify losses. Past performance does not guarantee future results. Pooled participation is subject to applicable permissions, eligibility, fees and redemption terms.'],
  refund:['Refund Policy','No payments are processed in this preview. For any future live product, review the applicable purchase and refund terms before submitting a payment.'],
}
type Props={
  go:(path:string)=>void
  openMarkets:(filter:string)=>void
  Button:ComponentType<{children:ReactNode;onClick?:()=>void;primary?:boolean}>
  Label:ComponentType<{children:ReactNode}>
  logo:ReactNode
  modal:(title:string,content:ReactNode)=>void
  bot?:{id:string;name:string;summary:string;platforms:string[];markets:string[];strategy:string;price:number;discount:number}
}
function Arrow({down=false}:{down?:boolean}){return <span aria-hidden="true">{down?'↓':'↗'}</span>}
function Flow({index}:{index:number}){return <svg viewBox="0 0 720 360" preserveAspectRatio="none" className="pointer-events-none absolute inset-0 size-full" aria-hidden="true"><path d={index===2?'M0 281l86-35 58 12 71-69 38 26 98-40 70 4 57-68 44 19 92-46 106-25':'M0 305C144 319 168 139 286 179S473 260 538 146 647 72 720 48'} fill="none" stroke="#D8B875" strokeWidth="1.1" opacity=".6" strokeDasharray="6 10" data-flow/><path d="M0 324h720M180 0v360M360 0v360M540 0v360" fill="none" stroke="#D8B875" opacity=".18" strokeWidth=".65"/></svg>}
function SceneImage({src,className='',position='center'}:{src:string;className?:string;position?:string}){
  const [failed,setFailed]=useState(false)
  return <div className={`relative isolate overflow-hidden bg-(--royal) ${className}`} data-image-frame>
    {!failed?<img src={src} alt="" loading="lazy" onError={()=>setFailed(true)} className="absolute inset-0 size-full object-cover" style={{objectPosition:position}} data-parallax/>:<div className="absolute inset-0 grid place-items-center text-5xl text-gold" aria-hidden="true">◈</div>}
    <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-(--deep)/75 via-transparent to-transparent"/>
  </div>
}
export default function Homepage({go,openMarkets,Button,Label,logo,modal,bot}:Props){
  const root=useRef<HTMLDivElement>(null)
  const [heroFailed,setHeroFailed]=useState(false)
  const [paused,setPaused]=useState(false)
  const jump=(id:string)=>{
    const el=document.getElementById(id)
    if(!el)return
    el.focus({preventScroll:true})
    el.scrollIntoView({behavior:window.matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth',block:'start'})
  }
  useLayoutEffect(()=>{
    if(!root.current)return
    gsap.registerPlugin(ScrollTrigger)
    const m=gsap.matchMedia()
    m.add('(prefers-reduced-motion: no-preference)',()=>{
      gsap.utils.toArray<HTMLElement>('[data-reveal]').forEach(el=>gsap.fromTo(el,{y:18,opacity:.78},{y:0,opacity:1,ease:'power3.out',duration:.8,scrollTrigger:{trigger:el,start:'top 94%',once:true}}))
      gsap.utils.toArray<HTMLElement>('[data-image-frame]:not([data-mask])').forEach(frame=>{
        const image=frame.querySelector<HTMLElement>('[data-parallax]')
        if(!image)return
        gsap.fromTo(image,{scale:1.15,yPercent:-4},{scale:1.045,yPercent:4,ease:'none',scrollTrigger:{trigger:frame,start:'top bottom',end:'bottom top',scrub:.7}})
      })
      gsap.utils.toArray<HTMLElement>('[data-mask]').forEach(frame=>gsap.fromTo(frame,{clipPath:'inset(3.5% 3.5% 3.5% 3.5%)'},{clipPath:'inset(0% 0% 0% 0%)',ease:'power2.out',scrollTrigger:{trigger:frame,start:'top 92%',end:'top 57%',scrub:.5}}))
      gsap.utils.toArray<SVGPathElement>('[data-flow]').forEach(line=>gsap.fromTo(line,{strokeDashoffset:75},{strokeDashoffset:0,ease:'none',scrollTrigger:{trigger:line.closest('figure'),start:'top bottom',end:'bottom top',scrub:true}}))
      gsap.to('[data-hero-back]',{yPercent:12,ease:'none',scrollTrigger:{trigger:'[data-hero]',start:'top top',end:'bottom top',scrub:true}})
    },root.current)
    return ()=>m.revert()
  },[])
  const useFooter=(id:string)=>{
    if(id==='faq')modal('Frequently Asked Questions',<div className="grid gap-3">{[['Is this a live trading account?','No. The platform is a preview; no funds move and no trades are placed.'],['Do managed pools guarantee returns?','No. Investing can result in losses, and pool participation depends on eligibility and the applicable terms.'],['Can I explore the tools before joining?','Yes. The member demo includes markets, a simulated terminal and the bot marketplace.']].map(([q,a])=><details key={q} className="panel p-3"><summary>{q}</summary><p className="muted mt-2">{a}</p></details>)}</div>)
    else if(legal[id])modal(legal[id][0],<p>{legal[id][1]}</p>)
    else go(id)
  }
  return <div ref={root} className="bg-(--deep)">
    <section data-hero className="relative isolate grid min-h-[min(760px,calc(100svh-76px))] overflow-hidden border-b border-line bg-(--deep)">
      {!heroFailed&&<img src={publicAsset('pip-architecture.webp')} alt="" fetchPriority="high" onError={()=>setHeroFailed(true)} data-hero-back className="absolute inset-0 -z-20 size-full object-cover object-[64%_center]"/>}
      <div className="absolute inset-0 -z-10 bg-gradient-to-r from-[#080e19] via-[#0a101b]/55 to-[#0a101b]/4"/>
      <div className="absolute inset-0 -z-10 bg-gradient-to-t from-[#0a101b] via-transparent to-transparent"/>
      <div className="wrap relative grid items-center pb-15 pt-14 md:grid-cols-[.94fr_1.06fr] md:py-22">
        <div className="relative z-10 max-w-[630px]">
          <Label><span className="mr-3 inline-block w-7 border-t border-gold align-middle"/> The private trading ecosystem</Label>
          <h1 className="display my-6 text-[clamp(4.2rem,8.15vw,8.6rem)] leading-[.83] tracking-[-.055em]">Trade With<br/><em className="font-medium text-gold">Distinction.</em></h1>
          <p className="max-w-[28rem] text-base leading-relaxed text-[#d0d6e0] lg:text-lg">Access global markets, discover automated trading strategies and explore a complete ecosystem built for modern traders.</p>
          <div className="mt-7 flex flex-wrap gap-3"><Button primary onClick={()=>jump('platform-introduction')}>Explore the Platform <Arrow down/></Button><Button onClick={()=>go('auth/register')}>Get Started <Arrow/></Button></div>
        </div>
        <div className="relative isolate -mt-7 h-[clamp(250px,88vw,460px)] min-w-0 md:mt-0 md:h-[min(590px,73svh)] md:self-center">
          <svg aria-hidden="true" viewBox="0 0 600 540" className="absolute inset-0 size-full text-gold"><g fill="none" stroke="currentColor" strokeWidth=".7"><ellipse cx="300" cy="274" rx="240" ry="175" transform="rotate(-21 300 274)" opacity=".28"/><ellipse cx="300" cy="274" rx="261" ry="209" opacity=".17" strokeDasharray="2 8"/><path d="M300 28v63m0 373v55M48 274h67m393 0h42" opacity=".42"/><path d="M0 370l80-17 36 10 59-37 51 12 58-34 63 11 70-32 41 13 81-45 61 8" opacity=".28"/></g></svg>
          <Suspense fallback={null}><Sculpture paused={paused}/></Suspense>
        </div>
        <div className="absolute bottom-4 flex w-full items-center justify-between gap-4 border-t border-gold/20 pt-2.5 md:bottom-6">
          <button className="mono min-h-11 text-left text-gold hover:text-(--ivory)" onClick={()=>jump('platform-introduction')}><Arrow down/> &nbsp; Scroll to explore</button>
          <button type="button" aria-pressed={paused} className="mono min-h-11 text-right text-sm text-[#bec7d5] hover:text-gold motion-reduce:hidden" onClick={()=>setPaused(v=>!v)}>{paused?'Resume animation':'Pause animation'}</button>
        </div>
      </div>
    </section>
    <section id="platform-introduction" tabIndex={-1} className="scroll-mt-6 border-b border-line bg-(--navy) py-16 sm:py-24">
      <div className="wrap">
        <div className="mb-9 grid gap-5 md:grid-cols-[1.6fr_1fr] md:items-end" data-reveal>
          <div><Label>01 / The ecosystem</Label><h2 className="display mt-3 max-w-3xl text-[clamp(2.8rem,5.45vw,5.4rem)] tracking-tight">Everything You Need.<br/><em className="font-medium text-gold">One Trading Platform.</em></h2></div>
          <p className="muted max-w-sm text-base">From market research and automation to education, explore five ways to build your trading practice.</p>
        </div>
        <ul aria-label="Platform experiences" className="grid auto-cols-[min(78%,310px)] grid-flow-col snap-x gap-3 overflow-x-auto pb-3 lg:auto-cols-auto lg:grid-flow-row lg:grid-cols-5 lg:overflow-visible">
          {journeys.map((item,i)=><li key={item.id} className="min-w-0 snap-start">
            <button type="button" className="group flex h-full w-full flex-col overflow-hidden rounded-md border border-line bg-(--deep) text-left transition-colors hover:border-gold" onClick={()=>jump(item.id)}>
              <SceneImage src={item.image} className="h-32 w-full lg:h-39"/><div className="flex flex-1 flex-col gap-2 p-3.5"><div className="flex items-center justify-between text-gold"><svg className="size-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.4" aria-hidden="true"><path d={item.icon}/></svg><span className="mono text-sm">0{i+1}</span></div><strong className="text-base">{item.label}</strong><span className="muted">{item.caption}</span><span className="mt-auto pt-1 text-gold group-hover:text-(--ivory)"><Arrow/></span></div>
            </button>
          </li>)}
        </ul>
      </div>
    </section>
    {sections.map((s,i)=><section id={s.id} tabIndex={-1} key={s.id} className={`scroll-mt-6 border-b border-line py-16 md:py-25 ${i%2?'bg-(--navy)':'bg-(--deep)'}`}>
      <div className="wrap grid items-center gap-8 lg:grid-cols-[1fr_1.08fr] lg:gap-15">
        <div data-reveal className={`min-w-0 ${i%2?'lg:order-2':''}`}>
          <Label>{s.tag}</Label><h2 className="display mt-3 max-w-xl text-[clamp(2.85rem,4.9vw,5.1rem)] tracking-tight">{s.title}</h2><p className="muted my-5 max-w-lg text-base">{s.description}</p>
          {i===0&&bot&&<div className="mb-5 max-w-lg border-y border-line py-4"><Label>Featured bot · Demo listing</Label><div className="mt-2 flex flex-wrap items-baseline justify-between gap-x-5 gap-y-1"><h3 className="text-xl">{bot.name}</h3><span className="mono text-gold">{(bot.discount||bot.price).toLocaleString('en-US',{style:'currency',currency:'USD'})} USD</span></div><p className="muted mt-1">{bot.summary}</p><p className="mt-2 text-[#d0d6e0]">{bot.platforms.join(', ')} · {bot.markets.join(', ')} · {bot.strategy}</p><button className="link" onClick={()=>go(`member/trading-bots/details/${bot.id}`)}>View Details <Arrow/></button></div>}
          {i===1&&<div className="mb-5 max-w-lg border-y border-line py-4"><p className="mono text-2xl text-gold">$500–$100,000</p><p className="mt-1">Contribution range · USD</p><p className="muted mt-2">Global macro and systematic strategies. Check each pool’s terms, fees, lock-up and eligibility. Capital is at risk.</p></div>}
          {i===2&&<ul className="mb-5 grid max-w-lg grid-cols-2 border-t border-line">{markets.map(([label,code,note])=><li key={label} className="border-b border-line"><button className="min-h-18 w-full py-2.5 pr-2 text-left hover:text-gold" onClick={()=>openMarkets(label)}><span className="mono block text-sm text-gold">{code}</span><strong className="block">{label}</strong><span className="muted">{note}</span></button></li>)}</ul>}
          {i===3&&<ul className="mb-5 grid gap-2 text-[#d0d6e0]">{['Explore available traders','Review trading approaches','Compare verified records where available','Understand risk indicators'].map(v=><li key={v}><span className="mr-2 text-gold" aria-hidden="true">◇</span>{v}</li>)}</ul>}
          {i===4&&<ul className="mb-5 grid max-w-lg grid-cols-2 gap-x-3 gap-y-2 border-y border-line py-4 text-[#d0d6e0]">{topics.map(t=><li key={t}>{t}</li>)}</ul>}
          <Button primary onClick={()=>go(s.route)}>{s.cta} <Arrow/></Button>
        </div>
        <figure className={`relative min-w-0 overflow-hidden rounded-md border border-line ${i%2?'lg:order-1':''}`} data-image-frame data-mask>
          <SceneImage src={s.image} className="aspect-[1.42] sm:aspect-[1.5]"/>
          {s.flow&&<Flow index={i}/>}
          <figcaption className="absolute inset-x-0 bottom-0 flex items-center justify-between border-t border-gold/30 bg-(--deep)/90 px-4 py-3"><span className="mono text-gold">0{i+2} / STUDY</span><span>{s.visual}</span></figcaption>
        </figure>
      </div>
    </section>)}
    <section className="relative isolate overflow-hidden border-b border-line bg-(--deep)">
      <div className="absolute inset-0 -z-10 bg-[radial-gradient(ellipse_at_73%_50%,#263148_0%,#0A101B_65%)]"/>
      <div className="wrap grid items-center md:min-h-125 md:grid-cols-[1.08fr_.92fr]">
        <div className="relative z-10 pt-16 md:py-20" data-reveal><Label>07 / Your next move</Label><h2 className="display mt-4 max-w-2xl text-[clamp(3rem,6.5vw,6.4rem)] tracking-tight">Your Trading Journey <em className="font-medium text-gold">Starts Here.</em></h2><p className="muted my-6 max-w-md text-base">Explore the tools, technology and opportunities that bring your trading experience together.</p><div className="flex flex-wrap gap-3"><Button primary onClick={()=>go('auth/register')}>Create an Account <Arrow/></Button><Button onClick={()=>jump('platform-introduction')}>Explore PIPNOBLE <Arrow/></Button></div></div>
        <div className="h-64 md:h-120"><Suspense fallback={null}><Sculpture closing paused={paused}/></Suspense></div>
      </div>
    </section>
    <footer role="contentinfo" aria-label="PIPNOBLE footer" className="bg-(--deep) py-12 sm:py-16">
      <div className="wrap">
        <div className="grid grid-cols-2 gap-6 md:grid-cols-[1.4fr_1fr_1fr_1fr]">
          <div className="col-span-2 md:col-span-1">{logo}<p className="display mt-3 text-2xl italic text-gold">Trade With Distinction.</p><div className="mt-3 flex flex-wrap gap-x-4"><button className="link" onClick={()=>go('member/overview')}>Member demo</button><button className="link" onClick={()=>go('admin/overview')}>Admin sign-in</button></div></div>
          {footerGroups.map(([title,items])=><div key={title}><h2 className="text-base font-semibold">{title}</h2><ul className="mt-2">{items.map(([label,path])=><li key={path}><button className="muted min-h-11 text-left hover:text-gold" onClick={()=>useFooter(path)}>{label}</button></li>)}</ul></div>)}
        </div>
        <div className="mt-8 grid gap-3 border-t border-line pt-5 md:grid-cols-[1fr_auto]"><p className="muted max-w-3xl">Trading and investing involve risk, including loss of capital. This website is a product preview with illustrative content, not investment advice or an offer to invest. No live trading or payments are available.</p><span className="muted">© {new Date().getFullYear()} PIPNOBLE</span></div>
      </div>
    </footer>
  </div>
}
