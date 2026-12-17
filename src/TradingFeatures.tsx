import { useEffect, useState, type ComponentType, type ReactNode } from 'react'

const platforms = ['MT4', 'MT5', 'cTrader']
const markets = ['Forex', 'Gold', 'Crypto', 'Indices']
const strategies = ['Trend following', 'Mean reversion', 'Breakout']
const money = (n: number) => n.toLocaleString('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 2 })
const date = (n: number) => new Date(n).toLocaleDateString()
const uid = () => crypto.randomUUID().slice(0, 8).toUpperCase()
const sum = <T,>(items: T[], value: (item: T) => number) => items.reduce((total, item) => total + value(item), 0)
const risk = 'Capital is at risk. Losses are possible, and historical performance does not guarantee future results.'
type Bot = { id: string; name: string; summary: string; description: string; platforms: string[]; markets: string[]; strategy: string; instruments: string; frames: string; minimum: number; price: number; discount: number; instructions: string; version: string; status: string; added: number; logo?: File; screenshot?: File; file?: File; docs?: File }
type Pool = { id: string; name: string; description: string; markets: string; manager: string; minimum: number; maximum: number; capacity: number; fees: string; lock: number; terms: string; redemption: string; status: string }
type Purchase = { id: string; bot: Bot; amount: number; date: number; payment: string }
type Investment = { id: string; pool: Pool; amount: number; date: number; asset: string; payment: string; allocated?: number; status: 'Pending allocation' | 'Allocated' }
type Redemption = { id: string; investment: string; amount: number; date: number; status: string }
const initialBots: Bot[] = [
  ['Atlas FX', 'Tracks established trends across major currency pairs.', 'MT5', 'Forex', 'Trend following', 'EUR/USD, GBP/USD', 'H1, H4', 249],
  ['Aurum Range', 'Uses session ranges to identify mean-reversion setups in gold.', 'MT4', 'Gold', 'Mean reversion', 'XAU/USD', 'M15, H1', 179],
  ['Meridian Index', 'Monitors opening-range breaks in major equity indices.', 'cTrader', 'Indices', 'Breakout', 'US500, US100', 'M15, M30', 329],
  ['Vector Digital', 'Monitors volatility-adjusted breakout conditions.', 'MT5', 'Crypto', 'Breakout', 'BTC/USD, ETH/USD', 'H1, H4', 199],
].map(([name, summary, platform, market, strategy, instruments, frames, price], i) => ({
  id: `B${i + 1}`, name: String(name), summary: String(summary), description: `${summary} The sample configuration uses predefined exit rules and configurable position sizing. Execution depends on broker conditions.`,
  platforms: [String(platform)], markets: [String(market)], strategy: String(strategy), instruments: String(instruments), frames: String(frames), minimum: 1000, price: Number(price), discount: 0, instructions: 'Review the documentation, import the package into your supported terminal, and test the settings on a demo account before considering live use.', version: '1.0.0', status: 'Published', added: Date.now() - (4 - i) * 86400000,
}))
const initialPools: Pool[] = [
  { id: 'P1', name: 'Global Macro Pool', description: 'The proposed strategy takes directional positions around macroeconomic themes, with exposure limits by instrument and trading session.', markets: 'Forex, Gold, Indices', manager: 'PIPNOBLE Macro Desk (fictional)', minimum: 500, maximum: 100000, capacity: 300000, fees: 'Illustrative: 1% annual management fee; no performance fee.', lock: 90, terms: 'Subject to eligibility, applicable permissions and the final investment agreement. No live offering is available.', redemption: 'Requests may be reviewed after the lock-up, subject to verified valuation and available liquidity. Illustrative review period: 10 business days.', status: 'Open' },
  { id: 'P2', name: 'Systematic Markets Pool', description: 'The proposed strategy uses rules-based exposure to liquid indices and currencies, adjusted for volatility.', markets: 'Forex, Indices', manager: 'PIPNOBLE Systematic Desk (fictional)', minimum: 500, maximum: 100000, capacity: 250000, fees: 'Illustrative: 1.25% annual management fee; no performance fee.', lock: 120, terms: 'Subject to eligibility, jurisdictional permissions and signed terms. No live offering is available.', redemption: 'Monthly review windows after lock-up, subject to verified valuation and available liquidity. Illustrative review period: 15 business days.', status: 'Paused' },
]
const effectivePrice = (bot: Bot) => bot.discount || bot.price
export function useTradingFeatures() {
  const [bots, setBots] = useState(initialBots)
  const [pools, setPools] = useState(initialPools)
  const [purchases, setPurchases] = useState<Purchase[]>([])
  const [investments, setInvestments] = useState<Investment[]>([])
  const [redemptions, setRedemptions] = useState<Redemption[]>([])
  return { bots, setBots, pools, setPools, purchases, setPurchases, investments, setInvestments, redemptions, setRedemptions }
}
export const isTradingFeature = (route: string) => /^(member\/(trading-bots|my-bots|pooled-trading|my-investments)|admin\/(bot-management|bot-sales|pool-management))(\/|$)/.test(route)
type UI = {
  Button: ComponentType<{ children: ReactNode; onClick?: () => void; primary?: boolean }>
  Label: ComponentType<{ children: ReactNode }>
  title: (label: string, title: string, description?: string) => ReactNode
  table: (headers: string[], rows: ReactNode[][]) => ReactNode
  confirm: (title: string, content: ReactNode, action: (data: FormData) => void) => void
  log: (message: string) => void
}
const badge = (s: string) => <span className="badge">{s}</span>
const panel = 'panel min-w-0 p-4 sm:p-5'
const buttons = 'flex flex-wrap items-center gap-2'
const grid = 'grid gap-4 sm:grid-cols-2 xl:grid-cols-3'
const fieldLabel = 'grid min-w-0 gap-1.5'
const details = (rows: [string, ReactNode][]) => <dl className="grid gap-4 sm:grid-cols-2">{rows.map(([k, v]) => <div key={k} className="min-w-0"><dt className="muted">{k}</dt><dd className="mt-1 break-words">{v}</dd></div>)}</dl>
const metrics = (rows: [string, ReactNode][]) => <div className={`${grid} mb-5`}>{rows.map(([k,v]) => <div className={panel} key={k}><p className="muted">{k}</p><strong className="mono mt-1 block text-lg">{v}</strong></div>)}</div>
const input = (label: string, value: string | number = '', type = 'text', constraints: { min?: number; max?: number; step?: number; required?: boolean } = {}) => <label className={fieldLabel}>{label}<input className="field" name={label} type={type} defaultValue={type === 'file' ? undefined : value} required={type !== 'file'} {...constraints}/></label>
const text = (label: string, value = '') => <label className={fieldLabel}>{label}<textarea className="field min-h-24" name={label} defaultValue={value} required/></label>
const select = (label: string, options: string[], value?: string) => <label className={fieldLabel}>{label}<select className="field" name={label} defaultValue={value}>{options.map(o => <option key={o}>{o}</option>)}</select></label>
const checks = (label: string, values: string[], existing: string[]) => <fieldset className="min-w-0"><legend>{label}</legend><div className="flex flex-wrap gap-x-4">{values.map(v => <label key={v} className="flex min-h-11 items-center gap-2"><input name={label} type="checkbox" value={v} defaultChecked={existing.includes(v)}/>{v}</label>)}</div></fieldset>
const read = (data: FormData, key: string) => String(data.get(key) ?? '').trim()
const fileFrom = (data: FormData, key: string, previous?: File) => { const value = data.get(key); return value instanceof File && value.size ? value : previous }
function download(file: Blob, name: string) {
  const url = URL.createObjectURL(file)
  const link = document.createElement('a')
  link.href = url
  link.download = name
  link.click()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}
function BotArt({bot, screenshot = false}: {bot: Bot; screenshot?: boolean}) {
  const [failed, fail] = useState(false)
  const source = screenshot ? bot.screenshot : bot.logo
  const [url, setUrl] = useState('')
  useEffect(() => {
    fail(false)
    if (!source?.type.startsWith('image/')) { setUrl(''); return }
    const next = URL.createObjectURL(source)
    setUrl(next)
    return () => URL.revokeObjectURL(next)
  }, [source])
  return <div className={`course-art relative grid place-items-center border-b border-line ${screenshot ? '!h-52' : ''}`}>
    {url && !failed ? <img src={url} alt={`${bot.name} ${screenshot ? 'screenshot' : 'logo'}`} onError={() => fail(true)} className="absolute inset-0 size-full object-contain"/> :
      <svg viewBox="0 0 320 100" aria-hidden="true"><g stroke="currentColor" className="text-gold" fill="none"><path opacity=".22" d="M0 25h320M0 50h320M0 75h320M40 0v100M80 0v100M120 0v100M160 0v100M200 0v100M240 0v100M280 0v100"/><path strokeWidth="1.6" d={bot.strategy === 'Breakout' ? 'M15 78l45-4 22-22 34 9 36-12 44 5 37-30 39 6 32-18' : bot.strategy === 'Mean reversion' ? 'M15 57l40-16 28 20 30 5 33-29 29-6 37 22 41 12 27-22 24 4' : 'M15 77l38-11 25 5 27-23 35 9 31-28 43 9 29-15 33 4 28-14'}/><path d="M160 26l19 11v22l-19 11-19-11V37z" fill="#192943"/><path d="M152 48h16m-8-8v16"/></g></svg>}
  </div>
}

function Records({headers, rows, table, statuses = []}: {headers:string[]; rows: {key: string; status: string; cells: ReactNode[]}[]; table:UI['table']; statuses?:string[]}) {
  const [query, search] = useState(''), [status, filter] = useState('All'), [page, turn] = useState(0)
  const results = rows.filter(r => r.key.toLowerCase().includes(query.trim().toLowerCase()) && (status === 'All' || r.status === status))
  const limit = 5, last = Math.max(0, Math.ceil(results.length / limit) - 1), index = Math.min(page, last)
  return <><div className="mb-4 grid gap-3 sm:grid-cols-[minmax(0,22rem)_minmax(0,12rem)]"><label className={fieldLabel}>Search records<input value={query} className="field" onChange={e => {search(e.target.value);turn(0)}} placeholder="Search by name or reference"/></label>{statuses.length > 0 && <label className={fieldLabel}>Status<select className="field" value={status} onChange={e => {filter(e.target.value);turn(0)}}>{['All',...statuses].map(s => <option key={s}>{s}</option>)}</select></label>}</div>{table(headers, results.slice(index * limit, index * limit + limit).map(r => r.cells))}
    <div className="mt-3 flex flex-wrap items-center justify-between gap-2"><p className="muted">{results.length} {results.length === 1 ? 'record' : 'records'} · Page {index + 1} of {last + 1}</p><div className={buttons}><button className="btn disabled:opacity-50" disabled={!index} onClick={() => turn(index - 1)}>Previous</button><button className="btn disabled:opacity-50" disabled={index >= last} onClick={() => turn(index + 1)}>Next</button></div></div></>
}

function Checkout({ui, bot, pool, limit, blocked, back, finish, record}: {ui:UI; bot?:Bot; pool?:Pool; limit:number; blocked?:boolean; back:()=>void; finish:()=>void; record:(amount:number, asset:string, payment:string, ref:string)=>void}) {
  const {Button, Label, title} = ui
  const [stage, step] = useState(pool ? 1 : 3), [amount, setAmount] = useState(bot ? String(effectivePrice(bot)) : ''), [error, setError] = useState(''), [asset, setAsset] = useState(''), [payment, setPayment] = useState('Pending'), [expiry, setExpiry] = useState(0)
  const [ref] = useState(() => `${pool ? 'INV' : 'BOT'}-${uid()}`), [invoice, setInvoice] = useState('')
  const headings = ['Select amount','Review investment','Crypto checkout','Payment confirmation','Confirmation']
  const paymentLabels: Record<string,string> = {Pending:pool?'Awaiting payment':'Pending',Confirming:pool?'Confirming transaction':'Confirming',Confirmed:'Payment confirmed',Failed:'Payment failed',Expired:'Payment expired'}
  const statusOptions:Record<string,string[]> = {Pending:['Confirming','Failed','Expired'],Confirming:['Confirmed','Failed','Expired'],Confirmed:[],Failed:[],Expired:[]}
  const initiate = () => {setInvoice(`DEMO-${uid()}`);setExpiry(Date.now()+15*60000);setPayment('Pending');step(4)}
  useEffect(() => {
    if (stage !== 4 || !['Pending','Confirming'].includes(payment)) return
    const timer = setTimeout(() => setPayment('Expired'), Math.max(0, expiry - Date.now()))
    return () => clearTimeout(timer)
  }, [stage, payment, expiry])
  if (blocked && stage !== 5) return <>{title('PIPNOBLE / PREVIEW',pool?'Contributions unavailable':'Already in your library')}<Button onClick={pool?back:finish}>{pool?'View pool':'View My Bots'}</Button></>
  return <>{title(pool ? 'POOLED TRADING / CONTRIBUTION PREVIEW' : 'TRADING BOTS / PURCHASE PREVIEW', headings[stage - 1], bot?.name || pool?.name)}
    <div className="mb-5 flex flex-wrap gap-2" aria-label="Checkout progress">{headings.map((v,i) => (pool || i >= 2) && <span key={v} className={`badge ${stage===i+1?'selected':''}`} aria-current={stage===i+1?'step':undefined}>{pool?i+1:i-1}. {v}</span>)}</div>
    <div className={`${panel} max-w-3xl`}>
    {stage===1 && pool && <form noValidate className="grid gap-4" onSubmit={e => {e.preventDefault();const n=Number(amount);if(!amount.trim()||!Number.isFinite(n)||n<pool.minimum||n>limit||Math.abs(n*100-Math.round(n*100))>0.00001){setError(`Enter a USD amount from ${money(pool.minimum)} to ${money(limit)}, with up to two decimal places.`);return}setError('');step(2)}}>
      {details([['Selected pool',pool.name],['Minimum investment',money(pool.minimum)],['Maximum per contribution',money(pool.maximum)],['Available demo capacity',money(limit)]])}
      <label className={fieldLabel}>Investment amount (USD)<input className="field" inputMode="decimal" type="number" step=".01" min={pool.minimum} max={limit} value={amount} onChange={e=>{setAmount(e.target.value);setError('')}} aria-invalid={!!error} aria-describedby={error?'amount-error':undefined} placeholder="500.00"/></label>
      {error&&<p id="amount-error" role="alert" className="text-loss">{error}</p>}<div className={buttons}><Button onClick={back}>Cancel</Button><Button primary>Review investment</Button></div></form>}
    {stage===2 && pool && <form className="grid gap-4" onSubmit={e=>{e.preventDefault();step(3)}}>
      {details([['Investment amount',money(Number(amount))],['Applicable fees',pool.fees],['Lock-up',`${pool.lock} days`],['Investment agreement',pool.terms],['Redemption terms',pool.redemption]])}
      <p>{risk}</p><label className="flex min-h-11 items-center gap-2"><input type="checkbox" required/> I reviewed the illustrative terms, fees and risk disclosure.</label>
      <div className={buttons}><Button onClick={()=>step(1)}>Back</Button><Button primary>Continue to crypto selection</Button></div></form>}
    {stage===3 && <form className="grid gap-4" onSubmit={e=>{e.preventDefault();initiate()}}>
      <Label>NOWPayments · Integration preview</Label><p className="muted">Live checkout would list eligible currencies returned by NOWPayments for this invoice. No provider is connected, so only a simulated currency is available.</p>
      {details([['USD total',money(Number(amount))],['Payment estimate','Provider quote required']])}
      <label className={fieldLabel}>Cryptocurrency<select className="field" required value={asset} onChange={e=>setAsset(e.target.value)}><option value="">Select a demo option</option><option value="Simulated provider asset">Provider asset (simulation)</option></select></label>
      <div className={buttons}><Button onClick={pool?()=>step(2):back}>Back</Button><Button primary>Create demo invoice</Button></div>
    </form>}
    {stage===4 && <div className="grid gap-4">
      <div className="flex flex-wrap items-center justify-between gap-2"><Label>NOWPayments · Demo invoice</Label><span role="status">{badge(paymentLabels[payment])}</span></div>
      <p className="muted">Do not send funds. A live invoice would require sending the quoted amount on the displayed network to the provider address before expiration.</p>
      <div className="grid gap-4 sm:grid-cols-[120px_1fr]"><div className="grid min-h-28 place-items-center rounded border border-dashed border-line p-3 text-center muted">▦<br/>QR placeholder</div>{details([['Invoice',invoice],['Crypto asset',asset],['USD total',money(Number(amount))],['Estimated crypto amount','Awaiting provider quote'],['Payment address','Unavailable in demo'],['Invoice expiration',new Date(expiry).toLocaleString()]])}</div>
      {pool && <p className="muted">Payment and allocation are separate. {payment==='Confirmed'?'Submit this confirmed demo payment for allocation review.':'Allocation cannot begin until payment is confirmed.'}</p>}
      <div className={buttons}>
        {statusOptions[payment].map(s=><Button key={s} primary={s==='Confirming'||s==='Confirmed'} onClick={()=>setPayment(s!=='Expired'&&Date.now()>=expiry?'Expired':s)}>Simulate {paymentLabels[s].toLowerCase()}</Button>)}
        {['Failed','Expired'].includes(payment)&&<Button primary onClick={()=>step(3)}>Retry with new invoice</Button>}
        {payment==='Confirmed'&&<Button primary onClick={()=>{record(Number(amount),asset,invoice,ref);step(5)}}>{pool?'Submit for allocation':'Complete demo purchase'}</Button>}
        <Button onClick={back}>Exit checkout</Button>
      </div></div>}
    {stage===5 && <div className="grid gap-4"><span role="status" className="text-profit">{pool?'Payment confirmed · Pending allocation':'Demo purchase confirmed'}</span>
      {details([['Reference',ref],[pool?'Pool':'Bot',pool?.name||bot?.name],['USD amount',money(Number(amount))],['Crypto asset',asset],['Payment reference',invoice],['Date',date(Date.now())],...(pool?[['Allocation status','Pending administrator review'] as [string,string]]:[])])}
      <div><Button primary onClick={finish}>{pool?'View My Investments':'View My Bots'}</Button></div></div>}
    </div>
  </>
}

const poolSections = [['','Pool Overview'],['requests','Investment Requests'],['investors','Investor Management'],['payments','Payment Management'],['redemptions','Redemption Requests'],['performance','Pool Performance'],['history','Transaction History']]
export function TradingFeatures(props: UI & {route:string; go:(route:string)=>void; state:ReturnType<typeof useTradingFeatures>; contentLinks?: {id:string;content_type:'course'|'bot';title:string;url:string;description:string}[]; liveData?:boolean; livePools?:{id:string;name:string;manager:string;markets:string;minimum_contribution:number;maximum_contribution:number;capacity:number;lock_days:number;terms:string;status:string}[]; poolsError?:string;poolsLoading?:boolean}) {
  const {route,go,state,Button,Label,title,table,confirm,log} = props
  const {bots,setBots,pools,setPools,purchases,setPurchases,investments,setInvestments,redemptions,setRedemptions} = state
  const displayedPools:Pool[]=props.liveData?(props.livePools||[]).map(p=>({id:p.id,name:p.name,description:p.terms,markets:p.markets,manager:p.manager,minimum:p.minimum_contribution,maximum:p.maximum_contribution,capacity:p.capacity,fees:'See approved terms',lock:p.lock_days,terms:p.terms,redemption:p.terms,status:'Open'})):pools
  const [,section,sub,id] = route.split('/')
  const [query,search] = useState(''),[filters,setFilters] = useState<Record<string,string>>({}),[error,setError] = useState('')
  const member = (page:string) => go(`member/${page}`)
  const admin = (page:string) => go(`admin/${page}`)
  const pageLink = (path:string,label:string,primary=false) => <Button primary={primary} onClick={()=>go(path)}>{label}</Button>
  const reserved = (p:Pool) => sum(investments.filter(i=>i.pool.id===p.id), i=>i.amount)
  const poolLimit = (p:Pool) => Math.min(p.maximum,Math.max(0,p.capacity-reserved(p)))
  const canInvest = (p:Pool) => p.status==='Open'&&poolLimit(p)>=p.minimum
  const poolCTA = (p:Pool) => props.liveData ? badge('Enrollment not enabled') : canInvest(p) ? pageLink(`member/pooled-trading/invest/${p.id}`,'Invest Now',true) : badge('Contributions unavailable')
  const botCTA = (b:Bot) => purchases.some(p=>p.bot.id===b.id) ? pageLink('member/my-bots','View in My Bots') : pageLink(`member/trading-bots/purchase/${b.id}`,'Purchase',true)
  const message = (text:string) => <div className={`${panel} muted`}>{text}</div>
  const sample = 'Preview only. Changes are kept for this session; no payments or real balances are involved.'
  const missing = (path:string) => <>{title('PIPNOBLE / PREVIEW','Record unavailable','The item may have been removed or is not available in this preview session.')}{pageLink(path,'Back to overview')}</>

  if(section==='trading-bots'){
    if(sub){
      const bot=bots.find(b=>b.id===id&&b.status==='Published')
      if(!bot)return missing('member/trading-bots')
      if(sub==='purchase'){
        return <Checkout ui={props} bot={bot} limit={0} blocked={purchases.some(p=>p.bot.id===bot.id)} back={()=>member(`trading-bots/details/${bot.id}`)} finish={()=>member('my-bots')} record={(amount,_asset,payment,ref)=>setPurchases(items=>[...items,{id:ref,bot,amount,payment,date:Date.now()}])}/>
      }
      return <>{title('TRADING BOTS / PRODUCT DETAILS',bot.name,bot.summary)}
        <div className="grid gap-5 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]"><div className="grid gap-4"><div className="panel overflow-hidden"><BotArt bot={bot} screenshot/></div><div className={panel}><h2 className="text-xl mb-3">Strategy & compatibility</h2><p className="muted mb-4">{bot.description}</p>{details([['Trading strategy',bot.strategy],['Platforms',bot.platforms.join(', ')],['Supported markets',bot.markets.join(', ')],['Instruments',bot.instruments],['Timeframes',bot.frames],['Recommended minimum account balance',money(bot.minimum)]])}</div><div className={panel}><h2 className="text-xl mb-2">Installation & documentation</h2><p className="muted mb-3 whitespace-pre-wrap">{bot.instructions}</p>{bot.docs?<Button onClick={()=>download(bot.docs!,bot.docs!.name)}>Download documentation</Button>:<p className="muted">No separate documentation uploaded.</p>}</div></div><div className="grid content-start gap-4"><div className={panel}><Label>One-time purchase · v{bot.version}</Label><p className="mono text-2xl mt-3 mb-4">{money(effectivePrice(bot))} USD</p>{botCTA(bot)}</div><div className={panel}><h2 className="text-xl mb-2">Risk & testing</h2><p className="muted">{risk} No verified backtests or live performance records are available.</p></div>{pageLink('member/trading-bots','Back to Trading Bots')}</div></div></>
    }
    const visible=bots.filter(b=>b.status==='Published'&&`${b.name} ${b.summary}`.toLowerCase().includes(query.trim().toLowerCase())&&(!filters.Platform||b.platforms.includes(filters.Platform))&&(!filters.Market||b.markets.includes(filters.Market))&&(!filters.Strategy||b.strategy===filters.Strategy)&&(!filters.Price||(filters.Price==='Under $200'?effectivePrice(b)<200:effectivePrice(b)>=200)))
    const botCards=(items:Bot[])=><div className={grid}>{items.map(b=><article key={b.id} className="panel flex min-w-0 flex-col overflow-hidden"><BotArt bot={b}/><div className="flex flex-1 flex-col gap-3 p-4 sm:p-5"><div className={buttons}>{[...b.platforms,...b.markets].map(v=><span className="badge" key={v}>{v}</span>)}</div><h3 className="text-xl break-words">{b.name}</h3><p className="muted">{b.summary}</p><p className="muted">{b.strategy}</p><p className="mono text-lg mt-auto">{money(effectivePrice(b))} <span className="muted text-sm">USD</span> {b.discount>0&&<del className="muted text-sm">{money(b.price)}</del>}</p><div className={buttons}>{pageLink(`member/trading-bots/details/${b.id}`,'View Details')}{botCTA(b)}</div></div></article>)}</div>
    const featured=visible.filter(b=>['B1','B2'].includes(b.id)), recent=[...visible].filter(b=>!featured.includes(b)).sort((a,b)=>b.added-a.added),linkedBots=(props.contentLinks||[]).filter(link=>link.content_type==='bot')
    return <>{title('AUTOMATED STRATEGIES / MARKETPLACE','Trading Bots','Browse platform-specific trading automation, compare strategies and review the setup requirements before purchasing.') }
      <div className={`${panel} mb-7`}><div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5"><label className={fieldLabel}>Search bots<input className="field" type="search" value={query} onChange={e=>search(e.target.value)} placeholder="Search by name"/></label>{([['Platform',platforms],['Market',markets],['Price',['Under $200','$200 and above']],['Strategy',strategies]] as [string,string[]][]).map(([key,list])=><label key={key} className={fieldLabel}>{key}<select className="field" value={filters[key]||''} onChange={e=>setFilters({...filters,[key]:e.target.value})}><option value="">All</option>{list.map(v=><option key={v}>{v}</option>)}</select></label>)}</div><div className={`${buttons} mt-3`}><span className="muted mr-auto">{visible.length} {visible.length===1?'bot':'bots'} · Demo catalog</span><Button onClick={()=>{search('');setFilters({})}}>Clear filters</Button>{pageLink('member/my-bots','My Bots')}</div></div>
      {featured.length>0&&<section className="mb-7"><h2 className="display text-3xl mb-4">Featured bots</h2>{botCards(featured)}</section>}{recent.length>0&&<section><h2 className="display text-3xl mb-4">Recently added bots</h2>{botCards(recent)}</section>}{!visible.length&&message('No trading bots match these filters.')}{linkedBots.length>0&&<section className="mt-8"><h2 className="display mb-4 text-3xl">Additional bot resources</h2><div className={grid}>{linkedBots.map(link=><article className={panel} key={link.id}><h3 className="text-xl">{link.title}</h3><p className="muted my-3">{link.description}</p><a className="btn inline-flex" href={link.url} target="_blank" rel="noreferrer">Open bot resource ↗</a></article>)}</div></section>}
    </>
  }

  if(section==='my-bots')return <>{title('AUTOMATION LIBRARY','My Bots','Only bots with a confirmed demo purchase appear here. Downloaded sample files do not place trades.')}{!purchases.length?<div className={panel}><p className="muted mb-4">You haven’t purchased any bots in this session.</p>{pageLink('member/trading-bots','Browse Trading Bots',true)}</div>:<div className={grid}>{purchases.map(p=>{const current=bots.find(b=>b.id===p.bot.id), update=current&&current.status==='Published'&&current.version!==p.bot.version?current:undefined; return <article key={p.id} className={panel}><h2 className="text-xl mb-3">{p.bot.name}</h2>{details([['Version purchased',p.bot.version],['Purchased',date(p.date)],['Platform',p.bot.platforms.join(', ')],['Status',badge('Confirmed · Demo')],['Updates',update?`v${update.version} available`:'No update available'],['Purchase reference',p.id]])}<div className={`${buttons} mt-4`}><Button primary onClick={()=>download(p.bot.file||new Blob([`${p.bot.name}\nVersion ${p.bot.version}\nNon-executable demonstration package.\n\n${p.bot.instructions}`],{type:'text/plain'}),p.bot.file?.name||`${p.bot.id}-demo.txt`)}>Download</Button><Button onClick={()=>confirm('Installation guide',<p className="whitespace-pre-wrap">{p.bot.instructions}</p>,()=>{})}>Installation guide</Button>{update?.file&&<Button onClick={()=>download(update.file!,update.file!.name)}>Download update</Button>}</div></article>})}</div>}</>

  if(section==='pooled-trading'){
    if(sub){
      const pool=displayedPools.find(p=>p.id===id)
      if(!pool)return props.poolsError?<>{title('POOLED TRADING / DATA ERROR','Pool details unavailable',props.poolsError)}{pageLink('member/pooled-trading','Back to pools')}</>:props.liveData&&props.poolsLoading?message('Loading pool details…'):missing('member/pooled-trading')
      if(sub==='invest'&&props.liveData)return <>{title('POOLED TRADING / ENROLLMENT','Enrollment unavailable','Online investment onboarding has not been enabled for this pool.')}{pageLink(`member/pooled-trading/details/${pool.id}`,'View pool details')}</>
      if(sub==='invest')return <Checkout ui={props} pool={pool} limit={poolLimit(pool)} blocked={!canInvest(pool)} back={()=>member(`pooled-trading/details/${pool.id}`)} finish={()=>member('my-investments')} record={(amount,asset,payment,ref)=>setInvestments(items=>[...items,{id:ref,pool,amount,asset,payment,date:Date.now(),status:'Pending allocation'}])}/>
      return <>{title('POOLED TRADING / POOL DETAILS',pool.name,pool.description)}<div className="grid gap-4 lg:grid-cols-[2fr_1fr]"><div className="grid gap-4"><div className={panel}><h2 className="text-xl mb-4">Strategy & investment terms</h2>{details([['Markets traded',pool.markets],['Pool manager',pool.manager],['Pool status',badge(pool.status)],['Sample pool capacity',money(pool.capacity)],['Minimum contribution',money(pool.minimum)],['Maximum contribution',money(pool.maximum)],['Applicable fees',pool.fees],['Lock-up',`${pool.lock} days`]])}</div><div className={panel}><h2 className="text-xl mb-3">Investment agreement & redemption</h2><p>{pool.terms}</p><p className="muted mt-3">{pool.redemption}</p></div></div><div className="grid content-start gap-4"><div className={panel}><h2 className="text-xl mb-3">Performance & risk</h2><p className="muted mb-3">No verified performance data or reporting period is available.</p><p>{risk}</p></div><div className={`${panel} ${buttons}`}>{poolCTA(pool)}{pageLink('member/pooled-trading','Back to pools')}</div></div></div></>
    }
    return <>{title('MANAGED INVESTMENT / PRODUCT PREVIEW','Pooled Trading','A pool combines contributions under a defined trading mandate. In a live offering, eligibility, permissions, investment terms and allocation review would apply before capital is invested.')}
      <div className={`${panel} mb-6 flex flex-wrap items-center justify-between gap-4 border-l-2 border-l-gold`}><div><Label>Contribution range</Label><p className="mono text-xl mt-1">$500–$100,000 USD</p><p className="muted mt-2">{sample}</p></div>{pageLink('member/my-investments','My Investments')}</div>
      <h2 className="display text-3xl mb-4">Available trading pools</h2>{props.poolsError&&<p role="alert" className="mb-4 text-loss">{props.poolsError}</p>}{props.poolsLoading?<p role="status" className="muted">Loading open pools…</p>:displayedPools.length?<div className="grid gap-4 xl:grid-cols-2">{displayedPools.map(p=><article className={panel} key={p.id}><div className="flex flex-wrap items-center justify-between gap-2"><Label>{p.markets}</Label>{badge(p.status)}</div><h3 className="display text-3xl my-3">{p.name}</h3><p className="muted mb-4">{p.description}</p>{details([['Pool manager',p.manager],['Lock-up',`${p.lock} days`],['Minimum contribution',money(p.minimum)],['Maximum contribution',money(p.maximum)],['Applicable fees',p.fees],['Verified history','Not available']])}{!props.liveData&&<label className="my-4 grid gap-1.5">Illustrative capacity reserved · {money(reserved(p))} / {money(p.capacity)}<progress className="h-2 w-full accent-gold" value={reserved(p)} max={p.capacity}/></label>}<div className={buttons}>{pageLink(`member/pooled-trading/details/${p.id}`,'View Details')}{poolCTA(p)}</div></article>)}</div>:!props.poolsError&&message(props.liveData?'No open pools are currently available.':'No pools are currently available.')}{props.liveData&&<p className="muted mt-5">Investment onboarding remains disabled until its approved eligibility, legal and payment workflows are connected.</p>}</>
  }

  if(section==='my-investments'){
    if(props.liveData)return <>{title('POOLED TRADING / MEMBER PORTFOLIO','My Investments','Live investor records are not yet connected to this preview.')}{message('Your investment history will appear here after the approved investor onboarding and records service is integrated.')}</>
    const allocated=investments.filter(i=>i.status==='Allocated'), pending=redemptions.filter(r=>r.status==='Pending review')
    if(sub){
      const investment=investments.find(i=>i.id===id)
      if(!investment)return missing('member/my-investments')
      const p=investment.pool
      return <>{title('MY INVESTMENTS / '+investment.id,p.name,'Demo contribution record. Contributed capital is not a valuation or a withdrawable balance.')}<div className={`${panel} mb-4`}>{details([['Original contribution',money(investment.amount)],['Allocation status',badge(investment.status)],['Allocation date',investment.allocated?date(investment.allocated):'Not allocated'],['Verified valuation','Not available'],['Realized / unrealized P&L','Not available'],['Applicable fees',p.fees],['Redemption eligibility','Not verifiable in preview'],['Withdrawal terms',p.redemption]])}<div className={`${buttons} mt-4`}>{pageLink(`member/my-investments/redemption/${investment.id}`,'Review redemption terms')}{pageLink('member/my-investments','Back to My Investments')}</div></div>
        {sub==='redemption'&&<div className={`${panel} mb-4`}><h2 className="text-xl mb-2">Redemption request preview</h2><p className="muted mb-4">A live request requires a verified valuation, completed lock-up and available liquidity. This form submits a sample request only; no withdrawal will be made.</p>{details([['Investment',p.name],['Verified valuation','Unavailable'],['Eligible redemption amount','Not verified'],['Sample request cap',money(investment.amount)],['Applicable fees',`${p.fees} Final redemption fees require the signed agreement.`],['Expected processing',p.redemption]])}
          {investment.status!=='Allocated'?<p className="muted mt-4">Allocate the demo investment in Admin before testing this form.</p>:pending.some(r=>r.investment===investment.id)?<p className="mt-4">Request status: {badge('Pending review')}</p>:<form className="mt-4 grid max-w-sm gap-3" onSubmit={e=>{e.preventDefault();const amount=Number(new FormData(e.currentTarget).get('Redemption amount (USD)'));confirm('Submit sample redemption request?',<p>Request {money(amount)} from {p.name} for administrator review. This does not authorize or initiate a withdrawal.</p>,()=>{setRedemptions(items=>[...items,{id:`RED-${uid()}`,investment:investment.id,amount,date:Date.now(),status:'Pending review'}]);log('Demo redemption request submitted')})}}>{input('Redemption amount (USD)','', 'number',{min:.01,max:investment.amount,step:.01})}<div><Button primary>Review request</Button></div></form>}</div>}
        <h2 className="text-xl mb-3">Investment history</h2>{table(['Event','Reference','Date','Status'],[['Crypto payment',investment.payment,date(investment.date),badge('Confirmed')],['Allocation',investment.id,investment.allocated?date(investment.allocated):'—',badge(investment.status)],...redemptions.filter(r=>r.investment===investment.id).map(r=>[`Redemption · ${money(r.amount)}`,r.id,date(r.date),badge(r.status)])])}</>
    }
    return <>{title('POOLED TRADING / MEMBER PORTFOLIO','My Investments','Demo records only. Allocated capital, valuation and withdrawable funds are different measures.')}{metrics([['Total contributed capital',money(sum(investments,i=>i.amount))],['Total allocated capital',money(sum(allocated,i=>i.amount))],['Verified portfolio valuation','Not available'],['Realized profit or loss','Not available'],['Unrealized profit or loss','Not available'],['Pending redemption requests',pending.length]])}<div className="mb-4">{pageLink('member/pooled-trading','Explore Trading Pools',!investments.length)}</div><h2 className="text-xl mb-3">Investment history</h2><Records table={table} headers={['Reference','Pool','Contribution','Allocation date','Valuation','Performance','Status','Actions']} statuses={['Pending allocation','Allocated']} rows={investments.map(i=>({key:`${i.id} ${i.pool.name}`,status:i.status,cells:[i.id,i.pool.name,money(i.amount),i.allocated?date(i.allocated):'—','Not verified','Unavailable',badge(i.status),pageLink(`member/my-investments/details/${i.id}`,'View Details')]}))}/></>
  }

  if(section==='bot-management'){
    const b=bots.find(bot=>bot.id===id)
    if(sub==='edit'&&!b)return missing('admin/bot-management')
    if(sub==='new'||sub==='edit')return <>{title('BOT MANAGEMENT / ADMIN PREVIEW',b?'Edit bot':'Upload trading bot','Files stay in this browser session. Upload only non-sensitive demo files.')}<form className={`${panel} grid gap-5`} onSubmit={e=>{
      e.preventDefault();const d=new FormData(e.currentTarget),platform=d.getAll('Platforms').map(String),market=d.getAll('Markets').map(String),price=Number(d.get('Price (USD)')),discount=Number(d.get('Discount price (USD)'))
      if(!platform.length||!market.length||!read(d,'Bot name')||discount>price){setError('Enter a bot name, select at least one platform and market, and keep the discount at or below the list price.');return}
      const next:Bot={id:b?.id||uid(),name:read(d,'Bot name'),summary:read(d,'Short description'),description:read(d,'Detailed description'),platforms:platform,markets:market,strategy:read(d,'Strategy'),instruments:read(d,'Instruments'),frames:read(d,'Timeframes'),minimum:Number(d.get('Recommended balance (USD)')),price,discount,version:read(d,'Version'),instructions:read(d,'Installation instructions'),status:read(d,'Status'),added:b?.added||Date.now(),file:fileFrom(d,'Bot package',b?.file),logo:fileFrom(d,'Logo image',b?.logo),screenshot:fileFrom(d,'Product screenshot',b?.screenshot),docs:fileFrom(d,'Documentation file',b?.docs)}
      setBots(items=>b?items.map(item=>item.id===b.id?next:item):[...items,next]);admin('bot-management');log(`${next.name} saved in demo`)
    }}>
      <div className="grid gap-4 sm:grid-cols-2">{input('Bot name',b?.name)}{input('Version',b?.version||'1.0.0')}{select('Strategy',strategies,b?.strategy)}{select('Status',['Draft','Published','Archived'],b?.status)}{checks('Platforms',platforms,b?.platforms||[])}{checks('Markets',markets,b?.markets||[])}{input('Instruments',b?.instruments)}{input('Timeframes',b?.frames)}{input('Recommended balance (USD)',b?.minimum??1000,'number',{min:0,step:.01})}{input('Price (USD)',b?.price,'number',{min:.01,step:.01})}{input('Discount price (USD)',b?.discount??0,'number',{min:0,step:.01})}</div>
      <div className="grid gap-4 sm:grid-cols-2">{text('Short description',b?.summary)}{text('Detailed description',b?.description)}{text('Installation instructions',b?.instructions)}</div><div className="grid gap-4 sm:grid-cols-2">{[['Bot package',b?.file],['Logo image',b?.logo],['Product screenshot',b?.screenshot],['Documentation file',b?.docs]].map(([label,file])=><div key={String(label)} className="min-w-0">{input(String(label),'','file')}{file instanceof File&&<p className="muted break-all mt-1">Current: {file.name}</p>}</div>)}</div>
      {error&&<p role="alert" className="text-loss">{error}</p>}<div className={buttons}>{pageLink('admin/bot-management','Cancel')}<Button primary>Save bot</Button></div>
    </form></>
    return <>{title('ADMIN CONSOLE / MARKETPLACE','Bot Management',sample)}<div className={`${buttons} mb-5`}>{pageLink('admin/bot-management/new','Upload Bot',true)}{pageLink('admin/bot-sales','Bot Sales')}</div><Records table={table} headers={['Bot','Platform','Price','Total sales','Status','Version','Date added','Actions']} statuses={['Draft','Published','Archived']} rows={bots.map(bot=>({key:bot.name,status:bot.status,cells:[bot.name,bot.platforms.join(', '),money(effectivePrice(bot)),purchases.filter(p=>p.bot.id===bot.id).length,badge(bot.status),bot.version,date(bot.added),<div className={`${buttons} min-w-44`}>{pageLink(`admin/bot-management/edit/${bot.id}`,'Edit')}<Button onClick={()=>{const next=bot.status==='Published'?'Draft':'Published';confirm(`${next==='Draft'?'Unpublish':'Publish'} ${bot.name}?`,<p>Changes apply to the demo marketplace. Existing confirmed purchases remain in My Bots.</p>,()=>{setBots(items=>items.map(b=>b.id===bot.id?{...b,status:next}:b));log(`${bot.name} ${next==='Draft'?'unpublished':'published'}`)})}}>{bot.status==='Published'?'Unpublish':'Publish'}</Button>{bot.status!=='Archived'&&<Button onClick={()=>confirm(`Archive ${bot.name}?`,<p>This hides the bot from the marketplace without removing existing purchase records.</p>,()=>{setBots(items=>items.map(b=>b.id===bot.id?{...b,status:'Archived'}:b));log('Bot archived')})}>Archive</Button>}</div>]}))}/></>
  }
  if(section==='bot-sales')return <>{title('ADMIN CONSOLE / MARKETPLACE','Bot Sales','Confirmed demo purchases only. No revenue has been collected.')}{metrics([['Products sold',new Set(purchases.map(p=>p.bot.id)).size],['Total demo revenue',money(sum(purchases,p=>p.amount))],['Number of purchases',purchases.length]])}<div className="mb-4">{pageLink('admin/bot-management','Bot Management')}</div><h2 className="text-xl mb-3">Individual product sales</h2>{table(['Bot','Purchases','Demo revenue'],bots.map(b=>{const list=purchases.filter(p=>p.bot.id===b.id);return [b.name,list.length,money(sum(list,p=>p.amount))]}))}<h2 className="text-xl my-4">Customer purchase records</h2><Records table={table} headers={['Purchase','Customer','Bot','Date','Amount','Payment','Status']} statuses={['Confirmed']} rows={[...purchases].reverse().map(p=>({key:`${p.id} ${p.bot.name} ${p.payment} demo member`,status:'Confirmed',cells:[p.id,'Demo member',p.bot.name,date(p.date),money(p.amount),p.payment,badge('Confirmed')]}))}/></>

  const poolNav=<nav aria-label="Pool administration" className={`${buttons} mb-5`}>{poolSections.map(([path,label])=><button className={`btn ${(sub||'')===path?'selected':''}`} aria-current={(sub||'')===path?'page':undefined} key={path} onClick={()=>admin(`pool-management${path?`/${path}`:''}`)}>{label}</button>)}</nav>
  if(sub==='new'||sub==='edit'){
    const p=pools.find(p=>p.id===id)
    if(sub==='edit'&&!p)return missing('admin/pool-management')
    return <>{title('POOL MANAGEMENT / ADMIN PREVIEW',p?'Edit investment pool':'Create investment pool',sample)}<form className={`${panel} grid gap-5`} onSubmit={e=>{
      e.preventDefault();const d=new FormData(e.currentTarget), minimum=Number(d.get('Minimum contribution')),maximum=Number(d.get('Maximum contribution')),capacity=Number(d.get('Pool capacity'))
      if(minimum>maximum||capacity<maximum||(p&&capacity<reserved(p))||!read(d,'Pool name')){setError('Enter a name. Capacity must cover the maximum contribution and existing reservations; minimum must not exceed maximum.');return}
      const next:Pool={id:p?.id||uid(),name:read(d,'Pool name'),description:read(d,'Strategy description'),markets:read(d,'Markets traded'),manager:read(d,'Pool manager'),minimum,maximum,capacity,fees:read(d,'Applicable fees'),lock:Number(d.get('Lock-up (days)')),terms:read(d,'Investment terms'),redemption:read(d,'Redemption terms'),status:read(d,'Pool status')}
      setPools(items=>p?items.map(item=>item.id===p.id?next:item):[...items,next]);admin('pool-management');log(`${next.name} saved in demo`)
    }}><div className="grid gap-4 sm:grid-cols-2">{input('Pool name',p?.name)}{input('Pool manager',p?.manager)}{input('Markets traded',p?.markets)}{select('Pool status',['Draft','Open','Paused','Closed'],p?.status)}{input('Minimum contribution',p?.minimum??500,'number',{min:500,max:100000,step:.01})}{input('Maximum contribution',p?.maximum??100000,'number',{min:500,max:100000,step:.01})}{input('Pool capacity',p?.capacity??250000,'number',{min:500,step:.01})}{input('Lock-up (days)',p?.lock??90,'number',{min:0,step:1})}</div><div className="grid gap-4 sm:grid-cols-2">{text('Strategy description',p?.description)}{text('Applicable fees',p?.fees)}{text('Investment terms',p?.terms)}{text('Redemption terms',p?.redemption)}</div>{error&&<p className="text-loss" role="alert">{error}</p>}<div className={buttons}>{pageLink('admin/pool-management','Cancel')}<Button primary>Save pool</Button></div></form></>
  }
  const pending = investments.filter(i=>i.status==='Pending allocation')
  const exportReport = () => {
    const quote=(v:string|number)=>`"${String(v).replace(/^[=+@-]/,"'$&").replace(/"/g,'""')}"`
    const lines=[['Reference','Pool','USD contribution','Payment reference','Status'],...investments.map(i=>[i.id,i.pool.name,i.amount,i.payment,i.status]),...redemptions.map(r=>[r.id,investments.find(i=>i.id===r.investment)?.pool.name||'',r.amount,'',r.status])]
    download(new Blob([lines.map(line=>line.map(quote).join(',')).join('\n')],{type:'text/csv'}),'pipnoble-demo-pool-report.csv')
  }
  const poolTitle=poolSections.find(([k])=>k===(sub||''))?.[1]||'Pool Overview'
  return <>{title('ADMIN CONSOLE / POOLED TRADING',sub?poolTitle:'Pool Management',sample)}{poolNav}
    {!sub&&<>{metrics([['Total allocated pool capital',money(sum(investments.filter(i=>i.status==='Allocated'),i=>i.amount))],['Total investors',investments.length?1:0],['Total contributions',money(sum(investments,i=>i.amount))],['Pending investment requests',pending.length],['Active pools',pools.filter(p=>p.status==='Open').length],['Pending redemptions',redemptions.filter(r=>r.status==='Pending review').length]])}<div className={`${buttons} mb-4`}>{pageLink('admin/pool-management/new','Create Pool',true)}<Button onClick={exportReport}>Export report</Button></div><h2 className="text-xl mb-3">Pool Overview</h2><Records table={table} headers={['Pool','Manager','Capacity','Reserved','Status','Actions']} statuses={['Draft','Open','Paused','Closed']} rows={pools.map(p=>({key:`${p.name} ${p.manager}`,status:p.status,cells:[p.name,p.manager,money(p.capacity),money(reserved(p)),badge(p.status),<div className={`${buttons} min-w-36`}>{pageLink(`admin/pool-management/edit/${p.id}`,'Edit')}<Button onClick={()=>confirm(`Change status: ${p.name}`,select('New status',['Draft','Open','Paused','Closed'],p.status),d=>{setPools(items=>items.map(item=>item.id===p.id?{...item,status:read(d,'New status')}:item));log('Demo pool status updated')})}>Status</Button></div>]}))}/></>}
    {sub==='requests'&&<Records table={table} headers={['Reference','Investor','Pool','Amount','Payment','Allocation','Actions']} statuses={['Pending allocation','Allocated']} rows={investments.map(i=>({key:`${i.id} ${i.pool.name} demo member`,status:i.status,cells:[i.id,'Demo member',i.pool.name,money(i.amount),badge('Confirmed'),badge(i.status),i.status==='Allocated'?date(i.allocated!):<Button onClick={()=>confirm(`Allocate ${i.id}?`,<p>Allocate {money(i.amount)} to {i.pool.name} in the demo ledger. No funds move.</p>,()=>{setInvestments(items=>items.map(item=>item.id===i.id?{...item,status:'Allocated',allocated:Date.now()}:item));log('Demo investment allocated')})}>Allocate</Button>]}))}/>}
    {sub==='investors'&&<Records table={table} headers={['Investor','Contributions','Total contributed','Allocated capital','Actions']} rows={investments.length?[{key:'demo member',status:'Demo',cells:['Demo member',investments.length,money(sum(investments,i=>i.amount)),money(sum(investments.filter(i=>i.allocated),i=>i.amount)),pageLink('admin/pool-management/requests','Review investments')]}]:[]}/>}
    {sub==='payments'&&<Records table={table} headers={['Payment reference','Investment','Asset','USD amount','Date','Status','Allocation']} statuses={['Confirmed']} rows={investments.map(i=>({key:`${i.payment} ${i.id} ${i.pool.name}`,status:'Confirmed',cells:[i.payment,i.id,i.asset,money(i.amount),date(i.date),badge('Confirmed'),badge(i.status)]}))}/>}
    {sub==='redemptions'&&<Records table={table} headers={['Request','Investment','Amount','Requested','Status','Actions']} statuses={['Pending review','Reviewed','Declined']} rows={redemptions.map(r=>({key:`${r.id} ${r.investment}`,status:r.status,cells:[r.id,r.investment,money(r.amount),date(r.date),badge(r.status),<Button onClick={()=>confirm(`Review redemption ${r.id}`,<div className="grid gap-3"><p>No verified valuation is available. A reviewed demo request is not a payout approval.</p>{select('Review outcome',['Reviewed','Declined','Pending review'],r.status==='Pending review'?'Reviewed':r.status)}</div>,d=>{setRedemptions(items=>items.map(item=>item.id===r.id?{...item,status:read(d,'Review outcome')}:item));log('Demo redemption status updated')})}>Review</Button>]}))}/>}
    {sub==='performance'&&<><p className="muted mb-4">No verified portfolio values, reporting periods or performance history have been supplied.</p><Records table={table} headers={['Pool','Allocated capital (demo)','Verified valuation','Reporting period','Performance']} rows={pools.map(p=>({key:p.name,status:p.status,cells:[p.name,money(sum(investments.filter(i=>i.pool.id===p.id&&i.allocated),i=>i.amount)),'Unavailable','—','Unavailable']}))}/></>}
    {sub==='history'&&<><div className="mb-4"><Button onClick={exportReport}>Export report</Button></div><Records table={table} headers={['Reference','Type','Pool / investment','Amount','Date','Status']} statuses={['Confirmed','Allocated','Pending review','Reviewed','Declined']} rows={[...investments.flatMap(i=>[{key:`${i.payment} ${i.pool.name}`,status:'Confirmed',cells:[i.payment,'Payment',i.pool.name,money(i.amount),date(i.date),badge('Confirmed')]},...(i.allocated?[{key:`${i.id} ${i.pool.name}`,status:'Allocated',cells:[i.id,'Allocation',i.pool.name,money(i.amount),date(i.allocated),badge('Allocated')]}]:[])]),...redemptions.map(r=>({key:`${r.id} ${r.investment}`,status:r.status,cells:[r.id,'Redemption request',r.investment,money(r.amount),date(r.date),badge(r.status)]}))]}/></>}
  </>
}
