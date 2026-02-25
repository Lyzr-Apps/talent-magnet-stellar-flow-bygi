'use client'

import React, { useState, useCallback, useEffect } from 'react'
import { callAIAgent } from '@/lib/aiAgent'
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { ScrollArea } from '@/components/ui/scroll-area'
import { Progress } from '@/components/ui/progress'
import {
  FiHome, FiSearch, FiTarget, FiClipboard, FiCalendar,
  FiBarChart2, FiDollarSign, FiFileText, FiLoader,
  FiCheck, FiAlertCircle, FiChevronRight, FiChevronDown,
  FiChevronUp, FiPlus, FiX, FiUser, FiUsers, FiMail,
  FiClock, FiMapPin, FiBriefcase, FiStar, FiAward,
  FiTrendingUp, FiSend, FiActivity, FiEdit
} from 'react-icons/fi'

// ─── Agent IDs ───
const AGENTS = {
  SOURCING: '699ef2837b2f70521d37b738',
  MATCHING: '699ef284cbb0a5d344247863',
  EVALUATION: '699ef2847b2f70521d37b73a',
  SCHEDULING: '699ef2d4a4dd93621eb0ba07',
  ANALYSIS: '699ef2e57b2f70521d37b7c3',
  NEGOTIATION: '699ef2abc12ecc80678f9d37',
  OFFER: '699ef2d5a4dd93621eb0ba11',
}

// ─── Types ───
interface SourcedCandidate {
  name: string
  title: string
  company: string
  skills: string[]
  experience_years: number | string
  location: string
  summary: string
  relevance_score: number | string
  profile_url: string
  selected?: boolean
}

interface MatchedCandidate {
  rank: number | string
  name: string
  overall_match: number | string
  skill_match: number | string
  experience_fit: number | string
  strengths: string[]
  gaps: string[]
  reasoning: string
  selectedForScreening?: boolean
}

interface EvaluationResult {
  candidate_name: string
  evaluation: {
    technical_score: number | string
    communication_score: number | string
    experience_score: number | string
    culture_fit_score: number | string
    overall_score: number | string
  }
  recommendation: string
  strengths: string[]
  concerns: string[]
  key_observations: string
  screening_questions: string[]
}

interface ScheduledInterview {
  candidate_name: string
  interview_date: string
  interview_time: string
  duration: string
  interviewers: string[]
  status: string
  calendar_event_id: string
  meeting_link: string
}

interface AnalysisResult {
  candidate_name: string
  dimensions: { dimension: string; score: number | string; evidence: string }[]
  strengths: string[]
  concerns: string[]
  overall_recommendation: string
  justification: string
  hiring_confidence: string
}

interface NegotiationResult {
  market_benchmarks: {
    role: string
    location: string
    median_salary: string
    salary_range: string
    data_sources: string[]
  }
  recommended_offer: {
    base_salary: string
    total_compensation: string
    reasoning: string
  }
  negotiation_strategy: string[]
  talking_points: string[]
  benefits_to_highlight: string[]
  analysis_summary: string
}

interface OfferResult {
  offer_letter: string
  candidate_name: string
  role_title: string
  compensation: {
    base_salary: string
    bonus: string
    equity: string
    benefits: string[]
  }
  start_date: string
  acceptance_deadline: string
  email_status: string
}

interface ActivityEntry {
  action: string
  timestamp: string
}

type ScreenKey = 'dashboard' | 'sourcing' | 'matching' | 'evaluation' | 'scheduling' | 'analysis' | 'negotiation' | 'offers'

// ─── Helper: parse agent response ───
function parseAgentData(result: any): any {
  let data = result?.response?.result
  if (typeof data === 'string') {
    try { data = JSON.parse(data) } catch (_e) { /* plain text */ }
  }
  return data
}

// ─── Helper: score color ───
function scoreColor(score: number): string {
  if (score >= 80) return 'text-green-700 bg-green-100'
  if (score >= 60) return 'text-amber-700 bg-amber-100'
  return 'text-red-700 bg-red-100'
}

function scoreBg(score: number): string {
  if (score >= 80) return 'bg-green-500'
  if (score >= 60) return 'bg-amber-500'
  return 'bg-red-500'
}

// ─── Markdown renderer ───
function formatInline(text: string) {
  const parts = text.split(/\*\*(.*?)\*\*/g)
  if (parts.length === 1) return text
  return parts.map((part, i) =>
    i % 2 === 1 ? <strong key={i} className="font-semibold">{part}</strong> : part
  )
}

function renderMarkdown(text: string) {
  if (!text) return null
  return (
    <div className="space-y-2">
      {text.split('\n').map((line, i) => {
        if (line.startsWith('### ')) return <h4 key={i} className="font-semibold text-sm mt-3 mb-1 font-serif">{line.slice(4)}</h4>
        if (line.startsWith('## ')) return <h3 key={i} className="font-semibold text-base mt-3 mb-1 font-serif">{line.slice(3)}</h3>
        if (line.startsWith('# ')) return <h2 key={i} className="font-bold text-lg mt-4 mb-2 font-serif">{line.slice(2)}</h2>
        if (line.startsWith('- ') || line.startsWith('* ')) return <li key={i} className="ml-4 list-disc text-sm font-sans">{formatInline(line.slice(2))}</li>
        if (/^\d+\.\s/.test(line)) return <li key={i} className="ml-4 list-decimal text-sm font-sans">{formatInline(line.replace(/^\d+\.\s/, ''))}</li>
        if (!line.trim()) return <div key={i} className="h-1" />
        return <p key={i} className="text-sm font-sans">{formatInline(line)}</p>
      })}
    </div>
  )
}

// ─── ErrorBoundary ───
class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  { hasError: boolean; error: string }
> {
  constructor(props: { children: React.ReactNode }) {
    super(props)
    this.state = { hasError: false, error: '' }
  }
  static getDerivedStateFromError(error: Error) {
    return { hasError: true, error: error.message }
  }
  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen flex items-center justify-center bg-background text-foreground">
          <div className="text-center p-8 max-w-md">
            <h2 className="text-xl font-semibold mb-2 font-serif">Something went wrong</h2>
            <p className="text-muted-foreground mb-4 text-sm font-sans">{this.state.error}</p>
            <button onClick={() => this.setState({ hasError: false, error: '' })} className="px-4 py-2 bg-primary text-primary-foreground rounded-md text-sm font-sans">Try again</button>
          </div>
        </div>
      )
    }
    return this.props.children
  }
}

// ─── Skeleton Loader ───
function SkeletonCard() {
  return (
    <Card className="animate-pulse">
      <CardContent className="p-6 space-y-3">
        <div className="h-4 bg-muted rounded w-3/4" />
        <div className="h-3 bg-muted rounded w-1/2" />
        <div className="h-3 bg-muted rounded w-full" />
        <div className="h-3 bg-muted rounded w-2/3" />
      </CardContent>
    </Card>
  )
}

// ─── Score Bar ───
function ScoreBar({ label, score, max = 100 }: { label: string; score: number; max?: number }) {
  const pct = Math.min(100, Math.max(0, (score / max) * 100))
  return (
    <div className="space-y-1">
      <div className="flex justify-between text-xs font-sans">
        <span className="text-muted-foreground">{label}</span>
        <span className={`font-semibold ${scoreColor(score)} px-1.5 py-0.5 rounded text-xs`}>{score}%</span>
      </div>
      <div className="h-2 rounded-full bg-muted overflow-hidden">
        <div className={`h-full rounded-full transition-all duration-500 ${scoreBg(score)}`} style={{ width: `${pct}%` }} />
      </div>
    </div>
  )
}

// ─── Sidebar Nav ───
const NAV_ITEMS: { key: ScreenKey; label: string; icon: React.ReactNode }[] = [
  { key: 'dashboard', label: 'Dashboard', icon: <FiHome size={18} /> },
  { key: 'sourcing', label: 'Sourcing', icon: <FiSearch size={18} /> },
  { key: 'matching', label: 'Matching', icon: <FiTarget size={18} /> },
  { key: 'evaluation', label: 'Evaluation', icon: <FiClipboard size={18} /> },
  { key: 'scheduling', label: 'Scheduling', icon: <FiCalendar size={18} /> },
  { key: 'analysis', label: 'Analysis', icon: <FiBarChart2 size={18} /> },
  { key: 'negotiation', label: 'Negotiation', icon: <FiDollarSign size={18} /> },
  { key: 'offers', label: 'Offers', icon: <FiFileText size={18} /> },
]

const PIPELINE_STAGES: ScreenKey[] = ['sourcing', 'matching', 'evaluation', 'scheduling', 'analysis', 'negotiation', 'offers']

// ─── SAMPLE DATA ───
const SAMPLE_SOURCED: SourcedCandidate[] = [
  { name: 'Sarah Chen', title: 'Senior Software Engineer', company: 'TechCorp', skills: ['React', 'TypeScript', 'Node.js', 'AWS'], experience_years: 7, location: 'San Francisco, CA', summary: 'Full-stack engineer with strong system design background.', relevance_score: 92, profile_url: '#', selected: false },
  { name: 'James Rodriguez', title: 'Staff Engineer', company: 'DataFlow Inc', skills: ['Python', 'Kubernetes', 'Go', 'PostgreSQL'], experience_years: 10, location: 'Austin, TX', summary: 'Platform engineering expert with leadership experience.', relevance_score: 88, profile_url: '#', selected: false },
  { name: 'Priya Patel', title: 'Software Engineer II', company: 'CloudBase', skills: ['Java', 'Spring Boot', 'React', 'Docker'], experience_years: 5, location: 'Seattle, WA', summary: 'Backend specialist with full-stack capabilities.', relevance_score: 85, profile_url: '#', selected: false },
  { name: 'Michael Kim', title: 'Engineering Manager', company: 'InnovateTech', skills: ['System Design', 'Python', 'TypeScript', 'Leadership'], experience_years: 12, location: 'New York, NY', summary: 'Experienced leader with deep technical background.', relevance_score: 80, profile_url: '#', selected: false },
]

const SAMPLE_MATCHED: MatchedCandidate[] = [
  { rank: 1, name: 'Sarah Chen', overall_match: 92, skill_match: 95, experience_fit: 88, strengths: ['Strong React/TS skills', 'AWS experience', 'System design'], gaps: ['No Go experience'], reasoning: 'Excellent technical fit with relevant full-stack experience.', selectedForScreening: false },
  { rank: 2, name: 'James Rodriguez', overall_match: 88, skill_match: 82, experience_fit: 94, strengths: ['Platform engineering', 'Leadership', 'Scalability'], gaps: ['Limited frontend'], reasoning: 'Strong backend and infrastructure expertise.', selectedForScreening: false },
  { rank: 3, name: 'Priya Patel', overall_match: 85, skill_match: 88, experience_fit: 80, strengths: ['Full-stack', 'Docker', 'Spring Boot'], gaps: ['Fewer years', 'No cloud certifications'], reasoning: 'Solid generalist with growing expertise.', selectedForScreening: false },
]

// ══════════════════════════════════════════════════
// MAIN PAGE COMPONENT
// ══════════════════════════════════════════════════
export default function Page() {
  // ─── Navigation ───
  const [activeScreen, setActiveScreen] = useState<ScreenKey>('dashboard')
  const [sampleMode, setSampleMode] = useState(false)

  // ─── Shared Pipeline State ───
  const [roleTitle, setRoleTitle] = useState('')
  const [jobDescription, setJobDescription] = useState('')
  const [sourcedCandidates, setSourcedCandidates] = useState<SourcedCandidate[]>([])
  const [selectedCandidates, setSelectedCandidates] = useState<SourcedCandidate[]>([])
  const [matchedCandidates, setMatchedCandidates] = useState<MatchedCandidate[]>([])
  const [selectedForScreening, setSelectedForScreening] = useState<MatchedCandidate[]>([])
  const [evaluationResults, setEvaluationResults] = useState<Record<string, EvaluationResult>>({})
  const [scheduledInterviews, setScheduledInterviews] = useState<ScheduledInterview[]>([])
  const [analysisResults, setAnalysisResults] = useState<Record<string, AnalysisResult>>({})
  const [negotiationResult, setNegotiationResult] = useState<NegotiationResult | null>(null)
  const [offerResult, setOfferResult] = useState<OfferResult | null>(null)
  const [activityLog, setActivityLog] = useState<ActivityEntry[]>([])

  // ─── Loading/Error States ───
  const [loadingAgent, setLoadingAgent] = useState<string | null>(null)
  const [agentError, setAgentError] = useState<string | null>(null)
  const [activeAgentId, setActiveAgentId] = useState<string | null>(null)

  // ─── Timestamps for display ───
  const [mounted, setMounted] = useState(false)
  useEffect(() => { setMounted(true) }, [])

  // ─── Pipeline progress ───
  const completedStages = useCallback(() => {
    const s: ScreenKey[] = []
    if (sourcedCandidates.length > 0) s.push('sourcing')
    if (matchedCandidates.length > 0) s.push('matching')
    if (Object.keys(evaluationResults).length > 0) s.push('evaluation')
    if (scheduledInterviews.length > 0) s.push('scheduling')
    if (Object.keys(analysisResults).length > 0) s.push('analysis')
    if (negotiationResult) s.push('negotiation')
    if (offerResult) s.push('offers')
    return s
  }, [sourcedCandidates, matchedCandidates, evaluationResults, scheduledInterviews, analysisResults, negotiationResult, offerResult])

  const addActivity = useCallback((action: string) => {
    setActivityLog(prev => [{ action, timestamp: new Date().toISOString() }, ...prev.slice(0, 49)])
  }, [])

  // ─── Navigate helper ───
  const navigateTo = useCallback((screen: ScreenKey) => {
    setActiveScreen(screen)
    setAgentError(null)
  }, [])

  // ─── Dashboard metrics ───
  const metrics = {
    openRoles: roleTitle ? 1 : 0,
    activeCandidates: sourcedCandidates.length,
    interviewsThisWeek: scheduledInterviews.length,
    offersPending: offerResult ? 1 : 0,
  }

  // ══════════════════════════════════════════════════
  // SCREEN: Dashboard
  // ══════════════════════════════════════════════════
  function DashboardScreen() {
    const stages = completedStages()
    const pipelineProgress = (stages.length / PIPELINE_STAGES.length) * 100
    const displayLog = sampleMode && activityLog.length === 0 ? [
      { action: 'Sourced 4 candidates for Senior Software Engineer', timestamp: '2026-02-25T10:00:00Z' },
      { action: 'Matched candidates against job requirements', timestamp: '2026-02-25T09:30:00Z' },
      { action: 'Started evaluation for Sarah Chen', timestamp: '2026-02-25T09:00:00Z' },
    ] : activityLog

    return (
      <div className="space-y-6">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-2xl font-bold font-serif tracking-wide text-foreground">Recruitment Dashboard</h2>
            <p className="text-sm text-muted-foreground font-sans mt-1">Overview of your hiring pipeline</p>
          </div>
          <button onClick={() => navigateTo('sourcing')} className="flex items-center gap-2 px-6 py-2.5 rounded-md bg-primary text-primary-foreground font-sans text-sm font-medium hover:opacity-90 transition-opacity">
            <FiPlus size={16} /> Start New Requisition
          </button>
        </div>

        {/* Metric tiles */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {[
            { label: 'Open Roles', value: sampleMode ? 1 : metrics.openRoles, icon: <FiBriefcase size={20} />, color: 'text-primary' },
            { label: 'Active Candidates', value: sampleMode ? 4 : metrics.activeCandidates, icon: <FiUsers size={20} />, color: 'text-accent-foreground' },
            { label: 'Interviews This Week', value: sampleMode ? 2 : metrics.interviewsThisWeek, icon: <FiCalendar size={20} />, color: 'text-green-700' },
            { label: 'Offers Pending', value: sampleMode ? 1 : metrics.offersPending, icon: <FiFileText size={20} />, color: 'text-amber-700' },
          ].map((m) => (
            <Card key={m.label}>
              <CardContent className="p-5">
                <div className="flex items-center justify-between mb-2">
                  <span className="text-muted-foreground">{m.icon}</span>
                  <span className={`text-3xl font-bold font-serif ${m.color}`}>{m.value}</span>
                </div>
                <p className="text-sm font-sans text-muted-foreground">{m.label}</p>
              </CardContent>
            </Card>
          ))}
        </div>

        {/* Pipeline progress */}
        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="text-lg font-serif tracking-wide">Pipeline Progress</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="mb-3">
              <Progress value={sampleMode ? 43 : pipelineProgress} className="h-3" />
            </div>
            <div className="flex justify-between">
              {PIPELINE_STAGES.map((stage) => {
                const done = sampleMode ? ['sourcing', 'matching', 'evaluation'].includes(stage) : stages.includes(stage)
                return (
                  <button key={stage} onClick={() => navigateTo(stage)} className={`flex flex-col items-center gap-1 text-xs font-sans transition-colors ${done ? 'text-primary font-semibold' : 'text-muted-foreground'}`}>
                    <div className={`w-6 h-6 rounded-full flex items-center justify-center text-xs ${done ? 'bg-primary text-primary-foreground' : 'bg-muted text-muted-foreground'}`}>
                      {done ? <FiCheck size={12} /> : PIPELINE_STAGES.indexOf(stage) + 1}
                    </div>
                    <span className="capitalize">{stage}</span>
                  </button>
                )
              })}
            </div>
          </CardContent>
        </Card>

        {/* Activity Feed */}
        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="text-lg font-serif tracking-wide">Recent Activity</CardTitle>
          </CardHeader>
          <CardContent>
            {displayLog.length === 0 ? (
              <div className="text-center py-8">
                <FiActivity className="mx-auto text-muted-foreground mb-2" size={24} />
                <p className="text-sm text-muted-foreground font-sans">No activity yet. Start by sourcing candidates for a new role.</p>
              </div>
            ) : (
              <ScrollArea className="h-48">
                <div className="space-y-3 pr-4">
                  {displayLog.map((entry, idx) => (
                    <div key={idx} className="flex items-start gap-3 text-sm font-sans">
                      <div className="w-2 h-2 rounded-full bg-primary mt-1.5 flex-shrink-0" />
                      <div className="flex-1">
                        <p className="text-foreground">{entry.action}</p>
                        <p className="text-xs text-muted-foreground">{mounted ? new Date(entry.timestamp).toLocaleString() : ''}</p>
                      </div>
                    </div>
                  ))}
                </div>
              </ScrollArea>
            )}
          </CardContent>
        </Card>
      </div>
    )
  }

  // ══════════════════════════════════════════════════
  // SCREEN: Sourcing
  // ══════════════════════════════════════════════════
  function SourcingScreen() {
    const [searchSummary, setSearchSummary] = useState('')
    const [totalFound, setTotalFound] = useState('')
    const isLoading = loadingAgent === 'sourcing'
    const displayCandidates = sampleMode && sourcedCandidates.length === 0 ? SAMPLE_SOURCED : sourcedCandidates

    const handleSource = async () => {
      if (!jobDescription.trim()) { setAgentError('Please enter a job description.'); return }
      setLoadingAgent('sourcing')
      setActiveAgentId(AGENTS.SOURCING)
      setAgentError(null)
      const message = `Find candidates for the following role:\n\nTitle: ${roleTitle || 'Not specified'}\n\nJob Description:\n${jobDescription}`
      const result = await callAIAgent(message, AGENTS.SOURCING)
      setActiveAgentId(null)
      if (result.success) {
        const data = parseAgentData(result)
        const candidates = Array.isArray(data?.candidates) ? data.candidates.map((c: any) => ({ ...c, selected: false })) : []
        setSourcedCandidates(candidates)
        setSearchSummary(data?.search_summary ?? '')
        setTotalFound(data?.total_found ?? '')
        addActivity(`Sourced ${candidates.length} candidates for ${roleTitle || 'role'}`)
      } else {
        setAgentError(result.error || 'Failed to source candidates.')
      }
      setLoadingAgent(null)
    }

    const toggleCandidate = (idx: number) => {
      if (sampleMode && sourcedCandidates.length === 0) return
      setSourcedCandidates(prev => prev.map((c, i) => i === idx ? { ...c, selected: !c.selected } : c))
    }

    const proceedToMatching = () => {
      const selected = (sourcedCandidates.length > 0 ? sourcedCandidates : displayCandidates).filter(c => c.selected)
      if (selected.length === 0) { setAgentError('Please select at least one candidate.'); return }
      setSelectedCandidates(selected)
      addActivity(`Selected ${selected.length} candidates for matching`)
      navigateTo('matching')
    }

    const anySelected = (sourcedCandidates.length > 0 ? sourcedCandidates : displayCandidates).some(c => c.selected)

    return (
      <div className="flex gap-6 h-full">
        {/* Left: Input panel */}
        <div className="w-[380px] flex-shrink-0 space-y-4">
          <h2 className="text-2xl font-bold font-serif tracking-wide">Candidate Sourcing</h2>
          <p className="text-sm text-muted-foreground font-sans">Describe the role and our AI will find the best candidates.</p>

          <div className="space-y-3">
            <div>
              <label className="text-sm font-medium font-sans text-foreground block mb-1">Role Title</label>
              <input type="text" value={roleTitle} onChange={e => setRoleTitle(e.target.value)} placeholder="e.g. Senior Software Engineer" className="w-full px-3 py-2 rounded-md border border-input bg-card text-foreground text-sm font-sans focus:outline-none focus:ring-2 focus:ring-ring" />
            </div>
            <div>
              <label className="text-sm font-medium font-sans text-foreground block mb-1">Job Description</label>
              <textarea value={jobDescription} onChange={e => setJobDescription(e.target.value)} placeholder="Paste the full job description here..." rows={12} className="w-full px-3 py-2 rounded-md border border-input bg-card text-foreground text-sm font-sans focus:outline-none focus:ring-2 focus:ring-ring resize-none" />
            </div>
          </div>

          <button onClick={handleSource} disabled={isLoading} className="w-full flex items-center justify-center gap-2 px-6 py-2.5 rounded-md bg-primary text-primary-foreground font-sans text-sm font-medium hover:opacity-90 transition-opacity disabled:opacity-50">
            {isLoading ? <><FiLoader className="animate-spin" size={16} /> Sourcing...</> : <><FiSearch size={16} /> Source Candidates</>}
          </button>

          {agentError && (
            <div className="flex items-start gap-2 text-sm text-red-600 font-sans bg-red-50 p-3 rounded-md">
              <FiAlertCircle className="flex-shrink-0 mt-0.5" size={16} />
              <span>{agentError}</span>
            </div>
          )}

          {anySelected && (
            <button onClick={proceedToMatching} className="w-full flex items-center justify-center gap-2 px-6 py-2.5 rounded-md border-2 border-primary text-primary font-sans text-sm font-medium hover:bg-primary hover:text-primary-foreground transition-colors">
              Proceed to Matching <FiChevronRight size={16} />
            </button>
          )}
        </div>

        {/* Right: Results */}
        <div className="flex-1 overflow-y-auto">
          {searchSummary && <p className="text-sm text-muted-foreground font-sans mb-3">{searchSummary} {totalFound && `(${totalFound} found)`}</p>}

          {isLoading ? (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              {[1, 2, 3, 4].map(i => <SkeletonCard key={i} />)}
            </div>
          ) : displayCandidates.length === 0 ? (
            <div className="flex flex-col items-center justify-center h-64 text-center">
              <FiSearch className="text-muted-foreground mb-3" size={40} />
              <p className="text-muted-foreground font-sans text-sm">Enter a job description and click Source Candidates to begin.</p>
            </div>
          ) : (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              {displayCandidates.map((c, idx) => (
                <Card key={idx} className={`cursor-pointer transition-all ${c.selected ? 'ring-2 ring-primary shadow-md' : 'hover:shadow-md'}`} onClick={() => toggleCandidate(idx)}>
                  <CardContent className="p-4">
                    <div className="flex items-start justify-between mb-2">
                      <div className="flex items-center gap-2">
                        <div className={`w-5 h-5 rounded border flex items-center justify-center text-xs ${c.selected ? 'bg-primary text-primary-foreground border-primary' : 'border-input'}`}>
                          {c.selected && <FiCheck size={12} />}
                        </div>
                        <div>
                          <h4 className="font-semibold font-serif text-sm">{c.name}</h4>
                          <p className="text-xs text-muted-foreground font-sans">{c.title} at {c.company}</p>
                        </div>
                      </div>
                      <span className={`text-xs font-semibold px-2 py-1 rounded-full ${scoreColor(parseInt(String(c.relevance_score)) || 0)}`}>
                        {c.relevance_score}%
                      </span>
                    </div>
                    <div className="flex items-center gap-3 text-xs text-muted-foreground font-sans mb-2">
                      <span className="flex items-center gap-1"><FiMapPin size={10} />{c.location}</span>
                      <span className="flex items-center gap-1"><FiClock size={10} />{c.experience_years} yrs</span>
                    </div>
                    <div className="flex flex-wrap gap-1 mb-2">
                      {Array.isArray(c.skills) && c.skills.slice(0, 5).map((s, si) => (
                        <Badge key={si} variant="secondary" className="text-xs py-0 px-1.5">{s}</Badge>
                      ))}
                    </div>
                    <p className="text-xs text-muted-foreground font-sans line-clamp-2">{c.summary}</p>
                  </CardContent>
                </Card>
              ))}
            </div>
          )}
        </div>
      </div>
    )
  }

  // ══════════════════════════════════════════════════
  // SCREEN: Matching
  // ══════════════════════════════════════════════════
  function MatchingScreen() {
    const [expandedRow, setExpandedRow] = useState<number | null>(null)
    const isLoading = loadingAgent === 'matching'
    const displayMatched = sampleMode && matchedCandidates.length === 0 ? SAMPLE_MATCHED : matchedCandidates

    const handleMatch = async () => {
      if (selectedCandidates.length === 0 && !sampleMode) { setAgentError('No candidates selected. Go back to Sourcing first.'); return }
      setLoadingAgent('matching')
      setActiveAgentId(AGENTS.MATCHING)
      setAgentError(null)
      const candidateProfiles = (selectedCandidates.length > 0 ? selectedCandidates : SAMPLE_SOURCED.filter(c => c.selected)).map(c => `${c.name} - ${c.title} at ${c.company}, Skills: ${Array.isArray(c.skills) ? c.skills.join(', ') : ''}, Experience: ${c.experience_years} years`).join('\n')
      const message = `Match and rank these candidates against the job requirements:\n\nJob Title: ${roleTitle || 'Senior Software Engineer'}\nJob Description: ${jobDescription || 'Looking for an experienced software engineer...'}\n\nCandidates:\n${candidateProfiles}`
      const result = await callAIAgent(message, AGENTS.MATCHING)
      setActiveAgentId(null)
      if (result.success) {
        const data = parseAgentData(result)
        const ranked = Array.isArray(data?.ranked_candidates) ? data.ranked_candidates.map((c: any) => ({ ...c, selectedForScreening: false })) : []
        setMatchedCandidates(ranked)
        addActivity(`Matched ${ranked.length} candidates against job requirements`)
      } else {
        setAgentError(result.error || 'Matching failed.')
      }
      setLoadingAgent(null)
    }

    const toggleScreeningSelect = (idx: number) => {
      if (sampleMode && matchedCandidates.length === 0) return
      setMatchedCandidates(prev => prev.map((c, i) => i === idx ? { ...c, selectedForScreening: !c.selectedForScreening } : c))
    }

    const proceedToEval = () => {
      const selected = (matchedCandidates.length > 0 ? matchedCandidates : displayMatched).filter(c => c.selectedForScreening)
      if (selected.length === 0) { setAgentError('Please select at least one candidate for screening.'); return }
      setSelectedForScreening(selected)
      addActivity(`Selected ${selected.length} candidates for screening`)
      navigateTo('evaluation')
    }

    const anySelected = displayMatched.some(c => c.selectedForScreening)

    return (
      <div className="space-y-6">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-2xl font-bold font-serif tracking-wide">Candidate Matching</h2>
            <p className="text-sm text-muted-foreground font-sans mt-1">{selectedCandidates.length > 0 ? `${selectedCandidates.length} candidates from sourcing` : 'Match candidates against your job requirements'}</p>
          </div>
          <button onClick={handleMatch} disabled={isLoading} className="flex items-center gap-2 px-6 py-2.5 rounded-md bg-primary text-primary-foreground font-sans text-sm font-medium hover:opacity-90 transition-opacity disabled:opacity-50">
            {isLoading ? <><FiLoader className="animate-spin" size={16} /> Matching...</> : <><FiTarget size={16} /> Match Candidates</>}
          </button>
        </div>

        {agentError && (
          <div className="flex items-start gap-2 text-sm text-red-600 font-sans bg-red-50 p-3 rounded-md">
            <FiAlertCircle className="flex-shrink-0 mt-0.5" size={16} /><span>{agentError}</span>
          </div>
        )}

        {isLoading ? (
          <div className="space-y-3">{[1, 2, 3].map(i => <SkeletonCard key={i} />)}</div>
        ) : displayMatched.length === 0 ? (
          <div className="flex flex-col items-center justify-center h-64 text-center">
            <FiTarget className="text-muted-foreground mb-3" size={40} />
            <p className="text-muted-foreground font-sans text-sm">Click Match Candidates to rank and score them against your requirements.</p>
          </div>
        ) : (
          <>
            <div className="space-y-3">
              {displayMatched.map((c, idx) => {
                const overallPct = parseInt(String(c.overall_match)) || 0
                const skillPct = parseInt(String(c.skill_match)) || 0
                const expPct = parseInt(String(c.experience_fit)) || 0
                const isExpanded = expandedRow === idx
                return (
                  <Card key={idx} className={c.selectedForScreening ? 'ring-2 ring-primary' : ''}>
                    <CardContent className="p-4">
                      <div className="flex items-center gap-4">
                        <div className={`w-5 h-5 rounded border flex items-center justify-center text-xs cursor-pointer ${c.selectedForScreening ? 'bg-primary text-primary-foreground border-primary' : 'border-input'}`} onClick={() => toggleScreeningSelect(idx)}>
                          {c.selectedForScreening && <FiCheck size={12} />}
                        </div>
                        <div className="w-8 h-8 rounded-full bg-primary text-primary-foreground flex items-center justify-center font-serif font-bold text-sm">
                          {c.rank}
                        </div>
                        <div className="flex-1">
                          <h4 className="font-semibold font-serif text-sm">{c.name}</h4>
                        </div>
                        <div className="flex items-center gap-4 flex-shrink-0">
                          <div className="text-center w-20">
                            <span className={`text-sm font-bold px-2 py-1 rounded-full ${scoreColor(overallPct)}`}>{overallPct}%</span>
                            <p className="text-xs text-muted-foreground font-sans mt-0.5">Overall</p>
                          </div>
                          <div className="w-24 hidden md:block">
                            <ScoreBar label="Skills" score={skillPct} />
                          </div>
                          <div className="w-24 hidden md:block">
                            <ScoreBar label="Experience" score={expPct} />
                          </div>
                        </div>
                        <button onClick={() => setExpandedRow(isExpanded ? null : idx)} className="p-1 hover:bg-muted rounded">
                          {isExpanded ? <FiChevronUp size={16} /> : <FiChevronDown size={16} />}
                        </button>
                      </div>
                      {isExpanded && (
                        <div className="mt-4 pt-4 border-t border-border grid grid-cols-1 md:grid-cols-3 gap-4">
                          <div>
                            <h5 className="text-xs font-semibold text-foreground font-sans mb-1 flex items-center gap-1"><FiStar size={12} /> Strengths</h5>
                            <ul className="space-y-1">{Array.isArray(c.strengths) && c.strengths.map((s, si) => <li key={si} className="text-xs text-muted-foreground font-sans flex items-start gap-1"><FiCheck size={10} className="mt-0.5 text-green-600 flex-shrink-0" />{s}</li>)}</ul>
                          </div>
                          <div>
                            <h5 className="text-xs font-semibold text-foreground font-sans mb-1 flex items-center gap-1"><FiAlertCircle size={12} /> Gaps</h5>
                            <ul className="space-y-1">{Array.isArray(c.gaps) && c.gaps.map((g, gi) => <li key={gi} className="text-xs text-muted-foreground font-sans flex items-start gap-1"><FiX size={10} className="mt-0.5 text-amber-600 flex-shrink-0" />{g}</li>)}</ul>
                          </div>
                          <div>
                            <h5 className="text-xs font-semibold text-foreground font-sans mb-1">Reasoning</h5>
                            <p className="text-xs text-muted-foreground font-sans">{c.reasoning}</p>
                          </div>
                        </div>
                      )}
                    </CardContent>
                  </Card>
                )
              })}
            </div>
            {anySelected && (
              <div className="flex justify-end">
                <button onClick={proceedToEval} className="flex items-center gap-2 px-6 py-2.5 rounded-md border-2 border-primary text-primary font-sans text-sm font-medium hover:bg-primary hover:text-primary-foreground transition-colors">
                  Proceed to Evaluation <FiChevronRight size={16} />
                </button>
              </div>
            )}
          </>
        )}
      </div>
    )
  }

  // ══════════════════════════════════════════════════
  // SCREEN: Evaluation
  // ══════════════════════════════════════════════════
  function EvaluationScreen() {
    const [activeCandidateIdx, setActiveCandidateIdx] = useState(0)
    const [screeningInProgress, setScreeningInProgress] = useState<string | null>(null)
    const isLoading = loadingAgent === 'evaluation'
    const candidates = selectedForScreening.length > 0 ? selectedForScreening : (sampleMode ? SAMPLE_MATCHED.slice(0, 2).map(c => ({ ...c, selectedForScreening: true })) : [])
    const activeCandidate = candidates[activeCandidateIdx]

    const handleScreen = async (candidateName: string) => {
      setScreeningInProgress(candidateName)
      setLoadingAgent('evaluation')
      setActiveAgentId(AGENTS.EVALUATION)
      setAgentError(null)
      const matchInfo = candidates.find(c => c.name === candidateName)
      const message = `Evaluate candidate ${candidateName} for the role of ${roleTitle || 'Senior Software Engineer'}.\n\nCandidate profile:\n- Strengths: ${Array.isArray(matchInfo?.strengths) ? matchInfo.strengths.join(', ') : 'N/A'}\n- Gaps: ${Array.isArray(matchInfo?.gaps) ? matchInfo.gaps.join(', ') : 'N/A'}\n- Overall match: ${matchInfo?.overall_match ?? 'N/A'}%\n\nJob Description:\n${jobDescription || 'Looking for an experienced software engineer with strong technical skills.'}`
      const result = await callAIAgent(message, AGENTS.EVALUATION)
      setActiveAgentId(null)
      if (result.success) {
        const data = parseAgentData(result)
        if (data) {
          setEvaluationResults(prev => ({ ...prev, [candidateName]: data as EvaluationResult }))
          addActivity(`Completed evaluation for ${candidateName}`)
        }
      } else {
        setAgentError(result.error || 'Evaluation failed.')
      }
      setLoadingAgent(null)
      setScreeningInProgress(null)
    }

    const proceedToScheduling = () => {
      if (Object.keys(evaluationResults).length === 0) { setAgentError('Complete at least one evaluation first.'); return }
      addActivity('Approved candidates for interview scheduling')
      navigateTo('scheduling')
    }

    return (
      <div className="flex gap-6 h-full">
        {/* Left: Candidate list */}
        <div className="w-[240px] flex-shrink-0 space-y-3">
          <h3 className="text-lg font-semibold font-serif tracking-wide">Candidates</h3>
          {candidates.length === 0 ? (
            <p className="text-xs text-muted-foreground font-sans">No candidates selected. Go back to Matching.</p>
          ) : (
            candidates.map((c, idx) => {
              const evResult = evaluationResults[c.name]
              const status = screeningInProgress === c.name ? 'In Progress' : evResult ? 'Complete' : 'Pending'
              const statusColor = status === 'Complete' ? 'bg-green-100 text-green-700' : status === 'In Progress' ? 'bg-amber-100 text-amber-700' : 'bg-muted text-muted-foreground'
              return (
                <button key={idx} onClick={() => setActiveCandidateIdx(idx)} className={`w-full text-left p-3 rounded-md border transition-colors ${activeCandidateIdx === idx ? 'border-primary bg-primary/5' : 'border-border hover:bg-muted/50'}`}>
                  <div className="flex items-center justify-between">
                    <span className="font-medium font-serif text-sm">{c.name}</span>
                    <span className={`text-xs px-2 py-0.5 rounded-full font-sans ${statusColor}`}>{status}</span>
                  </div>
                </button>
              )
            })
          )}
          {Object.keys(evaluationResults).length > 0 && (
            <button onClick={proceedToScheduling} className="w-full flex items-center justify-center gap-2 px-4 py-2 rounded-md border-2 border-primary text-primary font-sans text-sm font-medium hover:bg-primary hover:text-primary-foreground transition-colors mt-4">
              Proceed to Scheduling <FiChevronRight size={14} />
            </button>
          )}
        </div>

        {/* Right: Main area */}
        <div className="flex-1 overflow-y-auto">
          {!activeCandidate ? (
            <div className="flex flex-col items-center justify-center h-64 text-center">
              <FiClipboard className="text-muted-foreground mb-3" size={40} />
              <p className="text-muted-foreground font-sans text-sm">Select candidates in Matching to begin evaluation.</p>
            </div>
          ) : evaluationResults[activeCandidate.name] ? (
            // Completed evaluation
            (() => {
              const ev = evaluationResults[activeCandidate.name]
              const scores = ev?.evaluation
              const techScore = parseInt(String(scores?.technical_score)) || 0
              const commScore = parseInt(String(scores?.communication_score)) || 0
              const expScore = parseInt(String(scores?.experience_score)) || 0
              const cultureScore = parseInt(String(scores?.culture_fit_score)) || 0
              const overallScore = parseInt(String(scores?.overall_score)) || 0
              return (
                <div className="space-y-5">
                  <div className="flex items-center justify-between">
                    <h2 className="text-xl font-bold font-serif tracking-wide">Evaluation: {ev?.candidate_name ?? activeCandidate.name}</h2>
                    <span className={`text-sm font-semibold px-3 py-1 rounded-full ${scoreColor(overallScore)}`}>
                      Overall: {overallScore}%
                    </span>
                  </div>
                  {/* Recommendation */}
                  {ev?.recommendation && (
                    <Card>
                      <CardContent className="p-4">
                        <div className="flex items-center gap-2 mb-2">
                          <FiAward className="text-primary" size={18} />
                          <h4 className="font-semibold font-serif text-sm">Recommendation</h4>
                        </div>
                        <div className="text-sm font-sans">{renderMarkdown(ev.recommendation)}</div>
                      </CardContent>
                    </Card>
                  )}
                  {/* Scores */}
                  <Card>
                    <CardContent className="p-4 space-y-3">
                      <h4 className="font-semibold font-serif text-sm mb-2">Dimension Scores</h4>
                      <ScoreBar label="Technical" score={techScore} />
                      <ScoreBar label="Communication" score={commScore} />
                      <ScoreBar label="Experience" score={expScore} />
                      <ScoreBar label="Culture Fit" score={cultureScore} />
                    </CardContent>
                  </Card>
                  {/* Strengths & Concerns */}
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <Card>
                      <CardContent className="p-4">
                        <h4 className="font-semibold font-serif text-sm mb-2 flex items-center gap-1"><FiStar size={14} className="text-green-600" /> Strengths</h4>
                        <ul className="space-y-1">{Array.isArray(ev?.strengths) && ev.strengths.map((s, i) => <li key={i} className="text-xs text-muted-foreground font-sans flex items-start gap-1"><FiCheck size={10} className="mt-0.5 text-green-600 flex-shrink-0" />{s}</li>)}</ul>
                      </CardContent>
                    </Card>
                    <Card>
                      <CardContent className="p-4">
                        <h4 className="font-semibold font-serif text-sm mb-2 flex items-center gap-1"><FiAlertCircle size={14} className="text-amber-600" /> Concerns</h4>
                        <ul className="space-y-1">{Array.isArray(ev?.concerns) && ev.concerns.map((c, i) => <li key={i} className="text-xs text-muted-foreground font-sans flex items-start gap-1"><FiAlertCircle size={10} className="mt-0.5 text-amber-600 flex-shrink-0" />{c}</li>)}</ul>
                      </CardContent>
                    </Card>
                  </div>
                  {/* Key Observations */}
                  {ev?.key_observations && (
                    <Card>
                      <CardContent className="p-4">
                        <h4 className="font-semibold font-serif text-sm mb-2">Key Observations</h4>
                        <div className="text-sm font-sans text-muted-foreground">{renderMarkdown(ev.key_observations)}</div>
                      </CardContent>
                    </Card>
                  )}
                  {/* Screening Questions */}
                  {Array.isArray(ev?.screening_questions) && ev.screening_questions.length > 0 && (
                    <Card>
                      <CardContent className="p-4">
                        <h4 className="font-semibold font-serif text-sm mb-2">Suggested Screening Questions</h4>
                        <ol className="space-y-2">{ev.screening_questions.map((q, i) => <li key={i} className="text-sm font-sans text-muted-foreground flex items-start gap-2"><span className="text-xs font-bold text-primary mt-0.5">{i + 1}.</span>{q}</li>)}</ol>
                      </CardContent>
                    </Card>
                  )}
                </div>
              )
            })()
          ) : (
            // Pending - show screen button or loading
            <div className="space-y-5">
              <h2 className="text-xl font-bold font-serif tracking-wide">Screen: {activeCandidate.name}</h2>
              <Card>
                <CardContent className="p-6 text-center">
                  {isLoading && screeningInProgress === activeCandidate.name ? (
                    <div className="space-y-3">
                      <FiLoader className="animate-spin mx-auto text-primary" size={32} />
                      <p className="text-sm text-muted-foreground font-sans">Evaluating {activeCandidate.name}...</p>
                      <div className="animate-pulse space-y-2 max-w-md mx-auto">
                        <div className="h-3 bg-muted rounded w-full" />
                        <div className="h-3 bg-muted rounded w-3/4" />
                        <div className="h-3 bg-muted rounded w-1/2" />
                      </div>
                    </div>
                  ) : (
                    <div className="space-y-3">
                      <FiUser className="mx-auto text-muted-foreground" size={32} />
                      <p className="text-sm text-muted-foreground font-sans">Ready to evaluate {activeCandidate.name}.</p>
                      <p className="text-xs text-muted-foreground font-sans">The AI will assess technical skills, communication, experience, and culture fit.</p>
                      <button onClick={() => handleScreen(activeCandidate.name)} disabled={isLoading} className="inline-flex items-center gap-2 px-6 py-2.5 rounded-md bg-primary text-primary-foreground font-sans text-sm font-medium hover:opacity-90 transition-opacity disabled:opacity-50">
                        <FiClipboard size={16} /> Start Screening
                      </button>
                    </div>
                  )}
                </CardContent>
              </Card>
              {agentError && (
                <div className="flex items-start gap-2 text-sm text-red-600 font-sans bg-red-50 p-3 rounded-md">
                  <FiAlertCircle className="flex-shrink-0 mt-0.5" size={16} /><span>{agentError}</span>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    )
  }

  // ══════════════════════════════════════════════════
  // SCREEN: Scheduling
  // ══════════════════════════════════════════════════
  function SchedulingScreen() {
    const [interviewerEmails, setInterviewerEmails] = useState<string[]>([''])
    const [dateStart, setDateStart] = useState('')
    const [dateEnd, setDateEnd] = useState('')
    const [duration, setDuration] = useState('60')
    const [candidateEmail, setCandidateEmail] = useState('')
    const [schedulingSummary, setSchedulingSummary] = useState('')
    const [emailsSent, setEmailsSent] = useState<string[]>([])
    const isLoading = loadingAgent === 'scheduling'

    const evaluatedNames = Object.keys(evaluationResults)
    const candidateNames = evaluatedNames.length > 0 ? evaluatedNames : (sampleMode ? ['Sarah Chen', 'James Rodriguez'] : [])

    const addInterviewerField = () => setInterviewerEmails(prev => [...prev, ''])
    const removeInterviewerField = (idx: number) => setInterviewerEmails(prev => prev.filter((_, i) => i !== idx))
    const updateInterviewer = (idx: number, val: string) => setInterviewerEmails(prev => prev.map((e, i) => i === idx ? val : e))

    const handleSchedule = async () => {
      if (candidateNames.length === 0) { setAgentError('No candidates to schedule. Complete evaluations first.'); return }
      setLoadingAgent('scheduling')
      setActiveAgentId(AGENTS.SCHEDULING)
      setAgentError(null)
      const interviewers = interviewerEmails.filter(e => e.trim())
      const message = `Schedule interviews for the following candidates:\n\nCandidates: ${candidateNames.join(', ')}\nCandidate Email: ${candidateEmail || 'Not provided'}\nInterviewers: ${interviewers.length > 0 ? interviewers.join(', ') : 'Not specified'}\nPreferred Date Range: ${dateStart || 'Next week'} to ${dateEnd || 'In 2 weeks'}\nDuration: ${duration} minutes\nRole: ${roleTitle || 'Senior Software Engineer'}`
      const result = await callAIAgent(message, AGENTS.SCHEDULING)
      setActiveAgentId(null)
      if (result.success) {
        const data = parseAgentData(result)
        const interviews = Array.isArray(data?.scheduled_interviews) ? data.scheduled_interviews : []
        setScheduledInterviews(interviews)
        setSchedulingSummary(data?.scheduling_summary ?? '')
        setEmailsSent(Array.isArray(data?.emails_sent) ? data.emails_sent : [])
        addActivity(`Scheduled ${interviews.length} interviews`)
      } else {
        setAgentError(result.error || 'Scheduling failed.')
      }
      setLoadingAgent(null)
    }

    return (
      <div className="flex gap-6 h-full">
        {/* Left: Form */}
        <div className="w-[360px] flex-shrink-0 space-y-4">
          <h2 className="text-2xl font-bold font-serif tracking-wide">Interview Scheduling</h2>
          <p className="text-sm text-muted-foreground font-sans">Configure interview details and let AI handle the scheduling.</p>

          <div className="space-y-3">
            <div>
              <label className="text-sm font-medium font-sans text-foreground block mb-1">Candidates</label>
              <div className="flex flex-wrap gap-1">
                {candidateNames.map((name, i) => (
                  <Badge key={i} variant="secondary" className="text-xs">{name}</Badge>
                ))}
              </div>
            </div>

            <div>
              <label className="text-sm font-medium font-sans text-foreground block mb-1">Candidate Email</label>
              <input type="email" value={candidateEmail} onChange={e => setCandidateEmail(e.target.value)} placeholder="candidate@email.com" className="w-full px-3 py-2 rounded-md border border-input bg-card text-foreground text-sm font-sans focus:outline-none focus:ring-2 focus:ring-ring" />
            </div>

            <div>
              <label className="text-sm font-medium font-sans text-foreground block mb-1">Interviewer Emails</label>
              {interviewerEmails.map((email, idx) => (
                <div key={idx} className="flex gap-2 mb-2">
                  <input type="email" value={email} onChange={e => updateInterviewer(idx, e.target.value)} placeholder="interviewer@company.com" className="flex-1 px-3 py-2 rounded-md border border-input bg-card text-foreground text-sm font-sans focus:outline-none focus:ring-2 focus:ring-ring" />
                  {interviewerEmails.length > 1 && (
                    <button onClick={() => removeInterviewerField(idx)} className="p-2 text-muted-foreground hover:text-red-600"><FiX size={14} /></button>
                  )}
                </div>
              ))}
              <button onClick={addInterviewerField} className="text-xs text-primary font-sans flex items-center gap-1 hover:underline"><FiPlus size={12} /> Add Interviewer</button>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="text-sm font-medium font-sans text-foreground block mb-1">Start Date</label>
                <input type="date" value={dateStart} onChange={e => setDateStart(e.target.value)} className="w-full px-3 py-2 rounded-md border border-input bg-card text-foreground text-sm font-sans focus:outline-none focus:ring-2 focus:ring-ring" />
              </div>
              <div>
                <label className="text-sm font-medium font-sans text-foreground block mb-1">End Date</label>
                <input type="date" value={dateEnd} onChange={e => setDateEnd(e.target.value)} className="w-full px-3 py-2 rounded-md border border-input bg-card text-foreground text-sm font-sans focus:outline-none focus:ring-2 focus:ring-ring" />
              </div>
            </div>

            <div>
              <label className="text-sm font-medium font-sans text-foreground block mb-1">Duration</label>
              <select value={duration} onChange={e => setDuration(e.target.value)} className="w-full px-3 py-2 rounded-md border border-input bg-card text-foreground text-sm font-sans focus:outline-none focus:ring-2 focus:ring-ring">
                <option value="30">30 minutes</option>
                <option value="45">45 minutes</option>
                <option value="60">60 minutes</option>
                <option value="90">90 minutes</option>
              </select>
            </div>
          </div>

          <button onClick={handleSchedule} disabled={isLoading} className="w-full flex items-center justify-center gap-2 px-6 py-2.5 rounded-md bg-primary text-primary-foreground font-sans text-sm font-medium hover:opacity-90 transition-opacity disabled:opacity-50">
            {isLoading ? <><FiLoader className="animate-spin" size={16} /> Scheduling...</> : <><FiCalendar size={16} /> Schedule Interviews</>}
          </button>

          {agentError && (
            <div className="flex items-start gap-2 text-sm text-red-600 font-sans bg-red-50 p-3 rounded-md">
              <FiAlertCircle className="flex-shrink-0 mt-0.5" size={16} /><span>{agentError}</span>
            </div>
          )}
        </div>

        {/* Right: Results */}
        <div className="flex-1 overflow-y-auto space-y-4">
          {isLoading ? (
            <div className="space-y-3">{[1, 2].map(i => <SkeletonCard key={i} />)}</div>
          ) : scheduledInterviews.length === 0 ? (
            <div className="flex flex-col items-center justify-center h-64 text-center">
              <FiCalendar className="text-muted-foreground mb-3" size={40} />
              <p className="text-muted-foreground font-sans text-sm">Configure the interview details and click Schedule Interviews.</p>
            </div>
          ) : (
            <>
              {schedulingSummary && (
                <Card>
                  <CardContent className="p-4">
                    <div className="text-sm font-sans text-muted-foreground">{renderMarkdown(schedulingSummary)}</div>
                  </CardContent>
                </Card>
              )}
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                {scheduledInterviews.map((interview, idx) => (
                  <Card key={idx}>
                    <CardContent className="p-4 space-y-3">
                      <div className="flex items-center justify-between">
                        <h4 className="font-semibold font-serif text-sm">{interview.candidate_name}</h4>
                        <Badge variant={interview.status === 'confirmed' || interview.status === 'scheduled' ? 'default' : 'secondary'} className="text-xs">
                          {interview.status}
                        </Badge>
                      </div>
                      <div className="space-y-1 text-xs font-sans text-muted-foreground">
                        <p className="flex items-center gap-2"><FiCalendar size={12} /> {interview.interview_date} at {interview.interview_time}</p>
                        <p className="flex items-center gap-2"><FiClock size={12} /> {interview.duration}</p>
                        {Array.isArray(interview.interviewers) && interview.interviewers.length > 0 && (
                          <p className="flex items-center gap-2"><FiUsers size={12} /> {interview.interviewers.join(', ')}</p>
                        )}
                        {interview.meeting_link && (
                          <a href={interview.meeting_link} target="_blank" rel="noopener noreferrer" className="text-primary hover:underline flex items-center gap-1">Meeting Link <FiChevronRight size={10} /></a>
                        )}
                      </div>
                    </CardContent>
                  </Card>
                ))}
              </div>
              {emailsSent.length > 0 && (
                <Card>
                  <CardContent className="p-4">
                    <h4 className="font-semibold font-serif text-sm mb-2 flex items-center gap-1"><FiMail size={14} /> Emails Sent</h4>
                    <ul className="space-y-1">{emailsSent.map((e, i) => <li key={i} className="text-xs text-muted-foreground font-sans flex items-center gap-1"><FiCheck size={10} className="text-green-600" />{e}</li>)}</ul>
                  </CardContent>
                </Card>
              )}
              <div className="flex justify-end">
                <button onClick={() => { addActivity('Moved to interview analysis'); navigateTo('analysis') }} className="flex items-center gap-2 px-6 py-2.5 rounded-md border-2 border-primary text-primary font-sans text-sm font-medium hover:bg-primary hover:text-primary-foreground transition-colors">
                  Proceed to Analysis <FiChevronRight size={16} />
                </button>
              </div>
            </>
          )}
        </div>
      </div>
    )
  }

  // ══════════════════════════════════════════════════
  // SCREEN: Analysis
  // ══════════════════════════════════════════════════
  function AnalysisScreen() {
    const [selectedCandidate, setSelectedCandidate] = useState('')
    const [transcript, setTranscript] = useState('')
    const isLoading = loadingAgent === 'analysis'

    const candidateNames = scheduledInterviews.length > 0
      ? scheduledInterviews.map(i => i.candidate_name)
      : Object.keys(evaluationResults).length > 0
        ? Object.keys(evaluationResults)
        : (sampleMode ? ['Sarah Chen', 'James Rodriguez'] : [])
    const uniqueNames = Array.from(new Set(candidateNames))

    const handleAnalyze = async () => {
      if (!selectedCandidate) { setAgentError('Please select a candidate.'); return }
      if (!transcript.trim()) { setAgentError('Please enter interview transcript or notes.'); return }
      setLoadingAgent('analysis')
      setActiveAgentId(AGENTS.ANALYSIS)
      setAgentError(null)
      const message = `Analyze the interview for ${selectedCandidate} for the role of ${roleTitle || 'Senior Software Engineer'}.\n\nInterview Transcript/Notes:\n${transcript}`
      const result = await callAIAgent(message, AGENTS.ANALYSIS)
      setActiveAgentId(null)
      if (result.success) {
        const data = parseAgentData(result)
        if (data) {
          setAnalysisResults(prev => ({ ...prev, [selectedCandidate]: data as AnalysisResult }))
          addActivity(`Completed interview analysis for ${selectedCandidate}`)
        }
      } else {
        setAgentError(result.error || 'Analysis failed.')
      }
      setLoadingAgent(null)
    }

    const currentAnalysis = selectedCandidate ? analysisResults[selectedCandidate] : null

    return (
      <div className="space-y-6">
        <h2 className="text-2xl font-bold font-serif tracking-wide">Interview Analysis</h2>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {/* Left: Input */}
          <div className="space-y-4">
            <div>
              <label className="text-sm font-medium font-sans text-foreground block mb-1">Select Candidate</label>
              <select value={selectedCandidate} onChange={e => setSelectedCandidate(e.target.value)} className="w-full px-3 py-2 rounded-md border border-input bg-card text-foreground text-sm font-sans focus:outline-none focus:ring-2 focus:ring-ring">
                <option value="">-- Choose candidate --</option>
                {uniqueNames.map((name, i) => (
                  <option key={i} value={name}>{name} {analysisResults[name] ? '(Analyzed)' : ''}</option>
                ))}
              </select>
            </div>

            <div>
              <label className="text-sm font-medium font-sans text-foreground block mb-1">Interview Transcript / Notes</label>
              <textarea value={transcript} onChange={e => setTranscript(e.target.value)} placeholder="Paste the interview transcript or your notes here..." rows={14} className="w-full px-3 py-2 rounded-md border border-input bg-card text-foreground text-sm font-sans focus:outline-none focus:ring-2 focus:ring-ring resize-none" />
            </div>

            <button onClick={handleAnalyze} disabled={isLoading} className="w-full flex items-center justify-center gap-2 px-6 py-2.5 rounded-md bg-primary text-primary-foreground font-sans text-sm font-medium hover:opacity-90 transition-opacity disabled:opacity-50">
              {isLoading ? <><FiLoader className="animate-spin" size={16} /> Analyzing...</> : <><FiBarChart2 size={16} /> Analyze Interview</>}
            </button>

            {agentError && (
              <div className="flex items-start gap-2 text-sm text-red-600 font-sans bg-red-50 p-3 rounded-md">
                <FiAlertCircle className="flex-shrink-0 mt-0.5" size={16} /><span>{agentError}</span>
              </div>
            )}
          </div>

          {/* Right: Results */}
          <div className="overflow-y-auto">
            {isLoading ? (
              <div className="space-y-3"><SkeletonCard /><SkeletonCard /></div>
            ) : !currentAnalysis ? (
              <div className="flex flex-col items-center justify-center h-64 text-center">
                <FiBarChart2 className="text-muted-foreground mb-3" size={40} />
                <p className="text-muted-foreground font-sans text-sm">Select a candidate and enter transcript to analyze the interview.</p>
              </div>
            ) : (
              <div className="space-y-4">
                <div className="flex items-center justify-between">
                  <h3 className="text-lg font-bold font-serif">{currentAnalysis?.candidate_name ?? selectedCandidate}</h3>
                  <span className={`text-sm font-semibold px-3 py-1 rounded-full ${currentAnalysis?.overall_recommendation?.toLowerCase().includes('hire') || currentAnalysis?.overall_recommendation?.toLowerCase().includes('yes') ? 'bg-green-100 text-green-700' : 'bg-amber-100 text-amber-700'}`}>
                    {currentAnalysis?.overall_recommendation ?? 'Pending'}
                  </span>
                </div>

                {/* Dimension scores */}
                <Card>
                  <CardContent className="p-4 space-y-3">
                    <h4 className="font-semibold font-serif text-sm mb-1">Dimension Scores</h4>
                    {Array.isArray(currentAnalysis?.dimensions) && currentAnalysis.dimensions.map((d, i) => (
                      <div key={i} className="space-y-1">
                        <ScoreBar label={d.dimension} score={parseInt(String(d.score)) || 0} />
                        <p className="text-xs text-muted-foreground font-sans pl-1">{d.evidence}</p>
                      </div>
                    ))}
                  </CardContent>
                </Card>

                {/* Hiring confidence */}
                {currentAnalysis?.hiring_confidence && (
                  <Card>
                    <CardContent className="p-4">
                      <div className="flex items-center gap-2">
                        <FiTrendingUp className="text-primary" size={16} />
                        <span className="text-sm font-semibold font-serif">Hiring Confidence:</span>
                        <Badge variant="default" className="text-xs">{currentAnalysis.hiring_confidence}</Badge>
                      </div>
                    </CardContent>
                  </Card>
                )}

                {/* Strengths & Concerns */}
                <div className="grid grid-cols-2 gap-3">
                  <Card>
                    <CardContent className="p-4">
                      <h4 className="font-semibold font-serif text-xs mb-2 flex items-center gap-1"><FiStar size={12} className="text-green-600" /> Strengths</h4>
                      <ul className="space-y-1">{Array.isArray(currentAnalysis?.strengths) && currentAnalysis.strengths.map((s, i) => <li key={i} className="text-xs text-muted-foreground font-sans">{s}</li>)}</ul>
                    </CardContent>
                  </Card>
                  <Card>
                    <CardContent className="p-4">
                      <h4 className="font-semibold font-serif text-xs mb-2 flex items-center gap-1"><FiAlertCircle size={12} className="text-amber-600" /> Concerns</h4>
                      <ul className="space-y-1">{Array.isArray(currentAnalysis?.concerns) && currentAnalysis.concerns.map((c, i) => <li key={i} className="text-xs text-muted-foreground font-sans">{c}</li>)}</ul>
                    </CardContent>
                  </Card>
                </div>

                {/* Justification */}
                {currentAnalysis?.justification && (
                  <Card>
                    <CardContent className="p-4">
                      <h4 className="font-semibold font-serif text-sm mb-2">Justification</h4>
                      <div className="text-sm font-sans text-muted-foreground">{renderMarkdown(currentAnalysis.justification)}</div>
                    </CardContent>
                  </Card>
                )}

                <div className="flex justify-end">
                  <button onClick={() => { addActivity('Moved to compensation negotiation'); navigateTo('negotiation') }} className="flex items-center gap-2 px-6 py-2.5 rounded-md border-2 border-primary text-primary font-sans text-sm font-medium hover:bg-primary hover:text-primary-foreground transition-colors">
                    Proceed to Negotiation <FiChevronRight size={16} />
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    )
  }

  // ══════════════════════════════════════════════════
  // SCREEN: Negotiation
  // ══════════════════════════════════════════════════
  function NegotiationScreen() {
    const [negRole, setNegRole] = useState(roleTitle || '')
    const [negLocation, setNegLocation] = useState('')
    const [salaryMin, setSalaryMin] = useState('')
    const [salaryMax, setSalaryMax] = useState('')
    const [candidateExpectations, setCandidateExpectations] = useState('')
    const [selectedBenefits, setSelectedBenefits] = useState<string[]>([])
    const isLoading = loadingAgent === 'negotiation'

    const benefitsOptions = ['Health Insurance', 'Dental', 'Vision', '401k Match', 'Stock Options', 'PTO', 'Remote Work', 'Signing Bonus']

    const toggleBenefit = (b: string) => {
      setSelectedBenefits(prev => prev.includes(b) ? prev.filter(x => x !== b) : [...prev, b])
    }

    const handleNegotiate = async () => {
      setLoadingAgent('negotiation')
      setActiveAgentId(AGENTS.NEGOTIATION)
      setAgentError(null)
      const message = `Provide compensation analysis and negotiation strategy for:\n\nRole: ${negRole || roleTitle || 'Senior Software Engineer'}\nLocation: ${negLocation || 'San Francisco, CA'}\nBudget Range: ${salaryMin || '120000'} - ${salaryMax || '180000'}\nCandidate Expectations: ${candidateExpectations || 'Not specified'}\nBenefits to consider: ${selectedBenefits.length > 0 ? selectedBenefits.join(', ') : 'Standard package'}`
      const result = await callAIAgent(message, AGENTS.NEGOTIATION)
      setActiveAgentId(null)
      if (result.success) {
        const data = parseAgentData(result)
        if (data) {
          setNegotiationResult(data as NegotiationResult)
          addActivity('Completed compensation analysis')
        }
      } else {
        setAgentError(result.error || 'Negotiation analysis failed.')
      }
      setLoadingAgent(null)
    }

    return (
      <div className="flex gap-6 h-full">
        {/* Left: Config */}
        <div className="w-[340px] flex-shrink-0 space-y-4">
          <h2 className="text-2xl font-bold font-serif tracking-wide">Compensation Negotiation</h2>
          <p className="text-sm text-muted-foreground font-sans">Configure parameters for market analysis and offer strategy.</p>

          <div className="space-y-3">
            <div>
              <label className="text-sm font-medium font-sans text-foreground block mb-1">Role Title</label>
              <input type="text" value={negRole} onChange={e => setNegRole(e.target.value)} placeholder="Senior Software Engineer" className="w-full px-3 py-2 rounded-md border border-input bg-card text-foreground text-sm font-sans focus:outline-none focus:ring-2 focus:ring-ring" />
            </div>
            <div>
              <label className="text-sm font-medium font-sans text-foreground block mb-1">Location</label>
              <input type="text" value={negLocation} onChange={e => setNegLocation(e.target.value)} placeholder="San Francisco, CA" className="w-full px-3 py-2 rounded-md border border-input bg-card text-foreground text-sm font-sans focus:outline-none focus:ring-2 focus:ring-ring" />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="text-sm font-medium font-sans text-foreground block mb-1">Min Salary ($)</label>
                <input type="number" value={salaryMin} onChange={e => setSalaryMin(e.target.value)} placeholder="120000" className="w-full px-3 py-2 rounded-md border border-input bg-card text-foreground text-sm font-sans focus:outline-none focus:ring-2 focus:ring-ring" />
              </div>
              <div>
                <label className="text-sm font-medium font-sans text-foreground block mb-1">Max Salary ($)</label>
                <input type="number" value={salaryMax} onChange={e => setSalaryMax(e.target.value)} placeholder="180000" className="w-full px-3 py-2 rounded-md border border-input bg-card text-foreground text-sm font-sans focus:outline-none focus:ring-2 focus:ring-ring" />
              </div>
            </div>
            <div>
              <label className="text-sm font-medium font-sans text-foreground block mb-1">Candidate Expectations</label>
              <textarea value={candidateExpectations} onChange={e => setCandidateExpectations(e.target.value)} placeholder="What the candidate has expressed about compensation..." rows={3} className="w-full px-3 py-2 rounded-md border border-input bg-card text-foreground text-sm font-sans focus:outline-none focus:ring-2 focus:ring-ring resize-none" />
            </div>
            <div>
              <label className="text-sm font-medium font-sans text-foreground block mb-1">Benefits</label>
              <div className="grid grid-cols-2 gap-2">
                {benefitsOptions.map(b => (
                  <button key={b} onClick={() => toggleBenefit(b)} className={`text-xs font-sans px-3 py-1.5 rounded-md border transition-colors ${selectedBenefits.includes(b) ? 'bg-primary text-primary-foreground border-primary' : 'border-input hover:bg-muted'}`}>
                    {b}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <button onClick={handleNegotiate} disabled={isLoading} className="w-full flex items-center justify-center gap-2 px-6 py-2.5 rounded-md bg-primary text-primary-foreground font-sans text-sm font-medium hover:opacity-90 transition-opacity disabled:opacity-50">
            {isLoading ? <><FiLoader className="animate-spin" size={16} /> Analyzing...</> : <><FiDollarSign size={16} /> Analyze Compensation</>}
          </button>

          {agentError && (
            <div className="flex items-start gap-2 text-sm text-red-600 font-sans bg-red-50 p-3 rounded-md">
              <FiAlertCircle className="flex-shrink-0 mt-0.5" size={16} /><span>{agentError}</span>
            </div>
          )}
        </div>

        {/* Right: Results */}
        <div className="flex-1 overflow-y-auto space-y-4">
          {isLoading ? (
            <div className="space-y-3"><SkeletonCard /><SkeletonCard /><SkeletonCard /></div>
          ) : !negotiationResult ? (
            <div className="flex flex-col items-center justify-center h-64 text-center">
              <FiDollarSign className="text-muted-foreground mb-3" size={40} />
              <p className="text-muted-foreground font-sans text-sm">Configure compensation parameters and run analysis.</p>
            </div>
          ) : (
            <>
              {/* Analysis Summary */}
              {negotiationResult?.analysis_summary && (
                <Card>
                  <CardContent className="p-4">
                    <h4 className="font-semibold font-serif text-sm mb-2">Analysis Summary</h4>
                    <div className="text-sm font-sans text-muted-foreground">{renderMarkdown(negotiationResult.analysis_summary)}</div>
                  </CardContent>
                </Card>
              )}

              {/* Market Benchmarks */}
              {negotiationResult?.market_benchmarks && (
                <Card>
                  <CardHeader className="pb-2">
                    <CardTitle className="text-sm font-serif flex items-center gap-2"><FiTrendingUp size={16} className="text-primary" /> Market Benchmarks</CardTitle>
                  </CardHeader>
                  <CardContent className="p-4 pt-0">
                    <div className="grid grid-cols-2 gap-3 text-sm font-sans">
                      <div><span className="text-muted-foreground">Role:</span> <span className="font-medium">{negotiationResult.market_benchmarks?.role ?? ''}</span></div>
                      <div><span className="text-muted-foreground">Location:</span> <span className="font-medium">{negotiationResult.market_benchmarks?.location ?? ''}</span></div>
                      <div><span className="text-muted-foreground">Median Salary:</span> <span className="font-bold text-primary">{negotiationResult.market_benchmarks?.median_salary ?? ''}</span></div>
                      <div><span className="text-muted-foreground">Range:</span> <span className="font-medium">{negotiationResult.market_benchmarks?.salary_range ?? ''}</span></div>
                    </div>
                    {Array.isArray(negotiationResult.market_benchmarks?.data_sources) && negotiationResult.market_benchmarks.data_sources.length > 0 && (
                      <div className="mt-2 flex flex-wrap gap-1">{negotiationResult.market_benchmarks.data_sources.map((s, i) => <Badge key={i} variant="secondary" className="text-xs">{s}</Badge>)}</div>
                    )}
                  </CardContent>
                </Card>
              )}

              {/* Recommended Offer */}
              {negotiationResult?.recommended_offer && (
                <Card className="border-primary/30">
                  <CardHeader className="pb-2">
                    <CardTitle className="text-sm font-serif flex items-center gap-2"><FiAward size={16} className="text-primary" /> Recommended Offer</CardTitle>
                  </CardHeader>
                  <CardContent className="p-4 pt-0">
                    <div className="grid grid-cols-2 gap-3 text-sm font-sans mb-3">
                      <div><span className="text-muted-foreground">Base Salary:</span> <span className="font-bold text-lg text-primary">{negotiationResult.recommended_offer?.base_salary ?? ''}</span></div>
                      <div><span className="text-muted-foreground">Total Comp:</span> <span className="font-bold text-lg">{negotiationResult.recommended_offer?.total_compensation ?? ''}</span></div>
                    </div>
                    {negotiationResult.recommended_offer?.reasoning && (
                      <div className="text-sm font-sans text-muted-foreground">{renderMarkdown(negotiationResult.recommended_offer.reasoning)}</div>
                    )}
                  </CardContent>
                </Card>
              )}

              {/* Strategy & Talking Points */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {Array.isArray(negotiationResult?.negotiation_strategy) && negotiationResult.negotiation_strategy.length > 0 && (
                  <Card>
                    <CardContent className="p-4">
                      <h4 className="font-semibold font-serif text-sm mb-2">Negotiation Strategy</h4>
                      <ol className="space-y-2">{negotiationResult.negotiation_strategy.map((s, i) => <li key={i} className="text-xs text-muted-foreground font-sans flex items-start gap-2"><span className="text-xs font-bold text-primary mt-0.5">{i + 1}.</span>{s}</li>)}</ol>
                    </CardContent>
                  </Card>
                )}
                {Array.isArray(negotiationResult?.talking_points) && negotiationResult.talking_points.length > 0 && (
                  <Card>
                    <CardContent className="p-4">
                      <h4 className="font-semibold font-serif text-sm mb-2">Talking Points</h4>
                      <ul className="space-y-1">{negotiationResult.talking_points.map((t, i) => <li key={i} className="text-xs text-muted-foreground font-sans flex items-start gap-1"><FiChevronRight size={10} className="mt-0.5 text-primary flex-shrink-0" />{t}</li>)}</ul>
                    </CardContent>
                  </Card>
                )}
              </div>

              {/* Benefits to highlight */}
              {Array.isArray(negotiationResult?.benefits_to_highlight) && negotiationResult.benefits_to_highlight.length > 0 && (
                <Card>
                  <CardContent className="p-4">
                    <h4 className="font-semibold font-serif text-sm mb-2">Benefits to Highlight</h4>
                    <div className="flex flex-wrap gap-2">{negotiationResult.benefits_to_highlight.map((b, i) => <Badge key={i} variant="secondary" className="text-xs">{b}</Badge>)}</div>
                  </CardContent>
                </Card>
              )}

              <div className="flex justify-end">
                <button onClick={() => { addActivity('Finalized compensation, moving to offer generation'); navigateTo('offers') }} className="flex items-center gap-2 px-6 py-2.5 rounded-md border-2 border-primary text-primary font-sans text-sm font-medium hover:bg-primary hover:text-primary-foreground transition-colors">
                  Finalize & Generate Offer <FiChevronRight size={16} />
                </button>
              </div>
            </>
          )}
        </div>
      </div>
    )
  }

  // ══════════════════════════════════════════════════
  // SCREEN: Offers
  // ══════════════════════════════════════════════════
  function OffersScreen() {
    const topCandidate = Object.keys(evaluationResults)[0] || Object.keys(analysisResults)[0] || (sampleMode ? 'Sarah Chen' : '')
    const [offerForm, setOfferForm] = useState({
      candidateName: topCandidate,
      candidateEmail: '',
      roleTitle: roleTitle || '',
      salary: negotiationResult?.recommended_offer?.base_salary ?? '',
      bonus: '',
      equity: '',
      benefits: Array.isArray(negotiationResult?.benefits_to_highlight) ? negotiationResult.benefits_to_highlight.join(', ') : '',
      startDate: '',
    })
    const [editMode, setEditMode] = useState(true)
    const [sendConfirm, setSendConfirm] = useState(false)
    const [sendStatus, setSendStatus] = useState('')
    const isLoading = loadingAgent === 'offer'

    const handleGenerate = async () => {
      if (!offerForm.candidateName.trim()) { setAgentError('Please enter the candidate name.'); return }
      setLoadingAgent('offer')
      setActiveAgentId(AGENTS.OFFER)
      setAgentError(null)
      const message = `Generate an offer letter for:\n\nCandidate: ${offerForm.candidateName}\nCandidate Email: ${offerForm.candidateEmail || 'Not provided'}\nRole: ${offerForm.roleTitle || roleTitle || 'Senior Software Engineer'}\nBase Salary: ${offerForm.salary || 'To be determined'}\nBonus: ${offerForm.bonus || 'Standard'}\nEquity: ${offerForm.equity || 'Standard RSU package'}\nBenefits: ${offerForm.benefits || 'Full benefits package'}\nStart Date: ${offerForm.startDate || 'To be determined'}`
      const result = await callAIAgent(message, AGENTS.OFFER)
      setActiveAgentId(null)
      if (result.success) {
        const data = parseAgentData(result)
        if (data) {
          setOfferResult(data as OfferResult)
          setEditMode(false)
          addActivity(`Generated offer letter for ${offerForm.candidateName}`)
        }
      } else {
        setAgentError(result.error || 'Offer generation failed.')
      }
      setLoadingAgent(null)
    }

    const handleSend = async () => {
      setSendStatus('Sending...')
      setSendConfirm(false)
      // The offer generation agent with Gmail tool already handles sending
      const message = `Send the offer letter to ${offerForm.candidateEmail || offerForm.candidateName} for the ${offerForm.roleTitle || 'Senior Software Engineer'} position. The offer details: salary ${offerForm.salary}, bonus ${offerForm.bonus}, equity ${offerForm.equity}, benefits ${offerForm.benefits}, start date ${offerForm.startDate}.`
      setActiveAgentId(AGENTS.OFFER)
      const result = await callAIAgent(message, AGENTS.OFFER)
      setActiveAgentId(null)
      if (result.success) {
        setSendStatus('Offer sent successfully!')
        addActivity(`Sent offer to ${offerForm.candidateName}`)
      } else {
        setSendStatus('Failed to send. Please try again.')
      }
    }

    return (
      <div className="flex gap-6 h-full">
        {/* Left: Form */}
        <div className="w-[360px] flex-shrink-0 space-y-4">
          <h2 className="text-2xl font-bold font-serif tracking-wide">Offer Generation</h2>
          <p className="text-sm text-muted-foreground font-sans">Create and send a formal offer letter.</p>

          <div className="space-y-3">
            <div>
              <label className="text-sm font-medium font-sans text-foreground block mb-1">Candidate Name *</label>
              <input type="text" value={offerForm.candidateName} onChange={e => setOfferForm(prev => ({ ...prev, candidateName: e.target.value }))} disabled={!editMode} className="w-full px-3 py-2 rounded-md border border-input bg-card text-foreground text-sm font-sans focus:outline-none focus:ring-2 focus:ring-ring disabled:opacity-60" />
            </div>
            <div>
              <label className="text-sm font-medium font-sans text-foreground block mb-1">Candidate Email</label>
              <input type="email" value={offerForm.candidateEmail} onChange={e => setOfferForm(prev => ({ ...prev, candidateEmail: e.target.value }))} disabled={!editMode} placeholder="candidate@email.com" className="w-full px-3 py-2 rounded-md border border-input bg-card text-foreground text-sm font-sans focus:outline-none focus:ring-2 focus:ring-ring disabled:opacity-60" />
            </div>
            <div>
              <label className="text-sm font-medium font-sans text-foreground block mb-1">Role Title</label>
              <input type="text" value={offerForm.roleTitle} onChange={e => setOfferForm(prev => ({ ...prev, roleTitle: e.target.value }))} disabled={!editMode} className="w-full px-3 py-2 rounded-md border border-input bg-card text-foreground text-sm font-sans focus:outline-none focus:ring-2 focus:ring-ring disabled:opacity-60" />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="text-sm font-medium font-sans text-foreground block mb-1">Base Salary</label>
                <input type="text" value={offerForm.salary} onChange={e => setOfferForm(prev => ({ ...prev, salary: e.target.value }))} disabled={!editMode} placeholder="$150,000" className="w-full px-3 py-2 rounded-md border border-input bg-card text-foreground text-sm font-sans focus:outline-none focus:ring-2 focus:ring-ring disabled:opacity-60" />
              </div>
              <div>
                <label className="text-sm font-medium font-sans text-foreground block mb-1">Bonus</label>
                <input type="text" value={offerForm.bonus} onChange={e => setOfferForm(prev => ({ ...prev, bonus: e.target.value }))} disabled={!editMode} placeholder="15%" className="w-full px-3 py-2 rounded-md border border-input bg-card text-foreground text-sm font-sans focus:outline-none focus:ring-2 focus:ring-ring disabled:opacity-60" />
              </div>
            </div>
            <div>
              <label className="text-sm font-medium font-sans text-foreground block mb-1">Equity</label>
              <input type="text" value={offerForm.equity} onChange={e => setOfferForm(prev => ({ ...prev, equity: e.target.value }))} disabled={!editMode} placeholder="50,000 RSUs over 4 years" className="w-full px-3 py-2 rounded-md border border-input bg-card text-foreground text-sm font-sans focus:outline-none focus:ring-2 focus:ring-ring disabled:opacity-60" />
            </div>
            <div>
              <label className="text-sm font-medium font-sans text-foreground block mb-1">Benefits</label>
              <input type="text" value={offerForm.benefits} onChange={e => setOfferForm(prev => ({ ...prev, benefits: e.target.value }))} disabled={!editMode} placeholder="Health, Dental, Vision, 401k, PTO" className="w-full px-3 py-2 rounded-md border border-input bg-card text-foreground text-sm font-sans focus:outline-none focus:ring-2 focus:ring-ring disabled:opacity-60" />
            </div>
            <div>
              <label className="text-sm font-medium font-sans text-foreground block mb-1">Start Date</label>
              <input type="date" value={offerForm.startDate} onChange={e => setOfferForm(prev => ({ ...prev, startDate: e.target.value }))} disabled={!editMode} className="w-full px-3 py-2 rounded-md border border-input bg-card text-foreground text-sm font-sans focus:outline-none focus:ring-2 focus:ring-ring disabled:opacity-60" />
            </div>
          </div>

          {editMode ? (
            <button onClick={handleGenerate} disabled={isLoading} className="w-full flex items-center justify-center gap-2 px-6 py-2.5 rounded-md bg-primary text-primary-foreground font-sans text-sm font-medium hover:opacity-90 transition-opacity disabled:opacity-50">
              {isLoading ? <><FiLoader className="animate-spin" size={16} /> Generating...</> : <><FiFileText size={16} /> Generate Offer</>}
            </button>
          ) : (
            <button onClick={() => setEditMode(true)} className="w-full flex items-center justify-center gap-2 px-6 py-2.5 rounded-md border-2 border-primary text-primary font-sans text-sm font-medium hover:bg-primary hover:text-primary-foreground transition-colors">
              <FiEdit size={16} /> Edit Details
            </button>
          )}

          {agentError && (
            <div className="flex items-start gap-2 text-sm text-red-600 font-sans bg-red-50 p-3 rounded-md">
              <FiAlertCircle className="flex-shrink-0 mt-0.5" size={16} /><span>{agentError}</span>
            </div>
          )}
        </div>

        {/* Right: Offer preview */}
        <div className="flex-1 overflow-y-auto space-y-4">
          {isLoading ? (
            <div className="space-y-3"><SkeletonCard /><SkeletonCard /></div>
          ) : !offerResult ? (
            <div className="flex flex-col items-center justify-center h-64 text-center">
              <FiFileText className="text-muted-foreground mb-3" size={40} />
              <p className="text-muted-foreground font-sans text-sm">Fill in the offer details and click Generate Offer.</p>
            </div>
          ) : (
            <>
              {/* Offer Letter Preview */}
              <Card className="border-primary/20">
                <CardHeader className="pb-3">
                  <div className="flex items-center justify-between">
                    <CardTitle className="text-lg font-serif tracking-wide">Offer Letter</CardTitle>
                    <div className="flex items-center gap-2">
                      {offerResult?.email_status && <Badge variant="secondary" className="text-xs">{offerResult.email_status}</Badge>}
                    </div>
                  </div>
                  <CardDescription className="font-sans">
                    {offerResult?.role_title ?? offerForm.roleTitle} for {offerResult?.candidate_name ?? offerForm.candidateName}
                  </CardDescription>
                </CardHeader>
                <CardContent>
                  <div className="prose prose-sm max-w-none bg-background p-6 rounded-md border border-border">
                    {offerResult?.offer_letter ? renderMarkdown(offerResult.offer_letter) : <p className="text-sm text-muted-foreground font-sans">No offer letter content.</p>}
                  </div>
                </CardContent>
              </Card>

              {/* Compensation Summary */}
              {offerResult?.compensation && (
                <Card>
                  <CardContent className="p-4">
                    <h4 className="font-semibold font-serif text-sm mb-3">Compensation Package</h4>
                    <div className="grid grid-cols-2 gap-3 text-sm font-sans">
                      <div><span className="text-muted-foreground">Base Salary:</span> <span className="font-bold text-primary">{offerResult.compensation?.base_salary ?? ''}</span></div>
                      <div><span className="text-muted-foreground">Bonus:</span> <span className="font-medium">{offerResult.compensation?.bonus ?? ''}</span></div>
                      <div><span className="text-muted-foreground">Equity:</span> <span className="font-medium">{offerResult.compensation?.equity ?? ''}</span></div>
                      <div><span className="text-muted-foreground">Start Date:</span> <span className="font-medium">{offerResult?.start_date ?? offerForm.startDate}</span></div>
                    </div>
                    {Array.isArray(offerResult.compensation?.benefits) && offerResult.compensation.benefits.length > 0 && (
                      <div className="mt-3">
                        <span className="text-xs text-muted-foreground font-sans">Benefits:</span>
                        <div className="flex flex-wrap gap-1 mt-1">{offerResult.compensation.benefits.map((b, i) => <Badge key={i} variant="secondary" className="text-xs">{b}</Badge>)}</div>
                      </div>
                    )}
                    {offerResult?.acceptance_deadline && (
                      <p className="text-xs text-muted-foreground font-sans mt-3">Acceptance deadline: {offerResult.acceptance_deadline}</p>
                    )}
                  </CardContent>
                </Card>
              )}

              {/* Send Actions */}
              <Card>
                <CardContent className="p-4">
                  <div className="flex items-center justify-between">
                    <div>
                      {sendStatus && (
                        <p className={`text-sm font-sans flex items-center gap-1 ${sendStatus.includes('success') ? 'text-green-600' : sendStatus.includes('Failed') ? 'text-red-600' : 'text-muted-foreground'}`}>
                          {sendStatus.includes('success') ? <FiCheck size={14} /> : sendStatus.includes('Failed') ? <FiAlertCircle size={14} /> : <FiLoader className="animate-spin" size={14} />}
                          {sendStatus}
                        </p>
                      )}
                    </div>
                    <div className="flex items-center gap-3">
                      {!sendConfirm ? (
                        <button onClick={() => setSendConfirm(true)} className="flex items-center gap-2 px-6 py-2.5 rounded-md bg-primary text-primary-foreground font-sans text-sm font-medium hover:opacity-90 transition-opacity">
                          <FiSend size={16} /> Approve & Send
                        </button>
                      ) : (
                        <div className="flex items-center gap-2">
                          <span className="text-xs text-muted-foreground font-sans">Confirm send?</span>
                          <button onClick={handleSend} className="px-4 py-2 rounded-md bg-green-600 text-white font-sans text-xs font-medium hover:bg-green-700">Yes, Send</button>
                          <button onClick={() => setSendConfirm(false)} className="px-4 py-2 rounded-md bg-muted text-muted-foreground font-sans text-xs font-medium hover:bg-muted/80">Cancel</button>
                        </div>
                      )}
                    </div>
                  </div>
                </CardContent>
              </Card>
            </>
          )}
        </div>
      </div>
    )
  }

  // ══════════════════════════════════════════════════
  // RENDER
  // ══════════════════════════════════════════════════
  const renderScreen = () => {
    switch (activeScreen) {
      case 'dashboard': return <DashboardScreen />
      case 'sourcing': return <SourcingScreen />
      case 'matching': return <MatchingScreen />
      case 'evaluation': return <EvaluationScreen />
      case 'scheduling': return <SchedulingScreen />
      case 'analysis': return <AnalysisScreen />
      case 'negotiation': return <NegotiationScreen />
      case 'offers': return <OffersScreen />
      default: return <DashboardScreen />
    }
  }

  const agentsList = [
    { id: AGENTS.SOURCING, name: 'Candidate Sourcing', purpose: 'Find qualified candidates' },
    { id: AGENTS.MATCHING, name: 'Candidate Matching', purpose: 'Rank & score candidates' },
    { id: AGENTS.EVALUATION, name: 'Candidate Evaluation', purpose: 'Screen & evaluate candidates' },
    { id: AGENTS.SCHEDULING, name: 'Interview Scheduler', purpose: 'Schedule interviews via Calendar' },
    { id: AGENTS.ANALYSIS, name: 'Interview Analysis', purpose: 'Analyze interview performance' },
    { id: AGENTS.NEGOTIATION, name: 'Compensation Analysis', purpose: 'Market benchmarks & strategy' },
    { id: AGENTS.OFFER, name: 'Offer Generation', purpose: 'Create & send offer letters' },
  ]

  return (
    <ErrorBoundary>
      <div className="min-h-screen bg-background text-foreground flex">
        {/* ─── Sidebar ─── */}
        <aside className="w-[260px] flex-shrink-0 bg-[hsl(var(--sidebar-background))] border-r border-[hsl(var(--sidebar-border))] flex flex-col h-screen sticky top-0">
          {/* Logo */}
          <div className="p-5 border-b border-[hsl(var(--sidebar-border))]">
            <h1 className="text-xl font-bold font-serif tracking-wide text-[hsl(var(--sidebar-foreground))]">TalentFlow AI</h1>
            <p className="text-xs text-muted-foreground font-sans mt-0.5">Recruitment Assistant Platform</p>
          </div>

          {/* Navigation */}
          <nav className="flex-1 py-3 px-3 space-y-1 overflow-y-auto">
            {NAV_ITEMS.map((item) => {
              const isActive = activeScreen === item.key
              const stages = completedStages()
              const hasData = item.key === 'dashboard' || stages.includes(item.key)
              return (
                <button key={item.key} onClick={() => navigateTo(item.key)} className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-md text-sm font-sans transition-all ${isActive ? 'bg-[hsl(var(--sidebar-primary))] text-[hsl(var(--sidebar-primary-foreground))] font-medium' : 'text-[hsl(var(--sidebar-foreground))] hover:bg-[hsl(var(--sidebar-accent))]'}`}>
                  {item.icon}
                  <span className="flex-1 text-left">{item.label}</span>
                  {hasData && item.key !== 'dashboard' && <div className="w-2 h-2 rounded-full bg-green-500" />}
                </button>
              )
            })}
          </nav>

          {/* Sample Data Toggle */}
          <div className="p-4 border-t border-[hsl(var(--sidebar-border))]">
            <div className="flex items-center justify-between">
              <span className="text-xs font-sans text-muted-foreground">Sample Data</span>
              <button onClick={() => setSampleMode(!sampleMode)} className={`relative w-10 h-5 rounded-full transition-colors ${sampleMode ? 'bg-primary' : 'bg-muted'}`}>
                <div className={`absolute top-0.5 w-4 h-4 rounded-full bg-white shadow-sm transition-transform ${sampleMode ? 'translate-x-5' : 'translate-x-0.5'}`} />
              </button>
            </div>
          </div>

          {/* Agent Status */}
          <div className="p-4 border-t border-[hsl(var(--sidebar-border))]">
            <h3 className="text-xs font-semibold font-sans text-muted-foreground uppercase tracking-wider mb-2">AI Agents</h3>
            <ScrollArea className="h-[140px]">
              <div className="space-y-1.5 pr-2">
                {agentsList.map((a) => (
                  <div key={a.id} className="flex items-center gap-2">
                    <div className={`w-1.5 h-1.5 rounded-full flex-shrink-0 ${activeAgentId === a.id ? 'bg-amber-500 animate-pulse' : 'bg-green-500'}`} />
                    <div className="flex-1 min-w-0">
                      <p className="text-xs font-sans text-foreground truncate">{a.name}</p>
                    </div>
                  </div>
                ))}
              </div>
            </ScrollArea>
          </div>
        </aside>

        {/* ─── Main Content ─── */}
        <main className="flex-1 flex flex-col h-screen overflow-hidden">
          {/* Top Header */}
          <header className="flex-shrink-0 bg-card border-b border-border px-6 py-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-3">
                <h2 className="text-lg font-semibold font-serif tracking-wide capitalize">{activeScreen}</h2>
                {activeAgentId && (
                  <span className="flex items-center gap-1 text-xs text-amber-600 font-sans">
                    <FiLoader className="animate-spin" size={12} /> Agent processing...
                  </span>
                )}
              </div>
              {/* Mini pipeline */}
              <div className="flex items-center gap-1">
                {PIPELINE_STAGES.map((stage, i) => {
                  const stages = completedStages()
                  const done = sampleMode ? ['sourcing', 'matching', 'evaluation'].includes(stage) : stages.includes(stage)
                  return (
                    <React.Fragment key={stage}>
                      <div className={`w-3 h-3 rounded-full ${done ? 'bg-primary' : activeScreen === stage ? 'bg-amber-500' : 'bg-muted'}`} title={stage} />
                      {i < PIPELINE_STAGES.length - 1 && <div className={`w-4 h-0.5 ${done ? 'bg-primary' : 'bg-muted'}`} />}
                    </React.Fragment>
                  )
                })}
              </div>
            </div>
          </header>

          {/* Content area */}
          <div className="flex-1 overflow-y-auto p-6">
            {renderScreen()}
          </div>
        </main>
      </div>
    </ErrorBoundary>
  )
}
