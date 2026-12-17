import { useState, useEffect, useRef } from 'react';
import heroImage from '../assets/buyer_hero_card.png';
import RevealOnScroll from '../components/RevealOnScroll';
import { 
  ArrowRight, 
  Search, 
  Laptop, 
  Home, 
  Shirt, 
  Wrench, 
  Car, 
  Briefcase, 
  Grid,
  CheckCircle, 
  ShieldCheck, 
  Zap, 
  Clock, 
  Lock,
  Star,
  ExternalLink
} from 'lucide-react';

const LandingPage = ({ onLoginClick, user, onGoToDashboard }) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [amazonProducts, setAmazonProducts] = useState([]);
  const [searchLoading, setSearchLoading] = useState(false);
  const [searchError, setSearchError] = useState('');
  const [hasSearched, setHasSearched] = useState(false);
  const [activeCategory, setActiveCategory] = useState('');
  const [toastMessage, setToastMessage] = useState('');
  const [activeSection, setActiveSection] = useState('home');
  const [scrollProgress, setScrollProgress] = useState(0);
  const [scrollY, setScrollY] = useState(0);

  const searchDebounceRef = useRef(null);
  const searchAbortRef = useRef(null);
  const searchSeqRef = useRef(0);

  useEffect(() => {
    return () => {
      if (searchDebounceRef.current) clearTimeout(searchDebounceRef.current);
      if (searchAbortRef.current) searchAbortRef.current.abort();
    };
  }, []);

  useEffect(() => {
    let ticking = false;
    const sections = ['home', 'find-deals', 'features', 'about'];

    const updateOnScroll = () => {
      const currentY = window.scrollY;
      setScrollY(currentY);

      const docHeight = document.documentElement.scrollHeight - window.innerHeight;
      const progress = docHeight > 0 ? Math.min(100, Math.max(0, (currentY / docHeight) * 100)) : 0;
      setScrollProgress(progress);

      const scrollPosition = currentY + 120; // Offset for sticky navbar height
      for (const section of sections) {
        const el = document.getElementById(section);
        if (el) {
          const top = el.offsetTop;
          const height = el.offsetHeight;
          if (scrollPosition >= top && scrollPosition < top + height) {
            setActiveSection(section);
            break;
          }
        }
      }
      ticking = false;
    };

    const handleScroll = () => {
      if (!ticking) {
        window.requestAnimationFrame(updateOnScroll);
        ticking = true;
      }
    };

    window.addEventListener('scroll', handleScroll, { passive: true });
    updateOnScroll(); // Trigger once on mount
    return () => window.removeEventListener('scroll', handleScroll);
  }, []);

  const performSearch = async (query) => {
    const trimmed = typeof query === 'string' ? query.trim() : '';
    if (searchDebounceRef.current) {
      clearTimeout(searchDebounceRef.current);
      searchDebounceRef.current = null;
    }
    if (searchAbortRef.current) {
      searchAbortRef.current.abort();
    }

    if (!trimmed) {
      setAmazonProducts([]);
      setSearchError('');
      setHasSearched(false);
      setSearchLoading(false);
      return;
    }

    const controller = new AbortController();
    searchAbortRef.current = controller;
    const requestSeq = ++searchSeqRef.current;

    setSearchLoading(true);
    setSearchError('');
    setHasSearched(true);

    try {
      const res = await fetch(
        `/api/amazon/search?q=${encodeURIComponent(trimmed)}&limit=16`,
        { signal: controller.signal }
      );
      if (!res.ok) {
        throw new Error(`Search failed (${res.status})`);
      }
      const data = await res.json();
      if (requestSeq !== searchSeqRef.current) return;

      if (data.success && Array.isArray(data.data)) {
        setAmazonProducts(data.data);
      } else {
        setAmazonProducts([]);
        setSearchError(data.message || 'Unable to fetch products right now.');
      }
    } catch (err) {
      if (err.name === 'AbortError' || requestSeq !== searchSeqRef.current) return;
      console.error('Failed to fetch Amazon products:', err);
      setSearchError('Could not load products. Please try again.');
    } finally {
      if (requestSeq === searchSeqRef.current) {
        setSearchLoading(false);
      }
    }
  };

  const handleSearchInputChange = (value) => {
    setSearchQuery(value);
    setActiveCategory('');
    if (searchDebounceRef.current) {
      clearTimeout(searchDebounceRef.current);
    }

    if (!value.trim()) {
      performSearch('');
      return;
    }

    searchDebounceRef.current = setTimeout(() => {
      performSearch(value);
    }, 400);
  };

  const handleSearchKeyPress = (e) => {
    if (e.key === 'Enter') {
      performSearch(searchQuery);
    }
  };

  const handleCategoryClick = (categoryName) => {
    setActiveCategory(categoryName);
    if (categoryName === 'All Categories') {
      setSearchQuery('Popular Deals');
      performSearch('popular deals');
    } else {
      setSearchQuery(categoryName);
      performSearch(categoryName);
    }
  };

  const handleImportProduct = async (product) => {
    setToastMessage(`Fetching real-time product specs from Amazon...`);
    
    try {
      const res = await fetch(`/api/amazon/product/${product.id}`);
      const data = await res.json();
      if (data.success && data.data) {
        localStorage.setItem('reverseMarket_importedProduct', JSON.stringify(data.data));
        setToastMessage(`"${product.title}" saved! Redirecting to login to create request...`);
      } else {
        localStorage.setItem('reverseMarket_importedProduct', JSON.stringify(product));
        setToastMessage(`"${product.title}" saved! Redirecting to login to create request...`);
      }
    } catch (err) {
      console.error('Failed to fetch detailed specifications:', err);
      localStorage.setItem('reverseMarket_importedProduct', JSON.stringify(product));
      setToastMessage(`"${product.title}" saved! Redirecting to login to create request...`);
    }
    
    setTimeout(() => {
      setToastMessage('');
      onLoginClick();
    }, 2000);
  };

  const categories = [
    { name: 'Electronics', icon: Laptop },
    { name: 'Home & Kitchen', icon: Home },
    { name: 'Fashion', icon: Shirt },
    { name: 'Machinery', icon: Wrench },
    { name: 'Vehicles', icon: Car },
    { name: 'Services', icon: Briefcase },
    { name: 'All Categories', icon: Grid },
  ];

  const features = [
    {
      title: 'Buyer in Control',
      desc: 'You post what you need, and sellers compete for your business.',
      icon: CheckCircle
    },
    {
      title: 'Best Prices',
      desc: 'Compare offers and choose the best price that suits you.',
      icon: Zap
    },
    {
      title: 'Verified Sellers',
      desc: 'All sellers are verified for your safety and trust.',
      icon: ShieldCheck
    },
    {
      title: 'Save Time',
      desc: 'Multiple offers in one place, saving you valuable time.',
      icon: Clock
    },
    {
      title: 'Secure Payments',
      desc: 'Escrow protection and safe transactions you can rely on.',
      icon: Lock
    }
  ];

  return (
    <div className="min-h-screen bg-darkBg text-white overflow-x-hidden font-sans">
      {/* Header / Navbar */}
      <nav
        className={`fixed top-0 left-0 right-0 z-50 backdrop-blur-md border-b transition-colors duration-200 ${
          scrollY > 20
            ? 'bg-darkBg/95 border-darkBg-border shadow-lg shadow-black/25'
            : 'bg-darkBg/85 border-darkBg-border/60'
        }`}
      >
        <div className="h-20 max-w-7xl mx-auto px-6 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-lg bg-brand flex items-center justify-center font-bold text-white text-lg">
              R
            </div>
            <span className="text-xl font-bold tracking-tight text-white">
              Reverse<span className="text-brand">Market</span>
            </span>
          </div>
          
          <div className="hidden md:flex items-center gap-8 text-sm font-medium">
            {[
              { id: 'home', label: 'Home' },
              { id: 'find-deals', label: 'Find Deals' },
              { id: 'features', label: 'How It Works' },
              { id: 'about', label: 'About Us' }
            ].map((item) => {
              const isActive = activeSection === item.id;
              return (
                <a
                  key={item.id}
                  href={`#${item.id}`}
                  onClick={(e) => {
                    e.preventDefault();
                    document.getElementById(item.id)?.scrollIntoView({ behavior: 'smooth' });
                  }}
                  className={`transition-all duration-300 py-1.5 relative ${
                    isActive ? 'text-white font-bold' : 'text-slate-400 hover:text-white'
                  }`}
                >
                  {item.label}
                  {isActive && (
                    <span className="absolute bottom-0 left-0 right-0 h-0.5 bg-brand rounded-full transition-all duration-300" />
                  )}
                </a>
              );
            })}
          </div>

          <div className="flex items-center gap-4">
            {user ? (
              <>
                <button 
                  onClick={() => onGoToDashboard()}
                  className="px-4 py-2 text-sm font-semibold bg-brand hover:bg-brand-hover text-white rounded-xl shadow-lg shadow-brand/20 transition-all"
                >
                  Go to Dashboard
                </button>
                <div className="hidden sm:flex items-center border-l border-darkBg-border/40 pl-4">
                  <span className="text-xs font-semibold text-slate-300">
                    {user.name}
                  </span>
                </div>
              </>
            ) : (
              <>
                <button 
                  onClick={onLoginClick}
                  className="px-4 py-2 text-sm font-semibold border border-darkBg-border hover:bg-darkBg-hover text-slate-200 hover:text-white rounded-xl transition-all whitespace-nowrap"
                >
                  Login
                </button>
                <button 
                  onClick={onLoginClick}
                  className="px-4 py-2 text-sm font-semibold bg-brand hover:bg-brand-hover text-white rounded-xl shadow-lg shadow-brand/20 transition-all whitespace-nowrap"
                >
                  Sign Up
                </button>
              </>
            )}
          </div>
        </div>
        {/* Scroll progress bar */}
        <div className="h-[2px] w-full bg-transparent overflow-hidden">
          <div
            className="h-full bg-brand transition-[width] duration-75 ease-out"
            style={{ width: `${scrollProgress}%` }}
          />
        </div>
      </nav>

      {/* Hero Section */}
      <header id="home" className="max-w-7xl mx-auto px-6 pt-32 pb-20 grid grid-cols-1 lg:grid-cols-12 gap-12 items-center scroll-mt-24">
        {/* Left Column Hero Copy */}
        <div className="lg:col-span-6 space-y-6">
          <div className="animate-hero-enter inline-flex items-center gap-2 px-3 py-1 rounded-lg bg-darkBg-card border border-darkBg-border text-xs font-semibold text-zinc-300">
            <span className="w-1.5 h-1.5 rounded-full bg-emerald-400"></span>
            Buyer-first marketplace
          </div>
          
          <h1
            className="animate-hero-enter text-4xl sm:text-5xl lg:text-6xl font-extrabold tracking-tight leading-[1.12] text-white"
            style={{ animationDelay: '90ms' }}
          >
            You request.<br />
            <span className="text-blue-400">
              Sellers compete.
            </span><br />
            You choose.
          </h1>
          
          <p
            className="animate-hero-enter text-zinc-400 text-base lg:text-lg max-w-lg leading-relaxed"
            style={{ animationDelay: '180ms' }}
          >
            Stop scrolling through dozens of listings. Post your budget, specs, and timeline—then compare structured quotes from verified sellers side by side.
          </p>

          <div
            className="animate-hero-enter flex flex-col sm:flex-row items-center gap-3.5 pt-2"
            style={{ animationDelay: '260ms' }}
          >
            <button 
              onClick={user ? () => onGoToDashboard('Buyer') : onLoginClick}
              className="w-full sm:w-auto px-5 py-3.5 bg-brand hover:bg-brand-hover text-white rounded-xl font-semibold flex items-center justify-between sm:justify-center gap-6 transition-colors group"
            >
              <div className="text-left">
                <span className="block text-[11px] text-blue-100 font-medium">For Buyers</span>
                <span className="text-sm font-bold text-white">Post a Request</span>
              </div>
              <ArrowRight className="w-4 h-4 text-white group-hover:translate-x-0.5 transition-transform shrink-0" />
            </button>

            <button 
              onClick={user ? () => onGoToDashboard('Seller') : onLoginClick}
              className="w-full sm:w-auto px-5 py-3.5 bg-darkBg-card hover:bg-darkBg-hover border border-darkBg-border text-white rounded-xl font-semibold flex items-center justify-between sm:justify-center gap-6 transition-colors group"
            >
              <div className="text-left">
                <span className="block text-[11px] text-zinc-400 font-medium">For Sellers</span>
                <span className="text-sm font-bold text-white">Browse & Bid</span>
              </div>
              <ArrowRight className="w-4 h-4 text-zinc-300 group-hover:translate-x-0.5 transition-transform shrink-0" />
            </button>
          </div>

          {/* Micro badges */}
          <div
            className="animate-hero-enter flex flex-wrap gap-x-6 gap-y-2 pt-4 text-xs text-zinc-400 font-medium"
            style={{ animationDelay: '340ms' }}
          >
            <span className="flex items-center gap-1.5"><CheckCircle className="w-4 h-4 text-emerald-400" /> Free to post</span>
            <span className="flex items-center gap-1.5"><ShieldCheck className="w-4 h-4 text-blue-400" /> Verified sellers</span>
            <span className="flex items-center gap-1.5"><Lock className="w-4 h-4 text-zinc-300" /> Escrow protected</span>
          </div>
        </div>

        {/* Right Column Hero Illustration & Offer Previews */}
        <div
          className="animate-hero-enter lg:col-span-6 flex justify-center items-center relative h-[430px] mt-8 lg:mt-0"
          style={{ animationDelay: '160ms' }}
        >
          {/* Main Illustration Card */}
          <div
            className="relative w-full max-w-[440px] aspect-[4/3] rounded-2xl overflow-hidden border border-darkBg-border bg-darkBg-card shadow-xl p-1 transition-colors duration-300"
            style={{ transform: `translate3d(0, ${Math.min(scrollY * 0.04, 20)}px, 0)` }}
          >
            <img 
              src={heroImage} 
              alt="ReverseMarket workspace" 
              className="w-full h-full object-cover rounded-xl"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-darkBg/60 via-transparent to-transparent pointer-events-none rounded-xl"></div>
          </div>

          {/* Floating Card 1: Top Ranked Offer */}
          <div
            className="absolute -top-4 -left-4 sm:-left-6 transition-transform duration-150 ease-out"
            style={{ transform: `translate3d(0, ${-Math.min(scrollY * 0.06, 28)}px, 0)` }}
          >
            <div className="animate-float-slow bg-darkBg-card/95 backdrop-blur-md p-3.5 rounded-xl border border-emerald-500/35 shadow-xl flex flex-col w-44">
              <span className="text-[10px] text-emerald-400 font-semibold">Best Value Offer</span>
              <span className="text-sm font-bold text-white mt-0.5 tabular-nums">₹10,800</span>
              <div className="flex items-center justify-between mt-1.5 border-t border-darkBg-border pt-1.5">
                <span className="text-[10px] text-zinc-400 font-medium">Shree Traders</span>
                <span className="text-[10px] text-amber-400 font-semibold">4.9</span>
              </div>
            </div>
          </div>

          {/* Floating Card 2: Active Request */}
          <div
            className="absolute -bottom-4 -right-2 sm:-right-4 transition-transform duration-150 ease-out"
            style={{ transform: `translate3d(0, ${Math.min(scrollY * 0.07, 30)}px, 0)` }}
          >
            <div className="animate-float-medium bg-darkBg-card/95 backdrop-blur-md p-3.5 rounded-xl border border-darkBg-border shadow-xl flex flex-col w-48">
              <span className="text-[10px] text-zinc-400 font-medium">Active Request</span>
              <span className="text-xs font-bold text-white mt-0.5">Wireless Headphones</span>
              <div className="flex justify-between items-center text-[10px] text-zinc-400 mt-2 border-t border-darkBg-border pt-1.5">
                <span>Budget: <strong className="text-white font-semibold">₹10k</strong></span>
                <span className="text-emerald-400 font-semibold">Open</span>
              </div>
            </div>
          </div>

          {/* Floating Card 3: Competing Quote */}
          <div
            className="hidden sm:block absolute top-1/4 -right-8 transition-transform duration-150 ease-out"
            style={{ transform: `translate3d(0, ${-Math.min(scrollY * 0.04, 18)}px, 0)` }}
          >
            <div className="animate-float-delayed bg-darkBg-card/95 backdrop-blur-md p-3.5 rounded-xl border border-darkBg-border shadow-xl flex flex-col w-40">
              <span className="text-[10px] text-zinc-400 font-medium">New Quote</span>
              <span className="text-sm font-bold text-white mt-0.5 tabular-nums">₹9,450</span>
              <div className="flex items-center justify-between mt-1.5 border-t border-darkBg-border pt-1.5">
                <span className="text-[10px] text-zinc-400">Global Supplies</span>
                <span className="text-[10px] text-zinc-300 font-semibold">4.6</span>
              </div>
            </div>
          </div>
        </div>
      </header>

      {/* Search and Categories Bar */}
      <section id="find-deals" className="max-w-7xl mx-auto px-6 pb-24 scroll-mt-24">
        <RevealOnScroll variant="scale-in">
          <div className="bg-darkBg-card border border-darkBg-border rounded-2xl p-6 sm:p-8 shadow-lg space-y-6">
          <div className="space-y-1">
            <h3 className="text-lg font-bold text-white">Find What You Need</h3>
            <p className="text-xs text-zinc-400">Search live Amazon.in products and import specifications straight into a buyer request.</p>
          </div>
          
          {/* Main Search Panel */}
          <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
            <div className="md:col-span-9 relative">
              <Search className="w-5 h-5 text-zinc-400 absolute left-4 top-1/2 -translate-y-1/2" />
              <input 
                type="text" 
                value={searchQuery}
                onChange={(e) => handleSearchInputChange(e.target.value)}
                onKeyDown={handleSearchKeyPress}
                placeholder="Type a product name (e.g. laptop, phone, chair, shirt)..." 
                className="w-full pl-12 pr-4 py-3.5 bg-darkBg border border-darkBg-border rounded-xl focus:outline-none focus:border-brand text-sm text-white placeholder-zinc-500"
              />
            </div>

            <button 
              onClick={() => performSearch(searchQuery)}
              disabled={searchLoading}
              className="md:col-span-3 py-3.5 px-4 bg-brand hover:bg-brand-hover disabled:opacity-60 text-white font-semibold rounded-xl transition-colors whitespace-nowrap"
            >
              {searchLoading ? 'Searching...' : 'Search Products'}
            </button>
          </div>

          {/* Category Grid */}
          <div className="flex flex-wrap gap-2.5 pt-1">
            {categories.map((cat, idx) => {
              const Icon = cat.icon;
              const isSelected = activeCategory === cat.name;
              return (
                <button 
                  key={idx}
                  onClick={() => handleCategoryClick(cat.name)}
                  className={`flex items-center gap-2 px-4 py-2.5 border rounded-xl text-xs font-medium transition-colors whitespace-nowrap ${
                    isSelected
                      ? 'bg-brand/15 border-brand text-white'
                      : 'bg-darkBg hover:bg-darkBg-hover border-darkBg-border text-zinc-300 hover:text-white'
                  }`}
                >
                  <Icon className="w-4 h-4 text-blue-400 shrink-0" />
                  <span>{cat.name}</span>
                </button>
              );
            })}
          </div>

          {/* Search Loading / Error / Empty Feedback */}
          {searchLoading && (
            <div className="pt-6 border-t border-darkBg-border/40 py-10 flex flex-col items-center gap-3 text-slate-400 text-xs">
              <div className="w-7 h-7 border-3 border-brand border-t-transparent rounded-full animate-spin"></div>
              <span>Fetching live Amazon deals for "{searchQuery.trim()}"...</span>
            </div>
          )}

          {!searchLoading && searchError && (
            <div className="pt-4 border-t border-darkBg-border/40">
              <div className="p-4 bg-red-500/10 border border-red-500/20 text-red-300 rounded-2xl text-xs flex items-center justify-between gap-3">
                <span>{searchError}</span>
                <button
                  onClick={() => performSearch(searchQuery)}
                  className="px-3 py-1.5 bg-red-500/20 hover:bg-red-500/30 text-white rounded-lg font-bold whitespace-nowrap"
                >
                  Retry
                </button>
              </div>
            </div>
          )}

          {!searchLoading && !searchError && hasSearched && amazonProducts.length === 0 && (
            <div className="pt-6 border-t border-darkBg-border/40 py-8 text-center text-slate-400 text-xs">
              No products found for "{searchQuery.trim()}". Try another keyword or category.
            </div>
          )}

          {/* Amazon Products Grid */}
          {!searchLoading && amazonProducts.length > 0 && (
            <div className="pt-6 border-t border-darkBg-border/40 space-y-4 animate-fadeIn">
              <div className="flex flex-wrap justify-between items-center gap-3">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="text-[10px] bg-amber-500/10 text-amber-400 border border-amber-500/20 px-2.5 py-0.5 rounded-full font-bold uppercase tracking-wider">
                    Amazon Deals
                  </span>
                  <h4 className="text-sm font-bold text-slate-200">
                    Results for "{searchQuery || 'Popular Products'}"
                  </h4>
                  <span className="text-xs text-slate-400 font-semibold">
                    ({amazonProducts.length} items)
                  </span>
                </div>
                <button 
                  onClick={() => {
                    setSearchQuery('');
                    setActiveCategory('');
                    setAmazonProducts([]);
                    setSearchError('');
                    setHasSearched(false);
                  }}
                  className="text-xs text-slate-300 hover:text-white transition-colors hover:underline whitespace-nowrap"
                >
                  Clear Results
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
                {amazonProducts.map((prod) => (
                  <div 
                    key={prod.id} 
                    className="bg-darkBg border border-darkBg-border hover:border-zinc-600 rounded-xl overflow-hidden transition-colors flex flex-col h-full group"
                  >
                    {/* Product Image */}
                    <div className="relative aspect-video w-full overflow-hidden bg-white p-2.5">
                      <img 
                        src={prod.image} 
                        alt={prod.title} 
                        className="w-full h-full object-contain"
                      />
                      <div className="absolute top-2 left-2 flex flex-col gap-1">
                        <span className="text-[9px] bg-zinc-900/85 text-amber-300 px-1.5 py-0.5 rounded font-semibold">
                          Amazon
                        </span>
                      </div>
                    </div>

                    {/* Product Details */}
                    <div className="p-4 flex flex-col flex-1 space-y-2">
                      <span className="text-[10px] text-zinc-400 font-medium">
                        {prod.category}
                      </span>
                      <h5 className="text-xs font-semibold text-white leading-snug line-clamp-2 min-h-[2.4rem]">
                        {prod.title}
                      </h5>

                      {/* Ratings */}
                      <div className="flex items-center gap-1">
                        <div className="flex items-center">
                          {[...Array(5)].map((_, i) => (
                            <Star 
                              key={i} 
                              className={`w-3 h-3 ${
                                i < Math.floor(prod.rating) 
                                  ? 'text-amber-400 fill-amber-400' 
                                  : 'text-zinc-700'
                              }`} 
                            />
                          ))}
                        </div>
                        <span className="text-[10px] text-zinc-300 font-semibold ml-1">
                          {prod.rating}
                        </span>
                        <span className="text-[10px] text-zinc-500">
                          ({(prod.reviews ?? 0).toLocaleString()})
                        </span>
                      </div>

                      {/* Pricing */}
                      <div className="flex items-baseline gap-2 pt-1 tabular-nums">
                        <span className="text-sm font-bold text-white">
                          {prod.price}
                        </span>
                        <span className="text-[10px] text-zinc-500 line-through">
                          {prod.originalPrice}
                        </span>
                      </div>
                    </div>

                    {/* Actions */}
                    <div className="grid grid-cols-2 gap-2 p-3 border-t border-darkBg-border bg-darkBg-card/40">
                      <a 
                        href={prod.amazonUrl} 
                        target="_blank" 
                        rel="noopener noreferrer"
                        className="py-2 px-2 bg-darkBg-card hover:bg-darkBg-hover border border-darkBg-border text-[11px] font-medium text-zinc-200 hover:text-white rounded-lg flex items-center justify-center gap-1 transition-colors whitespace-nowrap"
                      >
                        <span>View</span>
                        <ExternalLink className="w-2.5 h-2.5 shrink-0" />
                      </a>
                      <button 
                        onClick={() => handleImportProduct(prod)}
                        className="py-2 px-2 bg-brand hover:bg-brand-hover text-white text-[11px] font-semibold rounded-lg transition-colors whitespace-nowrap"
                      >
                        Request Quotes
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
          </div>
        </RevealOnScroll>
      </section>

      {/* Why Choose ReverseMarket */}
      <section id="features" className="bg-darkBg-card/50 border-y border-darkBg-border py-20 px-6 scroll-mt-24">
        <div className="max-w-7xl mx-auto space-y-12">
          <RevealOnScroll variant="fade-up">
            <div className="text-center space-y-2">
              <h2 className="text-3xl lg:text-4xl font-bold tracking-tight text-white">
                How ReverseMarket works for you
              </h2>
              <p className="text-sm text-zinc-400 max-w-xl mx-auto">
                Designed around real buying decisions rather than endless product browsing.
              </p>
            </div>
          </RevealOnScroll>

          <div className="grid grid-cols-1 md:grid-cols-5 gap-5">
            {features.map((feat, idx) => {
              const Icon = feat.icon;
              return (
                <RevealOnScroll key={idx} variant="fade-up" delay={idx * 70} className="h-full">
                  <div className="h-full bg-darkBg-card border border-darkBg-border p-5 rounded-xl space-y-3 hover:border-zinc-600 transition-colors">
                    <div className="w-9 h-9 rounded-lg bg-brand/15 border border-brand/25 flex items-center justify-center">
                      <Icon className="w-4.5 h-4.5 text-blue-400" />
                    </div>
                    <h4 className="text-sm font-bold text-white">{feat.title}</h4>
                    <p className="text-xs text-zinc-400 leading-relaxed">{feat.desc}</p>
                  </div>
                </RevealOnScroll>
              );
            })}
          </div>
        </div>
      </section>

      {/* About Us Section */}
      <section id="about" className="max-w-7xl mx-auto px-6 py-24 scroll-mt-24">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-12 items-center">
          {/* Left: About Text */}
          <RevealOnScroll variant="fade-right" className="lg:col-span-7 space-y-5">
            <span className="text-xs text-blue-400 font-semibold inline-block">
              About ReverseMarket
            </span>
            <h2 className="text-3xl lg:text-4xl font-bold text-white tracking-tight leading-tight">
              Built so buyers set the terms, not the other way around.
            </h2>
            <p className="text-zinc-400 text-sm leading-relaxed">
              Traditional marketplaces force buyers to dig through hundreds of listings and guess which seller will actually honor specs, delivery dates, and warranty. ReverseMarket flips that workflow: you post your exact requirements once, and verified sellers compete with transparent offers.
            </p>
            <p className="text-zinc-400 text-sm leading-relaxed">
              Every bid is scored side by side on mandatory specs, price, delivery timeline, and warranty—with escrow protection holding funds until your order is delivered.
            </p>
          </RevealOnScroll>

          {/* Right: Key Pillars / Values */}
          <div className="lg:col-span-5 space-y-3.5">
            {[
              { title: 'Clear requirements upfront', desc: 'Separate must-have specs from nice-to-have perks so sellers quote accurately.' },
              { title: 'Side-by-side comparison', desc: 'Compare price, delivery speed, warranty, and seller history in one view.' },
              { title: 'Protected escrow workflow', desc: 'Payment stays secured in escrow until you confirm the order is fulfilled.' }
            ].map((pillar, idx) => (
              <RevealOnScroll key={idx} variant="fade-left" delay={idx * 90}>
                <div className="bg-darkBg-card border border-darkBg-border p-5 rounded-xl space-y-1.5 hover:border-zinc-600 transition-colors">
                  <h4 className="text-xs font-bold text-white">{pillar.title}</h4>
                  <p className="text-xs text-zinc-400 leading-relaxed">{pillar.desc}</p>
                </div>
              </RevealOnScroll>
            ))}
          </div>
        </div>
      </section>

      {/* Footer */}
      <RevealOnScroll as="footer" variant="fade-up" className="border-t border-darkBg-border py-8 bg-darkBg text-center text-xs text-zinc-500">
        <div className="max-w-7xl mx-auto px-6 flex flex-col sm:flex-row items-center justify-between gap-4">
          <div className="flex items-center gap-1.5">
            <span className="font-bold text-white">ReverseMarket</span>
            <span>© 2026</span>
          </div>
          <div className="flex gap-6">
            <a href="#" className="hover:text-zinc-200 transition-colors">Privacy</a>
            <a href="#" className="hover:text-zinc-200 transition-colors">Terms</a>
            <a href="#" className="hover:text-zinc-200 transition-colors">Support</a>
          </div>
        </div>
      </RevealOnScroll>

      {/* Toast Notification */}
      {toastMessage && (
        <div className="fixed bottom-6 right-6 z-50 bg-darkBg-card border border-darkBg-border text-white p-4 rounded-xl shadow-2xl flex items-center gap-3">
          <CheckCircle className="w-4 h-4 text-emerald-400 shrink-0" />
          <p className="text-xs font-medium">{toastMessage}</p>
        </div>
      )}
    </div>
  );
};

export default LandingPage;
