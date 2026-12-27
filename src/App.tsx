import { useEffect, useId, useRef, useState, type FormEvent, type ReactNode } from 'react'
import { TradingFeatures, isTradingFeature } from './TradingFeatures'
import AdminConsole from './AdminConsole'
import { CopyTradingPanel } from './CopyTrading'
import CopyTradingPaywall from './CopyTradingPaywall'
import ForexNewsWidget from './ForexNewsWidget'
import Homepage from './Homepage'
import { supabase } from './supabase'
import type { Database } from './supabase.types'

type PublishedSignal = Pick<Database['public']['Tables']['trading_signals']['Row'], 'id' | 'instrument' | 'side' | 'entry' | 'stop_loss' | 'take_profit' | 'commentary' | 'created_at'>
type PublishedContentLink = Pick<Database['public']['Tables']['content_links']['Row'], 'id' | 'content_type' | 'title' | 'url' | 'description'>
type PublishedPool = Pick<Database['public']['Tables']['trading_pools']['Row'], 'id' | 'name' | 'manager' | 'markets' | 'minimum_contribution' | 'maximum_contribution' | 'capacity' | 'lock_days' | 'terms' | 'status'>
type MarketQuote = { symbol:string; price:number; changePercent:number|null; observedAt:string|null; provider:'EODHD'|'Finnhub' }
type ProviderStatus = { status:'ok'|'unconfigured'|'error'; message:string }

type MarketInstrument = [symbol:string,name:string,category:string]
const assets:MarketInstrument[] = [['EUR/USD','Euro / US Dollar','Forex'],['XAU/USD','Gold Spot','Gold'],['BTC/USD','Bitcoin','Crypto'],['ETH/USD','Ethereum','Crypto'],['US500','S&P 500','Indices'],['GBP/USD','British Pound','Forex']]
const publicNav = ['Markets','Copy Trading','Signals','Academy','Membership','About']
const memberNav = ['Overview','Trading Terminal','Copy Trading','Trading Bots','My Bots','Pooled Trading','My Investments','My Signals','Markets','Market News','Academy','My Courses','Membership','Transactions','Notifications','Settings','Support']
const adminNav = ['Overview','Content Links','Pool Management','Trading Signals','Copy Trading','Users','Membership Payments']
const slug = (v:string) => v.toLowerCase().replace(/ /g,'-')

function Mark(){return <svg width="34" height="38" viewBox="0 0 34 38" fill="none" aria-hidden="true"><path d="M17 2 30 9v17L17 36 4 26V9Z M10 24l7-14 7 14m-11-5h8m-10 9 6 4 6-4" stroke="currentColor" strokeWidth="1.4"/></svg>}
function Button({children,onClick,primary=false}:{children:ReactNode,onClick?:()=>void,primary?:boolean}){return <button type={onClick?'button':'submit'} onClick={onClick} className={primary?'btn btn-gold':'btn'}>{children}</button>}
function Label({children}:{children:ReactNode}){return <div className="eyebrow">{children}</div>}
const iconPaths: Record<string,string> = {
  menu:'M4 6h16M4 12h16M4 18h16', sidebar:'M3 5h18v14H3zM9 5v14', search:'M16 16l4 4M18 11a7 7 0 1 1-14 0 7 7 0 0 1 14 0Z', bell:'M5 17h14l-2-3V9a5 5 0 0 0-10 0v5zM10 21h4', close:'m6 6 12 12M18 6 6 18',
  grid:'M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM14 14h6v6h-6z', chart:'M3 4v16h18M6 15l5-5 4 3 5-7', copy:'M8 8h12v12H8zM16 5H5v11', bot:'M5 8h14v11H5zM12 8V4m-4 9h1m6 0h1M3 11v5m18-5v5', box:'m4 8 8-4 8 4v9l-8 4-8-4zM4 8l8 4 8-4m-8 4v9', layers:'m3 8 9-4 9 4-9 4zM3 12l9 4 9-4M3 16l9 4 9-4',
  wallet:'M4 6h15v13H4zM19 10h-6v5h6', pulse:'M3 12h4l3-6 4 12 3-6h4', globe:'M3 12h18m-9-9a9 9 0 1 0 0 18 9 9 0 0 0 0-18Zm0 0c5 5 5 13 0 18-5-5-5-13 0-18Z', news:'M5 4h14v16H5zM8 8h8m-8 4h8m-8 4h5', book:'M3 5h6l3 2 3-2h6v13h-6l-3 2-3-2H3zM12 7v13',
  badge:'m12 3 8 5v8l-8 5-8-5V8zM9 12l2 2 4-4', settings:'M4 7h16M4 12h16M4 17h16M8 5v4m8 1v4m-6 1v4', help:'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18ZM9 9a3 3 0 1 1 3 3v2m0 3h.01', users:'M8 12a3 3 0 1 0 0-6 3 3 0 0 0 0 6ZM2 19v-2c0-4 12-4 12 0v2M16 6a3 3 0 1 1 0 6m1 2c3 0 5 1 5 3v2', link:'m9 15 6-6m-5-2 2-2a4 4 0 0 1 6 6l-2 2m-2 4-2 2a4 4 0 0 1-6-6l2-2',
}
const pageIcons: Record<string,string> = {
  Overview:'grid','Trading Terminal':'chart','Copy Trading':'copy','Trading Bots':'bot','My Bots':'box','Pooled Trading':'layers','My Investments':'wallet','My Signals':'pulse',Markets:'globe','Market News':'news',Academy:'book','My Courses':'book',Membership:'badge',Transactions:'wallet',Notifications:'bell',Settings:'settings',Support:'help',Users:'users','Content Links':'link','Trading Signals':'pulse','Pool Management':'layers','Membership Payments':'wallet',
}
function Icon({name}:{name:string}){return <svg className="size-[18px] shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.55" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={iconPaths[name]||iconPaths.grid}/></svg>}
const iconButton='grid size-11 shrink-0 place-items-center rounded-md border border-line text-[#c2cad8] hover:border-gold hover:text-gold'
function Navigation({pages,active,choose,compact=false}:{pages:string[];active:string;choose:(page:string)=>void;compact?:boolean}){
  return <nav aria-label="Section navigation" className="grid gap-0.5 p-2">{pages.map(item=><button type="button" key={item} aria-current={slug(item)===active?'page':undefined} aria-label={item} title={compact?item:undefined} onClick={()=>choose(item)} className={`flex min-h-11 w-full items-center gap-3 rounded-md border-l-2 text-left font-medium ${compact?'justify-center':'px-3'} ${slug(item)===active?'border-gold bg-(--royal) text-gold':'border-transparent text-[#c2cad8] hover:bg-(--royal) hover:text-(--ivory)'}`}><Icon name={pageIcons[item]||'link'}/>{!compact&&<span>{item}</span>}</button>)}</nav>
}
function currentRoute(){
  const path=location.pathname.replace(/^\/+|\/+$/g,'')
  if(path==='admin')return 'admin/overview'
  if(path.startsWith('admin/'))return path
  return location.hash.slice(2)||'home'
}
function NavOverlay({mode,title,close,children}:{mode:'menu'|'search'|'account';title:string;close:()=>void;children:ReactNode}){
  const ref=useRef<HTMLDialogElement>(null)
  useEffect(()=>{
    const dialog=ref.current
    const trigger=document.activeElement
    dialog?.showModal()
    if(mode==='search')dialog?.querySelector<HTMLInputElement>('input')?.focus()
    const previous=document.body.style.overflow
    document.body.style.overflow='hidden'
    const desktop=window.matchMedia('(min-width: 951px)')
    const resize=(e:MediaQueryListEvent)=>{if(mode==='menu'&&e.matches)dialog?.close()}
    desktop.addEventListener('change',resize)
    return ()=>{
      desktop.removeEventListener('change',resize)
      document.body.style.overflow=previous
      if(dialog?.open)dialog.close()
      if(trigger instanceof HTMLElement&&trigger.isConnected)trigger.focus()
    }
  },[mode])
  return <dialog ref={ref} className={mode==='menu'?'nav-drawer':'nav-popup'} aria-labelledby="nav-overlay-title" onClose={close} onClick={e=>{if(e.target===e.currentTarget){const r=e.currentTarget.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)close()}}}>
    <div className="flex items-center justify-between gap-3 border-b border-line px-4 py-3"><div className="flex items-center gap-2 text-gold"><Mark/><h2 id="nav-overlay-title" className="text-base font-semibold text-(--ivory)">{title}</h2></div><button type="button" className={iconButton} aria-label="Close dialog" onClick={close}><Icon name="close"/></button></div>
    {children}
  </dialog>
}
function PageSearch({pages,active,choose}:{pages:string[];active:string;choose:(page:string)=>void}){
  const [query,update]=useState('')
  const filtered=pages.filter(v=>v.toLowerCase().includes(query.trim().toLowerCase()))
  return <form onSubmit={e=>{e.preventDefault();if(filtered.length)choose(filtered[0])}}>
    <div className="px-4 pt-4"><input className="field" type="search" aria-label="Search workspace pages" placeholder="Search workspace pages…" value={query} onChange={e=>update(e.target.value)}/></div>
    {filtered.length?<div className="max-h-[55dvh] overflow-y-auto"><Navigation pages={filtered} active={active} choose={choose}/></div>:<p role="status" className="muted p-4">No pages match your search.</p>}
  </form>
}
type TradingViewWidgetOptions = {
  autosize: boolean
  symbol: string
  interval: string
  timezone: string
  theme: string
  style: string
  locale: string
  allow_symbol_change: boolean
  calendar: boolean
  support_host: string
  container_id: string
}

declare global {
  interface Window {
    TradingView?: {
      widget: new (options: TradingViewWidgetOptions) => unknown
    }
  }
}

let tradingViewScript: Promise<void> | undefined

function loadTradingView(): Promise<void> {
  if (window.TradingView) return Promise.resolve()
  if (!tradingViewScript) {
    tradingViewScript = new Promise<void>((resolve, reject) => {
      const script = document.createElement('script')
      script.src = 'https://s3.tradingview.com/tv.js'
      script.async = true
      script.onload = () => window.TradingView
        ? resolve()
        : reject(new Error('TradingView chart library did not initialize.'))
      script.onerror = () => reject(new Error('TradingView chart library could not be loaded.'))
      document.head.appendChild(script)
    }).catch(error => {
      tradingViewScript = undefined
      throw error
    })
  }
  return tradingViewScript
}

const tradingViewSymbols:Record<string,string>={
  'EUR/USD':'FX_IDC:EURUSD',
  'XAU/USD':'FX_IDC:XAUUSD',
  'BTC/USD':'BITSTAMP:BTCUSD',
  'ETH/USD':'BITSTAMP:ETHUSD',
  US500:'CAPITALCOM:SPX500',
  'GBP/USD':'FX_IDC:GBPUSD',
}

function Chart({asset=assets[0],large=false}:{asset?:MarketInstrument,large?:boolean}){
  const generatedId=useId()
  const containerId=`tradingview-${generatedId.replace(/[^a-zA-Z0-9_-]/g,'')}`
  const [error,setError]=useState('')
  const height=large?490:360

  useEffect(()=>{
    let active=true
    const host=document.getElementById(containerId)
    setError('')
    if(host)host.replaceChildren()
    void loadTradingView().then(()=>{
      if(!active||!host||!window.TradingView)return
      new window.TradingView.widget({
        autosize:true,
        symbol:tradingViewSymbols[asset[0]]??'FX:EURUSD',
        interval:'60',
        timezone:'Etc/UTC',
        theme:'dark',
        style:'1',
        locale:'en',
        allow_symbol_change:false,
        calendar:false,
        support_host:'https://www.tradingview.com',
        container_id:containerId,
      })
    }).catch(loadError=>{
      if(active)setError(loadError instanceof Error?loadError.message:'TradingView chart failed to load.')
    })
    return ()=>{
      active=false
      host?.replaceChildren()
    }
  },[asset,containerId])

  return <section className="panel overflow-hidden">
    <header className="flex flex-wrap items-center justify-between gap-2 border-b border-line px-4 py-3">
      <div className="flex items-center gap-3"><span className="text-gold" aria-hidden="true">◈</span><strong>{asset[0]}</strong><span className="muted">{asset[1]}</span></div>
      <a className="badge" href={`https://www.tradingview.com/chart/?symbol=${encodeURIComponent(tradingViewSymbols[asset[0]]??'FX:EURUSD')}`} target="_blank" rel="noreferrer">Chart by TradingView ↗</a>
    </header>
    <div id={containerId} className="w-full" style={{height}} aria-label={`${asset[0]} TradingView chart`}/>
    {error?<p role="alert" className="border-t border-line p-4 text-loss">{error} <a className="underline" href={`https://www.tradingview.com/chart/?symbol=${encodeURIComponent(tradingViewSymbols[asset[0]]??'FX:EURUSD')}`} target="_blank" rel="noreferrer">Open chart on TradingView</a></p>:<p role="note" className="border-t border-line px-4 py-2 text-sm text-[#a9b3c3]">Market data and chart provided by TradingView. Quotes can be delayed and depend on the selected exchange.</p>}
  </section>
}

function AuthPage({page,go}:{page:string;go:(path:string)=>void}){
  const [message,setMessage]=useState('')
  const [submitting,setSubmitting]=useState(false)
  const labels:Record<string,string>={login:'Sign in',register:'Join PIPNOBLE',forgot:'Reset password',verify:'Verify your email'}
  const submit=async(event:FormEvent<HTMLFormElement>)=>{
    event.preventDefault()
    setMessage('')
    if(!supabase){setMessage('Supabase is not configured.');return}
    const values=new FormData(event.currentTarget)
    const email=String(values.get('email')||'').trim()
    const password=String(values.get('password')||'')
    setSubmitting(true)
    try{
      if(page==='login'){
        const {error}=await supabase.auth.signInWithPassword({email,password})
        if(error)throw error
        go('member/overview')
      }else if(page==='register'){
        const {data,error}=await supabase.auth.signUp({email,password,options:{data:{full_name:String(values.get('full_name')||'').trim()}}})
        if(error)throw error
        if(data.session)go('member/overview')
        else go('auth/verify')
      }else if(page==='forgot'){
        const {error}=await supabase.auth.resetPasswordForEmail(email,{redirectTo:window.location.origin})
        if(error)throw error
        setMessage('If an account exists for that email, a password reset link has been sent.')
      }
    }catch(error){
      setMessage(`${page==='login'?'Sign-in':page==='register'?'Registration':'Password reset'} failed: ${error instanceof Error?error.message:'Unexpected authentication error.'}`)
    }finally{
      setSubmitting(false)
    }
  }
  return <div className="auth">
    <div className="auth-art"><Label>THE PRIVATE TRADING ECOSYSTEM</Label><h1 className="display text-6xl">Trade With<br/>Distinction.</h1></div>
    <div className="p-7 sm:p-12">
      <Label>ACCOUNT ACCESS</Label><h1 className="display text-4xl my-4">{labels[page]||'Account access'}</h1>
      <p className="muted mb-5">{page==='verify'?'Check your email to confirm your account, then sign in.':'Sign in or create an account to connect a follower trading account.'}</p>
      {message&&<p role="alert" className="panel mb-4 p-3 text-loss">{message}</p>}
      {page==='verify'?<button className="btn btn-gold" onClick={()=>go('auth/login')}>Continue to sign in</button>:<form onSubmit={submit}>
        {page==='register'&&<label className="grid gap-2 mb-3">Full name<input className="field" name="full_name" autoComplete="name" required/></label>}
        {['login','register','forgot'].includes(page)&&<label className="grid gap-2 mb-3">Email<input className="field" name="email" type="email" autoComplete="email" required/></label>}
        {['login','register'].includes(page)&&<label className="grid gap-2 mb-3">Password<input className="field" name="password" type="password" autoComplete={page==='login'?'current-password':'new-password'} minLength={8} required/></label>}
        {page==='register'&&<label className="flex items-center gap-2 mb-4"><input type="checkbox" required/> I accept the terms and risk disclosure</label>}
        <button className="btn btn-gold" type="submit" disabled={submitting}>{submitting?'Please wait…':labels[page]||'Continue'}</button>
      </form>}
      <div className="flex flex-wrap gap-3 mt-4">
        <button className="btn" onClick={()=>go('auth/forgot')}>Forgot password</button>
        <button className="btn" onClick={()=>go(page==='register'?'auth/login':'auth/register')}>{page==='register'?'Sign in':'Register'}</button>
      </div>
    </div>
  </div>
}

export default function App(){
  const [collapsed,setCollapsed]=useState(false),[overlay,setOverlay]=useState<'menu'|'search'|'account'|null>(null)
  const [route,R]=useState(currentRoute),[filter,F]=useState('All'),[query,Q]=useState(''),[asset,A]=useState(assets[0]),[saved,W]=useState<string[]>([]),[notice,N]=useState(''),[dialog,D]=useState<{title:string,body:ReactNode}|null>(null)
  const [publishedSignals,setPublishedSignals]=useState<PublishedSignal[]>([]),[signalsError,setSignalsError]=useState(''),[signalsLoading,setSignalsLoading]=useState(false)
  const [publishedContentLinks,setPublishedContentLinks]=useState<PublishedContentLink[]>([]),[contentLinksError,setContentLinksError]=useState(''),[contentLinksLoading,setContentLinksLoading]=useState(false)
  const [publishedPools,setPublishedPools]=useState<PublishedPool[]>([]),[poolsError,setPoolsError]=useState(''),[poolsLoading,setPoolsLoading]=useState(false)
  const [marketQuotes,setMarketQuotes]=useState<MarketQuote[]>([]),[marketProviders,setMarketProviders]=useState<Record<string,ProviderStatus>>({}),[marketError,setMarketError]=useState(''),[marketLoading,setMarketLoading]=useState(false)
  const [memberAuthStatus,setMemberAuthStatus]=useState<'checking'|'signed-in'|'signed-out'|'unconfigured'|'error'>('checking'),[memberAuthError,setMemberAuthError]=useState('')
  const go=(path:string)=>{setOverlay(null);const target=path==='admin'?'admin/overview':path;if(target.startsWith('admin/'))history.pushState(null,'',target==='admin/overview'?'/admin':`/${target}`);else history.pushState(null,'',`/#/${target}`);R(target);F('All');Q('');N('');window.scrollTo(0,0)}
  useEffect(()=>{const sync=()=>{const next=currentRoute();setOverlay(null);R(next);F('All');Q('')};window.addEventListener('popstate',sync);window.addEventListener('hashchange',sync);return()=>{window.removeEventListener('popstate',sync);window.removeEventListener('hashchange',sync)}},[])
  useEffect(()=>{
    if(!supabase){setMemberAuthStatus('unconfigured');return}
    let active=true
    void supabase.auth.getSession().then(({data,error})=>{
      if(!active)return
      if(error){setMemberAuthError(error.message);setMemberAuthStatus('error')}
      else setMemberAuthStatus(data.session?'signed-in':'signed-out')
    })
    const {data:{subscription}}=supabase.auth.onAuthStateChange((_event,session)=>{
      setMemberAuthStatus(session?'signed-in':'signed-out')
    })
    return()=>{active=false;subscription.unsubscribe()}
  },[])
  useEffect(()=>{
    if(route!=='markets'&&route!=='member/overview')return
    const controller=new AbortController()
    let active=true
    setMarketQuotes([])
    setMarketProviders({})
    setMarketLoading(true)
    setMarketError('')
    void fetch(`${import.meta.env.VITE_API_URL??''}/api/market/quotes`,{signal:controller.signal})
      .then(async response=>{
        if(!response.ok)throw new Error(`Market API returned ${response.status}.`)
        return response.json() as Promise<{quotes?:MarketQuote[];providers?:Record<string,ProviderStatus>}>
      })
      .then(payload=>{
        if(!active)return
        setMarketQuotes(payload.quotes??[])
        setMarketProviders(payload.providers??{})
      })
      .catch(error=>{
        if(!active||error instanceof Error&&error.name==='AbortError')return
        setMarketError(error instanceof Error?error.message:'Could not load market quotes.')
      })
      .finally(()=>{if(active)setMarketLoading(false)})
    return()=>{active=false;controller.abort()}
  },[route])
  useEffect(()=>{
    if(!supabase||(!route.endsWith('signals')&&route!=='member/overview'))return
    let active=true
    setPublishedSignals([])
    setSignalsLoading(true)
    setSignalsError('')
    void supabase.from('trading_signals').select('id,instrument,side,entry,stop_loss,take_profit,commentary,created_at').eq('status','published').order('created_at',{ascending:false}).then(({data,error})=>{
      if(!active)return
      if(error)setSignalsError(`Could not load published signals: ${error.message}`)
      else setPublishedSignals(data??[])
      setSignalsLoading(false)
    })
    return()=>{active=false}
  },[route])
  useEffect(()=>{
    if(!supabase||!(route==='academy'||route==='member/academy'||route.startsWith('member/trading-bots')))return
    let active=true
    setPublishedContentLinks([])
    setContentLinksLoading(true)
    setContentLinksError('')
    void supabase.from('content_links').select('id,content_type,title,url,description').eq('status','published').order('created_at',{ascending:false}).then(({data,error})=>{
      if(!active)return
      if(error)setContentLinksError(`Could not load published course and bot links: ${error.message}`)
      else setPublishedContentLinks(data??[])
      setContentLinksLoading(false)
    })
    return()=>{active=false}
  },[route])
  useEffect(()=>{
    if(!supabase||!route.startsWith('member/pooled-trading'))return
    let active=true
    setPublishedPools([])
    setPoolsLoading(true)
    setPoolsError('')
    void supabase.from('trading_pools').select('id,name,manager,markets,minimum_contribution,maximum_contribution,capacity,lock_days,terms,status').eq('status','open').order('created_at',{ascending:false}).then(({data,error})=>{
      if(!active)return
      if(error)setPoolsError(`Could not load available pools: ${error.message}`)
      else setPublishedPools(data??[])
      setPoolsLoading(false)
    })
    return()=>{active=false}
  },[route])
  const isAdmin=route.startsWith('admin'), isMember=route.startsWith('member'), shell=isAdmin||isMember
  const page=(isTradingFeature(route)?route.split('/')[1]:route.split('/').slice(-1)[0])||'home'
  const name=(isAdmin?adminNav:isMember?memberNav:[...publicNav,'Market News']).find(v=>slug(v)===page)||page.replace(/-/g,' ')
  const dest=(v:string)=>`${shell?(isAdmin?'admin/':'member/'):''}${slug(v)}`
  const title=(k:string,t:string,d?:string)=><div className="mb-7"><Label>{k}</Label><h1 className="display mt-2 text-4xl sm:text-5xl">{t}</h1>{d&&<p className="muted mt-3 max-w-2xl">{d}</p>}</div>
  const choose=(values:string[])=><div className="flex flex-wrap gap-2 mb-5">{values.map(v=><button key={v} onClick={()=>F(v)} aria-pressed={filter===v} className={`btn ${v===filter?'selected':''}`}>{v}</button>)}</div>
  const search=(placeholder:string)=><input aria-label={placeholder} placeholder={placeholder} value={query} onChange={e=>Q(e.target.value)} className="field mb-5 max-w-sm"/>
  const matches=(v:string)=>v.toLowerCase().includes(query.toLowerCase())
  const table=(headers:string[],rows:ReactNode[][])=><div className="panel overflow-x-auto"><table><thead><tr>{headers.map(h=><th key={h}>{h}</th>)}</tr></thead><tbody>{rows.map((row,i)=><tr key={i}>{row.map((v,j)=><td key={j}>{v}</td>)}</tr>)}</tbody></table>{!rows.length&&<p className="muted p-5">No records match this view.</p>}</div>
  const signals=()=>{
    const visible=publishedSignals.filter(signal=>{
      const instrument=signal.instrument.toLowerCase()
      const byMarket=filter==='All'||(filter==='Forex'&&instrument.includes('/')&&!/(xau|btc|eth)/.test(instrument))||(filter==='Gold'&&instrument.includes('xau'))||(filter==='Crypto'&&/(btc|eth|crypto)/.test(instrument))||(filter==='Indices'&&/(us|index)/.test(instrument))
      return byMarket&&matches(`${signal.instrument} ${signal.side} ${signal.commentary}`)
    })
    return <>{choose(['All','Forex','Gold','Crypto','Indices'])}{search('Search signals')}{!supabase?<p role="alert" className="text-loss">Published signals are unavailable because the content database is not configured.</p>:<><p className="muted mb-4">Administrator-published signals. Signals are informational and do not execute trades.</p>{signalsError&&<p role="alert" className="text-loss">{signalsError}</p>}{signalsLoading?<p role="status" className="muted">Loading published signals…</p>:visible.length?table(['Instrument','Side','Entry','Stop loss','Take profit','Commentary','Published'],visible.map(signal=>[signal.instrument,<span className={signal.side==='buy'?'text-profit':'text-loss'}>{signal.side.toUpperCase()}</span>,signal.entry,signal.stop_loss,signal.take_profit,signal.commentary||'—',new Date(signal.created_at).toLocaleDateString()])):<p className="muted">No published signals match this view.</p>}</>}</>
  }
  const marketTable=()=> <>
    <div className="mb-3 grid gap-1">{marketLoading&&<p role="status" className="muted">Loading provider quotes…</p>}{marketError&&<p role="alert" className="text-loss">{marketError}</p>}{Object.entries(marketProviders).map(([provider,status])=><p key={provider} className={status.status==='error'?'text-loss':'muted'}>{status.message||`${provider} connected`}</p>)}</div>
    {table(['Instrument','Provider price','Daily change','Provider / as of','Watchlist'],assets.filter(a=>(filter==='All'||filter===a[2]||filter==='Watchlist'&&saved.includes(a[0]))&&matches(a.join(' '))).map(a=>{
      const quote=marketQuotes.find(item=>item.symbol===a[0])
      const decimals=a[2]==='Forex'?5:2
      const formattedPrice=quote?new Intl.NumberFormat('en-US',{minimumFractionDigits:decimals,maximumFractionDigits:decimals}).format(quote.price):'—'
      const change=quote?.changePercent
      return [<button className="link" onClick={()=>A(a)}>{a[0]} <span className="muted">· {a[1]}</span></button>,<span className="mono">{formattedPrice}</span>,<span className={`mono ${change===null||change===undefined?'muted':change>=0?'text-profit':'text-loss'}`}>{change===null||change===undefined?'—':`${change>=0?'+':''}${change.toFixed(2)}%`}</span>,quote?<span className="muted">{quote.provider}<br/>{quote.observedAt?new Date(quote.observedAt).toLocaleString():'Timestamp unavailable'}</span>:'—',<button className="btn" aria-label={`${saved.includes(a[0])?'Remove':'Add'} ${a[0]} watchlist`} aria-pressed={saved.includes(a[0])} onClick={()=>W(saved.includes(a[0])?saved.filter(x=>x!==a[0]):[...saved,a[0]])}>{saved.includes(a[0])?'★':'☆'}</button>]
    }))}
  </>
  const logo=<button className="brand" onClick={()=>go('home')} aria-label="PIPNOBLE home"><Mark/><span>PIPNOBLE</span></button>
  let content:ReactNode
  if(isAdmin) content=<AdminConsole route={route} navigate={go}/>
  else if(isTradingFeature(route)) content=<TradingFeatures key={route} route={route} go={go} title={title} databaseConfigured={Boolean(supabase)} contentLinks={publishedContentLinks} contentLinksError={contentLinksError} contentLinksLoading={contentLinksLoading} livePools={publishedPools} poolsError={poolsError} poolsLoading={poolsLoading}/>
  else if(route==='home') content=<Homepage go={go} Button={Button} Label={Label} logo={logo} modal={(title,body)=>D({title,body})} openMarkets={label=>{const market=label==='Cryptocurrency'?'Crypto':label==='Global indices'?'Indices':label;go('markets');F(market);A(assets.find(a=>a[2]===market)||assets[0])}}/>
  else if(route.startsWith('auth/'))content=<AuthPage key={page} page={page} go={go}/>
  else if(route.startsWith('trader/'))content=<CopyTradingPaywall go={go}>{title('COPY TRADING','Profile unavailable','Only administrator-published strategies and their connected provider details are displayed.') }<CopyTradingPanel/></CopyTradingPaywall>
  else if(route.startsWith('course/'))content=<>{title('ACADEMY','Course unavailable','Only administrator-published course links are displayed in the academy.') }<button className="btn" onClick={()=>go('academy')}>View published courses</button></>
  else if(route.startsWith('article/'))content=<>{title('RESEARCH DESK','Briefing unavailable','Open a linked article from the live news feed to read the publisher’s original story.')}</>
  else if(page==='markets')content=<>{title('GLOBAL MARKETS / LIVE PROVIDER DATA','Market overview','Quotes are supplied by EODHD or Finnhub; charts are separate TradingView embeds and may use different exchanges or delays.')}{choose(['All','Forex','Gold','Crypto','Indices','Watchlist'])}{search('Search instruments')}<div className="mb-5"><Chart asset={asset} large/></div>{marketTable()}</>
  else if(page==='copy-trading')content=<CopyTradingPaywall go={go}><CopyTradingPanel/></CopyTradingPaywall>
  else if(page==='signals'||page==='my-signals')content=<>{title('PUBLISHED SIGNALS',page==='signals'?'Trading signals':'My signals')}{signals()}</>
  else if(page==='market-news')content=<>{title('RESEARCH DESK','Forex news','Headlines from public central-bank and macroeconomic sources, linked to their original publishers.') }<ForexNewsWidget/></>
  else if(page==='academy'||page==='my-courses'){
    const links=publishedContentLinks.filter(link=>link.content_type==='course')
    content=<>{title('PIPNOBLE ACADEMY',page==='academy'?'Published courses':'My courses','Course information is shown only when published by an administrator. No purchase or enrollment is assumed.')}{contentLinksError&&<p role="alert" className="mb-3 text-loss">{contentLinksError}</p>}{contentLinksLoading?<p role="status" className="muted">Loading published courses…</p>:page==='my-courses'?<p className="panel p-5 muted">Course enrollment records are not connected, so no course ownership or progress is displayed.</p>:links.length?<div className="cards">{links.map(link=><article className="panel p-5" key={link.id}><h2 className="text-xl">{link.title}</h2><p className="muted my-3">{link.description}</p><a className="btn inline-flex" href={link.url} target="_blank" rel="noopener noreferrer">Open course ↗</a></article>)}</div>:!contentLinksError?<p className="panel p-5 muted">{supabase?'No courses have been published.':'Published courses are unavailable because the content database is not configured.'}</p>:null}</>
  }
  else if(page==='membership')content=<>{title('MEMBERSHIP','Membership status','Copy Trading access requires a completed, server-verified payment.') }<div className="panel grid max-w-2xl gap-3 p-5"><h2 className="text-xl">Copy Trading access</h2><p className="text-gold">$199 USD · one-time</p><p className="muted">When configured, checkout uses NOWPayments. Access is enabled only after the provider confirms the payment.</p><button className="btn btn-gold justify-self-start" onClick={()=>go(`${isMember?'member/':''}copy-trading`)}>View access and payment status</button></div></>
  else if(page==='trading-terminal')content=<>{title('READ-ONLY MARKET TERMINAL','Trading terminal','Charts use the selected market provider. Direct order entry is not enabled on this website.') }<div className="grid gap-4"><label className="grid max-w-xs gap-2">Instrument<select className="field" value={asset[0]} onChange={e=>A(assets.find(a=>a[0]===e.target.value)||assets[0])}>{assets.map(a=><option key={a[0]} value={a[0]}>{a[0]} · {a[1]}</option>)}</select></label><Chart asset={asset} large/><p className="muted">No account positions or order history are shown because a live terminal data connection is not configured.</p></div></>
  else if(page==='overview')content=<>{title('MEMBER WORKSPACE','Welcome to PIPNOBLE','Only data returned by configured providers and published records is displayed. Balances and performance require a verified account-data connection.') }<h2 className="text-xl mb-3">Live market quotes</h2>{marketTable()}<h2 className="text-xl my-4">Published signals</h2>{signals()}<h2 className="text-xl my-4">Latest forex headlines</h2><ForexNewsWidget limit={3}/></>
  else if(page==='settings')content=<>{title('ACCOUNT PREFERENCES','Settings','Sign-in is managed by the configured authentication provider. Broker accounts are managed through the secured copy-trading connection flow.') }<div className="panel p-5"><p className="muted">No additional profile or notification-preference service is connected.</p><button className="btn mt-4" onClick={()=>go('member/copy-trading')}>Manage connected trading accounts</button></div></>
  else if(page==='transactions')content=<>{title('MEMBER RECORDS','Transactions','Transactions are displayed only when provided by a connected billing service.') }<p className="panel p-5 muted">No member transaction-history service is connected.</p></>
  else if(page==='notifications')content=<>{title('MEMBER RECORDS','Notifications','Notifications are displayed only when created by connected services.') }<p className="panel p-5 muted">No notification service is connected.</p></>
  else content=<>{title('ABOUT PIPNOBLE',page==='support'?'Support':'Trade with distinction.','A private ecosystem for market research, connected trading services and education.') }<div className="panel p-6"><h2 className="text-xl mb-3">Service availability and risk</h2><p className="muted">Market information is supplied by configured providers. The website terminal is read-only; Copy Trading access requires a one-time $199 USD payment confirmed by NOWPayments and an eligible connected broker account. Pool contributions are not processed here. Trading can involve substantial losses.</p></div></>

  if(isMember&&memberAuthStatus==='checking')content=<p role="status" className="muted">Checking your sign-in…</p>
  else if(isMember&&memberAuthStatus==='unconfigured')content=<p role="alert" className="panel p-5 text-loss">The member workspace is unavailable because account authentication is not configured.</p>
  else if(isMember&&memberAuthStatus==='error')content=<p role="alert" className="panel p-5 text-loss">Could not verify your sign-in: {memberAuthError}</p>
  else if(isMember&&memberAuthStatus==='signed-out')content=<AuthPage page="login" go={go}/>

  const workspaceName=isAdmin?'Admin console':'Member workspace'
  const workspacePages=isAdmin?adminNav:memberNav
  const role=isAdmin?'Administrator':memberAuthStatus==='signed-in'?'Member':'Visitor'
  const chooseWorkspace=(v:string)=>go(dest(v))
  const hamburger=<button className={`${iconButton} min-[951px]:hidden`} aria-label="Open navigation menu" aria-haspopup="dialog" aria-expanded={overlay==='menu'} onClick={()=>setOverlay('menu')}><Icon name="menu"/></button>
  return <>{shell?<div className={`workspace ${collapsed?'workspace-collapsed':''}`}>
    <aside id="workspace-sidebar">
      <div className={`flex h-17 items-center border-b border-line ${collapsed?'justify-center':'px-4'}`}>{collapsed?<button className="brand" onClick={()=>go('home')} aria-label="PIPNOBLE home"><Mark/></button>:logo}</div>
      <div className="min-h-0 flex-1 overflow-y-auto">{!collapsed&&<div className="px-4 pt-5 pb-1"><Label>{workspaceName}</Label></div>}<Navigation pages={workspacePages} active={page} choose={chooseWorkspace} compact={collapsed}/></div>
    </aside>
    <div className="min-w-0">
      <header className="workspace-top">
        {hamburger}
        <button className={`${iconButton} max-[950px]:hidden`} aria-label={collapsed?'Expand sidebar':'Collapse sidebar'} title={collapsed?'Expand sidebar':'Collapse sidebar'} aria-controls="workspace-sidebar" aria-expanded={!collapsed} onClick={()=>setCollapsed(v=>!v)}><Icon name="sidebar"/></button>
        <div className="mr-auto min-w-0"><p className="muted truncate leading-tight max-sm:hidden">{workspaceName}</p><p className="truncate font-semibold leading-tight sm:text-base">{name}</p></div>
        <button className={`${iconButton} lg:flex lg:w-auto lg:gap-2 lg:px-3`} aria-label="Search workspace" aria-haspopup="dialog" aria-expanded={overlay==='search'} onClick={()=>setOverlay('search')}><Icon name="search"/><span className="hidden text-sm lg:inline">Search pages</span></button>
        {marketQuotes.length>0&&<span className="badge max-lg:hidden">Provider quotes loaded</span>}
        <button className={iconButton} aria-label="Notifications" title="Notifications" onClick={()=>chooseWorkspace('Notifications')}><Icon name="bell"/></button>
        <div className="flex items-center gap-2 sm:border-l sm:border-line sm:pl-3"><button className="avatar" aria-label="Open account options" aria-haspopup="dialog" aria-expanded={overlay==='account'} onClick={()=>setOverlay('account')}>PN</button><span className="badge max-xl:hidden">{role}</span></div>
      </header>
      <main className="workspace-main">{content}</main>
    </div>
    {!isAdmin&&<nav className="bottom-nav" aria-label="Quick navigation">{['Overview','Markets','Trading Terminal','Settings'].map(v=><button aria-current={page===slug(v)?'page':undefined} key={v} onClick={()=>go(dest(v))}>{v==='Trading Terminal'?'Terminal':v}</button>)}</nav>}
  </div>:<><header className="site-header"><div className="wrap flex items-center justify-between gap-4">{logo}<nav className="public-nav" aria-label="Public navigation">{publicNav.map(v=><button key={v} aria-current={page===slug(v)?'page':undefined} onClick={()=>go(slug(v))}>{v}</button>)}</nav><div className="header-actions"><button className="login" onClick={()=>go('auth/login')}>Login</button><Button primary onClick={()=>go('auth/register')}>Join PIPNOBLE <span aria-hidden="true">↗</span></Button></div>{hamburger}</div></header><main className={route==='home'||route.startsWith('auth/')?'':'wrap py-10 sm:py-14'}>{content}</main>{route!=='home'&&<footer className="footer"><div className="wrap flex flex-wrap items-center justify-between gap-4">{logo}<p className="muted">Quotes and headlines are linked to their providers. Trading involves risk.</p><div className="flex flex-wrap gap-3">{[['Market news','market-news'],['Member sign-in','auth/login'],['Admin sign-in','admin/overview'],['Support','support'],['Legal & risk','about']].map(([t,p])=><button className="link" key={p} onClick={()=>go(p)}>{t}</button>)}</div></div></footer>}</>}
  {overlay&&<NavOverlay key={overlay} mode={overlay} title={overlay==='search'?'Search workspace':overlay==='account'?'Account options':shell?workspaceName:'PIPNOBLE'} close={()=>setOverlay(null)}>
    {overlay==='search'?<PageSearch pages={workspacePages} active={page} choose={chooseWorkspace}/>:overlay==='account'?<div className="grid gap-3 p-4"><p className="muted">{role} · {isAdmin?'Admin console':'Member workspace'}</p><Button onClick={()=>chooseWorkspace(isAdmin?'Overview':'Settings')}>{isAdmin?'Admin overview':'Settings'}</Button><Button onClick={async()=>{if(supabase){const {error}=await supabase.auth.signOut();if(error)N(`Could not sign out: ${error.message}`);else go('home')}}}>Sign out</Button><Button onClick={()=>go('home')}>Return to public website</Button></div>:<>
      <Navigation pages={shell?workspacePages:[...publicNav,'Market News']} active={page} choose={shell?chooseWorkspace:v=>go(slug(v))}/>
      {!shell&&<div className="grid gap-2 border-t border-line p-4"><Button onClick={()=>go('auth/login')}>Login</Button><Button primary onClick={()=>go('auth/register')}>Join PIPNOBLE</Button></div>}
    </>}
  </NavOverlay>}
  {notice&&<div role="status" className="toast"><span>{notice}</span><button className="btn" onClick={()=>N('')} aria-label="Dismiss message">×</button></div>}
  {dialog&&<dialog ref={el=>{if(el&&!el.open)el.showModal()}} onCancel={()=>D(null)} aria-labelledby="dialog-title"><h2 id="dialog-title" className="display text-3xl mb-4">{dialog.title}</h2>{dialog.body}<div className="flex gap-2 mt-5 justify-end"><Button onClick={()=>D(null)}>Close</Button></div></dialog>}</>
}
