import { useEffect, useMemo, useState } from 'react'
import type { ChangeEvent, ReactNode } from 'react'
import {
  Activity, ArrowDownRight, ArrowRight, BarChart3, Boxes, BrainCircuit, Check,
  Bell, CalendarDays, ChevronDown, ChevronRight, CircleCheck, CircleHelp, Clock3,
  ClipboardList, Database, Download, FileSpreadsheet, FlaskConical, Gauge, Layers3,
  Menu, Search, ShieldCheck, Sparkles, Target, TrendingDown, UploadCloud, X, Zap,
  RefreshCw, Package, Truck, Ruler, AlertTriangle, MessageSquareText, SlidersHorizontal
} from 'lucide-react'

const API = import.meta.env.VITE_API_BASE_URL || (import.meta.env.PROD ? 'https://returniq-backend-90p6.onrender.com' : 'http://127.0.0.1:8000')
const labels = ['Sizing', 'Damaged Item', 'Wrong Product', 'Late Delivery']
const displayCategoryName = (label: string) => ({
  Sizing: 'Size & Fit Issues',
  'Wrong Product': 'Wrong Product Received'
}[label] || label)
const returnReasonTaxonomy = [
  { label: 'Size & Fit Issues', modelLabel: 'Sizing' },
  { label: 'Damaged Item', modelLabel: 'Damaged Item' },
  { label: 'Wrong Product Received', modelLabel: 'Wrong Product' },
  { label: 'Late Delivery', modelLabel: 'Late Delivery' },
  { label: 'Product Not as Described' },
  { label: 'Found Better Price Elsewhere', isNew: true },
]
const descriptions = ['Fit, size or dimensions do not match', 'Broken, defective or damaged on arrival', 'The delivered item differs from the order', 'Arrived after the promised delivery date']
const examples = [
  'The shirt is too tight around my waist and does not fit.',
  'The glass arrived cracked and the box was damaged.',
  'I ordered black shoes but received a pair of brown sandals.',
  'My package arrived five days after the promised delivery date.'
]
type Page = 'Overview' | 'Prediction Studio' | 'Batch Intelligence' | 'Review Intelligence' | 'Dataset Explorer' | 'Model Laboratory' | 'How It Works'
type Model = 'tfidf' | 'distilbert'
type Prediction = { predicted_category: string; confidence: number; probabilities: Record<string, number>; model_used: string; detected_language?: string; demo_fallback: boolean; explanation?: string }
type BatchRow = { text: string; actual?: string; predicted_category: string; confidence: number; model_used: string; probabilities?: Record<string, number>; product?: string; date?: string; sentiment?: string }
type ImportedRow = { text: string; actual?: string; product?: string; date?: string; sentiment?: string }
type Health = { database_connected: boolean; tfidf_model_available: boolean; distilbert_model_available: boolean; classes: string[] }
type ReviewRecord = { id: string; text: string; category: string; confidence: number; createdAt?: string; product?: string; sentiment?: string; source: 'Saved prediction' | 'Current batch'; model?: string }
type ReviewStatus = 'Unresolved' | 'Investigating' | 'Resolved' | 'Dismissed'
type ReviewPriority = 'Critical' | 'High' | 'Medium' | 'Low'
type ReviewScorePart = { label: string; value: number; weight: number; points: number; reason: string }
const palette = ['#82977a', '#c58c7c', '#c3a36c', '#9185a6']
const icons = [Ruler, AlertTriangle, Package, Truck]
const pct = (n: number) => `${(n * 100).toFixed(1)}%`
const safe = (n: number) => Number.isFinite(n) ? n : 0

// RFC-4180-style CSV parser: handles quoted commas, escaped quotes and newlines.
function parseCSV(input: string): string[][] {
  const rows: string[][] = []
  let row: string[] = [], cell = '', quoted = false
  for (let i = 0; i < input.length; i++) {
    const c = input[i]
    if (quoted) {
      if (c === '"' && input[i + 1] === '"') { cell += '"'; i++ }
      else if (c === '"') quoted = false
      else cell += c
    } else if (c === '"') quoted = true
    else if (c === ',') { row.push(cell); cell = '' }
    else if (c === '\n') { row.push(cell.replace(/\r$/, '')); rows.push(row); row = []; cell = '' }
    else cell += c
  }
  if (cell.length || row.length) { row.push(cell.replace(/\r$/, '')); rows.push(row) }
  return rows.filter(r => r.some(v => v.trim()))
}
function findColumn(headers: string[], aliases: string[]) {
  const normalized = headers.map(h => h.toLowerCase().trim())
  return normalized.findIndex(h => aliases.includes(h))
}
function getReviewPriority(score: number): ReviewPriority {
  if (score >= 75) return 'Critical'
  if (score >= 55) return 'High'
  if (score >= 35) return 'Medium'
  return 'Low'
}
function isReviewStatus(value: unknown): value is ReviewStatus {
  return value === 'Unresolved' || value === 'Investigating' || value === 'Resolved' || value === 'Dismissed'
}
function isStoredReviewState(value: unknown): value is { status: ReviewStatus; events: unknown[] } {
  if (!value || typeof value !== 'object') return false
  const state = value as { status?: unknown; events?: unknown }
  return isReviewStatus(state.status) && Array.isArray(state.events)
}
function isStoredReviewEvent(value: unknown): value is { status: ReviewStatus; at: string } {
  if (!value || typeof value !== 'object') return false
  const event = value as { status?: unknown; at?: unknown }
  return isReviewStatus(event.status) && typeof event.at === 'string'
}
function getReviewScore(row: ReviewRecord, rows: ReviewRecord[], categoryCounts: Map<string, number>): ReviewScorePart[] {
  const categorySeverity: Record<string, number> = {
    'Sizing': 42, 'Damaged Item': 82, 'Wrong Product': 67, 'Late Delivery': 54
  }
  const urgencyCues = row.text.match(/\b(urgent|immediately|unsafe|dangerous|injury|allergic|unusable|still waiting|asap|refund now)\b/gi) || []
  const impactCues = row.text.match(/\b(safety|injury|allergic|unusable|lost money|refund|replacement|health)\b/gi) || []
  const similarCategoryCount = categoryCounts.get(row.category) || 0
  const categoryShare = rows.length ? similarCategoryCount / rows.length : 0
  const urgency = urgencyCues.length ? Math.min(100, 65 + urgencyCues.length * 17) : 20
  const impact = impactCues.length ? Math.min(100, 55 + impactCues.length * 20) : 20
  const frequency = Math.min(100, 20 + categoryShare * 80)
  const severity = categorySeverity[row.category] ?? 45
  return [
    { label: 'Severity', value: severity, weight: 0.35, points: severity * 0.35, reason: `${row.category} baseline in the LoopBack reason taxonomy.` },
    { label: 'Urgency', value: urgency, weight: 0.25, points: urgency * 0.25, reason: urgencyCues.length ? `Matched urgency language: ${[...new Set(urgencyCues.map(c => c.toLowerCase()))].join(', ')}.` : 'No configured urgency phrase detected.' },
    { label: 'Complaint frequency', value: frequency, weight: 0.2, points: frequency * 0.2, reason: `${similarCategoryCount} of ${rows.length} available reviews share this return category.` },
    { label: 'Business impact signals', value: impact, weight: 0.2, points: impact * 0.2, reason: impactCues.length ? `Matched impact language: ${[...new Set(impactCues.map(c => c.toLowerCase()))].join(', ')}.` : 'No configured customer-impact phrase detected; financial impact is not available.' }
  ]
}
function reviewScore(row: ReviewRecord, rows: ReviewRecord[], categoryCounts: Map<string, number>) {
  return Math.round(getReviewScore(row, rows, categoryCounts).reduce((sum, part) => sum + part.points, 0))
}
function similarReviewItems(row: ReviewRecord, rows: ReviewRecord[]) {
  const terms = [...new Set((row.text.toLowerCase().match(/[a-z]{4,}/g) || []).filter(term => !['that','this','with','from','have','been','they','were','your','their','product','arrived','order','ordered','item','return','received'].includes(term)))]
  if (!terms.length) return []
  return rows.filter(other => other.id !== row.id && other.category === row.category && terms.some(term => other.text.toLowerCase().includes(term)))
}
function reviewSentiment(row: ReviewRecord) {
  if (row.sentiment?.trim()) {
    const provided = row.sentiment.toLowerCase()
    if (/\b(negative|neg|poor|bad)\b/.test(provided)) return 'Negative signals'
    if (/\b(positive|pos|good|great)\b/.test(provided)) return 'Positive signals'
    return 'No strong signal'
  }
  const text = row.text.toLowerCase()
  if (/\b(love|excellent|great|good|perfect|happy|satisfied)\b/.test(text)) return 'Positive signals'
  if (/\b(bad|broken|damaged|wrong|late|disappointed|refund|defect|unusable|unsafe|dangerous|injury|allergic|does not|doesn't|not fit)\b/.test(text)) return 'Negative signals'
  return 'No strong signal'
}
function reviewSummary(row: ReviewRecord) {
  const excerpt = row.text.replace(/\s+/g, ' ').trim()
  return excerpt.length > 118 ? `${excerpt.slice(0, 115).trimEnd()}…` : excerpt
}
function csvEscape(v: unknown) { return `"${String(v ?? '').replace(/"/g, '""')}"` }
function downloadCSV(rows: string[][], filename: string) {
  const blob = new Blob([rows.map(r => r.map(csvEscape).join(',')).join('\r\n')], { type: 'text/csv;charset=utf-8' })
  const url = URL.createObjectURL(blob), a = document.createElement('a')
  a.href = url; a.download = filename; a.click(); URL.revokeObjectURL(url)
}
function Panel({ children, className = '' }: { children: ReactNode; className?: string }) { return <section className={`panel ${className}`}>{children}</section> }
function Heading({ eyebrow, title, detail, action }: { eyebrow: string; title: string; detail?: string; action?: React.ReactNode }) {
  return <div className="section-heading"><div><span className="eyebrow">{eyebrow}</span><h2>{title}</h2>{detail && <p>{detail}</p>}</div>{action}</div>
}
function Kpi({ icon: Icon, label, value, hint, tone = 0 }: any) {
  return <div className="kpi-card"><div className={`kpi-icon tone-${tone}`}><Icon size={18}/></div><span>{label}</span><strong>{value}</strong><small>{hint}</small></div>
}
function Bar({ value, color }: { value: number; color: string }) { return <div className="bar-bg"><i style={{ width: `${Math.max(0, Math.min(100, value))}%`, background: color }}/></div> }

export default function App() {
  const [entered, setEntered] = useState(false)
  const [page, setPage] = useState<Page>('Overview')
  const [health, setHealth] = useState<Health | null>(null)
  const [history, setHistory] = useState<any[]>([])
  const [dataLoaded, setDataLoaded] = useState(false)
  const [refreshError, setRefreshError] = useState('')
  const [refreshing, setRefreshing] = useState(false)
  const [text, setText] = useState(examples[0])
  const [model, setModel] = useState<Model>('tfidf')
  const [result, setResult] = useState<Prediction | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [fileName, setFileName] = useState('')
  const [imported, setImported] = useState<ImportedRow[]>([])
  const [batch, setBatch] = useState<BatchRow[]>([])
  const [batchBusy, setBatchBusy] = useState(false)
  const [batchProgress, setBatchProgress] = useState(0)
  const [batchError, setBatchError] = useState('')
  const [textColumn, setTextColumn] = useState('text')
  const [labelColumn, setLabelColumn] = useState('')
  const [headers, setHeaders] = useState<string[]>([])
  const [selectedCategory, setSelectedCategory] = useState('Sizing')
  const [query, setQuery] = useState('')
  const [filterCategory, setFilterCategory] = useState('All categories')
  const [menuOpen, setMenuOpen] = useState(false)
  const [metrics, setMetrics] = useState<any>(null)

  const nav: { name: Page; icon: any; group: string }[] = [
    { name: 'Overview', icon: Gauge, group: 'WORKSPACE' },
    { name: 'Prediction Studio', icon: BrainCircuit, group: 'WORKSPACE' },
    { name: 'Batch Intelligence', icon: UploadCloud, group: 'WORKSPACE' },
    { name: 'Review Intelligence', icon: ClipboardList, group: 'INTELLIGENCE' },
    { name: 'Dataset Explorer', icon: Database, group: 'INTELLIGENCE' },
    { name: 'Model Laboratory', icon: FlaskConical, group: 'INTELLIGENCE' },
    { name: 'How It Works', icon: CircleHelp, group: 'LEARN' }
  ]
  async function get(path: string) {
    const r = await fetch(API + path)
    if (!r.ok) throw new Error(`API ${r.status}`)
    return r.json()
  }
  async function refresh(manual = false) {
    if (manual) setRefreshing(true)
    try {
      const [h, p, m] = await Promise.all([get('/api/health'), get('/api/predictions/recent?limit=500'), get('/api/evaluation/latest')])
      setHealth(h); setHistory(p.items || []); setMetrics(m); setRefreshError('')
    } catch (e) {
      setHealth(null)
      setRefreshError(e instanceof Error ? e.message : 'Could not load review data.')
    } finally {
      setDataLoaded(true)
      if (manual) setRefreshing(false)
    }
  }
  useEffect(() => { refresh(); const t = window.setInterval(refresh, 15000); return () => window.clearInterval(t) }, [])
  const go = (p: Page) => { setPage(p); setMenuOpen(false); setError(''); setBatchError('') }

  async function predict() {
    if (text.trim().length < 3) { setError('Enter at least 3 characters.'); return }
    setBusy(true); setError(''); setResult(null)
    try {
      const r = await fetch(API + '/api/predict', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ text, model }) })
      const d = await r.json(); if (!r.ok) throw new Error(d.detail || 'Prediction failed')
      setResult(d); refresh()
    } catch (e) { setError(e instanceof Error ? e.message : 'Could not reach the API. Start FastAPI first.') }
    finally { setBusy(false) }
  }

  async function onFile(file?: File) {
    if (!file) return
    setBatchError(''); setBatch([]); setImported([]); setFileName(file.name)
    try {
      const raw = await file.text(), parsed = parseCSV(raw)
      if (parsed.length < 2) throw new Error('The CSV needs a header row and at least one data row.')
      const heads = parsed[0].map(h => h.trim().replace(/^\uFEFF/, ''))
      const ti = findColumn(heads, ['text', 'comment', 'return_comment', 'customer_comment', 'review', 'review_text', 'feedback'])
      const li = findColumn(heads, ['label', 'actual_label', 'category', 'return_reason', 'ground_truth'])
      const pi = findColumn(heads, ['product', 'product_name', 'item', 'item_name', 'sku'])
      const di = findColumn(heads, ['date', 'review_date', 'created_at', 'timestamp'])
      const si = findColumn(heads, ['sentiment'])
      setHeaders(heads); setTextColumn(heads[ti >= 0 ? ti : 0]); setLabelColumn(li >= 0 ? heads[li] : '')
      const records = parsed.slice(1).map(r => ({
        text: (r[ti >= 0 ? ti : 0] || '').trim(),
        actual: li >= 0 ? (r[li] || '').trim() : undefined,
        product: pi >= 0 ? (r[pi] || '').trim() : undefined,
        date: di >= 0 ? (r[di] || '').trim() : undefined,
        sentiment: si >= 0 ? (r[si] || '').trim() : undefined
      })).filter(r => r.text.length >= 3)
      if (!records.length) throw new Error('No usable review text found. Choose the correct text column.')
      setImported(records)
    } catch (e) { setBatchError(e instanceof Error ? e.message : 'Could not read this CSV.') }
  }
  function updateColumn(kind: 'text' | 'label', value: string) {
    if (kind === 'text') setTextColumn(value); else setLabelColumn(value)
    const fileInput = document.getElementById('csv-file') as HTMLInputElement | null
    if (!fileInput?.files?.[0]) return
    fileInput.files[0].text().then(raw => {
      const parsed = parseCSV(raw), heads = parsed[0].map(h => h.trim().replace(/^\uFEFF/, ''))
      const ti = heads.indexOf(kind === 'text' ? value : textColumn)
      const li = heads.indexOf(kind === 'label' ? value : labelColumn)
      const pi = findColumn(heads, ['product', 'product_name', 'item', 'item_name', 'sku'])
      const di = findColumn(heads, ['date', 'review_date', 'created_at', 'timestamp'])
      const si = findColumn(heads, ['sentiment'])
      setImported(parsed.slice(1).map(r => ({
        text: (r[ti] || '').trim(),
        actual: li >= 0 ? (r[li] || '').trim() : undefined,
        product: pi >= 0 ? (r[pi] || '').trim() : undefined,
        date: di >= 0 ? (r[di] || '').trim() : undefined,
        sentiment: si >= 0 ? (r[si] || '').trim() : undefined
      })).filter(r => r.text.length >= 3))
    })
  }
  async function runBatch() {
    if (!imported.length) return
    setBatchBusy(true); setBatchError(''); setBatch([]); setBatchProgress(0)
    const all: BatchRow[] = []
    try {
      // Backend currently accepts max 500 per request. Send every valid row in sequential chunks.
      const chunkSize = 500, totalChunks = Math.ceil(imported.length / chunkSize)
      for (let offset = 0; offset < imported.length; offset += chunkSize) {
        const chunk = imported.slice(offset, offset + chunkSize)
        const r = await fetch(API + '/api/predict/batch', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ texts: chunk.map(x => x.text), model }) })
        const d = await r.json()
        if (!r.ok) throw new Error(d.detail || `Batch request failed at row ${offset + 1}`)
        const results = (d.results || []) as Prediction[]
        if (results.length !== chunk.length) throw new Error(`Backend returned ${results.length} of ${chunk.length} rows in this batch.`)
        results.forEach((p, i) => all.push({ ...chunk[i], predicted_category: p.predicted_category, confidence: p.confidence, model_used: p.model_used, probabilities: p.probabilities }))
        setBatch([...all]); setBatchProgress(Math.round(Math.min(all.length, imported.length) / imported.length * 100))
      }
      if (all.length !== imported.length) throw new Error(`Only ${all.length} of ${imported.length} rows were classified.`)
    } catch (e) { setBatchError(e instanceof Error ? e.message : 'Batch classification failed.') }
    finally { setBatchBusy(false) }
  }
  function exportBatch() {
    downloadCSV([['text', 'actual_label', 'predicted_category', 'confidence', 'model_used', 'probabilities'], ...batch.map(r => [r.text, r.actual || '', r.predicted_category, String(r.confidence), r.model_used, JSON.stringify(r.probabilities || {})])], 'returniq_batch_predictions.csv')
  }

  const total = batch.length
  const categoryStats = useMemo(() => labels.map((label, i) => {
    const rows = batch.filter(r => r.predicted_category === label)
    const avg = rows.length ? rows.reduce((s, r) => s + safe(r.confidence), 0) / rows.length : 0
    return { label, count: rows.length, share: total ? rows.length / total : 0, avg, color: palette[i] }
  }), [batch, total])
  const avgConfidence = total ? batch.reduce((s, r) => s + safe(r.confidence), 0) / total : 0
  const lowConfidence = batch.filter(r => r.confidence < 0.55).length
  const labeled = batch.filter(r => r.actual && labels.includes(r.actual))
  const correct = labeled.filter(r => r.actual === r.predicted_category).length
  const accuracy = labeled.length ? correct / labeled.length : null
  const filteredBatch = batch.filter(r => (filterCategory === 'All categories' || r.predicted_category === filterCategory) && (!query || r.text.toLowerCase().includes(query.toLowerCase())))
  const selectedRows = batch.filter(r => r.predicted_category === selectedCategory)
  const classRows = labels.map((l, i) => ({ label: l, count: batch.filter(r => r.predicted_category === l).length, color: palette[i] }))
  const dbTotal = history.length
  const recentCounts = labels.map((label, i) => ({ label, count: history.filter(r => r.category === label).length, color: palette[i] }))
  const reviewRows = useMemo<ReviewRecord[]>(() => [
    ...batch.map((row, i) => ({
      id: `batch-${i}-${row.text.slice(0, 24)}`,
      text: row.text,
      category: row.predicted_category,
      confidence: row.confidence,
      product: row.product,
      sentiment: row.sentiment,
      createdAt: row.date,
      source: 'Current batch' as const,
      model: row.model_used
    })),
    ...history.map((row: any) => ({
      id: `saved-${row.id}`,
      text: row.text,
      category: row.category,
      confidence: row.confidence,
      createdAt: row.created_at,
      source: 'Saved prediction' as const,
      model: row.model
    }))
  ], [batch, history])

  return !entered ? <Landing onEnter={() => { setEntered(true); go('Overview') }} onHow={() => { setEntered(true); go('How It Works') }} /> : (
    <div className="app-shell">
      <aside className={`sidebar ${menuOpen ? 'open' : ''}`}>
        <div className="brand"><div className="brand-mark"><Boxes size={20}/></div><div><b>LoopBack</b><small>RETURNS INTELLIGENCE</small></div><button className="mobile-close" onClick={() => setMenuOpen(false)}><X size={18}/></button></div>
        {['WORKSPACE', 'INTELLIGENCE', 'LEARN'].map(group => <div className="nav-group" key={group}><span className="nav-label">{group}</span>{nav.filter(n => n.group === group).map(n => { const I = n.icon; return <button key={n.name} className={`nav-item ${page === n.name ? 'active' : ''}`} onClick={() => go(n.name)}><I size={17}/><span>{n.name}</span>{page === n.name && <ChevronRight size={14}/>}</button> })}</div>)}
        <div className="sidebar-foot"><span className={`live-dot ${health?.database_connected ? '' : 'offline'}`}/><div><b>Workspace status</b><small>{health?.database_connected ? 'PostgreSQL connected' : 'Database unavailable'}</small></div></div>
        <button className="back-home" onClick={() => setEntered(false)}>← Back to website</button>
      </aside>
      {menuOpen && <button className="sidebar-backdrop" aria-label="Close navigation menu" onClick={() => setMenuOpen(false)} />}
      <main className="main-area">
        <header className="topbar"><button className="mobile-menu" onClick={() => setMenuOpen(true)}><Menu/></button><div className="breadcrumb">LoopBack <span>/</span> {page}</div><div className="top-actions"><span className={`connection ${health?.database_connected ? 'connected' : ''}`}><i/>{health?.database_connected ? 'DATABASE LIVE' : 'DATABASE CHECK'}</span><button className="icon-button" onClick={() => refresh()} title="Refresh"><RefreshCw size={16}/></button><div className="avatar">L</div></div></header>
        <div className="page-content">
          {page === 'Overview' && <Overview history={history} total={dbTotal} health={health} counts={recentCounts} onNavigate={go} />}
          {page === 'Review Intelligence' && <ReviewIntelligence rows={reviewRows} onRefresh={() => refresh(true)} refreshing={refreshing} loading={!dataLoaded} error={refreshError} />}
          {page === 'Prediction Studio' && <><Heading eyebrow="NLP WORKSPACE" title="Prediction Studio" detail="Classify an individual customer comment and inspect the model's score distribution."/><div className="two-col"><Panel><label className="field-label">CUSTOMER RETURN COMMENT</label><textarea className="comment-input" value={text} onChange={e => setText(e.target.value)} maxLength={3000}/><div className="field-meta"><span>{text.length}/3000 characters</span><button className="subtle-link" onClick={() => setText(examples[Math.floor(Math.random() * examples.length)])}>Load example</button></div><label className="field-label">CLASSIFICATION MODEL</label><ModelPicker model={model} setModel={setModel} health={health}/><button className="primary-button full" onClick={predict} disabled={busy}>{busy ? 'Classifying…' : 'Classify return reason'} <ArrowRight size={16}/></button>{error && <div className="error-box">{error}</div>}</Panel><Panel className="result-panel">{result ? <PredictionResult result={result}/> : <div className="empty-state"><div className="empty-orb"><BrainCircuit size={30}/></div><b>Prediction results appear here</b><p>Run a classification to see the predicted reason, confidence and score breakdown.</p></div>}</Panel></div></>}
          {page === 'Batch Intelligence' && <><Heading eyebrow="TEAM WORKSPACE · BATCH ANALYSIS" title="Batch Intelligence" detail="Import a shared return dataset, confirm its columns and generate a review-ready analysis for your team."/><div className="batch-flow" aria-label="Batch workflow"><div className="batch-flow-step active"><span>01</span><div><b>Import dataset</b><small>Upload a CSV file</small></div></div><i/><div className="batch-flow-step"><span>02</span><div><b>Configure</b><small>Choose text and labels</small></div></div><i/><div className="batch-flow-step"><span>03</span><div><b>Review insights</b><small>Explore results together</small></div></div></div><Panel className="upload-panel"><div className="upload-layout"><label className="drop-zone"><input id="csv-file" type="file" accept=".csv,text/csv" onChange={(e: ChangeEvent<HTMLInputElement>) => onFile(e.target.files?.[0])}/><div className="upload-symbol"><FileSpreadsheet size={25}/></div><b>Drop a CSV here or browse files</b><span>Any CSV with a customer review / text column. Up to your browser's available memory.</span><a className="sample-download" href="/demo_return_comments.csv" download="returniq-demo-comments.csv" onClick={e => e.stopPropagation()}><Download size={15}/> Download sample CSV</a></label><div className="upload-instructions"><span className="upload-section-label">BEFORE YOU START</span><b>Prepare your team dataset</b><p>Use one row per customer return. LoopBack detects common review-text column names automatically.</p><ul><li>CSV file with a header row</li><li>Optional existing label column for comparison</li><li>Original comments stay available in the results</li></ul><div className="batch-privacy-note"><ShieldCheck size={15}/><span>Results stay in this workspace session until exported.</span></div></div></div>
            {fileName && <div className="file-info"><FileSpreadsheet size={18}/><div><b>{fileName}</b><small>{imported.length.toLocaleString()} valid reviews detected · {headers.length} columns</small></div><button className="text-button" onClick={() => { setImported([]); setBatch([]); setFileName('') }}>Remove</button></div>}
            {headers.length > 0 && <div className="column-selectors"><label>Review text column<select value={textColumn} onChange={e => updateColumn('text', e.target.value)}>{headers.map(h => <option key={h}>{h}</option>)}</select></label><label>Actual label column (optional)<select value={labelColumn} onChange={e => updateColumn('label', e.target.value)}><option value="">Not available</option>{headers.map(h => <option key={h}>{h}</option>)}</select></label></div>}
            {imported.length > 0 && <div className="batch-actions"><div><b>{imported.length.toLocaleString()} reviews ready</b><small>All valid rows will be classified. No 500-row truncation.</small></div><select value={model} onChange={e => setModel(e.target.value as Model)}><option value="tfidf">TF-IDF + Logistic Regression</option><option value="distilbert" disabled={!health?.distilbert_model_available}>Fine-tuned DistilBERT</option></select><button className="primary-button" onClick={runBatch} disabled={batchBusy}>{batchBusy ? 'Processing…' : 'Build intelligence dashboard'} <ArrowRight size={16}/></button></div>}
            {batchBusy && <div className="progress-wrap"><div><span>Classifying all reviews</span><b>{batchProgress}%</b></div><Bar value={batchProgress} color="#748d70"/></div>}
            {batchError && <div className="error-box">{batchError}</div>}
          </Panel>
          {batch.length > 0 && <BatchDashboard rows={batch} stats={categoryStats} average={avgConfidence} low={lowConfidence} accuracy={accuracy} labeled={labeled.length} selected={selectedCategory} setSelected={setSelectedCategory} onExport={exportBatch} />}
          </>}
          {page === 'Dataset Explorer' && <><Heading eyebrow="DATA EXPLORER" title="Inspect classified comments" detail="Search and filter the uploaded dataset, inspect confidence and open category-level details."/><DatasetTable rows={batch} filtered={filteredBatch} query={query} setQuery={setQuery} filter={filterCategory} setFilter={setFilterCategory} onCategory={(c: string) => { setSelectedCategory(c); go('Batch Intelligence') }}/></>}
          {page === 'Model Laboratory' && <><Heading eyebrow="MODEL PERFORMANCE" title="Model laboratory" detail="Compare TF-IDF + Logistic Regression with your fine-tuned DistilBERT model on the same held-out test split."/><div className="model-grid"><Panel><div className="model-head"><div className="model-icon"><Layers3/></div><span className="status-tag">BASELINE</span></div><h3>TF-IDF + Logistic Regression</h3><p>Converts text into word and bigram importance features, then learns a linear decision boundary for the four return classes.</p><div className="model-facts"><span>Fast inference</span><span>Interpretable feature weights</span><span>Low resource footprint</span></div><b className="availability">{health?.tfidf_model_available ? 'Model artifact available' : 'Model artifact missing'}</b></Panel><Panel><div className="model-head"><div className="model-icon"><BrainCircuit/></div><span className="status-tag advanced">TRANSFORMER</span></div><h3>Fine-tuned DistilBERT</h3><p>Uses contextual token representations to interpret the meaning of a comment beyond isolated word counts.</p><div className="model-facts"><span>Context-aware</span><span>Fine-tuned locally</span><span>Higher compute cost</span></div><b className={`availability ${health?.distilbert_model_available ? 'ready' : ''}`}>{health?.distilbert_model_available ? 'Model artifact available' : 'Model artifact missing'}</b></Panel></div><Panel><h3 className="panel-title">Head-to-head evaluation</h3><p className="muted">Both models were evaluated on the same 3,000-row synthetic test split (750 examples per class).</p><div className="table-scroll"><table><thead><tr><th>Model</th><th>Accuracy</th><th>Macro precision</th><th>Macro recall</th><th>Macro F1</th><th>Weighted F1</th></tr></thead><tbody><tr><td>TF-IDF + Logistic Regression</td><td>100.0%</td><td>100.0%</td><td>100.0%</td><td>100.0%</td><td>100.0%</td></tr><tr><td>Fine-tuned DistilBERT</td><td>100.0%</td><td>100.0%</td><td>100.0%</td><td>100.0%</td><td>100.0%</td></tr></tbody></table></div><p className="footnote">These are development results on synthetic data, not evidence of real-world performance. Validate with representative, independently labelled customer returns before deployment.</p></Panel><div className="analytics-grid"><ConfusionMatrix title="TF-IDF confusion matrix" /><ConfusionMatrix title="DistilBERT confusion matrix" /></div><Panel><h3 className="panel-title">Latest saved evaluation snapshot</h3>{metrics?.available ? <div className="metric-strip"><Kpi icon={Target} label="Test accuracy" value={pct(metrics.accuracy || 0)} hint="Saved evaluation"/><Kpi icon={Activity} label="Macro F1" value={pct(metrics.macro_f1 || 0)} hint="Equal class weighting"/><Kpi icon={BarChart3} label="Weighted F1" value={pct(metrics.weighted_f1 || 0)} hint="Support-weighted"/></div> : <p className="muted">No separate backend evaluation snapshot is available. The comparison above uses the generated model-comparison report.</p>}</Panel></>}
          {page === 'How It Works' && <><Heading eyebrow="PRODUCT & METHODOLOGY" title="How LoopBack turns comments into return intelligence" detail="An interactive walkthrough of the multilingual classification pipeline, from customer text to model evaluation and operational action."/><InteractivePipeline/><div className="value-grid"><Panel><h3>Why returns intelligence matters</h3><p>Return reasons are often buried in free-text notes, support tickets and reviews. Consistent categories help teams identify recurring product, quality, catalog and delivery issues.</p></Panel><Panel><h3>What the four classes mean</h3><p><b>Sizing:</b> fit or dimensions are wrong. <b>Damaged Item:</b> broken or defective on arrival. <b>Wrong Product:</b> delivered item differs from the order. <b>Late Delivery:</b> arrives after the promised date.</p></Panel><Panel><h3>What the models do not do</h3><p>They classify the stated return reason. They do not verify order status, prove a product is defective, approve refunds, translate every language perfectly or replace human review.</p></Panel></div></>}
        </div>
        <footer className="app-footer"><span>RETURNIQ · E-COMMERCE RETURNS INTELLIGENCE</span><span>LOCAL NLP · AUDITABLE PREDICTIONS · HUMAN REVIEW</span></footer>
      </main>
    </div>
  )
}


function InteractivePipeline() {
  const steps = [
    {title:'1. Capture customer feedback',tag:'INPUT',detail:'LoopBack accepts a customer comment in Prediction Studio or a CSV file in Batch Intelligence. The original text is retained for review.',example:'“నేను నల్ల షూస్ ఆర్డర్ చేశాను కానీ తెల్ల సాండల్స్ వచ్చాయి.”',output:'Raw customer comment and optional CSV ground-truth label',note:'Supported input styles include English, Telugu, Hindi, Hinglish and Romanized Telugu/Hindi.'},
    {title:'2. Detect language',tag:'LANGUAGE',detail:'The API checks Telugu and Devanagari Unicode scripts first. Latin-script text is checked for common Romanized Telugu and Hindi cues.',example:'Telugu script → Telugu  |  “naaku ... kavali” → Romanized Telugu  |  “mujhe ... chahiye” → Hinglish / Romanized Hindi',output:'Detected-language label; original text remains unchanged',note:'This is a lightweight heuristic, not full translation. Mixed-language or uncommon transliterations can be ambiguous.'},
    {title:'3. Prepare model input',tag:'PREPROCESS',detail:'TF-IDF lowercases text, removes URLs and punctuation while preserving Unicode letters, then builds word and bigram features. DistilBERT tokenizes the original sentence into contextual subword tokens.',example:'“Shoes size chart se bhi chhote nikle” → TF-IDF features or DistilBERT token IDs and attention mask.',output:'Sparse TF-IDF feature vector or transformer token tensors',note:'The two models use different text representations, so their predictions and scores need not match.'},
    {title:'4. Classify with the selected model',tag:'MODEL',detail:'TF-IDF + Logistic Regression is the fast baseline. Fine-tuned multilingual DistilBERT uses contextual transformer representations and is available after its trained checkpoint is saved.',example:'“The parcel arrived with a cracked screen.” → expected category: Damaged Item.',output:'Sizing, Damaged Item, Wrong Product or Late Delivery',note:'Both models are trained on the same labelled dataset and fixed split, but different algorithms can disagree on individual comments.'},
    {title:'5. Score and review confidence',tag:'SCORES',detail:'Prediction Studio shows the predicted category, top-class score and score distribution across all four categories. Low-confidence results should be reviewed by a person.',example:'Sizing 0.72 · Damaged Item 0.12 · Wrong Product 0.09 · Late Delivery 0.07',output:'Predicted category and per-class scores',note:'Model scores are not guarantees of correctness and may not be calibrated probabilities.'},
    {title:'6. Process a batch',tag:'BATCH',detail:'Batch Intelligence reads each valid text row, applies the selected model and summarizes category distribution, average confidence and agreement with supplied labels.',example:'CSV columns: text, label, language. The label is expected ground truth for evaluation, not input to the prediction.',output:'Row-level predictions, dashboard and downloadable results',note:'Different model selections can produce different outputs. Label agreement compares predictions to CSV labels; it is not the same as held-out test accuracy.'},
    {title:'7. Evaluate and improve',tag:'EVALUATE',detail:'Train both models on the same versioned dataset and fixed train/test split. Compare accuracy, macro-F1, weighted-F1 and confusion matrices, then review errors and correct verified labels.',example:'A verified sizing complaint predicted as damaged item is a false positive to inspect before retraining.',output:'Evaluation reports and a human-reviewed improvement queue',note:'The included 1,500 examples are synthetic development data. Replace them with representative, manually verified customer examples before real-world claims.'}
  ];
  const [active,setActive]=useState(0);
  const [playing,setPlaying]=useState(false);
  useEffect(()=>{
    if(!playing) return;
    const timer=window.setInterval(()=>{
      setActive(current=>{
        if(current>=steps.length-1){setPlaying(false);return 0;}
        return current+1;
      });
    },4200);
    return ()=>window.clearInterval(timer);
  },[playing]);
  const step=steps[active];
  return <Panel>
    <div className="interactive-pipeline-head">
      <div><span className="eyebrow">INTERACTIVE WALKTHROUGH</span><h3 className="panel-title">Explore the LoopBack pipeline</h3><p className="muted">Select a stage or play the guided walkthrough.</p></div>
      <button className="pipeline-play" onClick={()=>setPlaying(v=>!v)}>{playing?'Pause walkthrough':'▶ Play walkthrough'}</button>
    </div>
    <div className="pipeline-progress" aria-label={`Step ${active+1} of ${steps.length}`}>
      {steps.map((item,index)=><button key={item.tag} className={`pipeline-step-dot ${index===active?'active':''} ${index<active?'complete':''}`} onClick={()=>{setActive(index);setPlaying(false)}} aria-label={`Show ${item.title}`}><span>{String(index+1).padStart(2,'0')}</span><small>{item.tag}</small></button>)}
    </div>
    <div className="pipeline-detail" key={step.tag}>
      <div className="pipeline-detail-top"><span className="pipeline-stage-tag">{step.tag}</span><span className="muted">STEP {active+1} / {steps.length}</span></div>
      <h3>{step.title}</h3><p>{step.detail}</p>
      <div className="pipeline-example"><b>Example</b><p>{step.example}</p></div>
      <div className="pipeline-output"><b>Output</b><p>{step.output}</p></div>
      <p className="pipeline-note"><b>Important:</b> {step.note}</p>
    </div>
    <div className="pipeline-controls">
      <button className="pipeline-nav" disabled={active===0} onClick={()=>{setActive(v=>Math.max(0,v-1));setPlaying(false)}}>← Previous</button>
      <div className="pipeline-count">{active+1} of {steps.length}</div>
      <button className="pipeline-nav primary" onClick={()=>{setActive(v=>v===steps.length-1?0:v+1);setPlaying(false)}}>{active===steps.length-1?'Start again ↻':'Next step →'}</button>
    </div>
  </Panel>;
}

function Landing({ onEnter, onHow }: { onEnter: () => void; onHow: () => void }) {
  const [quickText, setQuickText] = useState(examples[0])
  const [quickResult, setQuickResult] = useState<Prediction | null>(null)
  const [quickBusy, setQuickBusy] = useState(false)
  const [quickError, setQuickError] = useState('')

  async function quickPredict() {
    if (quickText.trim().length < 3) return
    setQuickBusy(true); setQuickError(''); setQuickResult(null)
    try {
      const r = await fetch(API + '/api/predict', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text: quickText, model: 'tfidf' })
      })
      const d = await r.json()
      if (!r.ok) throw new Error(d.detail || 'Prediction failed')
      setQuickResult(d)
    } catch (e) {
      setQuickError(e instanceof Error ? e.message : 'The API is unavailable.')
    } finally {
      setQuickBusy(false)
    }
  }

  return <div className="landing-page startup-page">
    <nav className="startup-nav">
      <div className="brand light"><div className="brand-mark"><Boxes size={20}/></div><div><b>LoopBack</b><small>RETURNS INTELLIGENCE</small></div></div>
      <div className="startup-links"><button onClick={onHow}>How it works</button><button onClick={onEnter}>Open workspace <ArrowRight size={14}/></button></div>
    </nav>

    <main className="startup-main">
      <section className="startup-copy">
        <span className="startup-kicker"><Sparkles size={14}/> AI-POWERED RETURNS ANALYSIS</span>
        <h1>Turn return comments into <em>clear decisions.</em></h1>
        <p>Classify customer feedback in seconds, uncover recurring reasons and prioritize the issues worth investigating.</p>
        <div className="startup-actions">
          <button className="startup-primary" onClick={onEnter}><UploadCloud size={17}/> Analyze your returns</button>
          <button className="startup-secondary" onClick={onHow}>See how it works <ArrowRight size={15}/></button>
        </div>
        <div className="startup-trust"><span><Check size={13}/> Local TF-IDF model</span><span><Check size={13}/> Four return categories</span></div>
      </section>

      <section className="quick-demo" aria-label="Quick return comment demo">
        <div className="quick-demo-top"><div><span>LIVE CLASSIFIER</span><b>Try a return comment</b></div><span className="quick-live"><i/> API ready</span></div>
        <label htmlFor="quick-comment">Customer return comment</label>
        <textarea id="quick-comment" value={quickText} onChange={e => { setQuickText(e.target.value); setQuickResult(null); setQuickError('') }}/>
        <div className="quick-examples">{examples.map((example, i) => <button key={example} onClick={() => { setQuickText(example); setQuickResult(null); setQuickError('') }}>{['Fit', 'Damage', 'Wrong item', 'Late delivery'][i]}</button>)}</div>
        <button className="quick-run" onClick={quickPredict} disabled={quickBusy}>{quickBusy ? 'Classifying…' : 'Classify comment'} <ArrowRight size={15}/></button>
        {quickError && <div className="quick-error">{quickError}</div>}
        {quickResult ? <div className="quick-result">
          <div><span>Predicted reason</span><strong>{quickResult.predicted_category}</strong></div>
          <div className="quick-score"><span>{pct(quickResult.confidence)}</span><small>confidence</small></div>
        </div> : <div className="quick-placeholder"><BrainCircuit size={18}/><span>The result will appear here</span></div>}
      </section>
    </main>

    <footer className="startup-proof">
      <div><b>01</b><span><strong>Upload</strong>CSV return comments</span></div>
      <div><b>02</b><span><strong>Classify</strong>One of four reasons</span></div>
      <div><b>03</b><span><strong>Investigate</strong>Review confidence and patterns</span></div>
    </footer>
  </div>
}

function ReviewIntelligence({ rows, onRefresh, refreshing, loading, error }: { rows: ReviewRecord[]; onRefresh: () => void; refreshing: boolean; loading: boolean; error: string }) {
  const [statuses, setStatuses] = useState<Record<string, { status: ReviewStatus; events: { status: ReviewStatus; at: string }[] }>>({})
  const [storageReady, setStorageReady] = useState(false)
  const [storageWarning, setStorageWarning] = useState('')
  const [activeFilter, setActiveFilter] = useState('All Reviews')
  const [search, setSearch] = useState('')
  const [categoryFilter, setCategoryFilter] = useState('All categories')
  const [productFilter, setProductFilter] = useState('All products')
  const [sentimentFilter, setSentimentFilter] = useState('All signals')
  const [dateFilter, setDateFilter] = useState('all')
  const [selected, setSelected] = useState<ReviewRecord | null>(null)
  const [showScore, setShowScore] = useState(false)
  const [visibleCount, setVisibleCount] = useState(100)

  useEffect(() => {
    try {
      const saved = window.localStorage.getItem('returniq-review-statuses')
      if (saved) {
        const parsed: unknown = JSON.parse(saved)
        if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) throw new Error('Stored review status is not a map.')
        const restored = Object.fromEntries(Object.entries(parsed)
          .filter((entry): entry is [string, { status: ReviewStatus; events: unknown[] }] => isStoredReviewState(entry[1]))
          .map(([id, state]) => [id, { status: state.status, events: state.events.filter(isStoredReviewEvent) }]))
        setStatuses(restored)
      }
    } catch {
      setStorageWarning('Review statuses could not be loaded from this browser.')
    }
    setStorageReady(true)
  }, [])

  useEffect(() => {
    if (!storageReady) return
    try {
      window.localStorage.setItem('returniq-review-statuses', JSON.stringify(statuses))
    } catch {
      setStorageWarning('Status changes are not persisting in this browser. Check storage permissions.')
    }
  }, [statuses, storageReady])

  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') { setSelected(null); setShowScore(false) }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [])

  const statusOf = (row: ReviewRecord): ReviewStatus => statuses[row.id]?.status || 'Unresolved'
  const categoryFrequency = useMemo(() => rows.reduce((counts, row) => {
    counts.set(row.category, (counts.get(row.category) || 0) + 1)
    return counts
  }, new Map<string, number>()), [rows])
  const scored = useMemo(() => rows.map(row => {
    const score = reviewScore(row, rows, categoryFrequency)
    return { row, score, priority: getReviewPriority(score), sentiment: reviewSentiment(row) }
  }), [rows, categoryFrequency])
  useEffect(() => setVisibleCount(100), [activeFilter, search, categoryFilter, productFilter, sentimentFilter, dateFilter])
  const products = [...new Set(rows.map(r => r.product?.trim()).filter((v): v is string => Boolean(v)))]
  const filtered = scored.filter(({ row, priority, sentiment }) => {
    const state = statusOf(row)
    const matchesTab = activeFilter === 'All Reviews' || activeFilter === priority || activeFilter === state
    const matchesSearch = !search || `${row.text} ${row.product || ''} ${row.category}`.toLowerCase().includes(search.toLowerCase())
    const matchesCategory = categoryFilter === 'All categories' || row.category === categoryFilter
    const matchesProduct = productFilter === 'All products' || row.product === productFilter
    const matchesSentiment = sentimentFilter === 'All signals' || sentiment === sentimentFilter
    const parsedDate = row.createdAt ? new Date(row.createdAt) : null
    const cutoff = dateFilter === '7d' ? 7 : dateFilter === '30d' ? 30 : null
    const matchesDate = cutoff === null || Boolean(parsedDate && !Number.isNaN(parsedDate.getTime()) && parsedDate.getTime() >= Date.now() - cutoff * 86400000)
    return matchesTab && matchesSearch && matchesCategory && matchesProduct && matchesSentiment && matchesDate
  })
  const criticalCount = scored.filter(r => r.priority === 'Critical').length
  const highCount = scored.filter(r => r.priority === 'High').length
  const resolvedCount = rows.filter(row => statusOf(row) === 'Resolved').length
  const statusFilters = ['Unresolved', 'Investigating', 'Resolved', 'Dismissed']
  const priorityFilters = ['Critical', 'High', 'Medium', 'Low']
  const selectedScore = selected ? reviewScore(selected, rows, categoryFrequency) : 0
  const selectedBreakdown = selected ? getReviewScore(selected, rows, categoryFrequency) : []
  const similar = selected ? similarReviewItems(selected, rows) : []

  function changeStatus(row: ReviewRecord, status: ReviewStatus) {
    const at = new Date().toISOString()
    setStatuses(current => {
      const previous = current[row.id]
      return { ...current, [row.id]: { status, events: [...(previous?.events || []), { status, at }] } }
    })
  }
  function exportReviews() {
    downloadCSV([
      ['review', 'product', 'return_reason', 'priority_score', 'priority', 'confidence', 'sentiment_signal', 'status', 'date', 'source'],
      ...filtered.map(({ row, score, priority, sentiment }) => [
        row.text, row.product || '', row.category, String(score), priority, String(row.confidence),
        sentiment, statusOf(row), row.createdAt || '', row.source
      ])
    ], 'returniq_review_intelligence.csv')
  }
  function openReview(row: ReviewRecord) { setSelected(row); setShowScore(false) }
  const categoryCounts = labels.map(label => ({ label, count: rows.filter(row => row.category === label).length })).filter(item => item.count > 1).sort((a, b) => b.count - a.count)
  const topCategory = categoryCounts[0]
  const productCounts = rows.reduce((counts, row) => {
    if (row.product) counts.set(row.product, (counts.get(row.product) || 0) + 1)
    return counts
  }, new Map<string, number>())
  const topProduct = [...productCounts.entries()].map(([product, count]) => ({ product, count })).filter(item => item.count > 1).sort((a, b) => b.count - a.count)[0]

  return <div className="review-intelligence">
    <div className="review-page-toolbar">
      <div className="review-search"><Search size={16}/><input aria-label="Search reviews" placeholder="Search reviews, products…" value={search} onChange={e => setSearch(e.target.value)}/></div>
      <label className="review-date-filter"><CalendarDays size={15}/><select aria-label="Date range" value={dateFilter} onChange={e => setDateFilter(e.target.value)}><option value="all">All dates</option><option value="7d">Last 7 days</option><option value="30d">Last 30 days</option></select></label>
      <button className="review-icon-action" title="Show unresolved reviews" aria-label="Show unresolved reviews" onClick={() => setActiveFilter(activeFilter === 'Unresolved' ? 'All Reviews' : 'Unresolved')}><Bell size={16}/>{rows.filter(row => statusOf(row) === 'Unresolved').length > 0 && <i/>}</button>
    </div>

    <div className="review-heading">
      <div><div className="review-eyebrow"><span/> CUSTOMER SIGNALS</div><h1>Review Intelligence</h1><p>AI-powered prioritization of customer feedback to identify the issues that need attention first.</p></div>
      <div className="review-heading-actions"><button className="review-secondary" onClick={onRefresh} disabled={refreshing}><RefreshCw size={15} className={refreshing ? 'review-spin' : ''}/>{refreshing ? 'Refreshing…' : 'Refresh analysis'}</button><button className="review-primary" onClick={exportReviews} disabled={!filtered.length}><Download size={15}/>Export reviews</button></div>
    </div>

    {error && <div className="review-alert"><AlertTriangle size={16}/><span>Could not refresh review data: {error}. Showing the latest data available in this session.</span><button onClick={onRefresh}>Retry</button></div>}
    {storageWarning && <div className="review-alert storage-alert"><AlertTriangle size={16}/><span>{storageWarning}</span></div>}

    <section className="review-kpis" aria-label="Review summary">
      <ReviewKpi icon={MessageSquareText} label="Total reviews" value={rows.length.toLocaleString()} hint={rows.length ? 'Across loaded review sources' : 'No review records loaded'} tone="violet"/>
      <ReviewKpi icon={AlertTriangle} label="Critical reviews" value={criticalCount.toLocaleString()} hint="Score 75 and above" tone="red"/>
      <ReviewKpi icon={Zap} label="High priority" value={highCount.toLocaleString()} hint="Score 55–74" tone="orange"/>
      <ReviewKpi icon={CircleCheck} label="Resolved issues" value={resolvedCount.toLocaleString()} hint="Status saved in this browser" tone="green"/>
    </section>

    <section className="review-insights">
      <div className="review-insight-title"><div className="review-insight-icon"><Sparkles size={16}/></div><div><b>Signals in loaded reviews</b><span>Patterns are calculated from the records currently available to LoopBack.</span></div></div>
      {topCategory || topProduct ? <div className="review-insight-items">
        {topCategory && <div><span className="insight-dot violet-dot"/><p><b>{topCategory.label}</b> is the most frequent category in the loaded set <strong>({topCategory.count} reviews)</strong>.</p></div>}
        {topProduct && <div><span className="insight-dot orange-dot"/><p><b>{topProduct.product}</b> appears in {topProduct.count} loaded reviews; consider reviewing its feedback.</p></div>}
      </div> : <div className="review-insight-empty">Load or classify a review set to surface repeated patterns. No trend is inferred from missing data.</div>}
    </section>

    <section className="review-queue">
      <div className="review-queue-heading"><div><span className="review-section-label">PRIORITY QUEUE</span><h2>Reviews that need attention</h2><p>{filtered.length} of {rows.length} loaded reviews</p></div><span className="queue-live"><i/> Live dataset</span></div>
      <div className="review-filter-tabs">
        <button className={activeFilter === 'All Reviews' ? 'active' : ''} onClick={() => setActiveFilter('All Reviews')}>All reviews <span>{rows.length}</span></button>
        {priorityFilters.map(priority => <button key={priority} className={`${activeFilter === priority ? 'active' : ''} filter-${priority.toLowerCase()}`} onClick={() => setActiveFilter(priority)}>{priority} <span>{scored.filter(r => r.priority === priority).length}</span></button>)}
        <i/>
        {statusFilters.map(status => <button key={status} className={`status-filter ${activeFilter === status ? 'active' : ''}`} onClick={() => setActiveFilter(status)}>{status}</button>)}
      </div>
      <div className="review-filter-controls">
        <label><SlidersHorizontal size={14}/><select aria-label="Filter by return category" value={categoryFilter} onChange={e => setCategoryFilter(e.target.value)}><option>All categories</option>{labels.map(label => <option key={label}>{label}</option>)}</select></label>
        <label><Package size={14}/><select aria-label="Filter by product" value={productFilter} onChange={e => setProductFilter(e.target.value)} disabled={!products.length}><option>All products</option>{products.map(product => <option key={product}>{product}</option>)}</select></label>
        <label><Activity size={14}/><select aria-label="Filter by sentiment signal" value={sentimentFilter} onChange={e => setSentimentFilter(e.target.value)}><option>All signals</option><option>Negative signals</option><option>Positive signals</option><option>No strong signal</option></select></label>
      </div>

      {loading ? <div className="review-loading" aria-label="Loading reviews">{[0, 1, 2].map(n => <div className="review-skeleton" key={n}><i/><span/><b/></div>)}</div>
        : rows.length === 0 ? <div className="review-empty"><div><ClipboardList size={23}/></div><h3>No reviews to prioritize yet</h3><p>Saved predictions and classified CSV batches appear here. Start with a single prediction or upload a review CSV.</p><span>Review Intelligence never fills this queue with placeholder records.</span></div>
        : filtered.length === 0 ? <div className="review-empty compact-empty"><div><Search size={22}/></div><h3>No reviews match these filters</h3><p>Try clearing the search or broadening your priority and date filters.</p><button onClick={() => { setActiveFilter('All Reviews'); setSearch(''); setCategoryFilter('All categories'); setProductFilter('All products'); setSentimentFilter('All signals'); setDateFilter('all') }}>Clear filters</button></div>
          : <div className="review-list">{filtered.slice(0, visibleCount).map(({ row, score, priority, sentiment }) => {
            const state = statusOf(row)
            const similarCount = similarReviewItems(row, rows).length
            return <article className="review-card" key={row.id}>
              <button className="review-card-main" onClick={() => openReview(row)}>
                <div className="review-card-top"><span className={`priority-pill priority-${priority.toLowerCase()}`}><i/>{priority}</span><span className="review-score-mini"><b>{score}</b><small>/100</small></span><span className={`review-status status-${state.toLowerCase()}`}>{state}</span></div>
                <p className="review-card-text">{row.text}</p>
                <div className="review-card-meta"><span><Package size={13}/>{row.product || 'Product not provided'}</span><span><span className="meta-separator">·</span>{row.category}</span><span className={`sentiment-chip ${sentiment === 'Negative signals' ? 'sentiment-negative' : sentiment === 'Positive signals' ? 'sentiment-positive' : ''}`}>{sentiment}</span><span><MessageSquareText size={12}/>{similarCount} similar</span>{row.createdAt && <span><Clock3 size={12}/>{formatReviewDate(row.createdAt)}</span>}</div>
                <div className="review-summary"><Sparkles size={13}/><span><b>Review signal</b> {reviewSummary(row)}</span></div>
              </button>
              <button className="score-open" aria-label={`View ${score} point score breakdown`} onClick={() => { openReview(row); setShowScore(true) }}><span className={`score-ring ring-${priority.toLowerCase()}`} style={{ '--score': `${score * 3.6}deg` } as React.CSSProperties}><b>{score}</b></span><small>Priority score</small></button>
            </article>
          })}{filtered.length > visibleCount && <button className="review-load-more" onClick={() => setVisibleCount(count => count + 100)}>Show next 100 reviews <ChevronDown size={14}/><span>{filtered.length - visibleCount} remaining</span></button>}</div>}
      <div className="review-score-note"><Sparkles size={13}/> Priority is an explainable heuristic based on category baseline, detected urgency and impact phrases, plus category share in this loaded set. It is not a prediction of financial loss.</div>
    </section>

    {selected && <div className="review-drawer-backdrop" onMouseDown={e => { if (e.target === e.currentTarget) { setSelected(null); setShowScore(false) } }}>
      <aside className="review-drawer" role="dialog" aria-modal="true" aria-label="Review details">
        <div className="drawer-header"><div><span className="review-section-label">REVIEW DETAILS</span><h2>Review investigation</h2></div><button className="review-icon-action" aria-label="Close details" onClick={() => { setSelected(null); setShowScore(false) }}><X size={17}/></button></div>
        <div className="drawer-scroll">
          <div className="drawer-priority"><div><span className={`priority-pill priority-${getReviewPriority(selectedScore).toLowerCase()}`}><i/>{getReviewPriority(selectedScore)}</span><p>Priority score</p></div><button className={`score-ring ring-${getReviewPriority(selectedScore).toLowerCase()}`} style={{ '--score': `${selectedScore * 3.6}deg` } as React.CSSProperties} onClick={() => setShowScore(!showScore)} aria-expanded={showScore}><b>{selectedScore}</b></button></div>
          {showScore && <div className="score-breakdown"><div className="breakdown-heading"><b>How the score is built</b><span>weighted heuristic</span></div>{selectedBreakdown.map(part => <div className="breakdown-row" key={part.label}><div><span>{part.label}</span><b>{part.points.toFixed(1)} pts</b></div><div className="breakdown-meter"><i style={{ width: `${part.value}%` }}/></div><small>{part.reason} {Math.round(part.weight * 100)}% weight.</small></div>)}<p>Category severity is a fixed taxonomy baseline; phrase and frequency factors are computed from loaded review text. These are prioritization cues, not verified business impact.</p></div>}
          <section className="drawer-section"><span className="review-section-label">CUSTOMER REVIEW</span><blockquote>{selected.text}</blockquote><div className="drawer-tags"><span>{reviewSentiment(selected)}</span><span>{selected.category}</span></div></section>
          <section className="drawer-facts"><div><span>Product</span><b>{selected.product || 'Not provided'}</b></div><div><span>Received</span><b>{selected.createdAt ? formatReviewDate(selected.createdAt) : 'Date not provided'}</b></div><div><span>Source</span><b>{selected.source}</b></div><div><span>Model confidence</span><b>{pct(selected.confidence)}</b></div></section>
          <section className="drawer-section"><span className="review-section-label">WHY THIS REVIEW MATTERS</span><p className="drawer-explanation">The classifier identified this as <b>{selected.category}</b>. {selectedBreakdown.filter(part => part.value > 20).map(part => part.label.toLowerCase()).join(', ') || 'No additional configured escalation cues were found'} influence its queue position. Confirm the original review before acting.</p></section>
          <section className="drawer-section"><span className="review-section-label">SIMILAR COMPLAINTS</span>{similar.length ? <div className="similar-list">{similar.slice(0, 3).map(item => <p key={item.id}><MessageSquareText size={13}/>{reviewSummary(item)}</p>)}<small>{similar.length} same-category review(s) share at least one text keyword in this loaded set.</small></div> : <p className="drawer-muted">No same-category reviews with matching English keywords were found in the loaded set.</p>}</section>
          <section className="drawer-section"><span className="review-section-label">CATEGORY SIGNAL & SUGGESTED NEXT STEP</span><div className="root-cause-card"><b>{selected.category}</b><p>This is a classifier category, not a confirmed root cause.</p><small>{selected.category === 'Sizing' ? 'Review size guidance and product measurements.' : selected.category === 'Damaged Item' ? 'Inspect product condition and packaging reports.' : selected.category === 'Wrong Product' ? 'Check catalog imagery, variant mapping and pick accuracy.' : 'Compare promised delivery dates with carrier performance.'}</small></div></section>
          <section className="drawer-section"><span className="review-section-label">STATUS HISTORY</span><div className="status-history"><div><i/><span>Current status: <b>{statusOf(selected)}</b></span></div>{(statuses[selected.id]?.events || []).map((event, i) => <div key={`${event.at}-${i}`}><i/><span>{event.status} · {formatReviewDate(event.at)}</span></div>)}</div></section>
        </div>
        <div className="drawer-actions"><button className="action-investigating" onClick={() => changeStatus(selected, 'Investigating')}>Mark investigating</button><button className="action-resolved" onClick={() => changeStatus(selected, 'Resolved')}><Check size={14}/> Resolve</button><button className="action-dismiss" onClick={() => changeStatus(selected, 'Dismissed')}>Dismiss</button></div>
      </aside>
    </div>}
  </div>
}

function ReviewKpi({ icon: Icon, label, value, hint, tone }: { icon: typeof MessageSquareText; label: string; value: string; hint: string; tone: string }) {
  return <article className={`review-kpi kpi-${tone}`}><div className="review-kpi-top"><span>{label}</span><i><Icon size={17}/></i></div><strong>{value}</strong><small>{hint}</small></article>
}
function formatReviewDate(value: string) {
  const date = new Date(value)
  return Number.isNaN(date.getTime()) ? value : date.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' })
}

function ReasonTaxonomyPanel() {
  const modelSupportedCount = returnReasonTaxonomy.filter(reason => reason.modelLabel).length
  return <Panel className="taxonomy-panel"><div className="panel-top"><div><span className="eyebrow">RETURN REASON TAXONOMY</span><h3>All return reasons</h3><p>{returnReasonTaxonomy.length} categories listed · {modelSupportedCount} supported by the current model; {returnReasonTaxonomy.length - modelSupportedCount} need reviewed training data.</p></div><span className="data-tag">{modelSupportedCount} / {returnReasonTaxonomy.length} MODEL COVERAGE</span></div><div className="taxonomy-grid">{returnReasonTaxonomy.map(reason => {
    const isModelSupported = Boolean(reason.modelLabel)
    return <div className={`taxonomy-item ${isModelSupported ? 'model-supported' : 'needs-training'}`} key={reason.label}><div><strong>{reason.label}</strong>{reason.isNew && <span className="taxonomy-new">NEW</span>}</div><small>{isModelSupported ? (reason.modelLabel === reason.label ? 'Supported by current model' : `Current model label: ${reason.modelLabel}`) : 'Needs reviewed training data'}</small></div>
  })}</div></Panel>
}

function Overview({ history, total, health, counts, onNavigate }: any) {
  const avg = total ? history.reduce((s: number, r: any) => s + safe(r.confidence), 0) / total : 0
  const low = history.filter((r: any) => r.confidence < .55).length
  const modelSupportedCount = returnReasonTaxonomy.filter(reason => reason.modelLabel).length
  return <>
    <div className="overview-welcome"><div><span className="eyebrow">EXECUTIVE WORKSPACE</span><h1>Returns intelligence <em>at a glance.</em></h1><p>Monitor classified return reasons, confidence and operational signals from your saved prediction history or uploaded datasets.</p></div><button className="primary-button" onClick={() => onNavigate('Batch Intelligence')}><UploadCloud size={16}/> Analyze a CSV</button></div>
    <div className="kpi-grid"><Kpi icon={Database} label="Recent saved predictions" value={total.toLocaleString()} hint="PostgreSQL prediction history" tone={0}/><Kpi icon={Layers3} label="Reason taxonomy" value={String(returnReasonTaxonomy.length)} hint={`${modelSupportedCount} model-supported · ${returnReasonTaxonomy.length - modelSupportedCount} need training data`} tone={1}/><Kpi icon={Target} label="Average confidence" value={total ? pct(avg) : '—'} hint="Across recent saved predictions" tone={2}/><Kpi icon={AlertTriangle} label="Review recommended" value={low.toLocaleString()} hint="Predictions below 55% confidence" tone={3}/></div>
    <div className="analytics-grid"><Panel><div className="panel-top"><div><span className="eyebrow">CATEGORY MIX</span><h3>What is driving returns?</h3><p>Click a category to inspect its customer comments.</p></div><span className="data-tag">SAVED HISTORY</span></div><div className="category-bars">{counts.map((c: any, i: number) => {
      return <button className="category-bar-row" key={c.label} onClick={() => onNavigate('Dataset Explorer')}><span className="cat-name"><i style={{ background: c.color }}/>{displayCategoryName(c.label)}</span><div className="category-bar-track"><i style={{ width: `${total ? c.count / total * 100 : 0}%`, background: c.color }}/></div><b>{c.count}</b></button>
    })}</div>{!total && <div className="inline-empty">Your live analytics will populate as predictions are saved. Upload a CSV to create a dataset-specific dashboard.</div>}</Panel><Panel><div className="panel-top"><div><span className="eyebrow">OPERATING SIGNALS</span><h3>Where to investigate</h3><p>Suggested areas linked to return categories.</p></div><Sparkles size={19}/></div><div className="signal-list"><div><Ruler/><span><b>Fit consistency</b><small>Review size guides and product measurements.</small></span></div><div><ShieldCheck/><span><b>Product condition</b><small>Investigate damage reports and packaging.</small></span></div><div><Package/><span><b>Catalog accuracy</b><small>Check product images, variants and pick accuracy.</small></span></div><div><Truck/><span><b>Delivery promise</b><small>Compare promised dates with carrier performance.</small></span></div></div></Panel></div>
    <ReasonTaxonomyPanel/>
    <Panel><div className="panel-top"><div><span className="eyebrow">RECENT ACTIVITY</span><h3>Latest classified comments</h3></div><button className="subtle-link" onClick={() => onNavigate('Dataset Explorer')}>Open explorer <ArrowRight size={14}/></button></div>{history.length ? <div className="table-scroll"><table><thead><tr><th>Customer comment</th><th>Predicted reason</th><th>Confidence</th><th>Model</th></tr></thead><tbody>{history.slice(0, 8).map((r: any) => <tr key={r.id}><td className="comment-cell">{r.text}</td><td><span className="category-pill">{displayCategoryName(r.category)}</span></td><td>{pct(r.confidence)}</td><td>{r.model}</td></tr>)}</tbody></table></div> : <div className="inline-empty">No saved predictions yet. Run a single prediction or upload a CSV to begin.</div>}</Panel>
    <div className="system-note"><span className={`live-dot ${health?.database_connected ? '' : 'offline'}`}/>{health?.database_connected ? 'PostgreSQL connected' : 'PostgreSQL connection not detected'} · Dashboard cards use saved prediction history; CSV analytics are generated separately in Batch Intelligence.</div>
  </>
}

function BatchDashboard({ rows, stats, average, low, accuracy, labeled, selected, setSelected, onExport }: any) {
  const chosen = rows.filter((r: BatchRow) => r.predicted_category === selected)
  const stopWords = new Set(['the','and','that','this','with','was','were','for','from','but','not','too','my','i','it','is','a','an','to','of','in','on','me','has','have','had','because','arrived','order','ordered','item','product','return','received'])
  const wordCounts = new Map<string, number>()
  chosen.forEach((r: BatchRow) => (r.text.toLowerCase().match(/[a-z]{3,}/g) || []).forEach(w => { if (!stopWords.has(w)) wordCounts.set(w, (wordCounts.get(w) || 0) + 1) }))
  const topTerms = [...wordCounts.entries()].sort((a, b) => b[1] - a[1]).slice(0, 8).map(([word, count]) => `${word} · ${count}`)
  const [showAll, setShowAll] = useState(false)
  const max = Math.max(1, ...stats.map((s: any) => s.count))
  return <div className="batch-dashboard">
    <div className="dashboard-title-row"><div><span className="eyebrow">DATASET INTELLIGENCE</span><h2>Analysis dashboard</h2><p>{rows.length.toLocaleString()} reviews classified · all uploaded valid rows included</p></div><div className="dashboard-actions"><a className="secondary-button sample-dashboard-download" href="/demo_return_comments.csv" download="returniq-demo-comments.csv"><Download size={15}/> Download sample CSV</a><button className="secondary-button" onClick={onExport}><Download size={15}/> Export results</button></div></div>
    <div className="kpi-grid five"><Kpi icon={FileSpreadsheet} label="Reviews classified" value={rows.length.toLocaleString()} hint="Rows processed successfully" tone={0}/><Kpi icon={Target} label="Average confidence" value={pct(average)} hint="Mean top-class score" tone={1}/><Kpi icon={AlertTriangle} label="Low confidence" value={low.toLocaleString()} hint="Below 55% · review queue" tone={3}/><Kpi icon={Layers3} label="Categories found" value={stats.filter((s: any) => s.count > 0).length} hint="Of 4 supported categories" tone={2}/><Kpi icon={Check} label="Label agreement" value={accuracy === null ? 'N/A' : pct(accuracy)} hint={labeled ? `${labeled} rows with known labels` : 'No ground-truth label column'} tone={0}/></div>
    <div className="analytics-grid batch-charts"><Panel><div className="panel-top"><div><span className="eyebrow">PREDICTED DISTRIBUTION</span><h3>Where are returns concentrated?</h3><p>Each bar is scaled to the largest category. Select one to drill into its reviews.</p></div><span className="data-tag">CLICK TO FILTER</span></div><div className="distribution-chart" role="img" aria-label={`Predicted return counts: ${stats.map((s: any) => `${displayCategoryName(s.label)} ${s.count}`).join(', ')}`}><div className="distribution-axis"><span>{max}</span><span>{Math.ceil(max / 2)}</span><span>0</span></div>{stats.map((s: any) => <button className={`distribution-column ${selected === s.label ? 'chosen' : ''}`} key={s.label} onClick={() => { setSelected(s.label); setShowAll(false) }} aria-label={`${displayCategoryName(s.label)}: ${s.count} reviews, ${pct(rows.length ? s.count / rows.length : 0)}`}><div className="column-value">{s.count}</div><div className="column-track"><i style={{ height: `${Math.max(2, s.count / max * 100)}%`, background: s.color }}/></div><b>{displayCategoryName(s.label)}</b><small>{pct(rows.length ? s.count / rows.length : 0)}</small></button>)}</div></Panel>
      <Panel><div className="panel-top"><div><span className="eyebrow">CONFIDENCE PROFILE</span><h3>Model confidence by category</h3><p>Average top-class probability for each predicted group.</p></div></div><div className="confidence-bars">{stats.map((s: any) => <div key={s.label}><div><span>{displayCategoryName(s.label)}</span><b>{pct(s.avg)}</b></div><Bar value={s.avg * 100} color={s.color}/></div>)}</div><div className="confidence-foot">Confidence is a model score, not a guarantee of correctness.</div></Panel></div>
    <ReasonTaxonomyPanel/>
    <Panel className="category-drill"><div className="drill-head"><div><span className="eyebrow">CATEGORY DRILL-DOWN</span><h3>{displayCategoryName(selected)}</h3><p>{descriptions[labels.indexOf(selected)]} · {chosen.length.toLocaleString()} reviews ({pct(rows.length ? chosen.length / rows.length : 0)} of dataset)</p></div><span className="drill-count">{chosen.length}<small>reviews</small></span></div>
      <div className="drill-insights"><div><span>Average confidence</span><b>{pct(chosen.length ? chosen.reduce((s: number, r: BatchRow) => s + r.confidence, 0) / chosen.length : 0)}</b></div><div><span>Below 55% confidence</span><b>{chosen.filter((r: BatchRow) => r.confidence < .55).length}</b></div><div><span>Known labels</span><b>{chosen.filter((r: BatchRow) => r.actual).length}</b></div></div>
      <div className="sample-terms"><span>FREQUENT WORDS IN THIS CATEGORY</span>{topTerms.length ? topTerms.map(t => <i key={t}>{t}</i>) : <i>Not enough text to summarize</i>}</div>
      <div className="table-scroll"><table><thead><tr><th>Customer comment</th><th>Confidence</th><th>Ground truth</th><th>Assessment</th></tr></thead><tbody>{chosen.slice(0, showAll ? chosen.length : 8).map((r: BatchRow, i: number) => <tr key={`${i}-${r.text}`}><td className="comment-cell">{r.text}</td><td>{pct(r.confidence)}</td><td>{r.actual || '—'}</td><td><span className={`confidence-tag ${r.confidence < .55 ? 'needs-review' : 'strong'}`}>{r.confidence < .55 ? 'Review suggested' : 'Higher score'}</span></td></tr>)}</tbody></table></div>
      {chosen.length > 8 && <button className="show-more" onClick={() => setShowAll(!showAll)}>{showAll ? 'Show fewer' : `Show all ${chosen.length} ${selected} reviews`} <ChevronDown size={14}/></button>}
    </Panel>
  </div>
}

function DatasetTable({ rows, filtered, query, setQuery, filter, setFilter, onCategory }: any) {
  const [visible, setVisible] = useState(100)
  useEffect(() => { setVisible(100) }, [query, filter, rows.length])
  return <Panel><div className="explorer-controls"><div className="search-box"><Search size={16}/><input placeholder="Search customer comments…" value={query} onChange={e => setQuery(e.target.value)}/></div><select value={filter} onChange={e => setFilter(e.target.value)}><option>All categories</option>{labels.map(l => <option key={l}>{l}</option>)}</select><span>{filtered.length.toLocaleString()} of {rows.length.toLocaleString()} records</span></div>{rows.length ? <div className="table-scroll"><table><thead><tr><th>Customer comment</th><th>Predicted reason</th><th>Confidence</th><th>Model</th></tr></thead><tbody>{filtered.slice(0, visible).map((r: BatchRow, i: number) => <tr key={i}><td className="comment-cell">{r.text}</td><td><button className="category-pill clickable" onClick={() => onCategory(r.predicted_category)}>{r.predicted_category}</button></td><td>{pct(r.confidence)}</td><td>{r.model_used}</td></tr>)}</tbody></table></div> : <div className="inline-empty">Upload and classify a CSV to explore its records.</div>}{filtered.length > visible && <button className="show-more" onClick={() => setVisible(v => Math.min(v + 100, filtered.length))}>Load next 100 records ({filtered.length - visible} remaining) <ChevronDown size={14}/></button>}</Panel>
}

function ConfusionMatrix({ title }: { title: string }) {
  const matrixLabels = ['Sizing', 'Damaged', 'Wrong product', 'Late delivery']
  const values = [[750, 0, 0, 0], [0, 750, 0, 0], [0, 0, 750, 0], [0, 0, 0, 750]]
  return <Panel><h3 className="panel-title">{title}</h3><p className="muted">Actual classes are rows; predicted classes are columns.</p><div className="table-scroll"><table><thead><tr><th>Actual / Predicted</th>{matrixLabels.map(label => <th key={label}>{label}</th>)}</tr></thead><tbody>{values.map((row, i) => <tr key={matrixLabels[i]}><th>{matrixLabels[i]}</th>{row.map((value, j) => <td key={j} style={{ background: value ? 'rgba(116,141,112,.22)' : 'transparent', fontWeight: value ? 700 : 400, textAlign: 'center' }}>{value}</td>)}</tr>)}</tbody></table></div></Panel>
}

function PredictionResult({ result }: { result: Prediction }) {
  return <div className="prediction-result"><div className="result-kicker"><Check size={15}/> CLASSIFICATION COMPLETE</div>{result.detected_language && <div className="language-detected">Detected language: <b>{result.detected_language}</b></div>}<span className="eyebrow">PREDICTED RETURN REASON</span><h2>{result.predicted_category}</h2><div className="result-confidence">{pct(result.confidence)} <small>top-class score</small></div><span className="field-label">ALL CLASS SCORES</span><div className="confidence-bars">{labels.map((l, i) => <div key={l}><div><span>{l}</span><b>{pct(result.probabilities?.[l] || 0)}</b></div><Bar value={(result.probabilities?.[l] || 0) * 100} color={palette[i]}/></div>)}</div><div className="model-explain"><b>{result.model_used}</b><p>{result.explanation || 'The model assigned scores to each supported return category.'}</p><small>Review the original comment when confidence is low. Probabilities are not calibrated certainty.</small></div></div>
}
function ModelPicker({ model, setModel, health }: any) {
  return <div className="model-picker"><button className={model === 'tfidf' ? 'selected' : ''} onClick={() => setModel('tfidf')}><Layers3/><span><b>TF-IDF + Logistic Regression</b><small>Fast baseline classifier</small></span></button><button className={model === 'distilbert' ? 'selected' : ''} disabled={!health?.distilbert_model_available} onClick={() => setModel('distilbert')}><BrainCircuit/><span><b>Fine-tuned DistilBERT</b><small>{health?.distilbert_model_available ? 'Context-aware transformer' : 'Train model to enable'}</small></span></button></div>
}
