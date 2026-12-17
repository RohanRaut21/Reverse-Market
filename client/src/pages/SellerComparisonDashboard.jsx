import { useState, useEffect, useMemo } from 'react';
import {
  ArrowLeft,
  Award,
  Check,
  ChevronDown,
  ChevronUp,
  Clock,
  Info,
  Layers,
  MessageSquare,
  ShieldCheck,
  SlidersHorizontal,
  Sparkles,
  Star,
  TrendingUp,
  UserCheck,
  AlertCircle,
} from 'lucide-react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  Legend,
  RadarChart,
  PolarGrid,
  PolarAngleAxis,
  PolarRadiusAxis,
  Radar,
} from 'recharts';

const CRITERIA_META = [
  { key: 'requirementMatching', label: 'Req. Match', color: '#5c42ff' },
  { key: 'price', label: 'Price', color: '#10b981' },
  { key: 'quality', label: 'Quality', color: '#00d2ff' },
  { key: 'ratings', label: 'Ratings', color: '#f59e0b' },
  { key: 'delivery', label: 'Delivery', color: '#ec4899' },
  { key: 'warranty', label: 'Warranty', color: '#8b5cf6' },
];

const RADAR_COLORS = ['#5c42ff', '#10b981', '#00d2ff', '#f59e0b'];

const BADGE_STYLES = {
  'Best Value': 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30',
  '100% Spec Match': 'bg-brand/20 text-indigo-200 border-brand/40',
  'Missing Mandatory': 'bg-rose-500/15 text-rose-300 border-rose-500/30',
  'Lowest Price': 'bg-teal-500/15 text-teal-300 border-teal-500/30',
  'Fastest Delivery': 'bg-cyan-500/15 text-cyan-300 border-cyan-500/30',
  'Best Warranty': 'bg-purple-500/15 text-purple-300 border-purple-500/30',
  'Top Rated': 'bg-amber-500/15 text-amber-300 border-amber-500/30',
  'Pro Seller': 'bg-blue-500/15 text-blue-300 border-blue-500/30',
};

const DEFAULT_WEIGHTS_PERCENT = {
  requirementMatching: 30,
  price: 25,
  quality: 15,
  ratings: 12,
  delivery: 10,
  warranty: 8,
};

const ScoreBar = ({ value, colorClass = 'bg-brand' }) => (
  <div className="w-full h-1.5 bg-[#0b0d19] rounded-full overflow-hidden border border-darkBg-border/60">
    <div
      className={`h-full rounded-full transition-all duration-500 ${colorClass}`}
      style={{ width: `${Math.min(100, Math.max(0, Number(value) || 0))}%` }}
    />
  </div>
);

const SellerComparisonDashboard = ({
  request = null,
  requests = [],
  onSelectRequest,
  onBack,
  onChatClick,
  onViewOrders,
  onBidStatusUpdated,
  onCreateRequestClick,
}) => {
  const [selectedRequestId, setSelectedRequestId] = useState(request?._id || '');
  const [comparison, setComparison] = useState(null);
  const [loading, setLoading] = useState(false);
  const [actionLoading, setActionLoading] = useState(false);
  const [error, setError] = useState('');

  const [mode, setMode] = useState('balanced');
  const [showCustomWeights, setShowCustomWeights] = useState(false);
  const [customWeights, setCustomWeights] = useState(DEFAULT_WEIGHTS_PERCENT);
  const [useCustomWeights, setUseCustomWeights] = useState(false);

  const [selectedBidIds, setSelectedBidIds] = useState([]);
  const [expandedExplainIds, setExpandedExplainIds] = useState({});
  const [refreshTick, setRefreshTick] = useState(0);

  const activeRequest = useMemo(() => {
    if (request?._id) return request;
    if (selectedRequestId) {
      const match = requests.find((r) => r._id === selectedRequestId);
      if (match) return match;
    }
    const withBids = requests.find((r) => (r.bidCount || 0) > 0);
    return withBids || requests[0] || null;
  }, [request, requests, selectedRequestId]);

  const activeRequestId = activeRequest?._id || '';

  useEffect(() => {
    let cancelled = false;
    const controller = new AbortController();

    const runComparison = async () => {
      if (!activeRequestId) {
        await Promise.resolve();
        if (!cancelled) {
          setComparison(null);
          setLoading(false);
        }
        return;
      }

      try {
        await Promise.resolve();
        if (cancelled) return;
        setLoading(true);
        setError('');

        const res = useCustomWeights
          ? await fetch(`/api/bids/compare/${activeRequestId}`, {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ mode: 'balanced', weights: customWeights }),
              signal: controller.signal,
            })
          : await fetch(
              `/api/bids/compare/${activeRequestId}?mode=${encodeURIComponent(mode)}`,
              { signal: controller.signal }
            );

        const json = await res.json();
        if (cancelled) return;

        if (!res.ok || !json.success) {
          setError(json.message || 'Unable to load ML seller comparison.');
          setComparison(null);
          return;
        }

        setComparison(json.data);
        const topIds = (json.data?.rankedSellers || []).slice(0, 3).map((s) => s.bidId);
        setSelectedBidIds((prev) => {
          const validPrev = prev.filter((id) =>
            (json.data?.rankedSellers || []).some((s) => s.bidId === id)
          );
          return validPrev.length > 0 ? validPrev : topIds;
        });
        if (topIds[0]) {
          setExpandedExplainIds((prev) => ({ [topIds[0]]: true, ...prev }));
        }
      } catch (err) {
        if (!cancelled && err?.name !== 'AbortError') {
          setError('Connection error while running ML ranking model.');
        }
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    };

    runComparison();
    return () => {
      cancelled = true;
      controller.abort();
    };
  }, [activeRequestId, mode, useCustomWeights, customWeights, refreshTick]);

  const handleUpdateBidStatus = async (bidId, nextStatus) => {
    try {
      setActionLoading(true);
      setError('');
      const res = await fetch(`/api/bids/${bidId}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status: nextStatus }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        setError(json.message || 'Failed to update bid status');
        return;
      }
      setRefreshTick((t) => t + 1);
      onBidStatusUpdated?.(nextStatus);
    } catch {
      setError('Connection error while updating bid status.');
    } finally {
      setActionLoading(false);
    }
  };

  const toggleSellerForSideBySide = (bidId) => {
    setSelectedBidIds((prev) => {
      if (prev.includes(bidId)) {
        return prev.length > 1 ? prev.filter((id) => id !== bidId) : prev;
      }
      if (prev.length >= 4) {
        return [...prev.slice(1), bidId];
      }
      return [...prev, bidId];
    });
  };

  const toggleExplain = (bidId) => {
    setExpandedExplainIds((prev) => ({ ...prev, [bidId]: !prev[bidId] }));
  };

  const rankedSellers = useMemo(() => comparison?.rankedSellers || [], [comparison]);
  const summary = comparison?.summary || {};
  const presets = comparison?.presets || {};
  const activeWeights = comparison?.weights || {};
  const liveRequest = comparison?.request || activeRequest;

  const bestSeller = rankedSellers[0] || null;
  const acceptedOrCompletedSeller = rankedSellers.find(
    (s) => s.bid?.status === 'Accepted' || s.bid?.status === 'Completed'
  );
  const isRequestLocked =
    Boolean(acceptedOrCompletedSeller) ||
    (liveRequest?.status && liveRequest.status !== 'Active');

  const sideBySideSellers = useMemo(
    () => rankedSellers.filter((s) => selectedBidIds.includes(s.bidId)),
    [rankedSellers, selectedBidIds]
  );

  // Data for Stacked Bar Chart (weighted point contributions out of 100)
  const barChartData = useMemo(
    () =>
      rankedSellers.map((s) => ({
        name: `#${s.rank} ${(s.bid?.seller?.businessName || s.bid?.seller?.name || 'Seller').slice(0, 14)}`,
        finalScore: s.finalScore,
        requirementMatching: s.weightedContributions.requirementMatching,
        price: s.weightedContributions.price,
        quality: s.weightedContributions.quality,
        ratings: s.weightedContributions.ratings,
        delivery: s.weightedContributions.delivery,
        warranty: s.weightedContributions.warranty,
      })),
    [rankedSellers]
  );

  // Data for Multi-Attribute Radar Chart comparing selected sellers (0-100 per parameter)
  const radarChartData = useMemo(() => {
    return CRITERIA_META.map((criterion) => {
      const point = { criterion: criterion.label };
      sideBySideSellers.forEach((s) => {
        const label = `#${s.rank} ${(s.bid?.seller?.businessName || s.bid?.seller?.name || 'Seller').slice(0, 12)}`;
        point[label] = s.parameterScores[criterion.key];
      });
      return point;
    });
  }, [sideBySideSellers]);

  const handlePresetClick = (presetKey) => {
    setMode(presetKey);
    setUseCustomWeights(false);
    const presetWeights = presets[presetKey]?.weights;
    if (presetWeights) {
      const next = {};
      for (const k of Object.keys(DEFAULT_WEIGHTS_PERCENT)) {
        next[k] = Math.round((presetWeights[k] || 0) * 100);
      }
      setCustomWeights(next);
    }
  };

  if (!activeRequest) {
    return (
      <div className="p-8 max-w-6xl mx-auto">
        <div className="bg-darkBg-card border border-darkBg-border rounded-3xl p-12 text-center space-y-4 shadow-xl">
          <div className="w-14 h-14 rounded-2xl bg-brand/15 border border-brand/30 flex items-center justify-center text-indigo-300 mx-auto">
            <Sparkles className="w-7 h-7" />
          </div>
          <h2 className="text-xl font-bold text-white">ML Seller Comparison Dashboard</h2>
          <p className="text-xs text-slate-400 max-w-md mx-auto leading-relaxed">
            Post a requirement first so sellers can submit structured bids. Our MCDM model will rank sellers on price, quality, ratings, delivery, warranty, and mandatory requirement compliance.
          </p>
          {onCreateRequestClick && (
            <button
              onClick={onCreateRequestClick}
              className="px-5 py-2.5 bg-brand hover:bg-brand-hover text-white text-xs font-bold rounded-xl shadow-lg shadow-brand/20 transition-all"
            >
              Post Your First Request
            </button>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="p-6 lg:p-8 space-y-6 max-w-7xl mx-auto">
      {/* Top Header & Request Switcher */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="space-y-1">
          {onBack && (
            <button
              onClick={onBack}
              className="flex items-center gap-1.5 text-slate-300 hover:text-white transition-colors text-xs font-semibold mb-1"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>Back</span>
            </button>
          )}
          <div className="flex items-center gap-2.5 flex-wrap">
            <div className="w-9 h-9 rounded-xl bg-brand/20 border border-brand/40 flex items-center justify-center text-indigo-200">
              <Sparkles className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-2xl font-extrabold tracking-tight text-white">
                ML Seller Comparison Dashboard
              </h2>
              <p className="text-xs text-slate-400">
                Multi-Criteria Decision Making (MCDM) ranking with mandatory specification priority & transparent score explanations
              </p>
            </div>
          </div>
        </div>

        {/* Standalone Request Selector when multiple requests exist */}
        {!request && requests.length > 0 && (
          <div className="flex items-center gap-2.5">
            <label className="text-xs font-bold text-slate-400 whitespace-nowrap">Request:</label>
            <select
              value={activeRequest._id}
              onChange={(e) => {
                const nextId = e.target.value;
                setSelectedRequestId(nextId);
                onSelectRequest?.(requests.find((r) => r._id === nextId));
              }}
              className="px-4 py-2.5 bg-darkBg-card border border-darkBg-border rounded-xl text-xs font-bold text-white focus:outline-none focus:border-brand max-w-xs"
            >
              {requests.map((r) => (
                <option key={r._id} value={r._id}>
                  {r.title} ({r.bidCount || 0} bids)
                </option>
              ))}
            </select>
          </div>
        )}
      </div>

      {/* Request Summary + MCDM Weight Controls */}
      <div className="bg-darkBg-card border border-darkBg-border rounded-3xl p-5 shadow-xl space-y-4">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-darkBg-border/50 pb-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="text-[10px] px-2.5 py-0.5 rounded-full font-bold bg-brand/15 text-indigo-200 border border-brand/30">
                {liveRequest.category}
              </span>
              <span className="text-[10px] px-2.5 py-0.5 rounded-full font-bold bg-darkBg border border-darkBg-border text-slate-300">
                Status: {liveRequest.status}
              </span>
              {liveRequest.mandatorySpecs?.length > 0 && (
                <span className="text-[10px] px-2.5 py-0.5 rounded-full font-bold bg-rose-500/15 text-rose-300 border border-rose-500/30">
                  {liveRequest.mandatorySpecs.length} Mandatory Specs (Priority)
                </span>
              )}
            </div>
            <h3 className="text-lg font-bold text-white">{liveRequest.title}</h3>
          </div>

          <div className="flex items-center gap-6 text-xs flex-wrap">
            <div>
              <span className="text-slate-400 block text-[10px] uppercase font-bold">Target Budget</span>
              <span className="text-white font-extrabold text-sm">₹{liveRequest.budget?.toLocaleString()}</span>
            </div>
            <div>
              <span className="text-slate-400 block text-[10px] uppercase font-bold">Deadline</span>
              <span className="text-white font-bold text-sm">
                {new Date(liveRequest.deadline).toLocaleDateString()}
              </span>
            </div>
            <button
              type="button"
              onClick={() => setShowCustomWeights((prev) => !prev)}
              className="px-3.5 py-2 bg-darkBg hover:bg-darkBg-hover border border-darkBg-border hover:border-brand/40 text-slate-200 hover:text-white rounded-xl text-xs font-bold flex items-center gap-1.5 transition-all whitespace-nowrap"
            >
              <SlidersHorizontal className="w-3.5 h-3.5 text-indigo-300" />
              <span>{showCustomWeights ? 'Hide Weights' : 'Tune MCDM Weights'}</span>
            </button>
          </div>
        </div>

        {/* MCDM Mode Presets */}
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-[11px] font-bold text-slate-400 mr-1">Priority Profile:</span>
          {Object.entries(
            Object.keys(presets).length > 0
              ? presets
              : {
                  balanced: { label: 'Balanced (ML Default)' },
                  lowest_price: { label: 'Best Price Focus' },
                  highest_quality: { label: 'Quality & Warranty' },
                  fastest_delivery: { label: 'Fastest Delivery' },
                }
          ).map(([key, info]) => {
            const active = !useCustomWeights && mode === key;
            return (
              <button
                key={key}
                type="button"
                onClick={() => handlePresetClick(key)}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold border transition-all whitespace-nowrap ${
                  active
                    ? 'bg-brand border-brand text-white shadow-md shadow-brand/20'
                    : 'bg-darkBg hover:bg-darkBg-hover border-darkBg-border text-slate-300 hover:text-white'
                }`}
              >
                {info.label}
              </button>
            );
          })}
          {useCustomWeights && (
            <span className="px-3 py-1.5 rounded-xl text-xs font-bold bg-emerald-500/15 border border-emerald-500/30 text-emerald-300">
              Custom Weights Active
            </span>
          )}
        </div>

        {/* Interactive Custom MCDM Sliders */}
        {showCustomWeights && (
          <div className="bg-[#0b0d19] border border-darkBg-border/80 rounded-2xl p-4 space-y-4">
            <div className="flex items-center justify-between flex-wrap gap-2">
              <p className="text-xs text-slate-300 font-semibold">
                Adjust criterion importance (auto-normalized to 100%; mandatory spec gate remains enforced).
              </p>
              <button
                type="button"
                onClick={() => {
                  setCustomWeights(DEFAULT_WEIGHTS_PERCENT);
                  setUseCustomWeights(false);
                  setMode('balanced');
                }}
                className="text-xs text-indigo-300 hover:text-white font-semibold hover:underline"
              >
                Reset to ML Defaults
              </button>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {CRITERIA_META.map((c) => (
                <div key={c.key} className="space-y-1">
                  <div className="flex justify-between text-xs">
                    <span className="font-bold text-slate-200">{c.label}</span>
                    <span className="font-extrabold text-indigo-300">
                      {Math.round((activeWeights[c.key] || 0) * 100)}%
                    </span>
                  </div>
                  <input
                    type="range"
                    min="0"
                    max="60"
                    value={customWeights[c.key]}
                    onChange={(e) => {
                      const val = Number(e.target.value);
                      setCustomWeights((prev) => ({ ...prev, [c.key]: val }));
                      setUseCustomWeights(true);
                    }}
                    className="w-full accent-brand"
                  />
                </div>
              ))}
            </div>
          </div>
        )}
      </div>

      {error && (
        <div className="p-4 bg-red-500/10 border border-red-500/30 text-red-300 rounded-2xl text-xs flex items-center gap-2">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* Order Status Banner when accepted/completed */}
      {acceptedOrCompletedSeller && (
        <div
          className={`p-4 rounded-2xl border flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
            acceptedOrCompletedSeller.bid?.status === 'Completed'
              ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-200'
              : 'bg-blue-500/10 border-blue-500/30 text-blue-200'
          }`}
        >
          <div className="text-xs space-y-0.5">
            <span className="font-bold uppercase tracking-wider text-[10px] block">
              {acceptedOrCompletedSeller.bid?.status === 'Completed'
                ? 'Order Completed ✓'
                : 'Bid Accepted • Order In Progress'}
            </span>
            <p className="text-slate-200">
              {acceptedOrCompletedSeller.bid?.status === 'Completed'
                ? `Fulfilled by ${acceptedOrCompletedSeller.bid?.seller?.businessName || acceptedOrCompletedSeller.bid?.seller?.name} for ₹${acceptedOrCompletedSeller.bidAmount.toLocaleString()}.`
                : `Active contract with ${acceptedOrCompletedSeller.bid?.seller?.businessName || acceptedOrCompletedSeller.bid?.seller?.name} for ₹${acceptedOrCompletedSeller.bidAmount.toLocaleString()}.`}
            </p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            {acceptedOrCompletedSeller.bid?.status === 'Accepted' && (
              <button
                onClick={() => handleUpdateBidStatus(acceptedOrCompletedSeller.bidId, 'Completed')}
                disabled={actionLoading}
                className="px-3.5 py-2 bg-emerald-500 hover:bg-emerald-600 text-white text-xs font-bold rounded-xl transition-all whitespace-nowrap"
              >
                Mark Completed
              </button>
            )}
            {onViewOrders && (
              <button
                onClick={onViewOrders}
                className="px-3.5 py-2 bg-darkBg hover:bg-darkBg-hover border border-darkBg-border text-white text-xs font-bold rounded-xl transition-all whitespace-nowrap"
              >
                View in My Orders
              </button>
            )}
          </div>
        </div>
      )}

      {loading ? (
        <div className="bg-darkBg-card border border-darkBg-border rounded-3xl p-16 text-center text-slate-400 text-xs flex flex-col items-center gap-3">
          <div className="w-8 h-8 border-4 border-brand border-t-transparent rounded-full animate-spin" />
          <span>Running MCDM ranking model on live seller bids...</span>
        </div>
      ) : rankedSellers.length === 0 ? (
        <div className="bg-darkBg-card border border-darkBg-border rounded-3xl p-14 text-center space-y-2 text-slate-400 text-xs">
          <p className="text-sm font-bold text-white">No Active Bids Yet for This Request</p>
          <p>As soon as sellers submit proposals, the ML comparison dashboard will score, rank, and explain them here.</p>
        </div>
      ) : (
        <>
          {/* Best-Value Seller Spotlight + KPI Cards */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
            {/* Best-Value Card */}
            {bestSeller && (
              <div className="lg:col-span-7 bg-gradient-to-br from-[#161936] via-[#121426] to-[#0f172a] border border-brand/45 rounded-3xl p-6 shadow-2xl flex flex-col justify-between space-y-5 relative overflow-hidden">
                <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
                  <div className="flex items-center gap-3.5">
                    <div className="w-12 h-12 rounded-2xl bg-emerald-500 text-white font-extrabold flex items-center justify-center text-base shadow-lg shrink-0">
                      #1
                    </div>
                    <div className="space-y-1">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="text-[10px] px-2.5 py-0.5 rounded-full font-extrabold uppercase tracking-wider bg-emerald-500/20 text-emerald-300 border border-emerald-500/40 flex items-center gap-1">
                          <Award className="w-3 h-3" /> Best-Value Seller
                        </span>
                        <span className="text-[10px] text-amber-300 font-bold flex items-center gap-0.5 bg-amber-500/10 px-2 py-0.5 rounded-full">
                          <Star className="w-3 h-3 fill-current" /> {bestSeller.sellerMetrics.rating}
                        </span>
                      </div>
                      <h3 className="text-lg font-extrabold text-white">
                        {bestSeller.bid?.seller?.businessName || bestSeller.bid?.seller?.name}
                      </h3>
                      <p className="text-[11px] text-slate-400">
                        {bestSeller.sellerMetrics.completedOrders} completed order(s) •{' '}
                        {bestSeller.productCondition}
                      </p>
                    </div>
                  </div>

                  {/* Final ML Score Box */}
                  <div className="bg-[#0b0d19]/90 border border-emerald-500/30 rounded-2xl px-4 py-3 text-center shrink-0">
                    <span className="text-[10px] uppercase tracking-wider text-slate-400 font-bold block">
                      ML Score
                    </span>
                    <span className="text-3xl font-extrabold text-emerald-400">
                      {bestSeller.finalScore}
                    </span>
                    <span className="text-xs text-slate-400 font-bold"> / 100</span>
                  </div>
                </div>

                {/* Key Metrics Row */}
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
                  <div className="bg-[#0b0d19]/80 border border-darkBg-border/60 p-3 rounded-2xl">
                    <span className="text-[10px] text-slate-400 block">Quoted Price</span>
                    <span className="text-sm font-extrabold text-white">
                      ₹{bestSeller.bidAmount.toLocaleString()}
                    </span>
                  </div>
                  <div className="bg-[#0b0d19]/80 border border-darkBg-border/60 p-3 rounded-2xl">
                    <span className="text-[10px] text-slate-400 block">Delivery</span>
                    <span className="text-sm font-extrabold text-white">
                      {bestSeller.deliveryTime} Days
                    </span>
                  </div>
                  <div className="bg-[#0b0d19]/80 border border-darkBg-border/60 p-3 rounded-2xl">
                    <span className="text-[10px] text-slate-400 block">Warranty</span>
                    <span className="text-sm font-extrabold text-white">
                      {bestSeller.warrantyMonths > 0 ? `${bestSeller.warrantyMonths} Mo` : 'None'}
                    </span>
                  </div>
                  <div className="bg-[#0b0d19]/80 border border-darkBg-border/60 p-3 rounded-2xl">
                    <span className="text-[10px] text-slate-400 block">Mandatory Match</span>
                    <span className="text-sm font-extrabold text-emerald-400">
                      {bestSeller.mandatoryCompliance.total > 0
                        ? `${bestSeller.mandatoryCompliance.satisfied}/${bestSeller.mandatoryCompliance.total}`
                        : '100%'}
                    </span>
                  </div>
                </div>

                {/* Why #1 Ranked + Direct CTA */}
                <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pt-1">
                  <div className="space-y-1 text-xs text-slate-300 flex-1">
                    {bestSeller.explanation.slice(0, 2).map((line, i) => (
                      <p key={i} className="flex items-start gap-1.5 leading-snug">
                        <Check className="w-3.5 h-3.5 text-emerald-400 shrink-0 mt-0.5" />
                        <span>{line}</span>
                      </p>
                    ))}
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      onClick={() => onChatClick?.(bestSeller.bid?.seller)}
                      className="px-3.5 py-2.5 bg-darkBg hover:bg-darkBg-hover border border-darkBg-border text-slate-200 hover:text-white rounded-xl text-xs font-bold flex items-center gap-1.5 whitespace-nowrap"
                    >
                      <MessageSquare className="w-3.5 h-3.5 text-indigo-300" />
                      <span>Chat</span>
                    </button>
                    {!isRequestLocked && ['Pending', 'Shortlisted'].includes(bestSeller.bid?.status) && (
                      <button
                        onClick={() => handleUpdateBidStatus(bestSeller.bidId, 'Accepted')}
                        disabled={actionLoading}
                        className="px-4 py-2.5 bg-emerald-500 hover:bg-emerald-600 text-white rounded-xl text-xs font-bold shadow-lg shadow-emerald-500/20 whitespace-nowrap"
                      >
                        Accept Best Value
                      </button>
                    )}
                  </div>
                </div>
              </div>
            )}

            {/* Right 2x2 KPI Summary */}
            <div className="lg:col-span-5 grid grid-cols-2 gap-4">
              <div className="bg-darkBg-card border border-darkBg-border p-5 rounded-3xl flex flex-col justify-between">
                <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                  Evaluated Sellers
                </span>
                <span className="text-3xl font-extrabold text-white mt-2">{rankedSellers.length}</span>
                <span className="text-[11px] text-indigo-300 font-semibold mt-1">
                  Ranked by 6-factor MCDM
                </span>
              </div>

              <div className="bg-darkBg-card border border-darkBg-border p-5 rounded-3xl flex flex-col justify-between">
                <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                  Average ML Score
                </span>
                <span className="text-3xl font-extrabold text-white mt-2">
                  {summary.averageScore}
                </span>
                <span className="text-[11px] text-slate-400 font-semibold mt-1">Out of 100 pts</span>
              </div>

              <div className="bg-darkBg-card border border-darkBg-border p-5 rounded-3xl flex flex-col justify-between">
                <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                  Lowest Quote
                </span>
                <span className="text-3xl font-extrabold text-emerald-400 mt-2">
                  ₹{(summary.lowestBidAmount || 0).toLocaleString()}
                </span>
                <span className="text-[11px] text-slate-400 font-semibold mt-1">
                  Fastest: {summary.fastestDeliveryDays} day(s)
                </span>
              </div>

              <div className="bg-darkBg-card border border-darkBg-border p-5 rounded-3xl flex flex-col justify-between">
                <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                  100% Spec Compliant
                </span>
                <span className="text-3xl font-extrabold text-white mt-2">
                  {summary.compliantSellersCount}/{rankedSellers.length}
                </span>
                <span className="text-[11px] text-emerald-400 font-semibold mt-1">
                  Mandatory specs prioritized
                </span>
              </div>
            </div>
          </div>

          {/* Visual Analytics Charts */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            {/* Stacked Bar Chart: Weighted Score Contributions */}
            <div className="lg:col-span-7 bg-darkBg-card border border-darkBg-border rounded-3xl p-6 shadow-xl space-y-4">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <h3 className="text-sm font-bold text-white flex items-center gap-2">
                    <TrendingUp className="w-4 h-4 text-indigo-300" />
                    <span>Score Breakdown by Criterion (Out of 100)</span>
                  </h3>
                  <p className="text-[11px] text-slate-400">
                    Exact weighted points each seller earned toward their final ML ranking
                  </p>
                </div>
              </div>
              <div className="h-72 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={barChartData} margin={{ top: 10, right: 12, left: -12, bottom: 5 }}>
                    <XAxis dataKey="name" stroke="#94a3b8" fontSize={11} />
                    <YAxis domain={[0, 100]} stroke="#94a3b8" fontSize={11} />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: '#0b0d19',
                        borderColor: '#1f243d',
                        borderRadius: '12px',
                        fontSize: '12px',
                      }}
                    />
                    <Legend wrapperStyle={{ fontSize: '11px' }} />
                    {CRITERIA_META.map((c) => (
                      <Bar
                        key={c.key}
                        dataKey={c.key}
                        name={c.label}
                        stackId="score"
                        fill={c.color}
                      />
                    ))}
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>

            {/* Multi-Attribute Radar Chart */}
            <div className="lg:col-span-5 bg-darkBg-card border border-darkBg-border rounded-3xl p-6 shadow-xl space-y-4">
              <div>
                <h3 className="text-sm font-bold text-white flex items-center gap-2">
                  <Layers className="w-4 h-4 text-cyan-400" />
                  <span>Multi-Parameter Radar (0–100)</span>
                </h3>
                <p className="text-[11px] text-slate-400">
                  Visualizing {sideBySideSellers.length} selected seller(s) across all 6 parameters
                </p>
              </div>
              <div className="h-72 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <RadarChart data={radarChartData}>
                    <PolarGrid stroke="#1f243d" />
                    <PolarAngleAxis dataKey="criterion" stroke="#cbd5e1" fontSize={11} />
                    <PolarRadiusAxis angle={30} domain={[0, 100]} stroke="#475569" fontSize={10} />
                    {sideBySideSellers.map((s, idx) => {
                      const label = `#${s.rank} ${(
                        s.bid?.seller?.businessName ||
                        s.bid?.seller?.name ||
                        'Seller'
                      ).slice(0, 12)}`;
                      const color = RADAR_COLORS[idx % RADAR_COLORS.length];
                      return (
                        <Radar
                          key={s.bidId}
                          name={label}
                          dataKey={label}
                          stroke={color}
                          fill={color}
                          fillOpacity={0.18}
                        />
                      );
                    })}
                    <Legend wrapperStyle={{ fontSize: '11px' }} />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: '#0b0d19',
                        borderColor: '#1f243d',
                        borderRadius: '12px',
                        fontSize: '12px',
                      }}
                    />
                  </RadarChart>
                </ResponsiveContainer>
              </div>
            </div>
          </div>

          {/* Side-by-Side Seller Comparison Matrix */}
          <div className="bg-darkBg-card border border-darkBg-border rounded-3xl p-6 shadow-xl space-y-5">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
              <div>
                <h3 className="text-base font-bold text-white flex items-center gap-2">
                  <ShieldCheck className="w-5 h-5 text-indigo-300" />
                  <span>Side-by-Side Seller Comparison</span>
                </h3>
                <p className="text-xs text-slate-400">
                  Select up to 4 sellers below to compare parameters and scores side by side.
                </p>
              </div>

              {/* Seller Selection Chips */}
              <div className="flex flex-wrap gap-2">
                {rankedSellers.map((s) => {
                  const selected = selectedBidIds.includes(s.bidId);
                  return (
                    <button
                      key={s.bidId}
                      type="button"
                      onClick={() => toggleSellerForSideBySide(s.bidId)}
                      className={`px-3 py-1.5 rounded-xl text-xs font-bold border transition-all whitespace-nowrap ${
                        selected
                          ? 'bg-brand/20 border-brand text-white'
                          : 'bg-darkBg border-darkBg-border text-slate-400 hover:text-white'
                      }`}
                    >
                      #{s.rank} {s.bid?.seller?.businessName || s.bid?.seller?.name} ({s.finalScore})
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-left text-xs min-w-[640px]">
                <thead>
                  <tr className="border-b border-darkBg-border text-slate-400">
                    <th className="py-3 pr-4 font-bold uppercase tracking-wider text-[10px] w-44">
                      Evaluation Metric
                    </th>
                    {sideBySideSellers.map((s) => (
                      <th key={s.bidId} className="py-3 px-4 min-w-[180px]">
                        <div className="flex items-center justify-between gap-2">
                          <div>
                            <span className="text-[10px] text-indigo-300 font-extrabold uppercase block">
                              Rank #{s.rank}
                            </span>
                            <span className="text-sm font-bold text-white">
                              {s.bid?.seller?.businessName || s.bid?.seller?.name}
                            </span>
                          </div>
                          <span className="px-2.5 py-1 rounded-xl bg-brand/20 border border-brand/40 text-white font-extrabold">
                            {s.finalScore}/100
                          </span>
                        </div>
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-darkBg-border/50">
                  <tr>
                    <td className="py-3 pr-4 font-semibold text-slate-300">Quoted Price</td>
                    {sideBySideSellers.map((s) => (
                      <td key={s.bidId} className="py-3 px-4 space-y-1.5">
                        <div className="flex justify-between font-bold text-white">
                          <span>₹{s.bidAmount.toLocaleString()}</span>
                          <span className="text-emerald-300">{s.parameterScores.price}/100</span>
                        </div>
                        <ScoreBar value={s.parameterScores.price} colorClass="bg-emerald-500" />
                      </td>
                    ))}
                  </tr>
                  <tr>
                    <td className="py-3 pr-4 font-semibold text-slate-300">
                      Mandatory & Spec Match
                    </td>
                    {sideBySideSellers.map((s) => (
                      <td key={s.bidId} className="py-3 px-4 space-y-1.5">
                        <div className="flex justify-between font-bold text-white">
                          <span>
                            {s.mandatoryCompliance.total > 0
                              ? `${s.mandatoryCompliance.satisfied}/${s.mandatoryCompliance.total} Mand.`
                              : 'All Met'}
                          </span>
                          <span className="text-indigo-300">
                            {s.parameterScores.requirementMatching}/100
                          </span>
                        </div>
                        <ScoreBar
                          value={s.parameterScores.requirementMatching}
                          colorClass="bg-brand"
                        />
                      </td>
                    ))}
                  </tr>
                  <tr>
                    <td className="py-3 pr-4 font-semibold text-slate-300">Product Quality</td>
                    {sideBySideSellers.map((s) => (
                      <td key={s.bidId} className="py-3 px-4 space-y-1.5">
                        <div className="flex justify-between font-bold text-white">
                          <span className="truncate pr-2">{s.productCondition}</span>
                          <span className="text-cyan-300">{s.parameterScores.quality}/100</span>
                        </div>
                        <ScoreBar value={s.parameterScores.quality} colorClass="bg-cyan-400" />
                      </td>
                    ))}
                  </tr>
                  <tr>
                    <td className="py-3 pr-4 font-semibold text-slate-300">Seller Ratings</td>
                    {sideBySideSellers.map((s) => (
                      <td key={s.bidId} className="py-3 px-4 space-y-1.5">
                        <div className="flex justify-between font-bold text-white">
                          <span>
                            ★ {s.sellerMetrics.rating} ({s.sellerMetrics.completedOrders} orders)
                          </span>
                          <span className="text-amber-300">{s.parameterScores.ratings}/100</span>
                        </div>
                        <ScoreBar value={s.parameterScores.ratings} colorClass="bg-amber-400" />
                      </td>
                    ))}
                  </tr>
                  <tr>
                    <td className="py-3 pr-4 font-semibold text-slate-300">Delivery Time</td>
                    {sideBySideSellers.map((s) => (
                      <td key={s.bidId} className="py-3 px-4 space-y-1.5">
                        <div className="flex justify-between font-bold text-white">
                          <span>{s.deliveryTime} Day(s)</span>
                          <span className="text-pink-300">{s.parameterScores.delivery}/100</span>
                        </div>
                        <ScoreBar value={s.parameterScores.delivery} colorClass="bg-pink-500" />
                      </td>
                    ))}
                  </tr>
                  <tr>
                    <td className="py-3 pr-4 font-semibold text-slate-300">Warranty</td>
                    {sideBySideSellers.map((s) => (
                      <td key={s.bidId} className="py-3 px-4 space-y-1.5">
                        <div className="flex justify-between font-bold text-white">
                          <span>
                            {s.warrantyMonths > 0 ? `${s.warrantyMonths} Months` : 'No Warranty'}
                          </span>
                          <span className="text-purple-300">{s.parameterScores.warranty}/100</span>
                        </div>
                        <ScoreBar value={s.parameterScores.warranty} colorClass="bg-purple-500" />
                      </td>
                    ))}
                  </tr>
                  <tr>
                    <td className="py-3 pr-4 font-semibold text-slate-300">Action</td>
                    {sideBySideSellers.map((s) => (
                      <td key={s.bidId} className="py-3 px-4">
                        <div className="flex items-center gap-2">
                          <button
                            onClick={() => onChatClick?.(s.bid?.seller)}
                            className="px-2.5 py-1.5 bg-darkBg hover:bg-darkBg-hover border border-darkBg-border text-slate-200 hover:text-white rounded-lg font-semibold whitespace-nowrap"
                          >
                            Chat
                          </button>
                          {!isRequestLocked && ['Pending', 'Shortlisted'].includes(s.bid?.status) ? (
                            <button
                              onClick={() => handleUpdateBidStatus(s.bidId, 'Accepted')}
                              disabled={actionLoading}
                              className="px-3 py-1.5 bg-brand hover:bg-brand-hover text-white rounded-lg font-bold whitespace-nowrap"
                            >
                              Accept
                            </button>
                          ) : (
                            <span className="text-[11px] font-bold text-slate-300">
                              {s.bid?.status}
                            </span>
                          )}
                        </div>
                      </td>
                    ))}
                  </tr>
                </tbody>
              </table>
            </div>
          </div>

          {/* Complete Ranked Sellers List with Transparent Explanations */}
          <div className="bg-darkBg-card border border-darkBg-border rounded-3xl p-6 shadow-xl space-y-4">
            <div>
              <h3 className="text-base font-bold text-white">
                Complete ML Seller Ranking & Explanations ({rankedSellers.length})
              </h3>
              <p className="text-xs text-slate-400">
                Ranked best to worst with individual parameter scores and exact score rationale.
              </p>
            </div>

            <div className="space-y-4">
              {rankedSellers.map((s) => {
                const isExpanded = Boolean(expandedExplainIds[s.bidId]);
                return (
                  <div
                    key={s.bidId}
                    className={`rounded-2xl border p-5 transition-all space-y-4 ${
                      s.isBestValue
                        ? 'bg-[#161936]/80 border-emerald-500/40'
                        : 'bg-[#0b0d19]/70 border-darkBg-border'
                    }`}
                  >
                    <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                      {/* Rank & Seller Identity */}
                      <div className="flex items-start gap-3.5">
                        <div
                          className={`w-10 h-10 rounded-xl flex items-center justify-center font-extrabold text-sm shrink-0 ${
                            s.isBestValue
                              ? 'bg-emerald-500 text-white'
                              : 'bg-darkBg-card border border-darkBg-border text-slate-200'
                          }`}
                        >
                          #{s.rank}
                        </div>
                        <div className="space-y-1.5">
                          <div className="flex items-center gap-2 flex-wrap">
                            <h4 className="text-sm font-extrabold text-white">
                              {s.bid?.seller?.businessName || s.bid?.seller?.name}
                            </h4>
                            <span className="text-xs font-extrabold text-indigo-300">
                              Score: {s.finalScore}/100
                            </span>
                            {s.badges.map((badge) => (
                              <span
                                key={badge}
                                className={`text-[10px] px-2 py-0.5 rounded-full font-bold border ${
                                  BADGE_STYLES[badge] ||
                                  'bg-slate-500/15 text-slate-300 border-slate-500/30'
                                }`}
                              >
                                {badge}
                              </span>
                            ))}
                          </div>
                          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-slate-400">
                            <span>
                              Offer: <strong className="text-white">₹{s.bidAmount.toLocaleString()}</strong>
                            </span>
                            <span className="flex items-center gap-1">
                              <Clock className="w-3 h-3 text-cyan-400" /> {s.deliveryTime} Days
                            </span>
                            <span>
                              Warranty:{' '}
                              <strong className="text-slate-200">
                                {s.warrantyMonths > 0 ? `${s.warrantyMonths} Months` : 'None'}
                              </strong>
                            </span>
                            <span>
                              Rating: <strong className="text-amber-300">★ {s.sellerMetrics.rating}</strong>
                            </span>
                          </div>
                        </div>
                      </div>

                      {/* Seller Actions */}
                      <div className="flex items-center gap-2 flex-wrap shrink-0">
                        <button
                          type="button"
                          onClick={() => toggleExplain(s.bidId)}
                          className="px-3 py-1.5 bg-darkBg-card hover:bg-darkBg-hover border border-darkBg-border text-indigo-200 hover:text-white rounded-xl text-xs font-bold flex items-center gap-1 whitespace-nowrap"
                        >
                          <Info className="w-3.5 h-3.5" />
                          <span>Why #{s.rank}?</span>
                          {isExpanded ? (
                            <ChevronUp className="w-3.5 h-3.5" />
                          ) : (
                            <ChevronDown className="w-3.5 h-3.5" />
                          )}
                        </button>

                        <button
                          onClick={() => onChatClick?.(s.bid?.seller)}
                          className="px-3 py-1.5 bg-darkBg-card hover:bg-darkBg-hover border border-darkBg-border text-slate-200 hover:text-white rounded-xl text-xs font-semibold flex items-center gap-1 whitespace-nowrap"
                        >
                          <MessageSquare className="w-3.5 h-3.5 text-indigo-300" />
                          <span>Chat</span>
                        </button>

                        {!isRequestLocked && s.bid?.status === 'Pending' && (
                          <button
                            onClick={() => handleUpdateBidStatus(s.bidId, 'Shortlisted')}
                            disabled={actionLoading}
                            title="Shortlist Bid"
                            className="px-3 py-1.5 bg-yellow-500/15 hover:bg-yellow-500/25 border border-yellow-500/30 text-yellow-300 rounded-xl text-xs font-bold flex items-center gap-1 whitespace-nowrap"
                          >
                            <UserCheck className="w-3.5 h-3.5" />
                            <span>Shortlist</span>
                          </button>
                        )}

                        {s.bid?.status === 'Accepted' ? (
                          <button
                            onClick={() => handleUpdateBidStatus(s.bidId, 'Completed')}
                            disabled={actionLoading}
                            className="px-3.5 py-1.5 bg-emerald-500 hover:bg-emerald-600 text-white rounded-xl text-xs font-bold whitespace-nowrap"
                          >
                            Mark Completed
                          </button>
                        ) : s.bid?.status === 'Completed' ? (
                          <span className="px-3 py-1.5 bg-emerald-500/15 text-emerald-300 border border-emerald-500/30 rounded-xl text-xs font-bold whitespace-nowrap">
                            Completed ✓
                          </span>
                        ) : !isRequestLocked && ['Pending', 'Shortlisted'].includes(s.bid?.status) ? (
                          <button
                            onClick={() => handleUpdateBidStatus(s.bidId, 'Accepted')}
                            disabled={actionLoading}
                            className="px-3.5 py-1.5 bg-brand hover:bg-brand-hover text-white rounded-xl text-xs font-bold whitespace-nowrap"
                          >
                            Accept Bid
                          </button>
                        ) : (
                          <span className="px-3 py-1.5 bg-rose-500/15 text-rose-300 border border-rose-500/30 rounded-xl text-xs font-bold whitespace-nowrap">
                            {s.bid?.status}
                          </span>
                        )}
                      </div>
                    </div>

                    {/* 6 Parameter Mini Scores Strip */}
                    <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3 pt-1">
                      {CRITERIA_META.map((c) => (
                        <div
                          key={c.key}
                          className="bg-darkBg-card/80 border border-darkBg-border/60 rounded-xl p-2.5 space-y-1"
                        >
                          <div className="flex justify-between text-[10px]">
                            <span className="text-slate-400 font-semibold">{c.label}</span>
                            <span className="text-white font-bold">
                              {s.parameterScores[c.key]}
                            </span>
                          </div>
                          <ScoreBar value={s.parameterScores[c.key]} />
                          <span className="text-[9px] text-slate-400 block">
                            +{s.weightedContributions[c.key]} weighted pts
                          </span>
                        </div>
                      ))}
                    </div>

                    {/* Transparent Explanation Panel */}
                    {isExpanded && (
                      <div className="bg-darkBg-card border border-darkBg-border/80 rounded-2xl p-4 space-y-2 text-xs">
                        <div className="flex items-center justify-between flex-wrap gap-2">
                          <span className="font-bold text-indigo-300 uppercase tracking-wider text-[10px]">
                            Transparent MCDM Ranking Rationale
                          </span>
                          {s.mandatoryCompliance.penaltyApplied && (
                            <span className="text-[10px] font-bold text-rose-300 bg-rose-500/15 border border-rose-500/30 px-2 py-0.5 rounded-full">
                              Mandatory Penalty Applied ({s.mandatoryCompliance.penaltyFactor}%)
                            </span>
                          )}
                        </div>
                        <ul className="space-y-1.5 text-slate-300 list-disc list-inside">
                          {s.explanation.map((line, i) => (
                            <li key={i}>{line}</li>
                          ))}
                        </ul>
                        {s.bid?.proposalMessage && (
                          <p className="text-[11px] text-slate-400 italic border-t border-darkBg-border/50 pt-2">
                            Seller Proposal: "{s.bid.proposalMessage}"
                          </p>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        </>
      )}
    </div>
  );
};

export default SellerComparisonDashboard;
