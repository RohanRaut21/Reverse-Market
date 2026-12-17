import dotenv from 'dotenv';
dotenv.config();

// High-fidelity local database of mock Amazon products as a fallback
const MOCK_AMAZON_PRODUCTS = [
  // Laptops
  {
    id: 'lap1',
    title: 'Apple 2024 MacBook Air 13-inch Laptop with M3 chip',
    category: 'Electronics',
    price: '₹1,04,900',
    originalPrice: '₹1,14,900',
    rating: 4.8,
    reviews: 1240,
    image: 'https://images.unsplash.com/photo-1517336714731-489689fd1ca8?q=80&w=400',
    amazonUrl: 'https://www.amazon.in/s?k=macbook+air+m3'
  },
  {
    id: 'lap2',
    title: 'Dell Inspiron 3520 Laptop, Intel Core i5-1235U',
    category: 'Electronics',
    price: '₹47,490',
    originalPrice: '₹56,000',
    rating: 4.2,
    reviews: 890,
    image: 'https://images.unsplash.com/photo-1588872657578-7efd1f1555ed?q=80&w=400',
    amazonUrl: 'https://www.amazon.in/s?k=dell+inspiron'
  },
  // Phones
  {
    id: 'pho1',
    title: 'Apple iPhone 15 (128 GB) - Black',
    category: 'Electronics',
    price: '₹71,200',
    originalPrice: '₹79,900',
    rating: 4.6,
    reviews: 3420,
    image: 'https://images.unsplash.com/photo-1510557880182-3d4d3cba35a5?q=80&w=400',
    amazonUrl: 'https://www.amazon.in/s?k=iphone+15'
  },
  {
    id: 'pho2',
    title: 'OnePlus 12R (Cool Blue, 8GB RAM, 128GB Storage)',
    category: 'Electronics',
    price: '₹39,999',
    originalPrice: '₹42,999',
    rating: 4.5,
    reviews: 1560,
    image: 'https://images.unsplash.com/photo-1598327105666-5b89351aff97?q=80&w=400',
    amazonUrl: 'https://www.amazon.in/s?k=oneplus+12r'
  },
  // Audio
  {
    id: 'aud1',
    title: 'Sony WH-1000XM4 Wireless Noise Cancelling Headphones',
    category: 'Electronics',
    price: '₹19,990',
    originalPrice: '₹29,990',
    rating: 4.7,
    reviews: 8540,
    image: 'https://images.unsplash.com/photo-1505740420928-5e560c06d30e?q=80&w=400',
    amazonUrl: 'https://www.amazon.in/s?k=sony+wh-1000xm4'
  },
  {
    id: 'aud2',
    title: 'boAt Airdopes 141 Bluetooth Truly Wireless Earbuds',
    category: 'Electronics',
    price: '₹1,299',
    originalPrice: '₹4,490',
    rating: 4.0,
    reviews: 15200,
    image: 'https://images.unsplash.com/photo-1590658268037-6bf12165a8df?q=80&w=400',
    amazonUrl: 'https://www.amazon.in/s?k=boat+airdopes'
  },
  // Home & Furniture
  {
    id: 'fur1',
    title: 'Green Soul® Seoul Office Chair - Mid Back Mesh Ergonomic Chair',
    category: 'Home & Kitchen',
    price: '₹3,890',
    originalPrice: '₹7,500',
    rating: 4.3,
    reviews: 4320,
    image: 'https://images.unsplash.com/photo-1580481072645-022f9a6dbf27?q=80&w=400',
    amazonUrl: 'https://www.amazon.in/s?k=ergonomic+office+chair'
  },
  {
    id: 'fur2',
    title: 'Sleepyhead Sole 3 Seater Sofa (Solfy Blue)',
    category: 'Home & Kitchen',
    price: '₹14,999',
    originalPrice: '₹22,999',
    rating: 4.4,
    reviews: 650,
    image: 'https://images.unsplash.com/photo-1555041469-a586c61ea9bc?q=80&w=400',
    amazonUrl: 'https://www.amazon.in/s?k=3+seater+sofa'
  },
  // Fashion
  {
    id: 'fas1',
    title: "Levi's Men's Regular Fit Cotton T-Shirt",
    category: 'Fashion',
    price: '₹799',
    originalPrice: '₹1,499',
    rating: 4.1,
    reviews: 2130,
    image: 'https://images.unsplash.com/photo-1521572267360-ee0c2909d518?q=80&w=400',
    amazonUrl: 'https://www.amazon.in/s?k=levis+men+tshirt'
  },
  {
    id: 'fas2',
    title: 'Nike Men Air Max Pulse Running Shoes',
    category: 'Fashion',
    price: '₹13,995',
    originalPrice: '₹15,995',
    rating: 4.6,
    reviews: 430,
    image: 'https://images.unsplash.com/photo-1542291026-7eec264c27ff?q=80&w=400',
    amazonUrl: 'https://www.amazon.in/s?k=nike+air+max'
  },
  // Machinery & Tools
  {
    id: 'too1',
    title: 'Bosch GSB 500 RE Tool Kit (500W Impact Drill)',
    category: 'Machinery',
    price: '₹3,999',
    originalPrice: '₹6,450',
    rating: 4.3,
    reviews: 8740,
    image: 'https://images.unsplash.com/photo-1504148455328-c376907d081c?q=80&w=400',
    amazonUrl: 'https://www.amazon.in/s?k=bosch+drill+kit'
  },
  {
    id: 'too2',
    title: 'Taparia 802 Tool Set (25 Pieces Hand Tool Kit)',
    category: 'Machinery',
    price: '₹1,450',
    originalPrice: '₹2,100',
    rating: 4.4,
    reviews: 3450,
    image: 'https://images.unsplash.com/photo-1581244277943-fe4a9c777189?q=80&w=400',
    amazonUrl: 'https://www.amazon.in/s?k=taparia+tool+set'
  }
];

// Determine category of product dynamically from title
const determineCategory = (title = '', query = '') => {
  const text = (title + ' ' + query).toLowerCase();
  if (text.includes('chair') || text.includes('table') || text.includes('sofa') || text.includes('bed') || text.includes('home') || text.includes('kitchen') || text.includes('furniture')) {
    return 'Home & Kitchen';
  } else if (text.includes('shirt') || text.includes('pant') || text.includes('shoe') || text.includes('clothing') || text.includes('wear') || text.includes('bag') || text.includes('jeans') || text.includes('jacket') || text.includes('fashion')) {
    return 'Fashion';
  } else if (text.includes('tool') || text.includes('drill') || text.includes('machine') || text.includes('hardware') || text.includes('wrench')) {
    return 'Machinery';
  } else if (text.includes('car') || text.includes('bike') || text.includes('vehicle') || text.includes('motorcycle') || text.includes('helmet') || text.includes('tyre')) {
    return 'Vehicles';
  } else if (text.includes('service') || text.includes('repair') || text.includes('maintenance') || text.includes('consulting')) {
    return 'Services';
  }
  return 'Electronics';
};

// Robust utility to extract string price and parse numeric value from SerpApi responses
const extractPrice = (sourceObj) => {
  if (!sourceObj) return { raw: '₹0', value: 0 };

  // If sourceObj is a string (e.g. "₹14,999.00" or "$29.99")
  if (typeof sourceObj === 'string') {
    const raw = sourceObj.trim();
    // Keep digits and decimal points
    const cleanStr = raw.replace(/[^\d.]/g, '');
    const value = parseFloat(cleanStr) || 0;
    return { raw, value };
  }

  // If sourceObj is a number (e.g. 14999)
  if (typeof sourceObj === 'number') {
    return { raw: `₹${sourceObj.toLocaleString()}`, value: sourceObj };
  }

  // If sourceObj is an object (e.g. { raw: "₹14,999.00", value: 14999 })
  if (typeof sourceObj === 'object') {
    const raw = sourceObj.raw || sourceObj.price || '';
    const val = sourceObj.value !== undefined 
      ? sourceObj.value 
      : (sourceObj.extracted_value !== undefined ? sourceObj.extracted_value : null);

    if (val !== null) {
      return { 
        raw: raw || `₹${val.toLocaleString()}`, 
        value: val 
      };
    }

    if (raw) {
      const cleanStr = String(raw).replace(/[^\d.]/g, '');
      const value = parseFloat(cleanStr) || 0;
      return { raw, value };
    }
  }

  return { raw: '₹0', value: 0 };
};

// Detect whether key is a 64-char hex SerpApi key or a SearchApi.io key
const resolveSearchProvider = () => {
  const searchApiKey = process.env.SEARCHAPI_API_KEY?.trim();
  const serpApiKey = process.env.SERPAPI_API_KEY?.trim();

  if (searchApiKey) {
    return { provider: 'searchapi', apiKey: searchApiKey };
  }
  if (!serpApiKey) {
    return { provider: null, apiKey: '' };
  }
  const isSerpApiHex = /^[0-9a-f]{64}$/i.test(serpApiKey);
  return {
    provider: isSerpApiHex ? 'serpapi' : 'searchapi',
    apiKey: serpApiKey,
  };
};

const DEFAULT_SEARCH_LIMIT = 16;
const MAX_SEARCH_LIMIT = 24;

export const searchAmazonProducts = async (req, res, next) => {
  const rawQuery = typeof req.query.q === 'string' ? req.query.q : '';
  const queryStr = rawQuery.trim();
  const parsedLimit = Number.parseInt(req.query.limit, 10);
  const limit = Number.isFinite(parsedLimit)
    ? Math.min(Math.max(parsedLimit, 1), MAX_SEARCH_LIMIT)
    : DEFAULT_SEARCH_LIMIT;

  try {
    if (!queryStr) {
      return res.status(200).json({ success: true, data: [] });
    }

    const { provider, apiKey } = resolveSearchProvider();

    if (!apiKey) {
      console.log('Amazon Search API Key not configured. Using high-fidelity mock fallback.');
      return handleMockFallback(queryStr, res, limit);
    }

    const searchUrl =
      provider === 'serpapi'
        ? `https://serpapi.com/search.json?engine=amazon&k=${encodeURIComponent(queryStr)}&amazon_domain=amazon.in&api_key=${apiKey}`
        : `https://www.searchapi.io/api/v1/search?engine=amazon_search&q=${encodeURIComponent(queryStr)}&amazon_domain=amazon.in&api_key=${apiKey}`;

    const response = await fetch(searchUrl, { signal: AbortSignal.timeout(10000) });

    if (!response.ok) {
      throw new Error(`${provider} request failed with status ${response.status}`);
    }

    const data = await response.json();

    if (!data.organic_results || !Array.isArray(data.organic_results)) {
      console.log(`${provider} organic results missing. Falling back to mock data.`);
      return handleMockFallback(queryStr, res, limit);
    }

    // Deduplicate by ASIN and skip entries without a title
    const seenAsins = new Set();
    const uniqueOrganic = data.organic_results.filter((item) => {
      if (!item || !item.title) return false;
      if (item.asin) {
        if (seenAsins.has(item.asin)) return false;
        seenAsins.add(item.asin);
      }
      return true;
    });

    // Map results to our schema up to the requested limit
    const items = uniqueOrganic.slice(0, limit).map((item, idx) => {
      // Determine numeric price using robust candidates check
      let priceStr = '₹0';
      let numericPriceVal = 0;

      const priceCandidates = [
        item.price,
        item.extracted_price
      ];

      for (const candidate of priceCandidates) {
        if (candidate !== undefined && candidate !== null) {
          const extracted = extractPrice(candidate);
          if (extracted.value > 0) {
            priceStr = extracted.raw;
            numericPriceVal = extracted.value;
            break;
          } else if (extracted.raw && extracted.raw !== '₹0' && priceStr === '₹0') {
            priceStr = extracted.raw;
            numericPriceVal = extracted.value;
          }
        }
      }

      // Generate realistic original price if not present (usually ~22% markup)
      let originalPriceStr = '';
      if (item.original_price) {
        const extractedOrig = extractPrice(item.original_price);
        originalPriceStr = extractedOrig.raw;
      } else if (numericPriceVal > 0) {
        const markup = Math.round(numericPriceVal * 1.22);
        originalPriceStr = `₹${markup.toLocaleString()}`;
      }

      const rawRating = Number(item.rating);
      const safeRating = Number.isFinite(rawRating) && rawRating > 0 ? rawRating : 4.4;
      const rawReviews = Number(item.reviews ?? item.ratings_total);
      const safeReviews = Number.isFinite(rawReviews) && rawReviews >= 0 ? rawReviews : 0;

      return {
        id: item.asin || `${provider}-${idx}-${Date.now()}`,
        title: item.title,
        category: determineCategory(item.title, queryStr),
        price: priceStr,
        originalPrice: originalPriceStr,
        rating: safeRating,
        reviews: safeReviews,
        image: item.thumbnail || 'https://images.unsplash.com/photo-1523275335684-37898b6baf30?q=80&w=400',
        amazonUrl: item.link || `https://www.amazon.in/s?k=${encodeURIComponent(queryStr)}`
      };
    });

    return res.status(200).json({
      success: true,
      source: `${provider === 'serpapi' ? 'SerpApi' : 'SearchApi.io'} real-time search`,
      count: items.length,
      data: items
    });

  } catch (error) {
    console.error('Amazon search error:', error.message);
    // Silent failover to mock search so that frontend user experience remains functional
    return handleMockFallback(queryStr, res, limit);
  }
};

const handleMockFallback = (query = '', res, limit = DEFAULT_SEARCH_LIMIT) => {
  const safeQuery = typeof query === 'string' ? query.trim() : '';
  const lowerQuery = safeQuery.toLowerCase();

  let results = MOCK_AMAZON_PRODUCTS.filter((product) =>
    product.title.toLowerCase().includes(lowerQuery) ||
    product.category.toLowerCase().includes(lowerQuery)
  );

  // Dynamic creation if zero mock results match
  if (results.length === 0 && safeQuery) {
    const placeholderImage = lowerQuery.includes('chair') || lowerQuery.includes('table') || lowerQuery.includes('sofa')
      ? 'https://images.unsplash.com/photo-1580481072645-022f9a6dbf27?q=80&w=400'
      : lowerQuery.includes('shirt') || lowerQuery.includes('shoe') || lowerQuery.includes('fashion')
      ? 'https://images.unsplash.com/photo-1542291026-7eec264c27ff?q=80&w=400'
      : 'https://images.unsplash.com/photo-1523275335684-37898b6baf30?q=80&w=400';

    const category = determineCategory('', safeQuery);
    const capQuery = safeQuery.charAt(0).toUpperCase() + safeQuery.slice(1);

    results = [
      {
        id: `dyn-mock-1`,
        title: `Premium ${capQuery} Pro Edition (Genuine Amazon Deal)`,
        category: category,
        price: '₹14,999',
        originalPrice: '₹19,999',
        rating: 4.6,
        reviews: 218,
        image: placeholderImage,
        amazonUrl: `https://www.amazon.in/s?k=${encodeURIComponent(safeQuery)}`
      },
      {
        id: `dyn-mock-2`,
        title: `Smart ${capQuery} Lite Wireless Companion`,
        category: category,
        price: '₹4,499',
        originalPrice: '₹6,999',
        rating: 4.3,
        reviews: 1470,
        image: placeholderImage,
        amazonUrl: `https://www.amazon.in/s?k=${encodeURIComponent(safeQuery)}`
      },
      {
        id: `dyn-mock-3`,
        title: `Essential Everyday ${capQuery} (Value Pack)`,
        category: category,
        price: '₹1,249',
        originalPrice: '₹1,999',
        rating: 4.1,
        reviews: 84,
        image: placeholderImage,
        amazonUrl: `https://www.amazon.in/s?k=${encodeURIComponent(safeQuery)}`
      }
    ];
  }

  const sliced = results.slice(0, limit);
  return res.status(200).json({
    success: true,
    source: 'Mock dataset fallback',
    count: sliced.length,
    data: sliced
  });
};

export const getProductDetails = async (req, res, next) => {
  try {
    const { asin } = req.params;
    if (!asin) {
      return res.status(400).json({ success: false, message: 'ASIN parameter is required' });
    }

    // Check if it's a mock product ID
    const mockMatch = MOCK_AMAZON_PRODUCTS.find(p => p.id === asin);
    if (mockMatch) {
      return res.status(200).json({
        success: true,
        source: 'Mock detail dataset',
        data: {
          ...mockMatch,
          description: `Detailed Specifications for ${mockMatch.title}:\n- Category: ${mockMatch.category}\n- Amazon Price: ${mockMatch.price}\n- Rating: ${mockMatch.rating} / 5 (${mockMatch.reviews} reviews)\n- Amazon URL: ${mockMatch.amazonUrl}\n\nPlease enter additional specifications here...`
        }
      });
    }

    // Check if it's a dynamic mock ID
    if (asin.startsWith('dyn-mock-') || asin.startsWith('dyn1') || asin.startsWith('dyn2') || asin.startsWith('dyn3')) {
      return res.status(200).json({
        success: true,
        source: 'Mock dynamic details',
        data: {
          id: asin,
          title: `Premium Amazon Product (${asin})`,
          price: '₹14,999',
          originalPrice: '₹19,999',
          rating: 4.5,
          reviews: 120,
          image: 'https://images.unsplash.com/photo-1523275335684-37898b6baf30?q=80&w=400',
          images: ['https://images.unsplash.com/photo-1523275335684-37898b6baf30?q=80&w=400'],
          category: 'Electronics',
          description: `Imported Dynamic Product Detail:\n- ID: ${asin}\n- Estimated Price: ₹14,999\n- Rating: 4.5/5\n\nPlease adjust the request specifications as needed.`,
          amazonUrl: `https://www.amazon.in/s?k=${asin}`
        }
      });
    }

    const { provider, apiKey } = resolveSearchProvider();
    if (!apiKey) {
      console.log('Amazon Search API Key not configured. Using detail mock fallback.');
      return res.status(200).json({
        success: true,
        source: 'Mock fallback (no key)',
        data: {
          id: asin,
          title: `Product ${asin} details (Offline Fallback)`,
          price: '₹24,990',
          originalPrice: '₹29,990',
          rating: 4.4,
          reviews: 350,
          image: 'https://images.unsplash.com/photo-1523275335684-37898b6baf30?q=80&w=400',
          images: ['https://images.unsplash.com/photo-1523275335684-37898b6baf30?q=80&w=400'],
          category: 'Electronics',
          description: `Offline mock detail fallback for ASIN: ${asin}.\nPlease configure SERPAPI_API_KEY or SEARCHAPI_API_KEY in the server .env to fetch real-time specifications from Amazon.`,
          amazonUrl: `https://www.amazon.in/dp/${asin}`
        }
      });
    }

    const detailUrl =
      provider === 'serpapi'
        ? `https://serpapi.com/search.json?engine=amazon_product&asin=${encodeURIComponent(asin)}&amazon_domain=amazon.in&api_key=${apiKey}`
        : `https://www.searchapi.io/api/v1/search?engine=amazon_product&asin=${encodeURIComponent(asin)}&amazon_domain=amazon.in&api_key=${apiKey}`;

    const response = await fetch(detailUrl, { signal: AbortSignal.timeout(10000) });

    if (!response.ok) {
      throw new Error(`${provider} Product API failed with status ${response.status}`);
    }

    const data = await response.json();
    // SearchApi.io returns `data.product`; SerpApi returns `data.product_results`
    const product = data.product || data.product_results;

    if (!product) {
      throw new Error(`Product results missing from ${provider} response`);
    }

    // Parse specifications list (SerpApi object or SearchApi array)
    let specText = '';
    if (data.item_specifications && typeof data.item_specifications === 'object') {
      specText = '\n\nItem Specifications:\n' +
        Object.entries(data.item_specifications)
          .slice(0, 15)
          .map(([key, val]) => `- ${key}: ${val}`)
          .join('\n');
    } else if (Array.isArray(product.specifications) && product.specifications.length > 0) {
      specText = '\n\nItem Specifications:\n' +
        product.specifications
          .slice(0, 15)
          .map((s) => `- ${s.name}: ${s.value}`)
          .join('\n');
    }

    // Parse description text (SerpApi description or SearchApi feature_bullets)
    const bulletText = Array.isArray(product.feature_bullets) && product.feature_bullets.length > 0
      ? product.feature_bullets.map((b) => `- ${b}`).join('\n')
      : '';
    const productDescText = data.product_description || product.description || bulletText;
    const fullDesc = `Imported from Amazon:\n\n${productDescText}${specText}\n\n- Amazon Rating: ${product.rating || '4.4'} / 5 (${(product.reviews || product.ratings_total || 0).toLocaleString()} reviews)\n- Product Link: ${product.link || `https://www.amazon.in/dp/${asin}`}`;

    // Get images array if present (strings or { link } objects)
    let productImages = [];
    if (Array.isArray(product.images)) {
      productImages = product.images
        .map((img) => (typeof img === 'string' ? img : img?.link))
        .filter(Boolean);
    } else if (Array.isArray(product.media)) {
      productImages = product.media.map((m) => m?.link).filter(Boolean);
    }

    // Robust price extraction for product details page
    let rawPrice = '₹0';
    let numericPrice = 0;

    const detailsPriceCandidates = [
      product.price,
      product.extracted_price,
      product.buybox?.price,
      product.buybox_winner?.price,
      data.price
    ];

    for (const candidate of detailsPriceCandidates) {
      if (candidate !== undefined && candidate !== null) {
        const extracted = extractPrice(candidate);
        if (extracted.value > 0) {
          rawPrice = extracted.raw;
          numericPrice = extracted.value;
          break;
        } else if (extracted.raw && extracted.raw !== '₹0' && rawPrice === '₹0') {
          rawPrice = extracted.raw;
          numericPrice = extracted.value;
        }
      }
    }

    // Robust original price extraction
    let rawOriginalPrice = '';
    const originalPriceCandidates = [
      product.original_price,
      product.buybox?.original_price,
      product.buybox_winner?.original_price,
      data.original_price
    ];

    for (const candidate of originalPriceCandidates) {
      if (candidate !== undefined && candidate !== null) {
        const extracted = extractPrice(candidate);
        if (extracted.value > 0) {
          rawOriginalPrice = extracted.raw;
          break;
        } else if (extracted.raw && extracted.raw !== '₹0' && !rawOriginalPrice) {
          rawOriginalPrice = extracted.raw;
        }
      }
    }

    // Compute price from SearchApi buybox original_price + save percentage if price omitted
    if (numericPrice === 0 && product.buybox?.original_price && product.buybox?.save?.percentage) {
      const orig = extractPrice(product.buybox.original_price);
      if (orig.value > 0) {
        numericPrice = Math.round(orig.value * (1 - product.buybox.save.percentage / 100));
        rawPrice = `₹${numericPrice.toLocaleString()}`;
      }
    }

    // Fallback original price markup if missing
    if (!rawOriginalPrice && numericPrice > 0) {
      const markup = Math.round(numericPrice * 1.22);
      rawOriginalPrice = `₹${markup.toLocaleString()}`;
    }

    const primaryImage =
      product.main_image ||
      product.thumbnail ||
      productImages[0] ||
      'https://images.unsplash.com/photo-1523275335684-37898b6baf30?q=80&w=400';

    // Mapped result matching schema
    const result = {
      id: asin,
      title: product.title,
      category: determineCategory(product.title, ''),
      price: rawPrice,
      originalPrice: rawOriginalPrice,
      rating: product.rating || 4.4,
      reviews: product.reviews || product.ratings_total || 120,
      image: primaryImage,
      images: productImages.length > 0 ? productImages : [primaryImage],
      description: fullDesc,
      amazonUrl: product.link || `https://www.amazon.in/dp/${asin}`
    };

    return res.status(200).json({
      success: true,
      source: `${provider === 'serpapi' ? 'SerpApi' : 'SearchApi.io'} real-time product details`,
      data: result
    });

  } catch (error) {
    console.error('Amazon product detail error:', error.message);
    return res.status(200).json({
      success: true,
      source: 'Error mock detail fallback',
      data: {
        id: req.params.asin,
        title: `Product ${req.params.asin} (Fallback on Error)`,
        price: '₹14,999',
        originalPrice: '₹19,999',
        rating: 4.2,
        reviews: 90,
        image: 'https://images.unsplash.com/photo-1523275335684-37898b6baf30?q=80&w=400',
        category: 'Electronics',
        description: `Fallback details for ASIN ${req.params.asin}.\nError encountered: ${error.message}.\nPlease check your SerpApi key and internet connectivity.`,
        amazonUrl: `https://www.amazon.in/dp/${req.params.asin}`
      }
    });
  }
};
